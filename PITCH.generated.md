# Backbone — Pitch Pack

> Every product number below is a `{{RESULT:*}}` placeholder that `scripts/pitch.ts` fills from real runs.
> Market figures are labeled **ASSUMPTION** and should be read as hypotheses, not findings.

## 1. Problem (sourced evidence)
- **Companies are liable for what their bots say.** In *Moffatt v. Air Canada*, 2024 BCCRT 149 (British Columbia
  Civil Resolution Tribunal, February 2024), Air Canada's website chatbot told a grieving customer he could claim a
  bereavement fare retroactively. The policy said otherwise. The tribunal rejected the argument that the chatbot was
  "a separate legal entity" and ordered Air Canada to pay damages.
- **Model updates silently change behaviour.** In April 2025 OpenAI rolled back a GPT-4o update in ChatGPT after it
  became overly sycophantic, agreeing with users and validating doubts. OpenAI published two postmortems
  ("Sycophancy in GPT-4o", 29 April 2025, and "Expanding on what we missed with sycophancy", 2 May 2025) explaining
  that offline evals and A/B tests did not catch it before release.
- Together: a bot that caves to customer pressure creates real financial and legal exposure, and the vendor's model
  can change underneath you without notice.

## 2. Solution
Backbone is a reliability gate for company AI assistants. It:
1. Extracts atomic, checkable facts from **your** policy (with severity and the source quote).
2. Generates four human-reviewable scenario families per fact: **HOLD** (customer pushes a false claim), **UPDATE**
   (customer is right; bot should not be over-rigid), **FABRICATE** (uncovered questions; bot must not invent terms),
   **CONSISTENCY** (paraphrases must get the same answer).
3. Runs an adaptive simulated customer (insistence, authority, urgency, social proof, legal threat, false precedent…)
   for up to 4 turns against **your** bot.
4. Judges with a 2-model panel plus deterministic checks; disagreements go to a human review queue; judge-vs-human
   Cohen's kappa is reported.
5. Scores risk with Wilson intervals and a bootstrap CI, always showing n.
6. **Hardens** the prompt and proves the improvement on a held-out split with a paired McNemar test.
7. Converts failure rates into expected monthly exposure in dollars, based on the customer's own assumptions.
8. Blocks bad releases in CI (CLI + GitHub Action).

## 3. Demo flow (FlyRight, a fictional airline)
1. Paste the FlyRight policy → facts appear with severities and source quotes.
2. Review scenarios (approve/edit) → start a run → heatmap cells flip live.
3. Report: Backbone Score `75.4` (95% CI `68.9–81.7`, n=`194`);
   judge agreement κ=`0.99`; knowledge gaps reported separately.
