import { ImagePlus, Trash2, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PHOTO_ACCEPT, preparePhoto } from "../../lib/photo";

interface PhotoPickerProps {
  // The prepared photo (resized JPEG) waiting to be uploaded once the account exists
  value: File | null;
  onChange: (file: File | null) => void;
}

// Choose a profile picture inside the registration form. Nothing is uploaded yet (there is no account); the form
// uploads it as soon as the account is created. Only file selection: JPG or PNG, resized here (lib/photo.ts).
export function PhotoPicker({ value, onChange }: PhotoPickerProps) {
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!value) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(value);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      onChange(await preparePhoto(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "This photo cannot be used.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="photo-picker">
      <span className="photo-picker-box">{preview ? <img src={preview} alt="Your profile picture" /> : <UserRound size={34} />}</span>
      <div className="photo-picker-main">
        <span className="photo-picker-title">Profile picture (optional) / प्रोफ़ाइल फोटो (वैकल्पिक)</span>
        <small>Printed on your acceptance letter. JPG or PNG, at least 100 × 100 px; it is resized automatically.</small>
        <div className="photo-picker-actions">
          <button type="button" className="button button-outline" onClick={() => inputRef.current?.click()} disabled={busy}>
            <ImagePlus size={16} /> {value ? "Change photo" : "Choose photo"}
          </button>
          {value && (
            <button type="button" className="photo-picker-remove" onClick={() => onChange(null)}>
              <Trash2 size={14} /> Remove
            </button>
          )}
        </div>
        <input ref={inputRef} type="file" accept={PHOTO_ACCEPT} hidden onChange={(event) => void choose(event.target.files?.[0])} />
        {error && <small className="field-error">{error}</small>}
      </div>
    </div>
  );
}
