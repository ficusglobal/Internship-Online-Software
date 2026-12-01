import { Camera, CheckCircle2, LoaderCircle, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { photoApi, type PhotoStatus } from "../../lib/auth-api";
import { PHOTO_ACCEPT, preparePhoto } from "../../lib/photo";
import { Skeleton } from "../../shared/components/skeleton";
import { StudentPhoto } from "../../shared/components/student-photo";
import { toast } from "../../shared/components/toast";


interface PhotoUploadProps {
  registrationId: string;
  // Token of the student (a cyber cafe passes the registered student's token); defaults to the session
  authToken?: string;
  onChange?: (status: PhotoStatus) => void;
  // Changes when the photo was uploaded by someone else (e.g. the registration form): the status is read again
  refreshSignal?: number;
}

// Optional student photo (shown on the acceptance letter and in the lists). Payment never waits for it.
// The photo is resized in the browser first (see lib/photo.ts). After the letter is issued only an admin can change it.
export function PhotoUpload({ registrationId, authToken, onChange, refreshSignal = 0 }: PhotoUploadProps) {
  const [status, setStatus] = useState<PhotoStatus | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  // Shows the chosen photo straight away, before and after the upload
  const [preview, setPreview] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    let active = true;
    setLoadError("");
    photoApi
      .status(registrationId, authToken)
      .then((result) => {
        if (!active) return;
        setStatus(result);
        onChangeRef.current?.(result);
      })
      .catch((err: unknown) => active && setLoadError(err instanceof Error ? err.message : "Unable to load the photo status."));
    return () => {
      active = false;
    };
  }, [registrationId, authToken, reloadKey, refreshSignal]);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      const prepared = await preparePhoto(file);
      const result = await photoApi.upload(registrationId, prepared, authToken);
      setPreview(URL.createObjectURL(prepared));
      setStatus(result);
      onChangeRef.current?.(result);
      toast.success("Photo uploaded. / फोटो अपलोड हो गई।");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to upload the photo.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  if (loadError) {
    return (
      <div className="photo-box">
        <p className="registration-status registration-status-error" role="alert">
          <span>{loadError}</span>
          <button type="button" onClick={() => setReloadKey((key) => key + 1)}>
            <RefreshCw size={14} /> Retry
          </button>
        </p>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="photo-box" role="status" aria-busy="true" aria-label="Checking the photo">
        <Skeleton width={96} height={96} radius={14} />
        <div className="photo-box-main">
          <Skeleton height={20} width="50%" />
          <Skeleton height={44} radius={10} />
        </div>
      </div>
    );
  }

  const canChange = status.canChange !== false;
  return (
    <div className="photo-box">
      {preview ? (
        <span className="student-photo" style={{ width: 96, height: 96, borderRadius: 14 }}>
          <img src={preview} alt="Your photo" />
        </span>
      ) : (
        <StudentPhoto photoUrl={status.hasPhoto ? status.photoUrl : undefined} authToken={authToken} size={96} name="the student" />
      )}
      <div className="photo-box-main">
        {status.hasPhoto ? (
          <span className="photo-box-state is-ok">
            <CheckCircle2 size={16} /> Photo uploaded / फोटो अपलोड हो गई
          </span>
        ) : (
          <span className="photo-box-state">
            <Camera size={16} /> No photo yet (optional) / अभी फोटो नहीं है (वैकल्पिक)
          </span>
        )}
        {canChange ? (
          <>
            <label>
              {status.hasPhoto ? "Change photo / फोटो बदलें" : "Passport-size photo / पासपोर्ट साइज़ फोटो"}
              <input ref={inputRef} type="file" accept={PHOTO_ACCEPT} disabled={busy} onChange={(event) => void choose(event.target.files?.[0])} />
            </label>
            <small className="consent-hint">
              JPG or PNG, at least 100 × 100 px. It is resized automatically. / JPG या PNG, कम से कम 100 × 100 px; अपने आप छोटी की जाती है।
            </small>
            {busy && (
              <span className="photo-box-state" role="status">
                <LoaderCircle className="spin" size={16} /> Uploading… / अपलोड हो रहा है…
              </span>
            )}
          </>
        ) : (
          <small className="consent-hint">The acceptance letter is issued, so the photo can no longer be changed. / पत्र जारी हो चुका है, इसलिए फोटो बदली नहीं जा सकती।</small>
        )}
        {error && <small className="field-error">{error}</small>}
      </div>
    </div>
  );
}

