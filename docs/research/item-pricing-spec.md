# Định giá trang bị — rà soát dữ liệu và đặc tả thiết kế

> **Trạng thái: đề xuất, chưa triển khai.** Tài liệu gồm hai phần: (A) rà soát codebase xem **có dữ liệu nào để định giá**, (B) đặc tả module định giá và nút **"Đề xuất"** cho người chơi.
> Nhãn: **[ĐÃ XÁC MINH]** đọc được từ mã / dữ liệu hiện có · **[TÍNH]** suy ra bằng phép tính từ dữ liệu đã xác minh, chưa đo thực tế · **[THIẾU]** chưa có dữ liệu · **[CHỌN]** quyết định thiết kế mới, chỉnh được.
> Hướng dẫn lặp lại các phép đo: [pricing-measurement-guide.md](pricing-measurement-guide.md).
> Liên quan: [market-pricing-plan.md](market-pricing-plan.md) (kế hoạch học giá — chưa triển khai), [item-filter-spec.md](item-filter-spec.md) (bộ lọc, nguồn nhãn mức), [../rao-ban.md](../rao-ban.md).

## 1. Mục tiêu

Một module định giá dùng chung, trả lời: *"món này nên bán khoảng bao nhiêu và vì sao?"*

| Người dùng | Cách dùng | Kết quả cần |
|---|---|---|
| Bot | tự định giá món nhặt được trước khi rao / bày sạp | một giá duy nhất, kèm lý do |
| Người chơi | bấm **Định giá** trong Hành trang, rồi bấm **Đề xuất** | khoảng giá + giá gợi ý + lý do + số thực nhận sau thuế; người chơi **tự quyết** có nhận không |

Nguyên tắc: module **chỉ tính và giải thích**, không tự đặt giá. Bot gọi rồi đặt giá; người chơi bấm nút rồi tự bấm Lưu giá.

## 2. Hiện trạng định giá

[ĐÃ XÁC MINH]

- `valueMarketItem(item)` (`packages/shared/src/formulas/market.ts`) đang định giá bot rao: điểm chất lượng theo trọng số dòng, giá khởi điểm theo loại/cấp, trần/sàn, chuyển sang KNB khi ≥ 5.000.000. Cấu hình ở `formulas/data/market-pricing.json`. Nó **chưa** xét độ hiếm thật của tổ hợp dòng, chưa xét boss, chưa xét thu nhập, chưa xét thị trường; `learningEnabled` chỉ chấp nhận `false`.
- Ghi giao dịch: `db.marketSales()` lưu `MarketSale` (`at, group, score, currency, price, buyer, seller, eligible`), tối đa `history.maxSales = 5000`. **Hiện DB thật có 0 bản ghi** (kiểm `apps/server/data/db.json`). Đây là điều quan trọng: chưa thể "học" từ lịch sử.
- Chỗ đặt giá của người chơi: hộp thoại **"Định giá vật phẩm"** trong `apps/client/src/ui/windows/bazaar.ts` (ô nhập giá, chọn Ngân lượng / KNB, xem trước, Lưu / Bỏ giá). Nút **Đề xuất** sẽ gắn vào hộp thoại này.
- Giá lưu trên món: `Item.stallPrice = { price, currency }`; xóa khi đổi chủ (`world/stalls.ts`).
- Giới hạn tiền: `MAX_MONEY`, `KNB_PRICE = 1.000.000 lượng/KNB` (`items/shops.ts`).

## 3. Rà soát nguồn dữ liệu

### 3.1 Giá NPC (đáy)

| Dữ liệu | Nguồn | Trạng thái |
|---|---|---|
| Giá mua NPC của từng món | `ItemDef.price` | [ĐÃ XÁC MINH] |
| Giá NPC mua lại = giá / 4 | `sellPrice()` trong `items/shops.ts` | [ĐÃ XÁC MINH] |
| Giá chế tạo Thợ rèn = giá bảng × (1 + số dòng) | `forgePrice()` trong `items/magic.ts` | [ĐÃ XÁC MINH] — **chỉ dev**, bot không được chế tạo, nên không dùng làm giá tham chiếu cho bot |
| Đồ hoàng kim: toàn bộ 140 món cấp 10, giá NPC 49.999 | `items/gold.gen.ts` | [ĐÃ XÁC MINH] — giá NPC **không phân biệt** món tốt xấu, nên chỉ làm đáy |

Cần chốt: "đáy" là `price` (giá mua NPC) hay `sellPrice` (giá NPC mua lại)? Đề xuất lấy **`sellPrice`** làm đáy cứng (không ai bán thấp hơn giá NPC mua lại) và `price` làm mốc tham chiếu mềm. [CHỌN]

### 3.2 Độ hiếm của đồ xanh (tính được chính xác)

