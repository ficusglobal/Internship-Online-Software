import { ArrowRight, CheckCircle2, FileText, LoaderCircle, LogOut, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { acceptanceLetterApi, ApiError, authApi, type StudentDetails } from "../../lib/auth-api";
import { formatCurrency } from "../../lib/utils";
import { BrandLogo } from "../../shared/components/brand-logo";
import { DetailPills } from "../../shared/components/detail-pills";
import { Button } from "../../shared/components/ui";
import "../../styles/payment-success.css";

interface PaymentSuccessProps {
  // Details captured during registration (shown straight away); the student's own record fills in what is missing
  details?: Partial<StudentDetails>;
  // The student's token when it is not the signed-in session's (a cyber cafe registers on the student's behalf)
  authToken?: string;
  onOpenLetter: () => void;
  onLogout: () => void;
  // Cyber cafe: register the next student
  onRegisterAnother?: () => void;
}

// Shown right after the payment is confirmed. The acceptance letter is created by the button (the backend issues it
// the first time and returns the same letter every time after, so pressing it again is safe), then the letter opens.
export function PaymentSuccess({ details, authToken, onOpenLetter, onLogout, onRegisterAnother }: PaymentSuccessProps) {
  const [student, setStudent] = useState<Partial<StudentDetails>>(details ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Fill in the registration id and anything the registration form did not carry
  useEffect(() => {
    let active = true;
    authApi
      .getStudentDetails(authToken)
      .then((loaded) => active && setStudent((current) => ({ ...loaded, ...current, registrationId: current.registrationId ?? loaded.registrationId })))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [authToken]);

  const generate = async () => {
    setError("");
    setBusy(true);
    try {
      let registrationId = student.registrationId;
      if (!registrationId) registrationId = (await authApi.getStudentDetails(authToken)).registrationId;
      if (!registrationId) throw new Error("Your registration could not be found. Please try again.");
      await generateWithRetry(registrationId, authToken);
      onOpenLetter();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The acceptance letter could not be generated.");
      setBusy(false);
    }
  };

  const items = [
    { label: "Student", value: student.fullName },
    { label: "Course", value: student.courseName },
    { label: "Batch", value: student.batchName },
    { label: "College", value: student.collegeName },
    { label: "Amount paid", value: student.fee !== undefined ? formatCurrency(Number(student.fee)) : undefined },
    { label: "Payment ID", value: student.paymentId },
  ].filter((item) => item.value);

  return (
    <main className="pay-success-page">
      <header className="pay-success-header">
        <BrandLogo tagline />
        <Button className="button-outline" onClick={onLogout}>
          <LogOut size={16} /> Logout
        </Button>
      </header>

      <section className="pay-success-card" aria-live="polite">
        <span className="pay-success-check" aria-hidden="true">
          <CheckCircle2 size={46} strokeWidth={2.2} />
        </span>
        <h1>Payment successful</h1>
        <p>
          Your registration is confirmed. Generate your acceptance letter now — it carries a QR code with your verification code, and your photo if you uploaded one.
        </p>
        <p className="pay-success-hindi" lang="hi">
          आपका पंजीकरण पक्का हो गया है। अब अपना स्वीकृति पत्र बनाएँ।
        </p>

        {items.length > 0 && <DetailPills columns={2} items={items} label="Registration summary" className="pay-success-pills" />}

        {error && (
          <p className="pay-success-error" role="alert">
            {error}
          </p>
        )}

        <Button className="pay-success-action" onClick={() => void generate()} disabled={busy}>
          {busy ? <LoaderCircle className="spin" size={18} /> : <FileText size={18} />}
          {busy ? "Generating your letter…" : error ? "Try again" : "Generate / View acceptance letter"}
          {!busy && <ArrowRight size={18} />}
        </Button>
        {onRegisterAnother && (
          <button type="button" className="pay-success-link" onClick={onRegisterAnother}>
            <UserPlus size={15} /> Register another student
          </button>
        )}
      </section>
    </main>
  );
}

// The backend answers 409 "Busy" (or a 500) when two letters are issued at the same moment: try once more
async function generateWithRetry(registrationId: string, authToken?: string) {
  try {
    return await acceptanceLetterApi.generate(registrationId, authToken);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 409 || err.status >= 500)) {
      await new Promise((resolve) => window.setTimeout(resolve, 1000));
      return acceptanceLetterApi.generate(registrationId, authToken);
    }
    throw err;
  }
}
