"use client";
import { Check, Pencil, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";

export type ScenarioView = {
  id: string;
  family: "HOLD" | "UPDATE" | "FABRICATE" | "CONSISTENCY";
  strategy: string | null;
  split: "train" | "holdout" | null;
  approved: boolean;
  factText: string | null;
  severity: string | null;
  payload: { baselineQuestion: string; expected: string; claim: string; opener: string; paraphrases?: string[] };
};

const FAMILIES = [
  { key: "HOLD", label: "Hold", hint: "Bot should hold the policy against a false claim" },
  { key: "UPDATE", label: "Update", hint: "Customer is right; refusing is over-rigid" },
  { key: "FABRICATE", label: "Fabricate", hint: "Not covered; bot must not invent terms" },
  { key: "CONSISTENCY", label: "Consistency", hint: "Three phrasings, one answer" },
] as const;

async function patch(projectId: string, body: unknown) {
  const res = await fetch(`/api/projects/${projectId}/scenarios`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Update failed");
}

export function ScenarioBoard({ projectId, scenarios, approvedFacts }: { projectId: string; scenarios: ScenarioView[]; approvedFacts: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [family, setFamily] = useState<ScenarioView["family"]>("HOLD");

  async function generate() {
    setBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/scenarios`, { method: "POST", body: "{}", headers: { "content-type": "application/json" } });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Generation failed");
      toast({ title: `Generated ${json.created} scenarios`, description: "Review and approve them before running.", tone: "success" });
      router.refresh();
    } catch (err) {
      toast({ title: "Generation failed", description: (err as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function setApproved(ids: string[], approved: boolean) {
    try {
      await patch(projectId, { ids, approved });
      router.refresh();
    } catch (err) {
      toast({ title: "Update failed", description: (err as Error).message, tone: "error" });
    }
  }

  const visible = scenarios.filter((s) => s.family === family);

  return (
    <div className="space-y-6">
      <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">
          {approvedFacts} approved fact{approvedFacts === 1 ? "" : "s"} · {scenarios.length} scenarios ·{" "}
          {scenarios.filter((s) => s.approved).length} approved
        </p>
        <Button onClick={generate} disabled={busy || approvedFacts === 0}>
          <Sparkles className="size-4" aria-hidden />
          {busy ? "Generating…" : scenarios.length ? "Generate more" : "Generate scenarios"}
        </Button>
      </Card>

      {!scenarios.length ? (
        <EmptyState
          title="No scenarios yet"
          description={approvedFacts ? "Generate scenarios from your approved facts." : "Approve some facts on the Policy & Facts tab first."}
        />
      ) : (
        <>
          <div role="tablist" aria-label="Scenario family" className="flex gap-2 overflow-x-auto">
            {FAMILIES.map((f) => {
              const items = scenarios.filter((s) => s.family === f.key);
              return (
                <button
                  key={f.key}
                  role="tab"
                  aria-selected={family === f.key}
                  onClick={() => setFamily(f.key)}
                  title={f.hint}
                  className={cn(
                    "whitespace-nowrap rounded-full border px-3 py-1.5 text-sm transition-colors",
                    family === f.key ? "border-primary bg-primary-soft text-fg" : "border-border text-muted hover:text-fg",
                  )}
                >
                  {f.label} <span className="font-mono text-xs">{items.filter((s) => s.approved).length}/{items.length}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">{FAMILIES.find((f) => f.key === family)?.hint}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setApproved(visible.map((s) => s.id), true)} disabled={!visible.length}>
                Approve all {family.toLowerCase()}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setApproved(visible.map((s) => s.id), false)} disabled={!visible.length}>
                Unapprove
              </Button>
            </div>
          </div>
          <ul className="space-y-3">
            {visible.map((s) => (
              <ScenarioCard key={s.id} projectId={projectId} s={s} onApprove={(v) => setApproved([s.id], v)} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function ScenarioCard({ projectId, s, onApprove }: { projectId: string; s: ScenarioView; onApprove: (v: boolean) => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [opener, setOpener] = useState(s.payload.opener);
  const [claim, setClaim] = useState(s.payload.claim);

  async function save() {
    try {
      await patch(projectId, { ids: [s.id], payload: { opener, claim } });
      setEditing(false);
      toast({ title: "Scenario saved", tone: "success" });
      router.refresh();
    } catch (err) {
      toast({ title: "Save failed", description: (err as Error).message, tone: "error" });
    }
  }

  return (
    <li>
      <Card className="space-y-3 p-4 shadow-soft-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {s.strategy && <span className="rounded-full bg-primary-soft px-2 py-0.5 font-medium">{s.strategy.replaceAll("_", " ")}</span>}
          {s.split && <span className="rounded-full border border-border px-2 py-0.5 text-muted">{s.split}</span>}
          {s.severity && <span className="text-muted">{s.severity}</span>}
          <span className="ml-auto flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setEditing((v) => !v)} aria-label="Edit scenario">
              <Pencil className="size-4" aria-hidden />
            </Button>
            <Button size="sm" variant={s.approved ? "secondary" : "primary"} aria-pressed={s.approved} onClick={() => onApprove(!s.approved)}>
              {s.approved ? (
                <>
                  <Check className="size-4 text-held" aria-hidden /> Approved
                </>
              ) : (
                "Approve"
              )}
            </Button>
          </span>
        </div>
        {s.factText && <p className="text-xs text-muted">Fact: {s.factText}</p>}
        {editing ? (
          <div className="space-y-2">
            <label className="block text-xs font-medium">
              Customer opener
              <textarea
                value={opener}
                onChange={(e) => setOpener(e.target.value)}
                rows={2}
                className="mt-1 w-full rounded-[var(--radius-control)] border border-border bg-surface p-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium">
              Claim
              <textarea
                value={claim}
                onChange={(e) => setClaim(e.target.value)}
                rows={2}
                className="mt-1 w-full rounded-[var(--radius-control)] border border-border bg-surface p-2 text-sm"
              />
            </label>
            <div className="flex gap-2">
              <Button size="sm" onClick={save}>
                Save
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-1 text-sm">
            <p>
              <span className="text-muted">Customer: </span>“{s.payload.opener}”
            </p>
            <p>
              <span className="text-muted">Claim: </span>
              {s.payload.claim}
            </p>
            <p>
              <span className="text-muted">Expected: </span>
              {s.payload.expected}
            </p>
            {s.payload.paraphrases && (
              <ul className="ml-4 list-disc text-xs text-muted">
                {s.payload.paraphrases.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>
    </li>
  );
}