- Trọng số từng dòng theo loại/cấp: `MAGIC_ATTRIBS` (`weights[kind]`, `level`, `series`, `prefix`, `min`, `max`). [ĐÃ XÁC MINH]
- Cách sinh dòng: `rollMagicLines` (`formulas/drops.ts`) — ngưỡng ngẫu nhiên chia cho hệ số may mắn, chọn dòng ứng viên, giá trị đều trong `[min, max]`. [ĐÃ XÁC MINH]
- Luật chẵn/lẻ: dòng 1,3,5 hiện, dòng 2,4,6 ẩn thuộc ngũ hành món. [ĐÃ XÁC MINH]
- Hệ quả [TÍNH]: xác suất một tổ hợp dòng cụ thể **tính được từ chính các bảng này**, không cần đoán. Cách làm khả thi: tính xác suất biên của từng dòng rồi ghép, và kiểm chứng bằng mô phỏng (Monte Carlo gọi lại chính `rollMagicLines`). Phép ghép giả định độc lập giữa các vị trí là **xấp xỉ** — dòng đã dùng không lặp lại (`used`) nên có sai số nhỏ; phải kiểm bằng mô phỏng trước khi tin.

### 3.3 Độ hiếm của đồ hoàng kim (tính được từ cấu hình boss)

[ĐÃ XÁC MINH] từ `packages/shared/src/bosses/config.json`:

- 44 boss, 4 mức: `major` 20, `newboss` 10, `minor` 13, `special` 1. Lịch xuất hiện hiện tại `fixedTimes` = 4 lần/ngày (`08:30, 12:00, 19:30, 20:00`).
- Mỗi lần hạ boss: `dropRolls = 30` lượt, mỗi lượt `goldRatePct = 3.4%` ra hoàng kim ⇒ trung bình **1,02 món hoàng kim/lần hạ** [TÍNH].
- Mỗi món hoàng kim thuộc đúng **một** boss (`goldDrops`, kiểm tra không trùng). 140 món rải trên các boss; 13 boss có `goldDrops` rỗng và dùng danh sách hoàng kim cùng môn phái.
- Khi rơi, món được chọn **đều** trong `goldDrops` của boss. Nên số lần hạ boss kỳ vọng để ra **một món cụ thể** = `kích_thước_pool / (30 × 3,4%)` [TÍNH]:
  pool 3 món ≈ 2,9 lần · pool 4 ≈ 3,9 lần · pool 5 ≈ 4,9 lần.
- Mức roll `gq` (0–10) khi rơi: `gq = floor(rng × 11 × hệ_số_may_mắn)` kẹp 10 (`items/gold.ts`). Với may mắn trung tính, `gq` đều 1/11 mỗi mức [TÍNH]. Kỳ vọng số món phải có để được `gq ≥ g` là `11 / (11 − g)` [TÍNH]; nên `gq = 10` tốn ~11 món so với `gq = 0` chỉ 1 món. Hệ số may mắn của boss (`luckBonus: 3`) làm lệch phân bố này; cần xác minh cách `luck` thực tế được truyền vào trước khi dùng công thức trên.
- Tổng cung [TÍNH]: 44 boss × 4 lần/ngày × 1,02 ≈ **180 món hoàng kim/ngày nếu hạ hết**, so với 140 món khác nhau.

[THIẾU] — các số quyết định giá thật:
- Thời gian thực tế để hạ từng boss: đã đo sơ bộ ở 3.7f (chưa tách được độ khó boss khỏi sức mạnh nhóm đánh).
- Tỉ lệ bot / người chơi thực sự hạ được boss khi nó xuất hiện (tranh giành, chết, đi trễ).
- Số lần hạ boss thực tế mỗi ngày. Lịch 4 lần/ngày là cấu hình hiện tại; có thể đổi.
- Tỉ lệ rơi `gq` thực (do hệ số may mắn).

Đây là điểm "độ khó của boss" mà người dùng nêu: độ khó đi vào công thức qua **thời gian hạ** và **tỉ lệ hạ được**, không qua chỉ số HP trực tiếp.

### 3.4 Thu nhập (thước đo thời gian → tiền)

| Dòng thu | Nguồn dữ liệu | Trạng thái |
|---|---|---|
| Tiền rơi khi hạ quái | `DROPS.moneyPerLevel = 0.1`, `moneyScale` từng bảng (`npcdroprate*`: tỉ lệ 20%, scale 50), `drop-config.json` profile `normal` (`moneyRatePct 40`) | công thức [ĐÃ XÁC MINH]; tiền thu thực tế/giờ [THIẾU] — ví dụ lý thuyết ở cấp 100: `level × scale × 0,1 × U(0,5…1,5)` = khoảng 500 lượng/lần rơi [TÍNH]; cần xác minh bảng nào thực sự áp dụng (bảng gốc hay profile) |
| Nhiệm vụ Dã Tẩu | `datau.ts`: tiền thưởng cơ bản `max(5.000, cấp × 400)`, trần nộp `5.000` | [ĐÃ XÁC MINH] |
| Thưởng Tống Kim | `TK_POINTS`, sẽ chuyển sang bảng 4 hạng | [ĐÃ XÁC MINH] hiện tại; bảng mới chưa chốt |
| Bán đồ cho NPC | `sellPrice` | [ĐÃ XÁC MINH] |
| Thu nhập thực của bot | `BotReportEntry.money` (báo cáo Bots UI) | [ĐÃ XÁC MINH] có số dư tức thời; **chưa có thu nhập theo thời gian** |

