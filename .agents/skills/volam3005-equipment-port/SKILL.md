---
name: volam3005-equipment-port
description: >-
  Runbook và các bất biến khi chuyển trang bị Hoàng Kim từ /Users/hudy/ws/volam-3005
  (Vân Lộc, Huyền Viên, Kim Ô, Bạch Hổ...) sang jx-system-online: trích xuất bảng GoldEquip,
  icon túi đồ, đặc biệt là kiểm tra và trích xuất sprite ngoại hình mặc nhân vật cho Áo, Mũ,
  Vũ khí từ NpcRes + PAK, nối overlay vào art/jx/index.ts và đăng ký luồng Thợ Rèn / Lệnh bài.
  Dùng khi ghép thêm bậc trang bị mới từ volam-3005 hoặc sửa lỗi mặc trang bị không hiện hình.
---

# Chuyển Trang Bị Từ `volam-3005` Sang `jx-system-online`

> Tài liệu chuẩn hóa từ các lần tích hợp Vân Lộc (`gen-vanloc.ts`), Huyền Viên & Kim Ô (`gen-huyenvien-kimo.ts`, `gen-kimo-sprites.ts`).

---

## 1. Trích xuất dữ liệu trang bị & icon túi đồ

- **Hai nguồn bảng `GoldEquip` trong `/Users/hudy/ws/volam-3005`:**
  1. **Unpacked (`colShift = 0`, 10 phái gốc + Hoa Sơn):** `Server/settings/item/GoldEquip.txt` (latin1/TCVN3) + `Server/settings/item/magicattrib_ge.txt` (GBK) + `Client/Settings/item/GoldEquipRes.txt`.
  2. **Packed (`colShift = 1`, Vũ Hồn):** `Client/data/slistcache.pak` → `\settings\item\004\goldequip.txt` + `\settings\item\004\magicattrib_ge.txt`.
     - **Pitfall quan trọng của `slistcache.pak`:** cột `53`/`54` là `扩展套装` / `扩展套装序号`, **không** phải `NeedToActive1`/`NeedToActive2`. Với đồ 10 món đọc từ `slistcache.pak`, luôn đặt cứng `needToActive: [4, 7]` (cột `expand` vẫn đọc `[55, 56]`).
- **Quy tắc `look`:**
  - Đồ thường/10 phái + Hoa Sơn: `look = GoldEquipRes[goldId] - 2` (khi `part > 0`).
  - Vũ Hồn (`slistcache.pak`): ánh xạ vào ngoại trang Vũ Hồn (`156..160`, vd Vân Lộc `156`, Huyền Viên `158`, Kim Ô `159`) và vũ khí (`particular === 7 ? 246 : 245`).
- **Giải nén PAK (`apps/client/tools/jx/pak.ts`):**
  - `PakReader.readSpr` hỗ trợ cả `method === 0x20` và `method === 1` (UCL NRV2B trong `jxcuukiem.pak`).
  - Khi duyệt PAK theo thứ tự ưu tiên (`jxcuukiem.pak` → `slistcache.pak` → `updatejx16.pak` → `updatejx15.pak` → `updatejx14.pak` → `updatejx08.pak` → `updatejx05.pak` → `updatejx04.pak` → `update02.pak` → `update01.pak` → `update.pak` → `spr.pak`), luôn bọc `decodeSpr` trong `try/catch` và kiểm tra kích thước khung hình hợp lệ (`0 < box.w, box.h <= 1024`) để tự fallback sang PAK kế tiếp nếu gặp SPR lỗi/corrupt.
  - Ghi icon `.webp` lossless vào `apps/client/public/assets/items/` và gọi `updateManifest(['items'])`.

---

## 2. BẮT BUỘC: Kiểm tra & trích xuất sprite ngoại hình mặc (Áo, Mũ, Vũ khí)

**Không được chỉ dừng ở icon túi đồ!** Sau khi sinh `*.gen.ts` cho trang bị, bắt buộc kiểm tra mọi `look` của `helm`, `armor`, `melee`, `range` đối chiếu với `JX_PARTS` / `XIAOYAO_PARTS` / `VUHON_PARTS` / `KIMO_PARTS` và `*_ASSOC` cho **cả Nam (`m`) và Nữ (`f`)**:

- **Mũ (`helm`):** part `0` (Head) & part `1` (Hair).
- **Áo (`armor`):** part `4` (Shoulder), `5` (Body), `6` (LeftHand), `7` (RightHead).
- **Vũ khí (`weapon`):** part `8` (LeftWeapon), `9` (RightWeapon) và bảng `ASSOC` đi bộ + cưỡi ngựa.

Nếu có bất kỳ row `helm`, `armor`, hoặc `weapon` nào còn thiếu (như Kim Ô thiếu `helm 21..27`, `armor 47..53`, `weapon 40..61, 107`):

