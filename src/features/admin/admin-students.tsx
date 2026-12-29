import { lazy, Suspense, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Banknote, BookOpen, Building2, CreditCard, Download, ExternalLink, Eye, FileCheck2, FileText, FilePlus2, FileUp, GraduationCap, LoaderCircle, Mail, MessageCircle, Pencil, Phone, Search, Send, UserRound } from "lucide-react";
import {
  acceptanceLetterApi,
  ApiError,
  authApi,
  consentApi,
  masterDataApi,
  whatsappGroupApi,
  type AcceptanceLetter,
  type ConsentSummary,
  type StudentDetails,
  type StudentGroup,
} from "../../lib/auth-api";
import { adminApi, type StudentUpdateInput } from "../../lib/admin-api";
import { consentReady, openFile } from "../../lib/consent";
import { adminPaymentApi, cafePaymentApi, formatRupees, methodLabel, type CafeCashInfo } from "../../lib/payments-api";
import { DateTimeField } from "../../shared/components/date-time-field";
import { Modal } from "../../shared/components/modal";
import { ConsentUpload } from "../consent/consent-upload";
import "../../styles/cash.css";
import { useAsync } from "../../lib/use-async";
import { toast } from "../../shared/components/toast";
import { ErrorState } from "../../shared/components/error-state";
import { Skeleton, SkeletonRegion } from "../../shared/components/skeleton";
import { Button, Input } from "../../shared/components/ui";
import { DropdownSelector } from "../../shared/components/dropdown-selector";
import { MOBILE_PATTERN } from "../registration/use-mobile-availability";
import { StudentPhoto } from "../../shared/components/student-photo";
import { DetailPill } from "../../shared/components/detail-pills";
import { COURSE_LABEL } from "../../constants/labels";
import { Avatar, CopyButton, describeError, FieldMessage, FormAlert, FormModal, optionsOf, Panel, StatusBadge, useAdminForm, type FieldErrors } from "./admin-ui";

const PAID_STATUSES = new Set(["ENROLLED", "IN_PROGRESS", "COMPLETED"]);

// The printable letter (with its QR code) is loaded only when a letter is opened
const LetterPreviewModal = lazy(() => import("../letter/letter-preview-modal").then((module) => ({ default: module.LetterPreviewModal })));

interface Lookup {
  student: Partial<StudentDetails>;
  consent: ConsentSummary | null;
  letter: AcceptanceLetter | null;
  group: StudentGroup | null;
  // Why a part could not be shown (e.g. "not issued yet")
  notes: { consent?: string; letter?: string; group?: string };
}

// A 404 only means "not there yet"; anything else is shown as the error it is
const missing = (err: unknown, notFound: string) =>
  err instanceof ApiError && err.status === 404 ? notFound : describeError(err).message;

async function lookUp(id: string): Promise<Lookup> {
  const student = await authApi.getStudentById(id);
  const result: Lookup = { student, consent: null, letter: null, group: null, notes: {} };
  const registrationId = student.registrationId;
  if (!registrationId) return result;
  const paid = PAID_STATUSES.has(student.registrationStatus ?? "");
  await Promise.all([
    consentApi
      .status(registrationId)
      .then((consent) => (result.consent = consent))
      .catch((err: unknown) => (result.notes.consent = describeError(err).message)),
    acceptanceLetterApi
      .getByRegistration(registrationId)
      .then((letter) => (result.letter = letter))
      .catch((err: unknown) => (result.notes.letter = missing(err, "Not issued yet (issued after payment)."))),
    paid
      ? whatsappGroupApi
          .forRegistration(registrationId)
          .then((group) => (result.group = group))
          .catch((err: unknown) => (result.notes.group = missing(err, "No group for this college and batch yet.")))
      : Promise.resolve((result.notes.group = "Available after payment.")),
  ]);
  return result;
}

const GENDERS: Record<string, string> = { MALE: "Male", FEMALE: "Female", OTHER: "Other" };

