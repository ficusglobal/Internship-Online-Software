import { Camera, CheckCircle2, LoaderCircle, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { photoApi, type PhotoStatus } from "../../lib/auth-api";
import { formatFileSize } from "../../lib/image-shrink";
import { PHOTO_ACCEPT, PHOTO_MAX_KB, preparePhoto } from "../../lib/photo";
import { Skeleton } from "../../shared/components/skeleton";
import { StudentPhoto } from "../../shared/components/student-photo";
import { toast } from "../../shared/components/toast";


interface PhotoUploadProps {
  registrationId: string;
  // Token of the student (a cyber cafe passes the registered student's token); defaults to the session
  authToken?: string;
  onChange?: (status: PhotoStatus) => void;
}

// Optional student photo (shown on the acceptance letter and in the lists). Payment never waits for it.
// The photo is resized in the browser first (see lib/photo.ts). After the letter is issued only an admin can change it.
export function PhotoUpload({ registrationId, authToken, onChange }: PhotoUploadProps) {
  const [status, setStatus] = useState<PhotoStatus | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  // What the busy photo is doing: made smaller in the browser first, then uploaded
  const [phase, setPhase] = useState<"" | "preparing" | "uploading">("");
  const busy = phase !== "";
  // "Resized from 4.2 MB to 180 KB", when the photo was made smaller
  const [resized, setResized] = useState("");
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
  }, [registrationId, authToken, reloadKey]);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setResized("");
    setPhase("preparing");
    try {
      const prepared = await preparePhoto(file);
      setPhase("uploading");
      const result = await photoApi.upload(registrationId, prepared, authToken);
      if (prepared.size < file.size) setResized(`${formatFileSize(file.size)} → ${formatFileSize(prepared.size)}`);
      setPreview(URL.createObjectURL(prepared));
      setStatus(result);
      onChangeRef.current?.(result);
      toast.success("Photo uploaded. / फोटो अपलोड हो गई।");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to upload the photo.";
      setError(message);
      toast.error(message);
    } finally {
      setPhase("");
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
          <span className={`photo-box-state ${canChange ? "action-note" : ""}`}>
            <Camera size={16} /> No photo yet / अभी फोटो नहीं है
          </span>
        )}
        {canChange ? (
          <>
            <label className={status.hasPhoto ? undefined : "is-todo"}>
              {status.hasPhoto ? "Change photo / फोटो बदलें" : "Passport-size photo / पासपोर्ट साइज़ फोटो"}
              <input ref={inputRef} type="file" accept={PHOTO_ACCEPT} disabled={busy} onChange={(event) => void choose(event.target.files?.[0])} />
            </label>
            <small className="consent-hint action-note">
              Any photo size: it is resized to under {PHOTO_MAX_KB} KB automatically. / किसी भी साइज़ की फोटो चुनें, यह अपने
              आप {PHOTO_MAX_KB} KB से कम कर दी जाएगी।
            </small>
            {busy && (
              <span className="photo-box-state" role="status">
                <LoaderCircle className="spin" size={16} />{" "}
                {phase === "preparing" ? "Preparing photo… / फोटो तैयार हो रही है…" : "Uploading… / अपलोड हो रहा है…"}
              </span>
            )}
            {!busy && resized && (
              <small className="photo-box-resized" role="status">
                Photo resized: {resized} / फोटो छोटी की गई
              </small>
            )}
          </>
        ) : (
          <small className="consent-hint action-note">The acceptance letter is issued, so the photo can no longer be changed. / पत्र जारी हो चुका है, इसलिए फोटो बदली नहीं जा सकती।</small>
        )}
        {error && <small className="field-error">{error}</small>}
      </div>
    </div>
  );
}

