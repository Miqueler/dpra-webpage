export const STICKER_BUCKET = "sticker-photos";

/** Longest side of a photo once shrunk, in pixels. */
export const MAX_PHOTO_SIDE = 1600;
export const PHOTO_QUALITY = 0.72;
/** The bucket's own limit is 1 MB; photos come out at a few hundred kB. */
export const MAX_PHOTO_BYTES = 1024 * 1024;

export const MAX_STICKERS = 500;

/**
 * Storage included in Supabase's free plan. Only used to put the amount the
 * photos take up in context on the admin page.
 */
export const STORAGE_QUOTA_BYTES = 1024 ** 3;

/** The public URL of a photo in the bucket. */
export function stickerPhotoUrl(path: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/$/, "");
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `${base}/storage/v1/object/public/${STICKER_BUCKET}/${encoded}`;
}

/** 1536 → "1.5 kB", in the locale's number format. */
export function formatBytes(bytes: number, locale: string) {
  const units = ["B", "kB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${value.toLocaleString(locale, { maximumFractionDigits: digits })} ${units[unit]}`;
}

/** The dimensions a photo is shrunk to, keeping its proportions. */
export function fitWithin(width: number, height: number, max = MAX_PHOTO_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Shrinks a photo in the browser before it is uploaded: at most
 * MAX_PHOTO_SIDE pixels on its longest side, as WebP, or JPEG where the
 * browser cannot write WebP. Re-drawing the photo also drops its metadata,
 * camera GPS included. Turned the right way up first, from its EXIF.
 */
export async function compressPhoto(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = fitWithin(bitmap.width, bitmap.height);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  // Browsers that cannot write WebP hand back a PNG instead.
  let blob = await encode(canvas, "image/webp", PHOTO_QUALITY);
  if (!blob || blob.type !== "image/webp") {
    blob = await encode(canvas, "image/jpeg", PHOTO_QUALITY);
  }
  // A very detailed photo can still come out large: try harder once.
  if (blob && blob.size > MAX_PHOTO_BYTES) {
    blob = await encode(canvas, blob.type, 0.5);
  }
  if (!blob || blob.size > MAX_PHOTO_BYTES) throw new Error("too_large");
  return blob;
}
