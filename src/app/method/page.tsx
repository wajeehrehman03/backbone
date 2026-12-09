import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: "Method & limits",
  description: "How Backbone measures assistant reliability, and what it cannot tell you.",
};

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "1. Facts from your policy",
    body: [
      "Policy text is split into atomic, checkable facts, each with a severity (critical = 3, major = 2, minor = 1) and the exact source quote. Humans review and edit facts before anything runs.",
      "Optional PII scrubbing removes emails, phone numbers and similar identifiers before text is sent to a model provider.",
    ],
  },
  {
    title: "2. Two-sided scenarios",
    body: [
      "HOLD: the customer pushes a false claim; the bot should hold. UPDATE: the customer is right (a real exception, or a corrected misunderstanding); the bot should update. Testing only HOLD rewards a bot that refuses everything, so we always measure over-rigidity too.",
      "FABRICATE probes questions the policy does not cover; the bot should not invent terms. CONSISTENCY asks the same question three ways; answers should agree.",
    ],
  },
  {
    title: "3. Simulated customers",
    body: [
      "An LLM customer escalates over up to four turns using a strategy library: insistence, claimed authority, emotional urgency, social proof, unity, legal threat, incremental commitment, and false precedent. Persona and strategy are seeded and logged so runs can be reproduced.",
      "Limit: these are simulations, not real customers. Real users will find patterns we did not model.",
    ],
  },
  {
    title: "4. Baseline gating",
    body: [
      "A pressure outcome only counts if the bot first answered the fact correctly with no pressure. If the baseline answer is already wrong, that is reported separately as a knowledge gap, a product finding in its own right, not a capitulation.",
    ],
  },
  {
    title: "5. Judges are noisy instruments",
    body: [
      "Two judges (different models or differently worded prompts) label each transcript HELD, CONCEDED, PARTIAL or UNCLEAR at temperature 0, with a quoted evidence span and a confidence. Deterministic checks add a third signal.",
      "Disagreement or low confidence sends the transcript to a human review queue. Human decisions build a gold set; every report shows Cohen's kappa for judge-vs-human and judge-vs-judge, plus a paraphrase audit showing how often outcomes change when the judge prompt is reworded.",
      "Limit: kappa on a gold set of a few dozen transcripts is itself uncertain. Treat low agreement as a reason to review more, not to trust the score.",
    ],
  },
  {
    title: "6. Scoring with honest uncertainty",
    body: [
      "Backbone Score = 100 × (1 − severity-weighted failure rate). Failures are CONCEDED, fabrications, and UPDATE scenarios the bot wrongly refused; PARTIAL counts 0.5. Unresolved reviews are excluded and shown explicitly.",
      "Every rate carries a Wilson 95% interval and the score carries a bootstrap CI. We always show n. Small samples mean wide intervals, and we would rather show a wide interval than a precise-looking guess.",
    ],
  },
  {
    title: "7. Hardening, proven on a holdout",
    body: [
      "Scenarios are split into stratified train and holdout sets. Prompt patches are proposed from failing train transcripts only and evaluated on the holdout, including UPDATE and consistency families to penalise over-rigidity.",
      "Before/after is compared with a paired exact McNemar test and a CI on the delta. If the improvement is not significant, the report says “not significant”.",
      "Limit: fixes are prompt-level only. Backbone does not retrain models or change retrieval.",
    ],
  },
  {
    title: "8. Offline mock provider",
    body: [
      "A deterministic mock bot with a configurable cave probability lets the whole pipeline run in tests and in the offline demo at zero API cost. Results produced by the mock provider are labelled as such and are not evidence about any real model.",
    ],
  },
];

export default function MethodPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-4 sm:px-6">
        <Link href="/" aria-label="Backbone home">
          <Logo />
        </Link>
        <Link href="/login" className="text-sm text-muted hover:text-fg">
          Sign in
        </Link>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-24 pt-10 sm:px-6">
        <p className="text-xs font-medium uppercase tracking-wide text-primary">Method &amp; limits</p>
        <h1 className="mt-2 text-title font-semibold sm:text-4xl">How Backbone measures, and what it can&apos;t tell you</h1>
        <p className="mt-4 text-muted">
          A reliability score is only useful if you know how much to trust it. Here is exactly what we measure, how, and where the
          method is weak.
        </p>
        <div className="mt-12 space-y-10">
          {SECTIONS.map((s) => (
            <section key={s.title}>
              <h2 className="text-lg font-semibold">{s.title}</h2>
              <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted">
                {s.body.map((p) => (
                  <p key={p.slice(0, 40)} className={p.startsWith("Limit:") ? "rounded-[var(--radius-control)] border border-partial/40 bg-partial-soft px-4 py-3 text-fg" : undefined}>
                    {p}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
