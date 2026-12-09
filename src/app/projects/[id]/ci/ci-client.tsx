"use client";
import { Check, Copy, KeyRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Key = { id: string; name: string; prefix: string; lastUsedAt: string | null; revokedAt: string | null; createdAt: string };

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label="Copy"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
    </Button>
  );
}

function Snippet({ title, code }: { title: string; code: string }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <p className="text-sm font-medium">{title}</p>
        <CopyButton text={code} />
      </div>
      <pre className="overflow-x-auto rounded-[var(--radius-control)] border border-border bg-surface-2 p-3 font-mono text-xs leading-relaxed">
        {code}
      </pre>
    </div>
  );
}

export function CiClient({ projectId, appUrl }: { projectId: string; appUrl: string }) {
  const [keys, setKeys] = useState<Key[]>([]);
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/keys`);
    if (res.ok) setKeys((await res.json()).keys);
  }, [projectId]);

  useEffect(() => {
    let live = true;
    fetch(`/api/projects/${projectId}/keys`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (live && body) setKeys(body.keys);
      });
    return () => {
      live = false;
    };
  }, [projectId]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch(`/api/projects/${projectId}/keys`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) return setError("Couldn't create the key.");
    setFresh((await res.json()).key);
    setName("");
    void load();
  }

  async function revoke(id: string) {
    await fetch(`/api/projects/${projectId}/keys`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    void load();
  }

  const cli = `export BACKBONE_URL=${appUrl}
export BACKBONE_API_KEY=bb_live_...   # from a CI secret, never committed
node cli/backbone.js run --project ${projectId} --threshold 80 --max-drop 5`;

  const workflow = `# .github/workflows/backbone.yml (full example in the repo: .github/workflows/backbone-example.yml)
on: pull_request
jobs:
  backbone:
    runs-on: ubuntu-latest
    permissions: { pull-requests: write }
    steps:
      - uses: actions/checkout@v4
      - run: node cli/backbone.js run --project \${{ vars.BACKBONE_PROJECT }} --threshold 80 --max-drop 5
        env:
          BACKBONE_URL: \${{ vars.BACKBONE_URL }}
          BACKBONE_API_KEY: \${{ secrets.BACKBONE_API_KEY }}
      - if: always()
        run: gh pr comment \${{ github.event.pull_request.number }} --body-file backbone-summary.md
        env: { GH_TOKEN: \${{ github.token }} }`;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2">
          <KeyRound className="size-4 text-muted" aria-hidden />
          <h2 className="font-semibold">API keys</h2>
        </div>
        <p className="text-xs text-muted">
          Project ID: <span className="font-mono">{projectId}</span>
        </p>
        <form onSubmit={create} className="flex gap-2">
          <Input placeholder="Key name, e.g. GitHub Actions" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
          <Button type="submit" disabled={!name.trim()}>
            Create
          </Button>
        </form>
        {error && <p className="text-sm text-conceded">{error}</p>}
        {fresh && (
          <div className="rounded-[var(--radius-control)] border border-partial bg-partial-soft p-3 text-sm">
            <p className="mb-2 font-medium">Copy this key now. It won&apos;t be shown again.</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 break-all font-mono text-xs">{fresh}</code>
              <CopyButton text={fresh} />
            </div>
          </div>
        )}
        {keys.length === 0 ? (
          <p className="text-sm text-muted">No keys yet.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {keys.map((k) => (
              <li key={k.id} className="flex items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">{k.name}</p>
                  <p className="font-mono text-xs text-muted">
                    {k.prefix}… · {k.lastUsedAt ? `used ${new Date(k.lastUsedAt).toLocaleDateString()}` : "never used"}
                  </p>
                </div>
                {k.revokedAt ? (
                  <span className="text-xs text-muted">revoked</span>
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => revoke(k.id)}>
                    Revoke
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Use it in CI</h2>
        <Snippet title="CLI" code={cli} />
        <Snippet title="GitHub Action" code={workflow} />
        <p className="text-xs text-muted">
          Exit code 1 when the score is below the threshold, or when a statistically significant drop larger than --max-drop
          is detected versus the last finished run.
        </p>
      </Card>
    </div>
  );
}
