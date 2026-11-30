import { Globe2 } from "lucide-react";
import { cn } from "../../lib/utils";
import "../../styles/brand-logo.css";

interface BrandLogoProps {
  // "sm" for headers, "md" for larger places
  size?: "sm" | "md";
  // The orange "Technology | Innovation | Solution" strip, as on the acceptance letter
  tagline?: boolean;
  // White wordmark, for dark or gradient backgrounds
  light?: boolean;
  className?: string;
}

// The Ficus Global logo, drawn like the one on the acceptance letter: a blue globe in front of a green leaf-disc,
// the blue wordmark and (optionally) the orange tagline strip. Pure CSS and an icon, so it is sharp at any size.
export function BrandLogo({ size = "sm", tagline = false, light = false, className }: BrandLogoProps) {
  return (
    <span className={cn("brand-logo", `is-${size}`, light && "is-light", className)}>
      <span className="brand-logo-globe" aria-hidden="true">
        <span className="brand-logo-leaf" />
        <span className="brand-logo-disc">
          <Globe2 strokeWidth={1.7} />
        </span>
      </span>
      <span className="brand-logo-text">
        <b>Ficus Global</b>
        {tagline && <small>Technology | Innovation | Solution</small>}
      </span>
    </span>
  );
}
