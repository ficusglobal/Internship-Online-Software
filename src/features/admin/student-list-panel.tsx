import { useEffect, useRef, useState, type ReactNode } from "react";
import { adminApi } from "../../lib/admin-api";
import { masterDataApi } from "../../lib/auth-api";
import { type AdminStudentRow, type StudentFilters, type StudentPage } from "../../lib/student-page";
import { useAsync } from "../../lib/use-async";
import { useUrlPaging, useUrlSearch, useUrlState } from "../../lib/use-url-state";
import { DropdownSelector } from "../../shared/components/dropdown-selector";
import { ErrorState } from "../../shared/components/error-state";
import { Pagination } from "../../shared/components/pagination";
import { DateTimeField } from "../../shared/components/date-time-field";
import { describeError, EmptyState, FormAlert, optionalNumber, optionsOf, Panel, SearchInput } from "./admin-ui";
import { COURSE_LABEL } from "../../constants/labels";
import { StudentTable, StudentTableSkeleton } from "./student-table";
import { StudentExportButton } from "./student-export";

interface Option {
  id: number;
  name: string;
}

// Where the filter dropdowns get their choices. The admin reads /admin/master (includes inactive records);
// a cyber cafe has no admin access, so it reads the public lists.
export interface FilterSource {
  universities: () => Promise<Option[]>;
  colleges: (universityId?: number) => Promise<Option[]>;
  courses: () => Promise<Option[]>;
  batches: (courseId?: number) => Promise<Option[]>;
}

// The date-range filter is checked here first; the backend answers 400 for it
const BAD_RANGE = "The To date cannot be before the From date.";

const NO_FILTERS = { status: "", university: "", college: "", course: "", batch: "", subject: "", from: "", to: "", registeredBy: "" };

export const adminFilterSource: FilterSource = {
  universities: () => adminApi.universities(),
  colleges: (universityId) => adminApi.colleges({ universityId }),
  courses: () => adminApi.courses(),
  batches: async (courseId) => (await adminApi.batches(courseId)).map((batch) => ({ id: batch.id, name: batch.course?.name ? `${batch.batchName} · ${batch.course.name}` : batch.batchName })),
};

// The public college list needs a university and a district, so every combination is read (cached for 5 minutes)
export const publicFilterSource: FilterSource = {
  universities: () => masterDataApi.universities(),
  colleges: async (universityId) => {
    const [universities, districts] = await Promise.all([masterDataApi.universities(), masterDataApi.districts()]);
    const chosen = universities.filter((university) => universityId === undefined || university.id === universityId);
    const lists = await Promise.all(chosen.flatMap((university) => districts.map((district) => masterDataApi.colleges(university.id, district.id).catch(() => []))));
    const seen = new Map<number, Option>();
    lists.flat().forEach((college) => seen.set(college.id, { id: college.id, name: college.name }));
    return [...seen.values()];
  },
  courses: () => masterDataApi.courses(),
  batches: async (courseId) => {
    const courses = courseId !== undefined ? [{ id: courseId }] : await masterDataApi.courses();
    const lists = await Promise.all(courses.map((course) => masterDataApi.batches(course.id).catch(() => [])));
    return lists.flat().map((batch) => ({ id: batch.id, name: batch.batchName }));
  },
};

// ENROLLED = paid, REGISTERED = payment pending
export const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "ENROLLED", label: "Enrolled (paid)" },
  { value: "REGISTERED", label: "Registered (payment pending)" },
  { value: "CANCELLED", label: "Cancelled" },
];

const REGISTERED_BY_OPTIONS = [
  { value: "", label: "Everyone" },
  { value: "SELF", label: "Self-registered" },
  { value: "CYBER_CAFE", label: "Any cyber cafe" },
];

// A date box that applies only complete dates: while a year is being typed the browser reports 0002, 0020, 0202 …
function DateFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <DateTimeField
      max="9999-12-31"
      value={text}
      onValueChange={(next, incomplete) => {
        setText(next);
        const complete = next ? next >= "1900" : !incomplete;
        if (complete && next !== value) onChange(next);
      }}
    />
  );
}

