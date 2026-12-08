import type { StudentDetails } from "./auth-api";
import { paths } from "./routes";

export type LetterDetails = Partial<StudentDetails>;

export const LETTER_WIDTH = 794;
export const LETTER_HEIGHT = 1123;

export function letterIssueDate(details: LetterDetails): Date {
  const raw = details.acceptanceDate ?? details.registrationDate;
  const date = raw ? new Date(raw) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

// DD-MM-YYYY, as printed on the letter.
export function formatLetterDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`;
}

// Shown until the backend has issued the letter number (after payment is confirmed)
export const PENDING_LETTER_NUMBER = "Pending";

// Issued by the backend: FG/<college>/<course>/<session>/<serial>, or without the course on older letters.
// Shown exactly as given, never built or parsed here.
export function buildLetterNumber(details: LetterDetails): string {
  return details.letterNumber || PENDING_LETTER_NUMBER;
}

// Hosts a backend can print into verificationUrl when its frontend address is not configured: a scan would go nowhere
const PLACEHOLDER_HOSTS = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|(.+\.)?(example\.(com|org|net)|yourdomain\.[a-z.]+|your-domain\.[a-z.]+))$/i;

// The address the QR code opens. The backend sends the full address with each letter (verificationUrl) and it is
// drawn exactly as given. It is rebuilt from the verification code on this site's own page only when the address is
// missing, does not carry the code, or points at a placeholder or local host (which a phone could never open).
export function verificationUrl(details: LetterDetails): string {
  const { verificationUrl: given, verificationCode: code } = details;
  if (given && (!code || given.includes(code))) {
    try {
      const host = new URL(given).hostname;
      const sameSite = host === window.location.hostname;
      if (sameSite || !PLACEHOLDER_HOSTS.test(host)) return given;
    } catch {
      // Not a full address: fall through and build it
    }
  }
  return code ? `${window.location.origin}${paths.verifyLetter(code)}` : "";
}

// DD.MM.YYYY, as printed on the completion certificate. Accepts "YYYY-MM-DD" or an ISO timestamp.
export function formatCertificateDate(value?: string): string {
  if (!value) return "";
  const [year, month, day] = value.slice(0, 10).split("-");
  return year && month && day ? `${day}.${month}.${year}` : "";
}

// Captures every page of the document (letter, then certificate) into one A4 PDF.
export async function downloadLetterPdf(container: HTMLElement, fileName: string): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  const pages = Array.from(container.querySelectorAll<HTMLElement>("[data-letter-page]"));
  // Signature and stamp are images: wait until they are decoded, or they are left out of the PDF
  await Promise.all(
    Array.from(container.querySelectorAll("img")).map((img) =>
      img.complete ? Promise.resolve() : new Promise((resolve) => { img.onload = resolve; img.onerror = resolve; }),
    ),
  );
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

  for (const [index, page] of pages.entries()) {
    const canvas = await html2canvas(page, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      width: LETTER_WIDTH,
      height: LETTER_HEIGHT,
      windowWidth: Math.max(window.innerWidth, LETTER_WIDTH + 100),
      // The on-screen preview is scaled down to fit the viewport; capture it at full size.
      onclone: (doc) => {
        doc.querySelectorAll<HTMLElement>("[data-letter-scaler]").forEach((node) => {
          node.style.transform = "none";
          if (node.parentElement) {
            node.parentElement.style.height = "auto";
            node.parentElement.style.overflow = "visible";
          }
        });
      },
    });
    if (index > 0) pdf.addPage("a4", "portrait");
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 210, 297);
  }
  pdf.save(fileName);
}
