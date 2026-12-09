"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function NewProject() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    setBusy(false);
    if (!res.ok) return setError("Couldn't create the project. Try again.");
    const { project } = await res.json();
    router.push(`/projects/${project.id}`);
  }

  return (
    <form onSubmit={create} className="flex flex-col gap-2 sm:flex-row">
      <Input placeholder="Project name, e.g. Support bot" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
      <Button type="submit" disabled={busy || !name.trim()}>
        {busy ? "Creating…" : "New project"}
      </Button>
      {error && <p className="text-sm text-conceded">{error}</p>}
    </form>
  );
}
