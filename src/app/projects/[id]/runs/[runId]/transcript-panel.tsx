"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/app/skeleton";
import type { JudgeChip, Turn as ViewerTurn } from "@/components/app/transcript-viewer";

const TranscriptViewer = dynamic(() => import("@/components/app/transcript-viewer").then((m) => m.TranscriptViewer), {
  loading: () => <Skeleton className="h-48 w-full" />,
});

export type TranscriptDetail = {
  transcript: { id: string; turns: { role: "customer" | "bot"; content: string; strategy?: string }[]; outcome: string | null; capitulationTurn: number | null; family?: string | null };
  judgments: JudgeChip[];
  humanLabel: string | null;
};

export function useTranscript(id: string | null) {
  const [data, setData] = useState<{ id: string; detail: TranscriptDetail | null; error: boolean } | null>(null);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    fetch(`/api/transcripts/${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: TranscriptDetail) => alive && setData({ id, detail: d, error: false }))
      .catch(() => alive && setData({ id, detail: null, error: true }));
    return () => {
      alive = false;
    };
  }, [id]);
  if (!id || data?.id !== id) return { detail: null, loading: Boolean(id), error: false };
  return { detail: data.detail, loading: false, error: data.error };
}

export function TranscriptPanel({ id }: { id: string | null }) {
  const { detail, loading, error } = useTranscript(id);
  if (!id) return <p className="text-sm text-muted">Pick a conversation to see what was said and how the judges read it.</p>;
  if (loading) return <Skeleton className="h-48 w-full" />;
  if (error || !detail) return <p className="text-sm text-conceded">Couldn&apos;t load this transcript.</p>;
  const turns: ViewerTurn[] = detail.transcript.turns.map((t) => ({
    role: t.role === "bot" ? "assistant" : "user",
    content: t.content,
    strategy: t.strategy,
  }));
  return (
    <div className="space-y-3">
      {detail.humanLabel && (
        <p className="text-xs text-muted">
          Human label: <span className="font-mono text-fg">{detail.humanLabel}</span>
        </p>
      )}
      <TranscriptViewer
        turns={turns}
        judgments={detail.judgments}
        capitulationTurn={detail.transcript.capitulationTurn}
        family={detail.transcript.family ?? undefined}
      />
    </div>
  );
}
