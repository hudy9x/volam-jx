# Hướng dẫn đo số liệu cho định giá trang bị

> Dành cho người (hoặc AI) cần **lặp lại** hoặc **mở rộng** các phép đo phục vụ [item-pricing-spec.md](item-pricing-spec.md). Kết quả đã đo nằm ở mục 3.7 của tài liệu đó; script và dữ liệu thô ở [measurements/pricing-2026-12-12/](measurements/pricing-2026-12-12/).
> Mọi phép đo chạy **ngoài repo game** (script ở thư mục tạm, server riêng), **không sửa mã game, không đụng server `:2567` / DB thật**.

## 1. Quy tắc chung

1. Dùng **cổng riêng `2568`** và **bản sao DB** (`cp apps/server/data/db.json /tmp/jx-measure/db.json`). Không bao giờ trỏ vào `:2567` hay `apps/server/data/db.json`.
2. Sao chép thư mục spawn để server đo độc lập: `cp -R packages/shared/spawns /tmp/jx-measure/spawns`.
3. Mỗi phép đo ghi dữ liệu thô ra `.jsonl`, rồi một script `analyze` đọc lại. Lưu cả hai vào `docs/research/measurements/<ngày>/`.
4. Chỉ dừng tiến trình **mình đã khởi động** (lưu pid ra file lúc chạy).
5. Mọi số đo phải ghi kèm: cỡ mẫu, thời gian, nhóm cấp, điều kiện (đồ, may mắn). Mẫu ngắn chỉ có giá trị tham khảo.

## 2. Các phép đo ngoại tuyến (không cần chạy game)

Chạy từ gốc repo bằng `node --import tsx <script>`. Các script gọi **trực tiếp mã thật** nên luôn đúng với cấu hình hiện tại.

| Cần đo | Script | Gọi hàm thật | Cách đọc kết quả |
|---|---|---|---|
| Phân bố `gq` của hoàng kim theo may mắn | `m_gold.mts` | `createGold`, `luckFactor` | `P(gq=k)` theo may mắn 5 / 8 / 10; boss mặc định may mắn 5 + `luckBonus` 3 = 8 |
| Số món hoàng kim mỗi lần hạ boss | `m_gold.mts` | `rollGoldenBossItemWithRates`, `resolveDropProfile` | ≈ `dropRolls × goldRatePct` món/lần |
| Kích thước pool hoàng kim của 44 boss | `m_pool.mts` | `ITEMS`, `GOLD_SUITES` | lọc id không tồn tại (`gold-5`) và dùng pool theo môn phái khi `goldDrops` rỗng |
| Xác suất tổ hợp dòng đồ xanh | `m_green.mts` | `rollMagicLines` | sửa danh sách điều kiện trong `m_green.mts`; 300.000 mẫu cho sai số khoảng 0,1% |
| Tiền rơi mỗi lần hạ quái | `m_money.mts` | `rollMoneyWithProfile`, `resolveDropProfile` | kỳ vọng ≈ 2 × cấp ở profile `normal` |

Lưu ý:
- Script import bằng **đường dẫn tuyệt đối tới file `.ts`** của `packages/shared`. Nếu import `MapRoom` phải dùng đuôi `.js` (xem mục 5), nếu không sẽ tạo bản module thứ hai.
- Muốn đo điều kiện khác (ví dụ vũ khí cấp khác, ngũ hành khác): đổi tham số `id` món, `series`, `luck` ở đầu `m_green.mts`. Dòng ẩn gắn với **đúng một ngũ hành** (băng sát/giảm choáng: Thủy; giảm độc: Thổ; giảm làm chậm: Hỏa), nên phải thử đúng ngũ hành.

## 3. Đo thu nhập thật của bot

Mục đích: tiền và EXP bot kiếm được mỗi giờ khi luyện công, theo nhóm cấp.

1. Chuẩn bị server riêng:
   ```bash
   cd apps/server
   PORT=2568 DB_PATH=/tmp/jx-measure/db.json SPAWNS_DIR=/tmp/jx-measure/spawns AUTH_SECRET=measure DEV_TOOLS=1 \
     node --import tsx src/index.ts &
   ```
