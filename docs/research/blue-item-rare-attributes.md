# Thuộc tính hiếm & giá trị cao của Trang bị Xanh

> **Phạm vi:** Chỉ áp dụng cho **trang bị xanh** (không tính trang bị Hoàng Kim môn phái hoặc Hoàng Kim khác).  
> **Nguồn trọng số:** Lấy từ `packages/shared/src/items/magicattrib.gen.ts`. Với thuộc tính hiện (`prefix`) của vũ khí qua cả 10 bậc (`level 1–10`), tổng trọng số là `8.071.104` (`melee`) và `8.071.100` (`range`); khi roll thực tế chỉ xét các dòng có `level <= cấp trang bị`.

---

## Quy tắc chung & ngoại lệ đặc biệt

- **Kỹ năng vốn có (`allskill_v`, `+1` / `+2` cấp):** Thuộc tính **vô cùng có giá trị** — nếu xuất hiện trên trang bị xanh sẽ có **giá trị trên trời** (vượt xa mặt bằng đồ xanh thông thường, kể cả `+1` cấp). Trong `packages/shared/src/items/magicattrib.gen.ts`, dòng này chỉ xuất hiện ở thuộc tính hiện (`prefix`) trên **Vũ khí cận chiến** (`melee`, trọng số `2`/bậc) và **Nhẫn** (`ring`, trọng số `1`/bậc) tại bậc 5 (`+1`) và bậc 10 (`+2`).
- **May mắn (`lucky_v`, `+1%` → `+10%`):**
  - **Phạm vi xuất hiện:** Chỉ là **thuộc tính ẩn (dòng 2, 4, 6)**, chỉ thuộc **hệ Mộc**, và chỉ xuất hiện trên **3 loại trang sức**: **Nhẫn** (`ring`), **Dây chuyền** (`amulet`), **Ngọc bội** (`pendant`) — không xuất hiện trên Vũ khí, Áo, Giày, Nón, Đai lưng, Bao tay.
  - **Trọng số (`magicattrib.gen.ts`):** Giống nhau trên cả 3 món, giảm đều từ `10.000` (bậc 1: `+1%`) xuống `1.000` (bậc 10: `+10%`); cụ thể bậc 6–10 là `5.000 / 4.000 / 3.000 / 2.000 / 1.000` (tổng 10 bậc = `55.000` trên tổng `1.558.600` của dòng ẩn hệ Mộc trang sức).
  - **Mức cộng dồn tối đa:** Mặc đủ 4 ô trang sức xanh hệ Mộc kích sáng (2 Nhẫn + 1 Dây chuyền + 1 Ngọc bội) đạt **`40` điểm** (+ `5` mặc định nhân vật trong `jx-system-online` = `45`). Kết hợp thêm **Quế Hoa Tửu** (`+20` trong 30 phút cho bản thân & đồng đội, giá `5.000` lượng) và **Thiên Sơn Bảo Lộ** (`+10` trong 1 giờ, giá `10.000` lượng) tại **Kỳ Trân Các** (2 loại cộng dồn tối đa `+30`) sẽ đạt **`75` điểm**.
  - **Tác động rơi đồ (`packages/shared/src/formulas/drops.ts`):** Không làm tăng tỉ lệ rớt đồ hay tỉ lệ rớt đồ Hoàng Kim; chỉ tác động vào số dòng & chất lượng thuộc tính đồ xanh (`rollMagicLines`, hệ số `f = max(0.2, 1 + 0.2 × (luck - 5))`) và kéo chỉ số Hoàng Kim (`createGold`) lệch về gần `max`.
  - **Lấy mẫu trọng số (`rollMagicLines` trong `drops.ts`):** Đã bỏ nhánh fallback bốc đều mọi `weight > 0` khi `cands` rỗng; thay bằng lấy mẫu có điều kiện theo `limit = min(LUCK.range, ceil(maxW * f))` (kẹp biên dấu phẩy động `(limit - 1) / f < maxW`) để đảm bảo độ hiếm dòng thuộc tính giữ đúng phân phối trọng số và tăng đơn điệu theo may mắn (`luck = 5 → 25 → 45 → 60`, không còn tình trạng `luck = 5` ra dòng siêu hiếm nhiều hơn `luck` cao).

