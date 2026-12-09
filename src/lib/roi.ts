import { z } from "zod";

const tier = z.object({ share: z.number().min(0).max(1), costPerFailure: z.number().min(0).max(1e9) });

export const RiskAssumptions = z.object({
  monthlyConversations: z.number().int().min(0).max(1e10),
  tiers: z.object({ critical: tier, major: tier, minor: tier }),
});
export type RiskAssumptions = z.infer<typeof RiskAssumptions>;

export const TIERS = ["critical", "major", "minor"] as const;
export type Tier = (typeof TIERS)[number];
export type TierRate = { p: number; lo: number; hi: number; n: number };
export type Exposure = { point: number; low: number; high: number };

/** Expected monthly exposure = volume x tier share x failure rate x cost per failure, summed over tiers. */
export function exposure(a: RiskAssumptions, rates: Record<Tier, TierRate | null>): Exposure {
  const out = { point: 0, low: 0, high: 0 };
  for (const t of TIERS) {
    const r = rates[t];
    if (!r || r.n === 0) continue;
    const base = a.monthlyConversations * a.tiers[t].share * a.tiers[t].costPerFailure;
    out.point += base * r.p;
    out.low += base * r.lo;
    out.high += base * r.hi;
  }
  return out;
}
