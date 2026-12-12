# Nhiệm vụ Dã Tẩu — Tổng quan & Vật phẩm thu thập

> Nguồn chuẩn cho hệ thống nhiệm vụ **Dã Tẩu (Bạch Bào Tẩu)** trong `jx-system-online`, đối chiếu từ `/Users/hudy/ws/volam-3005/Server/script/global/npcchucnang/datau.lua`. Cập nhật 2026-12-12.

## 1. Tổng quan hệ thống hiện tại

- **Điều kiện & Giới hạn:** Nhân vật từ **cấp 10 (`DATAU_MIN_LEVEL = 10`)** và đã gia nhập môn phái; tối đa **40 nhiệm vụ/ngày (`DATAU_MAX_PER_DAY = 40`)**.
- **Nhận & Trả nhiệm vụ:** Tại NPC **Bạch Bào Tẩu (Dã Tẩu)** trong thành thị hoặc thôn trấn (`MAPS[id].safe || Country`), trong bán kính `DATAU_NPC_RANGE = 180` iso px (`packages/shared/src/activities/datau.ts`).
- **Hủy nhiệm vụ:** Hủy thường làm mất chuỗi (`streak = 0`); dùng **100 mảnh Sơn Hà Xã Tắc (`DATAU_SHXT_CANCEL_COST = 100`)** để hủy mà vẫn giữ chuỗi. Server ghi nhớ `mapId` vừa hủy để tránh giao lại ngay ở lượt kế tiếp.
- **9 mốc tích lũy:** `500`, `1.000`, `2.000`, `3.000`, `4.000`, `5.000`, `7.000`, `9.000`, `10.000` nhiệm vụ (`DATAU_MILESTONES`).
- **Các loại nhiệm vụ (`DaTauQuestKind`):**
  - `kill`: Tiêu diệt quái tại bản đồ luyện công phù hợp cấp độ.
  - `map_find`: Đánh quái tại bản đồ chỉ định để thu thập `1–3` mảnh Địa Đồ Chí.
  - `exp`: Tích lũy thêm kinh nghiệm (`EXP`).
  - `item`: Thu thập vật phẩm giao nộp cho Bạch Bào Tẩu *(đã triển khai Nhóm 1)*.
  - `money`: Giao nộp ngân lượng (tối đa `DATAU_MONEY_MAX = 5.000` lượng).

---

## 2. Danh sách 4 nhóm vật phẩm nộp nhiệm vụ (từ dễ đến khó)

Đối chiếu từ `volam-3005` (`ITEM_QUEST_LEVEL`, `KIND_EQUIP_NOTMAGIC`, `KIND_ITEM_MAT`, `KIND_EQUIP_HAVEMAGIC`), các vật phẩm dùng để **nộp nhiệm vụ** được chia thành 4 nhóm theo độ khó tìm kiếm:

### Nhóm 1 — Dễ tìm: Trang sức thường không yêu cầu thuộc tính *(ĐÃ TRIỂN KHAI)*

- **Đặc điểm:** Chỉ cần đúng chủng loại và bậc (`defId`), không phân biệt phẩm chất (trắng/xanh) hay dòng thuộc tính.
- **Phân tầng theo cấp nhân vật** (`tier = min(10, max(1, floor(level / 10) + 1))`):
  - `tier <= 6` (cấp `< 60`): lấy đúng bậc `tier`.
  - `tier >= 7` (cấp `>= 60`): lấy trong khoảng bậc `6..tier` (cấp 80+ bắt đầu có bậc 9, cấp 90+ có bậc 10 — phải mua ở sạp hàng người chơi/bot hoặc nhặt quái vì Thợ Rèn chỉ bán tối đa cấp 8).
