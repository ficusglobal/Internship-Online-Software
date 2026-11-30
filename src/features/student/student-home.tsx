import { ArrowRight, Award, BookOpen, CalendarCheck, Check, FileText, LogOut } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { acceptanceLetterApi, ApiError, authApi, type AcceptanceLetter, type StudentDetails } from "../../lib/auth-api";
import { ErrorState } from "../../shared/components/error-state";
import { Skeleton, SkeletonRegion } from "../../shared/components/skeleton";
import { Button } from "../../shared/components/ui";
import { BrandLogo } from "../../shared/components/brand-logo";
import { ProfilePhoto } from "./profile-photo";
import { DetailPills } from "../../shared/components/detail-pills";
import "../../styles/student-home.css";
import "../../styles/consent.css";
import { certificateAvailability, internshipIsOver } from "./student-certificate-rules";

const StudentCertificate = lazy(() => import("./student-certificate"));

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
  student: Partial<StudentDetails>;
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
        if (active) {
          setStatus({ letter, paid: ISSUED_STATUSES.has(student.registrationStatus ?? ""), student });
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
    return "Your acceptance letter is not issued yet. Open it below to upload your consent letter and pay the internship fee.";
  };

  // The certificate lives here (not on the acceptance letter page) and opens once the internship is over
  const certificateReady = Boolean(status?.letter) && internshipIsOver(status?.letter?.batchEndDate);
  const options = [
    { title: "Acceptance letter", icon: FileText, action: onOpenLetter, text: "View and download your letter" },
    {
      title: "Certificate",
      icon: Award,
      action: certificateReady ? () => setCertificateOpen(true) : undefined,
      text: certificateReady ? "View and download your certificate" : certificateAvailability(status?.letter?.batchEndDate),
      soon: false,
    },
    { title: "View course", icon: BookOpen, action: undefined, text: "Your course details" },
    { title: "View attendance", icon: CalendarCheck, action: undefined, text: "Your attendance record" },
  ];

  const student = status?.student;
  const paid = Boolean(status?.paid);
  const cancelled = student?.registrationStatus === "CANCELLED";
  // Where the student is: registered -> paid -> letter -> certificate
  const journey = [
    { label: "Registered", hindi: "पंजीकृत", done: Boolean(student) },
    { label: "Fee paid", hindi: "भुगतान", done: paid },
    { label: "Acceptance letter", hindi: "स्वीकृति पत्र", done: Boolean(status?.letter) },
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
                  <span className={`student-chip ${cancelled ? "is-bad" : paid ? "is-ok" : "is-warn"}`}>
                    {cancelled ? "Cancelled" : paid ? "Enrolled · fee paid" : "Payment pending"}
                  </span>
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
          <div className={`student-home-status ${status?.letter ? "is-issued" : ""}`} role="status">
            {status ? letterMessage() : <Skeleton height={16} width="60%" />}
          </div>
        )}

        {/* Progress */}
        <ol className="student-journey" aria-label="Your progress">
          {journey.map((step, index) => (
            <li key={step.label} className={step.done ? "is-done" : index === current ? "is-current" : ""}>
              <span className="student-journey-dot">{step.done ? <Check size={14} /> : index + 1}</span>
              <span className="student-journey-label">
                {step.label}
                <small lang="hi">{step.hindi}</small>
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
                className={`student-home-card tone-${index % 4} ${available ? "" : "is-soon"}`}
                onClick={option.action}
                disabled={!available}
              >
                <span className="student-home-card-icon">
                  <Icon size={22} />
                </span>
                <span className="student-home-card-title">{option.title}</span>
                <span className="student-home-card-text">{option.text}</span>
                {available ? (
                  <span className="student-home-open">
                    Open <ArrowRight size={14} />
                  </span>
                ) : (
                  option.soon !== false && <span className="student-home-soon">Coming soon</span>
                )}
              </button>
            );
          })}
        </div>

        {status ? <StudentProfile student={status.student} /> : !failed && <StudentProfileSkeleton />}
      </section>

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
  const address = [student.collegeAddress, student.city, student.state, student.pincode]
    .filter((part) => part?.trim())
    .join(", ");
  const rows: Array<[string, string | undefined]> = [
    ["Name / नाम", student.fullName],
    ["Father's name / पिता का नाम", student.fatherName],
    ["Gender / लिंग", student.gender ? GENDER_LABELS[student.gender] ?? student.gender : undefined],
    ["Email / ईमेल", student.email],
    ["Mobile / मोबाइल", student.mobileNo],
    ["College / कॉलेज", student.collegeName && (student.collegeCode ? `${student.collegeName} (${student.collegeCode})` : student.collegeName)],
    ["College address / पता", address],
    ["Degree / डिग्री", student.degree],
    ["Department / विभाग", student.departmentName ?? ([student.department, student.departmentOther].filter(Boolean).join(" · ") || undefined)],
    ["Semester / सेमेस्टर", student.semester ? String(student.semester) : undefined],
    ["Academic session / सत्र", student.academicSession],
    ["Major subject / मुख्य विषय", student.majorSubject],
    ["University registration no.", student.registrationNumber],
    ["College roll no.", student.collegeRollNumber],
    ["Course / कोर्स", student.courseName],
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
        items={rows.filter(([, value]) => value).map(([label, value]) => ({ label, value, wide: label.startsWith("College address") }))}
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
