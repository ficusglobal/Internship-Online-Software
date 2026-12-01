import { BadgeCheck, GraduationCap, Search, TriangleAlert, UserRound, XCircle } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL } from "../../constants/api";
import { SiteNav } from "../auth/site-nav";
import { AcceptanceLetterDocument } from "./acceptance-letter-document";
import type { Theme } from "../../types";
import { DetailPills, type DetailPillProps } from "../../shared/components/detail-pills";
import { Skeleton } from "../../shared/components/skeleton";
import { Card } from "../../shared/components/ui";
import { ApiError, authApi, type LetterVerification } from "../../lib/auth-api";
import type { LetterDetails } from "../../lib/acceptance-letter";
import { paths } from "../../lib/routes";
import "../../styles/verification.css";

interface AcceptanceLetterVerificationProps {
  // The verification code from the QR code: /student/verify/acceptance-letter/:code (also /verify-letter/:code).
  // Empty when the page is opened without one.
  code: string;
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

type Result =
  | { status: "loading" }
  | { status: "found"; data: LetterVerification }
  | { status: "not-found"; message: string }
  | { status: "error"; message: string };

// "2026-12-01" -> "01-12-2026"
const formatDate = (value?: string) => {
  if (!value) return undefined;
  const [year, month, day] = value.slice(0, 10).split("-");
  return year && month && day ? `${day}-${month}-${year}` : undefined;
};

// Full names of the departments the backend returns by their display label ("B.A")
const DEPARTMENT_NAMES: Record<string, string> = {
  "B.A": "Bachelor of Arts",
  "B.SC": "Bachelor of Science",
  "B.COM": "Bachelor of Commerce",
  "B.AGRI": "Bachelor of Agriculture",
  "M.A": "Master of Arts",
  "M.SC": "Master of Science",
  "M.COM": "Master of Commerce",
  "M.AGRI": "Master of Agriculture",
};

// "B.A" -> "Bachelor of Arts (B.A)"; a department that is not in the table (or typed by the student) as it came
export const departmentName = (department?: string) => {
  const full = department ? DEPARTMENT_NAMES[department.toUpperCase()] : undefined;
  return full ? `${full} (${department})` : department;
};

// "01-12-2026 to 30-12-2026 (30 days)"
export function durationText(data: LetterVerification): string | undefined {
  const from = formatDate(data.startDate);
  const to = formatDate(data.endDate);
  const period = from && to ? `${from} to ${to}` : from ?? to;
  const days = data.durationDays ? `${data.durationDays} days` : "";
  const text = [period, days && (period ? `(${days})` : days)].filter(Boolean).join(" ");
  return text || undefined;
}

// The response leaves empty fields out, so a row is shown only when it has a value
const present = (items: DetailPillProps[]) => items.filter((item) => item.value !== undefined && item.value !== "");

// The backend returns photoUrl as a path from the server root ("/api/public/…")
const photoSrc = (photoUrl: string) => `${API_BASE_URL.replace(/\/api\/?$/, "")}${photoUrl}`;

// A code from the address bar or pasted by hand: surrounding spaces are dropped, and a whole verification address
// (what the QR code contains) is reduced to its last part, the code
export function cleanCode(value: string): string {
  const text = decodeSafely(value).trim();
  if (/^https?:\/\//i.test(text)) {
    try {
      const parts = new URL(text).pathname.split("/").filter(Boolean);
      return parts[parts.length - 1] ?? "";
    } catch {
      return text;
    }
  }
  return text.replace(/[/?#].*$/, "");
}

function decodeSafely(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function LookupForm() {
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const clean = cleanCode(value);
    if (clean) navigate(paths.verifyLetter(clean));
  };
  return (
    <form className="verify-lookup" onSubmit={submit}>
      <label className="verify-lookup-field">
        <Search size={16} />
        <input value={value} onChange={(event) => setValue(event.target.value)} placeholder="Verification code (or the whole address from the QR code)" aria-label="Verification code" />
      </label>
      <button type="submit" className="button" disabled={!cleanCode(value)}>
        Verify
      </button>
    </form>
  );
}

// The page a letter's QR code opens (public, no login): says whether the letter is genuine and shows the
// student's card. GET /public/acceptance-letters/verify/{code}: 200 valid / not active, 404 unknown code.
export function AcceptanceLetterVerification({ code: rawCode, theme, setTheme }: AcceptanceLetterVerificationProps) {
  const code = cleanCode(rawCode);
  const [result, setResult] = useState<Result>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);

  // A public check page must not be indexed
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.appendChild(meta);
    return () => {
      meta.remove();
    };
  }, []);

