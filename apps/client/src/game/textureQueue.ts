import type Phaser from 'phaser';

export const MAX_PARALLEL_DECODE = 6;
export const DEFAULT_UPLOADS_PER_FRAME = 3;
export const BURST_UPLOADS_PER_FRAME = 4;
export const DEFAULT_UPLOAD_BUDGET_MS = 4;
export const FX_CULL_MARGIN = 160;
const FAIL_RETRY_MS = 5000;

export type DecodedTextureSource = HTMLImageElement | ImageBitmap;

/** WebGL ignores UNPACK_FLIP_Y_WEBGL / UNPACK_PREMULTIPLY_ALPHA_WEBGL for ImageBitmap, so bake them at decode. */
export const BITMAP_WEBGL_OPTIONS: ImageBitmapOptions = {
  imageOrientation: 'flipY',
  premultiplyAlpha: 'premultiply',
};

export function bitmapOptionsForScene(
  scene: { game?: { renderer?: { gl?: unknown } } } | undefined,
): ImageBitmapOptions | undefined {
  return scene?.game?.renderer?.gl ? BITMAP_WEBGL_OPTIONS : undefined;
}

/** Safely release an ImageBitmap if `src` is a closeable bitmap-like object. */
export function closeIfBitmap(src: unknown): void {
  if (src && typeof src === 'object' && typeof (src as { close?: unknown }).close === 'function') {
    try { (src as { close: () => void }).close(); } catch { /* already closed */ }
  }
}

interface PhaserWebGLTextureLike {
  minFilter?: number;
  magFilter?: number;
}

interface PhaserWebGLRendererLike {
  gl?: {
    TEXTURE_2D: number;
    TEXTURE_MIN_FILTER: number;
    TEXTURE_MAG_FILTER: number;
    LINEAR: number;
    NEAREST: number;
    texParameteri: (target: number, pname: number, param: number) => void;
  };
  glTextureUnits?: {
    units?: unknown[];
    bind: (texture: unknown, unit: number) => void;
  };
  setTextureFilter?: (texture: PhaserWebGLTextureLike, filter: number) => unknown;
  __vltkPatchedSetTextureFilter?: boolean;
}

/**
 * Patch Phaser 4 WebGLRenderer.setTextureFilter so changing the filter mode
 * only updates GL texParameteri instead of calling texture.update() (which
 * re-runs gl.texImage2D a second time per texture when antialias is false).
 */
export function patchPhaserSetTextureFilter(renderer: unknown): boolean {
  const r = renderer as PhaserWebGLRendererLike | null | undefined;
  if (!r || r.__vltkPatchedSetTextureFilter) return false;
  if (!r.gl || !r.glTextureUnits || typeof r.glTextureUnits.bind !== 'function' || typeof r.setTextureFilter !== 'function') {
    return false;
  }
  const gl = r.gl;
  const texUnits = r.glTextureUnits;
  r.setTextureFilter = function (texture: PhaserWebGLTextureLike, filter: number) {
    const glFilter = filter === 0 ? gl.LINEAR : gl.NEAREST;
    const currentTexture = Array.isArray(texUnits.units) ? texUnits.units[0] : undefined;
    texUnits.bind(texture, 0);
    texture.minFilter = glFilter;
    texture.magFilter = glFilter;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, glFilter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, glFilter);
    if (currentTexture) {
      texUnits.bind(currentTexture, 0);
    }
    return r;
  };
  r.__vltkPatchedSetTextureFilter = true;
  return true;
}

/** Pure camera frustum check for skill FX culling. */
export function isFxInView(
  x: number,
  y: number,
  view: { x: number; y: number; right: number; bottom: number } | undefined,
  margin = FX_CULL_MARGIN,
): boolean {
  if (!view) return true;
  return x >= view.x - margin && x <= view.right + margin && y >= view.y - margin && y <= view.bottom + margin;
}

export interface ReadyTextureItem {
  key: string;
  img: HTMLImageElement;
}

/**
 * Pure, testable queue & budget tracker for off-thread decoded textures.
 * Ensures deduplication, concurrency limits on decode, and bounded per-frame GPU uploads.
 */
export class TextureUploadBudget<TImg = DecodedTextureSource> {
  private readonly pendingKeys = new Set<string>();
  private readonly waitQueue: Array<{ key: string; url: string }> = [];
  private readonly readyQueue: Array<{ key: string; img: TImg }> = [];
  private readonly failedAt = new Map<string, number>();
  private inFlight = 0;

  constructor(
    private readonly startLoad: (key: string, url: string, done: (img: TImg | null) => void) => void,
    private readonly nowFn: () => number = () => Date.now(),
    private readonly maxParallel = MAX_PARALLEL_DECODE,
    private readonly perfNowFn: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  ) {}

