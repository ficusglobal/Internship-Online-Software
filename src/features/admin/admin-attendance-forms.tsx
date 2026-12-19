import { Upload, UserCheck, UserX } from "lucide-react";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { attendanceApi, type AttendanceMark, type AttendanceStatus, type ImportResult, type SkippedStudent } from "../../lib/attendance-api";
import { classListProblem, formatDay, formatMinutes, minutesBetween, toTime } from "../../lib/attendance";
import type { InternshipBatch } from "../../lib/auth-api";
import { Modal } from "../../shared/components/modal";
import { toast } from "../../shared/components/toast";
import { DateTimeField } from "../../shared/components/date-time-field";
import { Button, Input } from "../../shared/components/ui";
import { FieldMessage, FormModal, todayIso, useAdminForm, type FieldErrors } from "./admin-ui";

const REMARK_MAX = 255;

// The default entry and exit time
const classTimes = (batch?: InternshipBatch) => ({ timeIn: toTime(batch?.classStartTime), timeOut: toTime(batch?.classEndTime) });

const dateProblem = (date: string) => (!date ? "Date is required" : date > todayIso() ? "The date cannot be in the future" : "");

// A time box that is only half filled in reports an empty value
const isHalfFilled = (form: EventTarget, name: string) => {
  const input = (form as HTMLFormElement).elements.namedItem(name);
  return input instanceof HTMLInputElement && input.validity.badInput;
};

function timeErrors(form: EventTarget, values: { timeIn: string; timeOut: string }): FieldErrors {
  const errors: FieldErrors = {};
  if (!values.timeIn) errors.timeIn = isHalfFilled(form, "timeIn") ? "Enter the full time" : "Entry time is required";
  if (!values.timeOut) errors.timeOut = isHalfFilled(form, "timeOut") ? "Enter the full time" : "Exit time is required";
  if (values.timeIn && values.timeOut && values.timeOut <= values.timeIn) errors.timeOut = "Exit time must be after the entry time";
  return errors;
}

// Present / Absent as two choice cards
function StatusChoice({ value, onChange }: { value: string; onChange: (value: "PRESENT" | "ABSENT") => void }) {
  return (
    <fieldset className="batch-timing admin-span-2">
      <legend>Attendance</legend>
      <div className="batch-timing-options">
        <label className={value === "PRESENT" ? "is-chosen" : ""}>
          <input type="radio" name="attendance-status" checked={value === "PRESENT"} onChange={() => onChange("PRESENT")} />
          <UserCheck size={18} aria-hidden="true" />
          <span>
            <strong>Present</strong>
            <small>With entry and exit time</small>
          </span>
        </label>
        <label className={value === "ABSENT" ? "is-chosen" : ""}>
          <input type="radio" name="attendance-status" checked={value === "ABSENT"} onChange={() => onChange("ABSENT")} />
          <UserX size={18} aria-hidden="true" />
          <span>
            <strong>Absent</strong>
            <small>No times, no hours</small>
          </span>
        </label>
      </div>
    </fieldset>
  );
}

interface TimeFieldsProps {
  form: { values: { timeIn: string; timeOut: string }; fields: FieldErrors; set: (key: "timeIn" | "timeOut") => (value: string) => void };
}

function TimeFields({ form }: TimeFieldsProps) {
  return (
    <>
      <label>
        Entry time *
        <DateTimeField type="time" name="timeIn" value={form.values.timeIn} onValueChange={form.set("timeIn")} />
        <FieldMessage name="timeIn" fields={form.fields} />
      </label>
      <label>
        Exit time *
        <DateTimeField type="time" name="timeOut" value={form.values.timeOut} onValueChange={form.set("timeOut")} />
        <FieldMessage name="timeOut" fields={form.fields} />
      </label>
    </>
  );
}

