---
name: phaser-webgl-texture-perf
description: >-
  Runbook tối ưu giải mã ảnh, upload texture WebGL và phân tích Chrome Performance Trace
  (`Trace-*.json`) cho Phaser 4 trong `jx-system-online`. Dùng khi điều tra giật/lag
  lúc nạp cảnh đông người, phân tích file trace Chrome DevTools, sửa `textureQueue.ts` /
  `MapView.ts` / cấu hình WebGL `ImageBitmap`, hoặc kiểm tra lỗi `texImage2D` / lật ngược ảnh.
---

# Tối ưu Texture WebGL & Phân tích Chrome Trace (Phaser 4)

## 1. Cách đọc Chrome DevTools `Trace-*.json`

- **Ưu tiên dùng tool có sẵn (`tools/trace-analyzer`):** khi người dùng gửi/upload file `Trace-*.json`, chạy ngay CLI thay vì viết script phân tích rời:
  - Phân tích 1 file: `npm run trace:analyze -- <trace.json>` (thêm `--markdown` hoặc `--json` khi cần tổng hợp/lọc số liệu).
  - So sánh A/B (Trước vs Sau): `npm run trace:analyze -- <before.json> <after.json>`.
  - Mở Web UI trực quan (biểu đồ theo giây, waterfall asset, **Replay màn hình `Screenshot`** đồng bộ từng Long Task & Call Stack): `npm run trace:ui` tại `http://localhost:4571/` (chi tiết xem `tools/trace-analyzer/README.md`).
- **Xác định đúng luồng:** lọc `CrRendererMain` (Main Thread) và `CrGpuMain` (GPU Process) qua sự kiện `M` (`thread_name`).
- **Đọc CPU Profile đúng cách:** sự kiện `Profile` nằm trên `CrRendererMain`, nhưng các `ProfileChunk` có thể nằm trên luồng `v8:ProfEvntProc` khác `tid` — **khớp theo `pid` + `id` (ví dụ `'0x1'`)**, không lọc cứng theo `tid` của `CrRendererMain`.
- **Loại nhiễu khởi động profiler:** bỏ qua `CpuProfiler::StartProfiling` (~300–350 ms) ở giây `0s` vì đó là chi phí bật DevTools, không phải lỗi game.
- **Dấu hiệu nghẽn nạp texture:**
  - Task dài `>= 50 ms` kèm `Decode Image` đồng bộ trên Main Thread và `gl.texImage2D` chiếm phần lớn thời gian hoạt động.
  - Nếu thấy từng cặp `Decode Image` giống nhau dính sát nhau ở cùng thời điểm → dấu hiệu `texImage2D` bị gọi 2 lần cho mỗi texture.

---

## 2. Giải mã ngoài luồng chính bằng `createImageBitmap` & Bẫy WebGL

- **Vì sao không dùng `HTMLImageElement` + `img.decode()`:** `img.decode()` chỉ giải mã cho compositor cache; khi truyền `HTMLImageElement` vào `gl.texImage2D`, Chromium vẫn chạy `Decode Image` đồng bộ trên Main Thread (có thể mất ~80+ ms cho 1 spritesheet WebP lớn).
- **Cách chuẩn:** tải bằng `fetch(url)` → `res.blob()` → `createImageBitmap(blob, opts)` (fallback về `new Image()` + `img.decode()` nếu runtime không có `createImageBitmap`/`fetch`, ví dụ môi trường unit test Node VM).
- **Bẫy chí mạng (lật ngược hình & sai viền alpha):**
  - Phaser 4 mặc định tạo `TextureSource` với `flipY = true` và `WebGLTextureWrapper` với `pma = true`.
  - Theo chuẩn WebGL, `gl.texImage2D(..., ImageBitmap)` **bỏ qua** `UNPACK_FLIP_Y_WEBGL` và `UNPACK_PREMULTIPLY_ALPHA_WEBGL`.
  - **Bắt buộc:** khi `scene.game?.renderer?.gl` đang bật, phải truyền:
    ```ts
    { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' }
    ```
    vào `createImageBitmap(blob, opts)`. Nếu chạy Canvas renderer (không có `.gl`), bỏ qua tùy chọn này (`undefined`).
- **Giải phóng bộ nhớ:** luôn gọi `bitmap.close()` (bọc `try/catch`) khi texture bị hủy trước khi upload, trùng key, bị evict (`dropRegion`/`dropChunk`), hoặc `clearTextureQueue()`.

---

## 3. Vá lỗi Phaser 4 gọi `texImage2D` 2 lần khi `antialias: false`

- **Nguyên nhân trong Phaser 4:** `TextureSource.init()` gọi `createTextureFromSource()` (→ `texImage2D` lần 1), sau đó kiểm tra `if (!game.config.antialias) this.setFilter(1)`. Hàm `WebGLRenderer.setTextureFilter()` lại gọi `texture.update(texture.pixels, ...)` → `_processTexture()` → **`gl.texImage2D` lần 2** cho mọi texture.
- **Cách sửa (`patchPhaserSetTextureFilter` trong `apps/client/src/game/textureQueue.ts`):**
  - Gắn ngay khi khởi tạo `Phaser.Game` / `Phaser.Core.Events.BOOT` ở `apps/client/src/game/index.ts`.
  - Thay `renderer.setTextureFilter(texture, filter)` để chỉ bind `texture` vào unit `0`, cập nhật `texture.minFilter` / `texture.magFilter` và gọi `gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER | TEXTURE_MAG_FILTER, glFilter)` (rồi bind lại `currentTexture`), **không gọi `texture.update()`**.

---

## 4. Xếp hàng 1 lần/frame & Giới hạn thời gian (`4 ms/frame`)

- **Chỉ drain 1 lần/frame:** gọi `drainTextureUploads(this)` duy nhất trong `WorldScene.update()` (`apps/client/src/game/WorldScene.ts`), không gọi trùng trong `SkillFx.update()`.
- **Time-slice theo ms:** `TextureUploadBudget.drain()` và `MapView.drainUploads()` giới hạn tổng thời gian upload mỗi frame (`4 ms` qua `performance.now()`), nhưng luôn upload ít nhất `1` texture mỗi lần gọi để tránh đói hàng đợi khi gặp file lớn.
- **Lưu ý riêng cho `MapView.ts`:**
  - `tests/map-streaming.test.cjs` nạp `MapView.ts` bằng `vm.runInNewContext` sau khi xóa toàn bộ dòng `import ...;`. Vì vậy **không import helper từ `textureQueue.ts` vào `MapView.ts`** — giữ logic `createImageBitmap` và `pendingUploads` tự chứa trong `MapView.ts`.
  - Chỉ xếp hàng upload (`isReady = true`) sau khi `MapView.ready()` hoàn tất; trong lúc `ready()` đang chạy (map gốc cần tải xong trước khi vào cảnh), upload trực tiếp để không deadlock `Promise.all(jobs)`.
  - Trong `removeTexture()`, kiểm tra `typeof textures.get === 'function'` trước khi đọc `tex.source` vì mock trong test chỉ có `exists`, `addImage`, `remove`.

---

## 5. Lệnh kiểm chứng sau khi sửa

```bash
node --import tsx --test tests/render-perf.test.ts tests/map-streaming.test.cjs tests/culling.test.cjs tests/control-effects-render.test.cjs
npm run typecheck && npm run build && git diff --check
```
