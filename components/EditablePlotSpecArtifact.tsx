"use client";

interface PlotSpec {
  title: string;
  xAxis: { label: string; scale: "linear" | "log" };
  yAxis: { label: string; scale: "linear" | "log" };
  series: Array<{ label: string; data: string }>;
  notes?: string;
}

interface EditablePlotSpecArtifactProps {
  artifact: { payload: Record<string, unknown> };
  onUpdate: (payload: { plotSpec: PlotSpec; svgSkeleton: string }) => void;
  onUndo?: () => void;
  canUndo?: boolean;
}

function svgSkeletonFromSpec(spec: PlotSpec): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400">
  <rect x="50" y="50" width="500" height="300" fill="white" stroke="#000"/>
  <text x="300" y="30" text-anchor="middle">${spec.title}</text>
  <text x="300" y="380" text-anchor="middle">${spec.xAxis.label}</text>
  <text x="20" y="200" text-anchor="middle" transform="rotate(-90 20 200)">${spec.yAxis.label}</text>
  </svg>`;
}

export function EditablePlotSpecArtifact({
  artifact,
  onUpdate,
  onUndo,
  canUndo,
}: EditablePlotSpecArtifactProps) {
  const plotSpec = (artifact.payload.plotSpec as PlotSpec) ?? {
    title: "",
    xAxis: { label: "", scale: "linear" },
    yAxis: { label: "", scale: "linear" },
    series: [{ label: "", data: "" }],
    notes: "",
  };

  const updateSpec = (next: PlotSpec) => {
    onUpdate({ plotSpec: next, svgSkeleton: svgSkeletonFromSpec(next) });
  };

  return (
    <div className="rounded border border-slate-200 bg-white p-2 text-xs">
      <div className="flex flex-wrap gap-2 pb-2">
        <button
          type="button"
          onClick={() => updateSpec({ ...plotSpec, series: [...plotSpec.series, { label: "", data: "" }] })}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50"
        >
          Add Series
        </button>
        <button
          type="button"
          onClick={() => updateSpec({ ...plotSpec, series: plotSpec.series.slice(0, -1) })}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50"
        >
          Remove Series
        </button>
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50 disabled:opacity-50"
        >
          Undo
        </button>
      </div>
      <div className="space-y-2">
        <label className="block">
          Title
          <input
            className="mt-1 w-full rounded border border-slate-300 p-1 text-xs"
            value={plotSpec.title}
            onChange={(e) => updateSpec({ ...plotSpec, title: e.target.value })}
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            X-axis label
            <input
              className="mt-1 w-full rounded border border-slate-300 p-1 text-xs"
              value={plotSpec.xAxis.label}
              onChange={(e) =>
                updateSpec({ ...plotSpec, xAxis: { ...plotSpec.xAxis, label: e.target.value } })
              }
            />
          </label>
          <label className="block">
            X-axis scale
            <select
              className="mt-1 w-full rounded border border-slate-300 p-1 text-xs"
              value={plotSpec.xAxis.scale}
              onChange={(e) =>
                updateSpec({ ...plotSpec, xAxis: { ...plotSpec.xAxis, scale: e.target.value as "linear" | "log" } })
              }
            >
              <option value="linear">linear</option>
              <option value="log">log</option>
            </select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            Y-axis label
            <input
              className="mt-1 w-full rounded border border-slate-300 p-1 text-xs"
              value={plotSpec.yAxis.label}
              onChange={(e) =>
                updateSpec({ ...plotSpec, yAxis: { ...plotSpec.yAxis, label: e.target.value } })
              }
            />
          </label>
          <label className="block">
            Y-axis scale
            <select
              className="mt-1 w-full rounded border border-slate-300 p-1 text-xs"
              value={plotSpec.yAxis.scale}
              onChange={(e) =>
                updateSpec({ ...plotSpec, yAxis: { ...plotSpec.yAxis, scale: e.target.value as "linear" | "log" } })
              }
            >
              <option value="linear">linear</option>
              <option value="log">log</option>
            </select>
          </label>
        </div>
        <div className="space-y-1">
          {plotSpec.series.map((s, idx) => (
            <div key={idx} className="rounded border border-slate-200 p-2">
              <label className="block">
                Series label
                <input
                  className="mt-1 w-full rounded border border-slate-300 p-1 text-xs"
                  value={s.label}
                  onChange={(e) => {
                    const next = plotSpec.series.map((series, j) =>
                      j === idx ? { ...series, label: e.target.value } : series
                    );
                    updateSpec({ ...plotSpec, series: next });
                  }}
                />
              </label>
              <label className="block">
                Data (text/placeholder)
                <input
                  className="mt-1 w-full rounded border border-slate-300 p-1 text-xs"
                  value={s.data}
                  onChange={(e) => {
                    const next = plotSpec.series.map((series, j) =>
                      j === idx ? { ...series, data: e.target.value } : series
                    );
                    updateSpec({ ...plotSpec, series: next });
                  }}
                />
              </label>
            </div>
          ))}
        </div>
        <label className="block">
          Notes
          <textarea
            className="mt-1 w-full rounded border border-slate-300 p-1 text-xs"
            rows={3}
            value={plotSpec.notes ?? ""}
            onChange={(e) => updateSpec({ ...plotSpec, notes: e.target.value })}
          />
        </label>
      </div>
    </div>
  );
}