1. **Đọc bảng `Client/Settings/NpcRes/` (mã GBK):**
   - `assoc`: `男主角未骑马关联表.txt` / `男主角骑马关联表.txt` (và bản `女主角...` cho nữ).
   - `parts`: `男/女主角头部.txt` (`0`), `发型.txt` (`1`), `肩膀.txt` (`4`), `躯体.txt` (`5`), `左手.txt` (`6`), `右手.txt` (`7`), `左手武器.txt` (`8`), `右手武器.txt` (`9`).
2. **Tập action cần trích xuất:**
   - Với `helm` & `armor`: toàn bộ action trong `JX_ASSOC[sx]` + `NEW_ASSOC[sx]`, **bỏ qua** `GuqinW*`, `SwordShieldW*`, `ShieldSwordW*` (vì `art/jx/index.ts` đã có fallback riêng).
   - Với từng `weapon` row: đúng tập action của `NEW_ASSOC[sx][row]` (cả đi bộ lẫn cưỡi ngựa).
   - Với cột `JumpFly`: nếu bảng part không có cột `JumpFly`, fallback sang cột `Jump`.
3. **Sinh spritesheet & overlay:**
   - Key chuẩn: `char/${folder}/${sprBaseLower}` (`folder` = `man` | `woman`).
   - Nếu key đã có trong `JX_SHEETS` / `XIAOYAO_SHEETS` / `VUHON_SHEETS` (hoặc sheet của bậc trước): tái sử dụng luôn, **không** ghi lặp metadata.
   - Encode WebP lossless (`MAX_TEX = 4096`, `limitInputPixels: false` cho `sharp`) vào `apps/client/public/assets/char/{man,woman}/`, sinh file overlay `apps/client/src/art/jx/<tier>.gen.ts` (`*_SHEETS`, `*_ASSOC`, `*_PARTS`), và gọi `updateManifest(['char'])`.
   - Loại bỏ các entry có SPR không tìm thấy trong PAK khỏi `*_PARTS` để `poseFor` không tham chiếu sheet rỗng.
4. **Nối vào `apps/client/src/art/jx/index.ts`:**
   - Bổ sung vào `sheetMeta`, `assocOf` và chuỗi tra cứu `poseFor` (sau `JX_*`, `XIAOYAO_*`, `VUHON_*`, `KIMO_*`).

---

## 3. Đăng ký Thợ Rèn, Quân Nhu Quan, Boss & Lệnh bài

- **Shared (`packages/shared/src/items/`):**
  - Mở rộng `GoldTier` trong `gold.ts` và thêm cấu hình vào `GOLD_TIER_CONFIG` trong `vanloc.ts` (`tokenId`, `stoneId`, chi phí ghép/trùng luyện, `maxStack: 500` cho Lệnh và Thạch).
  - Đăng ký danh sách trang bị + nguyên liệu vào `items.ts`, `index.ts`, Quân Nhu Quan (`shops.ts`), `GOLDEN_BOSS_SPECIAL_ITEMS` (`bosses/types.ts`), và `TokenOp` / `TOKEN` (`token.ts`).
  - **Lưu ý bot:** giữ mặc định `factionSuites(faction, gender, false)` bỏ qua mọi bậc 10 món (`!!pieces[0]?.gold?.tier`) để `applyBotSetup` không tự đổi đồ bot sang đồ 10 món.
- **Server & Client:**
  - `apps/server/src/world/vanloc.ts` (`handleVanLoc`) và `apps/server/src/world/token.ts` (`giveTierMaterials`) dùng chung `GOLD_TIER_CONFIG`, bắt buộc đúng loại Lệnh/Thạch theo từng `GoldTier`.
  - Client UI: `apps/client/src/ui/windows/{shop.ts,vanloc.ts,token.ts}` đọc từ `GOLD_TIERS` / `GOLD_TIER_CONFIG` / `TOKEN`.

---

## 4. Kiểm thử bắt buộc trước khi kết thúc

1. Kiểm chứng số lượng món/bộ/phái, `needToActive: [4, 7]`, `maxStack: 500`.
2. Kiểm chứng **mọi** file `.webp` icon (`items/`) và spritesheet nhân vật (`char/{man,woman}/`) tồn tại trên đĩa.
3. Kiểm chứng **mọi** `look` của `helm`, `armor`, `weapon` đều có đủ entry trong `PARTS`, `ASSOC`, `SHEETS` cho cả Nam (`m`) và Nữ (`f`) ở `stand` và `attack1`.
   - **Lưu ý khi test bằng Node/tsx:** không import `apps/client/src/art/jx/index.ts` trực tiếp trong test Node nếu `assets.ts` đọc `import.meta.env.VITE_ASSET_BASE`; hãy import trực tiếp `data.gen.ts`, `vuhon.gen.ts`, `kimo.gen.ts`...
4. Chạy test + `npx tsc -p packages/shared && npx tsc -p apps/server && npx tsc -p apps/client` + `npm run build` + `git diff --check`.
