# Nhu cầu trang bị và kinh tế của bot (đã triển khai 2026-12-12)

Tài liệu liên quan:
- [item-pricing-spec.md](item-pricing-spec.md): công thức định giá
- [item-filter-spec.md](item-filter-spec.md): bộ lọc trang bị
- [pricing-measurement-guide.md](pricing-measurement-guide.md): cách đo
- [../rao-ban.md](../rao-ban.md): Rao bán / Bày bán

## 1. Mục tiêu

Mỗi bot tự biết ba việc:
1. Mình **thiếu đồ gì**: ô nào, dòng nào, theo phái/tuyến.
2. Món nào **hợp với mình**, kể cả dòng ẩn sáng theo ngũ hành.
3. **Kiếm tiền** khi thiếu tiền, **đi chợ** khi đủ tiền, **bán đồ thừa** với giá tự tính.

## 2. Nguyên tắc hiệu suất

Toàn bộ "suy nghĩ" của bot chạy **trong tiến trình tool bot** (`npm run bots` / `bots:ui`), không chạy trên server game. Server chỉ nhận lệnh `C2S` như với người chơi thật.

- Lớp nhu cầu chỉ đánh giá mỗi 30–60 giây cho mỗi bot (lệch nhịp ngẫu nhiên) và **không gửi lệnh**.
- Lệnh do chợ gửi vẫn giữ nhịp ≥ 1,6 giây (dưới 1 lệnh/giây mỗi bot; test kiểm < 30 lệnh/giây).
- Server bớt việc: bot tự định giá rồi gửi giá cụ thể, server không gọi `valueMarketItem` cho bot nữa.
- Mốc thu nhập đo ở tool (`EconomyTracker`), không có bộ đếm mới trên server.

## 3. Luồng điều khiển

```
tools/bots/run.ts: 1 vòng lặp; mỗi bot chạy mỗi tickMs
 └─ behaviors.ts Grind.update(now)
     1. bot.updateNeeds(now)          → BotNeeds: đánh giá, chọn chế độ earn / shop / content (không gửi lệnh)
     2. BotStallMarket.update(now)    → bày bán đồ thừa; đi chợ (chuyến đi chợ khi ở bãi + chế độ shop)
     3. BotProgression.update(now)    → mặc món tăng độ hài lòng nhiều nhất trong túi (thay cho đếm số dòng)
     4. AutoPlay.update(now, autoSettings) → đánh quái; autoSettings được trộn thêm thiết lập của BotNeeds
```

## 4. Vị trí mã

| Phần | File | Chạy ở |
|---|---|---|
| Hồ sơ build mục tiêu (dữ liệu, có `_doc`) | `packages/shared/src/bots/needs/build-profiles.json` | dùng chung |
| Đánh giá nhu cầu: `evaluateNeeds`, `bestSlotFor`, `upgradeGain`, `buildKindOf` | `packages/shared/src/bots/needs/index.ts` | dùng chung, hàm thuần |
| Định giá: `quoteItem`, `greenRarity`, `goldKillsNeeded`, `gqFactor`, `incomePerHour` | `packages/shared/src/formulas/pricing/index.ts` | dùng chung, hàm thuần |
| Hệ số định giá (CHỌN, có `_doc`) | `packages/shared/src/formulas/data/pricing.json` | dữ liệu |
| Bộ não nhu cầu của bot | `tools/bots/runner/BotNeeds.ts` | tool |
| Đo thu nhập, lưu mốc | `tools/bots/runner/EconomyTracker.ts` → `tools/bots/data/.economy.json` | tool |
| Đi chợ, mua theo nhu cầu, mua bằng KNB, bán với giá tự tính | `tools/bots/runner/BotStallMarket.ts` | tool |
| Mặc đồ theo nhu cầu | `tools/bots/runner/BotProgression.ts` (`findBetterEquip`) | tool |
| Trộn thiết lập Auto, rao bán với giá tự tính | `tools/bots/runner/BotClient.ts` | tool |
| Báo cáo chạy khô (chỉ đọc DB) | `tools/bots/needs-report.ts` | tool, chạy tay |
| Nút "Đề xuất" cho người chơi | `apps/client/src/ui/windows/bazaar.ts` | client (máy người chơi) |
| Kiểm thử | `tests/bot-needs.test.ts` | — |

## 5. Đánh giá nhu cầu

