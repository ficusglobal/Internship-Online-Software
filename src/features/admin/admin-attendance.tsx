import { CalendarCheck, CheckCheck, Pencil, Upload, UserCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { COURSE_LABEL } from "../../constants/labels";
import { adminApi } from "../../lib/admin-api";
import { attendanceApi, type AttendanceRow, type ImportResult, type SkippedStudent } from "../../lib/attendance-api";
import { formatDay, formatMinutes, toTime } from "../../lib/attendance";
import { masterDataApi, type InternshipBatch } from "../../lib/auth-api";
import { useAsync } from "../../lib/use-async";
import { useListView } from "../../lib/use-list-view";
import { useUrlState } from "../../lib/use-url-state";
import { DropdownSelector } from "../../shared/components/dropdown-selector";
import { ErrorState } from "../../shared/components/error-state";
import { Pagination } from "../../shared/components/pagination";
import { TableSkeleton } from "../../shared/components/skeleton";
import { DateTimeField } from "../../shared/components/date-time-field";
import { Button, Input } from "../../shared/components/ui";
import { AttendanceApprovals } from "./admin-attendance-approvals";
import { RowCheckbox, sourceLabel, useSelection } from "./admin-attendance-shared";
import { BulkMarkModal, MarkStudentModal, SkippedModal, UploadListModal } from "./admin-attendance-forms";
import { EmptyState, optionsOf, Panel, rowLink, SearchInput, StatusBadge, SummaryCards, todayIso } from "./admin-ui";
import "../../styles/attendance.css";

type Tab = "daily" | "approvals";

// Attendance: choose course and batch, then mark one date or approve the attendance sheets.
// A UNIVERSITY_ADMIN may only upload class lists (the other attendance endpoints are SUPER_ADMIN only).
export function AttendanceSection({ superAdmin }: { superAdmin: boolean }) {
  // Everything that names the view lives in the URL, so it can be reloaded and shared
  const [url, setUrl] = useUrlState({ course: "", batch: "", tab: "", student: "", date: "" });
  // The admin lists hold inactive and closed batches too; the public ones are all a university admin can read
  const courses = useAsync<Array<{ id: number; name: string }>>(() => (superAdmin ? adminApi.courses() : masterDataApi.courses()));
  const batches = useAsync<InternshipBatch[]>(
    () => (!url.course ? Promise.resolve([]) : superAdmin ? adminApi.batches(Number(url.course)) : masterDataApi.freshBatches(Number(url.course))),
    [url.course],
  );
  const batch = batches.loading ? undefined : batches.data?.find((item) => String(item.id) === url.batch);
  const tab: Tab = superAdmin && url.tab === "approvals" ? "approvals" : "daily";
  const today = todayIso();
  // A finished batch opens on its last day, a running one on today
  const lastDay = batch?.endDate?.slice(0, 10);
  const date = url.date || (lastDay && lastDay < today ? lastDay : today);

  return (
    <>
      <Panel title="Attendance" text={superAdmin ? "Choose a course and batch, then mark a class date or approve the attendance sheets." : "Choose a course and batch, then upload the class list of a date."}>
        <div className="admin-toolbar">
          <label>
            {COURSE_LABEL}
            <DropdownSelector
              ariaLabel={COURSE_LABEL}
              value={url.course}
              onValueChange={(course) => setUrl({ course, batch: "", student: "", date: "" })}
              options={optionsOf(courses.data ?? [], (course) => course.name)}
              placeholder={courses.loading ? "Loading…" : `Select ${COURSE_LABEL}`}
            />
          </label>
          <label>
            Batch
            <DropdownSelector
              ariaLabel="Batch"
              value={url.batch}
              onValueChange={(value) => setUrl({ batch: value, student: "", date: "" })}
              options={optionsOf(batches.data ?? [], (item) => item.batchName)}
              disabled={!url.course || batches.loading}
              placeholder={!url.course ? `Select ${COURSE_LABEL} first` : batches.loading ? "Loading…" : "Select batch"}
            />
          </label>
        </div>
        {courses.error && <ErrorState compact title="Couldn't load courses" message={courses.error} onRetry={courses.reload} />}
        {batches.error && <ErrorState compact title="Couldn't load batches" message={batches.error} onRetry={batches.reload} />}
        {batch && (
          <p className="att-batch-line">
            {[
              batch.startDate && batch.endDate && `${formatDay(batch.startDate)} – ${formatDay(batch.endDate)}`,
              batch.classStartTime && batch.classEndTime ? `Class ${toTime(batch.classStartTime)} – ${toTime(batch.classEndTime)}` : "No class time set",
              batch.supervisorName ? `Supervisor: ${batch.supervisorName}` : "No supervisor set",
            ]
              .filter(Boolean)
              .join("  ·  ")}
          </p>
        )}
        {superAdmin && batch && !url.student && (
          <div className="att-tabs" role="group" aria-label="Attendance view">
            <button type="button" aria-pressed={tab === "daily"} className={tab === "daily" ? "is-active" : ""} onClick={() => setUrl({ tab: "" })}>
              <CalendarCheck size={16} /> Daily attendance
            </button>
            <button type="button" aria-pressed={tab === "approvals"} className={tab === "approvals" ? "is-active" : ""} onClick={() => setUrl({ tab: "approvals" })}>
              <CheckCheck size={16} /> Approve sheets
            </button>
          </div>
        )}
      </Panel>

      {!batch ? (
        !batches.error &&
        !courses.error && (
          <EmptyState
            text={
              url.course && batches.loading
                ? "Loading batches…"
                : url.course && batches.data?.length === 0
                  ? superAdmin
                    ? "This course has no batches yet."
                    : "This course has no batch open for registration. Ask the super admin to upload the list of a closed batch."
                  : "Select a course and a batch to see its attendance."
            }
          />
        )
      ) : !superAdmin ? (
        <UploadOnly key={batch.id} batch={batch} date={date} />
      ) : tab === "approvals" ? (
        <AttendanceApprovals key={batch.id} batch={batch} studentId={url.student} onOpenStudent={(student) => setUrl({ student })} />
      ) : (
        <DailyAttendance key={batch.id} batch={batch} date={date} onDate={(value) => setUrl({ date: value })} />
      )}
    </>
  );
}

// UNIVERSITY_ADMIN: uploading is the only attendance call they may make
function UploadOnly({ batch, date }: { batch: InternshipBatch; date: string }) {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState<{ date: string; result: ImportResult } | null>(null);
  return (
    <Panel
      title="Class list"
      text="Upload the Google Meet or Zoom attendance list after each class."
      actions={
        <Button onClick={() => setOpen(true)}>
          <Upload size={16} /> Upload class list
        </Button>
      }
    >
      {last ? (
        <>
          <p className="att-batch-line">Saved for {formatDay(last.date)}</p>
          <SummaryCards
            cards={[
              { label: "Present", value: last.result.presentCount },
              { label: "Absent", value: last.result.absentCount },
              { label: "Kept (marked by super admin)", value: last.result.keptManualCount },
              { label: "Kept (approved)", value: last.result.lockedApprovedCount },
            ]}
          />
        </>
      ) : (
        <EmptyState text={`No list uploaded for ${batch.batchName} in this visit.`} />
      )}
      {open && (
        <UploadListModal
          batch={batch}
          date={last?.date ?? date}
          onClose={() => setOpen(false)}
          onSaved={(savedDate, result) => {
            setOpen(false);
            setLast({ date: savedDate, result });
          }}
        />
      )}
    </Panel>
  );
}

const DAY_COLUMNS = ["Student", "University reg. no.", "College", "Roll no.", "Attendance", "Entry time", "Exit time", "Total hours", "Marked by", "Remark", "Actions"];

type DayEditor = { kind: "bulk"; ids: string[]; everyone: boolean } | { kind: "one"; row: AttendanceRow } | { kind: "upload" } | null;

// The day sheet: every paid student of the batch on one date
function DailyAttendance({ batch, date, onDate }: { batch: InternshipBatch; date: string; onDate: (date: string) => void }) {
  const [{ status }, setFilter] = useUrlState({ status: "" });
  const sheet = useAsync(() => attendanceApi.daySheet(batch.id, date), [batch.id, date]);
  const [editor, setEditor] = useState<DayEditor>(null);
  const [skipped, setSkipped] = useState<SkippedStudent[]>([]);
  const selection = useSelection(`${batch.id}|${date}`);
  // The date box keeps what is being typed; the sheet loads once it is a valid past date
  const [dateInput, setDateInput] = useState(date);
  useEffect(() => setDateInput(date), [date]);
  const dateError = dateInput > todayIso() ? "The date cannot be in the future" : "";

  const rows = sheet.loading || sheet.error ? null : sheet.data ?? [];
  const filtered = useMemo(() => (rows && status ? rows.filter((row) => row.status === status) : rows), [rows, status]);
  const view = useListView(filtered, (row) => [row.studentName, row.universityRegistrationNumber, row.email, row.mobileNo, row.collegeName, row.collegeRollNumber].filter(Boolean).join(" "), `${date}|${status}`);

  const count = (value: string) => rows?.filter((row) => row.status === value).length;
  const open = (rows ?? []).filter((row) => !row.approved);
  const openIds = open.map((row) => row.registrationId);
  const pageIds = (view.rows ?? []).filter((row) => !row.approved).map((row) => row.registrationId);
  const chosen = openIds.filter((id) => selection.ids.has(id));
  const nameOf = (id: string) => rows?.find((row) => row.registrationId === id)?.studentName ?? "Student";
  const card = (label: string, value: number | undefined, filter: string) => ({ label, value, active: status === filter, onClick: () => setFilter({ status: filter }) });

  const done = () => {
    setEditor(null);
    selection.clear();
    sheet.reload();
  };

  return (
    <>
      <SummaryCards loading={!rows} cards={[card("Paid students", rows?.length, ""), card("Present", count("PRESENT"), "PRESENT"), card("Absent", count("ABSENT"), "ABSENT"), card("Not marked", count("NOT_MARKED"), "NOT_MARKED")]} />
      <Panel
        title={`Attendance of ${formatDay(date)}`}
        text="Tick students to mark only them, or mark the whole batch at once. Approved students are locked."
        actions={
          <>
            <Button className="button-outline" onClick={() => setEditor({ kind: "upload" })}>
              <Upload size={16} /> Upload class list
            </Button>
            <Button disabled={!rows || openIds.length === 0} onClick={() => setEditor(chosen.length ? { kind: "bulk", ids: chosen, everyone: false } : { kind: "bulk", ids: openIds, everyone: true })}>
              <UserCheck size={16} /> {chosen.length ? `Mark selected (${chosen.length})` : `Mark all${rows ? ` (${openIds.length})` : ""}`}
            </Button>
          </>
        }
      >
        <div className="admin-toolbar">
          <label>
            Date
            <DateTimeField
              max={todayIso()}
              value={dateInput}
              clearable={false}
              onValueChange={(value) => {
                setDateInput(value);
                // A year still being typed ("0002") is not a date to load yet
                if (value >= "2000-01-01" && value <= todayIso()) onDate(value);
              }}
              onBlur={() => !dateInput && setDateInput(date)}
            />
            {dateError && <small className="admin-field-error">{dateError}</small>}
          </label>
          <SearchInput value={view.query} onChange={view.setQuery} placeholder="Search name, registration no., email or college" label="Search students" />
        </div>
        {chosen.length > 0 && (
          <div className="att-selection" role="status">
            <strong>{chosen.length} selected</strong>
            {chosen.length < openIds.length && (
              <button type="button" className="admin-link" onClick={() => selection.set(openIds)}>
                Select all {openIds.length}
              </button>
            )}
            <button type="button" className="admin-link" onClick={selection.clear}>
              Clear
            </button>
          </div>
        )}
        {sheet.error ? (
          <ErrorState title="Couldn't load the attendance" message={sheet.error} onRetry={sheet.reload} />
        ) : !rows || !view.rows ? (
          <TableSkeleton headers={["", ...DAY_COLUMNS]} label="Loading attendance" />
        ) : rows.length === 0 ? (
          <EmptyState text="This batch has no paid students yet." />
        ) : view.matches === 0 ? (
          <EmptyState text={view.query.trim() ? `No students match “${view.query.trim()}”.` : "No students with this attendance on this date."} />
        ) : (
          <>
            <div className="admin-table-wrap admin-scroll">
              <table className="admin-table has-actions att-day-table">
                <thead>
                  <tr>
                    <th className="att-check-cell">
                      <RowCheckbox label="Select all students on this page" checked={pageIds.length > 0 && pageIds.every((id) => selection.ids.has(id))} disabled={pageIds.length === 0} onChange={() => selection.togglePage(pageIds)} />
                    </th>
                    {DAY_COLUMNS.map((heading) => (
                      <th key={heading}>{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map((row) => (
                    <tr key={row.registrationId} {...rowLink(row.approved ? undefined : () => setEditor({ kind: "one", row }))}>
                      <td className="att-check-cell">
                        <RowCheckbox label={`Select ${row.studentName ?? "student"}`} checked={selection.ids.has(row.registrationId)} disabled={row.approved} onChange={() => selection.toggle(row.registrationId)} />
                      </td>
                      <td><strong>{row.studentName ?? "—"}</strong></td>
                      <td>{row.universityRegistrationNumber ?? "—"}</td>
                      <td>{row.collegeName ?? "—"}</td>
                      <td>{row.collegeRollNumber ?? "—"}</td>
                      <td><StatusBadge status={row.status} /></td>
                      <td>{toTime(row.timeIn) || "—"}</td>
                      <td>{toTime(row.timeOut) || "—"}</td>
                      <td>{formatMinutes(row.totalMinutes)}</td>
                      <td>{sourceLabel(row.source)}</td>
                      <td>{row.remark || "—"}</td>
                      <td>
                        <div className="admin-row-actions">
                          {row.approved ? (
                            <StatusBadge status="APPROVED" />
                          ) : (
                            <button type="button" className={`button ${row.status === "PRESENT" ? "button-outline" : ""}`} onClick={() => setEditor({ kind: "one", row })}>
                              {row.status === "PRESENT" ? <Pencil size={15} /> : <UserCheck size={15} />} {row.status === "PRESENT" ? "Edit" : "Mark present"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination {...view.pagination} noun="students" />
          </>
        )}
      </Panel>

      {editor?.kind === "bulk" && (
        <BulkMarkModal
          batch={batch}
          date={date}
          registrationIds={editor.ids}
          everyone={editor.everyone}
          alreadyMarked={open.filter((row) => row.status !== "NOT_MARKED" && editor.ids.includes(row.registrationId)).length}
          onClose={() => setEditor(null)}
          onSaved={(savedDate, left) => {
            done();
            setSkipped(left);
            onDate(savedDate);
          }}
        />
      )}
      {editor?.kind === "one" && <MarkStudentModal target={{ ...editor.row, date }} batch={batch} onClose={() => setEditor(null)} onSaved={done} />}
      {editor?.kind === "upload" && (
        <UploadListModal
          batch={batch}
          date={date}
          onClose={() => setEditor(null)}
          onSaved={(savedDate) => {
            done();
            onDate(savedDate);
          }}
        />
      )}
      {skipped.length > 0 && <SkippedModal title="Some students were skipped" skipped={skipped} nameOf={nameOf} onClose={() => setSkipped([])} />}
    </>
  );
}
