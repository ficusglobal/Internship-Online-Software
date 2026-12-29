import { ArrowRight, Award, CalendarCheck, Check, FileText, LogOut, type LucideIcon } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { studentAttendanceApi, type StudentLogSummary } from "../../lib/attendance-api";
import { acceptanceLetterApi, ApiError, authApi, consentApi, type AcceptanceLetter, type ConsentSummary, type StudentDetails } from "../../lib/auth-api";
import { ErrorState } from "../../shared/components/error-state";
import { Skeleton, SkeletonRegion } from "../../shared/components/skeleton";
import { Button } from "../../shared/components/ui";
import { BrandLogo } from "../../shared/components/brand-logo";
import { EmailNotice } from "../registration/email-notice";
import { ProfilePhoto } from "./profile-photo";
import { WhatsappGroupCard } from "./whatsapp-group-card";
import { DetailPills } from "../../shared/components/detail-pills";
import "../../styles/student-home.css";
import "../../styles/consent.css";
import { COURSE_LABEL_BILINGUAL } from "../../constants/labels";
import { internshipIsOver } from "./student-certificate-rules";

// Certificates are switched off for now: the card shows "Coming soon". Set to true to open them again
const CERTIFICATE_ENABLED: boolean = false;

const StudentCertificate = lazy(() => import("./student-certificate"));
const StudentAttendance = lazy(() => import("./student-attendance"));

interface StudentHomeProps {
  name: string;
  onOpenLetter: () => void;
  onLogout: () => void;
}

// The letter is issued once the fee is paid (ENROLLED or later)
const ISSUED_STATUSES = new Set(["ENROLLED", "IN_PROGRESS", "COMPLETED"]);

interface LetterStatus {
  letter: AcceptanceLetter | null;
  paid: boolean;
  // null when it could not be read (the rest of the page still works)
  consent: ConsentSummary | null;
  student: Partial<StudentDetails>;
}

interface JourneyStep {
  label: string;
  hindi: string;
  done: boolean;
  // A word under the step, e.g. the consent letter's review result
  note?: string;
  tone?: string;
  // The student has to do something here (shown in red), unlike a step that only waits for the admin
  todo?: boolean;
}

// The consent letter's review. "PENDING" is also reported before anything was uploaded.
function consentProgress(consent?: ConsentSummary | null): Pick<JourneyStep, "done" | "note" | "tone" | "todo"> {
  if (!consent) return { done: false };
  if (!consent.consentUploaded) return { done: false, note: "Upload now", tone: "bad", todo: true };
  if (consent.consentStatus === "APPROVED") return { done: true, note: "Approved", tone: "ok" };
  if (consent.consentStatus === "REJECTED") return { done: false, note: "Rejected, upload again", tone: "bad", todo: true };
  return { done: false, note: "Approval pending", tone: "warn" };
}

const GENDER_LABELS: Record<string, string> = { MALE: "Male", FEMALE: "Female", OTHER: "Other" };

