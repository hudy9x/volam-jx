# Môn phái Vũ Hồn (`vuhontang`)

> Tài liệu tổng hợp thiết kế, nguồn dữ liệu, cơ chế kỹ năng, trang bị và lệnh sinh asset cho môn phái **Vũ Hồn** trong `jx-system-online`.
> Nguồn gốc tham khảo: `/Users/hudy/ws/volam-3005/documents/vu-hon.md`, `volam-3005/Client/data/updatejx15.pak`, `volam-3005/Client/Settings/*`, `volam-3005/Server/script/skill/wuhuntang.lua`.

---

## 1. Tổng quan môn phái

| Thuộc tính | Giá trị |
|---|---|
| ID / Mã môn phái | `vuhontang` · `MENPAI[11]` |
| Ngũ hành / Phe | **Hệ Hỏa** (`series = 3`, `hoa`) · **Tà phái** (`evil`) |
| Giới tính | Nam & Nữ (`factionAllowsGender` cho phép cả hai) |
| Hai nhánh võ công | **Vũ Hồn Đao** (Ngoại công, vũ khí Đao Thuẫn `melee` `type = 7`, `weaponClass = 11`) · **Vũ Hồn Thuẫn** (Ngoại công, vũ khí Thuẫn Đao `melee` `type = 8`, `weaponClass = 12`) |
| Ngoại trang đặc trưng | 5 bộ giáp/mũ `look = 156..160` và 12 bộ vũ khí `look = 235..246`; khi dùng action `SwordShieldW*` / `ShieldSwordW*` nếu mặc đồ thường không có animation tương ứng sẽ tự fallback về bộ Vũ Hồn `156` |

---

## 2. Nguồn dữ liệu & lệnh sinh asset (`gen:vuhon`)

Vũ Hồn được tích hợp theo kiến trúc **overlay tách biệt** hoàn toàn với 12 phái còn lại (`*.gen.ts` cũ không bị xáo trộn):

- **Generator:** `apps/client/tools/gen-vuhon.ts` — chạy qua:
  ```bash
  VOLAM_3005=/Users/hudy/ws/volam-3005 JX_CLIENT=/Users/hudy/ws/volam-shxt/Client_VLTK_SHXT npm run gen:vuhon -w @vltk/client
  ```
- **Các file sinh tự động (không sửa tay):**
  - `packages/shared/src/skills/factions/vuhontang/skills.gen.ts` — 32 kỹ năng (`1733..1734, 1963..1992`).
  - `packages/shared/src/skills/factions/vuhontang/missiles.gen.ts` — 14 missile (override 16 hướng cho `M523`, `M527`; căn giữa pivot cho `M529`).
  - `packages/shared/src/items/vuhon-items.gen.ts` — 20 vũ khí (`melee-7-1..10` Đao Thuẫn và `melee-8-1..10` Thuẫn Đao) kèm 5 icon `items/obj-shield01..05.webp`.
  - `apps/client/src/game/fx/vuhon-fx.gen.ts` — 35 hiệu ứng kỹ năng (hỗ trợ multi-page WebP cho `Status 234`).
  - `apps/client/src/art/jx/vuhon.gen.ts` — 1.206 sheet nhân vật (`SwordShieldW*`, `ShieldSwordW*`, ngoại trang `156..160`, vũ khí `235..246`).
  - `apps/client/src/game/audio/vuhon-sounds.gen.ts` — map SFX thi triển kỹ năng.

---

## 3. Cơ chế kỹ năng & chiến đấu đặc thù

- **Tài nguyên `[Nộ]` (`sp`):**
  - Bị động cấp 20 **Công Trung Bỉnh Tính (`1976`)** tự động kích hoạt `1989` mỗi 3 giây, tích lũy `+2` tầng `[Nộ]` (tối đa `5` tầng).
  - Các chiêu tiêu hao `[Nộ]` qua `cost_sp`: **Hám Sơn Kích (`1977`)** tốn 2 tầng, **Thỉnh Anh Đề Nhuệ Lữ (`1965`)** tốn 4 tầng, **Vũ Mục Di Thư (`1982`)** tốn 1 tầng.
  - HUD (`vitals.ts`, `status.ts`) và thông báo lỗi `SkillEngine` tự động hiển thị chữ **`Nộ`** cho Vũ Hồn (và `Âm Luật` cho Tiêu Dao) qua `specialPointLabel()`.
- **Xung phong (`1977` → `1978` → `1988`):** `SkillStyle.Melee` + `Form = 11` (`DASH_FORM`) lướt tới mục tiêu rồi gắn debuff `1988` (`lifereplenish_dec_p`) giảm hồi phục sinh lực (áp dụng cho cả `heal`, `potions.ts` và `players.ts regen`). Chiêu 150 Đao **Trừ Gian Diệt Nịnh (`1985`)** có `reset_bufftime` làm mới thời gian debuff `1988` trên mục tiêu khi đánh trúng.
- **Vũ Mục Di Thư (`1982` Trấn phái, maxLevel 30):** xóa ngay trạng thái bất lợi khi bật, kích hoạt `lock_life` (khóa sàn HP không tụt dưới ngưỡng trong thời gian buff), và khi buff hết hạn (`cast_when_buff_removed`) tự động kích hoạt `1991` (*Trung Vũ Lưu Phong BUFF*) hồi `%` MaxHP theo cấp `1984`.
- **Trí Dũng Siêu Luân (`1971`):** buff chủ động (`Style = 2`) có `autoreplyskill` mang cờ bit `1 << 24` (`16777216`), khi bị tấn công kích hoạt `1973` (*Chiết Kích*) lên kẻ tấn công.
- **Đỡ đòn & Kháng (`block_rate`, `anti_block_rate`, `anti_do_hurt_p`, `me2metaldamage_p` / `metal2medamage_p`):** tích hợp trong `damage.ts` và `hurt.ts`.
- **Cân bằng thông số (`packages/shared/src/skills/common/skill-overrides.ts`):** khóa kỹ năng 180 (`1986`) do game mở tới cấp 150, đặt `wait: 0` cho toàn bộ chiêu chủ động Vũ Hồn (`1733, 1734, 1963, 1965, 1967, 1969, 1970, 1977, 1978, 1979, 1981, 1983, 1985`), đồng thời điều chỉnh `1982`, `1991`, `1985`, `1969` về mặt bằng 12 phái.

---

## 4. Trang bị Hoàng Kim Môn Phái (`packages/shared/src/items/gold-extra.ts`)

4 bộ Hoàng Kim Vũ Hồn (`requiremenpai: 11`, cấp 120) tách riêng theo nhánh & giới tính (mỗi bộ đều có sẵn dòng hút nội lực `stealmanaenhance_p` 5–8%):
- `suite 33`: **Vũ Hồn Đao Chi** (Nam, Đao Thuẫn `melee` type `7`, `look: 246`, giáp/mũ `156`)
- `suite 34`: **Vũ Hồn Thuẫn Chi** (Nam, Thuẫn Đao `melee` type `8`, `look: 245`, giáp/mũ `157`)
- `suite 35`: **Vũ Hồn Đao Chi** (Nữ, Đao Thuẫn `melee` type `7`, `look: 246`, giáp/mũ `156`)
- `suite 36`: **Vũ Hồn Thuẫn Chi** (Nữ, Thuẫn Đao `melee` type `8`, `look: 245`, giáp/mũ `157`)

---

## 5. Kiểm thử

```bash
node --import tsx --test tests/vuhon.test.ts
```
