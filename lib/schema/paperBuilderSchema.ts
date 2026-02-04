import { z } from "zod";

export const paperDomainSchema = z.enum([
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
]);

export const inputTypeSchema = z.enum([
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
]);

export const outputModeSchema = z.enum([
  "single_artifact",
  "figure_pack",
  "build_paper",
]);

export const artifactTypeSchema = z.enum([
  // Universal
  "method_overview_diagram",
  "study_design_flow",
  "data_provenance_table",
  "variables_endpoints_table",
  "results_main_table",
  "key_results_plot_spec",
  "qualitative_examples_layout",
  "limitations_checklist",
  "reproducibility_checklist",
  "captions_pack",
  // ML / AI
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
  // Bio / Med
  "protocol_flow_diagram",
  "cohort_flow_diagram",
  "experimental_timeline",
  "patient_characteristics_table",
  "intervention_outcome_matrix",
  "controls_matrix_table",
  "dose_response_plot_spec",
  "calibration_curve_spec",
  "survival_curve_spec",
  "ethics_checklist",
  // Chemistry
  "reaction_scheme_template",
  "synthesis_protocol_flow",
  "materials_reagents_table",
  "instrumentation_summary_table",
  "conditions_table",
  "yield_selectivity_table",
  "safety_handling_checklist",
  "analytical_results_plot_spec",
  // Physics
  "apparatus_diagram_template",
  "measurement_pipeline",
  "uncertainty_budget_table",
  // Econ / Soc Sci
  "causal_dag_template",
  "identification_strategy_flow",
  "assumptions_table",
  "robustness_checks_table",
  "regression_results_table",
  "survey_household_summary_table",
  // Psychology / Neuroscience
  "experimental_design_flow",
  "stimuli_task_timeline",
  "participant_demographics_table",
  "behavioral_results_plot_spec",
  "neuroimaging_pipeline_diagram",
  // Climate / Geo / Energy
  "system_model_diagram",
  "data_sources_preprocessing_flow",
  "scenario_comparison_table",
  "uncertainty_table",
  "time_series_plot_spec",
  "spatial_map_artifact",
  // Engineering
  "system_architecture_diagram",
  "deployment_diagram",
  "failure_modes_table",
  "throughput_latency_breakdown",
  // Chemistry extended
  "reaction_scheme_set_diagram",
  "optimization_table",
  "scope_table",
  "mechanistic_proposal_diagram",
  "kinetics_plot_spec",
  "xray_structure_figure_diagram",
]);

export const paperMetadataSchema = z.object({
  title: z.string().min(1),
  authors: z.array(z.string().min(1)).optional(),
  affiliations: z.array(z.string().min(1)).optional(),
  venue: z.string().optional(),
  keywords: z.array(z.string().min(1)).optional(),
});

export const paperSectionTextSchema = z.object({
  abstract: z.string().optional(),
  introduction: z.string().optional(),
  methods: z.string().optional(),
  results: z.string().optional(),
  discussion: z.string().optional(),
  limitations: z.string().optional(),
  acknowledgements: z.string().optional(),
});