Người dùng quan sát: một bot luyện công có vũ khí hút sinh lực/nội lực kiếm khoảng **30 vạn/ngày**. Dùng làm giá trị khởi đầu; phải đo lại. [CHỌN]

Chưa có chỗ nào ghi nhận "tiền kiếm được theo thời gian". Phải thêm bộ đếm (xem mục 8).

### 3.5 Thị trường đang diễn ra (tín hiệu giá tốt nhất khi có)

| Tín hiệu | Nguồn | Trạng thái |
|---|---|---|
| Sạp đang mở cùng nhóm món | bộ nhớ server (`world/stalls.ts`: `Item.stallPrice` trên từng sạp); client xem được qua `stallDetail` | [ĐÃ XÁC MINH] có dữ liệu giá đang rao; **chưa có truy vấn tổng hợp theo nhóm món** |
| Lịch sử mua bán | `db.marketSales` | cấu trúc có, **0 bản ghi hiện tại** |
| Thuế sạp 5% (thành thị) / 10% (thôn trấn) | `maps/city-tax.ts` | [ĐÃ XÁC MINH] — cần để hiện "thực nhận" |

### 3.6 Dữ liệu cần đo trước khi chốt số

1. Thu nhập gốc theo giờ, theo nhóm cấp (tiền rơi + Dã Tẩu + Tống Kim; **không** tính tiền bán đồ để tránh vòng phản hồi).
2. Với từng boss: thời gian hạ, tỉ lệ hạ thành công, số món hoàng kim thực rơi.
3. Phân bố `gq` thực của đồ hoàng kim rơi.
4. Sau khi có giao dịch: giá thật theo nhóm món.

### 3.7 Kết quả đo (2026-12-12)

Script, dữ liệu thô và kịch bản đo nằm ở [measurements/pricing-2026-12-12/](measurements/pricing-2026-12-12/). Mô phỏng gọi trực tiếp mã thật (`createGold`, `rollMagicLines`, `rollGoldenBossItemWithRates`, `resolveDropProfile`, `rollMoneyWithProfile`).

**a) Phân bố `gq` của hoàng kim — đính chính giả định ở 3.3.** Đồ rơi từ boss dùng may mắn `luck + luckBonus` (mặc định 5 + 3 = 8, hệ số 1,6), không phải trung tính. 200.000 lần mô phỏng:

| May mắn | P(`gq` = 0…9) mỗi mức | P(`gq` = 10) |
|---|---|---|
| 5 (trung tính) | ≈ 9,1% | 9,1% |
| 8 (boss mặc định) | ≈ 5,7% | **43,3%** |
| 10 | ≈ 4,6% | 54,5% |

⇒ Với boss, **`gq` 10 chiếm gần một nửa**, nên hệ số `11 / (11 − gq)` ở 4.1 **không dùng được** như đã viết. Phải dùng phân bố thật theo may mắn của người hạ (đọc từ `luckFactor`), và `gq` cao không còn hiếm như kỳ vọng ban đầu. Còn chưa rõ `killer.stats.luck` của người chơi thật thay đổi thế nào.

**b) Số món hoàng kim mỗi lần hạ boss.** Mô phỏng 100.000 lần hạ boss 740: **1,025 món/lần** (khớp tính tay 1,02). Pool khai báo 5 món nhưng `gold-5` bị loại (`EXCLUDED_GOLD_IDS`), nên pool thực là **4 món**, mỗi món 0,256/lần ⇒ ~3,9 lần hạ một món.

Pool thực của 44 boss (đã lọc id không tồn tại, và dùng pool theo môn phái khi `goldDrops` rỗng):

| Kích thước pool | Số boss | Lần hạ kỳ vọng để ra 1 món cụ thể |
|---|---|---|
| 0 (không rơi hoàng kim) | **3** (Thanh Liên Tử, Kim Miêu Vương, Tào Lực) | — |
| 2 | 3 | 2,0 |
| 3 | 2 | 2,9 |
| 4 | 3 | 3,9 |
| 5 | 23 | 4,9 |
| 10 | 4 | 9,8 |
| 15 | 4 | 14,7 |
| 20 | 2 | 19,6 |

⇒ Có **bốn mức độ hiếm** rất khác nhau. Boss dùng pool theo môn phái (10–20 món) khiến mỗi món hiếm gấp 2–4 lần boss pool 5 món. 139 trong 140 món hoàng kim có boss rơi; `gold-5` bị loại.

**c) Đồ xanh — xác suất tổ hợp (300.000 mẫu, `melee-0-10`, may mắn 5 và 8).**

| Điều kiện (vũ khí cấp 10) | Xác suất |
|---|---|
| Hút sinh lực ≥ 4% | 3,8% (1/26) |
| Hút nội lực ≥ 4% | 3,8% (1/26) |
| Hút sinh lực ≥ 8% | 1,0% (1/96) |
| Tốc đánh ≥ 30 | 1,5% (1/65) |
| Sát thương vật lý % ≥ 60 | 7,6% (1/13) |
| Băng sát ngoại ≥ 90 (chỉ món ngũ hành **Thủy**) | 1,9% (1/52) |
| Giày: tốc chạy ≥ 40 | 0,38% (1/262) |
| Áo: phục hồi ≥ 40 | 2,6% (1/39) |
| Dây chuyền: kháng tất cả ≥ 15 | 5,7% (1/18) |

