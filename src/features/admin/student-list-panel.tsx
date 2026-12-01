import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { adminApi } from "../../lib/admin-api";
import { masterDataApi } from "../../lib/auth-api";
import { loadAllRows, type AdminStudentRow, type StudentFilters, type StudentPage } from "../../lib/student-page";
import { useAsync } from "../../lib/use-async";
import { useUrlPaging, useUrlSearch, useUrlState } from "../../lib/use-url-state";
import { DropdownSelector } from "../../shared/components/dropdown-selector";
import { ErrorState } from "../../shared/components/error-state";
import { Pagination } from "../../shared/components/pagination";
import { describeError, EmptyState, FormAlert, optionalNumber, optionsOf, Panel, SearchInput } from "./admin-ui";
import { StudentTable, StudentTableSkeleton } from "./student-table";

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

// Sort choices of the list. The server lists newest first; names are sorted here over the whole list.
const SORT_OPTIONS = [
  { value: "", label: "Name A–Z" },
  { value: "za", label: "Name Z–A" },
  { value: "new", label: "Newest first" },
];

const compareNames = (a: AdminStudentRow, b: AdminStudentRow) => {
  const left = a.studentName?.trim() ?? "";
  const right = b.studentName?.trim() ?? "";
  // Students without a name go last
  if (!left || !right) return left ? -1 : right ? 1 : 0;
  return left.localeCompare(right, undefined, { sensitivity: "base", numeric: true });
};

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
}

// One student list for every role: filters (status, university, college, course, batch, registered by), search,
// paging and page size are all in the URL (?status=ENROLLED&college=3&q=ravi&page=2&size=50), and the server does
// the filtering, so any page of any size can be opened from a link.
export function StudentListPanel({ title, text, fetchPage, fixed, source, showRegisteredBy = false, onOpen, actions, refreshKey = "", emptyText, fill = false }: StudentListPanelProps) {
  const [filters, setFilters] = useUrlState({ status: "", university: "", college: "", course: "", batch: "", registeredBy: "" });
  // ?sort= : empty = name A-Z (the whole list is read and sorted here), za = Z-A, new = the server's order (newest first)
  const [{ sort }, setSortState] = useUrlState({ sort: "" });
  const serverOrder = sort === "new";
  const [allRows, setAllRows] = useState<AdminStudentRow[] | null>(null);
  const search = useUrlSearch();
  const { page, pageSize, setPage, setPageSize } = useUrlPaging();
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<StudentPage | null>(null);
  const [error, setError] = useState("");
  const latest = useRef(0);
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;

  // Filter choices: universities and courses once, colleges for the chosen university, batches for the chosen course
  const base = useAsync(() => Promise.all([sourceRef.current.universities(), sourceRef.current.courses()]), []);
  const colleges = useAsync(() => sourceRef.current.colleges(optionalNumber(filters.university)), [filters.university]);
  const batches = useAsync(() => sourceRef.current.batches(optionalNumber(filters.course)), [filters.course]);
  const optionsError = base.error || colleges.error || batches.error;
  const [universities, courses] = base.data ?? [[], []];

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
  });

  // Server order (newest first): one page per request
  useEffect(() => {
    if (!serverOrder) return;
    const request = ++latest.current;
    setError("");
    setResult(null);
    fetchRef
      .current({ ...baseFilters(), page, size: pageSize })
      .then((next) => request === latest.current && setResult(next))
      .catch((err: unknown) => request === latest.current && setError(describeError(err).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverOrder, fixedKey, search.query, filters, page, pageSize, reloadKey, refreshKey]);

  // Alphabetical: the whole filtered list is read once (not again for page or size changes) and sorted here
  useEffect(() => {
    if (serverOrder) return;
    const request = ++latest.current;
    setError("");
    setAllRows(null);
    loadAllRows(fetchRef.current, baseFilters())
      .then((rows) => request === latest.current && setAllRows(rows))
      .catch((err: unknown) => request === latest.current && setError(describeError(err).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverOrder, fixedKey, search.query, filters, reloadKey, refreshKey]);

  // What the table shows: a server page, or a slice of the sorted list
  const sorted = useMemo(() => {
    if (serverOrder || allRows === null) return null;
    const rows = [...allRows].sort(compareNames);
    return sort === "za" ? rows.reverse() : rows;
  }, [serverOrder, allRows, sort]);
  const shownResult: StudentPage | null = serverOrder
    ? result
    : sorted && {
        rows: sorted.slice(page * pageSize, (page + 1) * pageSize),
        total: sorted.length,
        totalPages: Math.max(1, Math.ceil(sorted.length / pageSize)),
        clientPaged: false,
      };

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
  const rows: AdminStudentRow[] = shownResult ? shownResult.rows : [];

  return (
    <Panel title={title} text={text} actions={actions} fill={fill}>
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
          Course
          <DropdownSelector ariaLabel="Course" value={filters.course} onValueChange={setFilter("course")} options={optionsOf(courses, (item) => item.name, "All courses")} />
        </label>
        <label>
          Batch
          <DropdownSelector ariaLabel="Batch" value={filters.batch} onValueChange={setFilter("batch")} options={optionsOf(batches.data ?? [], (item) => item.name, "All batches")} />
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
        <label>
          Sort by
          <DropdownSelector
            ariaLabel="Sort by"
            value={sort}
            onValueChange={(value) => {
              setPage(0);
              setSortState({ sort: value });
            }}
            options={SORT_OPTIONS}
          />
        </label>
        <SearchInput value={search.input} onChange={search.setInput} placeholder="Search name, email or mobile" label="Search students" />
        {anyFilter && (
          <button
            type="button"
            className="admin-link"
            onClick={() => {
              setFilters({ status: "", university: "", college: "", course: "", batch: "", registeredBy: "" });
              search.setInput("");
              setPage(0);
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {error ? (
        <ErrorState title="Couldn't load students" message={error} onRetry={() => setReloadKey((key) => key + 1)} />
      ) : shownResult === null ? (
        <StudentTableSkeleton rows={pageSize} showRegisteredBy={showRegisteredBy} />
      ) : rows.length === 0 ? (
        <EmptyState text={page > 0 ? "No more students." : anyFilter ? "No students match these filters." : emptyText} />
      ) : (
        <StudentTable rows={rows} onOpen={onOpen} showRegisteredBy={showRegisteredBy && !fixed?.cyberCafeId} />
      )}

      {shownResult && (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={shownResult.total}
          totalPages={shownResult.totalPages}
          hasNext={rows.length === pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          noun="students"
        />
      )}
    </Panel>
  );
}
