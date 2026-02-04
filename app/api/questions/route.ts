import { NextResponse } from "next/server";
import { z } from "zod";
import {
  artifactTypeSchema,
  inputTypeSchema,
  paperDomainSchema,
  questionsSchema,
} from "@/lib/schema/paperBuilderSchema";
import { detectDomain } from "@/lib/domain/detectDomain";
import { generateQuestions } from "@/lib/pipeline/questions";

const BODY_SIZE_LIMIT = 25_000;

const requestSchema = z.object({
  text: z.string().min(1),
  inputType: inputTypeSchema,
  domain: paperDomainSchema,
  artifactTypes: z.array(artifactTypeSchema).min(1),
  allowInference: z.boolean().optional(),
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

  const { text, inputType, artifactTypes } = parsed.data;
  const allowInference = parsed.data.allowInference ?? false;
  let domain = parsed.data.domain;
  if (domain === "auto") {
    domain = detectDomain(text).domain;
  }

  const response = generateQuestions(text, inputType, domain, artifactTypes, allowInference);
  const validated = questionsSchema.safeParse(response);
  if (!validated.success) {
    return NextResponse.json({ error: "Questions response invalid" }, { status: 500 });
  }

  return NextResponse.json(validated.data);
}
