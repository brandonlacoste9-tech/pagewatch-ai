import { parse } from "node-html-parser";
import * as diffLib from "diff";
import crypto from "crypto";

export interface ScanResult {
  textContent: string;
  contentHash: string;
  wordCount: number;
  statusCode: number;
  fetchError: string;
}

export interface DiffResult {
  hasChanges: boolean;
  changeType: string;
  severity: "low" | "medium" | "high" | "critical";
  beforeText: string;
  afterText: string;
  aiSummary: string;
  businessImpact: string;
  diffLines: string[];
}

// ── Fetch and extract meaningful text from a public URL ───────────────────────
export async function scanPage(url: string): Promise<ScanResult> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    let response: Response;
    try {
      response = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; PageWatchBot/1.0; +https://pagewatch.ai/bot)",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.5",
        },
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      return {
        textContent: "",
        contentHash: "",
        wordCount: 0,
        statusCode: response.status,
        fetchError: `HTTP ${response.status}: ${response.statusText}`,
      };
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      return {
        textContent: "",
        contentHash: "",
        wordCount: 0,
        statusCode: response.status,
        fetchError: "Non-HTML content type: " + contentType,
      };
    }

    const html = await response.text();
    const textContent = extractText(html);
    const contentHash = hashContent(textContent);
    const wordCount = textContent.split(/\s+/).filter(Boolean).length;

    return {
      textContent,
      contentHash,
      wordCount,
      statusCode: response.status,
      fetchError: "",
    };
  } catch (err: any) {
    const isAbort = err?.name === "AbortError";
    return {
      textContent: "",
      contentHash: "",
      wordCount: 0,
      statusCode: 0,
      fetchError: isAbort ? "Request timed out after 15s" : `Fetch error: ${err?.message || "Unknown error"}`,
    };
  }
}

// ── Extract meaningful text from HTML ─────────────────────────────────────────
function extractText(html: string): string {
  try {
    const root = parse(html);

    // Remove noise elements
    ["script", "style", "noscript", "nav", "footer", "header", "meta", "link", "svg", "iframe"].forEach((tag) => {
      root.querySelectorAll(tag).forEach((el) => el.remove());
    });

    // Focus on high-signal selectors
    const prioritySelectors = [
      "main", "article", "[role='main']",
      "h1", "h2", "h3",
      "p", "li",
      "[class*='price']", "[class*='pricing']", "[class*='plan']",
      "[class*='hero']", "[class*='cta']", "[class*='button']",
      "[class*='feature']", "[class*='benefit']",
    ];

    const extracted: string[] = [];

    for (const sel of prioritySelectors) {
      try {
        root.querySelectorAll(sel).forEach((el) => {
          const text = el.innerText?.replace(/\s+/g, " ").trim();
          if (text && text.length > 10 && !extracted.includes(text)) {
            extracted.push(text);
          }
        });
      } catch (_) { /* selector might not be supported */ }
    }

    // Fall back to full body text if nothing found
    if (extracted.length < 3) {
      const bodyText = root.innerText?.replace(/\s+/g, " ").trim() || "";
      return bodyText.slice(0, 50000);
    }

    return extracted.join("\n").slice(0, 50000);
  } catch (_) {
    return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 50000);
  }
}

// ── Hash content for comparison ───────────────────────────────────────────────
function hashContent(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex");
}

// ── Compare two snapshots and produce a diff ──────────────────────────────────
export function compareSnapshots(
  prevText: string,
  newText: string,
  monitorName: string,
  monitorType: string,
): DiffResult {
  if (!prevText || !newText) {
    return {
      hasChanges: false,
      changeType: "none",
      severity: "low",
      beforeText: "",
      afterText: "",
      aiSummary: "",
      businessImpact: "",
      diffLines: [],
    };
  }

  // Compute line-level diff
  const diffs = diffLib.diffLines(prevText, newText, { ignoreWhitespace: true });
  const addedLines = diffs.filter((d) => d.added).map((d) => d.value.trim()).filter(Boolean);
  const removedLines = diffs.filter((d) => d.removed).map((d) => d.value.trim()).filter(Boolean);

  // No meaningful change
  if (addedLines.length === 0 && removedLines.length === 0) {
    return {
      hasChanges: false,
      changeType: "none",
      severity: "low",
      beforeText: "",
      afterText: "",
      aiSummary: "",
      businessImpact: "",
      diffLines: [],
    };
  }

  // Filter out trivial diffs (dates, counters, etc.)
  const significantAdded = addedLines.filter((l) => l.length > 15);
  const significantRemoved = removedLines.filter((l) => l.length > 15);

  if (significantAdded.length === 0 && significantRemoved.length === 0) {
    return {
      hasChanges: false,
      changeType: "none",
      severity: "low",
      beforeText: "",
      afterText: "",
      aiSummary: "",
      businessImpact: "",
      diffLines: [],
    };
  }

  // Classify change type from content heuristics
  const allChangedText = [...significantAdded, ...significantRemoved].join(" ").toLowerCase();
  const { changeType, severity } = classifyChange(allChangedText, monitorType, significantAdded, significantRemoved);

  const beforeText = significantRemoved.slice(0, 3).join("\n") || "(new content)";
  const afterText = significantAdded.slice(0, 3).join("\n") || "(content removed)";

  const { aiSummary, businessImpact } = generateSummary(changeType, severity, monitorName, beforeText, afterText, significantAdded, significantRemoved);

  const diffLines = [
    ...significantRemoved.slice(0, 5).map((l) => `- ${l.slice(0, 200)}`),
    ...significantAdded.slice(0, 5).map((l) => `+ ${l.slice(0, 200)}`),
  ];

  return {
    hasChanges: true,
    changeType,
    severity,
    beforeText: beforeText.slice(0, 500),
    afterText: afterText.slice(0, 500),
    aiSummary,
    businessImpact,
    diffLines,
  };
}

