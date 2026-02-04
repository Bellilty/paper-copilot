import type {
  ArtifactResult,
  ArtifactType,
  InputType,
  PaperDomain,
} from "@/lib/schema/paperBuilderSchema";

export async function generatePlotSpecArtifact(input: {
  id: string;
  type: ArtifactType;
  title: string;
  text: string;
  domain: PaperDomain;
  inputType: InputType;
  allowInference: boolean;
  clarifications: Record<string, string>;
}): Promise<ArtifactResult> {
  return {
    id: input.id,
    type: input.type,
    title: input.title,
    status: "template_only",
    payload: {
      plotSpec: {
        title: input.title,
        xAxis: { label: "<x variable>", scale: "linear" },
        yAxis: { label: "<y variable>", scale: "linear" },
        series: [{ label: "<series label>", data: "<no numbers>" }],
        notes: "Provide grounded variables and values; no fabricated numbers.",
      },
      svgSkeleton:
        '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect x="50" y="50" width="500" height="300" fill="white" stroke="#000"/><text x="300" y="380" text-anchor="middle">X axis</text><text x="20" y="200" text-anchor="middle" transform="rotate(-90 20 200)">Y axis</text></svg>',
    },
    notes: ["Template-only plot spec. Fill with grounded values."],
  };
}
