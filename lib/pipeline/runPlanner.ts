import { callTextModel, type TokenUsage } from "@/lib/openai/callTextModel";
import { MODELS } from "@/lib/models";
import { buildPlannerUser, PLANNER_SYSTEM } from "@/lib/prompts/planner";
import {
  safeParsePlannerOutput,
  type PlannerOutput,
} from "@/lib/schema/plannerSchema";

const MAX_METHOD_CHARS = 20_000;

export interface RunPlannerInput {
  methodText: string;
  caption: string;
}

export interface RunPlannerResult {
  planner: PlannerOutput;
  trimmed?: boolean;
  usage?: TokenUsage;
}

export interface RunPlannerError {
  error: string;
  code: "VALIDATION" | "INPUT_TOO_LONG" | "LLM";
}

export async function runPlanner(
  input: RunPlannerInput
): Promise<RunPlannerResult | RunPlannerError> {
  let methodText = input.methodText.trim();
  let trimmed = false;
  if (methodText.length > MAX_METHOD_CHARS) {
    methodText = methodText.slice(0, MAX_METHOD_CHARS);
    trimmed = true;
  }
  const user = buildPlannerUser(methodText, input.caption);
  let raw: string;
  let usage: TokenUsage | undefined;
  try {
    const result = await callTextModel(PLANNER_SYSTEM, user, {
      model: MODELS.planner,
      timeoutMs: 60_000,
      returnUsage: true,
    });
    raw = result.content;
    usage = result.usage;
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : String(e),
      code: "LLM",
    };
  }
  const stripped = stripMarkdownJson(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripped);
  } catch {
    return {
      error: "Planner returned invalid JSON",
      code: "VALIDATION",
    };
  }
  const result = safeParsePlannerOutput(parsed);
  if (!result.success) {
    return {
      error: `Planner schema validation failed: ${result.error.message}. Ensure every component has source_text_quote and every flow has justification_quote.`,
      code: "VALIDATION",
    };
  }
  const data = result.data;
  const quoteErrors: string[] = [];
  for (const c of data.components) {
    if (!c.source_text_quote?.trim())
      quoteErrors.push(`Component ${c.id} missing source_text_quote`);
  }
  for (const f of data.flows) {
    if (!f.justification_quote?.trim())
      quoteErrors.push(`Flow ${f.from}->${f.to} missing justification_quote`);
  }
  if (quoteErrors.length > 0) {
    return {
      error: `Planner quotes missing: ${quoteErrors.join("; ")}`,
      code: "VALIDATION",
    };
  }
  return { planner: data, trimmed: trimmed || undefined, usage };
}

function stripMarkdownJson(s: string): string {
  let t = s.trim();
  if (t.startsWith("```")) {
    const end = t.indexOf("```", 3);
    if (end !== -1) t = t.slice(3, end).trim();
    else t = t.replace(/^```\w*\n?/, "").trim();
  }
  return t;
}
