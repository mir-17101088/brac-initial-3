// A photo as it comes from the camera is 3 to 12 MB; kept or sent, it is about 300 KB. Drawing it
// again also drops what the camera wrote into the file, the place it was taken included.

/** Longest side in pixels: sharp across a phone, and on half a computer screen. */
export const LONGEST = 1600;
/** Above this a photo full of leaves or crowds is packed a little tighter. */
const HEAVY = 700_000;

export interface Shrunk {
  blob: Blob;
  width: number;
  height: number;
}

/** The size inside `max` with the same shape; a small photo is never blown up. */
export function fitInside(width: number, height: number, max = LONGEST): [number, number] {
  const k = Math.min(1, max / Math.max(width, height));
  return [Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k))];
}

/** Through an <img>, which turns the photo the right way up and reads huge ones in small steps. */
function open(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const done = (ok: boolean) => {
      // Drawn at once by the caller, so the address may go in the next moment.
      setTimeout(() => URL.revokeObjectURL(url), 0);
      if (ok && img.naturalWidth) resolve(img);
      else reject(new Error('Not a picture this browser can read'));
    };
    img.onload = () => done(true);
    img.onerror = () => done(false);
    img.src = url;
  });
}

const pack = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('The picture could not be packed'))),
      'image/jpeg',
      quality,
    ),
  );

/** Rejects when the browser can't read the file (a HEIC on most Android phones). */
export async function shrink(file: Blob): Promise<Shrunk> {
  const img = await open(file);
  const [width, height] = fitInside(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('No canvas');
  pen.fillStyle = '#ffffff'; // see-through parts would turn black
  pen.fillRect(0, 0, width, height);
  pen.drawImage(img, 0, 0, width, height);
  let blob = await pack(canvas, 0.82);
  if (blob.size > HEAVY) blob = await pack(canvas, 0.64);
  canvas.width = 0; // old phones give the memory back only then
  return { blob, width, height };
}
