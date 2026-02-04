"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { VariantCard } from "@/components/VariantCard";
import { EditableTableArtifact } from "@/components/EditableTableArtifact";
import { EditablePlotSpecArtifact } from "@/components/EditablePlotSpecArtifact";
import { EditableChecklistArtifact } from "@/components/EditableChecklistArtifact";
import { getRecommendedArtifacts } from "@/lib/paperBuilder/recommendedArtifacts";
import type { PaperDraft, PaperExport } from "@/lib/schema/paperBuilderSchema";
import { applySuggestedFix, type SuggestedFixAction } from "@/lib/utils/criticPatches";
import { safeParseStylistLayout } from "@/lib/schema/stylistSchema";
import { renderSvgDeterministic } from "@/lib/pipeline/renderSvgDeterministic";

const STYLES = ["NeurIPS", "ICML", "Clean"] as const;
const DOMAINS = [
  "auto",
  "ml_ai",
  "bio_med",
  "chemistry",
  "materials_science",
  "physics",
  "economics_social_science",
  "engineering_systems",
  "computer_science",
  "statistics",
  "climate_energy",
  "geoscience",
  "psychology",
  "neuroscience",
  "public_health",
  "finance",
  "other",
] as const;
const INPUT_TYPES = [
  "abstract",
  "intro",
  "related_work",
  "method",
  "data_materials",
  "experimental_setup",
  "results",
  "discussion",
  "full_paper",
  "other",
] as const;
const OUTPUT_MODES = ["single_artifact", "figure_pack", "build_paper"] as const;

const ARTIFACT_GROUPS: Record<string, string[]> = {
  universal: [
    "method_overview_diagram",
    "study_design_flow",
    "data_provenance_table",
    "variables_endpoints_table",
    "results_main_table",
    "key_results_plot_spec",
    "ablation_table",
    "qualitative_examples_layout",
    "limitations_checklist",
    "reproducibility_checklist",
    "captions_pack",
  ],
  ml_ai: [
    "architecture_diagram",
    "training_vs_inference_diagram",
    "evaluation_pipeline_diagram",
    "ablation_table",
    "latency_cost_table",
    "dataset_statistics_table",
    "hyperparameter_table",
    "compute_budget_table",
    "error_analysis_table",
    "robustness_fairness_plot_spec",
  ],
  bio_med: [
    "protocol_flow_diagram",
    "cohort_flow_diagram",
    "experimental_timeline",
    "controls_matrix_table",
    "dose_response_plot_spec",
    "calibration_curve_spec",
    "patient_characteristics_table",
    "intervention_outcome_matrix",
    "survival_curve_spec",
    "ethics_checklist",
  ],
  chemistry: [
    "reaction_scheme_template",
    "reaction_scheme_set_diagram",
    "synthesis_protocol_flow",
    "materials_reagents_table",
    "instrumentation_summary_table",
    "conditions_table",
    "yield_selectivity_table",
    "optimization_table",
    "scope_table",
    "mechanistic_proposal_diagram",
    "kinetics_plot_spec",
    "xray_structure_figure_diagram",
    "safety_handling_checklist",
    "analytical_results_plot_spec",
  ],
  materials_science: [
    "reaction_scheme_template",
    "synthesis_protocol_flow",
    "materials_reagents_table",
    "instrumentation_summary_table",
    "conditions_table",
    "yield_selectivity_table",
  ],
  physics: [
    "apparatus_diagram_template",
    "measurement_pipeline",
    "uncertainty_budget_table",
  ],
  computer_science: [
    "system_architecture_diagram",
    "deployment_diagram",
    "failure_modes_table",
    "throughput_latency_breakdown",
  ],
  statistics: [
    "results_main_table",
    "key_results_plot_spec",
    "assumptions_table",
    "robustness_checks_table",
  ],
  economics_social_science: [
    "causal_dag_template",
    "identification_strategy_flow",
    "assumptions_table",
    "robustness_checks_table",
    "regression_results_table",
    "survey_household_summary_table",
  ],
  psychology: [
    "experimental_design_flow",
    "stimuli_task_timeline",
    "participant_demographics_table",
    "behavioral_results_plot_spec",
    "ethics_checklist",
  ],
  neuroscience: [
    "experimental_design_flow",
    "stimuli_task_timeline",
    "participant_demographics_table",
    "behavioral_results_plot_spec",
    "neuroimaging_pipeline_diagram",
    "ethics_checklist",
  ],
  public_health: [
    "study_design_flow",
    "cohort_flow_diagram",
    "patient_characteristics_table",
    "variables_endpoints_table",
    "ethics_checklist",
  ],
  finance: [
    "results_main_table",
    "key_results_plot_spec",
    "assumptions_table",
    "robustness_checks_table",
  ],
  climate_energy: [
    "system_model_diagram",
    "data_sources_preprocessing_flow",
    "scenario_comparison_table",
    "uncertainty_table",
    "time_series_plot_spec",
  ],
  geoscience: [
    "system_model_diagram",
    "data_sources_preprocessing_flow",
    "scenario_comparison_table",
    "uncertainty_table",
    "spatial_map_artifact",
  ],
  engineering_systems: [
    "system_architecture_diagram",
    "deployment_diagram",
    "failure_modes_table",
    "throughput_latency_breakdown",
  ],
};

type Style = (typeof STYLES)[number];
type Domain = (typeof DOMAINS)[number];
type InputType = (typeof INPUT_TYPES)[number];
type OutputMode = (typeof OUTPUT_MODES)[number];
type ArtifactType = string;

interface Critique {
  severity: string;
  issues: { type: string; description: string }[];
  suggested_fixes: string[];
  revised_layout_json: string;
}

interface Variant {
  style: string;
  layoutJson: string;
  svg: string;
  pngDataUrl: string;
  critique: Critique;
}

interface GenerateResponse {
  planner: unknown;
  variants: Variant[];
  meta: {
    refinementUsed: boolean;
    timingsMs: {
      planner: number;
      stylist: number;
      critic: number;
      renderSvg: number;
      svgToPng: number;
      variantsTotal: number;
    };
    tokens: { input: number; output: number };
    costUsdEstimate: number;
    trimmed?: boolean;
  };
}

interface QuestionsResponse {
  questions: { id: string; prompt: string; type: string; options?: string[] }[];
  requires_questions: boolean;
  completenessScore: number;
  completenessBreakdown: Record<string, number>;
  decision: "generate" | "warn_generate" | "suggest_questions" | "force_questions";
  reasons: string[];
  missingByArtifact: { artifactType: string; missingCritical: string[]; missingOptional: string[] }[];
  inferredDomain?: Domain;
}

interface PackResponse {
  meta: {
    requires_questions: boolean;
    inferredDomain?: Domain;
    completenessScore: number;
  };
  packPlanner: unknown;
  artifacts: Array<{
    id: string;
    type: string;
    title: string;
    status: string;
    payload: Record<string, unknown>;
    notes?: string[];
  }>;
}

interface PaperResponse {
  draft: PaperDraft;
  exports: PaperExport;
  artifacts: PackResponse["artifacts"];
  meta: { requires_questions: boolean; inferredDomain?: Domain; completenessScore: number };
}

type EditorImage = {
  id: string;
  name: string;
  dataUrl: string;
};

type EditorSection = {
  id: string;
  key: "abstract" | "introduction" | "methods" | "results" | "discussion";
  title: string;
  content: string;
  images: EditorImage[];
  order: string[];
};

