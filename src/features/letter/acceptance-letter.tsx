import { CreditCard, Download, GraduationCap, Home, LoaderCircle, LogOut, UserPlus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ErrorState } from "../../shared/components/error-state";
import { Skeleton, SkeletonRegion, SkeletonText } from "../../shared/components/skeleton";
import { Button, Card } from "../../shared/components/ui";
import { toast } from "../../shared/components/toast";
import { AcceptanceLetterDocument } from "./acceptance-letter-document";
import {
  acceptanceLetterApi,
  ApiError,
  authApi,
  type AcceptanceLetter as IssuedLetter,
  type ConsentSummary,
  masterDataApi,
} from "../../lib/auth-api";
import { buildLetterNumber, downloadLetterPdf, type LetterDetails } from "../../lib/acceptance-letter";
import { consentReady } from "../../lib/consent";
import { PaymentCancelledError } from "../../lib/payment";
import { checkoutRegistration, confirmRegistrationPayment, describePayment } from "../../lib/registration-payment";
import { formatCurrency } from "../../lib/utils";
import { PaymentSummary } from "../../shared/components/payment-summary";
import { ConsentUpload } from "../consent/consent-upload";
import { PhotoUpload } from "../photo/photo-upload";
import { EmailOtp } from "../registration/email-otp";
import { BrandLogo } from "../../shared/components/brand-logo";
import { DetailPills } from "../../shared/components/detail-pills";
import { WhatsappGroupCard } from "../student/whatsapp-group-card";
import "../../styles/letter-number.css";
import { COURSE_LABEL } from "../../constants/labels";
import "../../styles/consent.css";

interface AcceptanceLetterProps {
  studentName?: string;
  // Token of the student whose letter is shown. Defaults to the signed-in
  // session; a cyber cafe passes the newly registered student's token.
  authToken?: string;
  // Details captured during registration, used until/unless the API responds.
  fallbackDetails?: LetterDetails;
  onLogout: () => void;
  onContinue?: () => void;
  onRegisterAnother?: () => void;
}

// The letter is issued by the backend once payment is confirmed (ENROLLED or later)
const ISSUED_STATUSES = new Set(["ENROLLED", "IN_PROGRESS", "COMPLETED"]);

// create-order refuses an unverified email with this message (PaymentService.createOrder)
const isEmailNotVerified = (err: unknown) =>
  err instanceof ApiError && err.status === 400 && /verify the student's email/i.test(err.message);

// Returns the issued letter, or null while the registration is not paid yet.
// A paid registration whose letter has not been issued yet gets it now (idempotent on the backend).
// When issuing fails, the reason is returned so the page can show it.
async function loadLetter(
  details: LetterDetails,
  authToken?: string,
): Promise<{ letter: IssuedLetter | null; issueError: string }> {
  try {
    return { letter: await acceptanceLetterApi.getMine(authToken), issueError: "" };
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 404) throw err;
  }
  if (!details.registrationId || !ISSUED_STATUSES.has(details.registrationStatus ?? "")) {
    return { letter: null, issueError: "" };
  }
  try {
    return { letter: await acceptanceLetterApi.generate(details.registrationId, authToken), issueError: "" };
  } catch (err) {
    return { letter: null, issueError: err instanceof Error ? err.message : "Unknown error" };
  }
}

const formatIssueDate = (value?: string) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
};

