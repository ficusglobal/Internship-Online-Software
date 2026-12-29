import { CheckCircle2, CircleAlert, Clock, Eye, FileUp, LoaderCircle, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { consentApi, type ConsentSummary } from "../../lib/auth-api";
import { CONSENT_ACCEPT, CONSENT_MAX_KB, openFile, prepareConsentFile } from "../../lib/consent";
import { formatFileSize } from "../../lib/image-shrink";
import { toast } from "../../shared/components/toast";
import { Skeleton } from "../../shared/components/skeleton";
import { Button } from "../../shared/components/ui";
import "../../styles/consent.css";

interface ConsentUploadProps {
  registrationId: string;
  // Token of the student (a cyber cafe passes the registered student's token); defaults to the session
  authToken?: string;
  onChange?: (summary: ConsentSummary) => void;
  // SUPER_ADMIN uploading for the student (late registration): may replace any letter and approve it in the same step
  adminApprove?: boolean;
}

// Upload, status and preview of a registration's consent letter. Used in the registration form
// (before payment) and on the acceptance letter page. A new upload resets the review to PENDING;
// an approved letter cannot be replaced by the student (the backend refuses it).
export function ConsentUpload({ registrationId, authToken, onChange, adminApprove = false }: ConsentUploadProps) {
  // Admin only: approve the uploaded file at once (on by default)
  const [approveNow, setApproveNow] = useState(true);
  const [summary, setSummary] = useState<ConsentSummary | null>(null);
  const [loadError, setLoadError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [busy, setBusy] = useState<"" | "preparing" | "uploading" | "opening">("");
  // "5.2 MB → 310 KB", when a photo of the letter was made smaller before the upload
  // "PDF" or "Photo" and "3.2 MB → 310 KB" when the chosen file was made smaller
  const [resized, setResized] = useState<{ kind: "PDF" | "Photo"; sizes: string } | null>(null);
  // Only the last chosen file counts (a big photo may still be preparing when another one is chosen)
  const chooseId = useRef(0);
  const [reloadKey, setReloadKey] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    let active = true;
    setLoadError("");
    consentApi
      .status(registrationId, authToken)
      .then((result) => {
        if (!active) return;
        setSummary(result);
        onChangeRef.current?.(result);
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : "Unable to load the consent status.");
      });
    return () => {
      active = false;
    };
  }, [registrationId, authToken, reloadKey]);

  // A chosen photo or PDF of any size is made smaller first when needed (see lib/consent.ts)
  const choose = async (next: File | undefined) => {
    const id = ++chooseId.current;
    setFile(null);
    setFileError("");
    setResized(null);
    if (!next) return;
    setBusy("preparing");
    try {
      const prepared = await prepareConsentFile(next);
      if (id !== chooseId.current) return;
      setFile(prepared);
      if (prepared !== next) {
        setResized({
          kind: prepared.type === "application/pdf" ? "PDF" : "Photo",
          sizes: `${formatFileSize(next.size)} → ${formatFileSize(prepared.size)}`,
        });
      }
    } catch (error) {
      if (id !== chooseId.current) return;
      setFileError(error instanceof Error ? error.message : "This file cannot be uploaded.");
      if (inputRef.current) inputRef.current.value = "";
    } finally {
      if (id === chooseId.current) setBusy("");
    }
  };

  const upload = async () => {
    if (!file) return;
    setBusy("uploading");
    setFileError("");
    try {
      const result = await consentApi.upload(registrationId, file, authToken, adminApprove && approveNow);
      setSummary(result);
      onChange?.(result);
      setFile(null);
      setResized(null);
      if (inputRef.current) inputRef.current.value = "";
      toast.success("Consent letter uploaded. / सहमति पत्र अपलोड हो गया।");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to upload the consent letter.";
      setFileError(message);
      toast.error(message);
    } finally {
      setBusy("");
    }
  };

  const view = async () => {
    setBusy("opening");
    try {
      await openFile(() => consentApi.download(registrationId, authToken));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to open the consent letter.");
    } finally {
      setBusy("");
    }
  };

  if (loadError) {
    return (
      <div className="consent-box">
        <p className="registration-status registration-status-error" role="alert">
          <span>{loadError}</span>
          <button type="button" onClick={() => setReloadKey((key) => key + 1)}>
            <RefreshCw size={14} /> Retry
          </button>
        </p>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="consent-box">
        <div role="status" aria-busy="true" aria-label="Checking the consent letter">
          {/* Status line, file picker and button: the three things the loaded box shows */}
          <Skeleton height={40} radius={10} />
          <Skeleton height={44} radius={10} style={{ marginTop: 12 }} />
          <Skeleton height={40} width={150} radius={10} style={{ marginTop: 12 }} />
        </div>
      </div>
    );
  }

  const uploaded = Boolean(summary.consentUploaded);
  const approved = uploaded && summary.consentStatus === "APPROVED";
  const rejected = uploaded && summary.consentStatus === "REJECTED";
  const cancelled = summary.registrationStatus === "CANCELLED";

  return (
    <div className="consent-box">
      <div className={`consent-state ${!uploaded || rejected ? "action-note" : ""} consent-state-${!uploaded ? "missing" : summary.consentStatus?.toLowerCase()}`} role="status">
        {!uploaded ? (
          <>
            <FileUp size={16} /> Not uploaded yet / अभी अपलोड नहीं हुआ
          </>
        ) : approved ? (
          <>
            <CheckCircle2 size={16} /> Approved / स्वीकृत
          </>
        ) : rejected ? (
          <>
            <CircleAlert size={16} /> Rejected. Please upload a corrected letter. / अस्वीकृत, सही पत्र फिर से अपलोड करें।
          </>
        ) : (
          <>
            <Clock size={16} /> Uploaded, waiting for review / अपलोड हो गया, समीक्षा बाकी है
          </>
        )}
      </div>
      {rejected && summary.rejectionReason && (
        <p className="consent-reason action-note">
          <b>Reason / कारण:</b> {summary.rejectionReason}
        </p>
      )}

      {uploaded && (
        <Button type="button" className="button-outline consent-view" disabled={busy !== ""} onClick={() => void view()}>
          {busy === "opening" ? <LoaderCircle className="spin" size={16} /> : <Eye size={16} />} View uploaded letter
        </Button>
      )}

      {(!approved || adminApprove) && !cancelled && (
        <div className={`consent-picker ${!uploaded || rejected ? "is-todo" : ""}`}>
          <label>
            {uploaded ? "Replace the consent letter / सहमति पत्र बदलें" : "Consent letter / सहमति पत्र"}
            <input
              ref={inputRef}
              type="file"
              accept={CONSENT_ACCEPT}
              disabled={busy !== ""}
              onChange={(event) => void choose(event.target.files?.[0])}
            />
          </label>
          <small className="consent-hint action-note">
            A photo or PDF of the letter, any size: it is made smaller than {CONSENT_MAX_KB} KB automatically. /
            पत्र की फोटो या PDF, किसी भी साइज़ की: यह अपने आप {CONSENT_MAX_KB} KB से छोटी कर दी जाएगी।
          </small>
          {busy === "preparing" && (
            <small className="consent-preparing" role="status">
              <LoaderCircle className="spin" size={14} /> Preparing file… / फ़ाइल तैयार हो रही है…
            </small>
          )}
          {resized && busy !== "preparing" && (
            <small className="consent-resized" role="status">
              {resized.kind === "PDF" ? "PDF made smaller" : "Photo resized"}: {resized.sizes}. Ready to upload. /{" "}
              {resized.kind === "PDF" ? "PDF छोटी की गई" : "फोटो छोटी की गई"}, अब अपलोड करें।
            </small>
          )}
          {fileError && <small className="field-error">{fileError}</small>}
          {adminApprove && (
            <label className="consent-approve">
              <input type="checkbox" checked={approveNow} onChange={(event) => setApproveNow(event.target.checked)} /> Approve the letter now
            </label>
          )}
          <Button type="button" className="action-button" disabled={!file || busy !== ""} onClick={() => void upload()}>
            {busy === "uploading" || busy === "preparing" ? <LoaderCircle className="spin" size={16} /> : <FileUp size={16} />}
            {busy === "uploading" ? "Uploading…" : busy === "preparing" ? "Preparing… / तैयार हो रहा है…" : "Upload / अपलोड करें"}
          </Button>
        </div>
      )}
    </div>
  );
}