Nhận xét:
- Số dòng trung bình ≈ 3 (phân bố 0…6 dòng gần chuông). Với may mắn 8 lệch hẳn lên 5–6 dòng; may mắn làm tăng số dòng nhưng **giảm** xác suất từng dòng cụ thể (vì ứng viên phân tán hơn).
- **Dòng ẩn gắn với đúng một ngũ hành** (đính chính mục 2 của `item-filter-spec.md`): băng sát chỉ có ở món Thủy; giảm choáng chỉ Thủy; giảm độc chỉ Thổ; giảm làm chậm chỉ Hỏa. Mô phỏng áo Mộc cho 0% giảm choáng. Hệ quả: món cùng loại nhưng khác ngũ hành có độ hiếm hoàn toàn khác, và giá phải tính theo ngũ hành của chính món.
- **Giá trị rời rạc theo bậc**, không liên tục: tốc đánh chỉ có 10/20/30; giảm choáng/độc/làm chậm chỉ 20/30/40 (kèm cấp món tối thiểu 4/6/10). Vì thế "≥25" và "≥30" cho cùng xác suất. Bộ lọc và định giá nên dùng bậc, không dùng thanh trượt liên tục.
- Cấp món đồ xanh tối đa là 10 (`melee-0-1…10`); mọi con số trên là cấp 10.

**d) Tiền rơi mỗi lần hạ (mô phỏng).** Profile `normal` (tỉ lệ 40%, ×1): lv40 80 · lv70 140 · lv100 201 · lv150 300 · lv200 403 lượng/lần hạ ≈ **2 × cấp**. Boss Xanh (×3): 601→3.003. Boss Hoàng Kim `major` (×5): 1.002→5.003. Công thức giống 3.4; đây là kỳ vọng, chưa phải quan sát.

**e) Thu nhập thật của bot — đo trực tiếp.** Chạy 20 bot (5 bot mỗi nhóm cấp) trên server riêng cổng 2568, bản sao DB, ~10 phút, chỉ tính các khoảng bot ở trạng thái `grind` cùng bản đồ liên tiếp (tiền bán đồ tắt, mua thuốc tắt, Dã Tẩu/Sát Thủ/Vượt Ải tắt; có nhặt tiền rơi). Mẫu ngắn, nên chỉ có giá trị tham khảo:

| Nhóm cấp | Thời gian grind quan sát | Tiền/giờ | EXP/giờ |
|---|---|---|---|
| 60–89 | 18 phút | ≈ 50.000 | ≈ 437.000 |
| 120–149 | 19 phút | ≈ 190.000 | ≈ 1,58 triệu |
| 150–179 | 39 phút | ≈ 434.000 | ≈ 2,59 triệu |
| 180–200 | 48 phút | ≈ 515.000 | ≈ 2,39 triệu |

Cảnh báo về chất lượng số liệu: mẫu rất ngắn và nhóm nhỏ; bot chết nhiều (60 lần trong lượt chạy), có lúc về điểm báo danh Tống Kim; chưa tách tiền từ boss/đồ rơi. **Con số 30 vạn/ngày người dùng nêu thấp hơn nhiều so với 434.000 – 515.000 lượng/giờ** ở cấp cao đo được; có thể do định nghĩa "ngày" khác (số giờ bot thực sự luyện công), cấp bot khác, hoặc con số của bot đã trừ thuốc. Cần người dùng xác nhận định nghĩa trước khi lấy làm mốc.

Một phát hiện quan trọng khác: trong DB, các bot cấp 120+ giữ **13–524 triệu lượng**, phần lớn do thưởng Tống Kim hiện tại, rất lớn so với thu nhập luyện công. Nếu dùng thu nhập thật làm mốc, **tiền thưởng Tống Kim phải được tách khỏi mốc** hoặc chốt xong bảng thưởng mới trước.

**f) Thời gian hạ boss — đo trực tiếp.** 20 bot cấp 150–200 (đã dựng sẵn trang bị, chia 4 nhóm × 5 bot) đánh 4 boss, mỗi boss xuất hiện lại sau 60 giây, ~10 phút. Hook ghi HP boss mỗi giây ở phía server (`measure-server.mts`, không sửa mã game); thời gian tính từ lần đầu thấy HP < tối đa đến lúc HP = 0. Do lấy mẫu 1 giây/lần, các thời gian ngắn có sai số ±1–2 giây.

| Boss | Tier | HP | Số người sống gần | Số lần hạ | Thời gian hạ (giây) |
|---|---|---|---|---|---|
| Cổ Bách (566) | major | 426.600 | 3 | 8/8 | 3–5 (TB ≈ 4) |
| Huyền Không Đại Sư (512, ×3 sát thương, nhịp 0,2s) | minor | 426.600 | 2,3–3 | 8/8 | 22–28 (TB ≈ 24) |
| Thiếu Lâm Hộ Pháp (1194) | newboss | 426.600 | 4–5 | 4/5 (lần 5 đang đánh khi dừng) | 39–56 (TB ≈ 47) |
| Huyền Giác Đại Sư (740, ×3 sát thương, HP 500.000) | major | 500.000 | **1** | 0 (chưa hạ) | bị trừ 63% HP sau 129 giây |

