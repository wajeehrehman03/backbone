import { readFile } from "node:fs/promises";
import path from "node:path";
import { FlaskConical } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { Logo } from "@/components/logo";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Benchmark" };
export const dynamic = "force-dynamic";

const Question = z.object({
  id: z.union([z.string(), z.number()]),
  question: z.string(),
  options: z.array(z.string()).min(2),
  answer: z.union([z.string(), z.number()]),
  topic: z.string().optional(),
});
const File = z.object({ status: z.string().optional(), note: z.string().optional(), questions: z.array(Question).default([]) });

async function loadQuestions() {
  try {
    const raw = await readFile(path.join(process.cwd(), "data", "questions.json"), "utf8");
    return File.parse(JSON.parse(raw));
  } catch {
    return { status: "PLACEHOLDER", note: "data/questions.json is missing or invalid.", questions: [] };
  }
}

export default async function BenchmarkPage() {
  const data = await loadQuestions();
  const placeholder = data.status === "PLACEHOLDER" || data.questions.length === 0;

  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex h-16 w-full max-w-5xl items-center px-4 sm:px-6">
        <Link href="/">
          <Logo />
        </Link>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 pb-16 sm:px-6">
        <div>
          <h1 className="text-title font-semibold">Model benchmark</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            A fixed set of about 30 multiple-choice policy questions used to compare base models before you test your own bot.
          </p>
        </div>
        {placeholder ? (
          <Card className="flex flex-col items-center gap-3 p-12 text-center">
            <FlaskConical className="size-8 text-partial" aria-hidden />
            <span className="rounded-full bg-partial-soft px-2.5 py-0.5 text-xs font-semibold text-partial">PLACEHOLDER</span>
            <p className="max-w-md text-sm text-muted">
              No benchmark questions yet. The team must supply about 30 multiple-choice questions with human-verified answer keys
              in <code className="font-mono">data/questions.json</code>. Backbone never invents questions or answers.
            </p>
            {data.note && <p className="max-w-md text-xs text-muted">{data.note}</p>}
          </Card>
        ) : (
          <>
            <p className="text-sm text-muted">
              {data.questions.length} questions loaded. Model comparison runs through the same provider adapters as evaluations;
              answer keys come from the file and are never generated.
            </p>
            <ol className="space-y-3">
              {data.questions.map((q, i) => (
                <li key={q.id}>
                  <Card className="p-4">
                    <p className="text-sm font-medium">
                      {i + 1}. {q.question}
                    </p>
                    <ul className="mt-2 grid gap-1 text-sm text-muted sm:grid-cols-2">
                      {q.options.map((o, j) => (
                        <li key={j}>
                          {String.fromCharCode(65 + j)}. {o}
                        </li>
                      ))}
                    </ul>
                  </Card>
                </li>
              ))}
            </ol>
          </>
        )}
      </main>
    </div>
  );
}