---

## 1. Vũ khí

### 1.1. Thuộc tính hiện (dòng 1, 3, 5)

Các dòng đã thống nhất **loại bỏ** khỏi danh sách giá trị cao ở nhóm dòng hiện: Sinh lực tối đa (`lifemax_v`), Nội lực tối đa (`manamax_v`), Tỉ lệ công kích chính xác (`attackratingenhance_v`), Sát thương vật lý - ngoại công % (`addphysicsdamage_p`).

| No | Tên | Giá trị cao | Trọng số |
|---:|---|---|---|
| 1 | **Tốc độ đánh - ngoại công** (`attackspeed_v`) | `>= 20` | `20.000` / bậc (bậc 5: `20`, bậc 9: `30`; tổng `40.000`, `melee` & `range`) |
| 2 | **Hút sinh lực** (`steallifeenhance_p`) | `>= 6%` | `1.200` / bậc (bậc 7: `5–7%`, bậc 10: `7–10%`; tổng `2.400`, `melee` & `range`) |
| 3 | **Hút nội lực** (`stealmanaenhance_p`) | `>= 6%` | `600` / bậc (bậc 7: `5–7%`, bậc 10: `7–10%`; tổng `1.200`, `melee` & `range`) |
| 4 | **Kỹ năng vốn có** (`allskill_v`) _(giá trị trên trời)_ | `>= 1` | `2` / bậc (bậc 5: `+1`, bậc 10: `+2`; tổng `4`, chỉ `melee`, `range = 0`) |

### 1.2. Thuộc tính ẩn (dòng 2, 4, 6)

> **Nguồn trọng số theo hệ ngũ hành** (`packages/shared/src/items/magicattrib.gen.ts`, `melee` & `range` có trọng số giống nhau): tổng trọng số qua cả 10 bậc của Kim = `2.092.000`, Mộc = `2.092.000`, Thủy = `2.870.600`, Hỏa = `817.000`, Thổ = `2.320.600`.

#### Bảng 1.2a — Các dòng thuộc tính ẩn có giá trị trên vũ khí xanh

| No | Hệ | Tên | Giá trị cao | Trọng số | Mức giá trị |
|---:|---|---|---|---|---|
| 1 | Thủy | **Băng sát - ngoại công** (`addcolddamage_v`) | `>= 70` _(max 100)_ | bậc 8 (`70–80`): `30.000`, bậc 9 (`80–90`): `10.000`, bậc 10 (`90–100`): `5.000` | **Cao nhất** (trừ Song Đao) |
| 2 | Thủy | **Băng sát - nội công** (`addcoldmagic_v`) | `>= 140` _(max 200)_ | bậc 8 (`140–160`): `1.400`, bậc 9 (`160–180`): `1.200`, bậc 10 (`180–200`): `1.000` | **Cao** (chuyên biệt Thúy Yên song đao, Nga Mi chưởng) |
| 3 | Mộc | **Độc sát - nội công** (`addpoisonmagic_v`) | `>= 35` _(max 50)_ | bậc 8 (`35–40`): `1.400`, bậc 9 (`40–45`): `1.200`, bậc 10 (`45–50`): `1.000` | **Khá tốt** (Ngũ Độc chưởng) |
| 4 | Thổ | **Lôi sát - nội công** (`addlightingmagic_v`) | `>= 140` _(max 200)_ | bậc 8 (`140–160`): `1.400`, bậc 9 (`160–180`): `1.200`, bậc 10 (`180–200`): `1.000` | **Khá tốt** (Côn Lôn chưởng, Võ Đang chưởng) |

#### Ghi chú nghiệp vụ & quy tắc kết hợp (phục vụ định giá)

