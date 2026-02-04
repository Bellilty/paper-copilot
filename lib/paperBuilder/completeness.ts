import type {
  ArtifactType,
  InputType,
  PaperDomain,
} from "@/lib/schema/paperBuilderSchema";
import {
  ARTIFACT_REQUIREMENTS,
  type ExtractedInfo,
  type RequirementKey,
} from "@/lib/paperBuilder/requirements";

export interface CompletenessResult {
  score0to100: number;
  dimensions: Record<string, number>;
  missingByArtifact: {
    artifactType: ArtifactType;
    missingCritical: RequirementKey[];
    missingOptional: RequirementKey[];
  }[];
  decision: "generate" | "warn_generate" | "suggest_questions" | "force_questions";
  reasons: string[];
}

const DIMENSION_KEYS: RequirementKey[] = [
  "inputs",
  "outputs",
  "steps",
  "components",
  "parameters",
  "metrics",
  "population",
  "interventions",
  "outcomes",
  "assumptions",
  "time_order",
];

function textIncludesAny(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase();
  return keywords.some((kw) => lower.includes(kw));
}

export function extractInfo(text: string, domain: PaperDomain): ExtractedInfo {
  const lower = text.toLowerCase();
  const info: ExtractedInfo = {};

  if (textIncludesAny(lower, ["input", "dataset", "documents", "samples", "query"])) {
    info.inputs = true;
  }
  if (textIncludesAny(lower, ["output", "result", "answer", "prediction", "metric"])) {
    info.outputs = true;
  }
  if (textIncludesAny(lower, ["stage", "step", "pipeline", "process", "phase"])) {
    info.steps = true;
  }
  if (textIncludesAny(lower, ["component", "module", "encoder", "database", "index"])) {
    info.components = true;
  }
  if (textIncludesAny(lower, ["parameter", "k=", "top-k", "threshold", "rate"])) {
    info.parameters = true;
  }
  if (textIncludesAny(lower, ["metric", "accuracy", "f1", "auc", "rmse"])) {
    info.metrics = true;
  }
  if (textIncludesAny(lower, ["first", "second", "then", "finally", "before", "after"])) {
    info.time_order = true;
  }
  if (textIncludesAny(lower, ["assumption", "constraint", "limitation", "reproducibility"])) {
    info.assumptions = true;
  }
  if (domain === "bio_med") {
    if (textIncludesAny(lower, ["cohort", "patient", "subject", "sample"])) {
      info.population = true;
    }
    if (textIncludesAny(lower, ["treatment", "dose", "intervention"])) {
      info.interventions = true;
    }
    if (textIncludesAny(lower, ["outcome", "endpoint", "response"])) {
      info.outcomes = true;
    }
  }
  return info;
}

export function scoreCompleteness(
  extracted: ExtractedInfo,
  artifactTypes: ArtifactType[],
  inputType: InputType,
  allowInference: boolean
): CompletenessResult {
  const missingByArtifact = artifactTypes.map((artifactType) => {
    const req = ARTIFACT_REQUIREMENTS[artifactType];
    const missingCritical = (req?.critical ?? []).filter(
      (k) => !extracted[k]
    );
    const missingOptional = (req?.optional ?? []).filter(
      (k) => !extracted[k]
    );
    return { artifactType, missingCritical, missingOptional };
  });

  const dimensionScore: Record<string, number> = {};
  for (const key of DIMENSION_KEYS) {
    dimensionScore[key] = extracted[key] ? 2 : 0;
  }
  const total = Object.values(dimensionScore).reduce((a, b) => a + b, 0);
  const score0to100 = Math.round((total / (DIMENSION_KEYS.length * 2)) * 100);

  const missingCriticalTotal = missingByArtifact.reduce(
    (acc, m) => acc + m.missingCritical.length,
    0
  );

  let decision: CompletenessResult["decision"] = "generate";
  if (score0to100 >= 79) decision = "generate";
  else if (score0to100 >= 57) decision = "warn_generate";
  else if (score0to100 >= 36) decision = "suggest_questions";
  else decision = "force_questions";

  if (
    (inputType === "abstract" || inputType === "intro" || inputType === "results") &&
    !allowInference &&
    score0to100 < 57
  ) {
    decision = "force_questions";
  }

  const reasons: string[] = [];
  if (missingCriticalTotal > 0) reasons.push("Missing critical info for selected artifacts.");
  if (decision === "force_questions") reasons.push("Completeness too low for generation.");
  if (decision === "warn_generate") reasons.push("Proceeding with warnings; consider answering questions.");

  return {
    score0to100,
    dimensions: dimensionScore,
    missingByArtifact,
    decision,
    reasons,
  };
}
