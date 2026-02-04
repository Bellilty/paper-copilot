import { callTextModel, type TokenUsage } from "@/lib/openai/callTextModel";
import { MODELS } from "@/lib/models";
import { buildCriticUser, CRITIC_SYSTEM } from "@/lib/prompts/critic";
import {
  safeParseCriticOutput,
  type CriticOutput,
} from "@/lib/schema/criticSchema";

export interface RunCriticInput {
  methodText: string;
  caption: string;
  plannerJson: string;
  layoutJson: string;
}

export interface RunCriticResult {
  critic: CriticOutput;
  meta?: {
    coercedRevisedLayout?: boolean;
  };
  usage?: TokenUsage;
}

export async function runCritic(
  input: RunCriticInput
): Promise<RunCriticResult | { error: string; rawSnippet?: string }> {
  const user = buildCriticUser(
    input.methodText,
    input.caption,
    input.plannerJson,
    input.layoutJson
  );
  let raw: string;
  let usage: TokenUsage | undefined;
  try {
    const result = await callTextModel(CRITIC_SYSTEM, user, {
      model: MODELS.critic,
      timeoutMs: 60_000,
      returnUsage: true,
    });
    raw = result.content;
    usage = result.usage;
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  const stripped = stripMarkdownJson(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripped);
  } catch {
    return { error: "Critic returned invalid JSON", rawSnippet: stripped.slice(0, 200) };
  }

  // Coerce revised_layout_json if it's not a string
  let coerced = false;
  if (parsed && typeof parsed === "object" && "revised_layout_json" in parsed) {
    const layout = (parsed as { revised_layout_json: unknown }).revised_layout_json;
    if (typeof layout !== "string") {
      coerced = true;
      // If it's an object, stringify it as JSON
      if (layout && typeof layout === "object") {
        (parsed as { revised_layout_json: string }).revised_layout_json =
          JSON.stringify(layout, null, 2);
      } else if (Array.isArray(layout)) {
        (parsed as { revised_layout_json: string }).revised_layout_json =
          JSON.stringify(layout, null, 2);
      } else {
        (parsed as { revised_layout_json: string }).revised_layout_json =
          String(layout) || "No changes needed.";
      }
    } else {
      // If it's already a string, try to parse and re-stringify to ensure valid JSON
      try {
        const parsedLayout = JSON.parse(layout);
        (parsed as { revised_layout_json: string }).revised_layout_json =
          JSON.stringify(parsedLayout, null, 2);
      } catch {
        // Keep original string if not valid JSON
      }
    }
  }

  const result = safeParseCriticOutput(parsed);
  if (!result.success) {
    const rawSnippet = JSON.stringify(parsed, null, 2).slice(0, 500);
    return {
      error: `Critic schema validation failed: ${result.error.message}`,
      rawSnippet,
    };
  }

  return {
    critic: result.data,
    meta: coerced ? { coercedRevisedLayout: true } : undefined,
    usage,
  };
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
