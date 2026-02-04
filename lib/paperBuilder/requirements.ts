import type { ArtifactType } from "@/lib/schema/paperBuilderSchema";

export type RequirementKey =
  | "inputs"
  | "outputs"
  | "steps"
  | "components"
  | "parameters"
  | "metrics"
  | "population"
  | "interventions"
  | "outcomes"
  | "assumptions"
  | "time_order";

export const ARTIFACT_REQUIREMENTS: Record<
  ArtifactType,
  { critical: RequirementKey[]; optional?: RequirementKey[]; notes?: string[] }
> = {
  method_overview_diagram: {
    critical: ["inputs", "outputs", "steps", "time_order"],
  },
  study_design_flow: {
    critical: ["inputs", "outputs", "steps", "time_order"],
  },
  data_provenance_table: {
    critical: ["inputs"],
    optional: ["assumptions"],
  },
  variables_endpoints_table: {
    critical: ["inputs", "outputs", "metrics"],
    optional: ["assumptions"],
  },
  results_main_table: {
    critical: ["metrics", "outputs"],
    optional: ["parameters"],
  },
  key_results_plot_spec: {
    critical: ["metrics", "outputs"],
    optional: ["parameters"],
  },
  qualitative_examples_layout: {
    critical: ["outputs", "components"],
  },
  limitations_checklist: {
    critical: ["assumptions"],
  },
  reproducibility_checklist: {
    critical: ["inputs", "parameters"],
  },
  captions_pack: {
    critical: ["steps"],
  },
  dataset_statistics_table: {
    critical: ["inputs", "parameters"],
  },
  hyperparameter_table: {
    critical: ["parameters"],
  },
  compute_budget_table: {
    critical: ["parameters"],
  },
  error_analysis_table: {
    critical: ["metrics"],
  },
  robustness_fairness_plot_spec: {
    critical: ["metrics", "parameters"],
  },
  architecture_diagram: {
    critical: ["inputs", "outputs", "steps", "components"],
  },
  training_vs_inference_diagram: {
    critical: ["steps", "time_order"],
  },
  evaluation_pipeline_diagram: {
    critical: ["steps", "metrics"],
  },
  ablation_table: {
    critical: ["parameters", "metrics"],
  },
  latency_cost_table: {
    critical: ["parameters"],
    optional: ["metrics"],
  },
  protocol_flow_diagram: {
    critical: ["steps", "time_order", "components"],
  },
  cohort_flow_diagram: {
    critical: ["population", "steps"],
  },
  experimental_timeline: {
    critical: ["time_order", "steps"],
  },
  patient_characteristics_table: {
    critical: ["population"],
  },
  intervention_outcome_matrix: {
    critical: ["interventions", "outcomes"],
  },
  controls_matrix_table: {
    critical: ["interventions", "outcomes"],
  },
  dose_response_plot_spec: {
    critical: ["interventions", "outcomes"],
  },
  calibration_curve_spec: {
    critical: ["metrics", "parameters"],
  },
  survival_curve_spec: {
    critical: ["outcomes", "population"],
  },
  ethics_checklist: {
    critical: ["assumptions"],
  },
  reaction_scheme_template: {
    critical: ["steps", "components"],
  },
  synthesis_protocol_flow: {
    critical: ["steps", "time_order", "components"],
  },
  materials_reagents_table: {
    critical: ["components"],
  },
  instrumentation_summary_table: {
    critical: ["components", "parameters"],
  },
  conditions_table: {
    critical: ["parameters"],
  },
  yield_selectivity_table: {
    critical: ["metrics", "parameters"],
  },
  safety_handling_checklist: {
    critical: ["assumptions"],
  },
  analytical_results_plot_spec: {
    critical: ["metrics"],
  },
  reaction_scheme_set_diagram: {
    critical: ["components", "steps"],
  },
  optimization_table: {
    critical: ["parameters", "metrics"],
  },
  scope_table: {
    critical: ["components", "metrics"],
  },
  mechanistic_proposal_diagram: {
    critical: ["components", "steps"],
  },
  kinetics_plot_spec: {
    critical: ["metrics", "parameters"],
  },
  xray_structure_figure_diagram: {
    critical: ["outputs"],
  },
  apparatus_diagram_template: {
    critical: ["components", "steps"],
  },
  measurement_pipeline: {
    critical: ["steps", "time_order"],
  },
  uncertainty_budget_table: {
    critical: ["metrics", "parameters"],
  },
  causal_dag_template: {
    critical: ["components", "time_order"],
  },
  identification_strategy_flow: {
    critical: ["steps", "time_order"],
  },
  assumptions_table: {
    critical: ["assumptions"],
  },
  robustness_checks_table: {
    critical: ["metrics", "parameters"],
  },
  regression_results_table: {
    critical: ["metrics", "parameters"],
  },
  survey_household_summary_table: {
    critical: ["population"],
  },
  experimental_design_flow: {
    critical: ["steps", "time_order"],
  },
  stimuli_task_timeline: {
    critical: ["steps", "time_order"],
  },
  participant_demographics_table: {
    critical: ["population"],
  },
  behavioral_results_plot_spec: {
    critical: ["metrics"],
  },
  neuroimaging_pipeline_diagram: {
    critical: ["steps", "components"],
  },
  system_model_diagram: {
    critical: ["steps", "components"],
  },
  data_sources_preprocessing_flow: {
    critical: ["inputs", "steps", "time_order"],
  },
  scenario_comparison_table: {
    critical: ["parameters", "metrics"],
  },
  uncertainty_table: {
    critical: ["metrics", "parameters"],
  },
  time_series_plot_spec: {
    critical: ["metrics", "parameters"],
  },
  spatial_map_artifact: {
    critical: ["outputs"],
  },
  system_architecture_diagram: {
    critical: ["inputs", "outputs", "steps", "components"],
  },
  deployment_diagram: {
    critical: ["steps", "time_order"],
  },
  failure_modes_table: {
    critical: ["assumptions", "outputs"],
  },
  throughput_latency_breakdown: {
    critical: ["parameters", "metrics"],
  },
};

export type ExtractedInfo = Partial<
  Record<RequirementKey, string[] | string | boolean>
>;
