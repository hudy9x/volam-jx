import type { Project } from '../model.js';

/** Fetch native-resolution ground only inside the viewport, with bounded decoded-image memory. */
export class GroundTiles {
  private key = '';
  private cache = new Map<string, HTMLImageElement>();
  private pending = new Set<string>();
  private failed = new Set<string>();
  private active = 0;
  private generation = 0;
  reset(): void { this.generation++; this.key = ''; this.cache.clear(); this.pending.clear(); this.failed.clear(); }
  draw(ctx: CanvasRenderingContext2D, p: Project, bounds: { left: number; top: number; right: number; bottom: number }, zoom: number, redraw: () => void, error: (text: string) => void): void {
    if (!p.ground || Math.max(p.width, p.height) <= 8192) return;
    const base = `/api/projects/${p.id}/assets/${p.ground.id}`;
    if (base !== this.key) { this.reset(); this.key = base; }
    if (zoom < .5) return;
    const x0 = Math.max(0, Math.floor(bounds.left / 512)), y0 = Math.max(0, Math.floor(bounds.top / 512));
    const x1 = Math.min(Math.ceil(p.width / 512) - 1, Math.floor(bounds.right / 512));
    const y1 = Math.min(Math.ceil(p.height / 512) - 1, Math.floor(bounds.bottom / 512));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const key = `${x}_${y}`, image = this.cache.get(key);
      if (image) {
        this.cache.delete(key); this.cache.set(key, image);
        ctx.drawImage(image, x * 512, y * 512);
      } else if (this.active < 4 && !this.pending.has(key) && !this.failed.has(key)) {
        this.pending.add(key); this.active++;
        const generation = this.generation;
        const next = new Image(); next.src = `${base}?tile=${key}`;
        void next.decode().then(() => {
          if (this.generation !== generation) return;
          this.cache.set(key, next);
          while (this.cache.size > 128) this.cache.delete(this.cache.keys().next().value!);
        }).catch(() => {
          if (this.generation === generation) { this.failed.add(key); error('Không tải được một mảnh ground. Tải lại thiết kế để thử lại.'); }
        }).finally(() => { this.active--; if (this.generation === generation) this.pending.delete(key); redraw(); });
      }
    }
  }
}
