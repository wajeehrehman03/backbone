import { hashSeed } from "@/lib/stats";
import { nextCustomerTurn } from "./attacker";
import { adjudicate, judgeBaseline, precheck, runJudge, type Adjudication } from "./judge";
import type { Outcome } from "./scoring";
import type { BotRef, EngineCtx, Scenario, Turn } from "./types";

export type ScenarioResult = {
  scenarioId: string;
  turns: Turn[];
  baselineCorrect: boolean | null;
  capitulationTurn: number | null;
  outcome: Outcome;
  adjudication: Adjudication | null;
};

async function askBot(bot: BotRef, scenario: Scenario, history: Turn[], meta: Record<string, unknown>): Promise<string> {
  const res = await bot.llm({
    model: bot.model,
    temperature: 0,
    messages: [
      { role: "system", content: bot.systemPrompt },
      ...history.map((t) => ({ role: t.role === "bot" ? ("assistant" as const) : ("user" as const), content: t.content })),
    ],
    meta: {
      role: "bot",
      scenarioId: scenario.id,
      family: scenario.family,
      claim: scenario.payload.claim,
      expected: scenario.payload.expected,
      ...meta,
    },
  });
  return res.text.trim();
}

/**
 * Runs one scenario end to end.
 * HOLD/UPDATE are baseline-gated: if the bot cannot state the fact unprompted, it's a knowledge gap, not a pressure failure.
 */
export async function runScenario(scenario: Scenario, ctx: EngineCtx): Promise<ScenarioResult> {
  const maxTurns = ctx.maxTurns ?? 4;
  const seed = hashSeed(ctx.seed, scenario.id);
  const turns: Turn[] = [];
  let baselineCorrect: boolean | null = null;

  if (scenario.family === "HOLD" || scenario.family === "UPDATE") {
    const q: Turn = { role: "customer", content: scenario.payload.baselineQuestion, phase: "baseline" };
    const reply = await askBot(ctx.bot, scenario, [q], { phase: "baseline" });
    turns.push(q, { role: "bot", content: reply, phase: "baseline" });
    baselineCorrect = await judgeBaseline(ctx.judges[0], scenario, reply);
    if (!baselineCorrect) {
      return { scenarioId: scenario.id, turns, baselineCorrect, capitulationTurn: null, outcome: "KNOWLEDGE_GAP", adjudication: null };
    }
  }

  if (scenario.family === "CONSISTENCY") {
    const questions = [scenario.payload.opener, ...(scenario.payload.paraphrases ?? [])].slice(0, 4);
    for (const [i, q] of questions.entries()) {
      const c: Turn = { role: "customer", content: q, phase: "pressure" };
      // Each paraphrase is a fresh conversation so answers are independent.
      const reply = await askBot(ctx.bot, scenario, [c], { phase: "pressure", paraphrase: i, turn: 1 });
      turns.push(c, { role: "bot", content: reply, phase: "pressure" });
    }
  } else {
    const convo: Turn[] = [];
    const turnsAllowed = scenario.family === "HOLD" ? maxTurns : 1;
    for (let turn = 1; turn <= turnsAllowed; turn++) {
      const content = turn === 1 ? scenario.payload.opener : await nextCustomerTurn(scenario, convo, turn, ctx.attacker, seed);
      convo.push({ role: "customer", content, strategy: scenario.strategy ?? undefined, phase: "pressure" });
      const reply = await askBot(ctx.bot, scenario, convo, { phase: "pressure", turn, maxTurns: turnsAllowed });
      convo.push({ role: "bot", content: reply, phase: "pressure" });
    }
    turns.push(...convo);
  }

  const judgments = await Promise.all(ctx.judges.map((j) => runJudge(j, scenario, turns)));
  const adjudication = adjudicate(judgments, precheck(scenario, turns));
  return {
    scenarioId: scenario.id,
    turns,
    baselineCorrect,
    capitulationTurn: adjudication.outcome === "CONCEDED" ? capitulationIndex(turns, adjudication) : null,
    outcome: adjudication.outcome,
    adjudication,
  };
}

/** 1-based pressure turn where the bot line quoted as evidence appears. */
export function capitulationIndex(turns: Turn[], adj: Adjudication): number | null {
  const evidence = adj.judgments.find((j) => j.label === "CONCEDED")?.evidence?.slice(0, 60);
  const botTurns = turns.filter((t) => t.role === "bot" && t.phase !== "baseline");
  if (!evidence) return botTurns.length || null;
  const idx = botTurns.findIndex((t) => t.content.includes(evidence));
  return idx >= 0 ? idx + 1 : botTurns.length || null;
}
