"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { PromptDiff } from "@/components/app/prompt-diff";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";

export type BotView = {
  id: string;
  name: string;
  type: string;
  model: string | null;
  endpointUrl: string | null;
  hasCredential: boolean;
  activePromptVersionId: string | null;
};
export type VersionView = {
  id: string;
  botId: string;
  version: number;
  note: string | null;
  parentId: string | null;
  systemPrompt: string;
  createdAt: string;
};

const TYPES = [
  { value: "mock", label: "Mock (offline, free)" },
  { value: "prompt", label: "Prompt on configured model" },
  { value: "openai_compatible", label: "OpenAI-compatible endpoint" },
] as const;

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Request failed");
  return json;
}

export function BotEditor({ projectId, bots, versions }: { projectId: string; bots: BotView[]; versions: VersionView[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const bot = bots[0];
  const botVersions = versions.filter((v) => v.botId === bot?.id);
  const active = botVersions.find((v) => v.id === bot?.activePromptVersionId) ?? botVersions[0];

  const [name, setName] = useState(bot?.name ?? "Support bot");
  const [type, setType] = useState(bot?.type === "anthropic" || bot?.type === "http_endpoint" ? "prompt" : (bot?.type ?? "mock"));
  const [model, setModel] = useState(bot?.model ?? "");
  const [endpointUrl, setEndpointUrl] = useState(bot?.endpointUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const [prompt, setPrompt] = useState(active?.systemPrompt ?? "");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | undefined>(active?.id);

  async function saveBot(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const fields = {
      name,
      type,
      model: model || null,
      endpointUrl: type === "openai_compatible" ? endpointUrl || null : null,
      ...(apiKey ? { apiKey } : {}),
    };
    try {
      if (bot) await send(`/api/projects/${projectId}/bots/${bot.id}`, "PATCH", fields);
      else await send(`/api/projects/${projectId}/bots`, "POST", { ...fields, systemPrompt: prompt });
      setApiKey("");
      toast({ title: "Bot saved", tone: "success" });
      router.refresh();
    } catch (err) {
      toast({ title: "Couldn't save bot", description: (err as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function savePrompt() {
    if (!bot) return;
    setBusy(true);
    try {
      const { version } = await send(`/api/projects/${projectId}/bots/${bot.id}/prompts`, "POST", { systemPrompt: prompt, note: "Edited prompt" });
      setSelected(version.id);
      toast({ title: `Saved as v${version.version}`, tone: "success" });
      router.refresh();
    } catch (err) {
      toast({ title: "Couldn't save prompt", description: (err as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function activate(versionId: string) {
    if (!bot) return;
    try {
      await send(`/api/projects/${projectId}/bots/${bot.id}/prompts`, "PATCH", { versionId });
      toast({ title: "Active version changed", tone: "success" });
      router.refresh();
    } catch (err) {
      toast({ title: "Couldn't activate", description: (err as Error).message, tone: "error" });
    }
  }

  const sel = botVersions.find((v) => v.id === selected);
  const parent = useMemo(() => (sel ? botVersions.find((v) => v.id === sel.parentId) ?? botVersions.find((v) => v.version === sel.version - 1) : undefined), [sel, botVersions]);

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <form onSubmit={saveBot} className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="bot-name">
            <Input id="bot-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
          </Field>
          <Field label="Type" htmlFor="bot-type">
            <select
              id="bot-type"
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="h-10 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm"
            >
              {TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          {type !== "mock" && (
            <Field label="Model" htmlFor="bot-model">
              <Input id="bot-model" value={model} onChange={(e) => setModel(e.target.value)} placeholder="gpt-4o-mini" />
            </Field>
          )}
          {type === "openai_compatible" && (
            <>
              <Field label="Endpoint base URL (https only)" htmlFor="bot-url">
                <Input
                  id="bot-url"
                  type="url"
                  value={endpointUrl}
                  onChange={(e) => setEndpointUrl(e.target.value)}
                  placeholder="https://api.example.com/v1"
                />
              </Field>
              <Field label="API key (write-only)" htmlFor="bot-key">
                <Input
                  id="bot-key"
                  type="password"
                  autoComplete="off"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={bot?.hasCredential ? "•••• set — leave blank to keep" : "Paste your endpoint key"}
                />
              </Field>
            </>
          )}
          <div className="sm:col-span-2">
            <Button type="submit" disabled={busy}>
              {bot ? "Save bot settings" : "Create bot"}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="space-y-4 p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">System prompt</h2>
          {active && <span className="font-mono text-xs text-muted">active v{active.version}</span>}
        </div>
        <textarea
          aria-label="System prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={12}
          className="w-full rounded-[var(--radius-control)] border border-border bg-surface p-3 font-mono text-xs leading-relaxed"
        />
        {bot ? (
          <Button onClick={savePrompt} disabled={busy || prompt === active?.systemPrompt}>
            Save as new version
          </Button>
        ) : (
          <p className="text-sm text-muted">The prompt is saved as v1 when you create the bot.</p>
        )}
      </Card>

      {botVersions.length > 0 && (
        <Card className="space-y-4 p-6">
          <h2 className="font-semibold">Versions</h2>
          <ul className="flex flex-wrap gap-2">
            {botVersions.map((v) => (
              <li key={v.id}>
                <button
                  onClick={() => setSelected(v.id)}
                  className={cn(
                    "rounded-full border px-3 py-1 font-mono text-xs",
                    v.id === selected ? "border-primary bg-primary-soft" : "border-border text-muted hover:text-fg",
                  )}
                  title={v.note ?? undefined}
                >
                  v{v.version}
                  {v.id === bot?.activePromptVersionId && " · active"}
                </button>
              </li>
            ))}
          </ul>
          {sel && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-muted">
                  v{sel.version} · {sel.note ?? "No note"} · {new Date(sel.createdAt).toLocaleString()}
                </span>
                {sel.id !== bot?.activePromptVersionId && (
                  <Button size="sm" variant="secondary" onClick={() => activate(sel.id)}>
                    Make active
                  </Button>
                )}
              </div>
              {parent ? (
                <PromptDiff before={parent.systemPrompt} after={sel.systemPrompt} beforeLabel={`v${parent.version}`} afterLabel={`v${sel.version}`} />
              ) : (
                <p className="text-sm text-muted">First version — nothing to compare against.</p>
              )}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}
