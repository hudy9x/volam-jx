# Công cụ phân tích Chrome Performance Trace (`tools/trace-analyzer`)

Công cụ độc lập giúp phân tích file `Trace-*.json` (kể cả file lớn 70–100+ MB) xuất từ Chrome DevTools Performance tab cho `jx-system-online`, phát hiện nhanh các lỗi hiệu năng Phaser 4 / WebGL / nạp asset và so sánh A/B (Trước vs Sau).

## 1. CLI

```bash
# Phân tích 1 file trace (in bảng gọn ra terminal)
npm run trace:analyze -- /Users/hudy/Downloads/Trace-20261201T001944.json

# Xuất Markdown (dán thẳng vào báo cáo / tasks/CURRENT.md) hoặc JSON
npm run trace:analyze -- /Users/hudy/Downloads/Trace-20261201T001944.json --markdown
npm run trace:analyze -- /Users/hudy/Downloads/Trace-20261201T001944.json --json

# So sánh A/B (Trước vs Sau)
npm run trace:analyze -- before.json after.json
npm run trace:analyze -- before.json after.json --markdown
```

Các tùy chọn thêm: `--top <N>` (mặc định `15`), `--heavy-kb <KB>` (mặc định `500`), `--long-ms <ms>` (mặc định `50`), `--no-noise-filter`.

## 2. Web UI

```bash
npm run trace:ui
```

Mở **http://localhost:4571/** (chỉ lắng nghe `127.0.0.1`, không mở LAN, chạy độc lập hoàn toàn với game server `:2567` / Vite `:5173`, không nạp Phaser hay HMR). Dừng server bằng `Ctrl+C`.

### Biến môi trường tùy chọn
- `TRACE_UI_PORT=4571`: đổi cổng Web UI.
- `TRACE_DIR=tools/trace-analyzer/traces`: thư mục chứa file trace cục bộ (đã nằm trong `.gitignore`, giữ `.gitkeep`).
- `TRACE_SCAN_DOWNLOADS=0`: tắt tự động liệt kê `~/Downloads/Trace-*.json`.
- `TRACE_MAX_BYTES=536870912`: giới hạn dung lượng upload stream (mặc định 512 MB).

## 3. Cơ chế phân tích

- **Đọc stream O(N):** `streamParser.ts` quét trực tiếp từng sự kiện trong `traceEvents` (hỗ trợ cả `{ metadata, traceEvents: [...] }` và mảng `[...]`) không giữ toàn bộ chuỗi JSON hay mảng 300k sự kiện trong RAM; upload trên Web UI stream thẳng vào parser theo chunk không nghẽn luồng chính.
- **Timeline theo giây:** tách khoảng thời gian đúng ranh giới từng giây cho `FPS (RAF/s)`, `Main Thread bận (ms)`, `MaxTask (ms)`, `Long Tasks >= 50 ms`, `GPU Thread bận (ms)` (`CrGpuMain`), `GC (ms)` (gộp khoảng không đếm trùng), `Network gửi/xong`, `Decode Image` và `texImage2D`.
- **CPU Profile:** ghép `Profile` + `ProfileChunk` theo `pid + id` (kể cả khi `ProfileChunk` nằm trên luồng `v8:ProfEvntProc` khác `tid`), tự loại bỏ nhiễu khởi động `CpuProfiler::StartProfiling`, tách Top Hotspots toàn trace, hàm trong `src/`, tổng hợp theo file `src/` và Call Stack.
- **Replay màn hình (`Screenshot`) & đồng bộ Long Task:** khi trace có bật **Screenshots** trong Chrome DevTools, server tách ảnh JPEG/PNG ra bộ nhớ đệm phiên LRU (`GET /api/sessions/:id/frame/:index`) để Web UI phát lại (`Phát`/`Tạm dừng` theo tốc độ `0.25×`–`2×`, tua dải filmstrip, nhảy thẳng tới `Long Task trước`/`Long Task sau`, xem song song A/B) và hiển thị ngay `Decode Image`, hàm `src/` và Call Stack gây lag tại đúng khoảnh khắc đó.
- **3 chẩn đoán lỗi đặc thù game:**
  1. **Decode Image đồng bộ trên Main Thread** (`Decode Image` chạy trên `CrRendererMain` thay vì `createImageBitmap` ở worker nền).
  2. **Cặp `texImage2D` lặp đôi** (phát hiện cả nhánh `WebGLRenderer.setTextureFilter` → `_processTexture` → `texImage2D` trong CPU Profile lẫn cặp `Decode Image` dính sát nhau).
  3. **Asset nặng (> 500 KB) tải về cùng lúc** (thuật toán sweep-line tìm số file đồng thời cao điểm và các đợt tải chồng chéo).
- **Ghi chú UI/UX:** Tuân thủ `docs/tools-ui-ux-guidelines.md` (token màu tối trung tính pha xanh `#101211`/`#181c19`/`#b9d8bf`, responsive tại `760px` & `600px`, bảng cuộn ngang có sắp xếp chuẩn ARIA, cài đặt nâng cao mặc định đóng). Công cụ không dùng preset/template lưu trên đĩa nên không tạo mục quản lý template.
