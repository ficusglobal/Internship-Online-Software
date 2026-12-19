import { Camera, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { photoApi, type PhotoStatus } from "../../lib/auth-api";
import { PHOTO_ACCEPT, preparePhoto } from "../../lib/photo";
import { StudentPhoto } from "../../shared/components/student-photo";
import { toast } from "../../shared/components/toast";

interface ProfilePhotoProps {
  registrationId?: string;
  name?: string;
  size?: number;
}

// The student's profile picture with a camera button to upload or change it. It is the same photo that is printed on
// the acceptance letter (resized in the browser first, see lib/photo.ts). After the letter is issued only an admin
// can change it, so the button then explains that instead.
export function ProfilePhoto({ registrationId, name, size = 120 }: ProfilePhotoProps) {
  const [status, setStatus] = useState<PhotoStatus | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!registrationId) return;
    let active = true;
    photoApi
      .status(registrationId)
      .then((result) => active && setStatus(result))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [registrationId]);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const choose = async (file: File | undefined) => {
    if (!file || !registrationId) return;
    setBusy(true);
    try {
      const prepared = await preparePhoto(file);
      const result = await photoApi.upload(registrationId, prepared);
      setPreview(URL.createObjectURL(prepared));
      setStatus(result);
      toast.success("Profile picture updated. / प्रोफ़ाइल फोटो अपडेट हो गई।");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to upload the photo.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const locked = status?.canChange === false;
  return (
    <div className="profile-photo" style={{ width: size, height: size }}>
      {preview ? (
        <span className="student-photo" style={{ width: size, height: size }}>
          <img src={preview} alt="Your profile picture" />
        </span>
      ) : (
        <StudentPhoto size={size} name={name} photoUrl={status?.hasPhoto ? status.photoUrl : undefined} />
      )}
      {registrationId && (
        <>
          <button
            type="button"
            className={`profile-photo-button ${status && !status.hasPhoto && !locked ? "is-todo" : ""}`}
            disabled={busy || locked}
            aria-label={locked ? "The photo can no longer be changed" : status?.hasPhoto ? "Change profile picture (choose a file)" : "Choose a profile picture"}
            title={locked ? "Your acceptance letter is issued, so the photo can only be changed by an admin." : status?.hasPhoto ? "Change profile picture (choose a file)" : "Choose a profile picture"}
            onClick={() => inputRef.current?.click()}
          >
            {busy ? <LoaderCircle className="spin" size={16} /> : <Camera size={16} />}
          </button>
          <input ref={inputRef} type="file" accept={PHOTO_ACCEPT} hidden onChange={(event) => void choose(event.target.files?.[0])} />
        </>
      )}
    </div>
  );
}