  useEffect(() => {
    if (!code) return;
    let active = true;
    setResult({ status: "loading" });
    authApi
      .verifyLetter(code)
      .then((data) => active && setResult({ status: "found", data }))
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
          setResult({ status: "not-found", message: "This QR code does not match any letter issued by Ficus Global. The letter may be fake." });
        } else {
          setResult({ status: "error", message: "Could not check right now, please try again." });
        }
      });
    return () => {
      active = false;
    };
  }, [code, reloadKey]);

  // The same header as the rest of the site (contact strip + navigation), fixed at the top
  const brand = <SiteNav role="student" page={null} theme={theme} setTheme={setTheme} />;

  if (!code) {
    return (
      <main className="verification-page">
        {brand}
        <div className="verify-container">
          <Card className="verification-card">
            <h1>Verify an acceptance letter</h1>
            <p>Scan the QR code on the letter, or enter the verification code from its address.</p>
            <LookupForm />
          </Card>
        </div>
      </main>
    );
  }

  if (result.status === "loading") {
    return (
      <main className="verification-page">
        {brand}
        <div className="verify-container">
          <div role="status" aria-busy="true" aria-label="Verifying acceptance letter">
            {/* Same shape as the result: banner, then the student card with its pills */}
            <Skeleton height={76} radius={16} />
            <Card className="verify-card verify-card-loading">
              <div className="verify-card-body">
                <Skeleton width={132} height={160} radius={14} />
                <div className="detail-pills cols-2" style={{ flex: 1 }}>
                  {Array.from({ length: 10 }, (_, index) => (
                    <Skeleton key={index} height={58} radius={14} />
                  ))}
                </div>
              </div>
            </Card>
          </div>
        </div>
      </main>
    );
  }

  if (result.status === "error") {
    return (
      <main className="verification-page">
        {brand}
        <div className="verify-container">
          <Card className="verification-card verification-error">
            <TriangleAlert size={56} className="error-icon" />
            <h1>Verification unavailable</h1>
            <p>{result.message}</p>
            <button type="button" className="button button-outline" onClick={() => setReloadKey((key) => key + 1)}>
              Try again
            </button>
          </Card>
        </div>
      </main>
    );
  }

  if (result.status === "not-found") {
    return (
      <main className="verification-page">
        {brand}
        <div className="verify-container">
          <Card className="verification-card verification-error">
            <XCircle size={64} className="error-icon" />
            <span className="verification-result is-false">NOT FOUND</span>
            <h1>Acceptance Letter Not Verified</h1>
            <p>{result.message}</p>
          </Card>
        </div>
      </main>
    );
  }

  const { data } = result;
  const valid = data.valid !== false;
  const student = present([
    { label: "Student's Name", value: data.studentName },
    { label: "Father's Name", value: data.fatherName },
    { label: "Gender", value: data.gender && data.gender.charAt(0) + data.gender.slice(1).toLowerCase() },
    { label: "Mobile", value: data.mobileNo },
    { label: "University Reg. No.", value: data.registrationNumber },
    { label: "University Roll No.", value: data.collegeRollNumber },
    { label: "Department Name", value: departmentName(data.department) },
    { label: "Semester", value: data.semester?.toString() },
    { label: "Academic Session", value: data.academicSession },
    { label: "Major Subject", value: data.majorSubject },
  ]);
  const college = present([
    { label: "University Name", value: data.universityName, wide: true },
    { label: "College Name", value: data.collegeName, wide: true },
    { label: "College Code", value: data.collegeCode },
    { label: "District", value: data.district },
  ]);
  const internship = present([
    { label: "Internship Domain", value: data.courseName, wide: true },
    { label: "Batch", value: data.batchName },
    { label: "Duration", value: durationText(data) },
    { label: "Theory Hours", value: data.theoryDurationHours?.toString() },
    { label: "Practical Hours", value: data.practicalDurationHours?.toString() },
    { label: "Report Preparation Hours", value: data.reportPreparationHours?.toString() },
    { label: "Total Hours", value: data.totalDurationHours?.toString() },
    { label: "Internship Status", value: data.internshipStatus && data.internshipStatus.charAt(0) + data.internshipStatus.slice(1).toLowerCase().replace(/_/g, " ") },
  ]);
  // What the printed letter shows (the public answer has no email, ids or payment data)
  const letterDetails: LetterDetails = {
    fullName: data.studentName,
    registrationNumber: data.registrationNumber,
    collegeName: data.collegeName,
    universityName: data.universityName,
    letterNumber: data.letterNumber,
    acceptanceDate: data.issuedAt,
    verificationCode: code,
  };
  const letter = present([
    { label: "Letter Number", value: data.letterNumber },
    { label: "Issued On", value: formatDate(data.issuedAt) },
  ]);

  return (
    <main className="verification-page">
      {brand}
      <div className="verify-container">
        <section className={`verify-banner ${valid ? "" : "is-invalid"}`} aria-label="Verification result">
          {valid ? <BadgeCheck size={36} className="success-icon" /> : <TriangleAlert size={36} className="warn-icon" />}
          <div>
            <h1>{valid ? "Acceptance Letter Verified" : "Acceptance Letter Not Active"}</h1>
            <p>{data.message ?? (valid ? "This acceptance letter is genuine and was issued by Ficus Global." : "This letter was issued but is no longer active.")}</p>
          </div>
          <span className={`verification-result ${valid ? "is-true" : "is-false"}`}>{valid ? "VERIFIED" : "NOT ACTIVE"}</span>
        </section>

        {/* The acceptance letter itself, built from the verified details */}
        <section className="verify-letter" aria-label="Acceptance letter">
          <AcceptanceLetterDocument details={letterDetails} studentId={code} photoSrc={data.photoUrl ? photoSrc(data.photoUrl) : undefined} />
        </section>

        <Card className="verify-card">
          {letter.length > 0 && <DetailPills columns={2} items={letter} label="Letter" />}
          <div className="verify-card-body">
            <div className="verify-photo" role="img" aria-label="Student photo">
              {data.photoUrl ? <img src={photoSrc(data.photoUrl)} alt="Student" onError={(event) => (event.currentTarget.style.display = "none")} /> : null}
              <UserRound size={44} />
              <span>Photo</span>
            </div>
            <div className="verify-blocks">
              {student.length > 0 && <DetailPills columns={2} items={student} label="Student" />}
            </div>
          </div>
          {college.length > 0 && (
            <section>
              <h2 className="verify-heading">College</h2>
              <DetailPills columns={2} items={college} label="College" />
            </section>
          )}
          {internship.length > 0 && (
            <section>
              <h2 className="verify-heading">Internship</h2>
              <DetailPills columns={3} items={internship} label="Internship" />
            </section>
          )}
        </Card>
      </div>
    </main>
  );
}
