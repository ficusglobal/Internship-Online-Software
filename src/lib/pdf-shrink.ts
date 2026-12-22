// Makes a large PDF small enough to upload, in the browser (used for the consent letter, lib/consent.ts). A large PDF
// is nearly always a scan or phone photo of a signed page, so every page is drawn as a picture by pdf.js and saved as a
// JPEG page of a new PDF (jspdf), same page sizes. Text in the new PDF can no longer be selected, which does not matter
// for a signed letter. pdf.js (≈ 1.8 MB with its worker) is loaded only when such a PDF is chosen.

export interface PdfShrinkOptions {
  // The result must not be larger than this
  maxBytes: number;
  // A PDF with more pages is refused (a consent letter has one or two)
  maxPages: number;
  // Name of the PDF that is returned
  name: string;
  // Messages shown to the student as they are
  unreadable: string;
  passwordProtected: string;
  tooManyPages: string;
  tooLarge: string;
}

// Long side of a page in pixels, tried in turn (an A4 page at 1600 px is about 140 dpi: small print stays readable)
const SIZES = [1600, 1300, 1050, 850];
const QUALITIES = [0.8, 0.7, 0.6, 0.5, 0.4];
// Room for what jspdf writes around the pictures (page objects, cross-reference table)
const PDF_OVERHEAD = 2048;

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

export async function shrinkPdf(file: File, options: PdfShrinkOptions): Promise<File> {
  const [pdfjs, { default: workerUrl }, { jsPDF }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
    import("jspdf"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  // The file is only drawn: no forms or scripts
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), enableXfa: false });
  let pdf: Awaited<typeof task.promise>;
  try {
    pdf = await task.promise;
  } catch (error) {
    await task.destroy();
    throw new Error(error instanceof Error && error.name === "PasswordException" ? options.passwordProtected : options.unreadable);
  }

  try {
    if (pdf.numPages > options.maxPages) throw new Error(options.tooManyPages);
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number += 1) pages.push(await pdf.getPage(number));
    // Page sizes in PDF points (rotation included), kept for the new PDF
    const sizes = pages.map((page) => page.getViewport({ scale: 1 }));

    for (const longSide of SIZES) {
      // Each page is drawn once per size and saved at every quality; only the small JPEGs are kept
      const jpegs: Blob[][] = QUALITIES.map(() => []);
      for (const [index, page] of pages.entries()) {
        const base = sizes[index];
        const viewport = page.getViewport({ scale: longSide / Math.max(base.width, base.height) });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        try {
          await page.render({ canvas, viewport, background: "#ffffff" }).promise;
        } catch {
          throw new Error(options.unreadable);
        }
        for (const [step, quality] of QUALITIES.entries()) {
          const blob = await toBlob(canvas, quality);
          if (!blob) throw new Error(options.unreadable);
          jpegs[step].push(blob);
        }
        canvas.width = canvas.height = 0; // frees the canvas memory at once (phones)
      }

      for (const pageJpegs of jpegs) {
        const pictures = pageJpegs.reduce((total, blob) => total + blob.size, 0);
        if (pictures + PDF_OVERHEAD * pages.length > options.maxBytes) continue;
        const first = sizes[0];
        const doc = new jsPDF({
          unit: "pt",
          format: [first.width, first.height],
          orientation: first.width > first.height ? "landscape" : "portrait",
          compress: true,
        });
        for (const [index, blob] of pageJpegs.entries()) {
          const { width, height } = sizes[index];
          if (index > 0) doc.addPage([width, height], width > height ? "landscape" : "portrait");
          doc.addImage(new Uint8Array(await blob.arrayBuffer()), "JPEG", 0, 0, width, height);
        }
        const bytes = doc.output("arraybuffer");
        if (bytes.byteLength <= options.maxBytes) return new File([bytes], options.name, { type: "application/pdf" });
      }
    }
    throw new Error(options.tooLarge);
  } finally {
    await task.destroy(); // closes the document and stops the worker
  }
}
