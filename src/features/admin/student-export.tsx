import { Download, FileSpreadsheet, FileText, Loader2, X } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { fetchAllStudents, fileSlug, saveStudentsPdf, saveStudentsXlsx, type ExportFormat } from "../../lib/student-export";
import type { StudentFilters, StudentPage } from "../../lib/student-page";
import { useAsync } from "../../lib/use-async";
import { DropdownSelector } from "../../shared/components/dropdown-selector";
import { toast } from "../../shared/components/toast";
import { DateTimeField } from "../../shared/components/date-time-field";
import { describeError, optionalNumber, optionsOf, todayIso } from "./admin-ui";
import type { FilterSource } from "./student-list-panel";
import "../../styles/student-export.css";

// "Export" above a student list: a popover with the export filters, then every matching student is read with
// the same list request as the table (500 at a time) and saved as an Excel (.xlsx) or PDF file.
//   scope "university": university and college are required, the registration date range is optional (admin list).
//   scope "dates":      only the date range (a cyber cafe's own list, or one cafe's students in the admin panel).

interface ExportStart {
  university?: string;
  college?: string;
  from?: string;
  to?: string;
}

interface StudentExportProps {
  scope: "university" | "dates";
  fetchPage: (filters: StudentFilters) => Promise<StudentPage>;
  // Merged into every request (e.g. the cafe of the admin's cafe view)
  fixed?: StudentFilters;
  source: FilterSource;
  // The table's current filters fill the popover when it opens
  start?: ExportStart;
  // Start of the file name and the PDF title
  title?: string;
}

const PANEL_WIDTH = 360;

// Dates are YYYY-MM-DD in local time
const isoDay = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const daysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return isoDay(date);
};
const PRESETS = [
  { label: "Last 7 days", range: () => [daysAgo(6), todayIso()] },
  { label: "Last 30 days", range: () => [daysAgo(29), todayIso()] },
  { label: "This month", range: () => [`${todayIso().slice(0, 8)}01`, todayIso()] },
] as const;

const showDay = (iso: string) => iso.split("-").reverse().join("-");

export function StudentExportButton({ scope, fetchPage, fixed, source, start = {}, title = "Students" }: StudentExportProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  // The choices of the last export on this page open the next one; until then the table's filters do
  const remembered = useRef<ExportStart | null>(null);
  return (
    <div className="student-export">
      <button ref={button} type="button" className="button button-outline student-export-trigger" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Download size={16} /> Export
      </button>
      {/* Mounted only while open, so each opening starts from the table's current filters */}
      {open && (
        <ExportPanel
          scope={scope}
          fetchPage={fetchPage}
          fixed={fixed}
          source={source}
          start={remembered.current ?? start}
          title={title}
          anchor={button}
          onExported={(choice) => (remembered.current = choice)}
          onClose={() => {
            setOpen(false);
            button.current?.focus();
          }}
        />
      )}
    </div>
  );
}

interface ExportPanelProps extends Required<Pick<StudentExportProps, "scope" | "fetchPage" | "source" | "start" | "title">> {
  fixed?: StudentFilters;
  anchor: React.RefObject<HTMLButtonElement>;
  onClose: () => void;
  onExported: (choice: ExportStart) => void;
}

