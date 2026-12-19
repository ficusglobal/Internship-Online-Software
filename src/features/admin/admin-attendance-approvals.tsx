import { ArrowLeft, Ban, CalendarPlus, Check, FileText, Pencil } from "lucide-react";
import { useState } from "react";
import { adminApi } from "../../lib/admin-api";
import { attendanceApi, type AttendanceDay, type AttendanceSummaryStudent, type SkippedStudent } from "../../lib/attendance-api";
import { formatDay, formatMinutes, toTime } from "../../lib/attendance";
import type { InternshipBatch } from "../../lib/auth-api";
import { useAsync } from "../../lib/use-async";
import { useListView } from "../../lib/use-list-view";
import { useUrlState } from "../../lib/use-url-state";
import { confirmAction } from "../../shared/components/confirm-dialog";
import { DetailPills } from "../../shared/components/detail-pills";
import { ErrorState } from "../../shared/components/error-state";
import { Pagination } from "../../shared/components/pagination";
import { TableSkeleton } from "../../shared/components/skeleton";
import { toast } from "../../shared/components/toast";
import { Button } from "../../shared/components/ui";
import type { AttendanceSheetData } from "../attendance/attendance-sheet";
import { AttendanceSheetModal } from "../attendance/attendance-sheet-modal";
import { internshipIsOver } from "../student/student-certificate-rules";
import { RowCheckbox, sourceLabel, useSelection } from "./admin-attendance-shared";
import { MarkStudentModal, SkippedModal, type MarkTarget } from "./admin-attendance-forms";
import { describeError, EmptyState, Panel, rowLink, SearchInput, StatusBadge, SummaryCards } from "./admin-ui";

type Decision = "approve" | "reject";

// Why a student cannot be approved yet, as far as the batch list tells ("" = can be approved). The API checks again.
function blockedReason(student: AttendanceSummaryStudent, batch: InternshipBatch): string {
  if (batch.endDate && !internshipIsOver(batch.endDate)) return `The internship ends on ${formatDay(batch.endDate)}. Attendance can be approved after that.`;
  if (!student.presentDays) return "No present days yet";
  return "";
}

// The sheet's data, with the details the log does not carry read from the student list
async function loadSheet(student: AttendanceSummaryStudent): Promise<AttendanceSheetData> {
  const [log, record] = await Promise.all([
    attendanceApi.log(student.registrationId),
    adminApi
      .students({ search: student.email || student.mobileNo || student.studentName, size: 50 })
      .then((page) => page.rows.find((row) => row.registrationId === student.registrationId))
      // The sheet still shows everything the log has
      .catch(() => undefined),
  ]);
  return { ...log, fatherName: record?.fatherName, academicSession: record?.academicSession, mobileNo: student.mobileNo ?? record?.mobileNo };
}

