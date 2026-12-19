import { useMemo, useState } from "react";

const SOURCE_LABEL: Record<string, string> = { MANUAL: "Super admin", IMPORT: "Class list" };
export const sourceLabel = (source?: string) => (source ? SOURCE_LABEL[source] ?? source : "—");

// A checkbox whose whole table cell can be clicked
export function RowCheckbox({ checked, disabled, label, onChange }: { checked: boolean; disabled?: boolean; label: string; onChange: () => void }) {
  return (
    <label className="att-check" title={disabled ? "Approved attendance is locked" : undefined}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={onChange} aria-label={label} />
    </label>
  );
}

// A set of chosen rows. It empties when `scope` (the batch, date …) changes.
export function useSelection(scope: string) {
  const [state, setState] = useState<{ scope: string; ids: Set<string> }>({ scope, ids: new Set() });
  const ids = useMemo(() => (state.scope === scope ? state.ids : new Set<string>()), [state, scope]);
  const set = (next: Iterable<string>) => setState({ scope, ids: new Set(next) });
  return {
    ids,
    set,
    clear: () => set([]),
    toggle: (id: string) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      set(next);
    },
    // Ticks all of `page`, or unticks them when all are ticked
    togglePage: (page: string[]) => {
      const next = new Set(ids);
      const all = page.every((id) => next.has(id));
      page.forEach((id) => (all ? next.delete(id) : next.add(id)));
      set(next);
    },
  };
}
