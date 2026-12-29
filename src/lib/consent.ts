import type { ConsentSummary } from "./auth-api";
import { loadImage, shrinkImage } from "./image-shrink";
import { shrinkPdf } from "./pdf-shrink";

// Backend rules (FileStorageService): PDF, JPG or PNG, at most 500 KB (set on the server; a larger file gets 400/413 with its message),
// with the type decided by the file's first bytes rather than its name. The backend checks again.
// A photo or scan of the letter may be any size and any format the browser can open: it is made into a JPEG under
// 500 KB in the browser (lib/image-shrink.ts). A PDF over 500 KB is redrawn page by page as a smaller PDF (lib/pdf-shrink.ts).
export const CONSENT_MAX_KB = 500;
// Counted as 1000 bytes a KB, so a file fits whichever way the server counts
const CONSENT_MAX_BYTES = CONSENT_MAX_KB * 1000;
export const CONSENT_ACCEPT = ".pdf,application/pdf,image/*";
// A consent letter has one or two pages; a longer PDF is most likely the wrong file
export const CONSENT_MAX_PAGES = 10;

const PDF = [0x25, 0x50, 0x44, 0x46]; // %PDF
const JPEG_OR_PNG: number[][] = [
  [0xff, 0xd8, 0xff], // JPEG
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], // PNG
];
const starts = (head: Uint8Array, signature: number[]) => signature.every((byte, index) => head[index] === byte);

// Returns the file to upload: a small PDF, JPG or PNG as it is, a larger PDF as a smaller PDF, any other picture as a
// JPEG under CONSENT_MAX_KB.
// Rejects with a message that can be shown to the student as is.
export async function prepareConsentFile(file: File): Promise<File> {
  if (file.size === 0) throw new Error("The selected file is empty. / चुनी गई फ़ाइल खाली है।");
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (starts(head, PDF)) {
    if (file.size <= CONSENT_MAX_BYTES) return file;
    return shrinkPdf(file, {
      maxBytes: CONSENT_MAX_BYTES,
      maxPages: CONSENT_MAX_PAGES,
      name: "consent-letter.pdf",
      unreadable:
        "This PDF could not be opened. Please upload a photo of the signed letter instead. / यह PDF खुल नहीं सकी, कृपया हस्ताक्षरित पत्र की फोटो अपलोड करें।",
      passwordProtected:
        "This PDF is protected with a password. Please upload a PDF without a password, or a photo of the signed letter. / यह PDF पासवर्ड से सुरक्षित है, कृपया बिना पासवर्ड की PDF या हस्ताक्षरित पत्र की फोटो अपलोड करें।",
      tooManyPages: `This PDF has more than ${CONSENT_MAX_PAGES} pages. Please upload only the signed consent letter. / इस PDF में ${CONSENT_MAX_PAGES} से ज़्यादा पेज हैं, कृपया केवल हस्ताक्षरित सहमति पत्र अपलोड करें।`,
      tooLarge: `This PDF could not be made smaller than ${CONSENT_MAX_KB} KB. Please upload a photo of the signed letter instead. / यह PDF ${CONSENT_MAX_KB} KB से छोटी नहीं हो सकी, कृपया हस्ताक्षरित पत्र की फोटो अपलोड करें।`,
    });
  }
  // A JPG or PNG that is already small enough is uploaded untouched, so the text stays as sharp as it is
  if (file.size <= CONSENT_MAX_BYTES && JPEG_OR_PNG.some((signature) => starts(head, signature))) return file;

  const image = await loadImage(
    file,
    "Only a PDF or a photo of the letter (JPG, PNG or WebP) can be uploaded. / केवल PDF या पत्र की फोटो (JPG, PNG या WebP) अपलोड करें।",
  );
  // A page photo stays readable at 2000 px on the long side; if needed smaller, down to 1000 px
  return shrinkImage(image, {
    maxBytes: CONSENT_MAX_BYTES,
    targetPx: 2000,
    smallestPx: 1000,
    name: "consent-letter.jpg",
    tooLarge: `This photo could not be made smaller than ${CONSENT_MAX_KB} KB. Please take the photo again or upload a PDF. / यह फोटो ${CONSENT_MAX_KB} KB से छोटी नहीं हो सकी, कृपया दोबारा फोटो लें या PDF अपलोड करें।`,
  });
}

// Payment opens once a consent letter is uploaded and was not rejected (PaymentService.createOrder)
export function consentReady(summary: ConsentSummary | null | undefined): boolean {
  return Boolean(summary?.consentUploaded) && summary?.consentStatus !== "REJECTED";
}

// Opens a downloaded file in a new tab. The tab is opened before the download starts, because
// browsers block pop-ups that are not opened directly from the click.
export async function openFile(load: () => Promise<Blob>): Promise<void> {
  const tab = window.open("", "_blank");
  try {
    const url = URL.createObjectURL(await load());
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else {
      // Pop-up blocked: save the file instead of leaving the app
      const link = document.createElement("a");
      link.href = url;
      link.download = "consent-letter";
      link.click();
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    tab?.close();
    throw error;
  }
}
