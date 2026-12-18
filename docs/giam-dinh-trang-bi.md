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
- **Hệ số vị trí dòng `K(vị trí)`:** Hiện (`1, 3, 5`) `= 1.0`, Ẩn 1 (`dòng 2`) `= 1.0`, Ẩn 2 (`dòng 4`) `= 0.9`, Ẩn 3 (`dòng 6`) `= 0.25`.
- **Ngoại lệ & thưởng/phạt:**
  - **Song Đao (`melee-5-*`):** Băng sát ngoại công bị nhân `0.15` (do Song Đao đánh nội công).
  - **Giày thiếu tốc chạy (`< 20%`):** bị kẹp trần dưới ngưỡng `fairMin` (luôn **1 sao**).
  - **Combo `+15%`:** Vũ khí có Tốc đánh `≥ 20` + (Băng sát ngoại `≥ 70` hoặc Hút SL/NL `≥ 5%`); hoặc Áo / Giày / Dây chuyền có dòng đinh hiện + Kháng đơn (`≥ 20%` với Áo/Giày, `≥ 15%` với Dây chuyền) trong 4 dòng đầu.
  - **Ngũ hành chuẩn bộ Vũ khí Thủy (`+6đ`):** Vũ khí & Mũ = **Thủy** (`2`) · Áo & Dây chuyền = **Kim** (`0`) · Đai lưng & Nhẫn = **Thổ** (`4`) · Bao tay & Ngọc bội = **Hỏa** (`3`) · Giày & Nhẫn = **Mộc** (`1`). Mặc định `requireSeriesForExtreme = false` để Áo/Giày/Phòng cụ hệ Thủy, Hỏa, Thổ có cặp Kháng + Giảm hiệu ứng lên được 5 sao.

## 3. Ngưỡng & Cổng thuộc tính 5 cấp độ

### A. Phòng cụ & Trang sức (Cổng bắt buộc 3★ / 4★ / 5★)
Các thuộc tính **dòng ẩn** (Kháng đơn, Giảm hiệu ứng, May mắn) khi xét **4 sao** và **5 sao** bắt buộc nằm trong **4 dòng đầu** (dòng số 2 hoặc dòng số 4). Trang bị không qua cổng 3★ bị giữ tối đa **2 sao** (dù tổng điểm `≥ 48đ`).

| Loại trang bị | Cổng **3 sao** | Cổng **4 sao** *(ẩn ở dòng 2/4)* | Cổng **5 sao** *(ẩn ở dòng 2/4)* |
|---|---|---|---|
| **Dây chuyền (`amulet`)** | `Kháng tất cả ≥ 10%` + `Kháng đơn ≥ 10%` | `Kháng tất cả ≥ 15%` + `Kháng đơn ≥ 15%` | `Kháng tất cả ≥ 20%` + `Kháng đơn ≥ 20%` |
| **Áo (`armor`)** | `Phục hồi ≥ 30` + `Kháng ≥ 18%` | `Phục hồi ≥ 40` + `Kháng ≥ 20%` | `Phục hồi ≥ 40` + `Kháng ≥ 22%` + `Giảm hiệu ứng ≥ 40%` |
| **Giày (`boot`)** | `Tốc chạy ≥ 30%` + `Kháng ≥ 16%` | `Tốc chạy ≥ 38%` + `Kháng ≥ 20%` | `Tốc chạy ≥ 40%` + `Kháng ≥ 24%` + `Giảm hiệu ứng ≥ 30%` |
| **Mũ / Đai / Bao tay / Nhẫn / Ngọc bội** | `Kháng ≥ 18%` + `Giảm hiệu ứng ≥ 30%` | `Kháng ≥ 20%` + `Giảm hiệu ứng ≥ 40%` | `Kháng ≥ 24%` + `Giảm hiệu ứng ≥ 40%` |

*(Nhánh bù cho giới hạn bảng gốc `magicattrib.gen.ts`: hệ **Kim / Mộc** không có Giảm hiệu ứng dùng `SL tối đa ≥ 120 / 150 / 180` hoặc `May mắn ≥ 6 / 8 / 10` trên trang sức Mộc; Nhẫn & Ngọc bội hệ **Hỏa** không có Kháng dùng `Làm chậm = 40%` ở dòng 2/4 + `SL tối đa ≥ 120 / 150 / 180`; Nhẫn có `Kỹ năng vốn có +1 / +2` đạt tối thiểu 4★ / 5★.)*

### B. Vũ khí (`melee`, `range`)
1. **1 sao:** `< 28đ`.
2. **2 sao:** `28 – 47đ`.
3. **3 sao:** `≥ 48đ`.
4. **4 sao:** Đạt `≥ 48đ` + đủ combo vũ khí ngoại/nội + dòng hiếm `≥ 60%` max (hoặc `Kỹ năng vốn có +1`).
5. **5 sao:** Đạt **4 sao** + **MAX 100%** các mốc rời rạc (`attackspeed_v`, `allskill_v`) + dòng hiếm dải rộng `≥ 80%` max.

## 4. Vị trí chỉnh sửa (Bản đồ mã nguồn)

| Việc cần làm | File |
|---|---|
| **Chỉnh trọng số từng dòng, ngưỡng 5 cấp độ, combo, Ngũ hành** | `packages/shared/src/items/appraisal-config.ts` (`APPRAISAL_CONFIG`) |
| **Chỉnh logic tính điểm, bộ cốt lõi 4 sao / 5 sao** | `packages/shared/src/items/appraisal.ts` (`appraiseEquip()`) |
| **Nút Giám định & màu viền ô đồ trong Hành trang** | `apps/client/src/ui/windows/inventory.ts`, `inventory.css` |
| **Khối Giám định 5 màu trong Tooltip** | `apps/client/src/ui/tips/itemTip.ts`, `apps/client/src/ui/kit/tooltip.css` |
| **Unit test Giám định** | `tests/equip-appraisal.test.ts` |
| **Trang HTML thử nghiệm & cân chỉnh trọng số** | `tools/equip-appraisal.html` (và `tools/roll-1a-compare.html`) |