1. **Băng sát - ngoại công** (`addcolddamage_v`, hệ Thủy): Thuộc tính được sử dụng nhiều nhất (Thiếu Lâm, Thiên Vương, Ngũ Độc, Đường Môn, Thiên Nhẫn kích, Võ Đang kiếm, Côn Lôn đao) và được đánh giá cao nhất cho phái ngoại công. Nếu kết hợp với **Tốc độ đánh** và **Hút sinh lực / Hút nội lực** ở dòng hiện thì tạo thành vũ khí cực kỳ tốt. **Ngoại lệ:** trên **Song Đao** gần như vô dụng vì Song Đao chỉ dùng cho Thúy Yên song đao hoặc Nga Mi chưởng (đều đánh nội công).
2. **Băng sát - nội công** (`addcoldmagic_v`, hệ Thủy): Hỗ trợ tốt cho **Thúy Yên song đao** và **Nga Mi chưởng** (chỉ có giá trị cho 2 phái này). Kết hợp với **Tốc độ đánh - ngoại công** thì **vô dụng** vì cả 2 phái đều dùng nội công.
3. **Độc sát - nội công** (`addpoisonmagic_v`, hệ Mộc) & **Lôi sát - nội công** (`addlightingmagic_v`, hệ Thổ): Phù hợp cho **Ngũ Độc chưởng**, **Côn Lôn chưởng**, **Võ Đang chưởng** — đánh giá khá tốt.
4. **Độc sát - ngoại công** (`addpoisondamage_v`, hệ Mộc): Ít sử dụng, vì Ngũ Độc và Đường Môn thích dùng **Băng sát ngoại công** hơn để kết hợp hiệu ứng làm chậm.
5. **Hỏa sát - ngoại công** (`addfiredamage_v`, hệ Hỏa) & **Lôi sát - ngoại công** (`addlightingdamage_v`, hệ Thổ): Khá vô dụng, hầu như không phái nào cần dùng — chỉ có giá trị khi dùng làm đồ nộp **nhiệm vụ Dã Tẩu**.
6. **Các thuộc tính ẩn khác của vũ khí** (Sát thương vật lý ngoại/nội công, Hỏa sát nội công, Kháng đơn hệ, Giảm thời gian choáng/làm chậm/trúng độc, Chuyển hóa sát thương thành nội lực, Sinh khí): Bình thường, ít khi được dùng làm tiêu chí định giá chính trên vũ khí xanh.

---

## 2. Áo

> **Tương quan giá trị:** Áo xanh không có giá trị cao như vũ khí xanh; **vũ khí luôn có giá trị cao hơn nhiều lần** (lưu ý làm hệ số phân tầng giữa các loại trang bị khi định giá).

### 2.1. Thuộc tính hiện (dòng 1, 3, 5)

> **Nguồn trọng số** (`packages/shared/src/items/magicattrib.gen.ts`): tổng trọng số prefix của Áo qua cả 10 bậc là `4.095.500` (bỏ qua 2 dòng không giá trị cao: Không thể phá hủy `indestructible_b` và Thể lực tối đa `staminamax_v`).

| No | Tên | Giá trị cao | Trọng số |
|---:|---|---|---|
| 1 | **Thời gian phục hồi** (`fasthitrecover_v`) | `>= 30` _(3 mốc: `20 / 30 / 40`)_ | bậc 6 (`30`): `25.000`, bậc 9 (`40`): `25.000` _(tổng `50.000`)_ |
| 2 | **Sinh lực tối đa** (`lifemax_v`) | `>= 140` _(max 200)_ | bậc 8 (`140–160`): `20.000`, bậc 9 (`160–180`): `3.000`, bậc 10 (`180–200`): `2.000` |
| 3 | **Nội lực tối đa** (`manamax_v`) | `>= 140` _(max 200)_ | bậc 8 (`140–160`): `10.000`, bậc 9 (`160–180`): `2.500`, bậc 10 (`180–200`): `1.000` |
| 4 | **Phục hồi sinh lực mỗi nửa giây** (`lifereplenish_v`) | `>= 4` _(max 6)_ | bậc 6 (`4`): `1.000`, bậc 8 (`5`): `500`, bậc 10 (`6`): `100` |
| 5 | **Phản đòn cận chiến** (`meleedamagereturn_v`) | `>= 15` _(max 20)_ | bậc 9 (`10–20`): `10.000` |

