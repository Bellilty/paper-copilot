import type { CallTextModelResult, TokenUsage } from "@/lib/openai/callTextModel";
import type { PlannerOutput } from "@/lib/schema/plannerSchema";
import type { StylistLayout } from "@/lib/schema/stylistSchema";
import type { CriticOutput } from "@/lib/schema/criticSchema";

export const METHOD_TEXT = `Our method consists of three sequential stages: document ingestion, retrieval, and answer generation.

First, during document ingestion, we split each document into fixed-length chunks of 512 tokens with an overlap of 50 tokens. Each chunk is then encoded into a dense vector representation using a pre-trained transformer encoder. The resulting vectors are stored in a vector database.

Second, during retrieval, a user query is encoded using the same transformer encoder. We compute cosine similarity between the query embedding and all document embeddings stored in the vector database. We select the top-k most similar document chunks as retrieval results.

Finally, during answer generation, the retrieved document chunks are concatenated with the user query and passed to a large language model. The language model generates a natural language answer conditioned on both the query and the retrieved context.

This three-stage pipeline is executed for every user query at inference time.`;

/**
 * Generate a deterministic planner response for the RAG method text.
 */
export function createMockPlannerResponse(): PlannerOutput {
  return {
    components: [
      {
        id: "c1",
        name: "Document Chunking",
        source_text_quote: "we split each document into fixed-length chunks of 512 tokens with an overlap of 50 tokens",
        description: "Splits documents into chunks",
      },
      {
        id: "c2",
        name: "Transformer Encoder",
        source_text_quote: "encoded into a dense vector representation using a pre-trained transformer encoder",
        description: "Encodes chunks into vectors",
      },
      {
        id: "c3",
        name: "Vector Database",
        source_text_quote: "stored in a vector database",
        description: "Stores document embeddings",
      },
      {
        id: "c4",
        name: "Query Encoder",
        source_text_quote: "a user query is encoded using the same transformer encoder",
        description: "Encodes user queries",
      },
      {
        id: "c5",
        name: "Similarity Search",
        source_text_quote: "We compute cosine similarity between the query embedding and all document embeddings stored in the vector database. We select the top-k most similar document chunks",
        description: "Finds similar chunks",
      },
      {
        id: "c6",
        name: "Language Model",
        source_text_quote: "passed to a large language model. The language model generates a natural language answer",
        description: "Generates answers",
      },
    ],
    flows: [
      {
        from: "c1",
        to: "c2",
        justification_quote: "Each chunk is then encoded into a dense vector representation",
        description: "Chunks flow to encoder",
      },
      {
        from: "c2",
        to: "c3",
        justification_quote: "The resulting vectors are stored in a vector database",
        description: "Vectors stored in database",
      },
      {
        from: "c4",
        to: "c5",
        justification_quote: "We compute cosine similarity between the query embedding and all document embeddings",
        description: "Query used for similarity search",
      },
      {
        from: "c3",
        to: "c5",
        justification_quote: "between the query embedding and all document embeddings stored in the vector database",
        description: "Database provides embeddings for search",
      },
      {
        from: "c5",
        to: "c6",
        justification_quote: "The retrieved document chunks are concatenated with the user query and passed to a large language model",
        description: "Retrieved chunks flow to LLM",
      },
    ],
    global_assumptions: [],
  };
}

/**
 * Generate a deterministic stylist layout response.
 */
export function createMockStylistLayout(style: string): StylistLayout {
  const baseLayout: StylistLayout = {
    canvas: {
      direction: "LR",
      padding: style === "ICML" ? 40 : style === "NeurIPS" ? 50 : 45,
      nodeGap: 60, // Improved default spacing
      rankGap: 120, // Improved default spacing
    },
    nodes: [
      { id: "c1", label: "Chunking", width: 120, height: 60 },
      { id: "c2", label: "Encoder", width: 120, height: 60 },
      { id: "c3", label: "Vector DB", width: 120, height: 60 },
      { id: "c4", label: "Query Encoder", width: 140, height: 60 },
      { id: "c5", label: "Similarity", width: 120, height: 60 },
      { id: "c6", label: "LLM", width: 100, height: 60 },
    ],
    edges: [
      { from: "c1", to: "c2", style: "solid" },
      { from: "c2", to: "c3", style: "solid" },
      { from: "c4", to: "c5", style: "solid" },
      { from: "c3", to: "c5", style: "solid" },
      { from: "c5", to: "c6", style: "solid" },
    ],
    theme: {
      fontFamily: "Arial, sans-serif",
      fontSize: 13,
      borderWidth: 2,
      radius: 8,
      palette: {
        nodeFill: style === "ICML" ? "#ffffff" : style === "NeurIPS" ? "#f0f4f8" : "#f8f9fa",
        nodeBorder: style === "ICML" ? "#000000" : "#333333",
        edgeColor: "#333333",
        textColor: "#333333",
      },
    },
  };
  return baseLayout;
}