// Students an action left unchanged, with the API's reason for each
export function SkippedModal({ title, skipped, nameOf, onClose }: { title: string; skipped: SkippedStudent[]; nameOf: (registrationId: string) => string; onClose: () => void }) {
  return (
    <Modal title={title} description="These students were not changed." onClose={onClose}>
      <div className="ui-modal-body">
        <ul className="att-skipped">
          {skipped.map((item) => (
            <li key={item.registrationId}>
              <strong>{nameOf(item.registrationId)}</strong>
              <span>{item.reason}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="ui-modal-footer">
        <Button onClick={onClose} data-autofocus>
          Close
        </Button>
      </div>
    </Modal>
  );
}

interface BulkMarkModalProps {
  batch: InternshipBatch;
  date: string;
  registrationIds: string[];
  // All students of the batch that can be changed, not a selection
  everyone: boolean;
  // How many of them already have attendance on `date`
  alreadyMarked: number;
  onClose: () => void;
  onSaved: (date: string, skipped: SkippedStudent[]) => void;
}

// One date, entry time and exit time for many students (POST /admin/attendance/bulk)
export function BulkMarkModal({ batch, date, registrationIds, everyone, alreadyMarked, onClose, onSaved }: BulkMarkModalProps) {
  const form = useAdminForm({ status: "PRESENT", date, ...classTimes(batch), remark: "" });
  const present = form.values.status === "PRESENT";
  const count = registrationIds.length;
  const students = `${count} ${count === 1 ? "student" : "students"}`;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const v = form.values;
    const errors: FieldErrors = present ? timeErrors(event.currentTarget, v) : {};
    const problem = dateProblem(v.date);
    if (problem) errors.date = problem;
    const mark: AttendanceMark = {
      status: present ? "PRESENT" : "ABSENT",
      ...(present ? { timeIn: v.timeIn, timeOut: v.timeOut } : {}),
      remark: v.remark.trim() || undefined,
    };
    let saved = 0;
    let skipped: SkippedStudent[] = [];
    void form.save(
      errors,
      async () => {
        const result = await attendanceApi.markMany(batch.id, v.date, registrationIds.map((registrationId) => ({ registrationId, ...mark })));
        saved = result?.saved ?? 0;
        skipped = result?.skipped ?? [];
        // Nothing was saved: shown as the form's error, not as a success
        if (saved === 0 && skipped.length > 0) throw new Error(`No attendance was saved. ${skipped[0].reason}.`);
        toast.success(`${saved} ${saved === 1 ? "student" : "students"} marked ${present ? "present" : "absent"} for ${formatDay(v.date)}.`);
      },
      "",
      () => onSaved(v.date, skipped),
    );
  };

  return (
    <FormModal
      title={everyone ? "Mark attendance for all students" : "Mark attendance for selected students"}
      description={`${everyone ? "All " : ""}${students} of ${batch.batchName}`}
      onClose={onClose}
      onSubmit={submit}
      busy={form.busy}
      formError={form.formError}
      submitLabel={`Mark ${students} ${present ? "present" : "absent"}`}
    >
      <div className="admin-grid">
        <StatusChoice value={form.values.status} onChange={form.set("status")} />
        <label className="admin-span-2">
          Date *
          <DateTimeField max={todayIso()} value={form.values.date} onValueChange={form.set("date")} clearable={false} />
          <FieldMessage name="date" fields={form.fields} />
        </label>
        {present && <TimeFields form={form} />}
        <label className="admin-span-2">
          Remark
          <Input maxLength={REMARK_MAX} value={form.values.remark} onChange={form.change("remark")} placeholder="Optional" />
          <FieldMessage name="remark" fields={form.fields} />
        </label>
      </div>
      {alreadyMarked > 0 && form.values.date === date && (
        <p className="att-note" role="note">
          {alreadyMarked === 1 ? "1 of these students already has" : `${alreadyMarked} of these students already have`} attendance on this date. Saving replaces it.
        </p>
      )}
    </FormModal>
  );
}

export interface MarkTarget {
  registrationId: string;
  studentName?: string;
  // Empty: the date is chosen in the form
  date: string;
  // What is saved for that date now
  status: AttendanceStatus;
  timeIn?: string;
  timeOut?: string;
  totalMinutes?: number;
  remark?: string;
}

// One student on one date (PUT /admin/attendance/{registrationId}?date=). Only what changed is sent.
export function MarkStudentModal({ target, batch, onClose, onSaved }: { target: MarkTarget; batch?: InternshipBatch; onClose: () => void; onSaved: () => void }) {
  const wasPresent = target.status === "PRESENT";
  const saved = { timeIn: toTime(target.timeIn), timeOut: toTime(target.timeOut), remark: target.remark ?? "" };
  const span = minutesBetween(saved.timeIn, saved.timeOut);
  // The class list's duration can differ from exit minus entry; then it is shown, otherwise the box is empty
  const savedMinutes = wasPresent && target.totalMinutes !== undefined && target.totalMinutes !== span ? String(target.totalMinutes) : "";
  const form = useAdminForm({
    // Opening an absent or unmarked student is meant to mark them present
    status: "PRESENT",
    date: target.date,
    ...(wasPresent ? { timeIn: saved.timeIn, timeOut: saved.timeOut } : classTimes(batch)),
    minutes: savedMinutes,
    remark: saved.remark,
  });
  const v = form.values;
  const present = v.status === "PRESENT";
  const between = minutesBetween(v.timeIn, v.timeOut);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const errors: FieldErrors = present ? timeErrors(event.currentTarget, v) : {};
    const problem = dateProblem(v.date);
    if (problem) errors.date = problem;
    const minutes = v.minutes.trim();
    if (present && minutes && (!/^\d+$/.test(minutes) || Number(minutes) < 1 || Number(minutes) > 1440)) errors.minutes = "Enter whole minutes, 1 to 1440";

    const mark: AttendanceMark = {};
    if (present) {
      if (!wasPresent) mark.status = "PRESENT";
      const timesChanged = !wasPresent || v.timeIn !== saved.timeIn || v.timeOut !== saved.timeOut;
      if (timesChanged) Object.assign(mark, { timeIn: v.timeIn, timeOut: v.timeOut });
      // Changed times recalculate the minutes, so minutes shown in the box are sent along with them;
      // an emptied box goes back to exit minus entry
      if (minutes && (timesChanged || minutes !== savedMinutes)) mark.totalMinutes = Number(minutes);
      else if (!minutes && savedMinutes && !timesChanged) mark.totalMinutes = between;
    } else if (target.status !== "ABSENT") mark.status = "ABSENT";
    if (v.remark.trim() !== saved.remark) mark.remark = v.remark.trim();

    if (Object.keys(errors).length === 0 && Object.keys(mark).length === 0) {
      onClose();
      return;
    }
    void form.save(errors, () => attendanceApi.markOne(target.registrationId, v.date, mark), present ? "Attendance saved: present." : "Attendance saved: absent.", onSaved);
  };

  return (
    <FormModal
      title={`${wasPresent ? "Edit" : "Mark"} attendance`}
      description={[target.studentName, target.date && formatDay(target.date)].filter(Boolean).join(" · ")}
      onClose={onClose}
      onSubmit={submit}
      busy={form.busy}
      formError={form.formError}
      submitLabel={wasPresent && present ? "Save changes" : present ? "Mark present" : "Mark absent"}
    >
      <div className="admin-grid">
        <StatusChoice value={v.status} onChange={form.set("status")} />
        {!target.date && (
          <label className="admin-span-2">
            Date *
            <DateTimeField max={todayIso()} value={v.date} onValueChange={form.set("date")} clearable={false} />
            <FieldMessage name="date" fields={form.fields} />
          </label>
        )}
        {present && (
          <>
            <TimeFields form={form} />
            <label className="admin-span-2">
              Total class minutes
              <Input inputMode="numeric" value={v.minutes} onChange={form.change("minutes")} placeholder="Empty = exit time minus entry time" />
              <small className="admin-subtext">
                {v.minutes.trim() ? "Used instead of exit time minus entry time." : between !== undefined && between > 0 ? `${formatMinutes(between)} hours` : "Calculated from the two times."}
              </small>
              <FieldMessage name="minutes" fields={form.fields} />
            </label>
          </>
        )}
        <label className="admin-span-2">
          Remark
          <Input maxLength={REMARK_MAX} value={v.remark} onChange={form.change("remark")} placeholder="Optional, e.g. Network issue" />
          <FieldMessage name="remark" fields={form.fields} />
        </label>
      </div>
    </FormModal>
  );
}

// "42 present, 8 absent. …": what an uploaded class list changed
const importSummary = (result: ImportResult) =>
  [
    `Class list saved: ${result.presentCount} present, ${result.absentCount} absent.`,
    result.keptManualCount > 0 && `${result.keptManualCount} marked by the super admin were kept.`,
    result.lockedApprovedCount > 0 && `${result.lockedApprovedCount} approved were not changed.`,
  ]
    .filter(Boolean)
    .join(" ");

// One date's Meet / Zoom list (POST /attendance/import)
export function UploadListModal({ batch, date, onClose, onSaved }: { batch: InternshipBatch; date: string; onClose: () => void; onSaved: (date: string, result: ImportResult) => void }) {
  const form = useAdminForm({ date });
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const errors: FieldErrors = {};
    const problem = dateProblem(form.values.date);
    if (problem) errors.date = problem;
    const wrongFile = classListProblem(file);
    setFileError(wrongFile);
    if (wrongFile) errors.file = wrongFile;
    let result: ImportResult | undefined;
    void form.save(
      errors,
      async () => {
        result = await attendanceApi.importList(batch.id, form.values.date, file as File);
        toast.success(importSummary(result));
      },
      "",
      () => result && onSaved(form.values.date, result),
    );
  };

  return (
    <FormModal title="Upload class list" description={`Google Meet or Zoom attendance of ${batch.batchName}`} onClose={onClose} onSubmit={submit} busy={form.busy} formError={form.formError} submitLabel="Upload list">
      <label>
        Class date *
        <DateTimeField max={todayIso()} value={form.values.date} onValueChange={form.set("date")} clearable={false} />
        <FieldMessage name="date" fields={form.fields} />
      </label>
      <label>
        Class list *
        <span className="att-file">
          <Upload size={18} aria-hidden="true" />
          <span>{file ? file.name : "Choose an .xlsx or .csv file (up to 1 MB)"}</span>
          <input
            type="file"
            accept=".xlsx,.csv"
            onChange={(event) => {
              const chosen = event.target.files?.[0] ?? null;
              setFile(chosen);
              setFileError(chosen ? classListProblem(chosen) : "");
            }}
          />
        </span>
        <FieldMessage name="file" fields={fileError ? { file: fileError } : {}} />
      </label>
      <p className="att-note is-info" role="note">
        The file needs a column whose heading contains “email”. Paid students in the list become present, the others absent. Students the super admin already marked for
        this date are not changed.
      </p>
    </FormModal>
  );
}
