import { NextResponse } from "next/server";
import { z } from "zod";
import {
  paperSectionInputsSchema,
  artifactTypeSchema,
} from "@/lib/schema/paperBuilderSchema";
import { orchestratePack } from "@/lib/pipeline/packOrchestrator";
import { buildPaperDraft, buildPaperExports } from "@/lib/pipeline/paperDraft";
import { getRecommendedArtifacts } from "@/lib/paperBuilder/recommendedArtifacts";

const BODY_SIZE_LIMIT = 50_000;

const requestSchema = paperSectionInputsSchema.extend({
  artifacts: z.array(artifactTypeSchema).optional(),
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

  const data = parsed.data;
  const artifacts =
    data.artifacts && data.artifacts.length > 0
      ? data.artifacts
      : getRecommendedArtifacts(data.domain, data.inputType, "build_paper");

  const packResult = await orchestratePack({
    text: data.sections.methods ?? data.sections.abstract ?? "",
    inputType: data.inputType,
    domain: data.domain,
    artifactTypes: artifacts,
    allowInference: data.allowInference,
    clarifications: data.clarifications,
  });

  if (packResult.meta.requires_questions) {
    return NextResponse.json(
      {
        error: "requires_questions",
        meta: packResult.meta,
        packPlanner: packResult.packPlanner,
      },
      { status: 409 }
    );
  }

  const draft = buildPaperDraft(data, packResult.artifacts);
  const exports = await buildPaperExports(draft);

  return NextResponse.json({
    draft,
    exports,
    artifacts: packResult.artifacts,
    meta: packResult.meta,
  });
}