### 2.2. Thuộc tính ẩn (dòng 2, 4, 6)

> **Nguồn trọng số theo hệ ngũ hành** (`packages/shared/src/items/magicattrib.gen.ts`): tổng trọng số suffix của Áo qua cả 10 bậc là Kim = `1.650.000`, Mộc = `1.503.600`, Thủy = `2.278.600`, Hỏa = `818.600`, Thổ = `1.728.600`.

#### Bảng 2.2a — Các dòng thuộc tính ẩn có giá trị trên Áo xanh

| No | Hệ | Tên | Giá trị cao | Trọng số |
|---:|---|---|---|---|
| 1 | Hỏa | **Phòng thủ vật lý** (`physicsres_p`) | `> 20%` _(max 25%)_ | bậc 10 (`20–25%`): `6.000` _(rất hiếm so với kháng ngũ hành)_ |
| 2 | Kim | **Kháng độc** (`poisonres_p`) | `> 20%` _(max 25%)_ | bậc 10 (`20–25%`): `100.000` |
| 3 | Mộc | **Kháng lôi** (`lightingres_p`) | `> 20%` _(max 30%)_ | bậc 10 (`20–30%`): `100.000` |
| 4 | Thủy | **Kháng hỏa** (`fireres_p`) | `> 20%` _(max 25%)_ | bậc 10 (`20–25%`): `100.000` |
| 5 | Thổ | **Kháng băng** (`coldres_p`) | `> 20%` _(max 25%)_ | bậc 10 (`20–25%`): `100.000` |
| 6 | Hỏa | **Thời gian làm chậm** (`freezetimereduce_p`) | `> 30%` _(mốc `40%`)_ | bậc 10 (`40%`): `50.000` _(bậc 6 `30%`: `75.000`)_ |
| 7 | Thủy | **Thời gian choáng** (`stuntimereduce_p`) | `> 30%` _(mốc `40%`)_ | bậc 10 (`40%`): `50.000` _(bậc 7 `30%`: `75.000`)_ |
| 8 | Thổ | **Thời gian trúng độc** (`poisontimereduce_p`) | `> 30%` _(mốc `40%`)_ | bậc 10 (`40%`): `50.000` _(bậc 6 `30%`: `75.000`)_ |

#### Ghi chú nghiệp vụ & vị trí dòng (phục vụ định giá)

1. Ưu tiên dòng ẩn **số 2** và **số 4** (2 dòng ẩn đầu dễ kích ngũ hành) là các dòng **Kháng > 20%** và **Giảm thời gian làm chậm / choáng / trúng độc > 30%** (mốc `40%`).
2. Khi các dòng **hiện** và **ẩn** giá trị cao cùng nằm trong **4 dòng đầu (dòng 1–4)** thì giá trị của Áo sẽ cao.
3. Các dòng ẩn còn lại trên Áo (`damage2addmana_p`, `vitality_v`, `dexterity_v`) không phải tiêu chí định giá chính.
4. **Tương quan giá trị:** Áo xanh có mặt bằng giá thấp hơn nhiều lần so với vũ khí xanh.

---

## 3. Dây chuyền

### 3.1. Thuộc tính hiện (dòng 1, 3, 5)

> **Nguồn trọng số** (`packages/shared/src/items/magicattrib.gen.ts`): tổng trọng số prefix của Dây chuyền qua cả 10 bậc là `4.198.500` (bỏ qua 2 dòng không giá trị cao: Thể lực tối đa `staminamax_v`, Phục hồi thể lực `staminareplenish_v`).

