import type {
  ArtifactType,
  PackPlannerOutput,
  PaperDomain,
} from "@/lib/schema/paperBuilderSchema";
import { ARTIFACT_REQUIREMENTS } from "@/lib/paperBuilder/requirements";
import { extractInfo } from "@/lib/paperBuilder/completeness";

function humanizeArtifact(type: ArtifactType): string {
  return type
    .split("_")
    .map((t) => t.charAt(0).toUpperCase() + t.slice(1))
    .join(" ");
}

export function buildPackPlanner(input: {
  text: string;
  domain: PaperDomain;
  artifactTypes: ArtifactType[];
}): PackPlannerOutput {
  const { text, domain, artifactTypes } = input;
  const extracted = extractInfo(text, domain);

  const artifacts = artifactTypes.map((type, idx) => {
    const req = ARTIFACT_REQUIREMENTS[type];
    const required = req?.critical ?? [];
    const missing = required.filter((k) => !extracted[k]);
    return {
      id: `artifact_${idx + 1}`,
      type,
      title: humanizeArtifact(type),
      required_inputs: required,
      grounding_policy: "strict" as const,
      generation_plan: missing.length
        ? `Template-only until missing info resolved: ${missing.join(", ")}`
        : "Generate with strict grounding from provided text.",
    };
  });

  const missing_info = artifacts
    .map((a) => {
      const missing = a.required_inputs.filter((k) => !extracted[k]);
      return {
        artifactId: a.id,
        missing,
        suggested_questions: missing.map((m) => `Provide details for ${m}.`),
      };
    })
    .filter((m) => m.missing.length > 0);

  return {
    domain,
    artifacts,
    missing_info,
  };
}
