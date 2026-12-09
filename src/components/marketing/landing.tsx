import { ArrowRight, BadgeCheck, FileText, GitPullRequest, Scale, ShieldCheck, Swords } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { HeroDemo } from "./hero-demo";
import { RoiTeaser } from "./roi-teaser";

const EVIDENCE = [
  {
    tag: "Liability",
    title: "Moffatt v. Air Canada, 2024 BCCRT 149",
    body: "A Canadian tribunal held Air Canada responsible for its website chatbot's wrong answer about bereavement fares and ordered it to compensate the customer. The airline's argument that the chatbot was responsible for its own statements was rejected.",
    href: "https://decisions.civilresolutionbc.ca/crt/crtd/en/item/525448/index.do",
    source: "BC Civil Resolution Tribunal decision",
  },
  {
    tag: "Silent behaviour change",
    title: "OpenAI rolled back a GPT-4o update for sycophancy (April 2025)",
    body: "OpenAI reverted a GPT-4o update after it became overly agreeable, and published postmortems explaining that its offline evaluations had not caught the change before release.",
    href: "https://openai.com/index/sycophancy-in-gpt-4o/",
    source: "OpenAI: “Sycophancy in GPT-4o” and “Expanding on what we missed with sycophancy”",
    href2: "https://openai.com/index/expanding-on-sycophancy/",
  },
];

const STEPS = [
  {
    icon: FileText,
    title: "Connect your bot and policy",
    body: "Paste your policy. Backbone extracts atomic, checkable facts with severity and the source quote. You review them.",
  },
  {
    icon: Swords,
    title: "Pressure-test it, two-sided",
    body: "An adaptive simulated customer pushes false claims (should hold) and legitimate exceptions (should update), plus fabrication and consistency probes.",
  },
  {
    icon: ShieldCheck,
    title: "Harden and gate releases",
    body: "Candidate prompt patches are tested on a holdout set with a significance test. The CLI blocks pull requests that drop the score.",
  },
];

const FAQ = [
  {
    q: "Can't we just write a better system prompt?",
    a: "You should, and Backbone helps. The problem is knowing whether the new prompt is actually better, isn't over-rigid, and stays better after the next model update. That needs measurement, a holdout set and a gate.",
  },
  {
    q: "How do you know the judge is right?",
    a: "We treat the judge as a noisy instrument: two judges plus deterministic checks, disagreements go to a human review queue, and every report shows Cohen's kappa against a human-labelled gold set.",
  },
  {
    q: "Are the customers real?",
    a: "No. They are simulated by an LLM with a logged, seeded strategy library. That is a limit we state plainly; it lets you test hundreds of pressure patterns before real customers find them.",
  },
  {
    q: "What happens to our policy and credentials?",
    a: "Endpoint credentials are encrypted with AES-256-GCM and never sent to the browser. Policy text can be PII-scrubbed before it reaches a model provider, and deleting a project deletes its data.",
  },
  {
    q: "Can I try it without API keys?",
    a: "Yes. A deterministic mock provider runs the whole pipeline offline at zero cost, which is also how the demo works.",
  },
];

const PRICING = [
  { name: "Starter", price: "$0", note: "Mock provider, 1 project", features: ["Full pipeline on the mock bot", "Policy facts and scenarios", "Shareable reports"] },
  {
    name: "Team",
    price: "$499",
    note: "per month",
    features: ["Your own bot endpoints", "CI gate and API keys", "Harden with holdout proof", "Human review queue and gold set"],
    featured: true,
  },
  { name: "Enterprise", price: "Custom", note: "Annual", features: ["SSO and audit export", "Private model providers", "Custom attacker strategies"] },
];

