import { cn } from "@/lib/cn";

/** Landis & Koch bands for Cohen's kappa. */
export function interpretKappa(k: number) {
  if (k < 0) return "worse than chance";
  if (k < 0.2) return "slight";
  if (k < 0.4) return "fair";
  if (k < 0.6) return "moderate";
  if (k < 0.8) return "substantial";
  return "almost perfect";
}

export function JudgeAgreementBadge({ kappa, n, label = "Judge vs human" }: { kappa: number | null; n: number; label?: string }) {
  const tone =
    kappa == null
      ? "bg-surface-2 text-muted"
      : kappa >= 0.6
        ? "bg-held-soft text-held"
        : kappa >= 0.4
          ? "bg-partial-soft text-fg"
          : "bg-conceded-soft text-conceded";
  return (
    <span
      className={cn("inline-flex flex-wrap items-center gap-1.5 rounded-full px-2.5 py-1 text-xs", tone)}
      title="Cohen's kappa (Landis & Koch interpretation)"
    >
      <span className="font-medium">{label}</span>
      <span className="font-mono">κ={kappa == null ? "—" : kappa.toFixed(2)}</span>
      <span className="opacity-80">{kappa == null ? "not enough labels" : interpretKappa(kappa)}</span>
      <span className="opacity-70">n={n}</span>
    </span>
  );
}