  get queuedCount(): number {
    return this.waitQueue.length + this.inFlight;
  }

  get readyCount(): number {
    return this.readyQueue.length;
  }

  enqueue(key: string, url: string, exists: boolean): boolean {
    if (exists || this.pendingKeys.has(key)) return false;
    const failed = this.failedAt.get(key);
    if (failed !== undefined && this.nowFn() - failed < FAIL_RETRY_MS) return false;
    this.failedAt.delete(key);
    this.pendingKeys.add(key);
    this.waitQueue.push({ key, url });
    this.pump();
    return true;
  }

  private pump(): void {
    while (this.inFlight < this.maxParallel && this.waitQueue.length > 0) {
      const next = this.waitQueue.shift()!;
      this.inFlight++;
      let settled = false;
      this.startLoad(next.key, next.url, img => {
        if (settled) return;
        settled = true;
        this.inFlight--;
        if (img) {
          this.readyQueue.push({ key: next.key, img });
        } else {
          this.pendingKeys.delete(next.key);
          this.failedAt.set(next.key, this.nowFn());
        }
        this.pump();
      });
    }
  }

  drain(
    maxPerFrame: number,
    upload: (key: string, img: TImg) => void,
    timeBudgetMs = DEFAULT_UPLOAD_BUDGET_MS,
  ): number {
    if (this.readyQueue.length === 0) return 0;
    const budget = this.readyQueue.length > 20
      ? Math.max(maxPerFrame, BURST_UPLOADS_PER_FRAME)
      : maxPerFrame;
    const start = this.perfNowFn();
    let uploaded = 0;
    while (uploaded < budget && this.readyQueue.length > 0) {
      if (uploaded > 0 && timeBudgetMs > 0 && this.perfNowFn() - start >= timeBudgetMs) break;
      const item = this.readyQueue.shift()!;
      this.pendingKeys.delete(item.key);
      upload(item.key, item.img);
      uploaded++;
    }
    return uploaded;
  }

  clear(): void {
    for (const item of this.readyQueue) closeIfBitmap(item.img);
    this.pendingKeys.clear();
    this.waitQueue.length = 0;
    this.readyQueue.length = 0;
    this.failedAt.clear();
  }
}

const sceneQueues = new WeakMap<Phaser.Scene, TextureUploadBudget<DecodedTextureSource>>();

function loadViaImage(url: string, done: (img: DecodedTextureSource | null) => void): void {
  if (typeof Image === 'undefined') { done(null); return; }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (typeof img.decode === 'function') {
      void img.decode().then(() => done(img), () => done(null));
    } else {
      done(img);
    }
  };
  img.onerror = () => done(null);
  img.src = url;
}

function getQueue(scene: Phaser.Scene): TextureUploadBudget<DecodedTextureSource> {
  let q = sceneQueues.get(scene);
  if (!q) {
    const bitmapOpts = bitmapOptionsForScene(scene as { game?: { renderer?: { gl?: unknown } } });
    q = new TextureUploadBudget<DecodedTextureSource>((_key, url, done) => {
      if (typeof createImageBitmap === 'function' && typeof fetch === 'function') {
        fetch(url)
          .then(res => (res.ok ? res.blob() : Promise.reject(new Error(`HTTP ${res.status}`))))
          .then(blob => (bitmapOpts ? createImageBitmap(blob, bitmapOpts) : createImageBitmap(blob)))
          .then(bitmap => done(bitmap))
          .catch(() => done(null));
        return;
      }
      loadViaImage(url, done);
    });
    sceneQueues.set(scene, q);
  }
  return q;
}

/** Queue a texture to be fetched & decoded off the main thread before GPU upload. */
export function queueDecodedTexture(scene: Phaser.Scene, key: string, url: string): void {
  if (!scene.textures) return;
  getQueue(scene).enqueue(key, url, scene.textures.exists(key));
}

/** Upload at most `maxPerFrame` already-decoded textures to WebGL per frame within `timeBudgetMs`. */
export function drainTextureUploads(
  scene: Phaser.Scene,
  maxPerFrame = DEFAULT_UPLOADS_PER_FRAME,
  timeBudgetMs = DEFAULT_UPLOAD_BUDGET_MS,
): number {
  const q = sceneQueues.get(scene);
  if (!q || !scene.textures || scene.sys?.isActive?.() === false) return 0;
  return q.drain(maxPerFrame, (key, img) => {
    if (scene.textures.exists(key)) {
      closeIfBitmap(img);
    } else {
      scene.textures.addImage(key, img as unknown as HTMLImageElement);
    }
  }, timeBudgetMs);
}

/** Drop pending texture work when a scene tears down. */
export function clearTextureQueue(scene: Phaser.Scene): void {
  const q = sceneQueues.get(scene);
  if (q) q.clear();
}
