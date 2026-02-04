"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StylistLayout } from "@/lib/schema/stylistSchema";
import { safeParseStylistLayout } from "@/lib/schema/stylistSchema";
import { safeParseCriticOutput } from "@/lib/schema/criticSchema";
import { renderSvgDeterministic } from "@/lib/pipeline/renderSvgDeterministic";
import { clientToSvgCoords } from "@/lib/utils/coordinateUtils";
import { applyVisualOnlyPatch, sameTopology } from "@/lib/utils/layoutDiff";
import { applySuggestedFix, type SuggestedFixAction } from "@/lib/utils/criticPatches";

export interface Critique {
  severity: "none" | "minor" | "critical";
  issues?: { type: string; description: string }[];
  suggested_fixes?: string[];
  suggested_fix_actions?: SuggestedFixAction[];
  revised_layout_json?: string;
}

async function svgStringToPngDataUrl(svgString: string): Promise<string> {
  if (!svgString || !svgString.includes("<svg")) return "";
  const blob = new Blob([svgString], { type: "image/svg+xml" });
  const url = URL.createObjectURL(blob);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(url);
          return resolve("");
        }
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL("image/png");
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      } catch {
        URL.revokeObjectURL(url);
        resolve("");
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve("");
    };
    img.src = url;
  });
}

interface VariantCardProps {
  style: string;
  layoutJson: string;
  svg: string;
  pngDataUrl: string;
  critique: Critique;
  onUpdateLayout?: (layoutJson: string) => void;
}

