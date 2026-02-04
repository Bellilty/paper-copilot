"use client";

import { useMemo } from "react";

interface EditableTableArtifactProps {
  artifact: {
    payload: Record<string, unknown>;
  };
  onUpdate: (payload: { columns: string[]; rows: string[][]; csv: string }) => void;
  onUndo?: () => void;
  canUndo?: boolean;
}

function toCsv(columns: string[], rows: string[][]): string {
  const lines = [columns.join(",")];
  for (const row of rows) lines.push(row.join(","));
  return lines.join("\n");
}

export function EditableTableArtifact({
  artifact,
  onUpdate,
  onUndo,
  canUndo,
}: EditableTableArtifactProps) {
  const columns = (artifact.payload.columns as string[]) ?? [];
  const rows = (artifact.payload.rows as string[][]) ?? [];

  const csv = useMemo(() => toCsv(columns, rows), [columns, rows]);

  const updateCell = (r: number, c: number, value: string) => {
    const nextRows = rows.map((row, idx) =>
      idx === r ? row.map((cell, j) => (j === c ? value : cell)) : row
    );
    onUpdate({ columns, rows: nextRows, csv: toCsv(columns, nextRows) });
  };

  const addRow = () => {
    const nextRows = [...rows, columns.map(() => "<value>")];
    onUpdate({ columns, rows: nextRows, csv: toCsv(columns, nextRows) });
  };

  const addColumn = () => {
    const nextCols = [...columns, "<column>"];
    const nextRows = rows.map((row) => [...row, "<value>"]);
    onUpdate({ columns: nextCols, rows: nextRows, csv: toCsv(nextCols, nextRows) });
  };

  const deleteRow = () => {
    if (rows.length === 0) return;
    const nextRows = rows.slice(0, -1);
    onUpdate({ columns, rows: nextRows, csv: toCsv(columns, nextRows) });
  };

  const deleteColumn = () => {
    if (columns.length === 0) return;
    const nextCols = columns.slice(0, -1);
    const nextRows = rows.map((row) => row.slice(0, -1));
    onUpdate({ columns: nextCols, rows: nextRows, csv: toCsv(nextCols, nextRows) });
  };

  return (
    <div className="rounded border border-slate-200 bg-white p-2 text-xs">
      <div className="flex flex-wrap gap-2 pb-2">
        <button
          type="button"
          onClick={addRow}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50"
        >
          Add Row
        </button>
        <button
          type="button"
          onClick={addColumn}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50"
        >
          Add Column
        </button>
        <button
          type="button"
          onClick={deleteRow}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50"
        >
          Delete Row
        </button>
        <button
          type="button"
          onClick={deleteColumn}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50"
        >
          Delete Column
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
      <div className="overflow-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {columns.map((c, idx) => (
                <th key={idx} className="border border-slate-200 p-1 text-left">
                  <input
                    value={c}
                    onChange={(e) => {
                      const nextCols = columns.map((col, j) =>
                        j === idx ? e.target.value : col
                      );
                      onUpdate({
                        columns: nextCols,
                        rows,
                        csv: toCsv(nextCols, rows),
                      });
                    }}
                    className="w-full rounded border border-slate-300 p-1 text-xs"
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="border border-slate-200 p-1">
                    <input
                      value={cell}
                      onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                      className="w-full rounded border border-slate-300 p-1 text-xs"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2">
        <div className="font-semibold text-slate-600">CSV</div>
        <pre className="mt-1 max-h-32 overflow-auto rounded border border-slate-200 bg-slate-50 p-2 text-[10px]">
          {csv}
        </pre>
      </div>
    </div>
  );
}
