import { loadImage, shrinkImage } from "./image-shrink";

// Student photo rules (API guide, "Student photo"): JPG or PNG by the file's content, at most 500 KB (set on the server),
// at least 100 x 100 px. The student may pick any photo of any size, in any format the browser can open (JPG, PNG, WebP, and HEIC
// where the browser supports it): it is resized in the browser (lib/image-shrink.ts) and always uploaded as a JPEG under PHOTO_MAX_KB.
export const PHOTO_ACCEPT = "image/*";
export const PHOTO_MAX_KB = 500;
// Counted as 1000 bytes a KB, so a photo fits whichever way the server counts
export const PHOTO_MAX_BYTES = PHOTO_MAX_KB * 1000;
export const PHOTO_MIN_PX = 100;

// Checks the chosen file and returns a JPEG that satisfies the upload rules (resized, under PHOTO_MAX_KB).
// Rejects with a message that can be shown to the student as is.
export async function preparePhoto(file: File): Promise<File> {
  if (file.size === 0) throw new Error("The selected file is empty. / चुनी गई फ़ाइल खाली है।");

  const image = await loadImage(
    file,
    "This file is not a photo we can open. Please choose a JPG, PNG or WebP photo. / यह फ़ाइल खोली नहीं जा सकी, कृपया JPG, PNG या WebP फोटो चुनें।",
  );
  if (image.naturalWidth < PHOTO_MIN_PX || image.naturalHeight < PHOTO_MIN_PX) {
    throw new Error(`The photo is too small. Please upload a clearer photo (at least ${PHOTO_MIN_PX} × ${PHOTO_MIN_PX} px). / कृपया साफ़ और बड़ी फोटो अपलोड करें।`);
  }

  // At most 800 px on the long side, far more than the 3 x 3.5 cm print needs; if needed smaller, down to 400 px
  return shrinkImage(image, {
    maxBytes: PHOTO_MAX_BYTES,
    targetPx: 800,
    smallestPx: 400,
    minShortPx: PHOTO_MIN_PX,
    name: "photo.jpg",
    tooLarge: `This photo could not be made smaller than ${PHOTO_MAX_KB} KB. Please choose another photo. / यह फोटो ${PHOTO_MAX_KB} KB से छोटी नहीं हो सकी, कृपया दूसरी फोटो चुनें।`,
  });
}