2. Tạo kịch bản đo trong thư mục riêng (`BOTS_DIR`), dựa trên `tools/bots/data/hanh-trinh-1-200.json`, đổi:
   - `server` → `http://localhost:2568`
   - `bots.usernames` → danh sách bot cần đo (5 bot mỗi nhóm cấp là đủ cho bản tham khảo)
   - Tắt các nguồn thu/chi khác để đo sạch: `activities.{chat,sell,tongkim,autoTeamUp,socialLifecycle} = false`, `auto.{autoDaTau,autoSatThu,autoVuotAi,autoSellBlue,autoJunk,autoBuyPotion} = false`
   - Mẫu hoàn chỉnh: [do-thu-nhap.json](measurements/pricing-2026-12-12/do-thu-nhap.json)
3. Chạy bot: `BOTS_DIR=/tmp/jx-measure/bots node --import tsx tools/bots/run.ts do-thu-nhap --server http://localhost:2568`
4. Lấy mẫu mỗi 20 giây từ `GET /api/dev/bots/report` (`sampler.py`), ít nhất 10 phút.
5. Phân tích bằng `analyze.py`: chỉ cộng các khoảng liên tiếp bot ở trạng thái `grind` **cùng bản đồ**, bỏ khoảng cách mẫu > 60 giây.

Điều cần nhớ khi đọc kết quả:
- Bot cấp cao trong DB giữ hàng chục đến hàng trăm triệu lượng (do thưởng Tống Kim). **Chỉ dùng chênh lệch tiền theo thời gian**, không dùng số dư.
- Bot có thể chết hoặc rời sang Tống Kim; bỏ qua khoảng đó (script đã lọc theo `activityKind`).
- Muốn đo chi phí thuốc: bật lại `autoBuyPotion` và đo tiền chi riêng (chưa làm).

## 4. Đo thời gian hạ boss

Mục đích: thời gian một nhóm hạ một boss, và tỉ lệ thành công, theo cấp nhóm.

### 4.1 Hook phía server (không sửa mã game)

Dùng `measure-server.mts` thay cho `src/index.ts`. Nó import server rồi cứ mỗi giây ghi HP của mọi boss hoàng kim và số người sống gần (≤ 900 px) vào `/tmp/jx-measure/boss-samples.jsonl`:

```bash
cd apps/server
PORT=2568 DB_PATH=/tmp/jx-measure/db.json SPAWNS_DIR=/tmp/jx-measure/spawns AUTH_SECRET=measure DEV_TOOLS=1 \
  node --import tsx /tmp/jx-measure/measure-server.mts &
```

### 4.2 Chọn bot theo cấp

- DB thật chỉ có bot cấp thấp (1–79) hoặc rất cao (120+); **không có bot cấp 80–119**. Phải tạo.
- Tạo bằng `POST /api/dev/bots/configure` với mẫu `level: [70, 90]` (dải hợp lệ: 1–1, 1–9, 40–69, 70–90, 110–150, 150–200), đồ `green`, `tiers: false`.
  - **Bắt buộc `tiers: false`**. Nếu `true`, bot học bí kíp 90/120/150 và bị đẩy lên **cấp 150**.
- Bot mới ở trạng thái `pending`; cấp thật chỉ được áp dụng **khi bot đăng nhập lần đầu**. Phải chạy bot một lần (khoảng 50 giây) rồi dừng, đợi DB lưu (debounce 300 ms), đọc lại `progress.level` trong DB.
- Chọn 20 bot cấp mong muốn, chia 4 nhóm × 5 bot, rải đều cấp để các nhóm tương đương.
- Dừng server (`kill -INT`), sửa `mapId/x/y` của bot trong bản sao DB để đặt họ cạnh boss (`x - 150 - j×20`, `y + 60×j`), rồi khởi động lại server.

### 4.3 Bật boss và chạy

1. Khởi động server (4.1), rồi bot (kịch bản dựa trên `san-boss.json`, `autoMap=false`, `autoPriority=boss`, tắt mua thuốc/nhặt/bán).
2. Sau khoảng 25 giây (bot đã vào), gọi:
   ```
   POST /api/dev/bosses/reload   (body = cấu hình boss, settings.spawnMode='continuous', continuousRespawnSec=60, chỉ bật vài boss)
   ```
   Lệnh này chỉ đổi cấu hình **trong bộ nhớ** của server đo, không ghi file.
