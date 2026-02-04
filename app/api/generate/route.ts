import { orchestrate } from "@/lib/pipeline/orchestrator";
import { NextResponse } from "next/server";

const BODY_SIZE_LIMIT = 25_000;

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
  const b = body as Record<string, unknown>;
  const methodText = typeof b.methodText === "string" ? b.methodText : "";
  const caption =
    typeof b.caption === "string" ? b.caption : "Overview of the proposed method.";
  let styles: ("NeurIPS" | "ICML" | "Clean")[] = ["NeurIPS", "ICML", "Clean"];
  if (Array.isArray(b.styles)) {
    const valid = ["NeurIPS", "ICML", "Clean"];
    styles = b.styles.filter(
      (s): s is "NeurIPS" | "ICML" | "Clean" =>
        typeof s === "string" && valid.includes(s)
    );
    if (styles.length === 0) styles = ["NeurIPS", "ICML", "Clean"];
  }
  const templateId = typeof b.templateId === "string" ? b.templateId : undefined;

  let result: Awaited<ReturnType<typeof orchestrate>>;
  try {
    result = await orchestrate({
      methodText,
      caption,
      styles,
      templateId,
    });
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    return NextResponse.json(
      { error, code: "UNEXPECTED_ERROR" },
      { status: 500 }
    );
  }

  if ("error" in result) {
    const validationCodes = [
      "VALIDATION",
      "INPUT_TOO_LONG",
      "PLANNER_INVALID_JSON",
      "PLANNER_MISSING_QUOTES",
      "STYLIST_INVALID_IDS",
      "CRITIC",
      "CRITIC_INVALID_JSON",
    ];
    const isValidationError = result.code && validationCodes.includes(result.code);
    const errorPayload: Record<string, unknown> = {
      error: result.error,
      code: result.code,
    };
    if (result.details) {
      const errorObj: Record<string, unknown> = {
        stage: result.details.stage,
        style: result.details.style,
        message: result.error,
      };
      if (result.details.unknownIds) {
        errorObj.unknownIds = result.details.unknownIds;
      }
      if (result.details.unknownFlows) {
        errorObj.unknownFlows = result.details.unknownFlows;
      }
      if (result.details.missingIds) {
        errorObj.missingIds = result.details.missingIds;
      }
      if (result.details.missingFlows) {
        errorObj.missingFlows = result.details.missingFlows;
      }
      if (result.details.duplicateFlows) {
        errorObj.duplicateFlows = result.details.duplicateFlows;
      }
      errorPayload.error = errorObj;
    }
    return NextResponse.json(errorPayload, {
      status: isValidationError ? 400 : 500,
    });
  }

  return NextResponse.json({
    planner: result.planner,
    variants: result.variants.map((v) => ({
      style: v.style,
      layoutJson: v.layoutJson,
      svg: v.svg,
      pngDataUrl: v.pngDataUrl,
      critique: v.critique,
    })),
    meta: result.meta,
  });
}
