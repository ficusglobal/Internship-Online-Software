import { UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePhotoUrl } from "../../lib/use-photo-url";
import { cn } from "../../lib/utils";
import "../../styles/student-photo.css";

interface StudentPhotoProps {
  // The path the backend returned (absent = no photo: the placeholder is shown without any request)
  photoUrl?: string;
  authToken?: string;
  name?: string;
  // Pixels (square), or "card" for the 3 x 3.5 cm portrait used on the letter
  size?: number;
  className?: string;
  // Load only when scrolled into view (long tables)
  lazy?: boolean;
}

// A student's photo, or a placeholder when there is none
export function StudentPhoto({ photoUrl, authToken, name, size = 40, className, lazy = false }: StudentPhotoProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(!lazy);

  useEffect(() => {
    if (!lazy || visible) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [lazy, visible]);

  const src = usePhotoUrl(photoUrl, authToken, visible);
  return (
    <span ref={ref} className={cn("student-photo", className)} style={{ width: size, height: size }} role="img" aria-label={name ? `Photo of ${name}` : "Student photo"}>
      {src ? <img src={src} alt="" /> : <UserRound size={Math.round(size * 0.5)} />}
    </span>
  );
}