export const paperSectionInputsSchema = z.object({
  metadata: paperMetadataSchema,
  sections: paperSectionTextSchema,
  domain: paperDomainSchema,
  inputType: inputTypeSchema,
  allowInference: z.boolean(),
  artifacts: z.array(artifactTypeSchema).optional(),
  clarifications: z.record(z.string(), z.string()).optional(),
  notes: z.string().optional(),
  domainSpecific: z
    .object({
      chemistry: z
        .object({
          reagents: z.string().optional(),
          conditions: z.string().optional(),
          reactionSchemes: z.string().optional(),
          optimization: z.string().optional(),
          scope: z.string().optional(),
          safety: z.string().optional(),
          analytics: z.string().optional(),
          kinetics: z.string().optional(),
          xray: z.string().optional(),
        })
        .optional(),
      ml_ai: z
        .object({
          datasets: z.string().optional(),
          model: z.string().optional(),
          training: z.string().optional(),
          evaluation: z.string().optional(),
          ablations: z.string().optional(),
        })
        .optional(),
      bio_med: z
        .object({
          cohort: z.string().optional(),
          protocol: z.string().optional(),
          outcomes: z.string().optional(),
          controls: z.string().optional(),
          ethics: z.string().optional(),
        })
        .optional(),
      physics: z
        .object({
          apparatus: z.string().optional(),
          measurement: z.string().optional(),
          calibration: z.string().optional(),
        })
        .optional(),
      computer_science: z
        .object({
          system: z.string().optional(),
          dataFlow: z.string().optional(),
          deployment: z.string().optional(),
          metrics: z.string().optional(),
        })
        .optional(),
      statistics: z
        .object({
          data: z.string().optional(),
          assumptions: z.string().optional(),
          models: z.string().optional(),
          metrics: z.string().optional(),
        })
        .optional(),
      economics_social_science: z
        .object({
          design: z.string().optional(),
          identification: z.string().optional(),
          outcomes: z.string().optional(),
        })
        .optional(),
      psychology: z
        .object({
          participants: z.string().optional(),
          tasks: z.string().optional(),
          measures: z.string().optional(),
        })
        .optional(),
      neuroscience: z
        .object({
          stimuli: z.string().optional(),
          imaging: z.string().optional(),
          behavioral: z.string().optional(),
        })
        .optional(),
      public_health: z
        .object({
          population: z.string().optional(),
          design: z.string().optional(),
          outcomes: z.string().optional(),
        })
        .optional(),
      finance: z
        .object({
          dataSources: z.string().optional(),
          models: z.string().optional(),
          evaluation: z.string().optional(),
        })
        .optional(),
      climate_energy: z
        .object({
          systemModel: z.string().optional(),
          scenarios: z.string().optional(),
          outputs: z.string().optional(),
        })
        .optional(),
      geoscience: z
        .object({
          dataSources: z.string().optional(),
          processing: z.string().optional(),
          outputs: z.string().optional(),
        })
        .optional(),
      engineering_systems: z
        .object({
          architecture: z.string().optional(),
          components: z.string().optional(),
          performance: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
});

export const questionsSchema = z.object({
  questions: z.array(
    z.object({
      id: z.string().min(1),
      prompt: z.string().min(1),
      type: z.enum(["boolean", "single_choice", "multi_choice", "free_text"]),
      options: z.array(z.string()).optional(),
      artifactIds: z.array(z.string()).optional(),
    })
  ),
  requires_questions: z.boolean(),
  completenessScore: z.number().min(0).max(100),
  completenessBreakdown: z.record(z.string(), z.number()),
  decision: z.enum([
    "generate",
    "warn_generate",
    "suggest_questions",
    "force_questions",
  ]),
  reasons: z.array(z.string()),
  missingByArtifact: z.array(
    z.object({
      artifactType: artifactTypeSchema,
      missingCritical: z.array(z.string()),
      missingOptional: z.array(z.string()),
    })
  ),
  inferredDomain: paperDomainSchema.optional(),
});

export const packPlannerSchema = z.object({
  domain: paperDomainSchema,
  artifacts: z.array(
    z.object({
      id: z.string().min(1),
      type: artifactTypeSchema,
      title: z.string().min(1),
      required_inputs: z.array(z.string()),
      grounding_policy: z.enum(["strict", "allow_inferred_tagged"]),
      generation_plan: z.string(),
    })
  ),
  missing_info: z.array(
    z.object({
      artifactId: z.string().min(1),
      missing: z.array(z.string()),
      suggested_questions: z.array(z.string()),
    })
  ),
});

export const artifactResultSchema = z.object({
  id: z.string().min(1),
  type: artifactTypeSchema,
  title: z.string().min(1),
  status: z.enum(["ok", "template_only", "needs_info", "error"]),
  payload: z.record(z.string(), z.unknown()),
  notes: z.array(z.string()).optional(),
});

export const paperDraftSchema = z.object({
  metadata: paperMetadataSchema,
  domain: paperDomainSchema,
  sections: paperSectionTextSchema,
  artifacts: z.array(artifactResultSchema).optional(),
  references: z.array(z.string()).optional(),
});

export const paperExportSchema = z.object({
  latex: z.string(),
  docxBase64: z.string(),
});

export type PaperDomain = z.infer<typeof paperDomainSchema>;
export type InputType = z.infer<typeof inputTypeSchema>;
export type OutputMode = z.infer<typeof outputModeSchema>;
export type ArtifactType = z.infer<typeof artifactTypeSchema>;
export type QuestionsResponse = z.infer<typeof questionsSchema>;
export type PackPlannerOutput = z.infer<typeof packPlannerSchema>;
export type ArtifactResult = z.infer<typeof artifactResultSchema>;
export type PaperMetadata = z.infer<typeof paperMetadataSchema>;
export type PaperSectionText = z.infer<typeof paperSectionTextSchema>;
export type PaperSectionInputs = z.infer<typeof paperSectionInputsSchema>;
export type PaperDraft = z.infer<typeof paperDraftSchema>;
export type PaperExport = z.infer<typeof paperExportSchema>;

