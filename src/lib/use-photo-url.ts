import { useEffect, useState } from "react";
import { photoApi } from "./auth-api";

// Loads a student photo as an object URL (an <img src> cannot send the token). `photoUrl` is the path the
// backend returned; without it nothing is requested. Returns null while loading, when there is no photo, or
// when it cannot be loaded (callers then show the placeholder).
export function usePhotoUrl(photoUrl?: string, authToken?: string, enabled = true): string | null {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    setSrc(null);
    if (!photoUrl || !enabled) return;
    let active = true;
    let objectUrl = "";
    photoApi
      .download(photoUrl, authToken)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoUrl, authToken, enabled]);

  return src;
}
