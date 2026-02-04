import type {
  ArtifactResult,
  ArtifactType,
  InputType,
  PaperDomain,
} from "@/lib/schema/paperBuilderSchema";

const TABLE_TEMPLATES: Record<
  ArtifactType,
  { columns: string[]; rows: string[][] }
> = {
  data_provenance_table: {
    columns: ["Source", "Preprocessing", "Storage", "Notes"],
    rows: [["<source>", "<preprocessing>", "<storage>", "<notes>"]],
  },
  variables_endpoints_table: {
    columns: ["Variable", "Definition", "Type", "Endpoint?"],
    rows: [["<variable>", "<definition>", "<type>", "<yes/no>"]],
  },
  results_main_table: {
    columns: ["Condition", "Metric", "Value", "Notes"],
    rows: [["<condition>", "<metric>", "<value>", "<notes>"]],
  },
  ablation_table: {
    columns: ["Variant", "Change", "Metric", "Value"],
    rows: [["<variant>", "<change>", "<metric>", "<value>"]],
  },
  dataset_statistics_table: {
    columns: ["Dataset", "Size", "Features", "Notes"],
    rows: [["<dataset>", "<size>", "<features>", "<notes>"]],
  },
  hyperparameter_table: {
    columns: ["Parameter", "Value", "Notes"],
    rows: [["<parameter>", "<value>", "<notes>"]],
  },
  compute_budget_table: {
    columns: ["Resource", "Amount", "Notes"],
    rows: [["<resource>", "<amount>", "<notes>"]],
  },
  error_analysis_table: {
    columns: ["Error Type", "Count", "Notes"],
    rows: [["<type>", "<count>", "<notes>"]],
  },
  latency_cost_table: {
    columns: ["Stage", "Latency", "Cost", "Notes"],
    rows: [["<stage>", "<latency>", "<cost>", "<notes>"]],
  },
  patient_characteristics_table: {
    columns: ["Characteristic", "Value", "Notes"],
    rows: [["<characteristic>", "<value>", "<notes>"]],
  },
  intervention_outcome_matrix: {
    columns: ["Intervention", "Outcome", "Effect", "Notes"],
    rows: [["<intervention>", "<outcome>", "<effect>", "<notes>"]],
  },
  controls_matrix_table: {
    columns: ["Control", "Type", "Purpose", "Notes"],
    rows: [["<control>", "<type>", "<purpose>", "<notes>"]],
  },
  materials_reagents_table: {
    columns: ["Material/Reagent", "Source", "Purity/Spec", "Notes"],
    rows: [["<material>", "<source>", "<spec>", "<notes>"]],
  },
  instrumentation_summary_table: {
    columns: ["Instrument", "Model", "Settings", "Notes"],
    rows: [["<instrument>", "<model>", "<settings>", "<notes>"]],
  },
  conditions_table: {
    columns: ["Condition", "Value", "Notes"],
    rows: [["<condition>", "<value>", "<notes>"]],
  },
  yield_selectivity_table: {
    columns: ["Product", "Yield", "Selectivity", "Notes"],
    rows: [["<product>", "<yield>", "<selectivity>", "<notes>"]],
  },
  optimization_table: {
    columns: ["Entry", "Condition", "Value", "Yield", "Notes"],
    rows: [["<entry>", "<condition>", "<value>", "<yield>", "<notes>"]],
  },
  scope_table: {
    columns: ["Substrate", "Product", "Yield", "Notes"],
    rows: [["<substrate>", "<product>", "<yield>", "<notes>"]],
  },
  uncertainty_budget_table: {
    columns: ["Source", "Estimate", "Method", "Notes"],
    rows: [["<source>", "<estimate>", "<method>", "<notes>"]],
  },
  assumptions_table: {
    columns: ["Assumption", "Rationale", "Impact", "Notes"],
    rows: [["<assumption>", "<rationale>", "<impact>", "<notes>"]],
  },
  robustness_checks_table: {
    columns: ["Check", "Variant", "Expected Outcome", "Notes"],
    rows: [["<check>", "<variant>", "<expected>", "<notes>"]],
  },
  regression_results_table: {
    columns: ["Variable", "Coefficient", "Std. Error", "p-value"],
    rows: [["<variable>", "<coef>", "<se>", "<p>"]],
  },
  survey_household_summary_table: {
    columns: ["Group", "N", "Key Stats", "Notes"],
    rows: [["<group>", "<n>", "<stats>", "<notes>"]],
  },
  scenario_comparison_table: {
    columns: ["Scenario", "Assumptions", "Outcome", "Notes"],
    rows: [["<scenario>", "<assumptions>", "<outcome>", "<notes>"]],
  },
  uncertainty_table: {
    columns: ["Source", "Magnitude", "Notes"],
    rows: [["<source>", "<magnitude>", "<notes>"]],
  },
  failure_modes_table: {
    columns: ["Failure Mode", "Cause", "Mitigation", "Notes"],
    rows: [["<failure>", "<cause>", "<mitigation>", "<notes>"]],
  },
  throughput_latency_breakdown: {
    columns: ["Component", "Throughput", "Latency", "Notes"],
    rows: [["<component>", "<throughput>", "<latency>", "<notes>"]],
  },
};

function toCsv(columns: string[], rows: string[][]): string {
  const lines = [columns.join(",")];
  for (const row of rows) lines.push(row.join(","));
  return lines.join("\n");
}

export async function generateTableArtifact(input: {
  id: string;
  type: ArtifactType;
  title: string;
  text: string;
  domain: PaperDomain;
  inputType: InputType;
  allowInference: boolean;
  clarifications: Record<string, string>;
}): Promise<ArtifactResult> {
  const template = TABLE_TEMPLATES[input.type];
  if (!template) {
    return {
      id: input.id,
      type: input.type,
      title: input.title,
      status: "template_only",
      payload: { columns: ["<column>"], rows: [["<value>"]], csv: "<column>\n<value>" },
      notes: ["Template only; provide table structure."],
    };
  }
  return {
    id: input.id,
    type: input.type,
    title: input.title,
    status: "template_only",
    payload: {
      columns: template.columns,
      rows: template.rows,
      csv: toCsv(template.columns, template.rows),
    },
    notes: ["Template only; fill with grounded values."],
  };
}