- **Tuyến:** ngoại công / nội công, cùng luật với gợi ý tiềm năng (`buildKindOf`). Vũ khí dùng spec riêng theo tuyến. Các ô khác dùng spec chung.
- **Spec một ô:** danh sách `{ attrs, target, weight }`. Nếu một spec có nhiều thuộc tính (vd. 5 loại kháng), lấy giá trị lớn nhất. Điểm của ô = Σ weight × min(1, giá trị / target) / Σ weight.
- **Chỉ tính dòng đang có tác dụng:** dòng hiện, và dòng ẩn đang sáng theo `activeHidden` của cả bộ đồ. Món mới được thử ghép vào bộ đồ hiện tại, nên tính đúng cả việc nó làm sáng/tắt dòng ẩn của ô bên cạnh. Luật sáng dòng ẩn vẫn là **suy luận** (xem `docs/equipment-gold-thientu.md`).
- **Chỉ số cộng dồn cả bộ** (`totals`):
  - Giảm làm chậm: trần 77.
  - Giảm choáng: 60.
  - Giảm độc: 60.
  - Vượt trần không được tính thêm.
- **Độ hài lòng** = trung bình có trọng số của các ô (`slotWeights`) và phần cộng dồn.
- **Vũ khí:**
  - Sai loại với chiêu chính (`requiredWeaponType`) thì tính 0 điểm.
  - Nếu chiêu chính không dùng vũ khí (vd. Thiếu Lâm Quyền cấp 1–89), ô vũ khí bị bỏ qua.

## 6. Chế độ của bot

| Chế độ | Điều kiện | Hành vi |
|---|---|---|
| `content` | độ hài lòng ≥ 0,9 | luyện công bình thường, không đi chợ |
| `shop` | thiếu đồ và tài sản (lượng + KNB × 100 vạn) ≥ thu nhập 2 giờ | dạo sạp dày hơn (30–50 giây/sạp); đang ở bãi thì mỗi 15–25 phút đi một chuyến chợ (tối đa 6 phút, 4 sạp) tới thành có nhiều sạp nhất |
| `earn` | thiếu đồ, chưa đủ tiền | luyện công; bật `autoKeepValuable`, tắt `autoSellAllBlue` để giữ đồ đáng bán mang lên sạp; bán ở mức giá thấp để bán nhanh |

Các luật có sẵn vẫn được giữ:
- Bot cấp 80+ đang dồn tiền cho bí kíp 90 (`isBotFocusingSkillMastery`) thì không đi chợ, không bày bán.
- Bot là thành viên tổ đội có `autoFollowLeader` thì không tự đi chợ.

## 7. Mua, bán, giữ

- **Giữ:** món làm độ hài lòng tăng ≥ 0,004 khi mặc vào thì không bán (kể cả khi rao kênh Mua bán).
- **Bán:**
  - Dùng giá `quoteItem`. Món chỉ đáng giá NPC (≤ 1,5 × giá NPC) để Auto bán NPC, không chiếm sạp.
  - Giá ≥ 5 triệu thì rao bằng KNB.
- **Mua:**
  - Chỉ mua món tăng độ hài lòng nhiều nhất, và mức tăng phải ≥ 0,004.
  - Giá trả ≤ min(giá cao của báo giá × 1,25, 60% tài sản).
  - Món rao bằng KNB mà bot thiếu KNB: bot đổi KNB ở Kỳ Trân Các trước (tối đa 99 KNB một lần, phải ở trong thành), rồi mua ở lượt kế tiếp.

## 8. Các số CHỌN

- **Trong `BotNeeds.ts`:**
  - `NEEDS_CONTENT` 0,9
  - `SHOP_BUDGET_HOURS` 2
  - `MIN_GAIN` 0,004
  - `MAX_SPEND_RATIO` 0,6
  - `OVERPAY_RATIO` 1,25
- **Trong `BotStallMarket.ts`:**
  - `NEEDS_MIN_BUY_GAIN` 0,004
  - `SHOP_TRIP_MS` 6 phút
  - `SHOP_TRIP_VISITS` 4
  - `SHOP_TRIP_GAP_MS` 15–25 phút
- **Mục tiêu từng ô:** `build-profiles.json`.
- **Hệ số định giá:** `pricing.json`.

## 9. Báo cáo chạy khô

```bash
npm run bots:needs -- --db apps/server/data/db.json --min-level 10
```

