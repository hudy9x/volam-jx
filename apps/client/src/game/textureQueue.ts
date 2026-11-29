import type Phaser from 'phaser';

export const MAX_PARALLEL_DECODE = 6;
export const DEFAULT_UPLOADS_PER_FRAME = 3;
export const BURST_UPLOADS_PER_FRAME = 4;
export const FX_CULL_MARGIN = 160;
const FAIL_RETRY_MS = 5000;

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
export class TextureUploadBudget<TImg = HTMLImageElement> {
  private readonly pendingKeys = new Set<string>();
  private readonly waitQueue: Array<{ key: string; url: string }> = [];
  private readonly readyQueue: Array<{ key: string; img: TImg }> = [];
  private readonly failedAt = new Map<string, number>();
  private inFlight = 0;

  constructor(
    private readonly startLoad: (key: string, url: string, done: (img: TImg | null) => void) => void,
    private readonly nowFn: () => number = () => Date.now(),
    private readonly maxParallel = MAX_PARALLEL_DECODE,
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

  drain(maxPerFrame: number, upload: (key: string, img: TImg) => void): number {
    if (this.readyQueue.length === 0) return 0;
    const budget = this.readyQueue.length > 20
      ? Math.max(maxPerFrame, BURST_UPLOADS_PER_FRAME)
      : maxPerFrame;
    let uploaded = 0;
    while (uploaded < budget && this.readyQueue.length > 0) {
      const item = this.readyQueue.shift()!;
      this.pendingKeys.delete(item.key);
      upload(item.key, item.img);
      uploaded++;
    }
    return uploaded;
  }

  clear(): void {
    this.pendingKeys.clear();
    this.waitQueue.length = 0;
    this.readyQueue.length = 0;
    this.failedAt.clear();
  }
}

const sceneQueues = new WeakMap<Phaser.Scene, TextureUploadBudget<HTMLImageElement>>();

function getQueue(scene: Phaser.Scene): TextureUploadBudget<HTMLImageElement> {
  let q = sceneQueues.get(scene);
  if (!q) {
    q = new TextureUploadBudget<HTMLImageElement>((_key, url, done) => {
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

/** Upload at most `maxPerFrame` already-decoded textures to WebGL per frame. */
export function drainTextureUploads(scene: Phaser.Scene, maxPerFrame = DEFAULT_UPLOADS_PER_FRAME): number {
  const q = sceneQueues.get(scene);
  if (!q || !scene.textures || scene.sys?.isActive?.() === false) return 0;
  return q.drain(maxPerFrame, (key, img) => {
    if (!scene.textures.exists(key)) scene.textures.addImage(key, img);
  });
}

/** Drop pending texture work when a scene tears down. */
export function clearTextureQueue(scene: Phaser.Scene): void {
  const q = sceneQueues.get(scene);
  if (q) q.clear();
}
