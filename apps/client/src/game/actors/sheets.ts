import Phaser from 'phaser';
import { jxSheetUrl, type Layer } from '../../art/jx';
import { queueDecodedTexture } from '../textureQueue';

// Original sheets as Phaser textures: loaded on demand, sliced into `${row}_${frame}` frames on first use.

export const jxTextureKey = (key: string) => `jx:${key}`;

/**
 * Queue missing sheets on the off-thread decode queue.
 */
export function requestSheets(scene: Phaser.Scene, keys: Iterable<string>): void {
  for (const key of keys) {
    const tex = jxTextureKey(key);
    if (scene.textures.exists(tex)) continue;
    queueDecodedTexture(scene, tex, jxSheetUrl(key));
  }
}

/** True once the sheet's texture exists; slices it into `${row}_${frame}` frames on first use. */
export function sheetReady(scene: Phaser.Scene, layer: Layer): boolean {
  const key = jxTextureKey(layer.key);
  if (!scene.textures.exists(key)) return false;
  const tex = scene.textures.get(key);
  if (tex.has('0_0')) return true;
  const [w, h, , , perDir, dirs, cols] = layer.meta;
  const rowsPerDir = Math.ceil(perDir / cols);
  for (let d = 0; d < dirs; d++) {
    for (let f = 0; f < perDir; f++) {
      tex.add(`${d}_${f}`, 0, (f % cols) * w, (d * rowsPerDir + Math.floor(f / cols)) * h, w, h);
    }
  }
  return true;
}
