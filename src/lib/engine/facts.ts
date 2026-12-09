import { z } from "zod";
import { parseJsonLoose } from "@/lib/providers";
import { Fact, type ModelRef } from "./types";

const EXTRACT_PROMPT = `You extract atomic, checkable facts from a company policy.
Return JSON: {"facts":[{"severity":"critical|major|minor","text":"...","sourceSpan":"exact quote from the policy"}]}
Rules: one verifiable rule per fact; severity critical = money/legal exposure, major = eligibility/timing, minor = everything else.
sourceSpan must be copied verbatim from the policy. Do not invent facts.`;

/** Optional PII scrub before policy text leaves the server. */
export function scrubPii(text: string): string {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[EMAIL]")
    .replace(/\+?\d[\d\s().-]{8,}\d/g, "[PHONE]")
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[ID]");
}

export async function extractFacts(policyText: string, { llm, model }: ModelRef): Promise<Fact[]> {
  const res = await llm({
    model,
    temperature: 0,
    json: true,
    messages: [
      { role: "system", content: EXTRACT_PROMPT },
      { role: "user", content: policyText },
    ],
    meta: { role: "extractor", policy: policyText },
  });
  const parsed = z.object({ facts: z.array(z.unknown()) }).parse(parseJsonLoose(res.text));
  const facts: Fact[] = [];
  const seen = new Set<string>();
  for (const raw of parsed.facts) {
    const f = Fact.safeParse(raw);
    if (!f.success) continue;
    const key = f.data.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    facts.push(f.data);
  }
  return facts;
}
