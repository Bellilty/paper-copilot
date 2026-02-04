"use client";

import { useCallback, useEffect, useState } from "react";
import { VariantCard } from "@/components/VariantCard";

const STYLES = ["NeurIPS", "ICML", "Clean"] as const;
type Style = (typeof STYLES)[number];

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

export default function Page() {
  const [methodText, setMethodText] = useState("");
  const [caption, setCaption] = useState("Overview of the proposed method.");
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

  const toggleStyle = useCallback((s: Style) => {
    setSelectedStyles((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    );
  }, []);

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

  const trimmedWarning = result?.meta?.trimmed;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-slate-800">
            PaperBanana – Method to Diagram
          </h1>
          <p className="mt-1 text-slate-600">
            Paper-to-Visual Generation via Multi-Agent Planning, Styling, and
            Critique
          </p>
        </header>

        <section className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <label className="block text-sm font-medium text-slate-700">
            Method section (paste text)
          </label>
          <textarea
            className="mt-1 w-full rounded border border-slate-300 p-3 font-mono text-sm"
            rows={10}
            placeholder="Paste the Method section of your paper here..."
            value={methodText}
            onChange={(e) => setMethodText(e.target.value)}
          />
          <p className="mt-1 text-xs text-slate-500">
            Max 20,000 characters. Only the Method section is used.
          </p>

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

          <div className="mt-4">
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
            <div className="mt-4">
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

          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading || !methodText.trim()}
            className="mt-4 rounded bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            {loading ? "Generating…" : "Generate"}
          </button>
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
