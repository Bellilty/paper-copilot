import type {
  ArtifactResult,
  ArtifactType,
  InputType,
  PaperDomain,
} from "@/lib/schema/paperBuilderSchema";

const CHECKLIST_TEMPLATES: Record<ArtifactType, string[]> = {
  limitations_checklist: [
    "Identify primary limitations and potential biases.",
    "Clarify scope and generalization boundaries.",
  ],
  reproducibility_checklist: [
    "List required inputs/data sources.",
    "Describe preprocessing steps.",
    "Report key parameters and settings.",
  ],
  ethics_checklist: [
    "Confirm ethics approval and consent procedures.",
    "Describe privacy and data protection measures.",
  ],
  safety_handling_checklist: [
    "List hazardous materials and handling procedures.",
    "Describe disposal and safety protocols.",
  ],
};

export async function generateChecklistArtifact(input: {
  id: string;
  type: ArtifactType;
  title: string;
  text: string;
  domain: PaperDomain;
  inputType: InputType;
  allowInference: boolean;
  clarifications: Record<string, string>;
}): Promise<ArtifactResult> {
  const items = CHECKLIST_TEMPLATES[input.type] ?? ["<item>"];
  return {
    id: input.id,
    type: input.type,
    title: input.title,
    status: "template_only",
    payload: { items },
    notes: ["Template-only checklist. Replace placeholders with grounded items."],
  };
}