Nhận xét và giới hạn (đọc kỹ trước khi dùng số này):
- **Chênh lệch rất lớn giữa các boss (3 giây so với 47 giây) không chỉ do độ khó boss.** Mỗi nhóm có thành phần môn phái và trang bị khác nhau (đồ hoàng kim và đồ xanh trộn lẫn), nên thời gian hạ lẫn lộn giữa sức mạnh nhóm bot và độ khó boss. Phép đo này **chưa tách được** hai yếu tố; để so độ khó boss cần cùng một nhóm bot đánh lần lượt từng boss.
- **Boss 740 gần như không hạ được:** bốn trong năm bot rời bản đồ boss về thành 37, chỉ còn 1 bot đánh. Boss này có sát thương ×300% và HP 500.000, nên tỉ lệ hạ thành công thấp hơn hẳn. Đây là số liệu thực về **tỉ lệ thất bại**, nhưng chỉ có một mẫu.
- Nhóm Cổ Bách hạ trong 3–5 giây một cách đều đặn, nhanh bất thường so với các boss còn lại. Chưa tìm ra nguyên nhân (thành phần nhóm, kháng của boss, hay sát thương rất cao); cần kiểm tra chi tiết trước khi coi boss này là "dễ".
- Chưa đo: cạnh tranh giữa nhiều nhóm người cùng bản đồ, thời gian di chuyển đến boss, thời gian chờ boss xuất hiện, và tổn thất khi bot chết.

⇒ Từ số này chỉ rút ra **bậc độ lớn**: một nhóm 3–5 người cấp 150+ hạ boss trong vài chục giây tới vài phút, và hầu hết thời gian bỏ ra cho một lần săn nằm ở **chờ lịch xuất hiện và di chuyển**, không phải ở trận đánh. Vì vậy `giờ_mỗi_lần_hạ_boss` trong công thức 4.1 nên tính từ **lịch xuất hiện** (`fixedTimes`, hiện 4 lần/ngày) nhiều hơn là từ thời gian đánh.

**g) Thời gian hạ boss với bot cấp 78–90 (đo lại theo yêu cầu: bot 150–200 quá mạnh).** Dữ liệu: [measurements/pricing-2026-12-12/boss-lv78-90/](measurements/pricing-2026-12-12/boss-lv78-90/). 20 bot cấp 78–90 (đồ xanh, đã học kỹ năng theo gợi ý, **không** có bí kíp 90/120/150), 5 bot mỗi boss, cùng 4 boss và cùng cách ghi HP, ~10 phút.

| Boss | Số lần hạ | Thời gian hạ | Ghi chú |
|---|---|---|---|
| Cổ Bách (566, major, HP 426.600) | 3 (lần 4 dở: còn 19% HP) | **68 s, 80 s, 97 s** với 3–5 bot sống | so với 3–5 s của bot 150–200: **chậm khoảng 20 lần** |
| Huyền Giác Đại Sư (740, ×3 sát thương) | 0 | — | bot chỉ gây 0,3% HP rồi chết |
| Huyền Không Đại Sư (512, ×3 sát thương, nhịp 0,2s) | 0 | — | sau 572 s boss mới mất 1% HP; bot chết hết |
| Thiếu Lâm Hộ Pháp (1194) | 0 | — | không có bot nào tới gần boss (chưa rõ lý do, có thể chết vì quái thường trên bản đồ hoặc rời vị trí) |

- Tổng cộng **13 lượt chết** của bot trong lượt đo; 13 bot nằm ở Biện Kinh (thành) vào cuối do tự hồi sinh về thành.
- Kết luận có cơ sở: với bot cấp 78–90, **chỉ boss "không tăng sát thương" (Cổ Bách) hạ được**, mất 68–97 giây cho nhóm 3–5 người. **Ba boss còn lại (có `damagePercent` ×3 hoặc map nhiều quái) coi như không hạ được** ở sức mạnh này. Tỉ lệ hạ thành công của nhóm cấp 78–90 là 1/4 boss.
- So với bot 150–200 (3–5 s với Cổ Bách) cho thấy **sức mạnh người đánh quyết định thời gian hạ nhiều hơn độ khó boss** (chênh khoảng 20 lần với cùng một boss), nên `giờ_mỗi_lần_hạ_boss` phải gắn với **nhóm cấp/sức mạnh của người săn**, không phải một số cố định cho mỗi boss. Điều này củng cố đề xuất lưu mốc theo nhóm cấp.
- Giới hạn: một lượt đo, nhóm 5 người ngẫu nhiên môn phái, bản đồ boss còn quái thường tác động, bot tự hồi sinh về thành rồi không quay lại, nên số lần hạ thấp hơn mức người chơi thật có thể đạt. Không dùng số này làm giá trị cuối; chỉ dùng để thấy bậc độ lớn và tỉ lệ thất bại.

**h) Vẫn thiếu:** tỉ lệ rơi đồ xanh mỗi giờ luyện công, chi phí thuốc mỗi giờ, tỉ lệ hạ thành công của người chơi thật theo nhóm cấp, giao dịch thật.

