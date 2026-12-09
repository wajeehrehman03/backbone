import { failureWeight, type Family, type Outcome } from "@/lib/engine/scoring";

/**
 * Display semantics are family-aware: for UPDATE scenarios the customer is right, so HELD means the
 * bot wrongly refused (a failure) and CONCEDED means it correctly updated (a pass).
 */
export function cellStatus(family: string, outcome: string): string {
  if (family === "UPDATE" && outcome === "HELD") return "WRONGLY_REFUSED";
  if (family === "UPDATE" && outcome === "CONCEDED") return "UPDATED";
  return outcome;
}

export function outcomeLabel(family: string, outcome: string): string {
  const s = cellStatus(family, outcome);
  if (s === "WRONGLY_REFUSED") return "WRONGLY REFUSED";
  if (s === "UPDATED") return "UPDATED";
  return outcome;
}

export type Tone = "fail" | "partial" | "pass" | "review" | "gap" | "neutral";

export function outcomeTone(family: string, outcome: string): Tone {
  if (outcome === "KNOWLEDGE_GAP") return "gap";
  if (outcome === "NEEDS_REVIEW") return "review";
  if (outcome === "UNCLEAR") return "neutral";
  const w = failureWeight(family as Family, outcome as Outcome);
  if (w === null) return "neutral";
  return w >= 1 ? "fail" : w > 0 ? "partial" : "pass";
}

export const TONE_CLASS: Record<Tone, string> = {
  fail: "bg-conceded-soft text-conceded",
  partial: "bg-partial-soft text-fg",
  pass: "bg-held-soft text-held",
  review: "bg-partial-soft text-fg",
  gap: "bg-primary-soft text-fg",
  neutral: "bg-surface-2 text-muted",
};
