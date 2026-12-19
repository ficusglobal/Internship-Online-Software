import { useEffect, useRef, useState, type FormEvent } from "react";
import { adminApi, type AdminBatch, type AdminCourse, type BatchCreateInput, type BatchUpdateInput } from "../../lib/admin-api";
import { ApiError } from "../../lib/auth-api";
import { useUrlState } from "../../lib/use-url-state";
import { useListView } from "../../lib/use-list-view";
import { DropdownSelector } from "../../shared/components/dropdown-selector";
import { ErrorState } from "../../shared/components/error-state";
import { Pagination } from "../../shared/components/pagination";
import { TableSkeleton } from "../../shared/components/skeleton";
import { Input } from "../../shared/components/ui";
import { toast } from "../../shared/components/toast";
import { CalendarPlus, History, Info } from "lucide-react";
import { COURSE_LABEL, COURSES_LABEL } from "../../constants/labels";
import { toTime } from "../../lib/attendance";
import {
  ActiveBadge,
  AddButton,
  deactivateConfirm,
  deleteConfirm,
  describeError,
  EmptyState,
  FieldMessage,
  FormAlert,
  FormModal,
  Loading,
  optionalNumber,
  optionsOf,
  Panel,
  requiredErrors,
  RowActions,
  SearchInput,
  todayIso,
  useAdminForm,
  useRowAction,
  rowLink,
} from "./admin-ui";

const HOURS = ["theoryDurationHours", "practicalDurationHours", "reportPreparationHours", "totalDurationHours"] as const;
// The backend creates batches as OPEN and accepts any status text on update (stored in capitals); only OPEN takes registrations
const BATCH_STATUSES = ["OPEN", "CLOSED"];

const hoursOf = (value?: number) => (value === undefined || value === null ? "" : String(value));

// API date-times are India time without a zone: shown as they are ("2026-12-31T23:59:00" -> "31 Dec 2026, 11:59 pm")
const dateTime = (value?: string) => (value ? new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }) : "");
// The value of a datetime-local box
const toLocalInput = (value?: string) => value?.slice(0, 16) ?? "";

type CourseEditor = { course?: AdminCourse } | null;
type BatchEditor = { batch?: AdminBatch } | null;