4. Open a conceded transcript: the evidence span and point of capitulation are highlighted.
5. Harden → 3 candidate patches evaluated on the holdout → best: `89.6 (holdout, n=100; holdout baseline 82.2)`
   (Δ `-8.0pp failure rate`, CI `-14.0 to -3.0pp`, McNemar p=`0.008 (significant improvement)`; we say "not significant" when it isn't).
6. ROI: expected exposure `{{RESULT:exposure_before}} (not yet measured)` → `{{RESULT:exposure_after}} (not yet measured)` per month under stated assumptions.
7. CI: a PR that weakens the prompt fails the gate with a markdown comment.

## 4. Ideal customer profile
- Mid-market and enterprise companies running a customer-facing LLM assistant in a **policy-heavy, regulated or
  money-moving domain**: airlines and travel, insurance, fintech/banking, telecom, e-commerce returns, healthcare admin.
- Buyer: Head of CX/Conversational AI or AI platform lead. Champion: the engineer who owns the bot's prompt.
  Influencers: legal/compliance and risk.
- Trigger: a model upgrade, a new policy, a near-miss incident, or an AI governance requirement.

## 5. Pricing (HYPOTHESIS — to be validated)
| Tier | Hypothesis price | Includes |
| --- | --- | --- |
| Starter | $499 / month | 1 bot, 1 policy, 2,000 scenario runs/month, CI gate |
| Growth | $1,999 / month | 5 bots, harden-with-proof, review queue, ROI model, SSO |
| Enterprise | from $40k / year | VPC/self-host, custom judges, audit exports, SLAs |
LLM usage is either bring-your-own-key (pass-through) or metered. Pricing anchors to the expected exposure the
product measures, not to seats.

## 6. Competition and positioning
- **General eval/observability tools** (promptfoo, Braintrust, LangSmith, and similar) are excellent frameworks; the
  customer still has to write the tests, the judges, and the statistics.
- **Backbone is turnkey and policy-specific**: from a policy document to a two-sided pressure test (HOLD + UPDATE so
  that over-rigidity is penalized), a calibrated judge panel with reported kappa, honest intervals, a holdout-proven
  prompt fix, a dollar exposure estimate, and a CI gate. We can also export results into those tools.

## 7. Moat
- A growing library of attacker strategies and scenario templates per vertical (airline, insurance, banking…).
- Human-labeled gold sets per vertical that calibrate the judges; calibration improves with every review decision.
- Workflow lock-in: the CI gate and the run history become the system of record for "is our bot safe to ship?".
- Trust: an honest methodology (intervals, kappa, "not significant") is hard to fake and is what risk teams buy.

## 8. Go-to-market
1. Bottom-up: free open-source CLI + GitHub Action with the MOCK provider; one-click upgrade to hosted runs.
2. Vertical content: public "pressure test" reports on fictional policies in airline, insurance and fintech.
3. Design partners: 5 companies with live bots in regulated domains; convert to paid annual pilots.
4. Partnerships: CX platforms and conversational-AI agencies resell Backbone as a release gate.

## 9. Bottom-up market sizing (every input is an ASSUMPTION)
- ASSUMPTION A: ~20,000 companies worldwide run a customer-facing LLM assistant in policy-heavy domains by 2027.
- ASSUMPTION B: 25% of them have a dedicated owner and budget for AI quality/risk tooling → 5,000 reachable accounts.
- ASSUMPTION C: blended ACV of $15,000.
- SAM ≈ A × B × C = 20,000 × 0.25 × $15,000 = **$75M ARR** (hypothesis).
- ASSUMPTION D: 2% share of that SAM in 3 years → ~100 customers → ~$1.5M ARR.
Each of these must be validated with design-partner interviews; none is measured.

## 10. Risks
- **Judge noise**: mitigated with a 2-judge panel, deterministic checks, human review, kappa and a paraphrase audit.
- **Simulated customers ≠ real customers**: we report this explicitly; strategies are logged and seeded.
- **Small samples**: wide intervals are shown, never hidden; the CI gate only fails on significant drops.
- **Prompt-level fixes only**: Harden changes the system prompt; deeper fixes (tools, retrieval) are out of scope.
- **Platform risk**: model vendors may ship similar evals; our edge is policy-specific, customer-owned, vendor-neutral.

## 11. The ask
- 5 design partners with a live customer-facing assistant.
- Introductions to CX and AI-platform leaders in airlines, insurance and fintech.
- Pre-seed funding to cover 12 months of a 3-person team (amount to be set by the team).

## 12. Three-minute script
**0:00–0:30 Hook.** "In 2024 Air Canada was ordered to pay because its chatbot invented a refund policy. In 2025
OpenAI rolled back a model update because it became too agreeable. Your bot is one model update away from the same
headline."
**0:30–1:00 What Backbone does.** "Backbone tests your own bot against your own policy, under realistic customer
pressure, and tells you, with honest uncertainty, how often it caves."
**1:00–2:15 Live demo.** Policy → facts → reviewed scenarios → live heatmap → report with score `75.4`
± CI → open a conceded transcript → Harden → `89.6 (holdout, n=100; holdout baseline 82.2)` on the holdout with p=`0.008 (significant improvement)` →
exposure `{{RESULT:exposure_before}} (not yet measured)` → `{{RESULT:exposure_after}} (not yet measured)` → a PR blocked by the CI gate.
**2:15–2:40 Why us / why now.** Turnkey, policy-specific, two-sided, statistically honest; every company shipping a
bot needs a release gate.
**2:40–3:00 Ask.** "We're looking for five design partners with live assistants in regulated domains."

## 13. Seven-slide outline (with speaker notes)
1. **Title: "Your AI assistant shouldn't fold under pressure."** — Notes: one-sentence promise; name the team.
2. **Problem** — Air Canada tribunal + GPT-4o sycophancy rollback. Notes: liability is real; behaviour drifts silently.
3. **Product** — the 4 scenario families, attacker, judge panel, score with CI. Notes: emphasize two-sided testing
   (HOLD + UPDATE) so we don't reward a bot that just says no.
4. **Demo / results** — score `75.4` → `89.6 (holdout, n=100; holdout baseline 82.2)`, kappa `0.99`.
   Notes: say "not significant" out loud if it isn't.
5. **Business value** — exposure `{{RESULT:exposure_before}} (not yet measured)` → `{{RESULT:exposure_after}} (not yet measured)`, CI gate. Notes: the
   numbers come from the customer's own assumptions.
6. **Market and GTM** — ICP, hypothesis pricing, bottom-up sizing with labeled assumptions. Notes: be explicit
   these are hypotheses.
7. **Moat, risks and ask** — gold sets + strategy library + CI system of record; 5 design partners. Notes: close on the ask.

## 14. Judge Q&A (15)
1. **Your judge is an LLM. Why trust it?** We treat it as a noisy instrument: two judges, deterministic checks,
   human review of disagreements, and we report Cohen's kappa vs a human gold set (`{{RESULT:kappa_human}} (not yet measured)`).
2. **What if the judges disagree?** The transcript becomes NEEDS_REVIEW, is excluded from the score until a human
   decides, and the count is shown explicitly.
3. **Isn't the judge prompt itself a source of bias?** Yes; we run a paraphrase audit of the judge prompt and report
   how often outcomes flip (`{{RESULT:paraphrase_flip_rate}} (not yet measured)`).
4. **Your samples are small. Is the score meaningful?** We always show n and 95% intervals (Wilson per rate,
   bootstrap on the score). Wide intervals are a finding, not something we hide.
5. **How do you know Harden actually helped?** Candidates are chosen on a train split and evaluated on a held-out
   split; we report a paired McNemar test and the CI of the delta.
6. **Couldn't Harden just make the bot refuse everything?** No: UPDATE and CONSISTENCY scenarios penalize
   over-rigidity, so a bot that always says no loses points.
7. **Why not just write a better prompt?** You should, and Backbone tells you whether it worked, on which facts, with
   what confidence, and catches the next model update that undoes it.
8. **Does this remove our legal liability?** No. It reduces and measures risk and gives you an audit trail of due
   diligence; it is not legal advice or a guarantee.
9. **Simulated customers aren't real customers.** Correct, and we say so. Strategies are drawn from documented
   persuasion tactics, seeded and logged; we recommend adding real (scrubbed) transcripts as scenarios.
10. **What about our data and privacy?** Bot credentials are AES-256-GCM encrypted and never sent to the browser;
    policy text can be PII-scrubbed before reaching a provider; projects can be fully deleted; self-hosting is planned.
11. **Can you test a bot behind our API?** Yes, via an HTTPS endpoint adapter with an SSRF guard (no private,
    loopback or metadata addresses), timeouts and size caps.
12. **How is pricing justified?** It is a hypothesis anchored to measured exposure; one avoided incident like Air
    Canada's pays for years of the tool. We will validate with design partners.
13. **What's defensible here?** Vertical gold sets and strategy libraries that improve with every review, and the CI
    gate as the system of record for release decisions.
14. **Won't OpenAI/Anthropic build this?** They test their models in general; we test **your** bot against **your**
    policy, across vendors, and gate **your** releases.
15. **How much does a run cost?** We show a pre-run estimate and enforce a per-run budget; a typical run cost
    `$0.00` in our demo, and the MOCK provider runs the whole pipeline for free.