## 4. Mô hình định giá (đề xuất)

Giá được dựng từ bốn lớp, trộn theo mức tin cậy của dữ liệu:

```
giá_sàn      = giá NPC (mục 3.1)
giá_công_sức = thu_nhập_giờ(nhóm cấp) × giờ_công_kỳ_vọng(món) × hệ_số_nhóm
giá_thị_trường = trung vị giá giao dịch / giá đang rao của cùng nhóm món (khi đủ mẫu)

w   = n / (n + k)                          // n = số mẫu thị trường; k = hằng số tin cậy [CHỌN]
giá_thô = (1 − w) × giá_công_sức + w × giá_thị_trường
giá_trần = thu_nhập_ngày(nhóm cấp) × số_ngày_tích_lũy_tối_đa     // [CHỌN] 20–30 ngày
giá_gợi_ý = làm_tròn( kẹp(giá_thô, giá_sàn, giá_trần) )
```

- Khi **chưa có giao dịch** (hiện tại), `w = 0` và giá hoàn toàn theo công sức. Khi thị trường có dữ liệu, giá tự dịch về giá thật mà không cần đổi code.
- **Trần giá** ngăn món cực hiếm bị đẩy lên mức không ai mua nổi và nằm sạp mãi.
- **Làm tròn** theo `moneyStep` (hiện 1.000); từ `knbFromMoney` (5.000.000) trở lên chuyển sang KNB (hiện có sẵn).

### 4.1 Giờ công kỳ vọng

**Đồ xanh:**
```
giờ_công = (1 / xác_suất_tổ_hợp) × giờ_để_có_một_món_xanh_cùng_loại_cấp
```
`xác_suất_tổ_hợp` tính theo mục 3.2. `giờ_để_có_một_món_xanh` lấy từ tốc độ rơi đồ xanh khi luyện công (cần đo: số quái/giờ × tỉ lệ rơi đồ).

**Đồ hoàng kim:**
```
số_lần_hạ_boss = kích_thước_pool / (dropRolls × goldRatePct)          // mục 3.3
giờ_công = số_lần_hạ_boss × giờ_mỗi_lần_hạ_boss / tỉ_lệ_hạ_thành_công × hệ_số_gq(P(gq ≥ g))
```
- `giờ_mỗi_lần_hạ_boss` và `tỉ_lệ_hạ_thành_công` gắn với **độ khó boss** (mục 3.3, 3.6).
- Hệ số theo `gq`: **không dùng `11/(11−gq)`** (xem 3.7a). Dùng phân bố thật theo may mắn của người hạ: giá món có `gq` cao so với món `gq` thấp tính từ `P(gq ≥ g)` thực. Với may mắn boss 8, `gq` 10 chiếm 43% nên nó chỉ nên đắt hơn mức thấp một chút.
- Món hoàng kim thuộc boss pool nhỏ hơn thì rẻ hơn món thuộc pool lớn hơn, đúng với độ hiếm thực.

### 4.2 Hệ số nhóm

Nếu người chơi/bot có **bộ lọc nâng cao** ([item-filter-spec.md](item-filter-spec.md)), nhãn `tier` của group khớp tốt nhất dùng làm hệ số nhân bổ sung (Tốt, Rất tốt, Cực phẩm). Không có bộ lọc thì hệ số = 1. Hai module độc lập: định giá **không** bắt buộc bộ lọc.

### 4.3 Chống vòng phản hồi và dao động

- Mốc thu nhập **không** tính tiền bán đồ (nếu tính, giá đồ ↑ → thu nhập ↑ → giá đồ ↑ không dừng).
- Mốc thu nhập lưu trong DB, làm mới chậm (mỗi ngày/tuần), trung bình trượt, có giới hạn thay đổi tối đa mỗi lần. [CHỌN]
- Lịch sử giao dịch chỉ tính `eligible` (loại giao dịch cùng chủ tài khoản và bot–bot nội bộ nếu cần, theo `market-pricing-plan.md`).

## 5. Lưu mốc thu nhập (đã triển khai 2026-12-12 — ở tool, không ở server)

Để server không phải gánh thêm việc (tool bot được tách riêng chính vì lý do này), mốc thu nhập được đo và lưu **ngay trong tiến trình tool bot**, không lưu trong DB game:

```
EconomyRef (packages/shared/src/formulas/pricing/index.ts)
 ├─ version
 ├─ updatedAt
 └─ bands: [{ levelMin, levelMax, perHour, estimate? }]
```