interface StudentListPanelProps {
  title: string;
  text: string;
  // Loads one page (admin: adminApi.students, cafe: cafeApi.students); `fixed` is merged into every request
  fetchPage: (filters: StudentFilters) => Promise<StudentPage>;
  fixed?: StudentFilters;
  source: FilterSource;
  // Admin lists: a "Registered by" filter and column
  showRegisteredBy?: boolean;
  onOpen?: (studentId: string) => void;
  actions?: ReactNode;
  // Changes when the list must be loaded again (e.g. after a registration)
  refreshKey?: string;
  emptyText: string;
  // The card fills the window and the table scrolls inside it
  fill?: boolean;
  // An "Export" button (Excel / PDF): "university" asks for a university and a college (and optional dates),
  // "dates" only for a date range. Left out: no export.
  exportScope?: "university" | "dates";
}

// One student list for every role: filters (status, university, college, course, batch, major subject,
// registration dates, registered by), search,
// paging and page size are all in the URL (?status=ENROLLED&college=3&q=ravi&page=2&size=50), and the server does
// the filtering, so any page of any size can be opened from a link.
export function StudentListPanel({ title, text, fetchPage, fixed, source, showRegisteredBy = false, onOpen, actions, refreshKey = "", emptyText, fill = false, exportScope }: StudentListPanelProps) {
  const [filters, setFilters] = useUrlState(NO_FILTERS);
  const search = useUrlSearch();
  const { page, pageSize, setPage, setPageSize } = useUrlPaging();
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<StudentPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const latest = useRef(0);
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;

  // Filter choices: universities and courses once, colleges for the chosen university, batches for the chosen course
  const base = useAsync(() => Promise.all([sourceRef.current.universities(), sourceRef.current.courses(), masterDataApi.majorSubjects()]), []);
  const colleges = useAsync(() => sourceRef.current.colleges(optionalNumber(filters.university)), [filters.university]);
  const batches = useAsync(() => sourceRef.current.batches(optionalNumber(filters.course)), [filters.course]);
  const optionsError = base.error || colleges.error || batches.error;
  const [universities, courses, subjects] = base.data ?? [[], [], []];
  // Dates are YYYY-MM-DD, so they compare as text
  const badRange = Boolean(filters.from && filters.to && filters.to < filters.from);

  const fixedKey = JSON.stringify(fixed ?? {});
  const baseFilters = (): StudentFilters => ({
    ...fixed,
    search: search.query || undefined,
    status: filters.status || undefined,
    registeredBy: filters.registeredBy || undefined,
    universityId: optionalNumber(filters.university),
    collegeId: optionalNumber(filters.college),
    courseId: optionalNumber(filters.course),
    batchId: optionalNumber(filters.batch),
    majorSubjectId: optionalNumber(filters.subject),
    fromDate: filters.from || undefined,
    toDate: filters.to || undefined,
  });

  // The server does the paging: each request asks for one page of the chosen size (newest students first)
  useEffect(() => {
    const request = ++latest.current;
    setError("");
    setLoading(true);
    if (badRange) {
      setResult(null);
      return;
    }
    fetchRef
      .current({ ...baseFilters(), page, size: pageSize })
      .then((next) => {
        if (request !== latest.current) return;
        // Past the last page (a smaller list, an old link): open the last one
        const lastPage = Math.max(0, (next.totalPages ?? 1) - 1);
        if (next.rows.length === 0 && next.totalPages !== undefined && page > lastPage) {
          setPage(lastPage);
          return;
        }
        // A backend that sends the whole list at once (no paging) is cut here
        setResult(next.clientPaged ? { ...next, rows: next.rows.slice(page * pageSize, (page + 1) * pageSize) } : next);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (request !== latest.current) return;
        setResult(null);
        setError(describeError(err).message);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixedKey, search.query, filters, page, pageSize, reloadKey, refreshKey]);

  // A changed filter goes back to the first page; a changed parent filter clears its dependent one
  const setFilter = (key: keyof typeof filters) => (value: string) => {
    setPage(0);
    setFilters({ [key]: value, ...(key === "university" ? { college: "" } : {}), ...(key === "course" ? { batch: "" } : {}) });
  };
  // The search box starts at page 1 as well (its text reaches the URL after a short pause)
  const lastQuery = useRef(search.query);
  useEffect(() => {
    if (lastQuery.current !== search.query) {
      lastQuery.current = search.query;
      setPage(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.query]);

  const anyFilter = Object.values(filters).some(Boolean) || Boolean(search.query);
  const rows: AdminStudentRow[] = result ? result.rows : [];

  return (
    <Panel
      title={title}
      text={text}
      fill={fill}
      actions={
        exportScope || actions ? (
          <>
            {exportScope && (
              <StudentExportButton
                scope={exportScope}
                fetchPage={fetchPage}
                fixed={fixed}
                source={source}
                title={title}
                start={{ university: filters.university, college: filters.college, from: filters.from, to: filters.to }}
              />
            )}
            {actions}
          </>
        ) : undefined
      }
    >
      {optionsError && (
        <FormAlert
          message={`Some filters could not be loaded: ${optionsError}`}
          onRetry={() => {
            base.reload();
            colleges.reload();
            batches.reload();
          }}
        />
      )}
      <div className="admin-toolbar">
        <label>
          University
          <DropdownSelector ariaLabel="University" value={filters.university} onValueChange={setFilter("university")} options={optionsOf(universities, (item) => item.name, "All universities")} />
        </label>
        <label>
          College
          <DropdownSelector ariaLabel="College" value={filters.college} onValueChange={setFilter("college")} options={optionsOf(colleges.data ?? [], (item) => item.name, "All colleges")} />
        </label>
        <label>
          {COURSE_LABEL}
          <DropdownSelector ariaLabel={COURSE_LABEL} value={filters.course} onValueChange={setFilter("course")} options={optionsOf(courses, (item) => item.name, "All")} />
        </label>
        <label>
          Batch
          <DropdownSelector ariaLabel="Batch" value={filters.batch} onValueChange={setFilter("batch")} options={optionsOf(batches.data ?? [], (item) => item.name, "All batches")} />
        </label>
        <label>
          Major subject
          <DropdownSelector ariaLabel="Major subject" value={filters.subject} onValueChange={setFilter("subject")} options={optionsOf(subjects, (item) => item.name, "All subjects")} />
        </label>
        <label>
          Registered from
          <DateFilter value={filters.from} onChange={setFilter("from")} />
        </label>
        <label>
          Registered to
          <DateFilter value={filters.to} onChange={setFilter("to")} />
        </label>
        <label>
          Status
          <DropdownSelector ariaLabel="Status" value={filters.status} onValueChange={setFilter("status")} options={STATUS_OPTIONS} />
        </label>
        {showRegisteredBy && !fixed?.cyberCafeId && (
          <label>
            Registered by
            <DropdownSelector ariaLabel="Registered by" value={filters.registeredBy} onValueChange={setFilter("registeredBy")} options={REGISTERED_BY_OPTIONS} />
          </label>
        )}
        <SearchInput value={search.input} onChange={search.setInput} placeholder="Search name, email or mobile" label="Search students" />
        {anyFilter && (
          <button
            type="button"
            className="admin-link"
            onClick={() => {
              setFilters(NO_FILTERS);
              search.setInput("");
              setPage(0);
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {badRange ? (
        <FormAlert message={BAD_RANGE} />
      ) : error ? (
        <ErrorState title="Couldn't load students" message={error} onRetry={() => setReloadKey((key) => key + 1)} />
      ) : loading || result === null ? (
        <StudentTableSkeleton rows={pageSize} showRegisteredBy={showRegisteredBy} />
      ) : rows.length === 0 ? (
        <EmptyState text={page > 0 ? "No more students." : anyFilter ? "No students match these filters." : emptyText} />
      ) : (
        <StudentTable rows={rows} onOpen={onOpen} showRegisteredBy={showRegisteredBy && !fixed?.cyberCafeId} />
      )}

      {/* Stays in place while the next page loads */}
      {result && !error && (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={result.total}
          totalPages={result.totalPages}
          hasNext={rows.length === pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          noun="students"
        />
      )}
    </Panel>
  );
}