export function AcceptanceLetter({
  studentName,
  authToken,
  fallbackDetails,
  onLogout,
  onContinue,
  onRegisterAnother,
}: AcceptanceLetterProps) {
  const [loading, setLoading] = useState(true);
  // Bumped by "Try again" after a failed load
  const [reloadKey, setReloadKey] = useState(0);
  const [details, setDetails] = useState<LetterDetails | null>(null);
  const [letter, setLetter] = useState<IssuedLetter | null>(null);
  // The photo path from the upload box (the letter itself reports it only once issued)
  const [photoPath, setPhotoPath] = useState<string | undefined>();
  const [issueError, setIssueError] = useState("");
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [paying, setPaying] = useState(false);
  const [consent, setConsent] = useState<ConsentSummary | null>(null);
  // Shown when the payment is refused because the email was never verified
  const [needsEmail, setNeedsEmail] = useState(false);
  const letterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const load = async () => {
      try {
        const student = await authApi.getStudentDetails(authToken);
        const merged: LetterDetails = { ...fallbackDetails, ...student };
        if (!active) return;
        setDetails(merged);
        const issued = await loadLetter(merged, authToken);
        if (active) {
          setLetter(issued.letter);
          setIssueError(issued.issueError);
        }
      } catch (err: unknown) {
        if (!active) return;
        if (fallbackDetails) {
          setDetails(fallbackDetails);
          return;
        }
        // Shown on the page itself (with "Try again"), so no toast as well
        setError(err instanceof Error ? err.message : "Unable to load student details");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [authToken, fallbackDetails, reloadKey]);

  const studentId = details?.id || (authToken ? "" : localStorage.getItem("userId")) || "";
  // The issued letter carries the internship period and hours, which the certificate page needs
  // Memoised so the printable letter does not re-render when unrelated state (e.g. "downloading") changes
  const letterDetails = useMemo<LetterDetails>(() => ({
    ...details,
    id: studentId,
    fullName: details?.fullName || studentName,
    fatherName: letter?.fatherName ?? details?.fatherName,
    registrationNumber: letter?.studentRegistrationNumber ?? details?.registrationNumber,
    collegeName: letter?.collegeName ?? details?.collegeName,
    academicSession: letter?.academicSession ?? details?.academicSession,
    majorSubject: letter?.majorSubject ?? details?.majorSubject,
    batchStartDate: letter?.batchStartDate,
    batchEndDate: letter?.batchEndDate,
    totalDurationHours: letter?.totalDurationHours,
    letterNumber: letter?.letterNumber,
    verificationCode: letter?.verificationCode,
    verificationUrl: letter?.verificationUrl,
    photoUrl: photoPath ?? letter?.photoUrl,
    acceptanceDate: letter?.generatedAt ?? details?.acceptanceDate,
  }), [details, studentId, studentName, letter, photoPath]);
  const issueDate = formatIssueDate(letter?.generatedAt);
  const registrationId = details?.registrationId;
  const paid = Boolean(letter) || ISSUED_STATUSES.has(details?.registrationStatus ?? "");
  const cancelled = details?.registrationStatus === "CANCELLED";
  const needsPayment = Boolean(registrationId) && !paid && !cancelled;

  // The amount on the payment card: the registration's payable amount when /student/me gives it, else the batch's fee
  // for the student's college from the master data. (Razorpay charges the backend's order either way.)
  const [batchInfo, setBatchInfo] = useState<{ fee: number } | null>(null);
  const courseNameForFee = details?.courseName;
  const batchNameForFee = details?.batchName;
  const collegeIdForFee = details?.collegeId;
  const feeKnown = details?.payableAmount != null;
  useEffect(() => {
    if (!needsPayment || feeKnown || !courseNameForFee || !batchNameForFee) return;
    let active = true;
    void (async () => {
      try {
        const course = (await masterDataApi.courses()).find((item) => item.name === courseNameForFee);
        if (!course) return;
        const batch = (await masterDataApi.batches(course.id, collegeIdForFee ? Number(collegeIdForFee) : undefined)).find((item) => item.batchName === batchNameForFee);
        if (!batch || !active) return;
        setBatchInfo({ fee: Number(batch.fee) });
      } catch {
        // The card still shows the student; the amount is shown by Razorpay Checkout
      }
    })();
    return () => {
      active = false;
    };
  }, [needsPayment, feeKnown, courseNameForFee, batchNameForFee, collegeIdForFee]);
  // Amount of the order create-order returned (what is charged), once the student has started paying
  const [orderAmount, setOrderAmount] = useState<number | null>(null);
  const payFee = orderAmount ?? details?.payableAmount ?? batchInfo?.fee ?? details?.fee;

  // Pays the registration from this page (used when the student left the form before paying)
  const payNow = async () => {
    if (!details?.registrationId || !consentReady(consent)) return;
    const token = authToken ?? localStorage.getItem("authToken") ?? undefined;
    setPaying(true);
    try {
      const payment = await checkoutRegistration({
        registrationId: details.registrationId,
        authToken: token,
        onOrder: setOrderAmount,
        ...describePayment(details),
        customer: {
          name: details.fullName ?? "",
          contact: details.mobileNo ?? "",
        },
      });
      await confirmRegistrationPayment(payment, token);
      // Paid: recorded before the letter is issued, so a letter that cannot be issued never offers "Pay" again
      setDetails({ ...details, registrationStatus: "ENROLLED", paymentStatus: "PAID", paymentId: payment.paymentId });
      try {
        setLetter(await acceptanceLetterApi.generate(details.registrationId, token));
        setIssueError("");
        toast.success("Payment received. Your acceptance letter is ready.");
      } catch (err) {
        // e.g. 400 "Course code is not configured…", which an administrator has to fix
        const message = err instanceof Error ? err.message : "Unknown error";
        setIssueError(message);
        toast.error(`Payment received, but the letter could not be issued yet: ${message}`);
      }
    } catch (err) {
      // Paid meanwhile, e.g. in cash at the cyber cafe: the page shows the paid state and issues the letter
      if (err instanceof Error && /already\s+paid/i.test(err.message) && details?.registrationId) {
        setDetails({ ...details, registrationStatus: "ENROLLED", paymentStatus: "PAID" });
        toast.success("This registration is already paid.");
        try {
          setLetter(await acceptanceLetterApi.generate(details.registrationId, token));
          setIssueError("");
        } catch (issue) {
          setIssueError(issue instanceof Error ? issue.message : "Unknown error");
        }
        return;
      }
      if (err instanceof PaymentCancelledError) {
        toast.error("Payment cancelled. You can pay again from this page.");
      } else if (isEmailNotVerified(err)) {
        setNeedsEmail(true);
        toast.error("Verify the email address first. A code can be sent to it below.");
      } else {
        toast.error(err instanceof Error ? err.message : "Payment could not be completed.");
      }
    } finally {
      setPaying(false);
    }
  };

  const handleDownload = async () => {
    // Explain instead of silently doing nothing when there is no letter to download yet
    if (!letter) {
      toast.error("Your acceptance letter is issued after the payment. Complete the payment to download it.");
      return;
    }
    if (!letterRef.current) {
      toast.error("The letter is still loading. Please try again.");
      return;
    }
    setDownloading(true);
    try {
      const fileName = `Acceptance-Letter-${buildLetterNumber(letterDetails).replace(/\//g, "-")}.pdf`;
      await downloadLetterPdf(letterRef.current, fileName);
      toast.success("Acceptance letter downloaded successfully.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to download the acceptance letter.");
    } finally {
      setDownloading(false);
    }
  };

  const header = (
    <header className="acceptance-letter-header">
      <div className="acceptance-letter-brand">
        <BrandLogo />
      </div>
      <div className="acceptance-letter-actions">
        <Button className="button-outline" onClick={onLogout}>
          <LogOut size={16} /> Logout
        </Button>
        {onRegisterAnother && (
          <Button onClick={onRegisterAnother}>
            <UserPlus size={16} /> Register another student
          </Button>
        )}
        {onContinue && (
          <Button onClick={onContinue}>
            <Home size={16} /> Home
          </Button>
        )}
      </div>
    </header>
  );

  if (loading || error) {
    return (
      <main className="acceptance-letter-page">
        {header}
        {loading ? (
          <LetterPageSkeleton />
        ) : (
          <div className="letter-load-error">
            <ErrorState title="Couldn't load your acceptance letter" message={error} onRetry={() => setReloadKey((key) => key + 1)} />
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="acceptance-letter-page">
      {header}
      <section className="acceptance-letter-content fg-letter-layout">
        <div className="fg-letter-column">
          <div className="fg-letter-toolbar">
            <div>
              <h1>Acceptance Letter</h1>
              <p className={letter ? undefined : "action-note"}>
                {letter
                  ? `Letter No. ${letter.letterNumber}. Download your internship acceptance letter below.`
                  : "Your acceptance letter is issued once the payment is confirmed."}
              </p>
            </div>
            <Button onClick={() => void handleDownload()} disabled={downloading}>
              {downloading ? <LoaderCircle className="spin" size={16} /> : <Download size={16} />}
              {downloading ? "Preparing PDF…" : "Download PDF"}
            </Button>
          </div>
          <AcceptanceLetterDocument ref={letterRef} details={letterDetails} studentId={studentId} />
        </div>

        <div className="acceptance-letter-info">
          <Card className="info-card letter-number-card">
            <h3>Letter Number / पत्र संख्या</h3>
            <p
              className={letter ? "letter-number" : "letter-number letter-number-pending"}
              aria-live="polite"
            >
              {buildLetterNumber(letterDetails)}
            </p>
            {letter ? (
              issueDate && <small>Issued on {issueDate}</small>
            ) : (
              <small className="action-note">Not issued yet. It appears here after payment is confirmed.</small>
            )}
            {!letter && issueError && (
              <small className="letter-issue-error" role="alert">
                The letter could not be issued yet ({issueError}). Please contact support with your registration number.
              </small>
            )}
          </Card>

          {registrationId && !cancelled && (
            <Card className="info-card">
              <h3>Upload Profile Image / प्रोफ़ाइल फोटो</h3>
              <PhotoUpload registrationId={registrationId} authToken={authToken} onChange={(status) => setPhotoPath(status.hasPhoto ? status.photoUrl : undefined)} />
            </Card>
          )}

          {registrationId && !cancelled && (
            <Card className="info-card">
              <h3>Consent letter / सहमति पत्र</h3>
              <ConsentUpload registrationId={registrationId} authToken={authToken} onChange={setConsent} />
            </Card>
          )}

          {needsPayment && (
            <Card className="info-card letter-payment-card">
              <h3 className="action-note">Complete payment / भुगतान पूरा करें</h3>
              <p className="action-note">
                Your registration is saved. Pay the convenience fee to finish registration and receive your
                acceptance letter.
              </p>
              <PaymentSummary
                name={details?.fullName}
                registrationNumber={details?.registrationNumber}
                email={details?.email}
                mobile={details?.mobileNo}
                college={details?.collegeName}
                course={details?.courseName}
                batch={details?.batchName}
                amount={payFee}
              />
              {!consentReady(consent) && (
                <p className="letter-payment-blocked action-note">
                  Upload the consent letter above to open the payment. / भुगतान के लिए पहले सहमति पत्र अपलोड करें।
                </p>
              )}
              {needsEmail && details?.email && (
                <div className="letter-email-verify">
                  <p className="action-note">
                    Verify <b>{details.email}</b> with the 6-digit code, then pay. / ईमेल सत्यापित करें, फिर भुगतान करें।
                  </p>
                  <EmailOtp
                    studentAction
                    email={details.email}
                    onVerified={() => {
                      setNeedsEmail(false);
                      toast.success("Email verified. You can pay now.");
                    }}
                  />
                </div>
              )}
              <Button className="action-button" onClick={() => void payNow()} disabled={paying || needsEmail || !consentReady(consent)}>
                {paying ? <LoaderCircle className="spin" size={16} /> : <CreditCard size={16} />}
                {paying
                  ? "Processing…"
                  : payFee != null
                    ? `Pay ${formatCurrency(payFee)}`
                    : "Pay now"}
              </Button>
            </Card>
          )}

          {registrationId && paid && <WhatsappGroupCard registrationId={registrationId} authToken={authToken} />}

          <Card className="info-card">
            <h3>Student Details</h3>
            <DetailPills
              columns={1}
              items={[
                { label: "Name", value: letterDetails.fullName },
                { label: "Email", value: details?.email },
                { label: "Mobile", value: details?.mobileNo },
                { label: "University", value: details?.universityName },
                { label: "College", value: details?.collegeName },
                { label: COURSE_LABEL, value: details?.courseName },
                { label: "Batch", value: details?.batchName },
                { label: "Registration No", value: details?.registrationNumber },
                { label: "Roll No", value: details?.collegeRollNumber },
              ]}
            />
          </Card>
        </div>
      </section>
    </main>
  );
}

// The letter page's shape while it loads: heading and button, an A4-shaped preview, and the info cards
function LetterPageSkeleton() {
  return (
    <SkeletonRegion label="Loading your acceptance letter" className="acceptance-letter-content fg-letter-layout">
      <div className="fg-letter-column">
        <div className="fg-letter-toolbar">
          <div style={{ flex: 1 }}>
            <Skeleton width={220} height={26} />
            <Skeleton width="70%" height={14} style={{ marginTop: 10 }} />
          </div>
          <Skeleton width={140} height={40} radius={10} />
        </div>
        {/* A4 proportions, like the letter itself */}
        <Skeleton height="auto" radius={8} style={{ aspectRatio: "794 / 1123", maxWidth: 794 }} />
      </div>
      <div className="acceptance-letter-info">
        <Card className="info-card">
          <Skeleton width={150} height={18} />
          <Skeleton width="80%" height={22} style={{ marginTop: 12 }} />
          <Skeleton width="55%" height={12} style={{ marginTop: 10 }} />
        </Card>
        <Card className="info-card">
          <Skeleton width={150} height={18} />
          <div style={{ marginTop: 12 }}>
            <SkeletonText lines={3} lastWidth="40%" />
          </div>
        </Card>
        <Card className="info-card">
          <Skeleton width={130} height={18} />
          <div style={{ marginTop: 12 }}>
            <SkeletonText lines={8} lastWidth="50%" gap={10} />
          </div>
        </Card>
      </div>
    </SkeletonRegion>
  );
}
