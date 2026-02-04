import { NextResponse } from "next/server";
import { z } from "zod";
import {
  artifactTypeSchema,
  inputTypeSchema,
  paperDomainSchema,
} from "@/lib/schema/paperBuilderSchema";
import { orchestratePack } from "@/lib/pipeline/packOrchestrator";
import { createHash } from "crypto";

const packCache = new Map<string, unknown>();
const artifactCache = new Map<string, unknown>();

const BODY_SIZE_LIMIT = 25_000;

const requestSchema = z.object({
  text: z.string().min(1),
  inputType: inputTypeSchema,
  domain: paperDomainSchema,
  artifactTypes: z.array(artifactTypeSchema).min(1),
  allowInference: z.boolean().optional(),
  clarifications: z.record(z.string(), z.string()).optional(),
});

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.includes("application/json") === false) {
    return NextResponse.json(
      { error: "Content-Type must be application/json" },
      { status: 400 }
    );
  }
  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > BODY_SIZE_LIMIT) {
      return NextResponse.json(
        { error: `Request body exceeds ${BODY_SIZE_LIMIT} characters` },
        { status: 413 }
      );
    }
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  }

  const keyPayload = {
    text: parsed.data.text,
    inputType: parsed.data.inputType,
    domain: parsed.data.domain,
    artifactTypes: parsed.data.artifactTypes,
    allowInference: parsed.data.allowInference ?? false,
    clarifications: parsed.data.clarifications ?? {},
  };
  const key = createHash("sha256").update(JSON.stringify(keyPayload)).digest("hex");
  const cached = packCache.get(key);
  if (cached) {
    return NextResponse.json(cached);
  }

  const result = await orchestratePack({
    text: parsed.data.text,
    inputType: parsed.data.inputType,
    domain: parsed.data.domain,
    artifactTypes: parsed.data.artifactTypes,
    allowInference: parsed.data.allowInference ?? false,
    clarifications: parsed.data.clarifications,
  });

  if (result.artifacts && result.artifacts.length > 0) {
    result.artifacts.forEach((artifact) => {
      artifactCache.set(`${key}:${artifact.id}`, artifact);
    });
  }
  packCache.set(key, result);

  return NextResponse.json(result);
}
