import { useEffect, useRef, useState } from "react";
import { Eye } from "lucide-react";
import { adminApi, type AdminAcademicSession, type AdminCollege, type AdminCourse, type AdminLetter } from "../../lib/admin-api";
import { useUrlState } from "../../lib/use-url-state";
import { useListView } from "../../lib/use-list-view";
import { DropdownSelector } from "../../shared/components/dropdown-selector";
import { ErrorState } from "../../shared/components/error-state";
import { Pagination } from "../../shared/components/pagination";
import { TableSkeleton } from "../../shared/components/skeleton";
import { COURSE_LABEL } from "../../constants/labels";
import { describeError, EmptyState, FormAlert, Loading, Panel, rowLink, SearchInput } from "./admin-ui";

// Issued acceptance letters, searched by college and session (read-only: letters are issued after payment)
export function LettersSection({ onOpenStudent }: { onOpenStudent: (studentId: string) => void }) {
  // Colleges and courses are filtered by their code, sessions by name
  // Filters live in the URL (?college=&course=&session=)
  const [{ college: collegeCode, course: courseCode, session }, setFilters] = useUrlState({ college: "", course: "", session: "" });
  const setCollegeCode = (value: string) => setFilters({ college: value });
  const setCourseCode = (value: string) => setFilters({ course: value });
  const setSession = (value: string) => setFilters({ session: value });
  const [colleges, setColleges] = useState<AdminCollege[]>([]);
  const [courses, setCourses] = useState<AdminCourse[]>([]);
  const [sessions, setSessions] = useState<AdminAcademicSession[]>([]);
  const [optionsError, setOptionsError] = useState("");
  const [letters, setLetters] = useState<AdminLetter[] | null>(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [optionsKey, setOptionsKey] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    Promise.all([adminApi.colleges(), adminApi.courses(), adminApi.academicSessions()])
      .then(([collegeList, courseList, sessionList]) => {
        setColleges(collegeList.filter((college) => college.code));
        setCourses(courseList.filter((course) => course.code));
        // Sessions arrive oldest first; show the newest first
        setSessions([...sessionList].reverse());
      })
      .catch((err: unknown) => setOptionsError(describeError(err).message));
  }, [optionsKey]);

  // Searches on first open and whenever a filter changes
  useEffect(() => {
    const request = ++latest.current;
    setError("");
    setLetters(null);
    adminApi
      .letters({ collegeCode: collegeCode || undefined, courseCode: courseCode || undefined, academicSession: session || undefined })
      .then((list) => request === latest.current && setLetters(list))
      .catch((err: unknown) => request === latest.current && setError(describeError(err).message));
  }, [collegeCode, courseCode, session, reloadKey]);

  const view = useListView(
    letters,
    (letter) => [letter.letterNumber, letter.studentName, letter.collegeName, letter.academicSession].filter(Boolean).join(" "),
    `${collegeCode}|${courseCode}|${session}`,
  );

  return (
    <Panel title="Acceptance letters" text="Letters issued after payment. Filter by college, course and session, or search by letter number or student.">
      {optionsError && (
        <FormAlert
          message={`Some filters could not be loaded: ${optionsError}`}
          onRetry={() => {
            setOptionsError("");
            setOptionsKey((key) => key + 1);
          }}
        />
      )}
      <div className="admin-toolbar">
        <label>
          College
          <DropdownSelector
            ariaLabel="College"
            value={collegeCode}
            onValueChange={setCollegeCode}
            options={[{ value: "", label: "All colleges" }, ...colleges.map((college) => ({ value: college.code!, label: `${college.name} (${college.code})` }))]}
          />
        </label>
        <label>
          {COURSE_LABEL}
          <DropdownSelector
            ariaLabel={COURSE_LABEL}
            value={courseCode}
            onValueChange={setCourseCode}
            options={[{ value: "", label: "All" }, ...courses.map((course) => ({ value: course.code, label: `${course.name} (${course.code})` }))]}
          />
        </label>
        <label>
          Academic session
          <DropdownSelector
            ariaLabel="Academic session"
            value={session}
            onValueChange={setSession}
            options={[{ value: "", label: "All sessions" }, ...sessions.map((item) => ({ value: item.name, label: item.name }))]}
          />
        </label>
        <SearchInput value={view.query} onChange={view.setQuery} placeholder="Search by letter number or student" label="Search letters" />
      </div>
      {error ? (
        <ErrorState title="Couldn't load acceptance letters" message={error} onRetry={() => setReloadKey((key) => key + 1)} />
      ) : letters === null ? (
        <TableSkeleton headers={["Letter no.", "Student", "College", "Session", "Issued", "Details"]} rows={8} rowHeight={60} label="Loading acceptance letters" />
      ) : letters.length === 0 ? (
        <EmptyState text="No letters match this search." />
      ) : view.rows && view.matches === 0 ? (
        <EmptyState text={`No letters match “${view.query.trim()}”.`} />
      ) : view.rows ? (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table has-actions">
              <thead>
                <tr>
                  <th>Letter no.</th>
                  <th>Student</th>
                  <th>College</th>
                  <th>Session</th>
                  <th>Issued</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {view.rows.map((letter) => (
                  <tr key={letter.letterNumber} {...rowLink(letter.studentId ? () => onOpenStudent(letter.studentId!) : undefined)}>
                    <td className="admin-nowrap">{letter.letterNumber}</td>
                    <td>{letter.studentName ?? "—"}</td>
                    <td>{letter.collegeName ?? "—"}</td>
                    <td>{letter.academicSession ?? "—"}</td>
                    <td>{letter.generatedAt ? new Date(letter.generatedAt).toLocaleDateString("en-IN") : "—"}</td>
                    <td>
                      {letter.studentId && (
                        <button type="button" className="admin-icon-button" title="Student details" aria-label="Student details" onClick={() => onOpenStudent(letter.studentId!)}>
                          <Eye size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination {...view.pagination} noun="letters" />
        </>
      ) : null}
    </Panel>
  );
}
