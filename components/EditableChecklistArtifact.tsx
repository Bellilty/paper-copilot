"use client";

interface EditableChecklistArtifactProps {
  artifact: { payload: Record<string, unknown> };
  onUpdate: (payload: { items: string[] }) => void;
  onUndo?: () => void;
  canUndo?: boolean;
}

export function EditableChecklistArtifact({
  artifact,
  onUpdate,
  onUndo,
  canUndo,
}: EditableChecklistArtifactProps) {
  const items = (artifact.payload.items as string[]) ?? [];

  const updateItem = (idx: number, value: string) => {
    const next = items.map((item, i) => (i === idx ? value : item));
    onUpdate({ items: next });
  };

  return (
    <div className="rounded border border-slate-200 bg-white p-2 text-xs">
      <div className="flex flex-wrap gap-2 pb-2">
        <button
          type="button"
          onClick={() => onUpdate({ items: [...items, "<item>"] })}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50"
        >
          Add Item
        </button>
        <button
          type="button"
          onClick={() => onUpdate({ items: items.slice(0, -1) })}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50"
        >
          Remove Item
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
        {items.map((item, idx) => (
          <input
            key={idx}
            value={item}
            onChange={(e) => updateItem(idx, e.target.value)}
            className="w-full rounded border border-slate-300 p-1 text-xs"
          />
        ))}
      </div>
    </div>
  );
}
