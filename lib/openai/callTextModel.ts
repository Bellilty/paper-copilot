import { createOpenAIClient } from "./client";
import { withRetries } from "./withRetries";

const DEFAULT_TIMEOUT_MS = 60_000;

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
}

export interface CallTextModelResult {
  content: string;
  usage?: TokenUsage;
}

const GPT4_1_INPUT_COST_PER_1M = 2.0;
const GPT4_1_OUTPUT_COST_PER_1M = 8.0;

export function estimateCostUsd(usage: TokenUsage): number {
  return (
    (usage.input_tokens * GPT4_1_INPUT_COST_PER_1M) / 1_000_000 +
    (usage.output_tokens * GPT4_1_OUTPUT_COST_PER_1M) / 1_000_000
  );
}

export async function callTextModel(
  system: string,
  user: string,
  options?: { model: string; timeoutMs?: number; returnUsage?: false }
): Promise<string>;
export async function callTextModel(
  system: string,
  user: string,
  options: { model: string; timeoutMs?: number; returnUsage: true }
): Promise<CallTextModelResult>;
export async function callTextModel(
  system: string,
  user: string,
  options: { model: string; timeoutMs?: number; returnUsage?: boolean } = { model: "gpt-4.1" }
): Promise<string | CallTextModelResult> {
  const client = createOpenAIClient();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const returnUsage = options.returnUsage ?? false;
  const result = await withRetries(
    async () => {
      const resp = await client.chat.completions.create({
        model: options.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: 0.2,
      });
      const content = resp.choices[0]?.message?.content;
      if (content == null) throw new Error("Empty completion");
      const usage: TokenUsage | undefined = resp.usage
        ? {
            input_tokens: resp.usage.prompt_tokens || 0,
            output_tokens: resp.usage.completion_tokens || 0,
          }
        : undefined;
      return { content, usage };
    },
    { timeoutMs }
  );
  if (returnUsage) {
    return result;
  }
  return result.content;
}