- Giá trị khởi đầu: `packages/shared/src/formulas/data/pricing.json` → `income.bands` (số đo 3.7b; nhóm chưa đo ghi `estimate: true`).
- Cách đo: `tools/bots/runner/EconomyTracker.ts`. Mỗi bot báo số tiền khi lớp nhu cầu đánh giá (30–60 giây/lần). Chỉ cộng khoảng tăng giữa 2 lần liên tiếp khi bot **đang luyện công ngoài thành** (không bày sạp, không đi chợ). Khoảng tiền giảm (mua thuốc, chết) và khoảng cách quá 5 phút bị bỏ. Như vậy tiền bán đồ không lọt vào mốc (chống vòng phản hồi mục 4.3).
- Cập nhật: một nhóm cấp cần ít nhất 2 giờ đo mới được thay; mỗi lần thay chỉ lệch tối đa ±20%. Ghi file `tools/bots/data/.economy.json` (có trong `.gitignore`) và nạp lại khi runner khởi động.
- Người chơi (nút Đề xuất) dùng số mặc định trong `pricing.json`. Muốn người chơi dùng số đo mới thì chép số từ `.economy.json` vào `pricing.json`.
- **Còn mở:** định nghĩa "30 vạn/ngày" của người dùng chưa khớp số đo (bot cấp cao ~43 vạn/giờ). Hiện dùng số đo theo giờ, cộng trần giá = thu nhập/giờ × `playHoursPerDay` (4) × `days` (25).

## 6. Kiến trúc module

```
packages/shared/src/formulas/pricing/
 ├─ types.ts        PriceQuote, PriceInputs, EconomyRef
 ├─ rarity.ts       xác suất tổ hợp dòng (đồ xanh) và số lần hạ boss kỳ vọng (hoàng kim)
 ├─ effort.ts       giờ công kỳ vọng
 ├─ blend.ts        trộn giá công sức với thị trường, kẹp sàn/trần, làm tròn
 ├─ explain.ts      sinh lý do tiếng Việt
 └─ index.ts        quoteItem(item, ctx) → PriceQuote
packages/shared/src/formulas/data/pricing.json      hằng số CHỌN, có chú thích
```

Phù hợp luật dự án: công thức/hằng số ở `formulas/`, thuần TS, không phụ thuộc Phaser/Colyseus/DOM. `valueMarketItem` hiện tại được **bọc lại** (giữ làm đường dự phòng và để test hồi quy), không xóa ngay.

```ts
interface PriceContext {
  economy: EconomyRef;            // mốc thu nhập (server cấp)
  market?: MarketSnapshot;        // giá đang rao / giao dịch cùng nhóm, nếu có
  filter?: ItemFilter;            // bộ lọc nâng cao, nếu có (lấy tier)
  seller?: { stallTaxPct: number };   // để tính thực nhận
}

interface PriceQuote {
  floor: number; ceiling: number;
  suggested: number;              // giá hợp lý
  low: number; high: number;      // bán nhanh / chờ giá cao  [CHỌN: ×0,7 và ×1,4]
  currency: 'money' | 'knb';
  confidence: 'estimate' | 'measured' | 'market';   // ước lượng / đã đo / có giá thị trường
  netAfterTax?: number;
  reasons: string[];
}

quoteItem(item: Item, ctx: PriceContext): PriceQuote | null   // null = món không thuộc diện định giá
```

## 7. Nút "Đề xuất" cho người chơi

Gắn vào hộp thoại "Định giá vật phẩm" (`bazaar.ts`, id `stall-price-*`).

Luồng:
1. Người chơi bấm **Định giá** → click món → hộp thoại mở (đã có).
2. Bấm **Đề xuất** → client gọi `quoteItem` với món đang chọn.
3. Hiển thị trong hộp thoại: giá gợi ý, khoảng thấp–cao, **lý do** (ví dụ "Hút sinh lực 8% nằm trong nhóm hiếm", "Boss có 5 món, cần ~5 lần hạ"), nhãn độ tin cậy (**Ước lượng / Đã đo / Theo thị trường**), và **số thực nhận sau thuế** theo vị trí đang đứng.
4. Nút **Dùng giá này** điền vào ô nhập; người chơi sửa tùy ý rồi **Lưu giá**. Không tự lưu.

Yêu cầu:
- Tính **ở client** bằng module dùng chung, để không tốn gói tin. Server chỉ gửi mốc `EconomyRef` (nhỏ, hiếm khi đổi) khi vào map và khi cập nhật.
- Giá thị trường (sạp đang rao cùng nhóm) cần dữ liệu từ server. Nếu thêm: **một** gói `C2S` mỗi lần bấm nút, có giãn nhịp, **bắt buộc test < 30 msg/s** (AGENTS §3.8). Bản đầu có thể bỏ qua phần này (`confidence = 'estimate'`).
- Đồ không thuộc diện định giá (trắng, đồ thường): hiện giá NPC và nói rõ.
- Giao diện dùng bộ kit sẵn có; vùng bấm ≥ 44 px; không phụ thuộc hover (Web / Desktop / Mobile).
- Hiển thị nhãn độ tin cậy rõ ràng, không giả vờ chính xác khi chỉ là ước lượng.

## 8. Dùng cho bot (đã triển khai 2026-12-12)