export default function Page() {
  const [methodText, setMethodText] = useState("");
  const [caption, setCaption] = useState("Overview of the proposed method.");
  const [domain, setDomain] = useState<Domain>("auto");
  const [inputType, setInputType] = useState<InputType>("method");
  const [outputMode, setOutputMode] = useState<OutputMode>("single_artifact");
  const [goal, setGoal] = useState<"visualize" | "figures" | "paper">("visualize");
  const [allowInference, setAllowInference] = useState(false);
  const [showAllDomains, setShowAllDomains] = useState(false);
  const [artifactSearch, setArtifactSearch] = useState("");
  const [artifactTypeFilter, setArtifactTypeFilter] = useState<
    "all" | "diagram" | "table" | "plot" | "checklist"
  >("all");
  const [selectedArtifacts, setSelectedArtifacts] = useState<string[]>([]);
  const [questions, setQuestions] = useState<QuestionsResponse | null>(null);
  const [clarifications, setClarifications] = useState<Record<string, string>>({});
  const [packResult, setPackResult] = useState<PackResponse | null>(null);
  const [packArtifacts, setPackArtifacts] = useState<PackResponse["artifacts"]>([]);
  const [packUndo, setPackUndo] = useState<Record<string, string[]>>({});
  const [packError, setPackError] = useState<string | null>(null);
  const [paperResult, setPaperResult] = useState<PaperResponse | null>(null);
  const [paperError, setPaperError] = useState<string | null>(null);
  const [selectedStyles, setSelectedStyles] = useState<Style[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<{
    stage?: string;
    style?: string;
    message?: string;
    unknownIds?: string[];
    unknownFlows?: string[];
  } | null>(null);
  const [result, setResult] = useState<GenerateResponse | null>(null);

  const [paperMeta, setPaperMeta] = useState({
    title: "",
    authors: "",
    affiliations: "",
    venue: "",
    keywords: "",
  });
  const [paperSections, setPaperSections] = useState({
    abstract: "",
    introduction: "",
    methods: "",
    results: "",
    discussion: "",
  });
  const [editorSections, setEditorSections] = useState<EditorSection[]>([]);
  const [editorImporting, setEditorImporting] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [editorDragId, setEditorDragId] = useState<string | null>(null);
  const [editorBlockDrag, setEditorBlockDrag] = useState<{
    sectionId: string;
    blockId: string;
  } | null>(null);
  const [editorTemplate, setEditorTemplate] = useState("article");
  const [paperDomainInputs, setPaperDomainInputs] = useState({
    chemistry: {
      reagents: "",
      conditions: "",
      reactionSchemes: "",
      optimization: "",
      scope: "",
      safety: "",
      analytics: "",
      kinetics: "",
      xray: "",
    },
    materials_science: { synthesis: "", processing: "", characterization: "", outcomes: "" },
    ml_ai: { datasets: "", model: "", training: "", evaluation: "", ablations: "" },
    bio_med: { cohort: "", protocol: "", outcomes: "", controls: "", ethics: "" },
    physics: { apparatus: "", measurement: "", calibration: "" },
    computer_science: { system: "", dataFlow: "", deployment: "", metrics: "" },
    statistics: { data: "", assumptions: "", models: "", metrics: "" },
    economics_social_science: { design: "", identification: "", outcomes: "" },
    psychology: { participants: "", tasks: "", measures: "" },
    neuroscience: { stimuli: "", imaging: "", behavioral: "" },
    public_health: { population: "", design: "", outcomes: "" },
    finance: { dataSources: "", models: "", evaluation: "" },
    climate_energy: { systemModel: "", scenarios: "", outputs: "" },
    geoscience: { dataSources: "", processing: "", outputs: "" },
    engineering_systems: { architecture: "", components: "", performance: "" },
    other: { inputs: "", steps: "", outputs: "" },
  });
  const sectionOrder: EditorSection["key"][] = [
    "abstract",
    "introduction",
    "methods",
    "results",
    "discussion",
  ];
  const sectionLabels: Record<EditorSection["key"], string> = {
    abstract: "Abstract",
    introduction: "Introduction",
    methods: "Methods",
    results: "Results",
    discussion: "Discussion",
  };

  // Load templates from localStorage
  useEffect(() => {
    const stored = localStorage.getItem("paperbanana-templates");
    if (stored) {
      try {
        setTemplates(JSON.parse(stored));
      } catch {
        // Invalid JSON, ignore
      }
    }
  }, []);

  useEffect(() => {
    if (outputMode !== "build_paper") return;
    if (!methodText.trim()) return;
    setPaperSections((prev) => {
      const next = { ...prev };
      if (inputType === "abstract" && !prev.abstract.trim()) {
        next.abstract = methodText.trim();
      } else if (inputType === "intro" && !prev.introduction.trim()) {
        next.introduction = methodText.trim();
      } else if (inputType === "related_work" && !prev.introduction.trim()) {
        next.introduction = methodText.trim();
      } else if (inputType === "results" && !prev.results.trim()) {
        next.results = methodText.trim();
      } else if (!prev.methods.trim()) {
        next.methods = methodText.trim();
      }
      return next;
    });
  }, [outputMode, methodText, inputType]);

  useEffect(() => {
    if (packResult?.artifacts) {
      setPackArtifacts(packResult.artifacts);
      setPackUndo({});
    }
  }, [packResult]);

  const applyPackFix = useCallback(
    async (artifactId: string, fix: SuggestedFixAction) => {
      let nextLayoutJson = "";
      let prevLayoutJson = "";
      setPackArtifacts((prev) =>
        prev.map((artifact) => {
          if (artifact.id !== artifactId) return artifact;
          const payload = artifact.payload as any;
          prevLayoutJson = payload.layoutJson || "";
          if (!payload.layoutJson) return artifact;
          const parsed = safeParseStylistLayout(JSON.parse(payload.layoutJson));
          if (!parsed.success) return artifact;
          const nextLayout = applySuggestedFix(parsed.data, fix);
          nextLayoutJson = JSON.stringify(nextLayout, null, 2);
          return {
            ...artifact,
            payload: {
              ...payload,
              layoutJson: nextLayoutJson,
            },
          };
        })
      );
      if (prevLayoutJson) {
        setPackUndo((prev) => ({
          ...prev,
          [artifactId]: [...((prev[artifactId] ?? []).slice(0, 9)), prevLayoutJson],
        }));
      }
      if (nextLayoutJson) {
        const nextSvg = await renderSvgDeterministic(nextLayoutJson, {
          labelStrict: inputType !== "method",
        });
        setPackArtifacts((prev) =>
          prev.map((a) =>
            a.id === artifactId
              ? {
                  ...a,
                  payload: { ...a.payload, svg: nextSvg },
                }
              : a
          )
        );
      }
    },
    [inputType]
  );

  const undoPackFix = useCallback(
    async (artifactId: string) => {
      const stack = packUndo[artifactId] ?? [];
      const last = stack[stack.length - 1];
      if (!last) return;
      setPackUndo((prev) => ({
        ...prev,
        [artifactId]: prev[artifactId].slice(0, -1),
      }));
      const restoredPayload = JSON.parse(last);
      if (restoredPayload.layoutJson) {
        const nextSvg = await renderSvgDeterministic(restoredPayload.layoutJson, {
          labelStrict: inputType !== "method",
        });
        setPackArtifacts((prev) =>
          prev.map((a) =>
            a.id === artifactId
              ? { ...a, payload: { ...restoredPayload, svg: nextSvg } }
              : a
          )
        );
        return;
      }
      setPackArtifacts((prev) =>
        prev.map((a) =>
          a.id === artifactId ? { ...a, payload: restoredPayload } : a
        )
      );
    },
    [packUndo, inputType]
  );

  const updateTableArtifact = useCallback(
    (artifactId: string, payload: { columns: string[]; rows: string[][]; csv: string }) => {
      setPackArtifacts((prev) =>
        prev.map((a) =>
          a.id === artifactId ? { ...a, payload: { ...a.payload, ...payload } } : a
        )
      );
      const artifact = packArtifacts.find((a) => a.id === artifactId);
      if (artifact) {
        setPackUndo((prev) => ({
          ...prev,
          [artifactId]: [
            ...((prev[artifactId] ?? []).slice(0, 9)),
            JSON.stringify(artifact.payload),
          ],
        }));
      }
    },
    [packArtifacts]
  );

  const updatePlotSpecArtifact = useCallback(
    (artifactId: string, payload: { plotSpec: any; svgSkeleton: string }) => {
      setPackArtifacts((prev) =>
        prev.map((a) =>
          a.id === artifactId ? { ...a, payload: { ...a.payload, ...payload } } : a
        )
      );
      const artifact = packArtifacts.find((a) => a.id === artifactId);
      if (artifact) {
        setPackUndo((prev) => ({
          ...prev,
          [artifactId]: [
            ...((prev[artifactId] ?? []).slice(0, 9)),
            JSON.stringify(artifact.payload),
          ],
        }));
      }
    },
    [packArtifacts]
  );

  const updateChecklistArtifact = useCallback(
    (artifactId: string, payload: { items: string[] }) => {
      setPackArtifacts((prev) =>
        prev.map((a) =>
          a.id === artifactId ? { ...a, payload: { ...a.payload, ...payload } } : a
        )
      );
      const artifact = packArtifacts.find((a) => a.id === artifactId);
      if (artifact) {
        setPackUndo((prev) => ({
          ...prev,
          [artifactId]: [
            ...((prev[artifactId] ?? []).slice(0, 9)),
            JSON.stringify(artifact.payload),
          ],
        }));
      }
    },
    [packArtifacts]
  );

  const downloadArtifactPayload = useCallback((artifact: PackResponse["artifacts"][number]) => {
    const blob = new Blob([JSON.stringify(artifact.payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${artifact.id}-${artifact.type}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const toggleStyle = useCallback((s: Style) => {
    setSelectedStyles((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    );
  }, []);

  const toggleArtifact = useCallback((a: string) => {
    setSelectedArtifacts((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  }, []);

  const applyRecommended = useCallback(() => {
    const rec = getRecommendedArtifacts(domain, inputType, outputMode);
    setSelectedArtifacts(rec);
  }, [domain, inputType, outputMode]);

  useEffect(() => {
    if (domain === "chemistry") {
      const chemistryFull = [
        ...ARTIFACT_GROUPS.universal,
        ...ARTIFACT_GROUPS.chemistry,
      ];
      setSelectedArtifacts(Array.from(new Set(chemistryFull)));
      return;
    }
    applyRecommended();
  }, [applyRecommended, domain]);

  const handleGenerateQuestions = useCallback(async () => {
    setPackError(null);
    setQuestions(null);
    setPackResult(null);
    const artifacts =
      selectedArtifacts.length > 0
        ? selectedArtifacts
        : ARTIFACT_GROUPS.universal;
    try {
      const res = await fetch("/api/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: methodText.trim(),
          inputType,
          domain,
          artifactTypes: artifacts,
          allowInference,
        }),
      });
      const data = (await res.json()) as QuestionsResponse;
      if (!res.ok) {
        setPackError(typeof (data as any).error === "string" ? (data as any).error : `HTTP ${res.status}`);
        return;
      }
      setQuestions(data);
    } catch (e) {
      setPackError(e instanceof Error ? e.message : String(e));
    }
  }, [methodText, inputType, domain, selectedArtifacts, allowInference]);

  const handleGeneratePack = useCallback(async (forceGenerate?: boolean) => {
    setPackError(null);
    setPackResult(null);
    const artifacts =
      selectedArtifacts.length > 0
        ? selectedArtifacts
        : ARTIFACT_GROUPS.universal;
    try {
      const qRes = await fetch("/api/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: methodText.trim(),
          inputType,
          domain,
          artifactTypes: artifacts,
          allowInference,
        }),
      });
      const qData = (await qRes.json()) as QuestionsResponse;
      if (!qRes.ok) {
        setPackError(typeof (qData as any).error === "string" ? (qData as any).error : `HTTP ${qRes.status}`);
        return;
      }
      setQuestions(qData);
      const hasAnyAnswer = Object.values(clarifications).some((v) => String(v).trim().length > 0);
      const allAnswered =
        qData.questions?.length > 0
          ? qData.questions.every((q) => String(clarifications[q.id] ?? "").trim().length > 0)
          : hasAnyAnswer;
      if (qData.decision === "force_questions" && !forceGenerate && !allAnswered) {
        setPackError("Questions required. Please answer before generating.");
        return;
      }
      if (qData.requires_questions && !forceGenerate && !hasAnyAnswer) {
        setPackError("Questions suggested. Provide answers or generate anyway.");
        return;
      }
      const res = await fetch("/api/pack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: methodText.trim(),
          inputType,
          domain,
          artifactTypes: artifacts,
          allowInference,
          clarifications,
        }),
      });
      const data = (await res.json()) as PackResponse;
      if (!res.ok) {
        setPackError(typeof (data as any).error === "string" ? (data as any).error : `HTTP ${res.status}`);
        return;
      }
      setPackResult(data);
    } catch (e) {
      setPackError(e instanceof Error ? e.message : String(e));
    }
  }, [methodText, inputType, domain, selectedArtifacts, allowInference, clarifications]);

  const handleGeneratePaper = useCallback(async () => {
    setPaperError(null);
    setPaperResult(null);
    try {
      const res = await fetch("/api/paper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          metadata: {
            title: paperMeta.title || "Untitled",
            authors: paperMeta.authors
              ? paperMeta.authors.split(",").map((s) => s.trim()).filter(Boolean)
              : [],
            affiliations: paperMeta.affiliations
              ? paperMeta.affiliations.split(",").map((s) => s.trim()).filter(Boolean)
              : [],
            venue: paperMeta.venue || undefined,
            keywords: paperMeta.keywords
              ? paperMeta.keywords.split(",").map((s) => s.trim()).filter(Boolean)
              : [],
          },
          sections: paperSections,
          domain,
          inputType,
          allowInference,
          artifacts: selectedArtifacts,
          clarifications,
          domainSpecific: {
            [domain]: (paperDomainInputs as any)[domain] ?? {},
          },
        }),
      });
      const data = (await res.json()) as PaperResponse | { error: string };
      if (!res.ok) {
        setPaperError("error" in data ? data.error : `HTTP ${res.status}`);
        return;
      }
      setPaperResult(data as PaperResponse);
    } catch (e) {
      setPaperError(e instanceof Error ? e.message : String(e));
    }
  }, [
    paperMeta,
    paperSections,
    domain,
    inputType,
    allowInference,
    selectedArtifacts,
    clarifications,
    paperDomainInputs,
  ]);

  const sectionHelperText: Record<InputType, string> = {
    method: "Best fidelity. Full pipeline extraction.",
    abstract: "Abstracts often omit steps; output will remain strict.",
    results: "Non-procedural sections may produce partial artifacts.",
    intro: "Non-procedural sections may produce partial artifacts.",
    related_work: "Non-procedural sections may produce partial artifacts.",
    data_materials: "Materials/data sections may omit process flow details.",
    experimental_setup: "Strong fit for protocol-style artifacts.",
    discussion: "Discussion may omit concrete pipeline steps.",
    full_paper: "Only the selected section is used unless specified.",
    other: "Content may be partial; outputs will remain strict.",
  };

  const readinessDecision = questions?.decision ?? "generate";
  const answeredCount = questions
    ? questions.questions.filter((q) => (clarifications[q.id] ?? "").trim().length > 0).length
    : 0;
  const allQuestionsAnswered =
    questions && questions.questions.length > 0
      ? answeredCount === questions.questions.length
      : false;
  const readinessNote =
    readinessDecision === "force_questions"
      ? allQuestionsAnswered
        ? "Answers received. You can generate now."
        : "Critical information is missing. Answering a few questions will improve accuracy."
      : readinessDecision === "suggest_questions"
        ? "You can generate now, but outputs may be partial or template-only."
        : readinessDecision === "warn_generate"
          ? "Proceeding is possible, but quality may be improved."
          : "Ready to generate.";

  const statusLabel = (status: string) => {
    switch (status) {
      case "ok":
        return "Grounded";
      case "template_only":
        return "Template";
      case "needs_info":
        return "Partial";
      case "error":
        return "Error";
      default:
        return status;
    }
  };

  const statusClass = (status: string) => {
    switch (status) {
      case "ok":
        return "bg-emerald-50 text-emerald-700";
      case "template_only":
        return "bg-slate-100 text-slate-600";
      case "needs_info":
        return "bg-amber-50 text-amber-700";
      case "error":
        return "bg-red-50 text-red-700";
      default:
        return "bg-slate-100 text-slate-600";
    }
  };

  const getArtifactKind = (name: string) => {
    if (name.includes("diagram") || name.includes("flow") || name.includes("template")) {
      return "diagram";
    }
    if (name.includes("table") || name.includes("matrix") || name.includes("breakdown")) {
      return "table";
    }
    if (name.includes("plot_spec") || name.includes("curve_spec") || name.includes("plot")) {
      return "plot";
    }
    if (name.includes("checklist")) return "checklist";
    return "other";
  };

  const getArtifactImportance = (name: string) => {
    if (
      name.includes("method_overview") ||
      name.includes("protocol_flow") ||
      name.includes("synthesis_protocol_flow") ||
      name.includes("reaction_scheme") ||
      name.includes("system_architecture_diagram") ||
      name.includes("study_design_flow") ||
      name.includes("cohort_flow_diagram") ||
      name.includes("results_main_table") ||
      name.includes("key_results_plot_spec")
    ) {
      return "high";
    }
    if (
      name.includes("limitations") ||
      name.includes("reproducibility") ||
      name.includes("ethics") ||
      name.includes("conditions_table") ||
      name.includes("materials_reagents_table") ||
      name.includes("instrumentation_summary_table")
    ) {
      return "medium";
    }
    return "optional";
  };

  const getArtifactExample = (name: string) => {
    const examples: Record<string, string> = {
      method_overview_diagram: "Example: Input → Process → Output",
      study_design_flow: "Example: Cohort → Intervention → Outcome",
      data_provenance_table: "Example: Source, license, version, coverage",
      variables_endpoints_table: "Example: Variable, definition, units",
      results_main_table: "Example: Metric, value, baseline",
      key_results_plot_spec: "Example: Metric vs method plot",
      ablation_table: "Example: Component removed → delta",
      qualitative_examples_layout: "Example: Before/after samples",
      limitations_checklist: "Example: Biases, constraints, failure modes",
      reproducibility_checklist: "Example: Code/data availability, seeds",
      reaction_scheme_template: "Example: A + B → C with conditions",
      synthesis_protocol_flow: "Example: Feed → Reaction → Workup → Purify",
      materials_reagents_table: "Example: Reagent, purity, supplier",
      instrumentation_summary_table: "Example: Reactor, pump, sensor",
      conditions_table: "Example: Temp, pressure, flow rate",
      yield_selectivity_table: "Example: Yield %, selectivity %",
      safety_handling_checklist: "Example: Hazards, PPE, quench",
      analytical_results_plot_spec: "Example: Yield vs time/temperature",
      reaction_scheme_set_diagram: "Example: Scheme 1–3 with conditions",
      optimization_table: "Example: Entry, catalyst, yield",
      scope_table: "Example: Substrate → product yields",
      mechanistic_proposal_diagram: "Example: Proposed steps A → B → C",
      kinetics_plot_spec: "Example: Conversion vs time",
      xray_structure_figure_diagram: "Example: ORTEP-style structure",
    };
    return examples[name];
  };

  const getArtifactDescription = (name: string) => {
    const kind = getArtifactKind(name);
    const label = name.replace(/_/g, " ");
    if (name.includes("flow")) return "Flow-style diagram of the process.";
    if (kind === "diagram") return `Diagram of ${label}.`;
    if (kind === "table") return `Table summarizing ${label}.`;
    if (kind === "plot") return `Plot specification for ${label}.`;
    if (kind === "checklist") return `Checklist for ${label}.`;
    return `Artifact for ${label}.`;
  };

  const domainPlaceholder: Record<Domain, string> = {
    auto: "Paste the selected section of your paper here...",
    ml_ai: "Describe your model, data, training, and evaluation steps.",
    bio_med: "Describe cohort selection, protocol, interventions, and outcomes.",
    chemistry: "Describe reaction setup, flows, conditions, purification, and outputs.",
    materials_science: "Describe synthesis, characterization, and processing steps.",
    physics: "Describe apparatus, measurements, and analysis pipeline.",
    computer_science: "Describe system components, data flow, and evaluation.",
    statistics: "Describe data, models, assumptions, and evaluation metrics.",
    economics_social_science: "Describe design, identification strategy, and outcomes.",
    psychology: "Describe participants, tasks, and measurements.",
    neuroscience: "Describe stimuli, imaging pipeline, and analyses.",
    public_health: "Describe study design, population, and outcomes.",
    finance: "Describe data sources, models, and evaluation.",
    climate_energy: "Describe system model, scenarios, and outputs.",
    geoscience: "Describe data sources, processing, and analysis pipeline.",
    engineering_systems: "Describe architecture, deployment, and performance.",
    other: "Describe inputs, steps, and outputs in order.",
  };

  const domainGuide: Record<Domain, string[]> = {
    auto: ["Include inputs, steps, and outputs in order."],
    ml_ai: ["Datasets", "Model components", "Training vs inference", "Metrics"],
    bio_med: ["Cohort/participants", "Intervention/exposure", "Outcomes", "Timeline"],
    chemistry: ["Reagents/streams", "Reactors/conditions", "Workup/purification", "Outputs"],
    materials_science: ["Synthesis route", "Processing steps", "Characterization", "Outputs"],
    physics: ["Apparatus", "Measurement pipeline", "Calibration/uncertainty"],
    computer_science: ["System components", "Data flow", "Deployment", "Metrics"],
    statistics: ["Data/assumptions", "Models", "Evaluation metrics"],
    economics_social_science: ["Identification strategy", "Data sources", "Outcomes"],
    psychology: ["Participants", "Stimuli/tasks", "Measures"],
    neuroscience: ["Stimuli", "Imaging pipeline", "Behavioral measures"],
    public_health: ["Population", "Design", "Outcomes"],
    finance: ["Data sources", "Model", "Evaluation"],
    climate_energy: ["System model", "Scenarios", "Key outputs"],
    geoscience: ["Data sources", "Processing", "Spatial/temporal outputs"],
    engineering_systems: ["Architecture", "Components", "Performance"],
    other: ["Inputs", "Steps", "Outputs"],
  };

  const domainExampleText: Record<Domain, string> = {
    auto: "Example: Input → Process → Output, key steps in order.",
    ml_ai: "Example: Data → Model → Training → Evaluation (metrics).",
    bio_med: "Example: Cohort → Intervention → Outcomes → Analysis.",
    chemistry:
      "Example: Feed streams → Reactor (conditions) → Workup → Purification → Collection.",
    materials_science: "Example: Synthesis → Processing → Characterization → Results.",
    physics: "Example: Apparatus → Measurement → Calibration → Analysis.",
    computer_science: "Example: System components → Data flow → Evaluation.",
    statistics: "Example: Data → Model → Assumptions → Metrics.",
    economics_social_science: "Example: Design → Identification → Outcomes.",
    psychology: "Example: Participants → Task → Measures → Analysis.",
    neuroscience: "Example: Stimuli → Imaging → Behavioral measures → Analysis.",
    public_health: "Example: Population → Study design → Outcomes.",
    finance: "Example: Data sources → Model → Evaluation.",
    climate_energy: "Example: System model → Scenarios → Outputs.",
    geoscience: "Example: Data sources → Processing → Spatial/temporal outputs.",
    engineering_systems: "Example: Architecture → Components → Performance.",
    other: "Example: Inputs → Steps → Outputs.",
  };
  const filteredArtifacts = (items: string[]) => {
    return items.filter((a) => {
      const kind = getArtifactKind(a);
      const matchesType = artifactTypeFilter === "all" ? true : kind === artifactTypeFilter;
      const matchesSearch =
        artifactSearch.trim().length === 0 ||
        a.toLowerCase().includes(artifactSearch.trim().toLowerCase());
      return matchesType && matchesSearch;
    });
  };

  const getVisibleArtifacts = () =>
    Object.entries(ARTIFACT_GROUPS)
      .filter(([group]) => (showAllDomains ? true : group === "universal" || group === domain))
      .flatMap(([, items]) => filteredArtifacts(items));
  const importanceLevels = ["high", "medium", "optional"] as const;
  const artifactGroupCards = Object.entries(ARTIFACT_GROUPS)
    .filter(([group]) => (showAllDomains ? true : group === "universal" || group === domain))
    .map(([group, items]) => {
      const filtered = filteredArtifacts(items);
      return (
        <div key={group} className="rounded border border-slate-200 p-2">
          <div className="text-xs font-semibold text-slate-600">{group}</div>
          {group === "universal" && (
            <div className="mt-1 text-[11px] text-slate-500">
              Core artifacts that apply across domains.
            </div>
          )}
          {group === domain && group !== "universal" && (
            <div className="mt-1 text-[11px] text-slate-500">
              Domain-specific artifacts for {domain}.
            </div>
          )}
          {importanceLevels.map((level) => {
            const levelItems = filtered.filter((a) => getArtifactImportance(a) === level);
            if (levelItems.length === 0) return null;
            return (
              <div key={level} className="mt-2">
                <div className="text-[11px] font-semibold uppercase text-slate-500">
                  {level === "high" ? "Core" : level === "medium" ? "Recommended" : "Optional"}
                </div>
                <div className="mt-1 space-y-1">
                  {levelItems.map((a) => (
                    <label key={a} className="flex items-start gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={selectedArtifacts.includes(a)}
                        onChange={() => toggleArtifact(a)}
                      />
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span title={getArtifactExample(a) ?? "Generates one artifact"}>
                            {a}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                            {getArtifactKind(a)}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                            {level}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {getArtifactDescription(a)}
                          {getArtifactExample(a) ? ` · ${getArtifactExample(a)}` : ""}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="text-[11px] text-slate-400">No items match your filters.</div>
          )}
        </div>
      );
    });

  const handleGenerate = useCallback(async () => {
    setError(null);
    setErrorDetails(null);
    setResult(null);
    const styles =
      selectedStyles.length > 0 ? selectedStyles : (STYLES as unknown as Style[]);
    setLoading(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          methodText: methodText.trim(),
          caption: caption.trim() || "Overview of the proposed method.",
          styles,
          templateId: selectedTemplate || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.error && typeof data.error === "object" && "stage" in data.error) {
          setErrorDetails(data.error);
          setError(data.error.message || `HTTP ${res.status}`);
        } else {
          setError(typeof data.error === "string" ? data.error : `HTTP ${res.status}`);
        }
        return;
      }
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [methodText, caption, selectedStyles]);

  const downloadSvg = useCallback((variant: Variant) => {
    const blob = new Blob([variant.svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `paperbanana-${variant.style.toLowerCase()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const downloadPng = useCallback((variant: Variant) => {
    if (!variant.pngDataUrl) return;
    const a = document.createElement("a");
    a.href = variant.pngDataUrl;
    a.download = `paperbanana-${variant.style.toLowerCase()}.png`;
    a.click();
  }, []);

  const downloadText = useCallback((filename: string, text: string) => {
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const downloadDocxBase64 = useCallback((filename: string, base64: string) => {
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i += 1) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const blob = new Blob([new Uint8Array(byteNumbers)], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const downloadPdfBase64 = useCallback((filename: string, base64: string) => {
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i += 1) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const blob = new Blob([new Uint8Array(byteNumbers)], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const buildSectionsFromEditor = useCallback((sections: EditorSection[]) => {
    const output = {
      abstract: "",
      introduction: "",
      methods: "",
      results: "",
      discussion: "",
    };
    sections.forEach((section) => {
      output[section.key] = section.content;
    });
    return output;
  }, []);

  const buildEditorSections = useCallback(
    (sections: typeof paperSections): EditorSection[] =>
      sectionOrder.map((key) => ({
        id: `${key}-${Math.random().toString(36).slice(2, 8)}`,
        key,
        title: sectionLabels[key],
        content: sections[key] ?? "",
        images: [],
        order: ["text"],
      })),
    [sectionOrder, sectionLabels]
  );

  const parseImportedSections = useCallback((text: string): typeof paperSections => {
    const clean = text.replace(/\r\n/g, "\n");
    const lines = clean.split("\n");
    const headings = [
      { key: "abstract", label: "abstract" },
      { key: "introduction", label: "introduction" },
      { key: "methods", label: "methods" },
      { key: "results", label: "results" },
      { key: "discussion", label: "discussion" },
    ];
    const buckets: Record<string, string[]> = {};
    headings.forEach((h) => {
      buckets[h.key] = [];
    });
    let currentKey: string | null = null;
    const headingRegex = /^(abstract|introduction|methods?|results?|discussion)\b[:\s]*$/i;
    lines.forEach((line) => {
      const trimmed = line.trim();
      const match = trimmed.match(headingRegex);
      if (match) {
        const keyMatch = match[1].toLowerCase();
        const found = headings.find((h) => h.label.startsWith(keyMatch));
        currentKey = found?.key ?? null;
        return;
      }
      if (!currentKey) return;
      buckets[currentKey].push(line);
    });
    const fallback = clean.trim();
    return {
      abstract: buckets.abstract.join("\n").trim(),
      introduction: buckets.introduction.join("\n").trim(),
      methods: buckets.methods.join("\n").trim() || fallback,
      results: buckets.results.join("\n").trim(),
      discussion: buckets.discussion.join("\n").trim(),
    };
  }, []);

  const handleImportPaper = useCallback(
    async (file: File) => {
      setEditorError(null);
      setEditorImporting(true);
      try {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch("/api/import", { method: "POST", body: form });
        const data = await res.json();
        if (!res.ok) {
          setEditorError(data?.error ?? "Failed to import file.");
          return;
        }
        const sections = parseImportedSections(String(data.text ?? ""));
        setPaperSections(sections);
        setEditorSections(buildEditorSections(sections));
      } catch (e) {
        setEditorError(e instanceof Error ? e.message : String(e));
      } finally {
        setEditorImporting(false);
      }
    },
    [buildEditorSections, parseImportedSections]
  );

  const handleApplyEditorToPaper = useCallback(() => {
    setPaperSections(buildSectionsFromEditor(editorSections));
  }, [buildSectionsFromEditor, editorSections]);

  const handleResetEditorFromPaper = useCallback(() => {
    setEditorSections(buildEditorSections(paperSections));
  }, [buildEditorSections, paperSections]);

  const handleExportEditor = useCallback(
    async (kind: "json" | "latex" | "docx" | "pdf") => {
      const sections = buildSectionsFromEditor(editorSections);
      if (kind === "json") {
        const payload = { metadata: paperMeta, sections, editorSections };
        downloadText("paper_editor.json", JSON.stringify(payload, null, 2));
        return;
      }
      const res = await fetch("/api/paper/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          metadata: paperMeta,
          sections,
          editorSections,
          domain,
          inputType,
          template: editorTemplate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditorError(data?.error ?? "Failed to export.");
        return;
      }
      if (kind === "latex") {
        downloadText("paper_editor.tex", data.exports.latex ?? "");
      } else if (kind === "docx") {
        downloadDocxBase64("paper_editor.docx", data.exports.docxBase64 ?? "");
      } else {
        downloadPdfBase64("paper_editor.pdf", data.exports.pdfBase64 ?? "");
      }
    },
    [
      buildSectionsFromEditor,
      editorSections,
      paperMeta,
      domain,
      inputType,
      downloadDocxBase64,
      downloadPdfBase64,
      downloadText,
    ]
  );

  const applyEditorBlockDrop = useCallback(
    (targetSectionId: string, targetIndex: number) => {
      if (!editorBlockDrag) return;
      setEditorSections((prev) => {
        const source = prev.find((s) => s.id === editorBlockDrag.sectionId);
        const target = prev.find((s) => s.id === targetSectionId);
        if (!source || !target) return prev;
        if (editorBlockDrag.blockId === "text") {
          if (source.id === target.id) {
            const fromIndex = source.order.indexOf("text");
            if (fromIndex < 0) return prev;
            const clamped = Math.max(0, Math.min(targetIndex, source.order.length - 1));
            if (fromIndex === clamped) return prev;
            const nextOrder = [...source.order];
            nextOrder.splice(fromIndex, 1);
            nextOrder.splice(clamped, 0, "text");
            return prev.map((s) => (s.id === source.id ? { ...s, order: nextOrder } : s));
          }
          const movedText = source.content.trim();
          if (!movedText) return prev;
          const targetTextIndex = target.order.indexOf("text");
          const insertBefore = targetIndex <= targetTextIndex;
          const targetText = target.content.trim();
          const merged = insertBefore
            ? `${movedText}${targetText ? `\n\n${targetText}` : ""}`
            : `${targetText ? `${targetText}\n\n` : ""}${movedText}`;
          return prev.map((s) => {
            if (s.id === source.id) return { ...s, content: "" };
            if (s.id === target.id) return { ...s, content: merged };
            return s;
          });
        }
        const img = source.images.find((i) => i.id === editorBlockDrag.blockId);
        if (!img) return prev;
        const normalizedIndex = Math.max(0, Math.min(targetIndex, target.order.length));
        if (source.id === target.id) {
          const fromIndex = source.order.indexOf(img.id);
          if (fromIndex < 0) return prev;
          if (fromIndex === normalizedIndex || fromIndex + 1 === normalizedIndex) return prev;
          const nextOrder = [...source.order];
          nextOrder.splice(fromIndex, 1);
          const insertAt = fromIndex < normalizedIndex ? normalizedIndex - 1 : normalizedIndex;
          nextOrder.splice(insertAt, 0, img.id);
          return prev.map((s) => (s.id === source.id ? { ...s, order: nextOrder } : s));
        }
        return prev.map((s) => {
          if (s.id === source.id) {
            return {
              ...s,
              images: s.images.filter((i) => i.id !== img.id),
              order: s.order.filter((id) => id !== img.id),
            };
          }
          if (s.id === target.id) {
            const nextOrder = [...s.order];
            nextOrder.splice(normalizedIndex, 0, img.id);
            return {
              ...s,
              images: [...s.images, img],
              order: nextOrder,
            };
          }
          return s;
        });
      });
      setEditorBlockDrag(null);
    },
    [editorBlockDrag]
  );

  const handleExportDraftPdf = useCallback(async () => {
    if (!paperResult) return;
    try {
      const res = await fetch("/api/paper/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          metadata: paperResult.draft.metadata,
          sections: paperResult.draft.sections,
          domain: paperResult.draft.domain,
          inputType,
          template: editorTemplate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditorError(data?.error ?? "Failed to export PDF.");
        return;
      }
      downloadPdfBase64("paper_draft.pdf", data.exports.pdfBase64 ?? "");
    } catch (e) {
      setEditorError(e instanceof Error ? e.message : String(e));
    }
  }, [paperResult, inputType, editorTemplate, downloadPdfBase64]);

  const trimmedWarning = result?.meta?.trimmed;
  useEffect(() => {
    if (editorSections.length > 0) return;
    setEditorSections(buildEditorSections(paperSections));
  }, [buildEditorSections, editorSections.length, paperSections]);
  const domainRequiredFields: Record<Domain, { key: string; label: string }[]> = {
    auto: [],
    ml_ai: [
      { key: "datasets", label: "Datasets" },
      { key: "model", label: "Model" },
      { key: "evaluation", label: "Evaluation" },
    ],
    bio_med: [
      { key: "cohort", label: "Cohort" },
      { key: "protocol", label: "Protocol" },
      { key: "outcomes", label: "Outcomes" },
    ],
    chemistry: [
      { key: "reagents", label: "Reagents/streams" },
      { key: "conditions", label: "Conditions" },
      { key: "reactionSchemes", label: "Reaction schemes" },
    ],
    materials_science: [
      { key: "synthesis", label: "Synthesis" },
      { key: "characterization", label: "Characterization" },
    ],
    physics: [
      { key: "apparatus", label: "Apparatus" },
      { key: "measurement", label: "Measurement" },
    ],
    computer_science: [
      { key: "system", label: "System" },
      { key: "dataFlow", label: "Data flow" },
      { key: "metrics", label: "Metrics" },
    ],
    statistics: [
      { key: "data", label: "Data" },
      { key: "models", label: "Models" },
      { key: "metrics", label: "Metrics" },
    ],
    economics_social_science: [
      { key: "design", label: "Design" },
      { key: "identification", label: "Identification strategy" },
      { key: "outcomes", label: "Outcomes" },
    ],
    psychology: [
      { key: "participants", label: "Participants" },
      { key: "tasks", label: "Tasks" },
      { key: "measures", label: "Measures" },
    ],
    neuroscience: [
      { key: "stimuli", label: "Stimuli" },
      { key: "imaging", label: "Imaging pipeline" },
      { key: "behavioral", label: "Behavioral measures" },
    ],
    public_health: [
      { key: "population", label: "Population" },
      { key: "design", label: "Design" },
      { key: "outcomes", label: "Outcomes" },
    ],
    finance: [
      { key: "dataSources", label: "Data sources" },
      { key: "models", label: "Models" },
      { key: "evaluation", label: "Evaluation" },
    ],
    climate_energy: [
      { key: "systemModel", label: "System model" },
      { key: "scenarios", label: "Scenarios" },
      { key: "outputs", label: "Outputs" },
    ],
    geoscience: [
      { key: "dataSources", label: "Data sources" },
      { key: "processing", label: "Processing" },
      { key: "outputs", label: "Outputs" },
    ],
    engineering_systems: [
      { key: "architecture", label: "Architecture" },
      { key: "components", label: "Components" },
      { key: "performance", label: "Performance" },
    ],
    other: [
      { key: "inputs", label: "Inputs" },
      { key: "steps", label: "Steps" },
      { key: "outputs", label: "Outputs" },
    ],
  };
  const paperValidationErrors = useMemo(() => {
    if (outputMode !== "build_paper") return [];
    const errors: string[] = [];
    if (!paperMeta.title.trim()) errors.push("Title is required.");
    if (!paperSections.abstract.trim()) errors.push("Abstract is required.");
    if (!paperSections.methods.trim() && !methodText.trim()) {
      errors.push("Methods text is required (paper Methods or source text).");
    }
    if (selectedArtifacts.length === 0) {
      errors.push("Select at least one artifact to include.");
    }
    const requiredFields = domainRequiredFields[domain] ?? [];
    const domainValues = (paperDomainInputs as any)[domain] ?? {};
    requiredFields.forEach((field) => {
      const value = String(domainValues[field.key] ?? "").trim();
      if (!value) errors.push(`${field.label} is required for ${domain}.`);
    });
    return errors;
  }, [
    outputMode,
    paperMeta.title,
    paperSections.abstract,
    paperSections.methods,
    methodText,
    selectedArtifacts.length,
    domain,
    paperDomainInputs,
  ]);
  const paperOutline = useMemo(() => {
    if (outputMode !== "build_paper") return [];
    const entries = [
      { key: "abstract", label: "Abstract", text: paperSections.abstract },
      { key: "introduction", label: "Introduction", text: paperSections.introduction },
      { key: "methods", label: "Methods", text: paperSections.methods },
      { key: "results", label: "Results", text: paperSections.results },
      { key: "discussion", label: "Discussion", text: paperSections.discussion },
    ];
    return entries.map((entry) => {
      const cleaned = entry.text.trim();
      const words = cleaned.length > 0 ? cleaned.split(/\s+/).length : 0;
      const snippet =
        cleaned.length > 0
          ? cleaned.slice(0, 160) + (cleaned.length > 160 ? "…" : "")
          : "Empty";
      return { ...entry, words, snippet };
    });
  }, [
    outputMode,
    paperSections.abstract,
    paperSections.introduction,
    paperSections.methods,
    paperSections.results,
    paperSections.discussion,
  ]);
  const renderDomainInputs = () => {
    if (domain === "chemistry") {
      const v = paperDomainInputs.chemistry;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {[
            ["Reagents/streams", "reagents"],
            ["Conditions", "conditions"],
            ["Reaction schemes", "reactionSchemes"],
            ["Optimization table", "optimization"],
            ["Scope table", "scope"],
            ["Safety handling", "safety"],
            ["Analytical methods", "analytics"],
            ["Kinetics/plots", "kinetics"],
            ["X-ray structure", "xray"],
          ].map(([label, key]) => (
            <label key={key} className="text-xs text-slate-600">
              {label}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    chemistry: { ...prev.chemistry, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "ml_ai") {
      const v = paperDomainInputs.ml_ai;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["datasets", "model", "training", "evaluation", "ablations"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    ml_ai: { ...prev.ml_ai, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "bio_med") {
      const v = paperDomainInputs.bio_med;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["cohort", "protocol", "outcomes", "controls", "ethics"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    bio_med: { ...prev.bio_med, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "materials_science") {
      const v = paperDomainInputs.materials_science;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["synthesis", "processing", "characterization", "outcomes"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    materials_science: { ...prev.materials_science, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "physics") {
      const v = paperDomainInputs.physics;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["apparatus", "measurement", "calibration"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    physics: { ...prev.physics, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "computer_science") {
      const v = paperDomainInputs.computer_science;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["system", "dataFlow", "deployment", "metrics"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    computer_science: { ...prev.computer_science, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "statistics") {
      const v = paperDomainInputs.statistics;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["data", "assumptions", "models", "metrics"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    statistics: { ...prev.statistics, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "economics_social_science") {
      const v = paperDomainInputs.economics_social_science;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["design", "identification", "outcomes"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    economics_social_science: {
                      ...prev.economics_social_science,
                      [key]: e.target.value,
                    },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "psychology") {
      const v = paperDomainInputs.psychology;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["participants", "tasks", "measures"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    psychology: { ...prev.psychology, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "neuroscience") {
      const v = paperDomainInputs.neuroscience;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["stimuli", "imaging", "behavioral"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    neuroscience: { ...prev.neuroscience, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "public_health") {
      const v = paperDomainInputs.public_health;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["population", "design", "outcomes"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    public_health: { ...prev.public_health, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "finance") {
      const v = paperDomainInputs.finance;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["dataSources", "models", "evaluation"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    finance: { ...prev.finance, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "climate_energy") {
      const v = paperDomainInputs.climate_energy;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["systemModel", "scenarios", "outputs"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    climate_energy: { ...prev.climate_energy, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "geoscience") {
      const v = paperDomainInputs.geoscience;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["dataSources", "processing", "outputs"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    geoscience: { ...prev.geoscience, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "engineering_systems") {
      const v = paperDomainInputs.engineering_systems;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["architecture", "components", "performance"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    engineering_systems: {
                      ...prev.engineering_systems,
                      [key]: e.target.value,
                    },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    if (domain === "other") {
      const v = paperDomainInputs.other;
      return (
        <div className="grid gap-2 md:grid-cols-2">
          {["inputs", "steps", "outputs"].map((key) => (
            <label key={key} className="text-xs text-slate-600">
              {key}
              <textarea
                className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                rows={2}
                value={(v as any)[key] ?? ""}
                onChange={(e) =>
                  setPaperDomainInputs((prev) => ({
                    ...prev,
                    other: { ...prev.other, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      );
    }
    return (
      <div className="text-xs text-slate-500">
        Domain-specific inputs are optional for this domain.
      </div>
    );
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <header className="mb-6">
          <h1 className="text-2xl font-bold text-slate-800">
            Paper Builder
          </h1>
          <p className="mt-1 text-slate-600">
            Research-grade artifacts for diagrams, tables, plots, and checklists.
          </p>
        </header>

        <section className="mb-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 text-sm font-semibold text-slate-700">
            1. Choose output
          </div>
          <div className="mb-3">
            <div className="text-sm font-medium text-slate-700">What is your goal?</div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setGoal("visualize");
                  setOutputMode("single_artifact");
                  applyRecommended();
                }}
                className={`rounded border px-3 py-1.5 text-sm ${
                  goal === "visualize"
                    ? "border-slate-800 bg-slate-800 text-white"
                    : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                Visualize my method
              </button>
              <button
                type="button"
                onClick={() => {
                  setGoal("figures");
                  setOutputMode("figure_pack");
                  applyRecommended();
                }}
                className={`rounded border px-3 py-1.5 text-sm ${
                  goal === "figures"
                    ? "border-slate-800 bg-slate-800 text-white"
                    : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                Prepare figures for submission
              </button>
              <button
                type="button"
                onClick={() => {
                  setGoal("paper");
                  setOutputMode("build_paper");
                  applyRecommended();
                }}
                className={`rounded border px-3 py-1.5 text-sm ${
                  goal === "paper"
                    ? "border-slate-800 bg-slate-800 text-white"
                    : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                Structure a full paper
              </button>
            </div>
          </div>

          <div className="mb-3">
            <div className="text-sm font-medium text-slate-700">Output mode</div>
            <div className="mt-2 grid gap-2 md:grid-cols-3">
              {OUTPUT_MODES.map((m) => (
                <label
                  key={m}
                  className="flex cursor-pointer items-start gap-2 rounded border border-slate-200 p-2 text-sm"
                >
                  <input
                    type="radio"
                    checked={outputMode === m}
                    onChange={() => setOutputMode(m)}
                  />
                  <div>
                    <div className="font-medium">{m}</div>
                    {m === "build_paper" && (
                      <div className="text-xs text-amber-600">Experimental</div>
                    )}
                    <div className="text-xs text-slate-500">
                      No results text will be fabricated.
                    </div>
                  </div>
                </label>
              ))}
            </div>
            <div className="mt-2 text-xs text-slate-500">
              Diagram only = one diagram. Figure pack = selected artifacts. Full paper = structured draft.
            </div>
          </div>
        </section>

        <section className="mb-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 text-sm font-semibold text-slate-700">
            2. Define the scientific context
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="block text-sm font-medium text-slate-700">
              Domain
              <select
                className="mt-1 w-full rounded border border-slate-300 p-2 text-sm"
                value={domain}
                onChange={(e) => setDomain(e.target.value as Domain)}
              >
                {DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Input type
              <select
                className="mt-1 w-full rounded border border-slate-300 p-2 text-sm"
                value={inputType}
                onChange={(e) => setInputType(e.target.value as InputType)}
              >
                {INPUT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <details className="w-full">
                <summary className="cursor-pointer text-sm text-slate-600">
                  Advanced
                </summary>
                <label className="mt-2 flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={allowInference}
                    onChange={(e) => setAllowInference(e.target.checked)}
                  />
                  Allow reasonable inference
                </label>
                <p className="mt-1 text-xs text-slate-500">
                  When enabled, strongly implied steps may be added and tagged as
                  [INFERRED].
                </p>
              </details>
            </div>
          </div>
        </section>

        {outputMode === "build_paper" && (
          <section className="mb-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-2 text-sm font-semibold text-slate-700">
              3. Modify existing paper (optional)
            </div>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void handleImportPaper(file);
                  }
                }}
              />
              {editorImporting && <span>Importing…</span>}
              {editorError && <span className="text-amber-700">{editorError}</span>}
            </div>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-2">
                <span className="text-slate-600">Template</span>
                <select
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  value={editorTemplate}
                  onChange={(e) => setEditorTemplate(e.target.value)}
                >
                  <option value="article">Article (default)</option>
                  <option value="ieee">IEEE</option>
                  <option value="acm">ACM</option>
                  <option value="neurips">NeurIPS</option>
                  <option value="acl">ACL</option>
                </select>
              </label>
              <button
                type="button"
                className="rounded border border-slate-300 bg-white px-2 py-1"
                onClick={handleApplyEditorToPaper}
              >
                Apply editor to paper inputs
              </button>
              <button
                type="button"
                className="rounded border border-slate-300 bg-white px-2 py-1"
                onClick={handleResetEditorFromPaper}
              >
                Reset editor from paper inputs
              </button>
              <button
                type="button"
                className="rounded border border-slate-300 bg-white px-2 py-1"
                onClick={() => handleExportEditor("json")}
              >
                Export JSON
              </button>
              <button
                type="button"
                className="rounded border border-slate-300 bg-white px-2 py-1"
                onClick={() => handleExportEditor("latex")}
              >
                Export LaTeX
              </button>
              <button
                type="button"
                className="rounded border border-slate-300 bg-white px-2 py-1"
                onClick={() => handleExportEditor("docx")}
              >
                Export DOCX
              </button>
              <button
                type="button"
                className="rounded border border-slate-300 bg-white px-2 py-1"
                onClick={() => handleExportEditor("pdf")}
              >
                Export PDF
              </button>
            </div>
            <div className="space-y-3">
              {editorSections.map((section) => (
                <div
                  key={section.id}
                  draggable
                  onDragStart={() => setEditorDragId(section.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (editorBlockDrag) {
                      applyEditorBlockDrop(section.id, section.order.length);
                      return;
                    }
                    if (!editorDragId || editorDragId === section.id) return;
                    const fromIndex = editorSections.findIndex((s) => s.id === editorDragId);
                    const toIndex = editorSections.findIndex((s) => s.id === section.id);
                    if (fromIndex < 0 || toIndex < 0) return;
                    const next = [...editorSections];
                    const [moved] = next.splice(fromIndex, 1);
                    next.splice(toIndex, 0, moved);
                    setEditorSections(next);
                  }}
                  className="rounded border border-slate-200 bg-slate-50 p-2"
                >
                  <div className="mb-1 text-xs font-semibold text-slate-700">
                    {section.title}
                  </div>
                  <div className="space-y-2">
                    {section.order.map((blockId, index) => (
                      <div
                        key={`drop-${section.id}-${blockId}`}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (!editorBlockDrag) return;
                          applyEditorBlockDrop(section.id, index);
                        }}
                        className="h-2 rounded border border-dashed border-transparent"
                      />
                    ))}
                    {section.order.map((blockId) => {
                      if (blockId === "text") {
                        return (
                          <div
                            key="text"
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              setEditorBlockDrag({ sectionId: section.id, blockId: "text" });
                            }}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              if (!editorBlockDrag || editorBlockDrag.sectionId !== section.id)
                                return;
                              const fromIndex = section.order.indexOf(editorBlockDrag.blockId);
                              const toIndex = section.order.indexOf("text");
                              if (fromIndex < 0 || toIndex < 0) return;
                              const nextOrder = [...section.order];
                              const [moved] = nextOrder.splice(fromIndex, 1);
                              nextOrder.splice(toIndex, 0, moved);
                              setEditorSections((prev) =>
                                prev.map((s) =>
                                  s.id === section.id ? { ...s, order: nextOrder } : s
                                )
                              );
                            }}
                          >
                            <textarea
                              className="w-full rounded border border-slate-300 p-2 text-xs"
                              rows={4}
                              value={section.content}
                              onChange={(e) =>
                                setEditorSections((prev) =>
                                  prev.map((s) =>
                                    s.id === section.id
                                      ? { ...s, content: e.target.value }
                                      : s
                                  )
                                )
                              }
                            />
                          </div>
                        );
                      }
                      const img = section.images.find((i) => i.id === blockId);
                      if (!img) return null;
                      return (
                        <div
                          key={img.id}
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setEditorBlockDrag({ sectionId: section.id, blockId: img.id });
                          }}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            if (!editorBlockDrag || editorBlockDrag.sectionId !== section.id)
                              return;
                            const fromIndex = section.order.indexOf(editorBlockDrag.blockId);
                            const toIndex = section.order.indexOf(img.id);
                            if (fromIndex < 0 || toIndex < 0) return;
                            const nextOrder = [...section.order];
                            const [moved] = nextOrder.splice(fromIndex, 1);
                            nextOrder.splice(toIndex, 0, moved);
                            setEditorSections((prev) =>
                              prev.map((s) =>
                                s.id === section.id ? { ...s, order: nextOrder } : s
                              )
                            );
                          }}
                          className="rounded border border-slate-200 bg-white p-1"
                        >
                          <img src={img.dataUrl} alt={img.name} className="w-full" />
                          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                            <span className="truncate">{img.name}</span>
                            <button
                              type="button"
                              className="text-rose-600"
                              onClick={() =>
                                setEditorSections((prev) =>
                                  prev.map((s) =>
                                    s.id === section.id
                                      ? {
                                          ...s,
                                          images: s.images.filter((i) => i.id !== img.id),
                                          order: s.order.filter((id) => id !== img.id),
                                        }
                                      : s
                                  )
                                )
                              }
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (!editorBlockDrag) return;
                        applyEditorBlockDrop(section.id, section.order.length);
                      }}
                      className="h-2 rounded border border-dashed border-transparent"
                    />
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          const dataUrl = String(reader.result ?? "");
                          const newImage = {
                            id: `${Date.now()}`,
                            name: file.name,
                            dataUrl,
                          };
                          setEditorSections((prev) =>
                            prev.map((s) =>
                              s.id === section.id
                                ? {
                                    ...s,
                                    images: [...s.images, newImage],
                                    order: [...s.order, newImage.id],
                                  }
                                : s
                            )
                          );
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                    <span>Add image</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {outputMode !== "build_paper" && (
          <section className="mb-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-2 text-sm font-semibold text-slate-700">
              3. Provide your source text
            </div>
            <div className="mb-1 text-xs text-slate-500">
              Context: {domain} · {inputType}
            </div>
            <label className="block text-sm font-medium text-slate-700">
              Method section (paste text)
            </label>
            <textarea
              className="mt-1 w-full rounded border border-slate-300 p-3 font-mono text-sm"
              rows={10}
              placeholder={domainPlaceholder[domain] ?? "Paste the selected section here..."}
              value={methodText}
              onChange={(e) => setMethodText(e.target.value)}
            />
            <p className="mt-1 text-xs text-slate-500">
              Max 20,000 characters. Only the selected section is used.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {sectionHelperText[inputType]}
            </p>
            <div className="mt-2 rounded border border-slate-200 bg-slate-50 p-2 text-xs text-slate-600">
              <div className="font-semibold text-slate-700">Extraction guide</div>
              <ul className="mt-1 list-inside list-disc text-slate-600">
                {(domainGuide[domain] ?? domainGuide.auto).map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <details className="mt-2 rounded border border-slate-200 bg-slate-50 p-2 text-xs text-slate-600">
              <summary className="cursor-pointer font-semibold text-slate-700">
                Example text (what we expect)
              </summary>
              <div className="mt-2 font-mono text-[11px] text-slate-600">
                {domainExampleText[domain] ?? domainExampleText.auto}
              </div>
            </details>

            <label className="mt-4 block text-sm font-medium text-slate-700">
              Caption / intent (optional)
            </label>
            <input
              type="text"
              className="mt-1 w-full rounded border border-slate-300 p-2 text-sm"
              placeholder="Overview of the proposed method."
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
            <details className="mt-3 rounded border border-slate-200 bg-slate-50 p-2 text-xs text-slate-600">
              <summary className="cursor-pointer font-semibold text-slate-700">
                Coming soon (PDF / Doc upload)
              </summary>
              <div className="mt-2 text-slate-600">
                Planned: PDF/DOCX upload, section extraction, and auto-highlighting of Methods,
                Results, and Experiments.
              </div>
            </details>
          </section>
        )}

        <section className="mb-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 text-sm font-semibold text-slate-700">
            4. Select artifacts
          </div>

          {outputMode === "build_paper" && (
            <div className="mb-3 rounded border border-slate-200 bg-slate-50 p-3">
              <div className="text-sm font-semibold text-slate-700">Paper inputs</div>
              <div className="mt-2 grid gap-2 md:grid-cols-2">
                <label className="text-xs text-slate-600">
                  Title
                  <input
                    className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                    value={paperMeta.title}
                    onChange={(e) => setPaperMeta((p) => ({ ...p, title: e.target.value }))}
                  />
                </label>
                <label className="text-xs text-slate-600">
                  Authors (comma-separated)
                  <input
                    className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                    value={paperMeta.authors}
                    onChange={(e) => setPaperMeta((p) => ({ ...p, authors: e.target.value }))}
                  />
                </label>
                <label className="text-xs text-slate-600">
                  Affiliations (comma-separated)
                  <input
                    className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                    value={paperMeta.affiliations}
                    onChange={(e) =>
                      setPaperMeta((p) => ({ ...p, affiliations: e.target.value }))
                    }
                  />
                </label>
                <label className="text-xs text-slate-600">
                  Venue / format
                  <input
                    className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                    value={paperMeta.venue}
                    onChange={(e) => setPaperMeta((p) => ({ ...p, venue: e.target.value }))}
                  />
                </label>
                <label className="text-xs text-slate-600">
                  Keywords (comma-separated)
                  <input
                    className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                    value={paperMeta.keywords}
                    onChange={(e) => setPaperMeta((p) => ({ ...p, keywords: e.target.value }))}
                  />
                </label>
              </div>
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {[
                  ["abstract", "Abstract"],
                  ["introduction", "Introduction"],
                  ["methods", "Methods"],
                  ["results", "Results"],
                  ["discussion", "Discussion"],
                ].map(([key, label]) => (
                  <label key={key} className="text-xs text-slate-600">
                    {label}
                    <textarea
                      className="mt-1 w-full rounded border border-slate-300 p-2 text-xs"
                      rows={3}
                      value={(paperSections as any)[key] ?? ""}
                      onChange={(e) =>
                        setPaperSections((p) => ({ ...p, [key]: e.target.value }))
                      }
                    />
                  </label>
                ))}
              </div>
              <div className="mt-3">
                <div className="text-xs font-semibold text-slate-700">
                  Domain-specific inputs
                </div>
                <div className="mt-2">{renderDomainInputs()}</div>
              </div>
              <div className="mt-3 rounded border border-slate-200 bg-white p-2">
                <div className="text-xs font-semibold text-slate-700">
                  Live paper outline preview
                </div>
                <div className="mt-2 space-y-1">
                  {paperOutline.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-start justify-between gap-3 text-[11px] text-slate-600"
                    >
                      <div className="min-w-[90px] font-semibold text-slate-700">
                        {item.label}
                      </div>
                      <div className="flex-1">{item.snippet}</div>
                      <div className="min-w-[48px] text-right text-slate-400">
                        {item.words}w
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {outputMode === "single_artifact" ? (
            <div className="text-xs text-slate-500">
              Diagram-only mode: no artifact checklist is required.
            </div>
          ) : (
          <div className="mb-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium text-slate-700">
                Artifact checklist
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={showAllDomains}
                    onChange={(e) => setShowAllDomains(e.target.checked)}
                  />
                  Show all domains
                </label>
                <button
                  type="button"
                  onClick={applyRecommended}
                  className="text-xs text-slate-600 underline"
                >
                  Recommended for this paper
                </button>
              </div>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Pick the artifacts you want to generate. Each checked item becomes one output card.
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Recommended for {domain} + {inputType}
            </div>
            <div className="mt-2 grid gap-2 md:grid-cols-2">
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                    placeholder="Search artifacts…"
                    value={artifactSearch}
                    onChange={(e) => setArtifactSearch(e.target.value)}
                  />
                </div>
                <div className="flex flex-wrap gap-1 text-xs">
                  {[
                    { id: "all", label: "All" },
                    { id: "diagram", label: "Diagrams" },
                    { id: "table", label: "Tables" },
                    { id: "plot", label: "Plots" },
                    { id: "checklist", label: "Checklists" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setArtifactTypeFilter(tab.id as typeof artifactTypeFilter)}
                      className={`rounded border px-2 py-0.5 ${
                        artifactTypeFilter === tab.id
                          ? "border-slate-800 bg-slate-800 text-white"
                          : "border-slate-300 bg-white text-slate-600"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600">
                  Selected: {selectedArtifacts.length}
                </span>
                <button
                  type="button"
                  onClick={applyRecommended}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs hover:bg-slate-50"
                >
                  Select recommended
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedArtifacts(Array.from(new Set(getVisibleArtifacts())));
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs hover:bg-slate-50"
                >
                  Select all (visible)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedArtifacts([])}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs hover:bg-slate-50"
                >
                  Clear all
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const items = getVisibleArtifacts().filter(
                      (a) => getArtifactImportance(a) === "high"
                    );
                    setSelectedArtifacts(Array.from(new Set(items)));
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs hover:bg-slate-50"
                >
                  Basic pack
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const items = getVisibleArtifacts().filter(
                      (a) => getArtifactImportance(a) !== "optional"
                    );
                    setSelectedArtifacts(Array.from(new Set(items)));
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs hover:bg-slate-50"
                >
                  Full pack
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedArtifacts(Array.from(new Set(getVisibleArtifacts())));
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs hover:bg-slate-50"
                >
                  Submission pack
                </button>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              {selectedArtifacts.length > 0 && (
                <span className="text-slate-500">
                  {selectedArtifacts.slice(0, 5).join(", ")}
                  {selectedArtifacts.length > 5
                    ? ` +${selectedArtifacts.length - 5} more`
                    : ""}
                </span>
              )}
            </div>
            <div className="mt-2 grid gap-2 md:grid-cols-2">
              {artifactGroupCards}
            </div>
            
            {selectedArtifacts.length === 0 && (
              <div className="mt-2 text-xs text-amber-700">
                No artifacts selected. Choose at least one to generate a pack.
              </div>
            )}
            <details className="mt-2 rounded border border-slate-200 bg-slate-50 p-2 text-xs text-slate-600">
              <summary className="cursor-pointer font-semibold text-slate-700">
                Full domain catalog (reference)
              </summary>
              <div className="mt-2 grid gap-2 md:grid-cols-2">
                {Object.entries(ARTIFACT_GROUPS).map(([group, items]) => (
                  <div key={group}>
                    <div className="font-semibold text-slate-700">{group}</div>
                    <div className="text-[11px] text-slate-500">{items.join(", ")}</div>
                  </div>
                ))}
              </div>
            </details>
          </div>
          )}

          {selectedArtifacts.some((a) => getArtifactKind(a) === "diagram") && (
          <details className="mt-2">
            <summary className="cursor-pointer text-sm text-slate-600">
              Advanced (diagram styles & templates)
            </summary>
            <div className="mt-3">
              <span className="text-sm font-medium text-slate-700">Styles</span>
              <div className="mt-2 flex gap-4">
                {STYLES.map((s) => (
                  <label key={s} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={
                        selectedStyles.length === 0 || selectedStyles.includes(s)
                      }
                      onChange={() => toggleStyle(s)}
                    />
                    <span className="text-sm">{s}</span>
                  </label>
                ))}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Default: all three. Uncheck to exclude a style.
              </p>
            </div>

            {templates.length > 0 && (
              <div className="mt-3">
                <label className="block text-sm font-medium text-slate-700">
                  Use Template (optional)
                </label>
                <select
                  className="mt-1 w-full rounded border border-slate-300 p-2 text-sm"
                  value={selectedTemplate}
                  onChange={(e) => setSelectedTemplate(e.target.value)}
                >
                  <option value="">None</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-500">
                  Apply a saved layout template for consistency.
                </p>
              </div>
            )}
          </details>
          )}
        </section>

        <section className="mb-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 text-sm font-semibold text-slate-700">
            5. Generate
          </div>
          <div className="mb-2 text-xs text-slate-600">
            Input readiness
          </div>
          <div className="h-2 w-full rounded bg-slate-100">
            <div
              className="h-2 rounded bg-emerald-500"
              style={{ width: `${questions?.completenessScore ?? 0}%` }}
            />
          </div>
          <div className="mt-1 text-xs text-slate-600">{readinessNote}</div>
          {questions?.missingByArtifact?.length ? (
            <div className="mt-1 text-xs text-slate-500">
              Missing:{" "}
              {questions.missingByArtifact
                .flatMap((m) => m.missingCritical)
                .filter(Boolean)
                .join(", ") || "none"}
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-2">
            {outputMode === "single_artifact" ? (
              <>
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={loading || !methodText.trim()}
                  className="rounded bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
                >
                  {loading ? "Generating…" : "Generate 1 diagram"}
                </button>
                <div className="text-xs text-slate-500">
                  Uses the diagram pipeline only (3 styles).
                </div>
              </>
            ) : outputMode === "build_paper" ? (
              <>
                <button
                  type="button"
                  onClick={handleGeneratePaper}
                  disabled={paperValidationErrors.length > 0}
                  className="rounded bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
                >
                  Generate paper draft
                </button>
                <div className="text-xs text-slate-500">
                  Generates JSON + LaTeX + DOCX from your inputs and selected artifacts.
                </div>
                {paperValidationErrors.length > 0 && (
                  <ul className="text-xs text-amber-700 list-inside list-disc">
                    {paperValidationErrors.map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleGenerateQuestions}
                  disabled={!methodText.trim()}
                  className="rounded bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
                >
                  Improve quality (recommended)
                </button>
                <button
                  type="button"
                  onClick={() => handleGeneratePack(false)}
                  disabled={
                    !methodText.trim() ||
                    (readinessDecision === "force_questions" && !allQuestionsAnswered) ||
                    selectedArtifacts.length === 0
                  }
                  className="rounded border border-slate-300 bg-white px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
                >
                  Generate selected artifacts ({selectedArtifacts.length})
                </button>
                {(readinessDecision === "suggest_questions" ||
                  readinessDecision === "warn_generate") && (
                  <button
                    type="button"
                    onClick={() => handleGeneratePack(true)}
                    disabled={!methodText.trim() || selectedArtifacts.length === 0}
                    className="rounded border border-amber-300 bg-amber-50 px-4 py-2 text-sm hover:bg-amber-100"
                  >
                    Generate anyway
                  </button>
                )}
                {selectedArtifacts.length === 0 && (
                  <div className="text-xs text-slate-500">
                    Select at least one artifact in the checklist.
                  </div>
                )}
                {readinessDecision === "force_questions" && !allQuestionsAnswered && (
                  <div className="text-xs text-amber-700">
                    Improve quality to enable generation.
                  </div>
                )}
              </>
            )}
          </div>
          {!methodText.trim() && (
            <div className="mt-1 text-xs text-slate-500">
              Add source text to enable generation.
            </div>
          )}
          {readinessDecision === "force_questions" && (
            <div className="mt-1 text-xs text-amber-700">
              Improve quality first to unlock generation.
            </div>
          )}
        </section>

        {trimmedWarning && (
          <div className="mb-4 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Method text was trimmed to 20,000 characters. Consider pasting only
            the Method section.
          </div>
        )}

        {error && (
          <div className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <div className="font-semibold">{error}</div>
            {errorDetails && (
              <div className="mt-2 space-y-1 text-xs">
                {errorDetails.stage && (
                  <div>
                    <strong>Stage:</strong> {errorDetails.stage}
                    {errorDetails.style && ` (${errorDetails.style})`}
                  </div>
                )}
                {errorDetails.unknownIds && errorDetails.unknownIds.length > 0 && (
                  <div>
                    <strong>Unknown component IDs:</strong>{" "}
                    {errorDetails.unknownIds.join(", ")}
                  </div>
                )}
                {errorDetails.unknownFlows && errorDetails.unknownFlows.length > 0 && (
                  <div>
                    <strong>Unknown flows:</strong>{" "}
                    {errorDetails.unknownFlows.join(", ")}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {paperError && (
          <div className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <div className="font-semibold">{paperError}</div>
          </div>
        )}

        {packError && (
          <div className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <div className="font-semibold">{packError}</div>
          </div>
        )}

        {questions && (
          <section className="mb-6 rounded border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-slate-700">Improve quality</div>
              <div className="text-xs text-slate-500">
                Completeness score: {questions.completenessScore}
              </div>
            </div>
            <div className="mt-2">
              <div className="h-2 w-full rounded bg-slate-100">
                <div
                  className="h-2 rounded bg-emerald-500"
                  style={{ width: `${questions.completenessScore}%` }}
                />
              </div>
              <div className="mt-1 text-xs text-slate-600">
                Decision: {questions.decision}
              </div>
              {questions.reasons?.length > 0 && (
                <ul className="mt-1 list-inside list-disc text-xs text-slate-600">
                  {questions.reasons.map((r, idx) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
              )}
              {questions.missingByArtifact?.length > 0 && (
                <div className="mt-1 text-xs text-slate-600">
                  <div className="font-semibold">Missing:</div>
                  <ul className="list-inside list-disc">
                    {questions.missingByArtifact.map((m, idx) => (
                      <li key={idx}>
                        {m.artifactType}: {m.missingCritical.join(", ") || "none"}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="mt-2 text-xs text-slate-600">
              {readinessDecision === "force_questions"
                ? "Critical information is missing. Answering 3–5 quick questions will improve accuracy."
                : "You can generate now, but outputs may be partial or template-only."}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Answered {Object.values(clarifications).filter(Boolean).length} /{" "}
              {questions.questions.length}
            </div>
            <div className="mt-2 space-y-2">
              {questions.questions.map((q) => (
                <div key={q.id} className="rounded border border-slate-200 p-2">
                  <div className="text-sm text-slate-700">{q.prompt}</div>
                  <input
                    type="text"
                    className="mt-1 w-full rounded border border-slate-300 p-2 text-sm"
                    value={clarifications[q.id] ?? ""}
                    onChange={(e) =>
                      setClarifications((prev) => ({
                        ...prev,
                        [q.id]: e.target.value,
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {packResult && (
          <section className="mb-6 space-y-3">
            <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <div className="font-semibold">Pack Meta</div>
              <div>
                Requires questions: {String(packResult.meta.requires_questions)} | Score:{" "}
                {packResult.meta.completenessScore}
              </div>
            </div>
            {packArtifacts.map((artifact) => {
              const isDiagram =
                artifact.type.endsWith("_diagram") ||
                artifact.type.endsWith("_flow") ||
                artifact.type.endsWith("_template");
              const isTable =
                artifact.type.endsWith("_table") ||
                artifact.type.endsWith("_breakdown");
              const isPlotSpec =
                artifact.type.endsWith("_plot_spec") ||
                artifact.type.endsWith("_curve_spec");
              const isChecklist = artifact.type.endsWith("_checklist");

              return (
                <div key={artifact.id} className="rounded border border-slate-200 bg-white p-3">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold text-slate-700">{artifact.title}</div>
                    <div className={`rounded px-2 py-0.5 text-[10px] ${statusClass(artifact.status)}`}>
                      {statusLabel(artifact.status)}
                    </div>
                  </div>
                  <div className="mt-2 rounded border border-slate-100 bg-slate-50 p-2 text-xs">
                    {isDiagram && typeof (artifact.payload as any).svg === "string" && (
                      <div
                        className="mb-2 rounded border border-slate-200 bg-white p-2"
                        dangerouslySetInnerHTML={{ __html: (artifact.payload as any).svg }}
                      />
                    )}
                    {isDiagram && Array.isArray((artifact.payload as any).critique?.suggested_fix_actions) && (
                      <div className="mb-2 flex flex-wrap gap-2">
                        {(artifact.payload as any).critique.suggested_fix_actions.map(
                          (fix: SuggestedFixAction) => (
                            <button
                              key={fix.id}
                              type="button"
                              onClick={() => applyPackFix(artifact.id, fix)}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50"
                            >
                              {fix.label}
                            </button>
                          )
                        )}
                        <button
                          type="button"
                          onClick={() => undoPackFix(artifact.id)}
                          disabled={(packUndo[artifact.id]?.length ?? 0) === 0}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50 disabled:opacity-50"
                        >
                          Undo
                        </button>
                      </div>
                    )}

                    {isTable && (
                      <EditableTableArtifact
                        artifact={artifact}
                        onUpdate={(payload) => updateTableArtifact(artifact.id, payload)}
                        onUndo={() => undoPackFix(artifact.id)}
                        canUndo={(packUndo[artifact.id]?.length ?? 0) > 0}
                      />
                    )}
                    {isPlotSpec && (
                      <EditablePlotSpecArtifact
                        artifact={artifact}
                        onUpdate={(payload) => updatePlotSpecArtifact(artifact.id, payload)}
                        onUndo={() => undoPackFix(artifact.id)}
                        canUndo={(packUndo[artifact.id]?.length ?? 0) > 0}
                      />
                    )}
                    {isChecklist && (
                      <EditableChecklistArtifact
                        artifact={artifact}
                        onUpdate={(payload) => updateChecklistArtifact(artifact.id, payload)}
                        onUndo={() => undoPackFix(artifact.id)}
                        canUndo={(packUndo[artifact.id]?.length ?? 0) > 0}
                      />
                    )}
                    {!isDiagram && !isTable && !isPlotSpec && !isChecklist && (
                      <pre className="overflow-auto">
                        {JSON.stringify(artifact.payload, null, 2)}
                      </pre>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => downloadArtifactPayload(artifact)}
                      className="rounded border border-slate-300 bg-white px-2 py-1 hover:bg-slate-50"
                    >
                      Export JSON
                    </button>
                    <button
                      type="button"
                      disabled
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-400"
                      title="Paper pack assembly is not enabled in this phase."
                    >
                      Add to paper pack
                    </button>
                  </div>
                  {artifact.notes && (
                    <ul className="mt-2 list-inside list-disc text-xs text-slate-600">
                      {artifact.notes.map((n, idx) => (
                        <li key={idx}>{n}</li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {paperResult && (
          <section className="mb-6 space-y-3">
            <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <div className="font-semibold">Paper Draft</div>
              <div>
                Domain: {paperResult.draft.domain} | Score: {paperResult.meta.completenessScore}
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-white p-3 text-sm text-slate-700">
              <div className="font-semibold">{paperResult.draft.metadata.title}</div>
              <div className="mt-1 text-xs text-slate-500">
                {(paperResult.draft.metadata.authors ?? []).join(", ") || "Authors TBD"}
              </div>
              <div className="mt-2 text-xs text-slate-600">
                Abstract: {paperResult.draft.sections.abstract?.slice(0, 200)}...
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  downloadText(
                    "paper_draft.json",
                    JSON.stringify(paperResult.draft, null, 2)
                  )
                }
                className="rounded border border-slate-300 bg-white px-2 py-1 hover:bg-slate-50"
              >
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => downloadText("paper_draft.tex", paperResult.exports.latex)}
                className="rounded border border-slate-300 bg-white px-2 py-1 hover:bg-slate-50"
              >
                Export LaTeX
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadDocxBase64("paper_draft.docx", paperResult.exports.docxBase64)
                }
                className="rounded border border-slate-300 bg-white px-2 py-1 hover:bg-slate-50"
              >
                Export DOCX
              </button>
              <button
                type="button"
                onClick={handleExportDraftPdf}
                className="rounded border border-slate-300 bg-white px-2 py-1 hover:bg-slate-50"
              >
                Export PDF
              </button>
            </div>
          </section>
        )}

        {result && (
          <section className="space-y-8">
            <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <div className="font-semibold">Performance</div>
              <div className="mt-1">
                Planner: {result.meta.timingsMs.planner}ms | Stylist:{" "}
                {result.meta.timingsMs.stylist}ms | Critic:{" "}
                {result.meta.timingsMs.critic}ms | Render:{" "}
                {result.meta.timingsMs.renderSvg}ms | PNG:{" "}
                {result.meta.timingsMs.svgToPng}ms
              </div>
              <div className="mt-1">
                Total: {result.meta.timingsMs.variantsTotal}ms
                {(result.meta.tokens.input > 0 || result.meta.tokens.output > 0) && (
                  <>
                    {" "}| Tokens: {result.meta.tokens.input + result.meta.tokens.output} (in:{" "}
                    {result.meta.tokens.input}, out: {result.meta.tokens.output}) | Est. cost: $
                    {result.meta.costUsdEstimate.toFixed(4)}
                  </>
                )}
              </div>
              {result.meta.refinementUsed && (
                <div className="mt-1 text-amber-600">
                  (One refinement pass used.)
                </div>
              )}
            </div>

            {result.variants.map((variant) => (
              <VariantCard
                key={variant.style}
                style={variant.style}
                layoutJson={variant.layoutJson}
                svg={variant.svg}
                pngDataUrl={variant.pngDataUrl}
                critique={variant.critique}
              />
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