// SUPER_ADMIN and UNIVERSITY_ADMIN: GET /student/{id} accepts a student id or a user id (the id in the
// letter's QR code is the student id). Consent, letter and group use the "owner or admin" endpoints.
// `initialId` comes from the URL (/admin/students/:studentId); `onLookup` puts a new search in the URL,
// so a lookup can be bookmarked, shared and reached with the back button. `onBack` returns to the list.
// `canEdit` (SUPER_ADMIN) offers the Edit form.
// `cashAs`: who may take a cash payment for an unpaid student here: "admin" (SUPER_ADMIN, with receipt number and date)
// or "cafe" (the signed-in cyber cafe, its own students, when the admin allowed it cash).
export function StudentsSection({ initialId = "", onLookup, onBack, showLookup = true, backLabel = "All students", canEdit = false, cashAs }: { canEdit?: boolean; initialId?: string; onLookup?: (id: string) => void; onBack?: () => void; showLookup?: boolean; backLabel?: string; cashAs?: "admin" | "cafe" }) {
  const [id, setId] = useState(initialId);
  const [busy, setBusy] = useState(false);
  // A "no such student" answer is a normal outcome (plain message); anything else is a failed request (retryable)
  const [error, setError] = useState("");
  const [failure, setFailure] = useState("");
  const [lastQuery, setLastQuery] = useState("");
  const [result, setResult] = useState<Lookup | null>(null);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<"" | "cash" | "email" | "consent" | "letter">("");
  const [issuing, setIssuing] = useState(false);
  // The cafe's cash permission (only read on the cafe's own student page)
  const [cafeCash, setCafeCash] = useState<CafeCashInfo | null>(null);
  useEffect(() => {
    if (cashAs !== "cafe") return;
    cafePaymentApi
      .info()
      .then(setCafeCash)
      .catch(() => setCafeCash(null));
  }, [cashAs, result]);

  const search = async (value: string) => {
    const query = value.trim();
    if (!query) {
      setError("Enter a student ID or user ID.");
      return;
    }
    setBusy(true);
    setError("");
    setFailure("");
    setLastQuery(query);
    setResult(null);
    setEditing(false);
    try {
      setResult(await lookUp(query));
    } catch (err) {
      if (err instanceof ApiError && (err.status === 400 || err.status === 404)) setError("No student found with this ID.");
      else setFailure(describeError(err).message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    setId(initialId);
    if (initialId) void search(initialId);
    else {
      setResult(null);
      setError("");
      setFailure("");
    }
    // Runs when the URL names another student
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialId]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const query = id.trim();
    // A new id goes through the URL (which runs the search); the same id is searched again directly
    if (onLookup && query && query !== initialId) onLookup(query);
    else void search(id);
  };

  // POST /acceptance-letters/registrations/{id}: issues the letter of a paid registration (the same letter afterwards),
  // then shows it with its Download button
  const issueLetter = async () => {
    const registrationId = result?.student.registrationId;
    if (!registrationId || issuing) return;
    setIssuing(true);
    try {
      const letter = await acceptanceLetterApi.generate(registrationId);
      setResult((current) => (current ? { ...current, letter, notes: { ...current.notes, letter: undefined } } : current));
      toast.success(`Acceptance letter ${letter.letterNumber} is ready.`);
      setDialog("letter");
    } catch (err) {
      toast.error(describeError(err).message);
    } finally {
      setIssuing(false);
    }
  };

  const viewConsent = (registrationId: string) => {
    openFile(() => consentApi.download(registrationId)).catch((err: unknown) => toast.error(describeError(err).message));
  };

  return (
    <>
      {initialId && onBack && (
        <button type="button" className="admin-back" onClick={onBack}>
          <ArrowLeft size={16} /> {backLabel}
        </button>
      )}
      {showLookup && (
      <Panel title="Student lookup" text="Find a student by student ID (printed as the QR code on the acceptance letter) or user ID.">
        <form className="admin-lookup" onSubmit={submit}>
          <div className="admin-search">
            <Search size={16} />
            <input value={id} onChange={(event) => setId(event.target.value)} placeholder="Paste a student ID or user ID" aria-label="Student ID or user ID" />
          </div>
          <Button type="submit" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={16} /> : <Search size={16} />} Look up
          </Button>
        </form>
        {error && <FormAlert message={error} />}
      </Panel>
      )}
      {!showLookup && error && <FormAlert message={error} />}

      {busy && !result ? (
        <StudentProfileSkeleton />
      ) : failure ? (
        <ErrorState title="Couldn't load this student" message={failure} onRetry={() => void search(lastQuery)} />
      ) : (
        result && (
          <StudentProfileView
            result={result}
            onViewConsent={viewConsent}
            onEdit={canEdit && result.student.id ? () => setEditing(true) : undefined}
            onEmail={canEdit && result.student.id ? () => setDialog("email") : undefined}
            onUploadConsent={canEdit && result.student.registrationId ? () => setDialog("consent") : undefined}
            onAcceptCash={cashAs === "admin" || (cashAs === "cafe" && cafeCash?.cashAllowed) ? () => setDialog("cash") : undefined}
            cafeCash={cashAs === "cafe" ? cafeCash : null}
            onOpenLetter={() => setDialog("letter")}
            onIssueLetter={() => void issueLetter()}
            issuing={issuing}
          />
        )
      )}
      {dialog === "cash" && result?.student.registrationId && (
        <CashPaymentModal
          as={cashAs ?? "admin"}
          student={result.student}
          cafeCash={cafeCash}
          onClose={() => setDialog("")}
          onSaved={() => {
            setDialog("");
            void search(lastQuery || initialId);
          }}
        />
      )}
      {dialog === "letter" && result?.letter && (
        <Suspense fallback={null}>
          <LetterPreviewModal student={result.student} letter={result.letter} onClose={() => setDialog("")} />
        </Suspense>
      )}
      {dialog === "email" && result?.student.id && <EmailStudentModal studentId={result.student.id} student={result.student} onClose={() => setDialog("")} />}
      {dialog === "consent" && result?.student.registrationId && (
        <Modal title="Upload a consent letter for the student" description="It replaces the current file. Tick “Approve the letter now” to approve it in the same step." onClose={() => {
          setDialog("");
          void search(lastQuery || initialId);
        }}>
          <ConsentUpload registrationId={result.student.registrationId} adminApprove />
        </Modal>
      )}
      {editing && result?.student.id && (
        <EditStudentModal
          studentId={result.student.id}
          student={result.student}
          onClose={() => setEditing(false)}
          onSaved={(student) => {
            setEditing(false);
            // The answer is the whole record. It replaces the old one: a removed value is simply absent from it.
            setResult((current) => current && { ...current, student });
          }}
        />
      )}
    </>
  );
}