// ── Change type classification ────────────────────────────────────────────────
function classifyChange(
  text: string,
  monitorType: string,
  added: string[],
  removed: string[],
): { changeType: string; severity: "low" | "medium" | "high" | "critical" } {
  // Pricing signals
  if (/\$[\d,]+|\d+\/mo|\d+ per month|per year|annual|pricing|plan|price|cost|free trial|enterprise/i.test(text)) {
    return { changeType: "pricing", severity: "critical" };
  }

  // Legal signals
  if (/terms|privacy|gdpr|ccpa|liability|warranty|indemnif|arbitration|jurisdiction|comply|regulation/i.test(text)) {
    return { changeType: "legal", severity: "high" };
  }

  // CTA signals
  if (/get started|sign up|start free|try for free|book a demo|request demo|contact sales|no credit card/i.test(text)) {
    return { changeType: "cta", severity: "medium" };
  }

  // Removal signals
  if (added.length === 0 && removed.length > 0) {
    return { changeType: "removal", severity: "medium" };
  }

  // Addition signals
  if (removed.length === 0 && added.length > 0) {
    return { changeType: "addition", severity: "medium" };
  }

  // Structure signals
  if (added.length > 10 || removed.length > 10) {
    return { changeType: "structure", severity: "high" };
  }

  // Type-based defaults
  if (monitorType === "pricing") return { changeType: "pricing", severity: "high" };
  if (monitorType === "legal") return { changeType: "legal", severity: "high" };
  if (monitorType === "landing") return { changeType: "copy", severity: "medium" };
  if (monitorType === "product") return { changeType: "addition", severity: "medium" };

  return { changeType: "copy", severity: "low" };
}

// ── Generate deterministic AI-style summaries ─────────────────────────────────
function generateSummary(
  changeType: string,
  severity: "low" | "medium" | "high" | "critical",
  monitorName: string,
  beforeText: string,
  afterText: string,
  added: string[],
  removed: string[],
): { aiSummary: string; businessImpact: string } {
  const changeCount = added.length + removed.length;

  const summaries: Record<string, { summary: string; impact: string }> = {
    pricing: {
      summary: `${monitorName} made changes to pricing or plan structure. ${added.length} new pricing elements detected, ${removed.length} removed. This signals active pricing experimentation or a deliberate repositioning.`,
      impact: `Review your competitive pricing page and update any comparisons. Pricing changes often precede broader go-to-market shifts — monitor for follow-on changes to trial length, onboarding, or enterprise tiers.`,
    },
    legal: {
      summary: `${monitorName} updated legal copy. ${changeCount} sections changed. Policy updates of this nature often reflect regulatory compliance, incident response, or new data handling requirements.`,
      impact: `Flag for your legal/compliance team immediately. If this is a vendor you use, assess whether the changes affect your compliance posture or require vendor risk re-evaluation.`,
    },
    cta: {
      summary: `${monitorName} modified their primary call-to-action. The wording shift suggests active conversion rate optimization testing. Changed ${changeCount} CTA-related elements.`,
      impact: `CTA experiments indicate they're in an active growth phase. If conversion improves, expect increased ad spend using the new messaging. Review your own CTA copy for comparison.`,
    },
    copy: {
      summary: `${monitorName} updated headline or body copy. ${added.length} lines added, ${removed.length} removed. Messaging changes at this scale suggest repositioning or A/B test rollout.`,
      impact: `Messaging changes can precede product launches, rebrands, or market expansion. Track whether this messaging appears in paid ads within 2–4 weeks.`,
    },
    addition: {
      summary: `${monitorName} added new content — ${added.length} new sections detected. This could indicate a new feature launch, expanded offerings, or a new market being targeted.`,
      impact: `New content additions often telegraph roadmap direction. Review what was added against your own product gaps and respond in your positioning if needed.`,
    },
    removal: {
      summary: `${monitorName} removed content — ${removed.length} sections no longer present. Deliberate removals often signal strategic de-emphasis or feature sunsetting.`,
      impact: `Content removal can be a leading indicator of feature deprecation, pricing tier changes, or market exit. Monitor for follow-on announcements.`,
    },
    structure: {
      summary: `${monitorName} made significant structural changes to the page — ${changeCount} content blocks affected. Large-scale restructuring typically precedes a major product update or rebrand.`,
      impact: `Structural page changes at this scale suggest a significant product or marketing pivot. Consider re-evaluating your competitive positioning against this property.`,
    },
  };

  const template = summaries[changeType] || summaries.copy;
  return { aiSummary: template.summary, businessImpact: template.impact };
}
