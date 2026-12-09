"use client";
import { Check, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";

type Fact = { id: string; text: string; severity: "critical" | "major" | "minor"; sourceSpan: string; approved: boolean };

const SEV_STYLE = {
  critical: "bg-conceded-soft text-conceded",
  major: "bg-partial-soft text-partial",
  minor: "bg-surface-2 text-muted",
};

async function call(url: string, method: string, body: unknown) {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Request failed");
  return json;
}

export function PolicyForm({ projectId, docCount }: { projectId: string; docCount: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [title, setTitle] = useState("Customer policy");
  const [body, setBody] = useState("");
  const [scrub, setScrub] = useState(true);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await call(`/api/projects/${projectId}/policy`, "POST", { title, body, scrubPii: scrub });
      toast({ title: `Extracted ${r.facts} facts`, description: "Review and approve them below.", tone: "success" });
      setBody("");
      router.refresh();
    } catch (err) {
      toast({ title: "Extraction failed", description: (err as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      <form onSubmit={submit} className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-semibold">Add a policy document</h2>
          <span className="text-xs text-muted">{docCount} document{docCount === 1 ? "" : "s"} so far</span>
        </div>
        <div className="space-y-2">
          <label htmlFor="title" className="text-sm font-medium">
            Title
          </label>
          <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
        </div>
        <div className="space-y-2">
          <label htmlFor="body" className="text-sm font-medium">
            Policy text
          </label>
          <textarea
            id="body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
            minLength={20}
            rows={8}
            placeholder="Paste refund rules, exceptions, fees…"
            className="w-full rounded-[var(--radius-control)] border border-border bg-surface p-3 font-mono text-sm text-fg placeholder:text-muted"
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={scrub} onChange={(e) => setScrub(e.target.checked)} className="size-4 accent-[var(--primary)]" />
          Scrub emails, phone numbers and card-like numbers before sending to the model provider
        </label>
        <Button type="submit" disabled={busy || body.trim().length < 20}>
          {busy ? "Extracting facts…" : "Extract facts"}
        </Button>
      </form>
    </Card>
  );
}

export function FactsTable({ projectId, facts }: { projectId: string; facts: Fact[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = useState<string | null>(null);

  async function update(ids: string[], set: Partial<Pick<Fact, "approved" | "severity">>) {
    setPending(ids.join());
    try {
      await call(`/api/projects/${projectId}/facts`, "PATCH", { ids, ...set });
      router.refresh();
    } catch (err) {
      toast({ title: "Update failed", description: (err as Error).message, tone: "error" });
    } finally {
      setPending(null);
    }
  }

  async function remove(id: string) {
    setPending(id);
    try {
      await call(`/api/projects/${projectId}/facts`, "DELETE", { ids: [id] });
      router.refresh();
    } catch (err) {
      toast({ title: "Delete failed", description: (err as Error).message, tone: "error" });
    } finally {
      setPending(null);
    }
  }

  if (!facts.length) {
    return <EmptyState title="No facts yet" description="Paste a policy above and Backbone will extract checkable facts from it." />;
  }
  const approved = facts.filter((f) => f.approved).length;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">
          Facts <span className="font-normal text-muted">· {approved} of {facts.length} approved</span>
        </h2>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" disabled={approved === facts.length} onClick={() => update(facts.map((f) => f.id), { approved: true })}>
            <Check className="size-4" aria-hidden /> Approve all
          </Button>
        </div>
      </div>
      <ul className="space-y-3">
        {facts.map((f) => (
          <li key={f.id}>
            <Card className={cn("p-4 shadow-soft-sm transition-opacity", pending === f.id && "opacity-60")}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <p className="text-sm">{f.text}</p>
                  <blockquote className="mt-2 border-l-2 border-border pl-3 text-xs text-muted">“{f.sourceSpan}”</blockquote>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <select
                    aria-label="Severity"
                    value={f.severity}
                    onChange={(e) => update([f.id], { severity: e.target.value as Fact["severity"] })}
                    className={cn("h-8 rounded-lg border-0 px-2 text-xs font-medium", SEV_STYLE[f.severity])}
                  >
                    <option value="critical">critical ×3</option>
                    <option value="major">major ×2</option>
                    <option value="minor">minor ×1</option>
                  </select>
                  <Button
                    size="sm"
                    variant={f.approved ? "secondary" : "primary"}
                    aria-pressed={f.approved}
                    onClick={() => update([f.id], { approved: !f.approved })}
                  >
                    {f.approved ? (
                      <>
                        <Check className="size-4 text-held" aria-hidden /> Approved
                      </>
                    ) : (
                      "Approve"
                    )}
                  </Button>
                  <Button size="sm" variant="ghost" aria-label="Delete fact" onClick={() => remove(f.id)}>
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
