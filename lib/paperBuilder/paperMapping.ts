import type { ArtifactResult, ArtifactType, PaperDomain } from "@/lib/schema/paperBuilderSchema";

export type PaperSection = "abstract" | "introduction" | "methods" | "results" | "discussion" | "appendix";

const DEFAULT_SECTION_BY_TYPE: Partial<Record<ArtifactType, PaperSection>> = {
  method_overview_diagram: "methods",
  study_design_flow: "methods",
  data_provenance_table: "methods",
  variables_endpoints_table: "methods",
  results_main_table: "results",
  key_results_plot_spec: "results",
  qualitative_examples_layout: "results",
  limitations_checklist: "discussion",
  reproducibility_checklist: "appendix",
  captions_pack: "appendix",

  architecture_diagram: "methods",
  training_vs_inference_diagram: "methods",
  evaluation_pipeline_diagram: "methods",
  ablation_table: "results",
  latency_cost_table: "results",
  dataset_statistics_table: "methods",
  hyperparameter_table: "methods",
  compute_budget_table: "appendix",
  error_analysis_table: "results",
  robustness_fairness_plot_spec: "results",

  protocol_flow_diagram: "methods",
  cohort_flow_diagram: "methods",
  experimental_timeline: "methods",
  patient_characteristics_table: "methods",
  intervention_outcome_matrix: "results",
  controls_matrix_table: "methods",
  dose_response_plot_spec: "results",
  calibration_curve_spec: "results",
  survival_curve_spec: "results",
  ethics_checklist: "appendix",

  reaction_scheme_template: "methods",
  synthesis_protocol_flow: "methods",
  materials_reagents_table: "methods",
  instrumentation_summary_table: "methods",
  conditions_table: "methods",
  yield_selectivity_table: "results",
  safety_handling_checklist: "appendix",
  analytical_results_plot_spec: "results",
  reaction_scheme_set_diagram: "results",
  optimization_table: "results",
  scope_table: "results",
  mechanistic_proposal_diagram: "discussion",
  kinetics_plot_spec: "results",
  xray_structure_figure_diagram: "appendix",

  apparatus_diagram_template: "methods",
  measurement_pipeline: "methods",
  uncertainty_budget_table: "results",

  causal_dag_template: "methods",
  identification_strategy_flow: "methods",
  assumptions_table: "discussion",
  robustness_checks_table: "results",
  regression_results_table: "results",
  survey_household_summary_table: "methods",

  experimental_design_flow: "methods",
  stimuli_task_timeline: "methods",
  participant_demographics_table: "methods",
  behavioral_results_plot_spec: "results",
  neuroimaging_pipeline_diagram: "methods",

  system_model_diagram: "methods",
  data_sources_preprocessing_flow: "methods",
  scenario_comparison_table: "results",
  uncertainty_table: "results",
  time_series_plot_spec: "results",
  spatial_map_artifact: "results",

  system_architecture_diagram: "methods",
  deployment_diagram: "methods",
  failure_modes_table: "discussion",
  throughput_latency_breakdown: "results",
};

export function mapArtifactToSection(type: ArtifactType): PaperSection {
  return DEFAULT_SECTION_BY_TYPE[type] ?? "appendix";
}

export function groupArtifactsBySection(
  artifacts: ArtifactResult[],
  _domain: PaperDomain
): Record<PaperSection, ArtifactResult[]> {
  const grouped: Record<PaperSection, ArtifactResult[]> = {
    abstract: [],
    introduction: [],
    methods: [],
    results: [],
    discussion: [],
    appendix: [],
  };
  for (const artifact of artifacts) {
    const section = mapArtifactToSection(artifact.type);
    grouped[section].push(artifact);
  }
  return grouped;
}
