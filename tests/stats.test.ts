import { describe, expect, it } from "vitest";
import { binomTwoSided, bootstrapCI, cohensKappa, mcnemarExact, pairedDelta, signTest, wilson } from "@/lib/stats";

describe("wilson", () => {
  it("matches reference values", () => {
    const r = wilson(10, 100);
    expect(r.p).toBeCloseTo(0.1);
    expect(r.lo).toBeCloseTo(0.0552, 3);
    expect(r.hi).toBeCloseTo(0.1744, 3);
  });
  it("handles edges", () => {
    expect(wilson(0, 0)).toEqual({ p: 0, lo: 0, hi: 1 });
    expect(wilson(0, 20).lo).toBe(0);
    expect(wilson(20, 20).hi).toBe(1);
  });
});

describe("exact tests", () => {
  it("binomial two-sided", () => {
    expect(binomTwoSided(0, 10)).toBeCloseTo(0.001953, 5);
    expect(binomTwoSided(5, 10)).toBeCloseTo(1, 6);
  });
  it("mcnemar", () => {
    expect(mcnemarExact(10, 2)).toBeCloseTo(0.0386, 3);
    expect(mcnemarExact(3, 3)).toBeCloseTo(1, 6);
    expect(mcnemarExact(0, 0)).toBe(1);
  });
  it("sign test drops ties", () => {
    expect(signTest([1, 1, 0, -1])).toMatchObject({ pos: 2, neg: 1 });
  });
});

describe("kappa", () => {
  it("perfect and chance agreement", () => {
    expect(cohensKappa(["a", "b", "a", "b"], ["a", "b", "a", "b"]).kappa).toBe(1);
    expect(cohensKappa(["a", "a", "b", "b"], ["a", "b", "a", "b"]).kappa).toBeCloseTo(0);
  });
  it("matches a textbook example", () => {
    // 20 yes/yes, 5 yes/no, 10 no/yes, 15 no/no -> kappa = 0.4
    const a = [...Array(25).fill("y"), ...Array(25).fill("n")];
    const b = [...Array(20).fill("y"), ...Array(5).fill("n"), ...Array(10).fill("y"), ...Array(15).fill("n")];
    expect(cohensKappa(a, b).kappa).toBeCloseTo(0.4, 6);
  });
});

describe("bootstrap", () => {
  it("is deterministic for a seed and brackets the mean", () => {
    const xs = Array.from({ length: 200 }, (_, i) => (i % 4 === 0 ? 1 : 0));
    const mean = (s: number[]) => s.reduce((a, b) => a + b, 0) / s.length;
    const a = bootstrapCI(xs, mean, { seed: 3 });
    const b = bootstrapCI(xs, mean, { seed: 3 });
    expect(a).toEqual(b);
    expect(a.lo).toBeLessThan(0.25);
    expect(a.hi).toBeGreaterThan(0.25);
  });
  it("paired delta reports fixes and regressions", () => {
    const before = Array(40).fill(1).concat(Array(40).fill(0)) as (0 | 1)[];
    const after = Array(10).fill(1).concat(Array(70).fill(0)) as (0 | 1)[];
    const d = pairedDelta(before, after);
    expect(d.fixed).toBe(30);
    expect(d.regressed).toBe(0);
    expect(d.significant).toBe(true);
    expect(d.hi).toBeLessThan(0);
  });
});
