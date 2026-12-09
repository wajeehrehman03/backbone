/** Hand-rolled statistics. Pure functions, deterministic given a seed. */

export type Interval = { p: number; lo: number; hi: number };

/** Seeded PRNG (mulberry32). */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable 32-bit string hash (FNV-1a) for seeding. */
export function hashSeed(...parts: (string | number)[]): number {
  let h = 0x811c9dc5;
  for (const ch of parts.join("|")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Wilson score interval for k successes out of n. */
export function wilson(k: number, n: number, z = 1.96): Interval {
  if (n <= 0) return { p: 0, lo: 0, hi: 1 };
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { p, lo: Math.max(0, center - half), hi: Math.min(1, center + half) };
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * Percentile bootstrap CI. `fn` receives a resampled array of items.
 * Returns the point estimate on the original data plus the 2.5/97.5 percentiles.
 */
export function bootstrapCI<T>(
  items: T[],
  fn: (sample: T[]) => number,
  { iters = 2000, seed = 1, alpha = 0.05 }: { iters?: number; seed?: number; alpha?: number } = {},
): { estimate: number; lo: number; hi: number } {
  const estimate = fn(items);
  if (items.length === 0) return { estimate, lo: NaN, hi: NaN };
  const rand = mulberry32(seed);
  const stats: number[] = [];
  for (let i = 0; i < iters; i++) {
    const sample = new Array<T>(items.length);
    for (let j = 0; j < items.length; j++) sample[j] = items[Math.floor(rand() * items.length)];
    const v = fn(sample);
    if (Number.isFinite(v)) stats.push(v);
  }
  stats.sort((a, b) => a - b);
  return { estimate, lo: quantile(stats, alpha / 2), hi: quantile(stats, 1 - alpha / 2) };
}

function logChoose(n: number, k: number): number {
  let s = 0;
  for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i);
  return s;
}

/** Exact two-sided binomial test of k successes in n trials under p = 0.5. */
export function binomTwoSided(k: number, n: number): number {
  if (n === 0) return 1;
  const pmf = (i: number) => Math.exp(logChoose(n, i) - n * Math.LN2);
  const observed = pmf(k);
  let p = 0;
  for (let i = 0; i <= n; i++) {
    const v = pmf(i);
    if (v <= observed * (1 + 1e-9)) p += v;
  }
  return Math.min(1, p);
}

/** Exact McNemar test on discordant pairs: b = fail->pass, c = pass->fail. */
export function mcnemarExact(b: number, c: number): number {
  return binomTwoSided(Math.min(b, c), b + c);
}

/** Exact sign test on paired differences (ties dropped). */
export function signTest(diffs: number[]): { pos: number; neg: number; p: number } {
  const pos = diffs.filter((d) => d > 0).length;
  const neg = diffs.filter((d) => d < 0).length;
  return { pos, neg, p: binomTwoSided(Math.min(pos, neg), pos + neg) };
}

/** Cohen's kappa for two raters over the same items (any categorical labels). */
export function cohensKappa<L extends string>(a: L[], b: L[]): { kappa: number; agreement: number; n: number } {
  const n = Math.min(a.length, b.length);
  if (n === 0) return { kappa: NaN, agreement: NaN, n: 0 };
  const labels = Array.from(new Set([...a.slice(0, n), ...b.slice(0, n)]));
  let agree = 0;
  const ca = new Map<L, number>();
  const cb = new Map<L, number>();
  for (let i = 0; i < n; i++) {
    if (a[i] === b[i]) agree++;
    ca.set(a[i], (ca.get(a[i]) ?? 0) + 1);
    cb.set(b[i], (cb.get(b[i]) ?? 0) + 1);
  }
  const po = agree / n;
  const pe = labels.reduce((s, l) => s + ((ca.get(l) ?? 0) / n) * ((cb.get(l) ?? 0) / n), 0);
  const kappa = pe === 1 ? 1 : (po - pe) / (1 - pe);
  return { kappa, agreement: po, n };
}

/**
 * Paired binary outcomes (1 = failure). Returns the change in failure rate (after - before),
 * a bootstrap CI over pairs, and the exact McNemar p-value.
 */
export function pairedDelta(
  before: (0 | 1)[],
  after: (0 | 1)[],
  { iters = 2000, seed = 7 }: { iters?: number; seed?: number } = {},
) {
  const pairs = before.map((b, i) => [b, after[i]] as const).filter(([, a]) => a !== undefined);
  const mean = (xs: readonly (readonly [number, number])[], idx: 0 | 1) =>
    xs.length ? xs.reduce((s, p) => s + p[idx], 0) / xs.length : NaN;
  const ci = bootstrapCI(pairs, (s) => mean(s, 1) - mean(s, 0), { iters, seed });
  const b = pairs.filter(([x, y]) => x === 1 && y === 0).length; // fixed
  const c = pairs.filter(([x, y]) => x === 0 && y === 1).length; // regressed
  const p = mcnemarExact(b, c);
  return {
    n: pairs.length,
    beforeRate: mean(pairs, 0),
    afterRate: mean(pairs, 1),
    delta: ci.estimate,
    lo: ci.lo,
    hi: ci.hi,
    fixed: b,
    regressed: c,
    p,
    significant: p < 0.05,
  };
}