const SAME_TEXT = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

// The field a message-only error of PATCH /admin/students/{id} belongs to
const editErrorField = (err: unknown): FieldErrors => {
  if (!(err instanceof ApiError) || (err.status !== 400 && err.status !== 409)) return {};
  const key = /mobile/i.test(err.message)
    ? "mobileNo"
    : /e-?mail/i.test(err.message)
      ? "email"
      : /roll/i.test(err.message)
        ? "collegeRollNumber"
        : /date/i.test(err.message)
          ? "registrationDate"
          : /subject/i.test(err.message)
            ? "majorSubjectId"
            : /father/i.test(err.message)
              ? "fatherName"
              : /full name/i.test(err.message)
                ? "fullName"
                : "";
  return key ? { [key]: err.message } : {};
};

const NAME_MAX = 150;

interface EditStudentModalProps {
  studentId: string;
  student: Partial<StudentDetails>;
  onClose: () => void;
  onSaved: (student: Partial<StudentDetails>) => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Corrects the name, father's name, mobile number, email, major subject, college roll number and registration date; only
// what changed is sent. The university registration number cannot be edited.
function EditStudentModal({ studentId, student, onClose, onSaved }: EditStudentModalProps) {
  const subjects = useAsync(() => masterDataApi.majorSubjects());
  const saved = {
    fullName: student.fullName ?? "",
    fatherName: student.fatherName ?? "",
    mobileNo: student.mobileNo ?? "",
    email: student.email ?? "",
    collegeRollNumber: student.collegeRollNumber ?? "",
    registrationDate: student.registrationDate?.slice(0, 10) ?? "",
  };
  // majorSubjectId stays "" until another subject is chosen (the record carries only the subject's name)
  const form = useAdminForm({ ...saved, majorSubjectId: "" });
  const current = subjects.data?.find((item) => student.majorSubject && SAME_TEXT(item.name, student.majorSubject));
  const subjectId = form.values.majorSubjectId || (current ? String(current.id) : "");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const v = form.values;
    const body: StudentUpdateInput = {};
    if (v.fullName.trim() !== saved.fullName) body.fullName = v.fullName.trim();
    if (v.fatherName.trim() !== saved.fatherName) body.fatherName = v.fatherName.trim();
    if (v.mobileNo.trim() !== saved.mobileNo) body.mobileNo = v.mobileNo.trim();
    if (v.email.trim().toLowerCase() !== saved.email.toLowerCase()) body.email = v.email.trim();
    // "" removes the roll number
    if (v.collegeRollNumber.trim() !== saved.collegeRollNumber) body.collegeRollNumber = v.collegeRollNumber.trim();
    if (v.registrationDate && v.registrationDate !== saved.registrationDate) body.registrationDate = v.registrationDate;
    if (v.majorSubjectId && v.majorSubjectId !== String(current?.id)) body.majorSubjectId = Number(v.majorSubjectId);

    const errors: FieldErrors = {};
    if (body.fullName === "") errors.fullName = "Full name cannot be empty";
    if ((body.fullName?.length ?? 0) > NAME_MAX) errors.fullName = `Full name can be at most ${NAME_MAX} characters`;
    if ((body.fatherName?.length ?? 0) > NAME_MAX) errors.fatherName = `Father's name can be at most ${NAME_MAX} characters`;
    if (body.mobileNo !== undefined && !MOBILE_PATTERN.test(body.mobileNo)) errors.mobileNo = "Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9";
    if (body.email !== undefined && !EMAIL_PATTERN.test(body.email)) errors.email = "Enter a valid email address";
    if (body.collegeRollNumber && !/^\d{1,20}$/.test(body.collegeRollNumber)) errors.collegeRollNumber = "Digits only, up to 20";

    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }
    let updated: Partial<StudentDetails> = {};
    void form.save(
      errors,
      async () => {
        updated = await adminApi.updateStudent(studentId, body);
      },
      "Student details updated.",
      () => onSaved(updated),
      editErrorField,
    );
  };

  return (
    <FormModal title="Edit student details" size="lg" description="Only the fields you change are saved. The acceptance letter and its QR page show the corrected name at once." onClose={onClose} onSubmit={submit} busy={form.busy} formError={form.formError} submitLabel="Save changes">
      {subjects.error && <FormAlert message={`Major subjects could not be loaded: ${subjects.error}`} onRetry={subjects.reload} />}
      <div className="admin-grid">
        <label>
          Full name *
          <Input value={form.values.fullName} onChange={form.change("fullName")} />
          <FieldMessage name="fullName" fields={form.fields} />
        </label>
        <label>
          Father's name
          <Input value={form.values.fatherName} onChange={form.change("fatherName")} />
          <FieldMessage name="fatherName" fields={form.fields} />
        </label>
        <label>
          Mobile number *
          <Input inputMode="numeric" value={form.values.mobileNo} onChange={form.change("mobileNo")} />
          <small className="admin-subtext">The student signs in with the new number straight away.</small>
          <FieldMessage name="mobileNo" fields={form.fields} />
        </label>
        <label>
          Email *
          <Input type="email" value={form.values.email} onChange={form.change("email")} />
          <small className="admin-subtext">Must not be used by another account. Mails go to the new address.</small>
          <FieldMessage name="email" fields={form.fields} />
        </label>
        <label>
          University registration no.
          <Input value={student.registrationNumber ?? ""} readOnly disabled />
          <small className="admin-subtext">Cannot be changed.</small>
        </label>
        <label>
          College roll no.
          <Input inputMode="numeric" value={form.values.collegeRollNumber} onChange={form.change("collegeRollNumber")} />
          <small className="admin-subtext">Digits only. Empty removes it.</small>
          <FieldMessage name="collegeRollNumber" fields={form.fields} />
        </label>
        <label>
          Registration date
          <DateTimeField value={form.values.registrationDate} onValueChange={(value, incomplete) => !incomplete && form.set("registrationDate")(value)} aria-label="Registration date" clearable={false} />
          <small className="admin-subtext">Must be inside the batch's registration dates.</small>
          <FieldMessage name="registrationDate" fields={form.fields} />
        </label>
        <label>
          Major subject
          <DropdownSelector
            ariaLabel="Major subject"
            value={subjectId}
            onValueChange={form.set("majorSubjectId")}
            disabled={!subjects.data}
            options={optionsOf((subjects.data ?? []).filter((item) => item.isActive !== false || item.id === current?.id), (item) => item.name)}
            placeholder={subjects.loading ? "Loading subjects…" : student.majorSubject || "Select major subject"}
          />
          <FieldMessage name="majorSubjectId" fields={form.fields} />
        </label>
      </div>
    </FormModal>
  );
}

