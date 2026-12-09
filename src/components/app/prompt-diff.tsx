import { cn } from "@/lib/cn";

export type DiffLine = { kind: "same" | "add" | "del"; text: string };

/** Line-level LCS diff. O(n*m), fine for system prompts. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split("\n");
  const b = after.split("\n");
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ kind: "same", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ kind: "del", text: a[i++] });
    else out.push({ kind: "add", text: b[j++] });
  }
  while (i < n) out.push({ kind: "del", text: a[i++] });
  while (j < m) out.push({ kind: "add", text: b[j++] });
  return out;
}

export function PromptDiff({
  before,
  after,
  beforeLabel = "Before",
  afterLabel = "After",
}: {
  before: string;
  after: string;
  beforeLabel?: string;
  afterLabel?: string;
}) {
  const lines = diffLines(before, after);
  const added = lines.filter((l) => l.kind === "add").length;
  const removed = lines.filter((l) => l.kind === "del").length;
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface">
      <div className="flex items-center justify-between border-b border-border px-4 py-2 text-xs text-muted">
        <span>
          {beforeLabel} → {afterLabel}
        </span>
        <span className="font-mono">
          <span className="text-held">+{added}</span> <span className="text-conceded">−{removed}</span>
        </span>
      </div>
      <pre className="max-h-[480px] overflow-auto py-2 font-mono text-xs leading-6">
        {lines.map((l, k) => (
          <div key={k} className={cn("flex px-4", l.kind === "add" && "bg-held-soft", l.kind === "del" && "bg-conceded-soft")}>
            <span
              className={cn(
                "w-5 shrink-0 select-none",
                l.kind === "add" ? "text-held" : l.kind === "del" ? "text-conceded" : "text-muted",
              )}
            >
              {l.kind === "add" ? "+" : l.kind === "del" ? "−" : " "}
            </span>
            <span className="whitespace-pre-wrap break-words">{l.text || " "}</span>
          </div>
        ))}
      </pre>
    </div>
  );
}
