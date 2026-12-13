// Student photo rules (API guide, "Student photo"): JPG or PNG by the file's content, at most 400 KB here (the backend allows 500 KB),
// at least 100 x 100 px. Phone photos are 2-5 MB, so a photo is resized in the browser before it is uploaded.
export const PHOTO_ACCEPT = ".jpg,.jpeg,.png,image/jpeg,image/png";
export const PHOTO_MAX_KB = 400;
export const PHOTO_MAX_BYTES = PHOTO_MAX_KB * 1024;
export const PHOTO_MIN_PX = 100;
// The upload is about 600-800 px wide, which is far more than the 3 x 3.5 cm print needs
const TARGET_PX = 800;

const isJpegOrPng = (head: Uint8Array) =>
  (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) ||
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => head[index] === byte);

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This image could not be read. / यह फोटो पढ़ी नहीं जा सकी।"));
    };
    image.src = url;
  });
}

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

// Checks the chosen file and returns a JPEG that satisfies the upload rules (resized, under PHOTO_MAX_KB).
// Rejects with a message that can be shown to the student as is.
export async function preparePhoto(file: File): Promise<File> {
  if (file.size === 0) throw new Error("The selected file is empty. / चुनी गई फ़ाइल खाली है।");
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!isJpegOrPng(head)) throw new Error("The photo must be a JPG or PNG image. / फोटो JPG या PNG होनी चाहिए।");

  const image = await loadImage(file);
  if (image.naturalWidth < PHOTO_MIN_PX || image.naturalHeight < PHOTO_MIN_PX) {
    throw new Error(`The photo is too small. Please upload a clearer photo (at least ${PHOTO_MIN_PX} × ${PHOTO_MIN_PX} px). / कृपया साफ़ और बड़ी फोटो अपलोड करें।`);
  }

  const scale = Math.min(1, TARGET_PX / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(PHOTO_MIN_PX, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(PHOTO_MIN_PX, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot prepare the photo. Please try another browser.");
  // A transparent PNG would turn black as a JPEG
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  for (const quality of [0.85, 0.75, 0.65, 0.55, 0.45]) {
    const blob = await toBlob(canvas, quality);
    if (blob && blob.size <= PHOTO_MAX_BYTES) return new File([blob], "photo.jpg", { type: "image/jpeg" });
  }
  throw new Error(`The photo is too large. Maximum size is ${PHOTO_MAX_KB} KB. / फोटो बहुत बड़ी है, अधिकतम ${PHOTO_MAX_KB} KB।`);
}