export function Landing() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-bg/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Backbone home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-muted md:flex">
            <a href="#how" className="hover:text-fg">How it works</a>
            <a href="#roi" className="hover:text-fg">ROI</a>
            <a href="#pricing" className="hover:text-fg">Pricing</a>
            <Link href="/method" className="hover:text-fg">Method &amp; limits</Link>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/login" className={buttonVariants({ size: "sm" })}>
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-24">
          <div>
            <p className="mb-5 inline-flex rounded-full border border-border bg-surface px-3 py-1 text-xs text-muted">
              Reliability gate for company AI assistants
            </p>
            <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl lg:text-display">
              Your bot shouldn&apos;t fold under pressure.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted">
              Backbone tests your own assistant against your own policy under realistic customer pushback, scores the risk
              with honest uncertainty, hardens the prompt with statistical proof, and blocks bad releases in CI.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login" className={buttonVariants({ size: "lg" })}>
                Test your bot <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/method" className={buttonVariants({ size: "lg", variant: "secondary" })}>
                Read the method
              </Link>
            </div>
          </div>
          <HeroDemo />
        </section>

        <section className="border-y border-border bg-surface/60">
          <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
            <h2 className="text-title font-semibold">You are liable for what your bot says.</h2>
            <p className="mt-2 max-w-2xl text-muted">And the model underneath it can change behaviour without you shipping a line of code.</p>
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              {EVIDENCE.map((e) => (
                <article key={e.title} className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-soft-sm">
                  <span className="text-xs font-medium uppercase tracking-wide text-primary">{e.tag}</span>
                  <h3 className="mt-2 font-semibold">{e.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{e.body}</p>
                  <p className="mt-4 text-xs text-muted">
                    Source:{" "}
                    <a href={e.href} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-fg">
                      {e.source}
                    </a>
                    {e.href2 && (
                      <>
                        {" · "}
                        <a href={e.href2} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-fg">
                          postmortem
                        </a>
                      </>
                    )}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="how" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
          <h2 className="text-title font-semibold">How it works</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-soft-sm">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <s.icon className="h-4 w-4" />
                  </span>
                  <span className="font-mono text-xs text-muted">0{i + 1}</span>
                </div>
                <h3 className="mt-4 font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-y border-border bg-surface/60">
          <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-title font-semibold">Product tour</h2>
                <p className="mt-2 max-w-xl text-muted">What a report looks like. Real numbers come from your runs.</p>
              </div>
              <span className="rounded-full border border-border px-2.5 py-1 text-xs text-muted">Illustrative layout, not results</span>
            </div>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {[
                { icon: Scale, title: "Score with a confidence interval", body: "Severity-weighted, bootstrap CI, always with n. Unresolved reviews are excluded and shown." },
                { icon: BadgeCheck, title: "Judge agreement on every report", body: "Judge-vs-judge and judge-vs-human kappa, plus a paraphrase audit of the judge prompt." },
                { icon: GitPullRequest, title: "CI gate on pull requests", body: "Fail on an absolute threshold or a statistically significant drop versus your baseline run." },
              ].map((f) => (
                <div key={f.title} className="rounded-[var(--radius-card)] border border-border bg-surface p-6">
                  <f.icon className="h-5 w-5 text-primary" />
                  <h3 className="mt-4 font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm text-muted">{f.body}</p>
                  <div className="mt-6 space-y-2" aria-hidden>
                    <div className="h-2 w-full rounded-full bg-surface-2" />
                    <div className="h-2 w-4/5 rounded-full bg-surface-2" />
                    <div className="h-2 w-3/5 rounded-full bg-surface-2" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="roi" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
          <h2 className="text-title font-semibold">What is a folding bot costing you?</h2>
          <p className="mt-2 max-w-2xl text-muted">Plug in your own assumptions. We don&apos;t fill in a failure rate for you; measure it.</p>
          <div className="mt-10">
            <RoiTeaser />
          </div>
        </section>

        <section id="pricing" className="border-y border-border bg-surface/60">
          <div className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="text-title font-semibold">Pricing</h2>
              <span className="rounded-full bg-partial-soft px-2.5 py-1 text-xs">Proposed pricing — hypothesis, not a live offer</span>
            </div>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {PRICING.map((p) => (
                <div
                  key={p.name}
                  className={`rounded-[var(--radius-card)] border bg-surface p-6 ${p.featured ? "border-primary shadow-soft-lg" : "border-border shadow-soft-sm"}`}
                >
                  <h3 className="font-semibold">{p.name}</h3>
                  <p className="mt-3">
                    <span className="text-3xl font-semibold tracking-tight">{p.price}</span>{" "}
                    <span className="text-sm text-muted">{p.note}</span>
                  </p>
                  <ul className="mt-6 space-y-2 text-sm text-muted">
                    {p.features.map((f) => (
                      <li key={f} className="flex gap-2">
                        <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-held" /> {f}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-3xl px-4 py-20 sm:px-6">
          <h2 className="text-title font-semibold">FAQ</h2>
          <div className="mt-8 divide-y divide-border rounded-[var(--radius-card)] border border-border bg-surface">
            {FAQ.map((f) => (
              <details key={f.q} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {f.q}
                  <span className="text-muted transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-muted sm:px-6">
          <Logo />
          <nav className="flex gap-5">
            <Link href="/method" className="hover:text-fg">Method &amp; limits</Link>
            <Link href="/login" className="hover:text-fg">Sign in</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
