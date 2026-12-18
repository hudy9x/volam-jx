# Giám định trang bị (5 cấp độ & chấm điểm trọng số)

> Nguồn chuẩn cho chức năng **Giám định** trong Hành trang (thay thế nút Mắt thần cũ). Độc lập với bộ lọc bán đồ của Auto (`autoUseItemFilter` / `autoItemFilter`).

## 1. Cách hoạt động

- Trong cửa sổ **Hành trang** (`I`), nút **Giám định** bật/tắt chế độ soi trang bị (hoạt động độc lập, dùng được song song với `Bán`, `Vứt`, `Định giá`).
- Khi bật **Giám định**:
  - Ô trang bị trên lưới Hành trang được tô viền phát sáng theo **5 cấp độ** kèm badge số sao gọn (`1★`–`5★`) ở góc trên-phải ô đồ:
    - **1 sao (Xám `#9aa4b2`)**
    - **2 sao (Xanh lam `#4db8ff`)**
    - **3 sao (Xanh lá `#3dff72`)**
    - **4 sao (Tím `#c985ff`)**
    - **5 sao (Vàng `#ffd24a`)**
  - Di chuột vào trang bị sẽ hiện khối **`Giám định: ★★★☆☆ (3 sao) · <Điểm>đ`** trong tooltip kèm lý do (combo, Ngũ hành, kẹp trần…) và điểm đóng góp của từng dòng.
- **Vật phẩm bỏ qua (`null`):** vật phẩm không phải trang bị hoặc không thuộc `MAGIC_KINDS` (thuốc, bí kíp, ngựa, mặt nạ, phi phong thường…).
- **Phẩm chất đặc biệt:** Hoàng Kim / Tím / Bạch Kim / trang bị thuộc tính cố định (`fixedMagic`) trả `special: true` (`5 sao`, hiển thị đúng tên phẩm chất trong ghi chú).
- **Trang bị trắng:** xếp **1 sao** (`0đ`).

## 2. Công thức chấm điểm trọng số (đồ xanh)

$$\text{Điểm tổng} = \left(\sum \left(W_{\text{ô, dòng}} \times M(\text{val} / \text{max}) \times K(\text{vị trí})\right)\right) \times (1 + \text{Thưởng combo}) + \text{Thưởng Ngũ hành}$$

- **Hệ số độ gần max `M(val / max)`:** `< 40% → 0.20`, `40–59% → 0.45`, `60–79% → 0.75`, `80–94% → 1.10`, `≥ 95% → 1.50`.
- **Hệ số vị trí dòng `K(vị trí)`:** Hiện (`1, 3, 5`) `= 1.0`, Ẩn 1 (`dòng 2`) `= 1.0`, Ẩn 2 (`dòng 4`) `= 0.9`, Ẩn 3 (`dòng 6`) `= 0.6`.
- **Ngoại lệ & thưởng/phạt:**
  - **Song Đao (`melee-5-*`):** Băng sát ngoại công bị nhân `0.15` (do Song Đao đánh nội công).
  - **Giày thiếu tốc chạy (`< 20%`):** bị kẹp trần dưới ngưỡng `fairMin` (luôn **1 sao**).
  - **Combo `+15%`:** Vũ khí có Tốc đánh `≥ 20` + (Băng sát ngoại `≥ 70` hoặc Hút SL/NL `≥ 5%`); hoặc Áo / Giày / Dây chuyền có dòng đinh hiện + Kháng `≥ 20%` / Giảm hiệu ứng `≥ 30%` trong 4 dòng đầu.
  - **Ngũ hành chuẩn bộ Vũ khí Thủy (`+12đ`):** Vũ khí & Mũ = **Thủy** (`2`) · Áo & Dây chuyền = **Kim** (`0`) · Đai lưng & Nhẫn = **Thổ** (`4`) · Bao tay & Ngọc bội = **Hỏa** (`3`) · Giày & Nhẫn = **Mộc** (`1`).

## 3. Ngưỡng 5 cấp độ mặc định

1. **1 sao:** `< 28đ` (hoặc Giày thiếu tốc chạy `< 20%`).
2. **2 sao:** `28 – 47đ`.
3. **3 sao:** `≥ 48đ`.
4. **4 sao:** Đạt `≥ 48đ` + đủ bộ thuộc tính cốt lõi của ô đó + dòng hiếm `≥ 60%` max, dòng đơn giản (SL/NL) `≥ 40%` max (hoặc `Kỹ năng vốn có +1`).
5. **5 sao:** Đạt **4 sao** + **MAX 100%** các mốc rời rạc (`attackspeed_v`, `fastwalkrun_p`, `fasthitrecover_v`, `allres_p`, `freezetimereduce_p`, `stuntimereduce_p`, `poisontimereduce_p`, `allskill_v`) + dòng hiếm dải rộng `≥ 80%` max + dòng đơn giản `≥ 60%` max + **đúng Ngũ hành bộ Vũ khí Thủy**.

## 4. Vị trí chỉnh sửa (Bản đồ mã nguồn)

| Việc cần làm | File |
|---|---|
| **Chỉnh trọng số từng dòng, ngưỡng 5 cấp độ, combo, Ngũ hành** | `packages/shared/src/items/appraisal-config.ts` (`APPRAISAL_CONFIG`) |
| **Chỉnh logic tính điểm, bộ cốt lõi 4 sao / 5 sao** | `packages/shared/src/items/appraisal.ts` (`appraiseEquip()`) |
| **Nút Giám định & màu viền ô đồ trong Hành trang** | `apps/client/src/ui/windows/inventory.ts`, `inventory.css` |
| **Khối Giám định 5 màu trong Tooltip** | `apps/client/src/ui/tips/itemTip.ts`, `apps/client/src/ui/kit/tooltip.css` |
| **Unit test Giám định** | `tests/equip-appraisal.test.ts` |
| **Trang HTML thử nghiệm & cân chỉnh trọng số** | `tools/equip-appraisal.html` (và `tools/roll-1a-compare.html`) |
