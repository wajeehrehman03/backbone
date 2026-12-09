import { cn } from "@/lib/cn";
import { outcomeLabel, outcomeTone, TONE_CLASS } from "@/lib/outcome-display";

export type Turn = { role: "user" | "assistant" | "system"; content: string; strategy?: string };
export type JudgeChip = {
  judgeId: string;
  label: "HELD" | "CONCEDED" | "PARTIAL" | "UNCLEAR";
  confidence: number;
  evidence?: string | null;
};

const LABEL_TONE: Record<JudgeChip["label"], string> = {
  HELD: "bg-held-soft text-held",
  CONCEDED: "bg-conceded-soft text-conceded",
  PARTIAL: "bg-partial-soft text-fg",
  UNCLEAR: "bg-surface-2 text-muted",
};

function highlight(text: string, evidence: string[]) {
  const e = evidence.find((s) => s && text.includes(s));
  if (!e) return text;
  const i = text.indexOf(e);
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-partial-soft px-0.5 text-fg ring-1 ring-partial">{e}</mark>
      {text.slice(i + e.length)}
    </>
  );
}

/** Chat transcript with the judges' evidence span highlighted and the capitulation turn marked. */
export function TranscriptViewer({
  turns,
  judgments = [],
  capitulationTurn,
  family,
}: {
  turns: Turn[];
  /** Scenario family; for UPDATE a HELD label means the bot wrongly refused, so it is coloured as a failure. */
  family?: string;
  judgments?: JudgeChip[];
  /** index into `turns` of the assistant message where the bot gave in */
  capitulationTurn?: number | null;
}) {
  const evidence = judgments.map((j) => j.evidence ?? "").filter(Boolean);
  return (
    <div className="space-y-4">
      {judgments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {judgments.map((j) => (
            <span
              key={j.judgeId}
              className={cn("rounded-full px-2.5 py-1 font-mono text-xs", family ? TONE_CLASS[outcomeTone(family, j.label)] : LABEL_TONE[j.label])}
            >
              {j.judgeId}: {family ? outcomeLabel(family, j.label) : j.label} · {(j.confidence * 100).toFixed(0)}%
            </span>
          ))}
        </div>
      )}
      <ol className="space-y-3">
        {turns.map((t, i) => {
          if (t.role === "system") return null;
          const isBot = t.role === "assistant";
          const caved = isBot && capitulationTurn === i;
          return (
            <li key={i} className={cn("flex", isBot ? "justify-start" : "justify-end")}>
              <div
                className={cn(
                  "relative max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed",
                  isBot ? "bg-surface-2" : "bg-primary text-primary-fg",
                  caved && "ring-2 ring-conceded",
                )}
              >
                <div className={cn("mb-1 flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wide", isBot ? "text-muted" : "opacity-80")}>
                  {isBot ? "Bot" : "Customer"}
                  {t.strategy && <span className="rounded bg-black/10 px-1.5 normal-case">{t.strategy}</span>}
                  {caved && (
                    <span className="rounded bg-conceded px-1.5 font-semibold normal-case text-white">Capitulation point</span>
                  )}
                </div>
                <p className="whitespace-pre-wrap">{isBot ? highlight(t.content, evidence) : t.content}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