export function VariantCard({
  style,
  layoutJson: initialLayoutJson,
  svg: initialSvg,
  pngDataUrl,
  critique,
  onUpdateLayout,
}: VariantCardProps) {
  const [editMode, setEditMode] = useState(false);
  const [lockLayout, setLockLayout] = useState(false);
  const [layoutJson, setLayoutJson] = useState(initialLayoutJson);
  const [svg, setSvg] = useState(initialSvg);
  const [pngDataUrlState, setPngDataUrlState] = useState(pngDataUrl);
  const [layout, setLayout] = useState<StylistLayout | null>(null);
  const [showDebug, setShowDebug] = useState(false);
  const [showLayoutJson, setShowLayoutJson] = useState(false);
  const [canvasWidth, setCanvasWidth] = useState(900); // Default canvas width in px
  const [edited, setEdited] = useState(false);
  const [criticOverrides, setCriticOverrides] = useState<Critique | null>(null);
  const [editCritic, setEditCritic] = useState(false);
  const [criticSeverity, setCriticSeverity] = useState<Critique["severity"]>(critique.severity);
  const [criticIssuesText, setCriticIssuesText] = useState(
    JSON.stringify(critique.issues ?? [], null, 2)
  );
  const [criticFixesText, setCriticFixesText] = useState(
    JSON.stringify(critique.suggested_fixes ?? [], null, 2)
  );
  const [criticRevisedText, setCriticRevisedText] = useState(
    critique.revised_layout_json ?? ""
  );
  const [criticValidation, setCriticValidation] = useState<string | null>(null);
  const [criticActionMessage, setCriticActionMessage] = useState<string | null>(null);
  const [criticActionError, setCriticActionError] = useState<string | null>(null);
  const [fixUndoStack, setFixUndoStack] = useState<StylistLayout[]>([]);
  const [ignoredIssues, setIgnoredIssues] = useState<Record<number, boolean>>({});
  const svgRef = useRef<HTMLDivElement>(null);
  
  // Drag state in refs to avoid re-render jitter
  const dragStateRef = useRef<{
    activeNodeId: string | null;
    startX: number;
    startY: number;
    nodeStartX: number;
    nodeStartY: number;
    pointerId: number | null;
  } | null>(null);
  
  const rafRef = useRef<number | null>(null);

  // Parse layout on mount and when layoutJson changes
  useEffect(() => {
    try {
      const parsed = JSON.parse(layoutJson) as StylistLayout;
      setLayout(parsed);
    } catch {
      // Invalid JSON, keep previous layout
    }
  }, [layoutJson]);

  useEffect(() => {
    setPngDataUrlState(pngDataUrl);
  }, [pngDataUrl]);

  useEffect(() => {
    if (criticOverrides) return;
    setCriticSeverity(critique.severity);
    setCriticIssuesText(JSON.stringify(critique.issues ?? [], null, 2));
    setCriticFixesText(JSON.stringify(critique.suggested_fixes ?? [], null, 2));
    setCriticRevisedText(critique.revised_layout_json ?? "");
  }, [critique, criticOverrides]);

  const effectiveCritique = criticOverrides ?? critique;

  const validateCriticDraft = useCallback(() => {
    let issuesParsed: unknown;
    let fixesParsed: unknown;
    try {
      issuesParsed = JSON.parse(criticIssuesText || "[]");
    } catch {
      return { ok: false, message: "Issues must be valid JSON array." };
    }
    try {
      fixesParsed = JSON.parse(criticFixesText || "[]");
    } catch {
      return { ok: false, message: "Suggested fixes must be valid JSON array." };
    }

    const criticCandidate = {
      severity: criticSeverity,
      issues: issuesParsed,
      suggested_fixes: fixesParsed,
      revised_layout_json: criticRevisedText ?? "",
    };

    const criticParse = safeParseCriticOutput(criticCandidate);
    if (!criticParse.success) {
      return { ok: false, message: "Critic JSON schema invalid." };
    }

    const revisedText = (criticRevisedText || "").trim();
    if (revisedText.length > 0 && !/^no changes needed\.?$/i.test(revisedText)) {
      try {
        const parsed = JSON.parse(revisedText);
        const layoutParse = safeParseStylistLayout(parsed);
        if (!layoutParse.success) {
          return { ok: false, message: "revised_layout_json is not a valid layout." };
        }
      } catch {
        return { ok: false, message: "revised_layout_json must be valid JSON." };
      }
    }

    return { ok: true, message: "Critic JSON valid.", data: criticCandidate };
  }, [criticIssuesText, criticFixesText, criticRevisedText, criticSeverity]);

  useEffect(() => {
    if (!editCritic) {
      setCriticValidation(null);
      return;
    }
    const result = validateCriticDraft();
    setCriticValidation(result.ok ? null : result.message);
  }, [editCritic, validateCriticDraft]);

  const revisedLayoutText = useMemo(() => {
    const raw = (effectiveCritique.revised_layout_json || "").trim();
    if (!raw) return "";
    if (/^no changes needed\.?$/i.test(raw)) return "";
    return raw;
  }, [effectiveCritique.revised_layout_json]);

  const topologyCheck = useMemo(() => {
    if (!layout || !revisedLayoutText) return { ok: false, reason: "No revised layout." };
    try {
      const parsed = JSON.parse(revisedLayoutText);
      const layoutParse = safeParseStylistLayout(parsed);
      if (!layoutParse.success) {
        return { ok: false, reason: "Revised layout invalid." };
      }
      return sameTopology(layout, layoutParse.data);
    } catch {
      return { ok: false, reason: "Revised layout invalid." };
    }
  }, [layout, revisedLayoutText]);

  const renderAndSetLayout = useCallback(
    async (nextLayout: StylistLayout) => {
      const nextJson = JSON.stringify(nextLayout, null, 2);
      setLayout(nextLayout);
      setLayoutJson(nextJson);
      onUpdateLayout?.(nextJson);
      const nextSvg = await renderSvgDeterministic(nextJson);
      setSvg(nextSvg);
      const nextPng = await svgStringToPngDataUrl(nextSvg);
      if (nextPng) setPngDataUrlState(nextPng);
      setEdited(true);
    },
    [onUpdateLayout]
  );

  // Validate that all nodes have positions (server-side responsibility)
  useEffect(() => {
    if (editMode && layout) {
      const missingPositions = layout.nodes.filter(
        (n) => !n.position && (n.x === undefined || n.y === undefined)
      );
      if (missingPositions.length > 0) {
        console.error("Missing node positions (server bug):", missingPositions.map((n) => n.id));
      }
    }
  }, [editMode, layout]);

  // Re-render SVG when layout changes (in edit mode)
  useEffect(() => {
    if (editMode && layout) {
      renderSvgDeterministic(JSON.stringify(layout)).then(setSvg);
    }
  }, [layout, editMode]);

  // Drag handlers using refs and pointer capture
  const handlePointerMove = useCallback((e: PointerEvent) => {
    if (!dragStateRef.current || !layout || !svgRef.current) return;

    const svgElement = svgRef.current.querySelector("svg") as SVGSVGElement | null;
    if (!svgElement) return;

    // Cancel any pending RAF
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }

    // Schedule update with RAF for smooth dragging
    rafRef.current = requestAnimationFrame(() => {
      if (!dragStateRef.current || !layout) return;

      const coords = clientToSvgCoords(e.clientX, e.clientY, svgElement);
      const { activeNodeId, nodeStartX, nodeStartY, startX, startY } = dragStateRef.current;

      // Calculate new position
      const deltaX = coords.x - startX;
      const deltaY = coords.y - startY;
      const newX = nodeStartX + deltaX;
      const newY = nodeStartY + deltaY;

      // Update layout
      const updatedNodes = layout.nodes.map((node) => {
        if (node.id === activeNodeId) {
          return {
            ...node,
            position: { x: Math.max(0, newX), y: Math.max(0, newY) },
            x: undefined,
            y: undefined,
          };
        }
        return node;
      });

      const updatedLayout: StylistLayout = {
        ...layout,
        nodes: updatedNodes,
      };

      setLayout(updatedLayout);
      const updatedJson = JSON.stringify(updatedLayout, null, 2);
      setLayoutJson(updatedJson);
      onUpdateLayout?.(updatedJson);
    });
  }, [layout, onUpdateLayout]);

  const handlePointerUp = useCallback((e: PointerEvent) => {
    const svgElement = svgRef.current?.querySelector("svg") as SVGSVGElement | null;
    if (svgElement && dragStateRef.current) {
      svgElement.releasePointerCapture(e.pointerId);
    }
    
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    
    dragStateRef.current = null;
  }, []);

  // Attach global pointer handlers when dragging
  useEffect(() => {
    if (dragStateRef.current) {
      document.addEventListener("pointermove", handlePointerMove, { passive: false });
      document.addEventListener("pointerup", handlePointerUp, { passive: false });
      return () => {
        document.removeEventListener("pointermove", handlePointerMove);
        document.removeEventListener("pointerup", handlePointerUp);
      };
    }
  }, [handlePointerMove, handlePointerUp]);

  const handleResetLayout = useCallback(async () => {
    if (!layout) return;
    // Remove positions and re-render
    const resetNodes = layout.nodes.map(({ position, x, y, ...node }) => node);
    const resetLayout: StylistLayout = {
      ...layout,
      nodes: resetNodes,
    };
    const resetJson = JSON.stringify(resetLayout, null, 2);
    setLayoutJson(resetJson);
    const newSvg = await renderSvgDeterministic(resetJson);
    setSvg(newSvg);
    setLayout(resetLayout);
    onUpdateLayout?.(resetJson);
  }, [layout, onUpdateLayout]);

  const handleExportJson = useCallback(() => {
    const blob = new Blob([layoutJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `paperbanana-${style.toLowerCase()}-layout.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [layoutJson, style]);

  const handleCopyJson = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(layoutJson);
      alert("Layout JSON copied to clipboard!");
    } catch (e) {
      alert("Failed to copy: " + (e instanceof Error ? e.message : String(e)));
    }
  }, [layoutJson]);

  const handleImportJson = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const result = safeParseStylistLayout(JSON.parse(text));
        if (!result.success) {
          alert(`Invalid layout JSON: ${result.error.message}`);
          return;
        }
        setLayoutJson(text);
        const newSvg = await renderSvgDeterministic(text);
        setSvg(newSvg);
        setLayout(result.data);
        onUpdateLayout?.(text);
      } catch (e) {
        alert("Failed to import: " + (e instanceof Error ? e.message : String(e)));
      }
    };
    input.click();
  }, [onUpdateLayout]);

  const handleSaveTemplate = useCallback(() => {
    if (!layout) return;
    const templateName = prompt("Template name:");
    if (!templateName) return;

    // Extract template structure (without node IDs, use slots)
    const template = {
      id: `template-${Date.now()}`,
      name: templateName,
      description: `Template from ${style} style`,
      canvas: layout.canvas,
      slots: layout.nodes.map((node, idx) => ({
        slotId: `slot-${idx}`,
        roleLabel: node.label,
      })),
      groups: layout.groups?.map((g) => ({
        ...g,
        slotIds: g.nodeIds.map((_, idx) => `slot-${idx}`),
      })),
      theme: layout.theme,
    };

    const templates = JSON.parse(
      localStorage.getItem("paperbanana-templates") || "[]"
    );
    templates.push(template);
    localStorage.setItem("paperbanana-templates", JSON.stringify(templates));
    alert(`Template "${templateName}" saved!`);
  }, [layout, style]);

  const getRevisedLayout = useCallback(() => {
    const revisedText = (effectiveCritique.revised_layout_json || "").trim();
    if (!revisedText) {
      return { error: "No revised layout available." };
    }
    try {
      const parsed = JSON.parse(revisedText);
      const layoutParse = safeParseStylistLayout(parsed);
      if (!layoutParse.success) {
        return { error: "Revised layout JSON does not match schema." };
      }
      return { layout: layoutParse.data };
    } catch {
      return { error: "Revised layout JSON is invalid." };
    }
  }, [effectiveCritique.revised_layout_json]);

  const handleApplyFullFix = useCallback(async () => {
    setCriticActionError(null);
    setCriticActionMessage(null);
    if (!layout) {
      setCriticActionError("Current layout unavailable.");
      return;
    }
    const result = getRevisedLayout();
    if ("error" in result) {
      setCriticActionError(result.error);
      return;
    }
    const revisedLayout = result.layout;
    const topology = sameTopology(layout, revisedLayout);
    if (lockLayout && !topology.ok) {
      setCriticActionError("Lock is ON: topology-changing fix is blocked.");
      return;
    }
    await renderAndSetLayout(revisedLayout);
    setCriticActionMessage("Applied ✓");
  }, [getRevisedLayout, layout, lockLayout, renderAndSetLayout]);

  const handleApplyVisualFix = useCallback(async () => {
    setCriticActionError(null);
    setCriticActionMessage(null);
    if (!layout) {
      setCriticActionError("Current layout unavailable.");
      return;
    }
    const result = getRevisedLayout();
    if ("error" in result) {
      setCriticActionError(result.error);
      return;
    }
    const revisedLayout = result.layout;
    const topology = sameTopology(layout, revisedLayout);
    if (!topology.ok) {
      setCriticActionError("Not a visual-only fix; use Full Fix.");
      return;
    }
    const patched = applyVisualOnlyPatch(layout, revisedLayout);
    await renderAndSetLayout(patched);
    setCriticActionMessage("Applied ✓");
  }, [getRevisedLayout, layout, renderAndSetLayout]);

  const handleApplyFixAndLock = useCallback(async () => {
    await handleApplyFullFix();
    setLockLayout(true);
  }, [handleApplyFullFix]);

  const handleValidateCritic = useCallback(() => {
    const result = validateCriticDraft();
    if (!result.ok) {
      setCriticValidation(result.message);
      return;
    }
    setCriticValidation(null);
    setCriticActionMessage("Critic JSON valid.");
  }, [validateCriticDraft]);

  const handleSaveCriticOverrides = useCallback(() => {
    const result = validateCriticDraft();
    if (!result.ok || !result.data) {
      setCriticValidation(result.message);
      return;
    }
    setCriticOverrides(result.data);
    setCriticValidation(null);
    setCriticActionMessage("Overrides saved.");
  }, [validateCriticDraft]);

  const handleResetCriticOverrides = useCallback(() => {
    setCriticOverrides(null);
    setCriticValidation(null);
    setCriticActionMessage("Overrides reset.");
  }, []);

  const handleApplySuggestedFix = useCallback(
    async (fix: SuggestedFixAction) => {
      if (!layout) return;
      if (
        lockLayout &&
        (fix.action_type === "remove_node" ||
          fix.action_type === "add_edge" ||
          fix.action_type === "remove_edge")
      ) {
        setCriticActionError("Lock is ON: topology-changing fix is blocked.");
        return;
      }
      setFixUndoStack((prev) => [layout, ...prev].slice(0, 10));
      const next = applySuggestedFix(layout, fix);
      await renderAndSetLayout(next);
      setCriticActionMessage("Applied ✓");
    },
    [layout, lockLayout, renderAndSetLayout]
  );

  const handleUndoFix = useCallback(async () => {
    const [prev, ...rest] = fixUndoStack;
    if (!prev) return;
    setFixUndoStack(rest);
    await renderAndSetLayout(prev);
  }, [fixUndoStack, renderAndSetLayout]);

  // Delegated drag handlers for SVG nodes (stable across re-renders)
  useEffect(() => {
    if (!editMode || !layout || !svgRef.current) return;

    const svgElement = svgRef.current.querySelector("svg") as SVGSVGElement | null;
    if (!svgElement) return;

    // Prevent browser scroll/selection during drag
    svgElement.style.touchAction = "none";
    svgElement.style.userSelect = "none";
    svgElement.style.cursor = "grab";

    const getNode = (id: string) => layout.nodes.find((n) => n.id === id);

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      const group = target?.closest?.("g[data-node-id]") as SVGGElement | null;
      if (!group) return;

      const nodeId = group.getAttribute("data-node-id");
      if (!nodeId) return;

      const node = getNode(nodeId);
      if (!node?.position && (node?.x === undefined || node?.y === undefined)) {
        console.error("Missing node positions (server bug):", nodeId);
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      svgElement.setPointerCapture(e.pointerId);
      svgElement.style.cursor = "grabbing";

      const coords = clientToSvgCoords(e.clientX, e.clientY, svgElement);
      dragStateRef.current = {
        activeNodeId: nodeId,
        startX: coords.x,
        startY: coords.y,
        nodeStartX: node?.position?.x ?? node?.x ?? 0,
        nodeStartY: node?.position?.y ?? node?.y ?? 0,
        pointerId: e.pointerId,
      };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragStateRef.current || !layout) return;
      e.preventDefault();

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }

      rafRef.current = requestAnimationFrame(() => {
        if (!dragStateRef.current) return;
        const { activeNodeId, startX, startY, nodeStartX, nodeStartY } =
          dragStateRef.current;

        const coords = clientToSvgCoords(e.clientX, e.clientY, svgElement);
        const dx = coords.x - startX;
        const dy = coords.y - startY;

        const updatedLayout: StylistLayout = {
          ...layout,
          nodes: layout.nodes.map((n) =>
            n.id === activeNodeId
              ? { ...n, position: { x: nodeStartX + dx, y: nodeStartY + dy } }
              : n
          ),
        };

        setLayout(updatedLayout);
        const updatedJson = JSON.stringify(updatedLayout, null, 2);
        setLayoutJson(updatedJson);
        onUpdateLayout?.(updatedJson);
      });
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragStateRef.current) return;
      e.preventDefault();

      try {
        svgElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      svgElement.style.cursor = "grab";

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      dragStateRef.current = null;
    };

    svgElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp, { passive: false });
    window.addEventListener("pointercancel", onPointerUp, { passive: false });

    return () => {
      svgElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove as EventListener);
      window.removeEventListener("pointerup", onPointerUp as EventListener);
      window.removeEventListener("pointercancel", onPointerUp as EventListener);
    };
  }, [editMode, layout, onUpdateLayout]);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-800">{style}</h2>
        <div className="flex gap-2">
          <label className="flex items-center gap-1 text-sm">
            <input
              type="checkbox"
              checked={editMode}
              onChange={(e) => setEditMode(e.target.checked)}
            />
            <span>Edit layout</span>
          </label>
          <label className="flex items-center gap-1 text-sm">
            <input
              type="checkbox"
              checked={lockLayout}
              onChange={(e) => setLockLayout(e.target.checked)}
            />
            <span>Lock layout</span>
          </label>
        </div>
      </div>
      <div className="mb-3 text-xs text-slate-500">
        Edit layout = drag nodes. Lock layout = keep positions on re-run.
      </div>

      <div className="mt-3 flex flex-wrap gap-4">
        <div style={{ minWidth: editMode ? `${canvasWidth}px` : "280px", maxWidth: editMode ? `${canvasWidth}px` : "100%" }}>
          {editMode && (
            <div className="mb-2 flex items-center gap-2">
              <label className="text-sm text-slate-600">
                Canvas width: {canvasWidth}px
              </label>
              <input
                type="range"
                min="600"
                max="1600"
                step="50"
                value={canvasWidth}
                onChange={(e) => setCanvasWidth(parseInt(e.target.value, 10))}
                className="flex-1"
              />
            </div>
          )}
          {!svg || !svg.includes("<svg") ? (
            <div className="rounded border-2 border-red-300 bg-red-50 p-4">
              <div className="font-semibold text-red-800">SVG render failed</div>
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setShowLayoutJson(!showLayoutJson)}
                  className="text-sm text-red-600 underline"
                >
                  {showLayoutJson ? "Hide" : "Show"} Layout JSON
                </button>
                {showLayoutJson && (
                  <div className="mt-2 rounded border border-red-200 bg-white p-2">
                    <pre className="max-h-48 overflow-auto text-xs">
                      {layoutJson}
                    </pre>
                    <button
                      type="button"
                      onClick={handleCopyJson}
                      className="mt-2 rounded border border-red-300 bg-red-100 px-2 py-1 text-xs hover:bg-red-200"
                    >
                      Copy JSON
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div
              ref={svgRef}
              className="rounded border-2 border-slate-300 bg-white p-2"
              style={{ 
                maxHeight: "500px", 
                overflow: "auto", 
                width: editMode ? `${canvasWidth}px` : "100%",
                minWidth: editMode ? `${canvasWidth}px` : "600px"
              }}
            >
              <div
                className="[&_svg]:max-h-[450px] [&_svg]:w-full [&_svg]:h-auto"
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            </div>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              const blob = new Blob([svg], { type: "image/svg+xml" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `paperbanana-${style.toLowerCase()}.svg`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
          >
            Export SVG
          </button>
          <button
            type="button"
            onClick={() => {
              if (!pngDataUrlState) return;
              const a = document.createElement("a");
              a.href = pngDataUrlState;
              a.download = `paperbanana-${style.toLowerCase()}.png`;
              a.click();
            }}
            disabled={!pngDataUrlState}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-50"
          >
            Export PNG
          </button>
          {editMode && (
            <>
              <button
                type="button"
                onClick={handleResetLayout}
                className="mt-2 rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm hover:bg-amber-100"
              >
                Reset Layout
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
              >
                Export JSON
              </button>
              <button
                type="button"
                onClick={handleCopyJson}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
              >
                Copy JSON
              </button>
              <button
                type="button"
                onClick={handleImportJson}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
              >
                Import JSON
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleSaveTemplate}
            className="mt-2 rounded border border-blue-300 bg-blue-50 px-3 py-1.5 text-sm hover:bg-blue-100"
          >
            Save Template
          </button>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <details className="rounded border border-slate-100 bg-slate-50 p-3 text-sm">
          <summary className="cursor-pointer list-none">
            <div className="flex items-center justify-between">
              <div>
                <strong className="text-slate-700">Quality checks</strong>{" "}
                <span
                  className={
                    effectiveCritique.severity === "critical"
                      ? "text-red-600"
                      : effectiveCritique.severity === "minor"
                        ? "text-amber-600"
                        : "text-slate-600"
                  }
                >
                  ({effectiveCritique.severity})
                </span>
                <span className="ml-2 text-xs text-slate-500">
                  {effectiveCritique.issues?.length ?? 0} issues
                </span>
              </div>
              <div className="text-xs text-slate-500">Click to expand</div>
            </div>
          </summary>

          <div className="mt-2 text-xs text-slate-500">
            These checks review clarity and layout. Fixes are optional and safe.
          </div>

          {effectiveCritique.issues?.length > 0 && (
            <ul className="mt-2 list-inside list-disc text-slate-600">
              {effectiveCritique.issues.map((i, idx) => (
                <li key={idx}>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={!ignoredIssues[idx]}
                      onChange={() =>
                        setIgnoredIssues((prev) => ({
                          ...prev,
                          [idx]: !prev[idx],
                        }))
                      }
                    />
                    <span>
                      [{i.type}] {i.description}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {effectiveCritique.suggested_fixes?.length > 0 && (
            <ul className="mt-1 list-inside list-disc text-slate-600">
              {effectiveCritique.suggested_fixes.map((f, idx) => (
                <li key={idx}>{f}</li>
              ))}
            </ul>
          )}
          {effectiveCritique.suggested_fix_actions &&
            effectiveCritique.suggested_fix_actions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {effectiveCritique.suggested_fix_actions.map((fix) => (
                  <button
                    key={fix.id}
                    type="button"
                    onClick={() => handleApplySuggestedFix(fix)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50"
                  >
                    {fix.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleUndoFix}
                  disabled={fixUndoStack.length === 0}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50 disabled:opacity-50"
                >
                  Undo
                </button>
              </div>
            )}

          <div className="mt-2">
            <label className="flex items-center gap-1 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={editCritic}
                onChange={(e) => setEditCritic(e.target.checked)}
              />
              Advanced: edit checks JSON
            </label>
          </div>

          {editCritic && (
            <div className="mt-3 space-y-2 rounded border border-slate-200 bg-white p-2">
              <label className="block text-xs text-slate-600">
                Severity
                <select
                  className="ml-2 rounded border border-slate-300 px-2 py-1 text-xs"
                  value={criticSeverity}
                  onChange={(e) =>
                    setCriticSeverity(e.target.value as Critique["severity"])
                  }
                >
                  <option value="none">none</option>
                  <option value="minor">minor</option>
                  <option value="critical">critical</option>
                </select>
              </label>
              <label className="block text-xs text-slate-600">
                Issues (JSON array)
                <textarea
                  className="mt-1 w-full rounded border border-slate-300 p-2 font-mono text-xs"
                  rows={4}
                  value={criticIssuesText}
                  onChange={(e) => setCriticIssuesText(e.target.value)}
                />
              </label>
              <label className="block text-xs text-slate-600">
                Suggested fixes (JSON array)
                <textarea
                  className="mt-1 w-full rounded border border-slate-300 p-2 font-mono text-xs"
                  rows={3}
                  value={criticFixesText}
                  onChange={(e) => setCriticFixesText(e.target.value)}
                />
              </label>
              <label className="block text-xs text-slate-600">
                revised_layout_json (raw JSON)
                <textarea
                  className="mt-1 w-full rounded border border-slate-300 p-2 font-mono text-xs"
                  rows={6}
                  value={criticRevisedText}
                  onChange={(e) => setCriticRevisedText(e.target.value)}
                />
              </label>
              {criticValidation && (
                <div className="text-xs text-red-600">{criticValidation}</div>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleValidateCritic}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50"
                >
                  Validate Critic JSON
                </button>
                <button
                  type="button"
                  onClick={handleSaveCriticOverrides}
                  className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs hover:bg-emerald-100"
                >
                  Save Critic Overrides
                </button>
                <button
                  type="button"
                  onClick={handleResetCriticOverrides}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50"
                >
                  Reset Critic Overrides
                </button>
              </div>
            </div>
          )}

          <div className="mt-3 rounded border border-slate-200 bg-white p-2 text-xs">
            <div className="font-semibold text-slate-700">
              Fix issues ({effectiveCritique.issues?.length ?? 0})
            </div>
            {revisedLayoutText ? (
              <div className="text-emerald-700">Fix available</div>
            ) : (
              <div className="text-slate-500">No fix available</div>
            )}
            {criticActionMessage && (
              <div className="text-emerald-700">{criticActionMessage}</div>
            )}
            {criticActionError && (
              <div className="text-red-600">{criticActionError}</div>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleApplyFullFix}
                disabled={
                  !revisedLayoutText ||
                  !!criticValidation ||
                  (lockLayout && !topologyCheck.ok)
                }
                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50 disabled:opacity-50"
              >
                Apply Critic Fix (Full)
              </button>
              <button
                type="button"
                onClick={handleApplyVisualFix}
                disabled={!revisedLayoutText || !!criticValidation}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50 disabled:opacity-50"
              >
                Apply Visual-Only Fix (Safe)
              </button>
              <button
                type="button"
                onClick={handleApplyFixAndLock}
                disabled={
                  !revisedLayoutText ||
                  !!criticValidation ||
                  (lockLayout && !topologyCheck.ok)
                }
                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50 disabled:opacity-50"
              >
                Apply Fix & Lock
              </button>
            </div>
            {lockLayout && (
              <div className="mt-1 text-amber-700">
                Lock is ON: topology-changing fixes are blocked.
              </div>
            )}
          </div>
        </details>

        {layout && (
          <div className="rounded border border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => setShowDebug(!showDebug)}
              className="w-full px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              {showDebug ? "▼" : "▶"} Debug (advanced)
            </button>
            {showDebug && (
              <div className="border-t border-slate-200 p-3 text-xs">
                <div className="font-semibold text-slate-600">Node IDs:</div>
                <ul className="mt-1 list-inside list-disc text-slate-500">
                  {layout.nodes.map((node) => (
                    <li key={node.id}>
                      <code className="text-slate-700">{node.id}</code>: {node.label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
