import type {
  ArtifactResult,
  ArtifactType,
  InputType,
  PaperDomain,
} from "@/lib/schema/paperBuilderSchema";
import { buildPackPlanner } from "@/lib/pipeline/packPlanner";
import { extractInfo, scoreCompleteness } from "@/lib/paperBuilder/completeness";
import { detectDomain } from "@/lib/domain/detectDomain";
import { generateDiagramArtifact } from "@/lib/pipeline/artifacts/diagramArtifact";
import { generateTableArtifact } from "@/lib/pipeline/artifacts/tableArtifact";
import { generatePlotSpecArtifact } from "@/lib/pipeline/artifacts/plotSpecArtifact";
import { generateChecklistArtifact } from "@/lib/pipeline/artifacts/checklistArtifact";

export interface PackInput {
  text: string;
  inputType: InputType;
  domain: PaperDomain;
  artifactTypes: ArtifactType[];
  allowInference: boolean;
  clarifications?: Record<string, string>;
}

export interface PackOutput {
  meta: {
    requires_questions: boolean;
    inferredDomain?: PaperDomain;
    completenessScore: number;
  };
  packPlanner: ReturnType<typeof buildPackPlanner>;
  artifacts: ArtifactResult[];
}

const CONCURRENCY_LIMIT = 3;

async function runWithLimit<T>(tasks: Array<() => Promise<T>>): Promise<T[]> {
  const results: T[] = [];
  let index = 0;

  async function worker() {
    while (index < tasks.length) {
      const current = index++;
      const result = await tasks[current]();
      results[current] = result;
    }
  }

  const workers = Array.from({ length: Math.min(CONCURRENCY_LIMIT, tasks.length) }, () =>
    worker()
  );
  await Promise.all(workers);
  return results;
}

function artifactRunner(type: ArtifactType) {
  if (type.endsWith("_diagram") || type.endsWith("_flow") || type.endsWith("_template")) {
    return generateDiagramArtifact;
  }
  if (type.endsWith("_table") || type.endsWith("_breakdown")) {
    return generateTableArtifact;
  }
  if (type.endsWith("_plot_spec") || type.endsWith("_curve_spec") || type === "spatial_map_artifact") {
    return generatePlotSpecArtifact;
  }
  if (type.endsWith("_checklist")) {
    return generateChecklistArtifact;
  }
  return generateDiagramArtifact;
}

export async function orchestratePack(input: PackInput): Promise<PackOutput> {
  const { text, inputType, allowInference } = input;
  let domain = input.domain;
  if (domain === "auto") {
    domain = detectDomain(text).domain;
  }
  const extracted = extractInfo(text, domain);
  const completeness = scoreCompleteness(extracted, input.artifactTypes, inputType, allowInference);
  const packPlanner = buildPackPlanner({
    text,
    domain,
    artifactTypes: input.artifactTypes,
  });

  const requiresQuestions =
    completeness.decision === "force_questions" ||
    completeness.decision === "suggest_questions";

  if (requiresQuestions) {
    return {
      meta: {
        requires_questions: true,
        inferredDomain: domain,
        completenessScore: completeness.score0to100,
      },
      packPlanner,
      artifacts: [],
    };
  }

  const tasks = packPlanner.artifacts.map((artifact) => async () => {
    const runner = artifactRunner(artifact.type);
    return runner({
      id: artifact.id,
      type: artifact.type,
      title: artifact.title,
      text,
      domain,
      inputType,
      allowInference,
      clarifications: input.clarifications ?? {},
    });
  });

  const artifacts = await runWithLimit(tasks);
  return {
    meta: {
      requires_questions: false,
      inferredDomain: domain,
      completenessScore: completeness.score0to100,
    },
    packPlanner,
    artifacts,
  };
}