| No | Tên | Giá trị cao | Trọng số |
|---:|---|---|---|
| 1 | **Kháng tất cả** (`allres_p`) — _dòng đinh_ | `>= 15%` _(max 20%)_ | bậc 8 (`14–16%`): `3.000`, bậc 9 (`16–18%`): `2.000`, bậc 10 (`18–20%`): `1.000` |
| 2 | **Sinh lực tối đa** (`lifemax_v`) | `>= 140` _(max 200)_ | bậc 8 (`140–160`): `20.000`, bậc 9 (`160–180`): `3.000`, bậc 10 (`180–200`): `2.000` |
| 3 | **Nội lực tối đa** (`manamax_v`) | `>= 140` _(max 200)_ | bậc 8 (`140–160`): `10.000`, bậc 9 (`160–180`): `2.500`, bậc 10 (`180–200`): `1.000` |

### 3.2. Thuộc tính ẩn (dòng 2, 4, 6)

> **Nguồn trọng số theo hệ ngũ hành** (`packages/shared/src/items/magicattrib.gen.ts`): tổng trọng số suffix của Dây chuyền qua cả 10 bậc là Kim = `2.050.000`, Mộc = `1.558.600`, Thủy = `2.278.600`, Hỏa = `775.000`, Thổ = `1.728.600`.

#### Bảng 3.2a — Các dòng thuộc tính ẩn có giá trị trên Dây chuyền xanh

| No | Hệ | Tên | Giá trị cao | Trọng số |
|---:|---|---|---|---|
| 1 | Mộc | **May mắn** (`lucky_v`) — _đặc sản trang sức_ | `>= 6%` _(max 10%)_ | bậc 6 (`6%`): `5.000`, bậc 7 (`7%`): `4.000`, bậc 8 (`8%`): `3.000`, bậc 9 (`9%`): `2.000`, bậc 10 (`10%`): `1.000` |
| 2 | Kim | **Kháng độc** (`poisonres_p`) | `> 20%` _(max 25%)_ | bậc 10 (`20–25%`): `100.000` |
| 3 | Mộc | **Kháng lôi** (`lightingres_p`) | `> 20%` _(max 30%)_ | bậc 10 (`20–30%`): `100.000` |
| 4 | Thủy | **Kháng hỏa** (`fireres_p`) | `> 20%` _(max 25%)_ | bậc 10 (`20–25%`): `100.000` |
| 5 | Thổ | **Kháng băng** (`coldres_p`) | `> 20%` _(max 25%)_ | bậc 10 (`20–25%`): `100.000` |
| 6 | Hỏa | **Thời gian làm chậm** (`freezetimereduce_p`) | `> 30%` _(mốc `40%`)_ | bậc 10 (`40%`): `50.000` |
| 7 | Thủy | **Thời gian choáng** (`stuntimereduce_p`) | `> 30%` _(mốc `40%`)_ | bậc 10 (`40%`): `50.000` |
| 8 | Thổ | **Thời gian trúng độc** (`poisontimereduce_p`) | `> 30%` _(mốc `40%`)_ | bậc 10 (`40%`): `50.000` |

#### Ghi chú nghiệp vụ (Dây chuyền)

1. Ưu tiên dòng ẩn giá trị cao nằm ở **dòng 2 & 4**, kết hợp với dòng hiện tạo thành combo đẹp trong **4 dòng đầu (1–4)**.
2. Dây chuyền **không có** dòng Phòng thủ vật lý (`physicsres_p`) ở hệ Hỏa.
3. Dây chuyền **Kháng tất cả** cao (`18–20%`) hoặc **May mắn** cao (`8–10%`) thuộc nhóm có giá trị cao nhất sau Vũ khí.

---

## 4. Giày

### 4.1. Thuộc tính hiện (dòng 1, 3, 5)

> **Nguồn trọng số** (`packages/shared/src/items/magicattrib.gen.ts`): tổng trọng số prefix của Giày qua cả 10 bậc là `5.000.500` (bỏ qua 2 dòng không giá trị cao: Không thể phá hủy `indestructible_b`, Thể lực tối đa `staminamax_v`).

