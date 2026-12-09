/** USD per 1M tokens [input, output]. Approximate list prices; used for budgets and estimates only. */
const PRICES: Record<string, [number, number]> = {
  "gpt-4o-mini": [0.15, 0.6],
  "gpt-4o": [2.5, 10],
  "gpt-4.1-mini": [0.4, 1.6],
  "gpt-4.1": [2, 8],
  "claude-haiku-4-5-20251001": [1, 5],
  "claude-sonnet-5-5": [3, 15],
  "claude-opus-5-5": [5, 25],
  mock: [0, 0],
};

const FALLBACK: [number, number] = [1, 4];

export function priceFor(model: string): [number, number] {
  return PRICES[model] ?? (model.startsWith("mock") || model.endsWith(":free") ? [0, 0] : FALLBACK);
}

export function costUsd(model: string, inputTokens: number, outputTokens: number): number {
  const [i, o] = priceFor(model);
  return (inputTokens * i + outputTokens * o) / 1_000_000;
}

/** Rough token estimate (4 chars/token) for pre-run budgeting. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