// Cash for an unpaid registration. Admin: POST /admin/registrations/{id}/cash-payment (receipt number, paid date and note
// optional). Cafe: POST /cyber-cafe/registrations/{id}/cash-payment (note only). The amount is set by the server.
function CashPaymentModal({ as, student, cafeCash, onClose, onSaved }: { as: "admin" | "cafe"; student: Partial<StudentDetails>; cafeCash: CafeCashInfo | null; onClose: () => void; onSaved: () => void }) {
  const form = useAdminForm({ receiptNumber: "", paidDate: "", note: "" });
  const amount = student.payableAmount ?? student.fee;
  const registrationDay = student.registrationDate?.slice(0, 10);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const v = form.values;
    let message = "";
    void form.save(
      {},
      async () => {
        const result =
          as === "admin"
            ? await adminPaymentApi.acceptCash(student.registrationId!, { receiptNumber: v.receiptNumber.trim(), paidDate: v.paidDate, note: v.note.trim() })
            : await cafePaymentApi.acceptCash(student.registrationId!, v.note);
        message = `Cash payment of ${formatRupees(result.amount ?? amount)} recorded${result.receiptNumber ? `. Receipt ${result.receiptNumber}` : ""}.`;
      },
      "",
      () => {
        toast.success(message);
        onSaved();
      },
    );
  };
  return (
    <FormModal
      title={`Accept ${amount != null ? formatRupees(amount) : "the payable amount"} in cash?`}
      description={`${student.fullName ?? "The student"} is marked as paid in cash and enrolled.${as === "cafe" && cafeCash?.remainingLimit != null ? ` You can still take ${formatRupees(cafeCash.remainingLimit)} in cash.` : ""}`}
      onClose={onClose}
      onSubmit={submit}
      busy={form.busy}
      formError={form.formError}
      submitLabel="Accept cash"
    >
      {as === "admin" && (
        <div className="admin-grid">
          <label>
            Receipt number
            <Input value={form.values.receiptNumber} onChange={form.change("receiptNumber")} maxLength={50} placeholder="Empty = created automatically" />
            <small className="admin-subtext">The paper receipt-book number, if there is one.</small>
          </label>
          <label>
            Paid on
            <DateTimeField value={form.values.paidDate} min={registrationDay} max={today} onValueChange={(value, incomplete) => !incomplete && form.set("paidDate")(value)} aria-label="Paid on" />
            <small className="admin-subtext">Today or earlier, not before the registration date. Empty = today.</small>
          </label>
        </div>
      )}
      <label>
        Note (optional)
        <Input value={form.values.note} onChange={form.change("note")} maxLength={250} placeholder={as === "admin" ? "e.g. Paid at office" : "e.g. Paid at shop"} />
      </label>
    </FormModal>
  );
}