/**
 * Generate a mock critic response.
 */
export function createMockCriticResponse(
  severity: "none" | "minor" | "critical" = "none",
  layoutJson?: string
): CriticOutput {
  if (severity === "critical" && layoutJson) {
    // Parse and modify the layout JSON
    try {
      const layout = JSON.parse(layoutJson);
      // Modify nodeGap to trigger a change
      if (layout.canvas) {
        layout.canvas.nodeGap = 50;
      }
      const revisedJson = JSON.stringify(layout, null, 2);
      return {
        severity: "critical",
        issues: [
          {
            type: "visual",
            description: "Nodes too close together",
          },
        ],
        suggested_fixes: ["Increase nodeGap to 50"],
        revised_layout_json: revisedJson,
      };
    } catch {
      // Fallback if parsing fails
      return {
        severity: "critical",
        issues: [{ type: "visual", description: "Layout needs improvement" }],
        suggested_fixes: ["Adjust spacing"],
        revised_layout_json: layoutJson || "No changes needed.",
      };
    }
  }

  return {
    severity,
    issues: severity === "minor" ? [{ type: "visual", description: "Minor spacing issue" }] : [],
    suggested_fixes: [],
    revised_layout_json: "No changes needed.",
  };
}

/**
 * Mock token usage for testing.
 */
export function createMockUsage(): TokenUsage {
  return {
    input_tokens: 1000,
    output_tokens: 500,
  };
}

// Global state for test control
let criticCallCount = 0;
let enableCriticalRefinement = false;

export function resetCriticCallCount() {
  criticCallCount = 0;
}

export function setCriticalRefinement(enabled: boolean) {
  enableCriticalRefinement = enabled;
  criticCallCount = 0;
}

/**
 * Mock callTextModel function that detects stage from system prompt.
 */
export async function mockCallTextModel(
  system: string,
  user: string,
  options?: { model?: string; timeoutMs?: number; returnUsage?: boolean }
): Promise<string | CallTextModelResult> {
  const returnUsage = options?.returnUsage ?? false;
  const mockUsage = createMockUsage();

  // Detect stage from system prompt
  if (system.includes("PLANNER")) {
    const planner = createMockPlannerResponse();
    const content = JSON.stringify(planner, null, 2);
    if (returnUsage) {
      return { content, usage: mockUsage };
    }
    return content;
  }

  if (system.includes("STYLIST")) {
    // Extract style from user prompt
    let style = "NeurIPS";
    if (user.includes("ICML")) style = "ICML";
    else if (user.includes("Clean")) style = "Clean";

    const layout = createMockStylistLayout(style);
    const content = JSON.stringify(layout, null, 2);
    if (returnUsage) {
      return { content, usage: mockUsage };
    }
    return content;
  }

  if (system.includes("CRITIC")) {
    // For refinement test: first call returns critical, subsequent calls return none
    let severity: "none" | "minor" | "critical" = "none";
    if (enableCriticalRefinement) {
      criticCallCount++;
      severity = criticCallCount === 1 ? "critical" : "none";
    }

    // Extract layout JSON from user prompt - try multiple patterns
    let layoutJson: string | undefined;
    const jsonMatch1 = user.match(/Current layout JSON:\s*(\{[\s\S]*?\n\})/);
    const jsonMatch2 = user.match(/Current layout JSON:\s*(\{[\s\S]*\})/);
    layoutJson = jsonMatch1?.[1] || jsonMatch2?.[1];

    // If no match, try to find JSON object in the user string
    if (!layoutJson) {
      const jsonStart = user.indexOf("{");
      const jsonEnd = user.lastIndexOf("}");
      if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
        layoutJson = user.slice(jsonStart, jsonEnd + 1);
      }
    }

    const critic = createMockCriticResponse(severity, layoutJson);
    const content = JSON.stringify(critic, null, 2);
    if (returnUsage) {
      return { content, usage: mockUsage };
    }
    return content;
  }

  // Default fallback
  const content = '{"error": "Unknown stage"}';
  if (returnUsage) {
    return { content, usage: mockUsage };
  }
  return content;
}

export function getCriticCallCount(): number {
  return criticCallCount;
}
