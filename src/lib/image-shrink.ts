// Makes a picture small enough to upload, in the browser: used for the student photo (lib/photo.ts) and for photos of
// the consent letter (lib/consent.ts). The result is always a JPEG: the backend accepts JPG and PNG, and a JPEG is far
// smaller than a PNG of a phone photo.

export interface ShrinkOptions {
  // The result must not be larger than this
  maxBytes: number;
  // Long side of the first try (a smaller picture is not enlarged)
  targetPx: number;
  // If even the lowest quality is too large, the picture is made smaller in steps down to this long side
  smallestPx: number;
  // The short side never drops below this
  minShortPx?: number;
  // Name of the JPEG that is returned
  name: string;
  // Shown when even the smallest try is too large
  tooLarge: string;
}

const QUALITIES = [0.85, 0.75, 0.65, 0.55, 0.45];

export function loadImage(file: Blob, unreadable: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(unreadable));
    };
    image.src = url;
  });
}

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot prepare the picture. Please try another browser.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  return [canvas, context];
}

// Draws the image at width x height on a white background (a transparent PNG would turn black as a JPEG).
// A big picture is halved step by step first: one large jump down looks jagged.
function drawScaled(image: HTMLImageElement, width: number, height: number): HTMLCanvasElement {
  let source: CanvasImageSource = image;
  let sourceWidth = image.naturalWidth;
  let sourceHeight = image.naturalHeight;
  while (sourceWidth / 2 >= width * 2 && sourceHeight / 2 >= height * 2) {
    sourceWidth = Math.round(sourceWidth / 2);
    sourceHeight = Math.round(sourceHeight / 2);
    const [half, context] = canvasOf(sourceWidth, sourceHeight);
    context.drawImage(source, 0, 0, sourceWidth, sourceHeight);
    source = half;
  }
  const [canvas, context] = canvasOf(width, height);
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  return canvas;
}

// Returns a JPEG of the image no larger than maxBytes: first at targetPx on the long side with falling quality, then
// smaller in 0.8x steps down to smallestPx. Rejects with options.tooLarge if even that does not fit.
export async function shrinkImage(image: HTMLImageElement, options: ShrinkOptions): Promise<File> {
  const naturalWidth = image.naturalWidth;
  const naturalHeight = image.naturalHeight;
  const longest = Math.max(naturalWidth, naturalHeight);
  const shortest = Math.min(naturalWidth, naturalHeight);
  const minShort = Math.min(options.minShortPx ?? 1, shortest);
  let longSide = Math.min(options.targetPx, longest);
  for (;;) {
    // Same shape as the picture; the short side never drops below minShort
    const scale = Math.min(1, Math.max(longSide / longest, minShort / shortest));
    const canvas = drawScaled(image, Math.max(1, Math.round(naturalWidth * scale)), Math.max(1, Math.round(naturalHeight * scale)));
    for (const quality of QUALITIES) {
      const blob = await toBlob(canvas, quality);
      if (blob && blob.size <= options.maxBytes) return new File([blob], options.name, { type: "image/jpeg" });
    }
    if (longSide <= options.smallestPx || scale === minShort / shortest) break;
    longSide = Math.max(options.smallestPx, Math.round(longSide * 0.8));
  }
  throw new Error(options.tooLarge);
}

// "4.2 MB", "180 KB"
export const formatFileSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