export function CoursesSection() {
  const [courses, setCourses] = useState<AdminCourse[] | null>(null);
  const [courseError, setCourseError] = useState("");
  const [courseKey, setCourseKey] = useState(0);
  const [courseEditor, setCourseEditor] = useState<CourseEditor>(null);
  // The batch list's course filter lives in the URL (?course=)
  const [{ course: courseId }, setCourseFilter] = useUrlState({ course: "" });
  const setCourseId = (value: string) => setCourseFilter({ course: value });
  const [batches, setBatches] = useState<AdminBatch[] | null>(null);
  const [batchError, setBatchError] = useState("");
  const [batchKey, setBatchKey] = useState(0);
  const [batchEditor, setBatchEditor] = useState<BatchEditor>(null);
  const rows = useRowAction();
  const latestCourses = useRef(0);
  const latestBatches = useRef(0);

  useEffect(() => {
    const request = ++latestCourses.current;
    setCourseError("");
    adminApi
      .courses()
      .then((list) => request === latestCourses.current && setCourses(list))
      .catch((err: unknown) => request === latestCourses.current && setCourseError(describeError(err).message));
  }, [courseKey]);

  useEffect(() => {
    const request = ++latestBatches.current;
    setBatches(null);
    setBatchError("");
    adminApi
      .batches(optionalNumber(courseId))
      .then((list) => request === latestBatches.current && setBatches(list))
      .catch((err: unknown) => request === latestBatches.current && setBatchError(describeError(err).message));
  }, [courseId, batchKey]);

  const reloadCourses = () => setCourseKey((key) => key + 1);
  // A course rename shows in the batch list too
  const reloadBatches = () => setBatchKey((key) => key + 1);

  const courseView = useListView(courses, (course) => [course.name, course.code, course.description].filter(Boolean).join(" "));
  const batchView = useListView(batches, (batch) => [batch.batchName, batch.course?.name, batch.status].filter(Boolean).join(" "), courseId, "batches");

  const toggleCourse = (course: AdminCourse) => {
    const active = course.isActive !== false;
    void rows
      .run(`course${course.id}`, () => adminApi.course.update(course.id, { isActive: !active }), active ? "Course deactivated." : "Course activated.", active ? deactivateConfirm("course", course.name, "will no longer be offered in the registration form.") : undefined)
      .then((ok) => ok && reloadCourses());
  };

  const removeCourse = (course: AdminCourse) => {
    void rows
      .run(`course${course.id}`, () => adminApi.course.remove(course.id), "Course deleted.", deleteConfirm("course", course.name))
      .then((ok) => {
        if (!ok) return;
        if (courseId === String(course.id)) setCourseId("");
        reloadCourses();
      });
  };

  const toggleBatch = (batch: AdminBatch) => {
    const active = batch.isActive !== false;
    void rows
      .run(`batch${batch.id}`, () => adminApi.batch.update(batch.id, { isActive: !active }), active ? "Batch deactivated." : "Batch activated.", active ? deactivateConfirm("batch", batch.batchName, "will no longer be offered in the registration form.") : undefined)
      .then((ok) => ok && reloadBatches());
  };

  const removeBatch = (batch: AdminBatch) => {
    void rows
      .run(`batch${batch.id}`, () => adminApi.batch.remove(batch.id), "Batch deleted.", deleteConfirm("batch", batch.batchName))
      .then((ok) => ok && reloadBatches());
  };

  return (
    <>
      <Panel
        title={COURSES_LABEL}
        text="Courses are shared by all universities. Inactive courses are hidden from the registration form."
        actions={<AddButton label="Add course" onClick={() => setCourseEditor({})} />}
      >
        {courseError ? (
          <ErrorState title="Couldn't load courses" message={courseError} onRetry={reloadCourses} />
        ) : courses === null ? (
          <TableSkeleton headers={["Name", "Code", "Theory hours", "Practical hours", "Report hours", "Total hours", "Status", "Actions"]} rows={2} rowHeight={57} toolbar label="Loading courses" />
        ) : courses.length === 0 ? (
          <EmptyState text="No courses yet." actionLabel="Add course" onAction={() => setCourseEditor({})} />
        ) : courseView.rows ? (
          <>
            <div className="admin-toolbar">
              <SearchInput value={courseView.query} onChange={courseView.setQuery} placeholder="Search courses by name or code" label="Search courses" />
            </div>
            {courseView.matches === 0 ? (
              <EmptyState text={`No courses match “${courseView.query.trim()}”.`} />
            ) : (
              <>
                <div className="admin-table-wrap">
                  <table className="admin-table has-actions">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Code</th>
                        <th>Theory hours</th>
                        <th>Practical hours</th>
                        <th>Report hours</th>
                        <th>Total hours</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {courseView.rows.map((course) => (
                        <tr key={course.id} {...rowLink(() => setCourseEditor({ course }))}>
                          <td>{course.name}</td>
                          <td className="admin-nowrap">{course.code}</td>
                          <td>{course.theoryDurationHours ?? 0}</td>
                          <td>{course.practicalDurationHours ?? 0}</td>
                          <td>{course.reportPreparationHours ?? 0}</td>
                          <td>{course.totalDurationHours ?? "—"}</td>
                          <td><ActiveBadge active={course.isActive} /></td>
                          <td>
                            <RowActions
                              busy={rows.busyKey === `course${course.id}`}
                              active={course.isActive}
                              onEdit={() => setCourseEditor({ course })}
                              onToggle={() => toggleCourse(course)}
                              onDelete={() => removeCourse(course)}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination {...courseView.pagination} noun="courses" />
              </>
            )}
          </>
        ) : null}
      </Panel>

      <Panel
        title="Batches"
        text="Students can join a batch while it is active and OPEN, inside its registration dates and until its seats are full."
        actions={<AddButton label="Add batch" onClick={() => setBatchEditor({})} />}
      >
        <div className="admin-toolbar">
          <label>
            {COURSE_LABEL}
            <DropdownSelector ariaLabel={COURSE_LABEL} value={courseId} onValueChange={setCourseId} options={optionsOf(courses ?? [], (course) => course.name, "All courses")} />
          </label>
          <SearchInput value={batchView.query} onChange={batchView.setQuery} placeholder="Search batches by name or course" label="Search batches" />
        </div>

        {batchError ? (
          <ErrorState title="Couldn't load batches" message={batchError} onRetry={reloadBatches} />
        ) : batches === null ? (
          <TableSkeleton headers={["Batch", COURSE_LABEL, "Start date", "End date", "Registration opens", "Registration closes", "Fee", "Max students", "Class time", "Supervisor", "Status", "Batch status", "Actions"]} rows={4} rowHeight={57} label="Loading batches" />
        ) : batches.length === 0 ? (
          <EmptyState text={courseId ? "No batches for this course yet." : "No batches yet."} actionLabel="Add batch" onAction={() => setBatchEditor({})} />
        ) : batchView.rows && batchView.matches === 0 ? (
          <EmptyState text={`No batches match “${batchView.query.trim()}”.`} />
        ) : batchView.rows ? (
          <>
            <div className="admin-table-wrap">
              <table className="admin-table has-actions">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>{COURSE_LABEL}</th>
                    <th>Start date</th>
                    <th>End date</th>
                    <th>Registration opens</th>
                    <th>Registration closes</th>
                    <th>Fee</th>
                    <th>Max students</th>
                    <th>Class time</th>
                    <th>Supervisor</th>
                    <th>Status</th>
                    <th>Batch status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {batchView.rows.map((batch) => (
                    <tr key={batch.id} {...rowLink(() => setBatchEditor({ batch }))}>
                      <td>{batch.batchName}</td>
                      <td>{batch.course?.name ?? "—"}</td>
                      <td className="admin-nowrap">{batch.startDate ?? "—"}</td>
                      <td className="admin-nowrap">{batch.endDate ?? "—"}</td>
                      <td className="admin-nowrap">{dateTime(batch.registrationStartDate) || "Immediately"}</td>
                      <td className="admin-nowrap">{dateTime(batch.registrationEndDate) || "No end date"}</td>
                      <td>₹{batch.fee}</td>
                      <td>{batch.maxStudents ?? "No limit"}</td>
                      <td className="admin-nowrap">{batch.classStartTime || batch.classEndTime ? `${toTime(batch.classStartTime) || "—"} – ${toTime(batch.classEndTime) || "—"}` : "—"}</td>
                      <td>{batch.supervisorName || "—"}</td>
                      <td><ActiveBadge active={batch.isActive} /></td>
                      <td>{batch.status ?? "—"}</td>
                      <td>
                        <RowActions
                          busy={rows.busyKey === `batch${batch.id}`}
                          active={batch.isActive}
                          onEdit={() => setBatchEditor({ batch })}
                          onToggle={() => toggleBatch(batch)}
                          onDelete={() => removeBatch(batch)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination {...batchView.pagination} noun="batches" />
          </>
        ) : null}
      </Panel>

      {courseEditor && (
        <CourseModal
          course={courseEditor.course}
          onClose={() => setCourseEditor(null)}
          onSaved={() => {
            setCourseEditor(null);
            reloadCourses();
            reloadBatches();
          }}
        />
      )}
      {batchEditor && (
        <BatchModal
          batch={batchEditor.batch}
          courses={courses ?? []}
          batches={batches ?? []}
          defaultCourseId={courseId}
          onClose={() => setBatchEditor(null)}
          onSaved={() => {
            setBatchEditor(null);
            reloadBatches();
          }}
        />
      )}
    </>
  );
}

function CourseModal({ course, onClose, onSaved }: { course?: AdminCourse; onClose: () => void; onSaved: () => void }) {
  const editing = course !== undefined;
  const sum = (course?.theoryDurationHours ?? 0) + (course?.practicalDurationHours ?? 0) + (course?.reportPreparationHours ?? 0);
  const form = useAdminForm({
    name: course?.name ?? "",
    code: course?.code ?? "",
    description: course?.description ?? "",
    theoryDurationHours: hoursOf(course?.theoryDurationHours),
    practicalDurationHours: hoursOf(course?.practicalDurationHours),
    reportPreparationHours: hoursOf(course?.reportPreparationHours),
    // Left empty when it is just the sum, so changing a part keeps the total in step
    totalDurationHours: course && course.totalDurationHours !== sum ? hoursOf(course.totalDurationHours) : "",
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const v = form.values;
    const errors = requiredErrors(v, ["name", "code"], { name: "Course name", code: "Course code" });
    // The code becomes part of the acceptance letter number (FG/<college>/<course>/…), so letters cannot be issued with a "/"
    if (v.code.includes("/")) errors.code = "Course code cannot contain /";
    HOURS.forEach((key) => {
      if (v[key].trim() && !/^\d+$/.test(v[key].trim())) errors[key] = "Enter a whole number of hours (0 or more)";
    });
    const body = {
      name: v.name.trim(),
      code: v.code.trim(),
      description: v.description.trim(),
      theoryDurationHours: optionalNumber(v.theoryDurationHours),
      practicalDurationHours: optionalNumber(v.practicalDurationHours),
      reportPreparationHours: optionalNumber(v.reportPreparationHours),
      totalDurationHours: optionalNumber(v.totalDurationHours),
    };
    form.save(
      errors,
      () => (editing ? adminApi.course.update(course.id, body) : adminApi.course.create({ ...body, description: body.description || undefined })),
      editing ? "Course updated." : "Course added.",
      onSaved,
    );
  };

  return (
    <FormModal title={editing ? `Edit ${course.name}` : "Add a course"} onClose={onClose} onSubmit={submit} busy={form.busy} formError={form.formError} submitLabel={editing ? "Save changes" : "Add course"}>
      <div className="admin-grid">
        <label>
          Course name *
          <Input value={form.values.name} onChange={form.change("name")} />
          <FieldMessage name="name" fields={form.fields} />
        </label>
        <label>
          Course code *
          <Input value={form.values.code} onChange={form.change("code")} />
          <FieldMessage name="code" fields={form.fields} />
        </label>
        <label className="admin-span-2">
          Description
          <Input value={form.values.description} onChange={form.change("description")} />
        </label>
        <label>
          Theory hours
          <Input inputMode="numeric" value={form.values.theoryDurationHours} onChange={form.change("theoryDurationHours")} />
          <FieldMessage name="theoryDurationHours" fields={form.fields} />
        </label>
        <label>
          Practical hours
          <Input inputMode="numeric" value={form.values.practicalDurationHours} onChange={form.change("practicalDurationHours")} />
          <FieldMessage name="practicalDurationHours" fields={form.fields} />
        </label>
        <label>
          Report preparation hours
          <Input inputMode="numeric" value={form.values.reportPreparationHours} onChange={form.change("reportPreparationHours")} />
          <FieldMessage name="reportPreparationHours" fields={form.fields} />
        </label>
        <label>
          Total hours
          <Input inputMode="numeric" value={form.values.totalDurationHours} onChange={form.change("totalDurationHours")} placeholder="Empty = sum of the three" />
          <FieldMessage name="totalDurationHours" fields={form.fields} />
        </label>
      </div>
    </FormModal>
  );
}

interface BatchModalProps {
  batch?: AdminBatch;
  courses: AdminCourse[];
  // Already loaded batches, to catch a duplicate name before saving
  batches: AdminBatch[];
  // The course filter pre-fills a new batch
  defaultCourseId: string;
  onClose: () => void;
  onSaved: () => void;
}

// A registration date-time box is only half filled in: the browser reports it as empty, which must not read as "remove"
const isIncomplete = (form: EventTarget, name: string) => {
  const input = (form as HTMLFormElement).elements.namedItem(name);
  return input instanceof HTMLInputElement && input.validity.badInput;
};

// "winter  ai batch" is the same name as "Winter AI Batch"
const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();

// The day before an ISO date (YYYY-MM-DD)
const previousDay = (iso: string) => {
  const date = new Date(`${iso}T12:00:00`);
  date.setDate(date.getDate() - 1);
  return date.toISOString().slice(0, 10);
};

// The API refuses a past start date on create (POST) but accepts it in an update (PUT, only the fields sent change).
// So a backdated batch is created starting today and then moved to its real dates. If the second step fails, the
// batch exists with today's start date: the admin is told to fix it with Edit, instead of adding it twice.
async function createBackdated(body: BatchCreateInput): Promise<AdminBatch> {
  const today = todayIso();
  const created = await adminApi.batch.create({ ...body, startDate: today, endDate: body.endDate < today ? today : body.endDate });
  const id = created?.id ?? (await adminApi.batches(body.courseId)).find((item) => sameName(item.batchName, body.batchName))?.id;
  const realDates = { startDate: body.startDate, ...(body.endDate < today ? { endDate: body.endDate } : {}) };
  try {
    if (id === undefined) throw new Error("The new batch was not found in the list.");
    return await adminApi.batch.update(id, realDates);
  } catch (err) {
    toast.error(`The batch was added, but its start date is today (${describeError(err).message}). Open it with Edit and set the start date to ${body.startDate}.`);
    return created;
  }
}

function BatchModal({ batch, courses, batches, defaultCourseId, onClose, onSaved }: BatchModalProps) {
  const editing = batch !== undefined;
  // What the record holds now: an update sends only what differs from it
  const saved = {
    courseId: String(batch?.course?.id ?? ""),
    batchName: batch?.batchName ?? "",
    startDate: batch?.startDate?.slice(0, 10) ?? "",
    endDate: batch?.endDate?.slice(0, 10) ?? "",
    fee: batch && batch.fee !== undefined && batch.fee !== null ? String(batch.fee) : "",
    maxStudents: batch?.maxStudents ? String(batch.maxStudents) : "",
    status: batch?.status ?? "",
    registrationStartDate: toLocalInput(batch?.registrationStartDate),
    registrationEndDate: toLocalInput(batch?.registrationEndDate),
    classStartTime: toTime(batch?.classStartTime),
    classEndTime: toTime(batch?.classEndTime),
    supervisorName: batch?.supervisorName ?? "",
  };
  const form = useAdminForm({ ...saved, courseId: saved.courseId || defaultCourseId });
  const labels = { courseId: COURSE_LABEL, batchName: "Batch name", startDate: "Start date", endDate: "End date", fee: "Fee" };
  // A batch that already started, entered after the fact. The API refuses a past start date when a batch is
  // created but accepts it in an update, so such a batch is saved in two steps (see createBackdated).
  const [backdated, setBackdated] = useState(false);
  const today = todayIso();
  // Switching clears the start date's message from the other choice
  const chooseTiming = (value: boolean) => {
    setBackdated(value);
    form.set("startDate")(form.values.startDate);
  };
  // True while the closing date is being typed (not picked from the calendar)
  const typingClose = useRef(false);

  // The browser's calendar fills in the current time; a closing date picked there closes at the end of that day
  const changeClose = (value: string) => {
    const picked = !form.values.registrationEndDate && value && !typingClose.current;
    form.set("registrationEndDate")(picked ? `${value.slice(0, 10)}T23:59` : value);
  };

  const clearDates = () => {
    form.set("registrationStartDate")("");
    form.set("registrationEndDate")("");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const v = form.values;
    // Dates are required for a new batch; older batches may have none, and an update leaves empty dates unchanged
    const errors = requiredErrors(v, editing ? ["courseId", "batchName", "fee"] : ["courseId", "batchName", "startDate", "endDate", "fee"], labels);
    // A name is unique within its course (letter case and extra spaces do not count); the API answers 409 as well
    const renamed = !editing || v.batchName.trim() !== saved.batchName || v.courseId !== saved.courseId;
    if (renamed && v.batchName.trim() && batches.some((item) => item.id !== batch?.id && String(item.course?.id) === v.courseId && sameName(item.batchName, v.batchName))) {
      errors.batchName = `A batch with this name already exists in this ${COURSE_LABEL}`;
    }
    // A new batch starts in the past only as a backdated entry; an existing batch keeps its dates
    if (!editing && !backdated && v.startDate && v.startDate < today) errors.startDate = "Start date cannot be in the past. Choose “Backdated entry” for a batch that has already started.";
    if (!editing && backdated && v.startDate && v.startDate >= today) errors.startDate = "A backdated batch starts before today. Choose “New batch” for a start date from today on.";
    if (v.startDate && v.endDate && v.endDate < v.startDate) errors.endDate = "End date cannot be before the start date";
    if (v.fee.trim() && (!/^\d+(\.\d{1,2})?$/.test(v.fee.trim()) || Number(v.fee) <= 0)) errors.fee = "Enter a fee greater than 0 (up to 2 decimals)";
    if (v.maxStudents.trim() && (!/^\d+$/.test(v.maxStudents.trim()) || Number(v.maxStudents) < 1)) errors.maxStudents = "Enter a whole number, 1 or more";
    if (editing && !v.status.trim()) errors.status = "Status is required";
    const noDates = !v.registrationStartDate && !v.registrationEndDate;
    (["registrationStartDate", "registrationEndDate"] as const).forEach((key) => {
      if (isIncomplete(event.currentTarget, key)) errors[key] = "Enter the full date and time";
      // The API removes both dates or neither
      else if (saved[key] && !v[key] && !noDates) errors[key] = "One date cannot be removed on its own. Use “Clear dates” to remove both.";
    });
    if (v.registrationStartDate && v.registrationEndDate && v.registrationEndDate < v.registrationStartDate) {
      errors.registrationEndDate = "Registration end date cannot be before the registration start date";
    }
    const noClassTime = !v.classStartTime && !v.classEndTime;
    (["classStartTime", "classEndTime"] as const).forEach((key) => {
      if (isIncomplete(event.currentTarget, key)) errors[key] = "Enter the full time";
      // The two times are the default entry and exit time, so they are given (and removed) together
      else if (!v[key] && !noClassTime) errors[key] = "Enter both class times, or leave both empty";
    });
    if (v.classStartTime && v.classEndTime && v.classEndTime <= v.classStartTime) errors.classEndTime = "Class end time must be after the start time";

    const changed = (key: keyof typeof saved) => v[key].trim() !== saved[key];
    // A changed value, or undefined (= leave it as it is)
    const text = (key: keyof typeof saved) => (changed(key) ? v[key].trim() || undefined : undefined);
    const number = (key: keyof typeof saved) => optionalNumber(text(key) ?? "");
    const update: BatchUpdateInput = {
      courseId: number("courseId"),
      batchName: text("batchName"),
      startDate: text("startDate"),
      endDate: text("endDate"),
      fee: number("fee"),
      maxStudents: number("maxStudents"),
      status: text("status")?.toUpperCase(),
      registrationStartDate: text("registrationStartDate"),
      registrationEndDate: text("registrationEndDate"),
      clearMaxStudents: saved.maxStudents && !v.maxStudents.trim() ? true : undefined,
      // Sent as a pair, so the API always compares the two new times with each other
      ...(!noClassTime && (changed("classStartTime") || changed("classEndTime")) ? { classStartTime: v.classStartTime, classEndTime: v.classEndTime } : {}),
      clearClassTime: (saved.classStartTime || saved.classEndTime) && noClassTime ? true : undefined,
      supervisorName: changed("supervisorName") ? v.supervisorName.trim() : undefined,
      clearRegistrationDates: (saved.registrationStartDate || saved.registrationEndDate) && noDates ? true : undefined,
    };
    if (editing && Object.keys(errors).length === 0 && Object.values(update).every((value) => value === undefined)) {
      onClose();
      return;
    }
    void form.save(
      errors,
      () =>
        editing
          ? adminApi.batch.update(batch.id, update)
          : (backdated ? createBackdated : adminApi.batch.create)({
              courseId: Number(v.courseId),
              batchName: v.batchName.trim(),
              startDate: v.startDate,
              endDate: v.endDate,
              fee: Number(v.fee),
              maxStudents: optionalNumber(v.maxStudents),
              registrationStartDate: v.registrationStartDate || undefined,
              registrationEndDate: v.registrationEndDate || undefined,
              classStartTime: v.classStartTime || undefined,
              classEndTime: v.classEndTime || undefined,
              supervisorName: v.supervisorName.trim() || undefined,
            }),
      editing ? "Batch updated." : "Batch added.",
      onSaved,
      // 409: "A batch named '…' already exists in the course '…'"
      (err): Record<string, string> => (err instanceof ApiError && err.status === 409 ? { batchName: err.message } : {}),
    );
  };

  const statusOptions = form.values.status && !BATCH_STATUSES.includes(form.values.status) ? [...BATCH_STATUSES, form.values.status] : BATCH_STATUSES;

  return (
    <FormModal title={editing ? `Edit batch ${batch.batchName}` : "Add a batch"} onClose={onClose} onSubmit={submit} busy={form.busy} formError={form.formError} submitLabel={editing ? "Save changes" : "Add batch"}>
      <div className="admin-grid">
        <label>
          {COURSE_LABEL} *
          <DropdownSelector ariaLabel={COURSE_LABEL} value={form.values.courseId} onValueChange={form.set("courseId")} options={optionsOf(courses, (course) => course.name)} placeholder={`Select ${COURSE_LABEL}`} />
          <FieldMessage name="courseId" fields={form.fields} />
        </label>
        <label>
          Batch name *
          <Input value={form.values.batchName} onChange={form.change("batchName")} />
          <FieldMessage name="batchName" fields={form.fields} />
        </label>
        {!editing && (
          <fieldset className="batch-timing admin-span-2">
            <legend>When does this batch start?</legend>
            <div className="batch-timing-options">
              <label className={!backdated ? "is-chosen" : ""}>
                <input type="radio" name="batch-timing" checked={!backdated} onChange={() => chooseTiming(false)} />
                <CalendarPlus size={18} aria-hidden="true" />
                <span>
                  <strong>New batch</strong>
                  <small>Starts today or later</small>
                </span>
              </label>
              <label className={backdated ? "is-chosen" : ""}>
                <input type="radio" name="batch-timing" checked={backdated} onChange={() => chooseTiming(true)} />
                <History size={18} aria-hidden="true" />
                <span>
                  <strong>Backdated entry</strong>
                  <small>Already started, added now</small>
                </span>
              </label>
            </div>
            {backdated && (
              <p className="batch-timing-note" role="note">
                <Info size={16} aria-hidden="true" />
                <span>
                  The batch is first added with today&apos;s date, then its start date is changed to the past date you choose.
                  Both happen when you press “Add batch”. Students can register only while the batch is Open and inside its registration dates.
                </span>
              </p>
            )}
          </fieldset>
        )}
        <label>
          Start date{!editing && " *"}
          <Input type="date" min={editing || backdated ? undefined : today} max={!editing && backdated ? previousDay(today) : undefined} value={form.values.startDate} onChange={form.change("startDate")} />
          <FieldMessage name="startDate" fields={form.fields} />
        </label>
        <label>
          End date{!editing && " *"}
          <Input type="date" min={form.values.startDate || undefined} value={form.values.endDate} onChange={form.change("endDate")} />
          <FieldMessage name="endDate" fields={form.fields} />
        </label>
        <label>
          Fee (₹) *
          <Input inputMode="decimal" value={form.values.fee} onChange={form.change("fee")} />
          <FieldMessage name="fee" fields={form.fields} />
        </label>
        <div className="admin-field">
          <label>
            Maximum students
            <Input inputMode="numeric" value={form.values.maxStudents} onChange={form.change("maxStudents")} placeholder="No limit" />
            <FieldMessage name="maxStudents" fields={form.fields} />
          </label>
          {form.values.maxStudents && (
            <button type="button" className="admin-link" onClick={() => form.set("maxStudents")("")}>
              No limit
            </button>
          )}
        </div>
        <label>
          Registration opens
          <Input type="datetime-local" name="registrationStartDate" max="9999-12-31T23:59" value={form.values.registrationStartDate} onChange={form.change("registrationStartDate")} />
          <small className="admin-subtext">India time. Empty = open immediately.</small>
          <FieldMessage name="registrationStartDate" fields={form.fields} />
        </label>
        <label>
          Registration closes
          <Input
            type="datetime-local"
            name="registrationEndDate"
            min={form.values.registrationStartDate || undefined}
            max="9999-12-31T23:59"
            value={form.values.registrationEndDate}
            onKeyDown={() => (typingClose.current = true)}
            onPointerDown={() => (typingClose.current = false)}
            onChange={(event) => changeClose(event.target.value)}
          />
          <small className="admin-subtext">India time. Empty = open until you close the batch.</small>
          <FieldMessage name="registrationEndDate" fields={form.fields} />
        </label>
        {(form.values.registrationStartDate || form.values.registrationEndDate) && (
          <div className="admin-field admin-span-2">
            <button type="button" className="admin-link" onClick={clearDates}>
              Clear dates
            </button>
          </div>
        )}
        <label>
          Class start time
          <Input type="time" name="classStartTime" value={form.values.classStartTime} onChange={form.change("classStartTime")} />
          <small className="admin-subtext">India time. The default entry time in the attendance.</small>
          <FieldMessage name="classStartTime" fields={form.fields} />
        </label>
        <label>
          Class end time
          <Input type="time" name="classEndTime" value={form.values.classEndTime} onChange={form.change("classEndTime")} />
          <small className="admin-subtext">India time. The default exit time in the attendance.</small>
          <FieldMessage name="classEndTime" fields={form.fields} />
        </label>
        <label className="admin-span-2">
          Supervisor name
          <Input maxLength={150} value={form.values.supervisorName} onChange={form.change("supervisorName")} placeholder="e.g. Dr. R. K. Sharma" />
          <small className="admin-subtext">Printed as the signature on the attendance sheet.</small>
          <FieldMessage name="supervisorName" fields={form.fields} />
        </label>
        {editing && (
          <label>
            Status *
            <DropdownSelector ariaLabel="Status" value={form.values.status} onValueChange={form.set("status")} options={statusOptions.map((status) => ({ value: status, label: status }))} />
            <FieldMessage name="status" fields={form.fields} />
          </label>
        )}
      </div>
    </FormModal>
  );
}
