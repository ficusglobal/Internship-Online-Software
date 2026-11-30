import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import "../../styles/detail-pills.css";

export interface DetailPillProps {
  label: string;
  value?: ReactNode;
  // Spans the whole row (long values such as an address)
  wide?: boolean;
}

// One student detail in one pill: a small label above its value. A missing value shows a dash so the
// layout does not shift between students.
export function DetailPill({ label, value, wide }: DetailPillProps) {
  const empty = value === undefined || value === null || value === false || value === "";
  return (
    <div className={cn("detail-pill", wide && "is-wide", empty && "is-empty")}>
      <dt>{label}</dt>
      <dd>{empty ? "—" : value}</dd>
    </div>
  );
}

// A grid of pills. `columns` is the most columns used on a wide screen; it collapses to one on a phone.
export function DetailPills({ items, columns = 2, className, label }: { items: DetailPillProps[]; columns?: 1 | 2 | 3; className?: string; label?: string }) {
  return (
    <dl className={cn("detail-pills", `cols-${columns}`, className)} aria-label={label}>
      {items.map((item) => (
        <DetailPill key={item.label} {...item} />
      ))}
    </dl>
  );
}