// POST /admin/students/{id}/email, e.g. when a form was filled in wrongly
function EmailStudentModal({ studentId, student, onClose }: { studentId: string; student: Partial<StudentDetails>; onClose: () => void }) {
  const form = useAdminForm({ subject: "", message: "" });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const subject = form.values.subject.trim();
    const message = form.values.message.trim();
    const errors: FieldErrors = {};
    if (!subject) errors.subject = "Enter a subject";
    if (!message) errors.message = "Write the message";
    let sent = "";
    void form.save(
      errors,
      async () => {
        sent = (await adminApi.emailStudent(studentId, { subject, message }))?.message ?? "Email sent.";
      },
      "",
      () => {
        toast.success(sent);
        onClose();
      },
    );
  };
  return (
    <FormModal
      title={`Email ${student.fullName ?? "the student"}`}
      description={student.email ? `Sent to ${student.email}.` : undefined}
      onClose={onClose}
      onSubmit={submit}
      busy={form.busy}
      formError={form.formError}
      submitLabel="Send email"
    >
      <label>
        Subject *
        <Input value={form.values.subject} onChange={form.change("subject")} maxLength={200} placeholder="e.g. Please correct your form" />
        <FieldMessage name="subject" fields={form.fields} />
      </label>
      <label>
        Message *
        <textarea rows={6} maxLength={5000} value={form.values.message} onChange={form.change("message")} placeholder="e.g. Your college roll number is wrong…" />
        <FieldMessage name="message" fields={form.fields} />
      </label>
    </FormModal>
  );
}

