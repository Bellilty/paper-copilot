import type { ArtifactType, InputType, OutputMode, PaperDomain } from "@/lib/schema/paperBuilderSchema";

const DOMAIN_PRESETS: Record<PaperDomain, ArtifactType[]> = {
  auto: [],
  ml_ai: [
    "method_overview_diagram",
    "architecture_diagram",
    "training_vs_inference_diagram",
    "evaluation_pipeline_diagram",
    "dataset_statistics_table",
    "hyperparameter_table",
    "compute_budget_table",
    "error_analysis_table",
    "robustness_fairness_plot_spec",
    "data_provenance_table",
    "variables_endpoints_table",
    "ablation_table",
    "limitations_checklist",
    "reproducibility_checklist",
  ],
  bio_med: [
    "study_design_flow",
    "cohort_flow_diagram",
    "protocol_flow_diagram",
    "experimental_timeline",
    "patient_characteristics_table",
    "intervention_outcome_matrix",
    "variables_endpoints_table",
    "controls_matrix_table",
    "dose_response_plot_spec",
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
    "method_overview_diagram",
    "system_architecture_diagram",
    "deployment_diagram",
    "failure_modes_table",
    "throughput_latency_breakdown",
  ],
  statistics: [
    "method_overview_diagram",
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
    "method_overview_diagram",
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
  other: [
    "method_overview_diagram",
    "data_provenance_table",
    "variables_endpoints_table",
    "limitations_checklist",
    "reproducibility_checklist",
  ],
};

const UNIVERSAL_BY_INPUT: Partial<Record<InputType, ArtifactType[]>> = {
  method: ["method_overview_diagram"],
  experimental_setup: ["study_design_flow"],
  results: ["results_main_table", "key_results_plot_spec"],
  abstract: ["method_overview_diagram"],
};

export function getRecommendedArtifacts(
  domain: PaperDomain,
  inputType: InputType,
  outputMode: OutputMode
): ArtifactType[] {
  const base = domain === "auto" ? DOMAIN_PRESETS.other : DOMAIN_PRESETS[domain];
  const extras = UNIVERSAL_BY_INPUT[inputType] ?? [];
  const combined = [...base, ...extras];
  const unique = Array.from(new Set(combined));

  if (outputMode === "single_artifact") {
    return unique.slice(0, 1);
  }
  return unique;
}