// Approve and Reject, for one or many students, with a confirmation and the API's skip reasons
function useDecisions(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [skipped, setSkipped] = useState<SkippedStudent[]>([]);

  const decide = async (decision: Decision, students: AttendanceSummaryStudent[]) => {
    const approving = decision === "approve";
    const who = students.length === 1 ? students[0].studentName ?? "this student" : `${students.length} students`;
    const confirmed = await confirmAction({
      title: approving ? "Approve attendance sheet?" : "Reject attendance sheet?",
      message: approving
        ? `The attendance of ${who} will be locked, and the attendance sheet can be viewed and downloaded from the student login.`
        : `The approval of ${who} will be withdrawn. The attendance sheet is no longer available in the student login, and the attendance can be corrected again.`,
      confirmLabel: approving ? "Approve" : "Reject",
      danger: !approving,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      const ids = students.map((student) => student.registrationId);
      const result = await (approving ? attendanceApi.approve(ids) : attendanceApi.unapprove(ids));
      const count = result.done.length;
      if (count > 0) toast.success(`${count} attendance ${count === 1 ? "sheet" : "sheets"} ${approving ? "approved" : "rejected"}.`);
      if (result.skipped.length === 1 && count === 0) toast.error(result.skipped[0].reason);
      else setSkipped(result.skipped);
      onDone();
    } catch (err) {
      toast.error(describeError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return { busy, skipped, clearSkipped: () => setSkipped([]), decide };
}

// Approve while it is not approved, Reject once it is
function DecisionButton({ student, batch, busy, onDecide }: { student: AttendanceSummaryStudent; batch: InternshipBatch; busy: boolean; onDecide: (decision: Decision) => void }) {
  if (student.approved) {
    return (
      <button type="button" className="button button-outline" disabled={busy} onClick={() => onDecide("reject")}>
        <Ban size={15} /> Reject
      </button>
    );
  }
  const blocked = blockedReason(student, batch);
  return (
    // The reason is on the wrapper: a disabled button shows no tooltip in some browsers
    <span title={blocked || undefined}>
      <button type="button" className="button" disabled={busy || Boolean(blocked)} onClick={() => onDecide("approve")}>
        <Check size={15} /> Approve
      </button>
    </span>
  );
}

const SUMMARY_COLUMNS = ["Student", "University reg. no.", "College", "Present days", "Absent days", "Total hours", "Sheet", "Approved on", "Actions"];

// The whole batch, one row per student; a row opens the student's every class date
export function AttendanceApprovals({ batch, studentId, onOpenStudent }: { batch: InternshipBatch; studentId: string; onOpenStudent: (registrationId: string) => void }) {
  const [{ sheet: filter }, setFilter] = useUrlState({ sheet: "" });
  const summary = useAsync(() => attendanceApi.summary(batch.id), [batch.id]);
  const students = summary.loading || summary.error ? null : summary.data?.students ?? [];
  const selection = useSelection(String(batch.id));
  const [preview, setPreview] = useState<AttendanceSummaryStudent | null>(null);
  const decisions = useDecisions(() => {
    selection.clear();
    summary.reload();
  });

  const filtered = students && filter ? students.filter((student) => Boolean(student.approved) === (filter === "approved")) : students;
  const view = useListView(filtered, (student) => [student.studentName, student.universityRegistrationNumber, student.email, student.mobileNo, student.collegeName].filter(Boolean).join(" "), filter, "sheets");
  const pageIds = (view.rows ?? []).map((student) => student.registrationId);
  const chosen = (students ?? []).filter((student) => selection.ids.has(student.registrationId));
  const toApprove = chosen.filter((student) => !student.approved && !blockedReason(student, batch));
  const toReject = chosen.filter((student) => student.approved);
  const approved = students?.filter((student) => student.approved).length;
  const card = (label: string, value: number | undefined, key: string) => ({ label, value, active: filter === key, onClick: () => setFilter({ sheet: key }) });
  const running = batch.endDate && !internshipIsOver(batch.endDate);

  const modals = (
    <>
      {preview && (
        <AttendanceSheetModal
          description={[preview.studentName, batch.batchName].filter(Boolean).join(" · ")}
          load={() => loadSheet(preview)}
          note={(data) => (
            <>
              {!data.approved && (
                <p className="att-note" role="note">
                  Preview only. This sheet is not approved, so it cannot be downloaded here or by the student.
                </p>
              )}
              {!data.supervisorName && (
                <p className="att-note" role="note">
                  No supervisor is set for this batch, so the signature is empty. Add the supervisor name by editing the batch.
                </p>
              )}
            </>
          )}
          onClose={() => setPreview(null)}
        />
      )}
      {decisions.skipped.length > 0 && (
        <SkippedModal
          title="Some students were skipped"
          skipped={decisions.skipped}
          nameOf={(id) => students?.find((student) => student.registrationId === id)?.studentName ?? "Student"}
          onClose={decisions.clearSkipped}
        />
      )}
    </>
  );

  if (studentId) {
    const student = students?.find((item) => item.registrationId === studentId);
    return (
      <>
        <button type="button" className="admin-back" onClick={() => onOpenStudent("")}>
          <ArrowLeft size={16} /> All students of {batch.batchName}
        </button>
        {summary.error ? (
          <ErrorState title="Couldn't load the attendance" message={summary.error} onRetry={summary.reload} />
        ) : !students ? (
          <TableSkeleton headers={DAYS_COLUMNS} label="Loading attendance" />
        ) : !student ? (
          <EmptyState text="This student is not a paid student of this batch." />
        ) : (
          <StudentDays
            student={student}
            batch={batch}
            busy={decisions.busy}
            onDecide={(decision) => void decisions.decide(decision, [student])}
            onPreview={() => setPreview(student)}
            onChanged={summary.reload}
          />
        )}
        {modals}
      </>
    );
  }

  return (
    <>
      <SummaryCards
        loading={!students}
        cards={[card("Paid students", students?.length, ""), card("Approved", approved, "approved"), card("Not approved", students ? students.length - (approved ?? 0) : undefined, "open"), { label: "Class dates", value: summary.data?.classDates }]}
      />
      <Panel
        title="Attendance sheets"
        text={running ? `The internship ends on ${formatDay(batch.endDate)}. Attendance sheets can be approved after that.` : "Approve a student's attendance to give them the attendance sheet. Open a row to check every day first."}
        actions={
          <>
            {toReject.length > 0 && (
              <Button className="button-outline" disabled={decisions.busy} onClick={() => void decisions.decide("reject", toReject)}>
                <Ban size={16} /> Reject selected ({toReject.length})
              </Button>
            )}
            <Button disabled={decisions.busy || toApprove.length === 0} onClick={() => void decisions.decide("approve", toApprove)}>
              <Check size={16} /> Approve selected{toApprove.length ? ` (${toApprove.length})` : ""}
            </Button>
          </>
        }
      >
        <div className="admin-toolbar">
          <SearchInput value={view.query} onChange={view.setQuery} placeholder="Search name, registration no., email or college" label="Search students" />
        </div>
        {chosen.length > 0 && students && (
          <div className="att-selection" role="status">
            <strong>{chosen.length} selected</strong>
            {chosen.length < students.length && (
              <button type="button" className="admin-link" onClick={() => selection.set(students.map((student) => student.registrationId))}>
                Select all {students.length}
              </button>
            )}
            <button type="button" className="admin-link" onClick={selection.clear}>
              Clear
            </button>
          </div>
        )}
        {summary.error ? (
          <ErrorState title="Couldn't load the attendance" message={summary.error} onRetry={summary.reload} />
        ) : !students || !view.rows ? (
          <TableSkeleton headers={["", ...SUMMARY_COLUMNS]} label="Loading attendance" />
        ) : students.length === 0 ? (
          <EmptyState text="This batch has no paid students yet." />
        ) : view.matches === 0 ? (
          <EmptyState text={view.query.trim() ? `No students match “${view.query.trim()}”.` : filter === "approved" ? "No attendance sheet is approved yet." : "Every attendance sheet is approved."} />
        ) : (
          <>
            <div className="admin-table-wrap admin-scroll">
              <table className="admin-table has-actions">
                <thead>
                  <tr>
                    <th className="att-check-cell">
                      <RowCheckbox label="Select all students on this page" checked={pageIds.length > 0 && pageIds.every((id) => selection.ids.has(id))} onChange={() => selection.togglePage(pageIds)} />
                    </th>
                    {SUMMARY_COLUMNS.map((heading) => (
                      <th key={heading}>{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map((student) => (
                    <tr key={student.registrationId} aria-label={`Open the attendance of ${student.studentName ?? "student"}`} {...rowLink(() => onOpenStudent(student.registrationId), true)}>
                      <td className="att-check-cell">
                        <RowCheckbox label={`Select ${student.studentName ?? "student"}`} checked={selection.ids.has(student.registrationId)} onChange={() => selection.toggle(student.registrationId)} />
                      </td>
                      <td><strong>{student.studentName ?? "—"}</strong></td>
                      <td>{student.universityRegistrationNumber ?? "—"}</td>
                      <td>{student.collegeName ?? "—"}</td>
                      <td>{student.presentDays ?? 0}</td>
                      <td>{student.absentDays ?? 0}</td>
                      <td>{formatMinutes(student.totalMinutes ?? 0)}</td>
                      <td>{student.approved ? <StatusBadge status="APPROVED" /> : <StatusBadge status="NOT_APPROVED" />}</td>
                      <td>{student.approved ? formatDay(student.approvedAt) : "—"}</td>
                      <td>
                        <div className="admin-row-actions">
                          <button type="button" className="button button-outline" onClick={() => setPreview(student)}>
                            <FileText size={15} /> View sheet
                          </button>
                          <DecisionButton student={student} batch={batch} busy={decisions.busy} onDecide={(decision) => void decisions.decide(decision, [student])} />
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
      {modals}
    </>
  );
}

const DAYS_COLUMNS = ["Date", "Attendance", "Entry time", "Exit time", "Total hours", "Marked by", "Marked on", "Remark", "Actions"];

interface StudentDaysProps {
  student: AttendanceSummaryStudent;
  batch: InternshipBatch;
  busy: boolean;
  onDecide: (decision: Decision) => void;
  onPreview: () => void;
  // A day was corrected: the batch figures changed too
  onChanged: () => void;
}

// One student's every class date, to check and correct before approving
function StudentDays({ student, batch, busy, onDecide, onPreview, onChanged }: StudentDaysProps) {
  const detail = useAsync(() => attendanceApi.student(student.registrationId), [student.registrationId, student.approved]);
  const info = detail.loading || detail.error ? undefined : detail.data;
  const [editing, setEditing] = useState<MarkTarget | null>(null);
  const view = useListView<AttendanceDay>(info?.days ?? null, (day) => day.date, "", "days");
  const locked = Boolean(info?.approved ?? student.approved);
  const edit = (day: AttendanceDay) => setEditing({ ...day, registrationId: student.registrationId, studentName: student.studentName });

  return (
    <>
      <Panel
        title={student.studentName ?? "Student"}
        text="Attendance of every class date"
        actions={
          <>
            <Button className="button-outline" onClick={onPreview}>
              <FileText size={16} /> View sheet
            </Button>
            {locked ? (
              <Button className="button-outline" disabled={busy || !info} onClick={() => onDecide("reject")}>
                <Ban size={16} /> Reject
              </Button>
            ) : (
              <Button disabled={busy || !info?.canApprove} onClick={() => onDecide("approve")}>
                <Check size={16} /> Approve
              </Button>
            )}
          </>
        }
      >
        {info && !locked && !info.canApprove && info.approveBlockedReason && (
          <p className="att-note" role="note">
            {info.approveBlockedReason}
          </p>
        )}
        <DetailPills
          columns={3}
          items={[
            { label: "University reg. no.", value: student.universityRegistrationNumber },
            { label: "College", value: student.collegeName },
            { label: "Mobile", value: student.mobileNo },
            { label: "Present days", value: String(student.presentDays ?? 0) },
            { label: "Absent days", value: String(student.absentDays ?? 0) },
            { label: "Total hours", value: formatMinutes(student.totalMinutes ?? 0) },
            { label: "Attendance sheet", value: <StatusBadge status={locked ? "APPROVED" : "NOT_APPROVED"} /> },
            { label: "Approved on", value: locked ? formatDay(info?.approvedAt ?? student.approvedAt) : undefined },
            { label: "Approved by", value: info?.approvedByName },
          ]}
        />
      </Panel>
      <Panel
        title="Class dates"
        text={locked ? "Approved attendance is locked. Reject the sheet to correct a day." : "Open a date to correct it."}
        actions={
          !locked && (
            <Button disabled={!info} onClick={() => setEditing({ registrationId: student.registrationId, studentName: student.studentName, date: "", status: "NOT_MARKED" })}>
              <CalendarPlus size={16} /> Mark a date
            </Button>
          )
        }
      >
        {detail.error ? (
          <ErrorState title="Couldn't load the class dates" message={detail.error} onRetry={detail.reload} />
        ) : !info || !view.rows ? (
          <TableSkeleton headers={DAYS_COLUMNS} label="Loading class dates" />
        ) : info.days.length === 0 ? (
          <EmptyState text="This batch has no attendance yet." />
        ) : (
          <>
            <div className="admin-table-wrap">
              <table className={`admin-table ${locked ? "" : "has-actions"}`}>
                <thead>
                  <tr>
                    {DAYS_COLUMNS.filter((heading) => !locked || heading !== "Actions").map((heading) => (
                      <th key={heading}>{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map((day) => (
                    <tr key={day.date} {...rowLink(locked ? undefined : () => edit(day))}>
                      <td>{formatDay(day.date)}</td>
                      <td><StatusBadge status={day.status} /></td>
                      <td>{toTime(day.timeIn) || "—"}</td>
                      <td>{toTime(day.timeOut) || "—"}</td>
                      <td>{formatMinutes(day.totalMinutes)}</td>
                      <td>{day.markedByName ? `${day.markedByName}${day.source === "IMPORT" ? " (class list)" : ""}` : sourceLabel(day.source)}</td>
                      <td>{day.markedAt ? formatDay(day.markedAt) : "—"}</td>
                      <td>{day.remark || "—"}</td>
                      {!locked && (
                        <td>
                          <div className="admin-row-actions">
                            <button type="button" className="admin-icon-button" onClick={() => edit(day)} title="Edit" aria-label={`Edit ${formatDay(day.date)}`}>
                              <Pencil size={15} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination {...view.pagination} noun="dates" />
          </>
        )}
      </Panel>
      {editing && (
        <MarkStudentModal
          target={editing}
          batch={batch}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onChanged();
          }}
        />
      )}
    </>
  );
}