// Student landing page after sign-in. Only the acceptance letter is available for now;
// the other options are placeholders until those screens are built.
export function StudentHome({ name, onOpenLetter, onLogout }: StudentHomeProps) {
  const [status, setStatus] = useState<LetterStatus | null>(null);
  // The failure message (empty = none); "Try again" runs the load again
  const [failed, setFailed] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [certificateOpen, setCertificateOpen] = useState(false);
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  // The student's internships with attendance; null while loading, "error" when they could not be read. Loaded on its
  // own, so a failure here never hides the rest of the page.
  const [logs, setLogs] = useState<StudentLogSummary[] | "error" | null>(null);
  const [logsKey, setLogsKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLogs(null);
    studentAttendanceApi
      .logs()
      .then((list) => active && setLogs(list ?? []))
      .catch(() => active && setLogs("error"));
    return () => {
      active = false;
    };
  }, [logsKey]);

  useEffect(() => {
    let active = true;
    setFailed("");
    setStatus(null);
    const load = async () => {
      try {
        const student = await authApi.getStudentDetails();
        let letter: AcceptanceLetter | null = null;
        try {
          letter = await acceptanceLetterApi.getMine();
        } catch (err) {
          if (!(err instanceof ApiError) || err.status !== 404) throw err;
        }
        const consent = student.registrationId ? await consentApi.status(student.registrationId).catch(() => null) : null;
        if (active) {
          setStatus({ letter, paid: ISSUED_STATUSES.has(student.registrationStatus ?? ""), consent, student });
        }
      } catch (err) {
        if (active) setFailed(err instanceof Error && err.message ? err.message : "We could not load your details.");
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const letterMessage = () => {
    if (!status) return "Checking your acceptance letter…";
    if (status.letter) return `Your acceptance letter is issued. Letter No. ${status.letter.letterNumber}.`;
    if (status.paid) return "Your acceptance letter is being prepared. If it does not appear soon, contact support.";
    if (status.student.registrationStatus === "CANCELLED") return "Your registration is cancelled. Please contact support.";
    return consentTodo
      ? "Your acceptance letter is not issued yet. Open it below to upload your consent letter and complete the payment."
      : "Your acceptance letter is not issued yet. Open it below to complete the payment.";
  };

  const student = status?.student;
  const paid = Boolean(status?.paid);
  const cancelled = student?.registrationStatus === "CANCELLED";
  const consentStep = consentProgress(status?.consent);
  const consentTodo = Boolean(consentStep.todo) && !cancelled;
  const paymentTodo = Boolean(status) && !paid && !cancelled;
  // What the student still has to do on the acceptance letter page
  const letterTodo = consentTodo
    ? `${status?.consent?.consentStatus === "REJECTED" ? "Upload a corrected consent letter" : "Upload your consent letter"}${paymentTodo ? " and complete the payment" : ""}`
    : paymentTodo
      ? "Complete the payment to get your letter"
      : "";

  // The certificate lives here (not on the acceptance letter page) and opens once the internship is over
  const certificateReady = CERTIFICATE_ENABLED && Boolean(status?.letter) && internshipIsOver(status?.letter?.batchEndDate);
  // Attendance sheets the admin has approved
  const readyLogs = Array.isArray(logs) ? logs.filter((log) => log.canDownload) : [];
  const options: Array<{ title: string; icon: LucideIcon; action?: () => void; text: string; soon?: boolean; openLabel?: string; todo?: boolean }> = [
    { title: "Acceptance letter", icon: FileText, action: onOpenLetter, text: letterTodo || "View and download your letter", openLabel: letterTodo ? "Complete now" : undefined, todo: Boolean(letterTodo) },
    {
      title: "Attendance sheet",
      icon: CalendarCheck,
      action: readyLogs.length ? () => setAttendanceOpen(true) : logs === "error" ? () => setLogsKey((key) => key + 1) : undefined,
      text: readyLogs.length
        ? "View and download your attendance sheet"
        : logs === "error"
          ? "Could not check your attendance sheet. Press to try again"
          : logs === null
            ? "Checking your attendance sheet…"
            : "Available after your attendance is approved",
      soon: false,
      openLabel: logs === "error" ? "Try again" : undefined,
    },
    {
      title: "Certificate",
      icon: Award,
      action: certificateReady ? () => setCertificateOpen(true) : undefined,
      text: certificateReady ? "View and download your certificate" : CERTIFICATE_ENABLED ? "Available after your internship is over" : "Your completion certificate will open here",
      soon: !CERTIFICATE_ENABLED,
    },
  ];

  // Where the student is: registered -> consent letter -> paid -> letter -> attendance approved -> certificate
  const journey: JourneyStep[] = [
    { label: "Registered", hindi: "पंजीकृत", done: Boolean(student) },
    { label: "Consent letter", hindi: "सहमति पत्र", ...(status ? consentStep : { done: false }), todo: consentTodo },
    { label: "Payment", hindi: "भुगतान", done: paid, note: paid ? "Paid" : paymentTodo ? "Pay now" : undefined, tone: paid ? "ok" : "bad", todo: paymentTodo },
    { label: "Acceptance letter", hindi: "स्वीकृति पत्र", done: Boolean(status?.letter) },
    { label: "Attendance", hindi: "उपस्थिति", done: readyLogs.length > 0 },
    { label: "Certificate", hindi: "प्रमाणपत्र", done: certificateReady },
  ];
  const current = journey.findIndex((step) => !step.done);
  const meta = student ? [student.courseName, student.batchName, student.collegeName].filter(Boolean) : [];

  return (
    <main className="student-home">
      <header className="student-home-header">
        <BrandLogo tagline />
        <Button className="button-outline" onClick={onLogout}>
          <LogOut size={16} /> Logout
        </Button>
      </header>

      <section className="student-home-body">
        <div className="home-hero">
          <div className="home-hero-orbs" aria-hidden="true">
            <i />
            <i />
          </div>
          <ProfilePhoto registrationId={student?.registrationId} name={student?.fullName || name} />
          <div className="home-hero-text">
            <span className="home-hero-hello">Welcome back / स्वागत है</span>
            <h1>{student?.fullName || name}</h1>
            {status ? (
              <>
                <div className="home-hero-chips">
                  {!paid && (
                    <span className={"student-chip is-bad"}>{cancelled ? "Cancelled" : "Payment pending"}</span>
                  )}
                  {status.letter && (
                    <span className="student-chip">
                      <FileText size={13} /> {status.letter.letterNumber}
                    </span>
                  )}
                </div>
                {meta.length > 0 && <p className="home-hero-meta">{meta.join("  ·  ")}</p>}
              </>
            ) : (
              <Skeleton height={16} width="70%" style={{ marginTop: 10 }} />
            )}
          </div>
        </div>

        {failed ? (
          <ErrorState title="We could not load your details" message={failed} onRetry={() => setReloadKey((key) => key + 1)} />
        ) : (
          <div className={`student-home-status ${status?.letter ? "is-issued" : status ? "action-note" : ""}`} role="status">
            {status ? letterMessage() : <Skeleton height={16} width="60%" />}
          </div>
        )}

        {/* Progress */}
        <ol className="student-journey" aria-label="Your progress">
          {journey.map((step, index) => (
            <li key={step.label} className={[step.done ? "is-done" : index === current ? "is-current" : "", step.todo ? "is-todo" : ""].filter(Boolean).join(" ")}>
              <span className="student-journey-dot">{step.done ? <Check size={14} /> : index + 1}</span>
              <span className="student-journey-label">
                {step.label}
                <small lang="hi">{step.hindi}</small>
                {step.note && <em className={`student-journey-note is-${step.tone}`}>{step.note}</em>}
              </span>
            </li>
          ))}
        </ol>

        <h2 className="student-home-heading">Quick actions / त्वरित विकल्प</h2>
        <div className="student-home-grid">
          {options.map((option, index) => {
            const Icon = option.icon;
            const available = Boolean(option.action);
            return (
              <button
                key={option.title}
                type="button"
                className={`student-home-card tone-${index % 4} ${available ? "" : "is-soon"} ${option.todo ? "is-todo" : ""}`}
                onClick={option.action}
                disabled={!available}
              >
                <span className="student-home-card-icon">
                  <Icon size={22} />
                </span>
                <span className="student-home-card-title">{option.title}</span>
                <span className={`student-home-card-text ${option.todo ? "action-note" : ""}`}>{option.text}</span>
                {available ? (
                  <span className={`student-home-open ${option.todo ? "action-button" : ""}`}>
                    {option.openLabel ?? "Open"} <ArrowRight size={14} />
                  </span>
                ) : (
                  option.soon !== false && <span className="student-home-soon">Coming soon</span>
                )}
              </button>
            );
          })}
        </div>

        {/* The group link is on the dashboard once paid (API guide: the dashboard is the main place) */}
        {paid && student?.registrationId && <WhatsappGroupCard registrationId={student.registrationId} />}

        {!cancelled && <EmailNotice registered />}

        {status ? <StudentProfile student={status.student} /> : !failed && <StudentProfileSkeleton />}
      </section>

      {attendanceOpen && readyLogs.length > 0 && (
        <Suspense fallback={null}>
          <StudentAttendance logs={readyLogs} student={student ?? {}} onClose={() => setAttendanceOpen(false)} />
        </Suspense>
      )}
      {certificateOpen && status?.letter && (
        <Suspense fallback={null}>
          <StudentCertificate student={status.student} letter={status.letter} onClose={() => setCertificateOpen(false)} />
        </Suspense>
      )}
    </main>
  );
}

// Profile from GET /student/me: personal, academic, college and internship details
function StudentProfile({ student }: { student: Partial<StudentDetails> }) {
  const rows: Array<[string, string | undefined]> = [
    ["Name / नाम", student.fullName],
    ["Father's name / पिता का नाम", student.fatherName],
    ["Gender / लिंग", student.gender ? GENDER_LABELS[student.gender] ?? student.gender : undefined],
    ["Email / ईमेल", student.email],
    ["Mobile / मोबाइल", student.mobileNo],
    ["College / कॉलेज", student.collegeName && (student.collegeCode ? `${student.collegeName} (${student.collegeCode})` : student.collegeName)],
    ["Degree / डिग्री", student.degree],
    ["Department / विभाग", student.departmentName ?? ([student.department, student.departmentOther].filter(Boolean).join(" · ") || undefined)],
    ["Semester / सेमेस्टर", student.semester ? String(student.semester) : undefined],
    ["Academic session / सत्र", student.academicSession],
    ["Major subject / मुख्य विषय", student.majorSubject],
    ["University registration no.", student.registrationNumber],
    ["College roll no.", student.collegeRollNumber],
    [COURSE_LABEL_BILINGUAL, student.courseName],
    ["Batch / बैच", student.batchName],
    ["Internship registration no.", student.internshipRegistrationNumber],
    ["Registration status / स्थिति", student.registrationStatus],
  ];
  return (
    <section className="student-profile" aria-label="My details">
      <div className="student-profile-head">
        <h2>My details / मेरी जानकारी</h2>
      </div>
      <DetailPills
        columns={3}
        items={rows.filter(([, value]) => value).map(([label, value]) => ({ label, value }))}
      />
    </section>
  );
}

// Same card as StudentProfile: heading, then label/value rows
function StudentProfileSkeleton() {
  return (
    <SkeletonRegion label="Loading your details" className="student-profile">
      <Skeleton width={180} height={22} />
      <div className="detail-pills cols-3">
        {Array.from({ length: 10 }, (_, index) => (
          <Skeleton key={index} height={58} radius={14} />
        ))}
      </div>
    </SkeletonRegion>
  );
}
