// Embedded in the built code (vite.config.ts), so the logo cannot go missing when only some files are uploaded
import logoUrl from "../../assets/ficus_logo_small.png";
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

// The Ficus Global logo: the logo image (src/assets/ficus_logo_small.png), the blue wordmark and (optionally) the orange
// tagline strip, as on the acceptance letter.
export function BrandLogo({ size = "sm", tagline = false, light = false, className }: BrandLogoProps) {
  return (
    <span className={cn("brand-logo", `is-${size}`, light && "is-light", className)}>
      <img className="brand-logo-img" src={logoUrl} alt="" />
      <span className="brand-logo-text">
        <b>Ficus Global</b>
        {tagline && <small>Technology | Innovation | Solution</small>}
      </span>
    </span>
  );
}
