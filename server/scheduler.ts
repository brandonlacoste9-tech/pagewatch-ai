/**
 * Automatic scan scheduler for PageWatch AI.
 *
 * Runs a lightweight setInterval loop that:
 * 1. Queries monitors whose next_scan_at <= now and status = 'active'
 * 2. Scans each one sequentially (to avoid hammering)
 * 3. Updates lastCheckedAt, nextScanAt, status, creates activity logs + alerts
 * 4. Continues gracefully if one monitor fails
 *
 * Restart-safe: on server boot, monitors with past next_scan_at are scanned immediately.
 */

import { storage } from "./storage";
import { scanPage, compareSnapshots } from "./scanner";
import { processAlertDelivery } from "./notifications";
import { PLANS, type PlanKey } from "@shared/schema";
import { log } from "./index";

const TICK_INTERVAL_MS = 60_000; // check every 60 seconds
let intervalHandle: ReturnType<typeof setInterval> | null = null;
let isRunning = false;
let lastTickAt: string | null = null;
let scansSinceStart = 0;

function computeNextScan(frequency: string): string {
  const d = new Date();
  if (frequency === "hourly") d.setHours(d.getHours() + 1);
  else if (frequency === "daily") d.setDate(d.getDate() + 1);
  else d.setDate(d.getDate() + 7);
  return d.toISOString();
}

async function runScanForMonitor(monitor: { id: number; userId: number; name: string; url: string; type: string; frequency: string; userPlan: string }) {
  const now = new Date().toISOString();

  // Set status to 'scanning' temporarily
  storage.updateMonitor(monitor.id, { status: "scanning" });

  try {
    const scanResult = await scanPage(monitor.url);

    // Always update lastCheckedAt and nextScanAt
    const nextScan = computeNextScan(monitor.frequency);
    storage.updateMonitor(monitor.id, {
      lastCheckedAt: now,
      nextScanAt: nextScan,
    });

    if (scanResult.fetchError) {
      // Error
      storage.updateMonitor(monitor.id, { status: "error" });
      storage.createActivityLog({
        monitorId: monitor.id,
        action: "auto_scan",
        createdAt: now,
        details: `Automatic scan failed: ${scanResult.fetchError}`,
        scanSource: "automatic",
      });
      // Create error alert
      const errorAlert = storage.createAlert({
        userId: monitor.userId,
        monitorId: monitor.id,
        changeEventId: null,
        type: "error",
        severity: "high",
        title: `${monitor.name}: scan failed`,
        message: scanResult.fetchError,
        read: 0,
        scanSource: "automatic",
        createdAt: now,
      });
      // Trigger notification delivery
      processAlertDelivery(errorAlert).catch(() => {});
      return;
    }

    // Restore to active
    storage.updateMonitor(monitor.id, { status: "active" });

    // Get previous snapshot
    const prevSnapshot = storage.getLatestSnapshot(monitor.id);

    // Store new snapshot
    storage.createSnapshot({
      monitorId: monitor.id,
      capturedAt: now,
      contentHash: scanResult.contentHash,
      textContent: scanResult.textContent,
      wordCount: scanResult.wordCount,
      statusCode: scanResult.statusCode,
      fetchError: "",
    });

    // First scan — baseline
    if (!prevSnapshot) {
      storage.createActivityLog({
        monitorId: monitor.id,
        action: "baseline",
        createdAt: now,
        details: `Automatic baseline: ${scanResult.wordCount} words captured.`,
        scanSource: "automatic",
      });
      return;
    }

    // Same hash — no change
    if (prevSnapshot.contentHash === scanResult.contentHash) {
      storage.createActivityLog({
        monitorId: monitor.id,
        action: "auto_scan",
        createdAt: now,
        details: "Automatic scan — no changes detected",
        scanSource: "automatic",
      });
      return;
    }

    // Diff
    const diff = compareSnapshots(prevSnapshot.textContent, scanResult.textContent, monitor.name, monitor.type);

    if (!diff.hasChanges) {
      storage.createActivityLog({
        monitorId: monitor.id,
        action: "auto_scan",
        createdAt: now,
        details: "Automatic scan — minor changes ignored",
        scanSource: "automatic",
      });
      return;
    }

    // Create change event
    const event = storage.createChangeEvent({
      monitorId: monitor.id,
      detectedAt: now,
      severity: diff.severity,
      changeType: diff.changeType,
      beforeText: diff.beforeText,
      afterText: diff.afterText,
      aiSummary: diff.aiSummary,
      businessImpact: diff.businessImpact,
    });

    storage.createActivityLog({
      monitorId: monitor.id,
      action: "auto_scan",
      createdAt: now,
      details: `Automatic scan — change detected: ${diff.changeType} (${diff.severity})`,
      scanSource: "automatic",
    });

    // Create alert
    const changeAlert = storage.createAlert({
      userId: monitor.userId,
      monitorId: monitor.id,
      changeEventId: event.id,
      type: "change",
      severity: diff.severity,
      title: `${monitor.name}: ${diff.changeType} change detected`,
      message: diff.aiSummary,
      read: 0,
      scanSource: "automatic",
      createdAt: now,
    });
    // Trigger notification delivery
    processAlertDelivery(changeAlert).catch(() => {});

    log(`[scheduler] Change detected on "${monitor.name}": ${diff.changeType} (${diff.severity})`, "scheduler");
  } catch (err: any) {
    // Restore to previous status or error
    storage.updateMonitor(monitor.id, { status: "error" });
    log(`[scheduler] Error scanning "${monitor.name}": ${err?.message}`, "scheduler");
  }
}

async function tick() {
  if (isRunning) return; // prevent overlapping ticks
  isRunning = true;
  lastTickAt = new Date().toISOString();

  try {
    const now = new Date().toISOString();
    const dueMonitors = storage.getMonitorsDueForScan(now);

    if (dueMonitors.length > 0) {
      log(`[scheduler] ${dueMonitors.length} monitor(s) due for automatic scan`, "scheduler");
    }

    for (const monitor of dueMonitors) {
      try {
        await runScanForMonitor(monitor);
        scansSinceStart++;
      } catch (err: any) {
        log(`[scheduler] Unhandled error for monitor ${monitor.id}: ${err?.message}`, "scheduler");
      }
      // Small delay between monitors to avoid hammering
      await new Promise((r) => setTimeout(r, 2000));
    }
  } catch (err: any) {
    log(`[scheduler] Tick error: ${err?.message}`, "scheduler");
  } finally {
    isRunning = false;
  }
}

export function startScheduler() {
  if (intervalHandle) return;
  log("[scheduler] Starting automatic scan scheduler (interval: 60s)", "scheduler");
  // Run first tick after a short delay to let the server settle
  setTimeout(() => tick(), 5000);
  intervalHandle = setInterval(tick, TICK_INTERVAL_MS);
}

export function stopScheduler() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
    log("[scheduler] Scheduler stopped", "scheduler");
  }
}

export function getSchedulerStatus() {
  return {
    running: intervalHandle !== null,
    lastTickAt,
    scansSinceStart,
    intervalMs: TICK_INTERVAL_MS,
  };
}