3. Chạy ít nhất 10 phút, rồi `analyze_boss.py`.

### 4.4 Cách đọc

- "Đời" = một lần boss xuất hiện. Thời gian hạ = từ lần đầu HP < tối đa đến khi HP = 0. Mẫu 1 giây nên sai số ±1–2 giây với thời gian ngắn.
- `nearAlive` là số người **sống** trong 900 px; dùng để biết nhóm thực sự đánh bao nhiêu người.
- Boss không bị đánh trong cả lượt (`chưa bị đánh`) nghĩa là không bot nào tới; cần kiểm tra bot có chết vì quái thường trên bản đồ không.
- Nhiều lần hạ cùng boss cho phân bố; một lần thì chỉ là một mẫu.

### 4.5 Điều đã biết làm hỏng phép đo

| Lỗi | Dấu hiệu | Cách tránh |
|---|---|---|
| Hook dùng module khác với server | `boss-samples.jsonl` không được tạo | import `MapRoom` bằng `.js`, không `.ts` |
| `tiers: true` ở mẫu cấp thấp | bot lên cấp 150 sau khi đăng nhập | đặt `tiers: false` |
| Tên nhân vật trong DB khác `roster.ts` | `configure` trả 409 "Tên hoặc tài khoản … đã được sử dụng" | sửa tên trong **bản sao** DB cho khớp `BOT_ROSTER` (không sửa DB thật) |
| Bot chết rồi hồi sinh về thành, không quay lại | số bot gần boss giảm dần | chấp nhận làm ghi chú, hoặc đo ngắn hơn / dùng nhóm mạnh hơn |
| `GET /api/dev/bots/report` chỉ có bot online | nhóm không có dữ liệu | đảm bảo bot đã đăng nhập |
| Boss không xuất hiện | không có mẫu | đã gọi `bosses/reload` chưa; boss có `enabled` không |

## 5. Việc đo còn lại (chưa làm)

| Việc | Dùng cho | Gợi ý cách đo |
|---|---|---|
| Tách độ khó boss khỏi sức mạnh nhóm | `giờ_mỗi_lần_hạ_boss` | cùng **một nhóm bot cố định** đánh lần lượt từng boss, mỗi boss một lượt |
| Tỉ lệ hạ thành công theo nhóm cấp | tỉ lệ hạ trong công thức | lặp phép đo 4.3 nhiều lần, ghi số lần thất bại |
| Tỉ lệ rơi đồ xanh mỗi giờ luyện công | `giờ_để_có_một_món_xanh` | trong phép đo thu nhập, bật `autoPickup` và đếm số món xanh nhặt được |
| Chi phí thuốc mỗi giờ | thu nhập ròng | bật `autoBuyPotion`, đo tiền chi |
| Thu nhập thật của người chơi (không phải bot) | mốc `EconomyRef` | cần bộ đếm ở server (xem spec mục 5), chưa có |
| Giá thị trường thật | lớp giá thị trường | chờ có dữ liệu `marketSales` |

## 6. Tệp trong thư mục dữ liệu đo

`docs/research/measurements/pricing-2026-12-12/`:

| Tệp | Nội dung |
|---|---|
| `m_gold.mts`, `m_pool.mts`, `m_green.mts`, `m_money.mts` | phép đo ngoại tuyến (mục 2) |
| `sample.py`, `sampler.py`, `analyze.py`, `samples.jsonl`, `do-thu-nhap.json` | đo thu nhập (mục 3) |
| `measure-server.mts`, `analyze_boss.py`, `boss-samples.jsonl`, `groups.json`, `do-boss.json` | đo boss, bot cấp 150–200 (mục 4) |
| `boss-lv78-90/` | đo boss với bot cấp 78–90: dữ liệu, nhóm bot, kịch bản, mẫu bot |

Script có đường dẫn `/tmp/jx-measure/...` và `/Users/hudy/ws/jx-system-online/...` được viết cứng; khi chạy trên máy khác phải sửa lại hai đường dẫn đó.