interface StudentProfileViewProps {
  result: Lookup;
  onViewConsent: (registrationId: string) => void;
  onEdit?: () => void;
  onEmail?: () => void;
  onUploadConsent?: () => void;
  onAcceptCash?: () => void;
  // The cafe's own cash permission, to say why cash cannot be taken
  cafeCash?: CafeCashInfo | null;
  // Acceptance letter: show the issued one (with Download), or issue it for a paid registration
  onOpenLetter?: () => void;
  onIssueLetter?: () => void;
  issuing?: boolean;
}

function StudentProfileView({ result, onViewConsent, onEdit, onEmail, onUploadConsent, onAcceptCash, cafeCash, onOpenLetter, onIssueLetter, issuing = false }: StudentProfileViewProps) {
  const student = result.student;
  const paid = PAID_STATUSES.has(student.registrationStatus ?? "");
  const unpaid = student.registrationStatus === "REGISTERED";
  const amount = student.payableAmount ?? student.fee;
  const cashBlocked = !consentReady(result.consent) ? "Needs a consent letter that is not rejected." : undefined;
  const address = [student.collegeAddress, student.city, student.state, student.pincode].filter((part) => part?.trim()).join(", ");
  const department = student.departmentName ?? [student.department, student.departmentOther].filter(Boolean).join(" · ");

  return (
    <div className="student-view">
      <section className="student-hero">
        {student.registrationId ? (
          <StudentPhoto size={72} name={student.fullName} photoUrl={`/api/student/registrations/${encodeURIComponent(student.registrationId)}/photo`} />
        ) : (
          <Avatar name={student.fullName} size="lg" />
        )}
        <div className="student-hero-main">
          <div className="student-hero-title">
            <h2>{student.fullName ?? "Student"}</h2>
            <StatusBadge status={student.registrationStatus} />
            {onEdit && (
              <Button type="button" className="button-outline" onClick={onEdit}>
                <Pencil size={15} /> Edit
              </Button>
            )}
            {onEmail && (
              <Button type="button" className="button-outline" onClick={onEmail}>
                <Send size={15} /> Email student
              </Button>
            )}
          </div>
          <p className="student-hero-sub">{[student.courseName, student.batchName].filter(Boolean).join(" · ") || "No internship selected"}</p>
          <ul className="student-hero-contact">
            {student.email && (
              <li>
                <Mail size={14} /> <a href={`mailto:${student.email}`}>{student.email}</a>
              </li>
            )}
            {student.mobileNo && (
              <li>
                <Phone size={14} /> <a href={`tel:${student.mobileNo}`}>{student.mobileNo}</a>
              </li>
            )}
          </ul>
        </div>
        <dl className="student-hero-ids">
          {student.id && (
            <div className="detail-pill">
              <dt>Student ID</dt>
              <dd>
                <code>{student.id}</code> <CopyButton value={student.id} label="student ID" />
              </dd>
            </div>
          )}
          {student.registrationId && (
            <div className="detail-pill">
              <dt>Registration ID</dt>
              <dd>
                <code>{student.registrationId}</code> <CopyButton value={student.registrationId} label="registration ID" />
              </dd>
            </div>
          )}
        </dl>
      </section>

      {/* Where the student is in the process: consent, payment, letter and WhatsApp group */}
      <div className="student-status-row has-four">
        {!student.registrationId ? (
          <section className="student-card">
            <p className="admin-muted">This student has no internship registration.</p>
          </section>
        ) : (
          <>
            <StatusCard icon={<FileCheck2 size={16} />} title="Consent letter">
              {result.consent ? (
                result.consent.consentUploaded ? (
                  <>
                    <StatusBadge status={result.consent.consentStatus} />
                    {result.consent.rejectionReason && <p className="admin-muted">Reason: {result.consent.rejectionReason}</p>}
                    <Button type="button" className="button-outline" onClick={() => onViewConsent(student.registrationId!)}>
                      <Eye size={16} /> View file
                    </Button>
                  </>
                ) : (
                  <p className="admin-muted">Not uploaded yet.</p>
                )
              ) : (
                <p className="admin-muted">{result.notes.consent}</p>
              )}
              {onUploadConsent && student.registrationStatus !== "CANCELLED" && (
                <Button type="button" className="button-outline" onClick={onUploadConsent}>
                  <FileUp size={16} /> {result.consent?.consentUploaded ? "Upload new file" : "Upload letter"}
                </Button>
              )}
            </StatusCard>

            <StatusCard icon={<CreditCard size={16} />} title="Payment">
              {paid ? (
                <>
                  <StatusBadge status="PAID" />
                  <p className="admin-muted">
                    {[student.paymentMethod ? methodLabel(student.paymentMethod) : undefined, amount != null ? formatRupees(amount) : undefined].filter(Boolean).join(" · ") || "Paid"}
                  </p>
                </>
              ) : unpaid ? (
                <>
                  <StatusBadge status="PENDING" />
                  {amount != null && <p className="admin-muted">Payable: {formatRupees(amount)}</p>}
                  {onAcceptCash ? (
                    <>
                      <Button type="button" className="button-outline" onClick={onAcceptCash} disabled={Boolean(cashBlocked)}>
                        <Banknote size={16} /> Accept cash
                      </Button>
                      {cashBlocked && <p className="admin-muted">{cashBlocked}</p>}
                    </>
                  ) : (
                    cafeCash && !cafeCash.cashAllowed && <p className="admin-muted">Your cafe is not allowed to take cash: the student pays online.</p>
                  )}
                </>
              ) : (
                <p className="admin-muted">{student.registrationStatus === "CANCELLED" ? "Registration cancelled." : "—"}</p>
              )}
            </StatusCard>

            <StatusCard icon={<FileText size={16} />} title="Acceptance letter">
              {result.letter ? (
                <>
                  <p className="student-strong">{result.letter.letterNumber}</p>
                  {result.letter.generatedAt && <p className="admin-muted">Issued {new Date(result.letter.generatedAt).toLocaleDateString("en-IN")}</p>}
                  {onOpenLetter && (
                    <Button type="button" className="button-outline" onClick={onOpenLetter}>
                      <Download size={16} /> View / Download
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <p className="admin-muted">{paid ? "Not issued yet." : result.notes.letter}</p>
                  {/* Issued once the registration is paid (online or cash) */}
                  {paid && onIssueLetter && (
                    <Button type="button" onClick={onIssueLetter} disabled={issuing}>
                      {issuing ? <LoaderCircle className="spin" size={16} /> : <FilePlus2 size={16} />}
                      {issuing ? "Generating…" : "Generate letter"}
                    </Button>
                  )}
                </>
              )}
            </StatusCard>

            <StatusCard icon={<MessageCircle size={16} />} title="WhatsApp group">
              {result.group ? (
                <>
                  <p className="student-strong">{result.group.groupName}</p>
                  <a className="admin-link-text" href={result.group.groupUrl} target="_blank" rel="noopener noreferrer">
                    Open group <ExternalLink size={12} />
                  </a>
                </>
              ) : (
                <p className="admin-muted">{result.notes.group}</p>
              )}
            </StatusCard>
          </>
        )}
      </div>

      <div className="student-info-grid">
        <InfoCard icon={<UserRound size={16} />} title="Personal">
          <DetailPill label="Full name" value={student.fullName} />
          <DetailPill label="Father's name" value={student.fatherName} />
          <DetailPill label="Gender" value={student.gender ? GENDERS[student.gender] ?? student.gender : undefined} />
          <DetailPill label="Mobile" value={student.mobileNo} />
          <DetailPill label="Email" value={student.email} wide />
        </InfoCard>

        <InfoCard icon={<GraduationCap size={16} />} title="Academic">
          <DetailPill label="Degree" value={student.degree} />
          <DetailPill label="Department" value={department} />
          <DetailPill label="Semester" value={student.semester ? String(student.semester) : undefined} />
          <DetailPill label="Academic session" value={student.academicSession} />
          <DetailPill label="Major subject" value={student.majorSubject} wide />
          <DetailPill label="University registration no." value={student.registrationNumber} />
          <DetailPill label="College roll no." value={student.collegeRollNumber} />
        </InfoCard>

        <InfoCard icon={<Building2 size={16} />} title="College">
          <DetailPill label="College" value={student.collegeName && (student.collegeCode ? `${student.collegeName} (${student.collegeCode})` : student.collegeName)} wide />
          {student.universityName && <DetailPill label="University" value={student.universityName} wide />}
          <DetailPill label="Address" value={address} wide />
        </InfoCard>

        <InfoCard icon={<BookOpen size={16} />} title="Internship">
          <DetailPill label={COURSE_LABEL} value={student.courseName} />
          <DetailPill label="Batch" value={student.batchName} />
          <DetailPill label="Internship registration no." value={student.internshipRegistrationNumber} />
          <DetailPill label="Status" value={student.registrationStatus ? <StatusBadge status={student.registrationStatus} /> : undefined} />
        </InfoCard>
      </div>
    </div>
  );
}

function InfoCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="student-card">
      <h3>
        {icon} {title}
      </h3>
      <dl className="detail-pills cols-2">{children}</dl>
    </section>
  );
}

function StatusCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="student-card">
      <h3>
        {icon} {title}
      </h3>
      <div className="student-status-body">{children}</div>
    </section>
  );
}

// The profile's shape (header, three status cards, four info cards) so nothing moves when the data arrives
function StudentProfileSkeleton() {
  const card = (rows: number, key: string) => (
    <section className="student-card" key={key}>
      <Skeleton width={140} height={20} />
      <div className="detail-pills cols-2">
        {Array.from({ length: rows }, (_, index) => (
          <Skeleton key={index} height={58} radius={14} />
        ))}
      </div>
    </section>
  );
  return (
    <SkeletonRegion label="Loading student" className="student-view">
      <section className="student-hero">
        <Skeleton width={64} height={64} radius="full" />
        <div>
          <Skeleton width={260} height={26} />
          <Skeleton width={200} height={14} style={{ marginTop: 10 }} />
          <Skeleton width={320} height={14} style={{ marginTop: 14 }} />
        </div>
        <div className="student-hero-ids">
          <Skeleton height={34} />
          <Skeleton height={34} />
        </div>
      </section>
      <div className="student-status-row">
        {[0, 1, 2].map((index) => (
          <section className="student-card" key={index}>
            <Skeleton width={150} height={20} />
            <Skeleton width={90} height={22} radius={999} />
            <Skeleton width={110} height={40} radius={10} />
          </section>
        ))}
      </div>
      <div className="student-info-grid">
        {card(5, "personal")}
        {card(7, "academic")}
        {card(3, "college")}
        {card(4, "internship")}
      </div>
    </SkeletonRegion>
  );
}
