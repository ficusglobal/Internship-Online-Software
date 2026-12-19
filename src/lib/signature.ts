// Draws a person's name the way people sign: short, slanted upwards, in pen ink, with a stroke underneath.
// The result is an image, so the sheet on the screen and the PDF show exactly the same signature.

const FONT = '"Ficus Signature", "Segoe Script", "Snell Roundhand", cursive';
const INK = "#1d2f8f";
const SIZE = 150; // px, about five times the printed size, so it stays sharp in the PDF
const SLANT = (-6 * Math.PI) / 180;
const TITLES = /^(dr|prof|professor|mr|mrs|ms|miss|shri|shree|smt|er|sir|madam)$/i;

export interface SignatureImage {
  url: string;
  // Width divided by height
  ratio: number;
}

/** "Dr. R. K. Sharma" -> "R.K.Sharma", "MUKUL KUMAR" -> "Mukul Kumar", "Ram Kumar Singh" -> "R.K.Singh", "SKT" -> "SKT" */
export function signatureText(name: string): string {
  const words = name.split(/[\s.]+/).filter(Boolean);
  while (words.length > 1 && TITLES.test(words[0])) words.shift();
  const shown = words.map((word) => {
    // A short word in capitals is a set of initials
    if (word === word.toUpperCase() && word.length <= (words.length === 1 ? 4 : 2)) return word;
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  });
  if (shown.length <= 2) return shown.map((word, index) => (word.length <= 2 && index < shown.length - 1 ? `${word}.` : word)).join(shown[0]?.length <= 2 ? "" : " ");
  const last = shown[shown.length - 1];
  return `${shown.slice(0, -1).slice(0, 3).map((word) => (word.length <= 2 ? word : word.charAt(0))).join(".")}.${last}`;
}

// One pen stroke along a curve: thin where the pen lands and lifts, thicker in the middle
function stroke(context: CanvasRenderingContext2D, [a, b, c, d]: Array<[number, number]>, thickest: number) {
  const steps = 240;
  for (let step = 0; step <= steps; step++) {
    const t = step / steps;
    const u = 1 - t;
    const at = (axis: 0 | 1) => u ** 3 * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t ** 3 * d[axis];
    context.beginPath();
    context.arc(at(0), at(1), 0.5 + (thickest - 0.5) * Math.sin(Math.PI * t) ** 0.8, 0, 2 * Math.PI);
    context.fill();
  }
}

async function draw(name: string): Promise<SignatureImage | null> {
  const text = signatureText(name);
  if (!text) return null;
  await document.fonts?.load(`${SIZE}px "Ficus Signature"`, text).catch(() => undefined);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.font = `${SIZE}px ${FONT}`;
  const size = context.measureText(text);
  const left = size.actualBoundingBoxLeft;
  const width = left + size.actualBoundingBoxRight;
  const up = size.actualBoundingBoxAscent;
  // The stroke runs below the letters, through their tails
  const down = Math.max(size.actualBoundingBoxDescent, SIZE * 0.3);
  const pad = 8;
  const rise = Math.abs(Math.sin(SLANT)) * width * 1.06;
  canvas.width = Math.ceil(width * 1.06 + up * Math.abs(Math.sin(SLANT)) + pad * 2);
  canvas.height = Math.ceil(up + down + rise + pad * 2);

  // Resizing a canvas clears its settings
  context.font = `${SIZE}px ${FONT}`;
  context.fillStyle = INK;
  // Turning the text moves its top to the left
  context.translate(pad + up * Math.abs(Math.sin(SLANT)), pad + up + rise);
  context.rotate(SLANT);
  context.fillText(text, left, 0);
  // A little more ink: the font's thin lines would fade at the size of a table row
  context.strokeStyle = INK;
  context.lineWidth = 2.2;
  context.lineJoin = "round";
  context.strokeText(text, left, 0);
  const y = SIZE * 0.17;
  stroke(context, [[width * 0.14, y + SIZE * 0.07], [width * 0.4, y - SIZE * 0.03], [width * 0.72, y + SIZE * 0.1], [width * 1.04, y - SIZE * 0.07]], 3.4);
  return trim(canvas, context);
}

// Cuts the empty edges off, so the signature itself fills the place it gets
function trim(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D): SignatureImage | null {
  const { width, height } = canvas;
  const { data } = context.getImageData(0, 0, width, height);
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  if (right < 0) return null;
  const trimmed = document.createElement("canvas");
  trimmed.width = right - left + 1;
  trimmed.height = bottom - top + 1;
  trimmed.getContext("2d")?.drawImage(canvas, -left, -top);
  return { url: trimmed.toDataURL("image/png"), ratio: trimmed.width / trimmed.height };
}

const drawn = new Map<string, Promise<SignatureImage | null>>();

/** The signature of a name, drawn once. null when there is no name. */
export function signatureImage(name: string): Promise<SignatureImage | null> {
  const key = name.trim();
  let image = drawn.get(key);
  if (!image) {
    image = draw(key);
    drawn.set(key, image);
  }
  return image;
}