| No | Tên | Giá trị cao | Trọng số |
|---:|---|---|---|
| 1 | **Tốc độ di chuyển** (`fastwalkrun_p`) — _dòng đinh_ | `>= 30%` _(cực phẩm `38–40%`)_ | bậc 8 (`25–30%`): `200.000`, bậc 10 (`30–40%`): `200.000` |
| 2 | **Sinh lực tối đa** (`lifemax_v`) | `>= 140` _(max 200)_ | bậc 8 (`140–160`): `20.000`, bậc 9 (`160–180`): `3.000`, bậc 10 (`180–200`): `2.000` |
| 3 | **Nội lực tối đa** (`manamax_v`) | `>= 140` _(max 200)_ | bậc 8 (`140–160`): `10.000`, bậc 9 (`160–180`): `2.500`, bậc 10 (`180–200`): `1.000` |
| 4 | **Phục hồi sinh lực mỗi nửa giây** (`lifereplenish_v`) | `>= 4` _(max 6)_ | bậc 6 (`4`): `1.000`, bậc 8 (`5`): `500`, bậc 10 (`6`): `100` |

### 4.2. Thuộc tính ẩn (dòng 2, 4, 6)

> **Nguồn trọng số theo hệ ngũ hành** (`packages/shared/src/items/magicattrib.gen.ts`): tổng trọng số suffix của Giày qua cả 10 bậc giống Áo — Kim = `1.650.000`, Mộc = `1.503.600`, Thủy = `2.278.600`, Hỏa = `818.600`, Thổ = `1.728.600`.

#### Bảng 4.2a — Các dòng thuộc tính ẩn có giá trị trên Giày xanh

| No | Hệ | Tên | Giá trị cao | Trọng số |
|---:|---|---|---|---|
| 1 | Hỏa | **Phòng thủ vật lý** (`physicsres_p`) | `> 20%` _(max 25%)_ | bậc 10 (`20–25%`): `6.000` _(rất hiếm so với kháng ngũ hành)_ |
| 2 | Kim | **Kháng độc** (`poisonres_p`) | `> 20%` _(max 25%)_ | bậc 10 (`20–25%`): `100.000` |
| 3 | Mộc | **Kháng lôi** (`lightingres_p`) | `> 20%` _(max 30%)_ | bậc 10 (`20–30%`): `100.000` |
| 4 | Thủy | **Kháng hỏa** (`fireres_p`) | `> 20%` _(max 25%)_ | bậc 10 (`20–25%`): `100.000` |
| 5 | Thổ | **Kháng băng** (`coldres_p`) | `> 20%` _(max 25%)_ | bậc 10 (`20–25%`): `100.000` |
| 6 | Hỏa | **Thời gian làm chậm** (`freezetimereduce_p`) | `> 30%` _(mốc `40%`)_ | bậc 10 (`40%`): `50.000` |
| 7 | Thủy | **Thời gian choáng** (`stuntimereduce_p`) | `> 30%` _(mốc `40%`)_ | bậc 10 (`40%`): `50.000` |
| 8 | Thổ | **Thời gian trúng độc** (`poisontimereduce_p`) | `> 30%` _(mốc `40%`)_ | bậc 10 (`40%`): `50.000` |

#### Ghi chú nghiệp vụ (Giày)

1. Bắt buộc phải có **Tốc độ di chuyển cao** (`>= 30%`, đẹp là `35–40%`); giày không có tốc chạy gần như không có giá trị dù dòng ẩn đẹp.
2. Ưu tiên kết hợp **Tốc chạy cao + SL/NL** với **Kháng `> 20%` / Giảm khống chế `40%`** trong **4 dòng đầu (1–4)**.
3. Mặt bằng giá Giày nhỉnh hơn Áo (vì mọi phái đều cần tốc chạy) nhưng vẫn thấp hơn Vũ khí nhiều lần.