- Chỉ đọc file DB, không kết nối server.
- In mỗi bot: tuyến, độ hài lòng, chế độ, tài sản, ô thiếu nặng nhất.
- Thêm `--json` để xuất JSON.
- Kết quả lần chạy đầu (DB 2026-12-12, 187 bot cấp ≥ 10): 125 bot kiếm tiền, 57 bot đi chợ, 5 bot đủ đồ. Bot cấp thấp mặc đồ trắng nên độ hài lòng chỉ 1–3%.

## 10. Giới hạn hiện tại

- Bot không chế tạo đồ, không đổi điểm tích lũy lấy đồ hoàng kim (trừ bot Tống Kim như cũ).
- Chưa có tín hiệu giá thị trường cho bot. `quoteItem` đã nhận `market: { median, n }`, nhưng runner chưa thu thập giá rao trên sạp để truyền vào.
- Hồ sơ build mới chia ngoại/nội công. Chưa tách theo hệ sát thương của từng chiêu (vd. nội công băng chỉ cần băng sát).
- Chưa đo trên server thật với nhiều bot sau thay đổi. Cần chạy `PERF=1` và xem số `lệnh/s` trong log runner (bước 12 trong kế hoạch).

## 11. Kết quả chạy thử (2026-12-13)

**Cách đo:**
- Server thử cổng 2568, chạy trên bản sao DB, có `PERF=1`. Chiến trường Tống Kim (map 378) không được dùng: 15 bot cấp cao đang ở đó được chuyển về Biện Kinh trong bản sao.
- 30 bot: 15 bot cấp 123–185, giàu; 15 bot cấp 44–76, ít tiền.
- Kịch bản `hanh-trinh-1-200` có bật bày bán; tắt Tống Kim, nhiệm vụ, tổ đội.
- Mỗi lượt chạy 15 phút. Lượt A tắt lớp nhu cầu (`BOT_NEEDS=0`). Lượt B2 bật lớp nhu cầu, dùng giá đã sửa.

| | Lượt A (tắt) | Lượt B2 (bật) |
|---|---|---|
| Lệnh/giây của runner (30 bot) | 30,8 | 31,7 |
| Tick server p50 / p99 (trung bình theo map) | 0,65 / 2,18 ms | 0,68 / 2,16 ms |
| CPU server trung bình (p90) | 37,0% (47,1%) | 33,7% (39,6%) |
| CPU runner trung bình (p90) | 11,6% (27,4%) | 9,0% (18,1%) |

**Nhận xét hiệu năng:**
- Lớp nhu cầu không làm tăng tải server. Số lệnh/giây và tick server gần như giữ nguyên.
- CPU dao động giữa các lượt do bot đi tới bản đồ khác nhau. Chưa đo lặp lại nhiều lần nên chưa kết luận giảm hay tăng.
- Tick server có một lần chạm tối đa 31,8 ms (ở lượt B trước đó là 53 ms). Chưa xác định nguyên nhân.

**Hành vi ghi nhận ở lượt B2:**
- Phân bố chế độ: kiếm tiền 16, đi chợ 12, đủ đồ 2.
- 48 lần mặc đồ theo nhu cầu, dừng tăng sau vài phút (không lặp đổi đồ).
- 57 món được bot tự định giá và bày lên 7 sạp.
- 6 chuyến đi chợ, **0 lần mua**.

**Vì sao 0 lần mua** (chấm ngoại tuyến trên DB sau lượt chạy, chưa có dấu vết từng chuyến):
1. **Bot cấp thấp hết tiền.** Bot cấp 44–76 chỉ còn 0–9 vạn. Món hợp với chúng có giá 3–15 vạn.
2. **Chợ quá mỏng.** Chỉ 7 sạp chia ở 3 thành. Chỉ có 2 cặp mua–bán khớp (bot giàu cần món ở sạp thành khác). Chuyến đi chợ chỉ ghé 4 sạp đang nhìn thấy và chọn ngẫu nhiên.
3. Bot đang đứng sạp của chính mình thì không đi chợ.

**Đã sửa sau lượt B (trước B2):**
- Giá tính theo cấp yêu cầu của món, không theo cấp người bán.
- Độ hiếm đồ xanh tính theo điểm hữu dụng tổng. Kết quả: món xoàng giảm từ 100–167 vạn xuống còn 1–5 vạn; món đủ dòng tối đa của nhóm cấp 60 giảm từ 19 KNB xuống 5 KNB.
