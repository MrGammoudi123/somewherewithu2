/** Strict limits that keep the album small enough for a free database: at most ~2.9 MB in all. */
export const PHOTO_LIMIT = 24;
export const PHOTO_CHARS = 120_000; // about 90 kB of JPEG
export const PHOTO_WIDTH = 640;
export const PHOTO_HEIGHT = 640;
const JPEG = /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/;

/** Reads width and height from the JPEG itself, so the limit does not depend on the sender's word. */
export function jpegSize(dataUrl: string): { w: number; h: number } | null {
  let bytes: string;
  try { bytes = atob(dataUrl.slice(dataUrl.indexOf(",") + 1)); } catch { return null; }
  for (let i = 2; i + 8 < bytes.length; ) {
    if (bytes.charCodeAt(i) !== 0xff) return null;
    const marker = bytes.charCodeAt(i + 1);
    const word = (o: number) => (bytes.charCodeAt(o) << 8) | bytes.charCodeAt(o + 1);
    if (marker >= 0xc0 && marker <= 0xc3) return { h: word(i + 5), w: word(i + 7) };
    i += 2 + word(i + 2);
  }
  return null;
}

export type Checked = { ok: true; id: string; image: string; caption: string } | { ok: false; code: "bad" | "large" };
export function checkPhoto(body: unknown): Checked {
  const b = body as { id?: unknown; image?: unknown; caption?: unknown } | null;
  if (!b || typeof b.id !== "string" || !/^[\w-]{8,40}$/.test(b.id) || typeof b.image !== "string") return { ok: false, code: "bad" };
  if (b.image.length > PHOTO_CHARS) return { ok: false, code: "large" };
  if (!JPEG.test(b.image)) return { ok: false, code: "bad" };
  const size = jpegSize(b.image);
  if (!size) return { ok: false, code: "bad" };
  if (size.w > PHOTO_WIDTH || size.h > PHOTO_HEIGHT) return { ok: false, code: "large" };
  return { ok: true, id: b.id, image: b.image, caption: typeof b.caption === "string" ? b.caption.trim().slice(0, 120) : "" };
}
