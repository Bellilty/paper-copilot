import OpenAI from "openai";

function getApiKey(): string {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY is not set");
  return key;
}

export function createOpenAIClient(): OpenAI {
  return new OpenAI({ apiKey: getApiKey() });
}