function ExportPanel({ scope, fetchPage, fixed, source, start, title, anchor, onClose, onExported }: ExportPanelProps) {
  const headingId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [university, setUniversity] = useState(scope === "university" ? start.university ?? "" : "");
  const [college, setCollege] = useState(scope === "university" ? start.college ?? "" : "");
  const [from, setFrom] = useState(start.from ?? "");
  const [to, setTo] = useState(start.to ?? "");
  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState<{ loaded: number; total?: number } | null>(null);
  const busy = progress !== null;
  const abort = useRef<AbortController | null>(null);
  const [placement, setPlacement] = useState<CSSProperties>({ visibility: "hidden" });

  const sourceRef = useRef(source);
  sourceRef.current = source;
  const universities = useAsync(() => (scope === "university" ? sourceRef.current.universities() : Promise.resolve([])), [scope]);
  const colleges = useAsync(() => (scope === "university" && university ? sourceRef.current.colleges(Number(university)) : Promise.resolve([])), [scope, university]);

  // A fixed layer under the button (right edges lined up), kept inside the window. It opens upwards when it does
  // not fit below and there is more room above; when it fits neither way it scrolls inside.
  const place = useCallback(() => {
    const box = anchor.current?.getBoundingClientRect();
    if (!box) return;
    // Phones: a sheet along the bottom of the screen
    if (window.innerWidth < 560) {
      setPlacement({ left: 8, bottom: 8, width: window.innerWidth - 16, maxHeight: window.innerHeight - 24 });
      return;
    }
    const width = Math.min(PANEL_WIDTH, window.innerWidth - 16);
    const left = Math.min(Math.max(8, box.right - width), window.innerWidth - width - 8);
    const needed = panel.current?.scrollHeight ?? 480;
    const below = window.innerHeight - box.bottom - 20;
    const above = box.top - 20;
    if (needed > below && above > below) {
      setPlacement({ bottom: window.innerHeight - box.top + 8, left, width, maxHeight: above });
    } else {
      setPlacement({ top: box.bottom + 8, left, width, maxHeight: Math.max(200, below) });
    }
  }, [anchor]);

  useLayoutEffect(() => {
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [place]);

  // Escape or a click outside closes it (not while a file is being made); the trigger toggles it itself
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (busyRef.current || panel.current?.contains(target) || anchor.current?.contains(target)) return;
      closeRef.current();
    };
    const escape = (event: KeyboardEvent) => {
      // An open dropdown inside handles its own Escape first
      if (event.key === "Escape" && !busyRef.current && !panel.current?.querySelector(".dropdown-menu")) closeRef.current();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    panel.current?.querySelector<HTMLElement>("button, input")?.focus();
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      abort.current?.abort();
    };
  }, [anchor]);

  const clearError = (key: string) => setErrors(({ [key]: _, ...rest }) => rest);
  const universityName = (universities.data ?? []).find((item) => String(item.id) === university)?.name;
  const collegeName = (colleges.data ?? []).find((item) => String(item.id) === college)?.name;

  const run = async () => {
    const next: Record<string, string> = {};
    if (scope === "university" && !university) next.university = "Choose a university";
    if (scope === "university" && !college) next.college = "Choose a college";
    if (from && to && to < from) next.to = "The To date cannot be before the From date";
    if (from > todayIso()) next.from = "The From date cannot be in the future";
    setErrors(next);
    setMessage("");
    if (Object.keys(next).length > 0) return;

    const filters: StudentFilters = {
      ...fixed,
      universityId: optionalNumber(university),
      collegeId: optionalNumber(college),
      fromDate: from || undefined,
      toDate: to || undefined,
    };
    abort.current = new AbortController();
    setProgress({ loaded: 0 });
    try {
      const rows = await fetchAllStudents(fetchPage, filters, (loaded, total) => setProgress({ loaded, total }), abort.current.signal);
      if (rows.length === 0) {
        // Red toast; the popover stays open so the filters can be changed
        toast.error("No students found for these filters. Nothing was exported.");
        return;
      }
      const range = from || to ? `${from ? showDay(from) : "start"} to ${to ? showDay(to) : "today"}` : "";
      // e.g. students-CM-College-01-12-2026-to-10-12-2026.xlsx, Students-of-Ravi-Cyber-Point.xlsx
      const name = fileSlug([scope === "university" ? `students ${collegeName ?? ""}` : title, range].filter(Boolean).join(" "));
      if (format === "xlsx") saveStudentsXlsx(rows, name);
      else
        await saveStudentsPdf(rows, name, title, [
          ...(universityName ? [`University: ${universityName}`] : []),
          ...(collegeName ? [`College: ${collegeName}`] : []),
          `Registered: ${range || "all dates"}`,
        ]);
      onExported({ university, college, from, to });
      toast.success(`Exported ${rows.length} student${rows.length === 1 ? "" : "s"} to ${format === "xlsx" ? "Excel" : "PDF"}.`);
      onClose();
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setMessage(`Couldn't export: ${describeError(err).message}`);
    } finally {
      abort.current = null;
      setProgress(null);
    }
  };

  const optionsError = universities.error || colleges.error;

  return (
    <div ref={panel} className="student-export-panel" role="dialog" aria-modal="false" aria-labelledby={headingId} style={placement}>
      <header>
        <div>
          <h3 id={headingId}>Export students</h3>
          <p>{scope === "university" ? "Choose a university and college. The date range is optional." : `${fixed?.cyberCafeId ? "All students of this cyber cafe" : "All your students"}, or only those registered between two dates.`}</p>
        </div>
        <button type="button" className="student-export-close" aria-label="Close" onClick={onClose} disabled={busy}>
          <X size={16} />
        </button>
      </header>

      {optionsError && (
        <p className="student-export-alert" role="alert">
          Couldn't load the lists: {optionsError}{" "}
          <button type="button" className="admin-link" onClick={() => (universities.error ? universities.reload() : colleges.reload())}>
            Try again
          </button>
        </p>
      )}

      {scope === "university" && (
        <>
          <label className="student-export-field">
            <span>University <em aria-hidden="true">*</em></span>
            <DropdownSelector
              ariaLabel="University (required)"
              value={university}
              disabled={busy}
              placeholder={universities.loading ? "Loading…" : "Select university"}
              options={optionsOf(universities.data ?? [], (item) => item.name)}
              onValueChange={(value) => {
                setUniversity(value);
                setCollege("");
                clearError("university");
              }}
            />
            {errors.university && <small className="student-export-error">{errors.university}</small>}
          </label>
          <label className="student-export-field">
            <span>College <em aria-hidden="true">*</em></span>
            <DropdownSelector
              ariaLabel="College (required)"
              value={college}
              disabled={busy || !university}
              placeholder={!university ? "Choose a university first" : colleges.loading ? "Loading…" : "Select college"}
              options={optionsOf(colleges.data ?? [], (item) => item.name)}
              onValueChange={(value) => {
                setCollege(value);
                clearError("college");
              }}
            />
            {errors.college && <small className="student-export-error">{errors.college}</small>}
          </label>
        </>
      )}

      <fieldset className="student-export-dates" disabled={busy}>
        <legend>
          Registration date <span>(optional)</span>
        </legend>
        <div className="student-export-presets">
          {PRESETS.map((preset) => {
            const [presetFrom, presetTo] = preset.range();
            const chosen = from === presetFrom && to === presetTo;
            return (
              <button
                key={preset.label}
                type="button"
                className={chosen ? "is-chosen" : ""}
                aria-pressed={chosen}
                onClick={() => {
                  setFrom(presetFrom);
                  setTo(presetTo);
                  clearError("from");
                  clearError("to");
                }}
              >
                {preset.label}
              </button>
            );
          })}
          <button
            type="button"
            className={!from && !to ? "is-chosen" : ""}
            aria-pressed={!from && !to}
            onClick={() => {
              setFrom("");
              setTo("");
              clearError("from");
              clearError("to");
            }}
          >
            All dates
          </button>
        </div>
        <div className="student-export-range">
          <label>
            From
            <DateTimeField max={to || todayIso()} value={from} onValueChange={(value) => { setFrom(value); clearError("from"); clearError("to"); }} />
          </label>
          <label>
            To
            <DateTimeField min={from || undefined} max="9999-12-31" value={to} onValueChange={(value) => { setTo(value); clearError("to"); }} />
          </label>
        </div>
        {(errors.from || errors.to) && <small className="student-export-error">{errors.from || errors.to}</small>}
      </fieldset>

      <fieldset className="student-export-format" disabled={busy}>
        <legend>File type</legend>
        <div>
          <label className={format === "xlsx" ? "is-chosen" : ""}>
            <input type="radio" name={`${headingId}-format`} checked={format === "xlsx"} onChange={() => setFormat("xlsx")} />
            <FileSpreadsheet size={18} aria-hidden="true" />
            <span>
              <strong>Excel</strong>
              <small>Every detail, .xlsx</small>
            </span>
          </label>
          <label className={format === "pdf" ? "is-chosen" : ""}>
            <input type="radio" name={`${headingId}-format`} checked={format === "pdf"} onChange={() => setFormat("pdf")} />
            <FileText size={18} aria-hidden="true" />
            <span>
              <strong>PDF</strong>
              <small>Main details, to print</small>
            </span>
          </label>
        </div>
      </fieldset>

      {message && (
        <p className="student-export-alert" role="alert">
          {message}
        </p>
      )}

      <footer>
        {busy ? (
          <>
            <span className="student-export-progress" role="status">
              <Loader2 size={16} className="student-export-spin" aria-hidden="true" />
              Reading students… {progress.loaded}
              {progress.total !== undefined ? ` of ${progress.total}` : ""}
            </span>
            <button type="button" className="button button-outline" onClick={() => abort.current?.abort()}>
              Cancel
            </button>
          </>
        ) : (
          <>
            <button type="button" className="button button-outline" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="button" onClick={() => void run()}>
              <Download size={16} /> Export {format === "xlsx" ? "Excel" : "PDF"}
            </button>
          </>
        )}
      </footer>
    </div>
  );
}
