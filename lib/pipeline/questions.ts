import type {
  ArtifactType,
  InputType,
  PaperDomain,
  QuestionsResponse,
} from "@/lib/schema/paperBuilderSchema";
import { extractInfo, scoreCompleteness as scoreCompletenessV2 } from "@/lib/paperBuilder/completeness";

export function generateQuestions(
  text: string,
  inputType: InputType,
  domain: PaperDomain,
  artifactTypes: ArtifactType[],
  allowInference: boolean
): QuestionsResponse {
  const extracted = extractInfo(text, domain);
  const completeness = scoreCompletenessV2(extracted, artifactTypes, inputType, allowInference);
  const requiresQuestions =
    completeness.decision === "force_questions" ||
    completeness.decision === "suggest_questions";

  const questions = [];
  const addQ = (id: string, prompt: string, type: "boolean" | "single_choice" | "multi_choice" | "free_text", options?: string[]) => {
    questions.push({ id, prompt, type, options });
  };

  addQ("inputs", "What are the primary inputs to the method?", "free_text");
  addQ("outputs", "What are the primary outputs (artifacts or results) of the method?", "free_text");
  addQ("steps", "List the main steps/phases in order (short bullets).", "free_text");

  const missingKeys = new Set(
    completeness.missingByArtifact.flatMap((m) => m.missingCritical)
  );
  if (missingKeys.has("components") || missingKeys.has("population")) {
    addQ("entities", "Which entities/materials/samples are involved?", "free_text");
  }
  if (missingKeys.has("parameters")) {
    addQ("parameters", "Any key parameters or variants to highlight? (e.g., k, thresholds)", "free_text");
  }
  if (missingKeys.has("assumptions")) {
    addQ("constraints", "Any constraints, limitations, or reproducibility details to note?", "free_text");
  }

  if (domain === "bio_med") {
    addQ("cohort", "Is there a cohort or sample selection flow to include?", "boolean", ["yes", "no"]);
  }
  if (domain === "ml_ai") {
    addQ("train_infer", "Do you need training vs inference separation?", "boolean", ["yes", "no"]);
  }

  const trimmed = questions.slice(0, 10);
  return {
    questions: trimmed,
    requires_questions: requiresQuestions,
    completenessScore: completeness.score0to100,
    completenessBreakdown: completeness.dimensions,
    decision: completeness.decision,
    reasons: completeness.reasons,
    missingByArtifact: completeness.missingByArtifact,
    inferredDomain: domain === "auto" ? undefined : domain,
  };
}