- **Danh sách 50 món thuộc 5 loại trang sức (cấp 1 → cấp 10):**
  1. **Nhẫn (`ring-0-1` .. `ring-0-10`):** Hoàng Ngọc Giới Chỉ (1), Nhẫn quả trám (2), Phù Dung Thạch Giới Chỉ (3), Phỉ Thúy Giới Chỉ (4), Thúy Lựu Thạch Giới Chỉ (5), Tổ Mẫu Lục Giới Chỉ (6), Hải Lam Bảo Thạch Giới Chỉ (7), Hồng Bảo Thạch Giới Chỉ (8), Lam Bảo Thạch Giới Chỉ (9), Toàn Thạch Giới Chỉ (10).
  2. **Hương Nang (`pendant-0-1` .. `pendant-0-10`):** Huân Y (1), Mạt Lị (2), Nhũ Hương (3), Lan hoa (4), Hợp Hoan (5), Tử Phương (6), Trầm Đàn (7), Tiên Xạ (8), Già Nam (9), Long Tiên Hương Nang (10).
  3. **Ngọc Bội (`pendant-1-1` .. `pendant-1-10`):** Lục Du (1), Kinh Bạch (2), Đào Hoa (3), Mai Hoa (4), Ngũ Sắc (5), Thanh Ngọc (6), Bích Ngọc (7), Mặc Ngọc (8), Hoàng Ngọc Ngọc Bội (9), Dương Chỉ Bạch Ngọc (10).
  4. **Dây Chuyền (`amulet-0-1` .. `amulet-0-10`):** Dây chuyền Đồng (1), Ngân Hạng Liệm (2), Kim Hạng Liệm (3), Bạch Kim Hạng Liệm (4), Ngọc Châu Hạng Liệm (5), Lục Tùng Thạch Hạng Liệm (6), Thủy Tinh Hạng Liệm (7), Khổng Tước Thạch Hạng Liệm (8), Trân Châu Hạng Liệm (9), Toàn Thạch Hạng Liệm (10).
  5. **Hộ Thân Phù (`amulet-1-1` .. `amulet-1-10`):** Lục Tùng Thạch (1), San hô (2), Miêu nhãn (3), Hổ Tình (4), Thủy Tinh (5), Hổ Phách (6), Bạch Phỉ Thúy (7), Hồng Phỉ Thúy (8), Tử Phỉ Thúy (9), Lục Phỉ Thúy hộ thân phù (10).

### Nhóm 2 — Trung bình: Vật phẩm hoạt động & Khoáng thạch *(chưa triển khai)*

- **Dược phẩm Phúc Duyên:** Phúc Duyên Lộ (Tiểu), Phúc Duyên Lộ (Trung), Phúc Duyên Lộ (Đại).
- **Lệnh bài hoạt động:** Tống Kim Chiêu Thư *(chỉ giao ở cấp `< 80`)*.
- **Khoáng thạch chế đồ:** Lượng Ngân khoáng, Xích Đồng khoáng, Từ Thiết khoáng *(cấp `10+`)*; Huyền Tinh khoáng thạch cấp 1 *(cấp `10+`)*, Huyền Tinh khoáng thạch cấp 2 *(cấp `30+`)*.

### Nhóm 3 — Khó: Trang sức yêu cầu dòng thuộc tính & khoảng chỉ số *(chưa triển khai)*

- **Điều kiện cấp:** chỉ từ **cấp 80+**.
- **Chủng loại:** **Nhẫn**, **Dây chuyền**, **Ngọc bội** phải có đúng 1 dòng thuộc tính và giá trị nằm trong khoảng `min–max` yêu cầu.
- **14 dòng thuộc tính:**
  - Tăng sinh lực / Tăng nội lực / Tăng thể lực (`80–100` hoặc `100–120`).
  - Phục hồi thể lực (`1–4` hoặc `5–8`).
  - Tăng Sức mạnh / Thân pháp / Sinh khí (`5–8` hoặc `12–18`).
  - Kháng Độc / Kháng Hỏa / Kháng Lôi / Kháng Băng (`7–10` hoặc `10–15`).
  - Giảm thời gian đóng băng / trúng độc / choáng (`10–20` hoặc `30–40`).

### Nhóm 4 — Rất khó: Vật phẩm đặc biệt & quý hiếm *(chưa triển khai)*

- **Điều kiện cấp:** chỉ từ **cấp 80+**, tỷ lệ ra thấp.
- **Danh sách:** Lam Thủy Tinh, Tử Thủy Tinh, Lục Thủy Tinh, Tinh Hồng Bảo Thạch, Tiên Thảo Lộ, Thiên Sơn Bảo Lộ, Bách Quả Lộ, Quế Hoa Tửu, Phi Phong.