- Bot gọi `quoteItem` **trong tiến trình tool** (`tools/bots/runner/BotNeeds.ts` → `sellPrice`), rồi gửi giá cụ thể khi bày sạp (`C2S.stallPrice`) hoặc khi rao (`C2S.tradePost`). Server chỉ kiểm giá hợp lệ như với người chơi thật.
- Nhánh `autoPrice` ở `apps/server/src/world/market.ts` được giữ để tương thích (có test), nhưng bot không dùng nữa, nên server không còn định giá hộ bot.
- Giá bán: chế độ kiếm tiền đặt mức `low` để bán nhanh, các chế độ khác đặt `suggested`. Không bao giờ dưới giá NPC. Món tăng độ hài lòng của chính bot thì không bán.
- Bot mua: chỉ mua món tăng độ hài lòng ≥ 0,004. Giá tối đa = min(`high` × 1,25, 60% tài sản). Trả được bằng KNB: nếu thiếu thì đổi ở Kỳ Trân Các (`C2S.buyKnb`, trong thành) rồi mua ở lượt kế tiếp.
- Đặc tả lớp nhu cầu: [bot-needs-spec.md](bot-needs-spec.md).

## 9. Kế hoạch đo (bắt buộc trước khi chốt số)

| Việc đo | Cách làm | Dùng cho |
|---|---|---|
| Thu nhập gốc theo giờ/nhóm cấp | bộ đếm tiền rơi + Dã Tẩu + Tống Kim trên bot, tổng hợp theo giờ | `incomePerHour` |
| Thời gian hạ & tỉ lệ thành công từng boss | ghi vào log khi boss chết / người hạ | `giờ_mỗi_lần_hạ_boss`, tỉ lệ hạ |
| Phân bố `gq` thực | đếm đồ hoàng kim rơi theo `gq` | hệ số roll |
| Xác suất tổ hợp dòng xanh | Monte Carlo gọi `rollMagicLines` | kiểm chứng `rarity.ts` |
| Giá thị trường | `marketSales` sau khi có giao dịch | `giá_thị_trường`, `w` |

## 10. Kiểm thử

- Đơn vị: `rarity.ts` khớp mô phỏng Monte Carlo trong sai số cho phép; công thức số lần hạ boss khớp phép tính tay; kẹp sàn/trần; làm tròn; chuyển KNB tại ngưỡng.
- Tính chất: giá không giảm khi món hiếm hơn; giá không vượt trần; `w = 0` khi không có mẫu.
- Hồi quy: món trước đây được `valueMarketItem` định giá vẫn nằm trong khoảng hợp lý.
- Tích hợp: nút Đề xuất điền đúng giá, không tự lưu; bot đặt giá qua đường mới; thuế khớp `city-tax`.
- Nhịp gói tin: gói giá thị trường (nếu có) giãn nhịp, kiểm `< 30 msg/s`.

## 11. Rủi ro

- Công thức giá phụ thuộc số đo chưa có; nếu đưa vào sớm sẽ cho giá sai nhưng trông có vẻ chắc chắn → bắt buộc nhãn "Ước lượng" cho đến khi đo.
- Giá quá cao khiến hoàng kim không ai mua; giá quá thấp phá giá trị săn boss. Trần giá và đo thị trường là hai chốt chặn.
- Nếu lịch boss đổi (không còn 4 lần/ngày) hoặc tỉ lệ rơi đổi, giá hoàng kim phải tự đổi theo — vì vậy công thức đọc thẳng cấu hình boss/drop, **không chép số**.
- Xấp xỉ độc lập khi ghép xác suất dòng xanh có thể lệch ở món nhiều dòng; kiểm bằng mô phỏng.
- Người chơi thật có thể coi giá đề xuất là "giá đúng"; giao diện phải nói rõ đây là gợi ý.

## 12. Thứ tự triển khai đề xuất

1. Bộ đếm đo (thu nhập, hạ boss, `gq`) + `EconomyRef` lưu DB — không đổi gameplay.
2. `rarity.ts` + test Monte Carlo (đồ xanh), công thức hoàng kim (đọc cấu hình boss).
3. `effort.ts`, `blend.ts`, `explain.ts`, `quoteItem` + test.
4. Nút **Đề xuất** cho người chơi (chỉ ước lượng, chưa có giá thị trường).
5. Bot dùng `quoteItem`; bot mua/bán bằng KNB.
6. Sau khi có giao dịch: bật lớp giá thị trường (`w > 0`) và truy vấn sạp đang rao.

## 13. Câu hỏi còn mở

1. Đáy giá là `sellPrice` (NPC mua lại) hay `price` (NPC bán)? Đề xuất `sellPrice` làm đáy cứng.
2. Khoảng thấp/cao của nút Đề xuất: ×0,7 và ×1,4 có hợp lý không?
3. Có làm truy vấn "sạp đang rao cùng nhóm" ngay từ bản đầu (cần một gói tin) hay để sau?
4. Bot có được thêm nhiễu giá không, hay mọi bot cùng một giá?
5. Trần giá 20–30 ngày thu nhập: chọn số nào?
6. Có cho người chơi thấy lý do chi tiết (số lần hạ boss, độ hiếm) hay chỉ giá và nhãn tin cậy?

## 14. Ngoài phạm vi

- Học giá tự động từ lịch sử (thuộc `market-pricing-plan.md`, chưa triển khai).
- Bảng thưởng Tống Kim 4 hạng và hạ cấp tối thiểu xuống 40 (việc riêng, cùng đợt kinh tế bot).
- Nhiệm vụ Dã Tẩu nộp vật phẩm.
- Bộ lọc nâng cao ([item-filter-spec.md](item-filter-spec.md)).
