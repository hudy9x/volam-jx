import sharp from 'sharp';
import { CELL_W, CELL_H } from './model.js';
import { CUSTOM_MAP_MAX_PIXELS } from '../../packages/shared/src/maps/custom-limits.js';

export const IMAGE_OPTIONS = { limitInputPixels: CUSTOM_MAP_MAX_PIXELS, animated: false };
export const WORLD_MAX_SIDE = 8192;
export const WORLD_UPLOAD_BYTES = 32 * 1024 * 1024;
export const GROUND_UPLOAD_BYTES = 1024 * 1024 * 1024;

/** Sample exact cell centers in bounded strips; never allocate a full-map RGBA buffer. */
export async function groundAlpha(file: string, width: number, height: number): Promise<Buffer> {
  const cols = width / CELL_W, rows = height / CELL_H;
  if (!Number.isInteger(cols) || !Number.isInteger(rows)) throw Error('Ảnh nền rộng phải chia hết cho 32, cao chia hết cho 16.');
  const result = Buffer.alloc(cols * rows);
  for (let top = 0; top < height; top += 512) {
    const h = Math.min(512, height - top);
    const alpha = await sharp(file, IMAGE_OPTIONS).extract({ left: 0, top, width, height: h }).ensureAlpha().extractChannel('alpha').raw().toBuffer();
    for (let y = CELL_H / 2; y < h; y += CELL_H) for (let x = 0; x < cols; x++) {
      result[((top + y - CELL_H / 2) / CELL_H) * cols + x] = alpha[y * width + x * CELL_W + CELL_W / 2];
    }
  }
  return result;
}

/** A bounded browser overview; the source and detail tiles remain at native resolution. */
export async function groundOverview(file: string): Promise<Buffer> {
  return sharp(file, IMAGE_OPTIONS).resize(4096, 4096, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
}
