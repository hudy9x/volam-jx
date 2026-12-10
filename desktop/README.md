# JX Launcher — Multi-Instance Desktop Wrapper

Ứng dụng desktop tối giản bằng **Tauri v2** nhúng trực tiếp URL game (`http://localhost:5173`) và hỗ trợ mở nhiều cửa sổ/instance với bộ nhớ (`localStorage`, `cookies`, `IndexedDB`, `Cache`) hoàn toàn tách biệt.

## Cách chạy

1. Đảm bảo server + client game đang chạy ở `http://localhost:5173` (tại gốc repo chạy `npm run dev`).
2. Tại thư mục `desktop/`:

```bash
npm install
npm run dev
```

## Build app macOS (`.app`)

```bash
npm run build
```

File `.app` xuất ra tại: `desktop/src-tauri/target/release/bundle/macos/JXLauncher_v0_2_2.app`.

## Mở nhiều instance

- Bấm **`Cmd + N`** (hoặc menu **Instance → Mở Instance mới**) để mở thêm cửa sổ `#2`, `#3`, `#4`… Mỗi cửa sổ tự nhận một slot độc lập (`slot-1`, `slot-2`, …) với `WKWebsiteDataStore` riêng trên macOS (hoặc `data_directory` riêng trên Windows/Linux).
- Hoặc mở thêm process độc lập bằng `open -n "JXLauncher_v0_2_2.app"`: file lock theo slot tự động cấp slot trống tiếp theo để không trùng bộ nhớ.
- Mở cài đặt qua menu **Instance → Cài đặt…** (`Cmd + ,`) để đổi URL game hoặc bật/tắt **DevTools** (`Cmd + Option + I` / menu **Mở / Đóng DevTools**); cũng hỗ trợ biến môi trường `JX_GAME_URL` hoặc tham số `--url <url>`.
- Đổi kích thước cửa sổ qua menu **Kích thước**:
  - **To**: `1291×846` (`Cmd + 1`)
  - **Nhỏ**: `640×400` (`Cmd + 2`)
  - `Áp dụng cho tất cả cửa sổ` (`Cmd + Shift + 0`)
