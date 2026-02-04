import type { PaperDomain } from "@/lib/schema/paperBuilderSchema";

const DOMAIN_KEYWORDS: Array<{ domain: PaperDomain; keywords: string[] }> = [
  { domain: "ml_ai", keywords: ["model", "training", "inference", "neural", "embedding", "loss", "dataset"] },
  { domain: "bio_med", keywords: ["cohort", "patient", "assay", "cell", "clinical", "biopsy", "animal"] },
  { domain: "chemistry", keywords: ["reaction", "synthesis", "reagent", "mol", "catalyst", "compound"] },
  { domain: "materials_science", keywords: ["materials", "alloy", "polymer", "thin film", "crystal"] },
  { domain: "physics", keywords: ["apparatus", "measurement", "quantum", "detector", "uncertainty", "field"] },
  { domain: "economics_social_science", keywords: ["survey", "household", "regression", "policy", "causal", "panel"] },
  { domain: "engineering_systems", keywords: ["deployment", "system", "latency", "throughput", "pipeline", "architecture"] },
  { domain: "computer_science", keywords: ["compiler", "runtime", "algorithm", "complexity", "data structure"] },
  { domain: "statistics", keywords: ["likelihood", "posterior", "variance", "estimator", "confidence"] },
  { domain: "climate_energy", keywords: ["climate", "energy", "emissions", "scenario", "carbon"] },
  { domain: "geoscience", keywords: ["geology", "seismic", "hydrology", "terrain", "strata"] },
  { domain: "psychology", keywords: ["behavior", "cognitive", "stimuli", "participant", "task"] },
  { domain: "neuroscience", keywords: ["neural", "fmri", "eeg", "brain", "synapse"] },
  { domain: "public_health", keywords: ["epidemiology", "population", "prevalence", "incidence", "risk"] },
  { domain: "finance", keywords: ["portfolio", "market", "asset", "risk", "return"] },
];

export function detectDomain(text: string): { domain: PaperDomain; confidence: number } {
  const lower = text.toLowerCase();
  let best: { domain: PaperDomain; hits: number } = { domain: "other", hits: 0 };
  for (const entry of DOMAIN_KEYWORDS) {
    const hits = entry.keywords.reduce(
      (acc, kw) => (lower.includes(kw) ? acc + 1 : acc),
      0
    );
    if (hits > best.hits) best = { domain: entry.domain, hits };
  }
  const confidence = Math.min(1, best.hits / 4);
  return { domain: best.hits > 0 ? best.domain : "other", confidence };
}
