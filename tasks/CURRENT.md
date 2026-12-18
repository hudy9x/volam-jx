## 2026-12-19 · Cập nhật trọng số & Cổng thuộc tính 3★ / 4★ / 5★ cho Giám định trang bị

- **Thay đổi:**
  - `packages/shared/src/items/appraisal-config.ts`: thêm `SlotTierGates` & `APPRAISAL_CONFIG.slotGates`; hạ trọng số nhóm giảm hiệu ứng (`22 → 10` phòng cụ/trang sức, `6 → 2` vũ khí), hạ `fasthitrecover_v` Áo (`34 → 24`), `fastwalkrun_p` Giày (`42 → 26`), `lifereplenish_v` (`14 → 8`), `manareplenish_v` (`6 → 4`), tăng nhóm kháng (`physicsres_p` `24–28 → 30–36`, kháng ngũ hành `20–22 → 22–24`, `allres_p` `45 → 50`); hạ `kPos.hidden3` (`0.6 → 0.25`), `seriesBonus` (`12 → 6`) và đổi `requireSeriesForExtreme = false`.
  - `packages/shared/src/items/appraisal.ts`: thêm `evaluateDefenseSlotTier()` áp dụng cổng thuộc tính bắt buộc 3★ / 4★ / 5★ cho phòng cụ & trang sức (dòng ẩn ở 4★/5★ bắt buộc nằm trong 4 dòng đầu `pos <= 3`, bỏ `REDUCE_ATTRS` khỏi điều kiện thưởng combo `+15%` của Áo/Giày/Dây chuyền, giữ nhánh bù hợp lệ cho hệ Kim/Mộc và Nhẫn/Ngọc bội Hỏa, giữ nguyên kẹp 1★ cho Giày thiếu tốc chạy `< 20%`).
  - `tools/equip-appraisal.html` & `docs/giam-dinh-trang-bi.md`: đồng bộ trọng số, cổng thuộc tính, giá trị reset mặc định và tài liệu chuẩn.
  - `tests/{equip-appraisal,sell-all-bag,auto-scavenge-and-potions,bot-stash,item-filter}.test.ts`: cập nhật fixture và bổ sung kiểm chứng 3 case thực tế (Dây chuyền thiếu `allres_p`, Áo Phục hồi 40 thiếu kháng, Giày tốc chạy 24%), Đai lưng làm chậm 40% + PTVL 4% đều ra 2 sao, kiểm chứng đủ bậc 3★/4★/5★, vị trí dòng 6 (`pos = 5`) và nhánh bù.
- **Kiểm chứng:** `tests/{equip-appraisal,sell-all-bag,auto-scavenge-and-potions,bot-stash,bot-needs,item-filter}.test.ts` (**45/45 pass**), `npm run test:market` (**19/19 pass**), `npx tsc -p packages/shared && npx tsc -p apps/server && npx tsc -p apps/client` (**0 lỗi**, lưu ý `npm run typecheck` gốc đang vướng `tools/map-creator` đã xóa trước đó ngoài phạm vi), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-18 · Style khung chat theo `volam-3005`, hệ thống 2 màu Đỏ/Vàng & rút gọn log EXP

- **Thay đổi:**
  - `apps/client/tools/gen-chat-ui.ts`: trích xuất 13 sprite khung chat từ `volam-3005/Client/data/` (`jxck.pak`, `jxcuukiem.pak`, `update03.pak`) sang `apps/client/public/assets/ui/chat/*.webp` và cập nhật `manifest.json`.
  - `apps/client/src/ui/hud/chat.{ts,css}`: đưa cột thanh cuộn & nút điều khiển (`scroll-top/shadow/mid/thumb/up/down/bottom`) sang bên trái, chuyển thanh tab kênh xuống dưới dùng `tab.webp`, gắn icon đầu dòng theo kênh, ẩn giờ (`hh:mm`, giữ qua tooltip), giữ nguyên nút thả cảm xúc (`☺+`) & reaction chips; kênh Hệ thống chỉ dùng 2 màu Đỏ (mặc định) + Vàng (highlight).
  - `apps/server/src/world/progress.ts`: trong `shareKillExp()`, quái thường & Boss Xanh chỉ ghi `Đạt được +X điểm kinh nghiệm.` (không kèm tên quái/boss), giữ đầy đủ tên với Boss Hoàng Kim.
- **Kiểm chứng:** `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**), `tests/{server-event,golden-boss-exp,team-map-transfer}.test.ts` (**14/14 pass**). Đã commit trên `main`, chưa push.

## 2026-12-18 · Bot UI: click tên nhân vật xem & sao chép tài khoản / mật khẩu (Chọn nhân vật & Báo cáo Realtime)

- **Thay đổi:**
  - `packages/shared/src/bots/index.ts`, `apps/server/src/account/db.ts`, `apps/server/src/dev/botAdmin.ts`: thêm `UserRecord.botPassword` (lưu khi tạo tài khoản bot mới) và trường `password?` trên `BotInfo` / `BotReportEntry` (ưu tiên `user.botPassword`, fallback `char.bot?.setup.password`).
  - `tools/bots/ui/BotCredentialModal.ts` & `tools/bots/ui/botPanel.css`: tạo dialog dùng chung hiển thị `Tên tài khoản (Account)` và `Mật khẩu (Password)` dạng `readonly` monospace kèm nút **Sao chép** từng trường, xử lý `Esc` độc lập không đóng nhầm dialog Báo cáo phía dưới, và trạng thái riêng cho bot chưa khởi tạo.
  - `tools/bots/ui/BotPanel.ts` & `tools/bots/ui/BotReport.ts`: biến tên nhân vật thành nút bấm `.bp-char-link` (`data-cred-user`) ở cả section **1. Chọn nhân vật** và dialog **Báo cáo tiến trình Realtime** để mở `BotCredentialModal`.
  - `tests/bot-credentials.test.ts`: bổ sung 2 unit test kiểm chứng `buildBotReportEntry` trả về `password` và kiểm tra tích hợp `BotPanel` / `BotReport` / `BotCredentialModal`.
- **Kiểm chứng:** `node --import tsx --test tests/bot-credentials.test.ts` (**2/2 pass**), `esbuild tools/bots/ui/main.ts --bundle` (**thành công**), `npm run typecheck` (**0 lỗi**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-18 · Tối ưu đồng bộ Hành trang (`S2C.inventoryDelta`), tách `sendSkills()` & giữ tooltip khi hover

- **Thay đổi:**
  - `packages/shared/src/protocol.ts`: thêm `S2C.inventoryDelta`, `InventoryDeltaMsg` (`slots`, `money`, `knb`, `pickedUp`) và `applyInventoryDelta()` (giữ nguyên tham chiếu `bag` khi chỉ đổi tiền).
  - `apps/server/src/world/World.ts` & `apps/server/src/net/MapRoom.ts`: thêm `captureBagKeys()` / `diffBagDelta()`, tách `sendSkills()` khỏi `sendInventory()` (chỉ gửi khi vào phòng, `C2S.equip`/`C2S.unequip` hoặc GM sửa nhân vật), bật gửi `S2C.inventoryDelta` cho nhặt tiền/đồ (`updatePickup`, `C2S.pickup`), uống thuốc (`C2S.use`), bán đồ (`C2S.sell`), vứt đồ (`C2S.discard`), di chuyển ô (`C2S.bagMove`) và fallback full snapshot nếu đổi > 16 ô.
  - `apps/client/src/net/room.ts`, `tools/bots/runner/{BotClient,legacy}.ts`: lắng nghe `S2C.inventoryDelta` qua `applyInventoryDelta()`.
  - `apps/client/src/ui/windows/{inventory,stash}.ts`: `InventoryWindow.renderBag()` bỏ qua vẽ lại lưới khi cửa sổ đóng hoặc chữ ký trang hiện tại không đổi (`pageSignature`), giữ nguyên tooltip trên món `.bag-item:hover` còn trên trang (cả Hành trang và Rương chứa đồ).
  - `tests/server-perf-hotpaths.test.ts`: bổ sung unit test cho `applyInventoryDelta`, `captureBagKeys` và `diffBagDelta`.
- **Kiểm chứng:** `tests/{server-perf-hotpaths,bot-stash,equip-appraisal}.test.ts` (**13/13 pass**), `npm run test:market` (**19/19 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-18 · Bổ sung chức năng Gọi Boss Xanh / Sát Thủ cho Lệnh bài GM

- **Thay đổi:**
  - `packages/shared/src/items/token.ts` & `packages/shared/src/protocol.ts`: thêm `TokenOp = 'spawnBlueBoss'`, `TOKEN_BLUE_BOSS_LEVELS` (`10, 20, ..., 100`), `TokenBlueBossSpec` (`kind: 'blue' | 'satthu'`, `level`, `element: Element | 'random'`, `count`), giới hạn `blueBossDefaultCount = 5`, `blueBossMaxCount = 20`, `blueBossMapCap = 40`, và trường `boss?` trên `TokenMsg`.
  - `apps/server/src/world/{entity,token}.ts`, `apps/server/src/world/systems/combat.ts`, `apps/server/src/net/MapRoom.ts`: thêm `Sim.gmSummoned`, `spawnGmBlueBosses()` gọi Boss Xanh hoặc Boss Sát Thủ xung quanh nhân vật ở bãi luyện công ngoài thành (tính chỉ số theo cấp `10..100`, snap `nearestWalkable`, chặn vùng an toàn & Đảo Tẩy Tủy, không gắn `activityTag`, chết vẫn chia EXP và rơi đồ qua `kill()`).
  - `apps/client/src/ui/windows/token.ts`: thêm mục **Gọi Boss Xanh / Sát Thủ** và form `blueBossSpawner()` cho phép chọn loại boss (`Boss Xanh` / `Boss Sát Thủ`), cấp (`10..100`), hệ ngũ hành (`Kim..Thổ` + `Ngẫu nhiên`) và số lượng (mặc định `5`, nút chọn nhanh `1/3/5/10/20`).
  - `tests/token-blue-boss.test.ts`: bổ sung 4 unit test kiểm chứng gọi Boss Xanh, Boss Sát Thủ, chặn vùng an toàn / Đảo Tẩy Tủy, kẹp trần số lượng và tích hợp `combat.ts` / `TokenWindow`.
- **Kiểm chứng:** `tests/{token-blue-boss,token,sell-all-bag,server-event}.test.ts` (**25/25 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-18 · Nút Bán hết (dialog 5 chế độ theo Giám định) & đổi tên Lệnh bài tân thủ → Lệnh bài GM

- **Thay đổi:**
  - `packages/shared/src/items/{sellAll,index}.ts`: thêm `SELL_ALL_OPTIONS`, `SellAllMode` (`all | star4 | star3 | star2 | star1`) và `collectSellAllIndices()` dùng `appraiseEquip()` xác định số sao (đồ trắng mặc định `1 sao`, Hoàng Kim/Tím/Bạch Kim `5 sao`, thuốc/bí kíp/ngựa trả `null`), luôn giữ lại `TOWN_PORTAL_ID` (Thổ Địa Phù) và `TOKEN_ITEM_ID` (Lệnh bài GM).
  - `apps/client/src/ui/windows/inventory.{ts,css}`: thêm nút **Bán hết** (`#bag-sell-all`, cạnh nút **Giám định**) và dialog `#bag-sell-all-dlg` hiển thị 5 tùy chọn kèm số lượng món + lượng thu về, xác nhận nội tuyến (không dùng `window.confirm()`) và gửi đúng 1 gói `C2S.sell` batch qua `sellBatch()`.
  - Đổi tên **Lệnh bài tân thủ** → **Lệnh bài GM** ở `packages/shared/src/items/books.ts` (`TOKEN_ITEM.name`), `packages/shared/src/events/serverEvent.ts`, `apps/client/src/ui/windows/{token,forge,inventory}.ts`, `apps/server/src/{world/token,world/inventory,net/MapRoom}.ts`, `tests/{token,server-event}.test.ts`.
  - `tests/sell-all-bag.test.ts`: bổ sung 5 unit test kiểm chứng `collectSellAllIndices`, `sellItems` batch >35 món và kiểm tra tĩnh `InventoryWindow`.
- **Kiểm chứng:** `tests/{sell-all-bag,token,equip-appraisal,server-event}.test.ts` (**24/24 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-18 · Chia nhỏ 82 bí kíp võ công 90 / 120 / 150 theo kỹ năng, môn phái & tuyến hệ (3 icon Phương án A)

- **Thay đổi:**
  - `apps/client/public/assets/items/{book_120_stunt,book_150_miji}.webp` & `apps/client/tools/gen-gold.ts`: trích xuất icon cấp 120 (`\spr\item\task\stunt.spr`, xanh dương) và cấp 150 (`\spr\item\questkey\taskobj090.spr`, đỏ thẫm), giữ nguyên cấp 90 (`items/obj_item_lection`, vàng cam).
  - `packages/shared/src/items/books.ts` & `packages/shared/src/items/describe.ts`: định nghĩa `SKILL_BOOK_SPECS` / `SKILL_BOOK_ITEMS` (`82` bí kíp `book-${tier}-${skillId}` khớp 100% `learnTiers()` của 13 môn phái, giữ `MASTER_BOOK_ITEMS` & `LEGACY_LEARN_BOOK_ITEMS` tương thích ngược), hiển thị tooltip `Phái:`, `Hệ:` (bỏ qua ở cấp 120 chỉ có 1 chiêu) và `Kỹ năng:`.
  - `apps/server/src/world/progress.ts`, `packages/shared/src/activities/phonglangdo.ts`, `packages/shared/src/items/shops.ts`, `apps/client/src/ui/windows/shop.ts`, `tools/bots/runner/BotProgression.ts`: `useBook()` kiểm tra đúng môn phái và học đúng `skillId`; Mạc Bắc Thảo Nguyên (`341`) rơi đủ `SKILL_BOOK_IDS` + Đại thành; Kỳ Trân Các lọc bí kíp theo môn phái đang vào (khi đã vào phái) kèm nhãn `Phái · Hệ · Kỹ năng`; Bot tự mua/dùng đúng bí kíp theo kỹ năng còn thiếu.
  - `tests/{skill-books,activities,starter-village-and-progression,auto-scavenge-and-potions}.test.ts`: bổ sung & cập nhật unit test.
- **Kiểm chứng:** `tests/{skill-books,drop-config,starter-village-and-progression,auto-scavenge-and-potions,token}.test.ts` (**61/61 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-18 · Tăng độ hiếm Thủy Tinh & Tinh Hồng, giới hạn Bí kíp ở Mạc Bắc Thảo Nguyên và chuẩn hóa dùng Trang Bị Lệnh

- **Thay đổi:**
  - `packages/shared/src/items/taytuy.ts`, `packages/shared/src/activities/datau.ts`, `apps/server/src/world/activities.ts`, `apps/server/src/world/systems/drops.ts`: thêm `TAYTUY_DROP_RATES` giảm độ rơi 3 Thủy Tinh (Lam/Tử/Lục) & Tinh Hồng Bảo Thạch (`blueBoss: 0.01`, `goldenBoss: 0.15` tung 1 lần độc lập, `satThu: 0.05`, `daTau: 0.03`), đồng thời giảm thưởng mốc Dã Tẩu chu kỳ `50 / 70 / 100` xuống `0+1 / 1+1 / 1+2`.
  - `packages/shared/src/bosses/{types,index}.ts`, `packages/shared/src/items/shops.ts`, `apps/server/src/world/{activities,vanloc}.ts`, `apps/client/src/ui/windows/vanloc.ts`: loại bỏ toàn bộ lệnh/thạch theo bậc (`vanloc-*`, `huyenvien-*`, `kimo-*`, `xichlan-*`, `minhphuong-*`, `danglong-*`, `tinhsuong-*`), `book-*` và `TAYTUY_STONE_IDS` khỏi `GOLDEN_BOSS_SPECIAL_ITEMS` (chỉ giữ 3 bình thuốc quý); Quân Nhu Quan (`tongkim`) và Vượt Ải chỉ còn `Trang Bị Lệnh` & `Trang Bị Thạch`; `handleVanLoc` và `VanLocWindow` giữ tương thích ngược cho vật phẩm cũ nếu còn trong túi.
  - `packages/shared/src/activities/phonglangdo.ts` & `apps/server/src/world/systems/drops.ts`: tách `PLD_DOCK_BONUS` (336) và `PLD_BOAT_BONUS` (337–339); **Bí kíp võ công (`book-*`)** chỉ rơi ở Mạc Bắc Thảo Nguyên (`341`, `specialRatePct: { 0: 1.5, 1: 8, 2: 20 }`); **`Trang Bị Lệnh`** tăng độ khó và chỉ rơi 1 lần độc lập ở Mạc Bắc Thảo Nguyên (`{ 0: 0.3, 1: 5, 2: 25 }%`) hoặc Thuyền Phong Lăng Độ (`{ 0: 0.2, 1: 4, 2: 20 }%`); `dropLoot()` lọc bảo vệ theo map.
  - `tests/{drop-config,tay-tuy-dao,vanloc,huyenvien-kimo,high-gold-tiers,activities}.test.ts`: cập nhật kiểm chứng quy tắc mới.
- **Kiểm chứng:** `tests/{drop-config,tay-tuy-dao,vanloc,huyenvien-kimo,high-gold-tiers,tremble-crystal}.test.ts` (**47/47 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-18 · Cộng dồn hiển thị sát thương lên quái (`180 ms`), màu đỏ/da cam & bỏ bold

- **Thay đổi:**
  - `apps/server/src/world/World.ts`: thêm `coalesceHitEvents()` gộp các sự kiện `hit` cùng `(id, crit/dot/thường)` trong cùng tick ở `World.takeEvents()`.
  - `apps/client/src/game/fx/Effects.ts`: cộng dồn sát thương trong cửa sổ `DMG_AGG_WINDOW_MS = 180` (xả ngay khi `die`), chỉ hiển thị điểm sát thương lên quái (`view.state.kind === 'monster'`, không hiển thị trên người chơi kể cả khi PK), đổi màu sát thương thường sang đỏ (`#dc352e`), chí mạng & `'Chí tử!'` sang màu da cam (`#ff8c1a`), và bỏ `bold` cho cả BitmapFont lẫn `Phaser.Text`.
  - `tests/damage-aggregation.test.cjs`: bổ sung 4 unit test cho `coalesceHitEvents()`, `resolveDamageColor()`, cộng dồn `180 ms` + flush khi `die`, và chặn hiển thị sát thương trên `player`.
- **Kiểm chứng:** `node --import tsx --test tests/damage-aggregation.test.cjs` (**4/4 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-18 · Tối ưu Phần A (chia batch `db.flush()`, rải đều AOI) & cài đặt `uWebSockets` tùy chọn (`dev:uws`)

- **Thay đổi:**
  - `apps/server/src/account/db.ts`: chia batch `flush()` tự động tối đa `12` nhân vật/lần (`AUTO_FLUSH_MAX_CHARS = 12`, xả tiếp sau `400 ms` khi còn dirty), giữ `db.flush()` tường minh xả toàn bộ như cũ.
  - `apps/server/src/world/systems/aoi.ts` & `apps/server/src/net/MapRoom.ts`: thêm `AOI_STAGGER_BUCKETS = 4` chia đều force-sync mỗi tick `50 ms` thay vì dồn 1 tick; giãn chu kỳ save định kỳ sang `30s` và rải tối đa `8` nhân vật/giây qua `dirtySims`.
  - `tests/server-perf-hotpaths.test.ts`: bổ sung test cho `AoiManager.syncAll` theo bucket.
  - `apps/server/package.json`, `package.json`, `package-lock.json`, `apps/server/src/{env,index,dev/botAdmin}.ts`: cài `@colyseus/uwebsockets-transport@^0.18.6` + `uwebsockets-express@^2.0.4`, giữ mặc định `TRANSPORT=ws` (`npm run dev`), thêm `npm run dev:uws` / `start:uws` (`TRANSPORT=uws` kèm fallback về `ws`), log hướng dẫn chuyển mode khi khởi động và phòng thủ IP loopback trong `botAdmin.ts`.
- **Kiểm chứng:**
  - Đo A/B 120 bot trên `:2568` (`PERF=1`): `db flush` giảm từ `17.41–35.73 ms` xuống **`2.41–2.89 ms`**, `eventLoopDelay max` giảm từ `42.07–60.29 ms` xuống **`14.80–20.30 ms`**, map `319` (`99–111` người) `tick p99` giảm còn **`5.34–7.12 ms`**.
  - Kiểm tra cả `ws` và `TRANSPORT=uws` trên `:2568` (`/api/health`, `/api/maps`, `/api/dev/bots` trả `200`, 3 bot kết nối qua `uWebSockets`), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-18 · Nâng cấp UX Rương chứa đồ (nút Cất nhanh, dialog Gửi/Rút Ngân lượng & KNB, mở thẳng từ NPC)

- **Thay đổi:**
  - `apps/client/src/state/stash.ts`: bổ sung `stashQuickMode`, `stashActivePage`, `bagActivePage` để đồng bộ chế độ cất/lấy nhanh và trang đang mở giữa `StashWindow` và `InventoryWindow`.
  - `apps/client/src/ui/windows/stash.{ts,css}`: bỏ chữ `"Dùng chung tài khoản"`, đổi `"Kim nguyên bảo"` → `"KNB"`, thêm nút **Cất** (`#stash-quick`, đổi con trỏ `var(--cur-pick, pointer)`), bỏ khối input/nút Gửi·Rút/Ngân lượng·KNB cố định bên dưới và biến 2 ô hiển thị số dư Ngân lượng & KNB thành nút mở dialog `#stash-bank-dlg` (`Gửi / Rút`).
  - `apps/client/src/ui/windows/inventory.{ts,css}`: khi bật **Cất**, hover lên vật phẩm trong Hành trang hoặc Rương chứa đồ sẽ highlight trước vị trí đặt ở trang đích đang mở (`updateGridDropPreview`), click để cất/lấy ngay sang trang đang mở và báo `"Không cất được vì hiện tại không có chỗ trống."` nếu trang đó không đủ ô; khóa chiều rộng `.bag-header-row` + rút gọn nhãn `#bag-mode-hint` (`Rao bán`, `Tách đồ`, `Vứt đồ`, `Bán đồ`, `Định giá`) để không xô lệch layout; đổi `"Kim nguyên bảo"` → `"KNB"` và xóa nút dev `+100 vạn` (`#bag-dev-money`).
  - `apps/client/src/game/WorldScene.ts`: click NPC `Rương chứa đồ` (`npc.action === 'stash'`) mở thẳng Rương chứa đồ (kèm Hành trang) không qua hộp thoại trung gian.
- **Kiểm chứng:** `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `node --import tsx --test tests/bot-stash.test.ts` (**4/4 pass**), `git diff --check` (**0 lỗi**). Đã commit trên `main` (`3602269`), chưa push.

## 2026-12-18 · Sửa `rollMagicLines()` về cơ chế quay tuần tự từng dòng theo `LUCK.range` (hết ép `allskill_v` trên nhẫn)

- **Nguyên nhân:** Sau khi tắt `staminamax_v` và `staminareplenish_v`, Nhẫn chỉ còn 3 prefix (`lifemax_v`, `manamax_v`, `allskill_v`), Dây chuyền chỉ còn 3 prefix (`lifemax_v`, `manamax_v`, `allres_p`). Việc `rollMagicLines()` đếm trước `hits` rồi tự co `limit` theo `maxW` còn lại khiến dòng thứ 5 ép trúng 100% thuộc tính hiếm còn sót (`allskill_v` trọng số `1/1.000.000` trên nhẫn, `allres_p` trên dây chuyền).
- **Thay đổi:**
  - `packages/shared/src/formulas/drops.ts`: bỏ vòng đếm `hits` và co `limit`; quay tuần tự từng dòng `pos = 0..5` với `threshold = Math.floor(rng() * LUCK.range) / f` trên các thuộc tính chưa dùng (`!used.has(r.attr)`), trượt thì `break` ngay.
  - `tools/equip-appraisal.html`: đồng bộ hàm `rollMagicLines()` cùng logic tuần tự 1 vòng lặp.
  - `tests/drop-config.test.ts`: bổ sung test hồi quy kiểm chứng `ring-0-10` (`luck = 5, 20, 50`) và `amulet-0-10` (`luck = 20`) không còn bị ép ra `allskill_v` / `allres_p`.
- **Kiểm chứng:** `node --import tsx --test tests/drop-config.test.ts tests/disabled-magic-attrs.test.ts tests/tremble-crystal.test.ts tests/equip-appraisal.test.ts` (**27/27 pass**), `npm run test:market` (**19/19 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-18 · Nối Giám định (`appraiseEquip`) & rút rương bày bán (`C2S.stashToBag`) vào vòng lặp kinh tế Bot

- **Thay đổi:**
  - `packages/shared/src/bots/needs/index.ts`: tích hợp `appraiseEquip()` vào `evaluateNeeds()` (`APPRAISAL_NEED_BONUS`: `+0.03` Khá / `+0.08` Xịn / `+0.13` Tuyệt / `+0.18` Cực) bên cạnh logic kích dòng ẩn Ngũ hành (`activeHidden`) và ưu tiên vũ khí Thủy giai đoạn luyện công.
  - `tools/bots/runner/BotStallMarket.ts` & `BotClient.ts`:
    - Bày bán (`pickNeededItemsToSell` / `pickItemsToSell`): chỉ đưa đồ xanh đạt Giám định từ **Xịn (`good`)** trở lên lên sạp (giữ ngoại lệ trang sức Dã Tẩu cho `forceStallSeller`).
    - Thu mua sạp (`pickNeededFromStall` / `pickLegacyFromStall`): khi ô trang bị đã có đồ xanh trở lên, chỉ mua đồ xanh từ **Xịn (`good`)** trở lên phù hợp Ngũ hành (`gainOf`), cộng thêm tiebreaker theo điểm Giám định.
    - Rút rương bày bán (`SellPhase = 'withdraw_stash'`): tự động rút đồ tốt từ `stash` ra 2 trang đầu hành trang (`page 0..1`, `C2S.stashToBag`) giãn nhịp `ACTION_INTERVAL_MS = 1600 ms` trước khi định giá và mở sạp.
  - `tests/bot-stash.test.ts` & `tests/bot-needs.test.ts`: bổ sung unit test cho `upgradeGain` theo Giám định + Ngũ hành, bày bán đồ `>= Xịn`, rút rương ra 2 trang đầu và thu mua đồ `>= Xịn`.
- **Kiểm chứng:** `node --import tsx --test tests/bot-stash.test.ts tests/bot-needs.test.ts tests/bot-gear-awareness.test.ts tests/equip-appraisal.test.ts tests/auto-scavenge-and-potions.test.ts` (**41/41 pass**), `npm run test:market` (**19/19 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-18 · Bot tự cất vật phẩm giá trị vào rương tài khoản (`BotStashManager`)

- **Thay đổi:**
  - `tools/bots/runner/BotStash.ts`: thêm `isBotStashCandidate()` và `BotStashManager` (giãn nhịp `BOT_STASH_GAP_MS = 350 ms`, chống spam thử lại `30s`) tự động cất vật phẩm giá trị (Hoàng Kim/Tím/Bạch Kim, đồ xanh đạt Giám định từ **Xịn** trở lên, ngựa dư, đá Tẩy Tủy/Thủy Tinh, lệnh bài/đá đổi Hoàng Kim, bí kíp) vào rương khi bot đứng trong thành, còn sống và không mở sạp; bỏ qua thuốc, Thổ Địa Phù, Lệnh bài tân thủ, đồ Dã Tẩu đang cần, đồ đang giữ để mặc (`BotNeeds.keepForSelf`), và chỉ cất khi túi đạt `>= 75%` nếu bot có bật bày sạp.
  - `tools/bots/runner/BotClient.ts`: lắng nghe `S2C.stash`, gửi `C2S.bagToStash` qua `BotStashManager.update()` trong `updateProgression()` và reset khi đổi map/ngắt kết nối.
  - `tests/bot-stash.test.ts`: bổ sung unit test kiểm chứng phân loại vật phẩm, điều kiện thành/sạp/rương đầy và giới hạn tốc độ gửi (`<= 6` gói trong `2s`, xa dưới ngưỡng `30 msg/s`).
- **Kiểm chứng:** `node --import tsx --test tests/bot-stash.test.ts tests/equip-appraisal.test.ts tests/auto-scavenge-and-potions.test.ts` (**23/23 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-17 · Xử lý triệt để vòng lặp về thành hết bình máu, giới hạn 60 bình HP+MP & chỉ rơi thuốc ở Phong Lăng Độ / Mạc Bắc Thảo Nguyên

- **Nguyên nhân (ca `Tuệ Năng Sư`):** Buff *Như Lai Thiên Diệp* (`#273`) tăng `maxHp` từ `1.938 → 5.388` khiến tỷ lệ máu tụt ngay xuống `35,97%` (`< autoHp 50%`), trong khi túi không có bình máu (`0` HP, `57` MP thuần) và đầy kín `300/300` ô bởi `94` đồ xanh 6 dòng lởm + `7` ám khí trắng mặc được → `drink()` gọi `goTown()`, về thành không bán được gì và không mua được máu rồi lại `train()` ra bãi lặp vô tận.
- **Thay đổi:**
  - `apps/server/src/world/systems/drops.ts`: thêm `isHpMpPotionDef()` và chỉ cho phép rơi bình máu + mana (`potion-0-*`, `potion-1-*`, `potion-2-*`, `potion-8-*`) ở Phong Lăng Độ (`336`, thuyền `337–339`) và Mạc Bắc Thảo Nguyên (`341`) qua `isPldTeamClusterMap()`; lọc sạch `specialItems` (không fallback sang `GOLDEN_BOSS_SPECIAL_ITEMS` khi rỗng) ở mọi map khác.
  - `packages/shared/src/auto/AutoPlay.ts`:
    - Giữ tổng `MAX_BAG_POTIONS = 60` chung cho HP + MP: không nhặt thêm bình MP thuần vượt quá `60 - hpReserve` (`hpReserve = max(0, 15 - potionCount('hp'))`), chừa `1–2` ô trống cho thuốc HP/MP chưa có khi nhặt trang bị (`reservedPotionCells`), kẹp `buyPotions()` theo suất còn lại của `60` và `roomFor()`.
    - Tách `collectJunkIndices()`: mở rộng `autoJunk` bán đồ trắng khi `selfLevel >= 20` hoặc ô trang bị tương ứng đã có đồ; khi trong thành có `0` bình máu và suất còn lại `< 15`, tự bán stack MP thuần lớn nhất để giải phóng suất mua đủ bình máu.
    - Nối chức năng **Giám định trang bị (`appraiseEquip` / `isAppraisalTierAtLeast`)** vào `shouldKeepBlueItem()` (nhánh `autoKeepValuable`, bỏ `PRESET_VALUABLE_DEFAULT` & giữ mù `> 5` dòng) để chỉ giữ đồ xanh từ hạng **Xịn (`good`)** trở lên (`good | superb | extreme`), tự động bán đồ **Kém (`poor`)** và **Khá (`fair`)**; cập nhật nhãn UI ở `apps/client/src/ui/windows/auto.ts`.
    - Thêm `canBuyHpPotion()`: chặn `goTown()` trong `drink()` và chặn `train()` trong `town()` nếu túi đầy cứng không mua được bình máu.
  - `tests/drop-config.test.ts`, `tests/auto-scavenge-and-potions.test.ts`, `tests/auto-behavior.test.ts`, `docs/auto.md`: bổ sung unit test cho rơi thuốc theo map, quản lý suất 60 bình, chừa ô trống, chặn vòng lặp về thành, bán đồ trắng/xanh theo Giám định và cập nhật tài liệu.
- **Kiểm chứng:** `node --import tsx --test tests/equip-appraisal.test.ts tests/item-filter.test.ts tests/auto-scavenge-and-potions.test.ts tests/drop-config.test.ts` (**40/40 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-17 · Disable 4 thuộc tính magic trang bị (`staminamax_v`, `staminareplenish_v`, `indestructible_b`, `ignoredefense_p`)

- **Thay đổi:**
  - `packages/shared/src/items/magic.ts`: thêm cấu hình tập trung `DISABLED_MAGIC_ATTRS` (`staminamax_v`, `staminareplenish_v`, `indestructible_b`, `ignoredefense_p`), `isMagicAttrEnabled()`, `enabledMagicAttribs()`, và lọc trong `forgeChoices()`, `forgeError()`, `suggestForgeLines()` (cho phép truyền `disabled` tùy chọn để bật lại dễ dàng); giữ nguyên `magicRange()` và `magicattrib.gen.ts` để tooltip vật phẩm cũ / Hoàng Kim cố định vẫn hiển thị bình thường.
  - `packages/shared/src/formulas/drops.ts`: lọc `isMagicAttrEnabled(r.attr, disabled)` ở cả vòng lặp đếm số dòng (`hits`) và vòng lặp bốc thuộc tính (`pool`) trong `rollMagicLines()`.
  - `packages/shared/src/bots/equipment.ts`: lọc `isMagicAttrEnabled(r.attr, disabled)` trong `magicCandidates()` (áp dụng cho `rollFarmBotArmorLines` / `rollFarmBotWeaponLines`).
  - `packages/shared/src/items/filter/validate.ts`: lọc `isMagicAttrEnabled(r.attr)` trong `attrChoicesForSlot()` để ẩn khỏi danh sách chọn bộ lọc trang bị, giữ nguyên `attrRangeForSlot()` cho bộ lọc đã lưu trước đó.
  - `tests/disabled-magic-attrs.test.ts`: bổ sung 6 unit test kiểm chứng cấu hình tập trung, `rollMagicLines` (khi disable và khi enable lại), `forgeChoices`/`forgeError`/`suggestForgeLines`, `rollTrembleMagic`, `rollFarmBot*Lines` và `attrChoicesForSlot`.
- **Kiểm chứng:** `node --import tsx --test tests/disabled-magic-attrs.test.ts tests/drop-config.test.ts tests/tremble-crystal.test.ts tests/farm-bot-equip-reset.test.ts tests/item-filter.test.ts tests/xiaoyao.test.ts` (**44/44 pass**), `npm run test:market` (**19/19 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-17 · Triển khai Nấc 1 tối ưu hiệu năng server (`PATCH_RATE_MS=80`, `maxClients=400`, `PlayerSpatialGrid` & ngủ đông quái)

- **Thay đổi:**
  - `apps/server/src/env.ts` & `apps/server/src/net/MapRoom.ts`: thêm `PATCH_RATE_MS` (mặc định `80 ms` = 12.5 Hz, giữ simulation 20 Hz) gọi qua `this.setPatchRate(PATCH_RATE_MS)` trong `onCreate()`, và nâng `maxClients` lên `400`.
  - `apps/server/src/world/World.ts` & `apps/server/src/world/targeting.ts`: thêm `PlayerSpatialGrid` (ô `512×512`) dựng 1 lần mỗi tick, dùng trong `nearestPlayer()` thay cho quét toàn `w.players`, và thêm `canMonsterSleep()` (`MONSTER_SLEEP_RADIUS = 2200`) bỏ qua `updateMonster()`/`resolveAnim()` cho quái rảnh ở vùng không có người chơi.
  - `tests/server-perf-hotpaths.test.ts`: bổ sung unit test cho `PlayerSpatialGrid` và `canMonsterSleep()`.
- **Kiểm chứng & đo A/B (120 bot trên cổng `:2568`, map `319` + `336`, `PERF=1`, 6 mẫu trong 50s):**
  - CPU server giảm từ `23.4%–37.1%` (TB `29.9%`) xuống `18.1%–31.4%` (TB **`23.2%`**, giảm ~`22.4%`); `/api/health` trung bình từ `1.39 ms` xuống **`0.69 ms`**; map `319` (`95–106` người) `tick p50 = 3.67–3.98 ms`, `p99 = 7.12–16.39 ms`.
  - Unit test (`server-perf-hotpaths`, `minimap-aoi`, `doan-hon-thich`, `golden-boss-damage`, `xiaoyao`, `skill-lock`, `tianwang-casting`): **52/52 pass**; `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-17 · Giảm dồn cục bot ở Lâm Du Quan (319): tăng hồi sinh quái luyện công, sửa `autoFindQuietSpot` & tản điểm spawn bot

- **Nguyên nhân:** Quái thường ở bãi luyện công hồi sinh chỉ `16–17s` (so với `45–60s` ở `volam-3005/npcs.txt` `ReviveFrame=810..1080`), khiến 4 bãi / 39 quái quanh `entry` map `319` (`8208, 7432`) không bao giờ cạn nên `roamForTargets()` ít kích hoạt; toàn bộ bot cùng đổ vào `entry`; đồng thời `AutoPlay` kiểm tra `!opts.autoFollowLeader` thay vì `!leaderPos` làm đội trưởng/solo bị khóa `autoFindQuietSpot`, và `farm-4-map-gui-thu.json` đang tắt `autoFindQuietSpot`.
- **Thay đổi:**
  - `packages/shared/src/formulas/tuning.ts` & `apps/server/src/world/systems/spawner.ts`: thêm `MONSTER_RESPAWN` (`trainingMultiplier = 2.5`, `trainingMinMs = 40_000`, `trainingMaxMs = 60_000`), áp dụng cho quái thường tại bãi luyện công (`!w.meta.safe && w.meta.type !== 'Country'`, giữ nguyên thôn trấn/Boss Xanh/Hoàng Kim); bổ sung `pickBotTrainingSpawn(mapId)` chọn ngẫu nhiên một cụm quái thường thay vì dồn vào `entry`.
  - `packages/shared/src/auto/AutoPlay.ts` & `tools/bots/data/farm-4-map-gui-thu.json`: đổi điều kiện `autoFindQuietSpot` từ `!opts.autoFollowLeader` sang `!leaderPos` (cả người chơi solo lẫn đội trưởng đều chủ động né bãi đông, chỉ thành viên đang theo đội trưởng giữ đội hình) và bật `"autoFindQuietSpot": true` cho kịch bản `farm-4-map-gui-thu.json`.
  - `apps/server/src/net/MapRoom.ts` & `apps/server/src/dev/botAdmin.ts`: dùng `pickBotTrainingSpawn()` khi bot chuyển bãi qua `C2S.train`, tạo mới hoặc `syncBotMaps`.
  - `tests/{auto-roam,map-manager-spawns}.test.ts` & `docs/auto.md`: bổ sung unit test cho `autoFindQuietSpot` với đội trưởng/thành viên, `respawnMs` 40–60s và `pickBotTrainingSpawn` trên map `319`; cập nhật tài liệu.
- **Kiểm chứng:** `node --import tsx --test tests/auto-roam.test.ts tests/starter-village-and-progression.test.ts tests/map-manager-spawns.test.ts tests/bot-map-confinement.test.ts` (**43/43 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-17 · Thay Mắt thần bằng Giám định trang bị 5 cấp độ & tách config trọng số (`APPRAISAL_CONFIG`)

- **Thay đổi:**
  - `packages/shared/src/items/{appraisal-config,appraisal,index}.ts`: tách riêng file config trọng số/ngưỡng/Ngũ hành `APPRAISAL_CONFIG` và triển khai `appraiseEquip()` chấm điểm 5 cấp độ (`Kém < 28`, `Khá 28–47`, `Xịn ≥ 48`, `Tuyệt`, `Cực`) theo công thức `W × M(val/max) × K(vị trí)` + combo `+15%` + Ngũ hành bộ Vũ khí Thủy `+12đ`, ngoại lệ Song Đao (`×0.15`), kẹp trần Giày thiếu tốc chạy `< 20%`, bắt buộc MAX 100% các mốc rời rạc & đúng Ngũ hành bộ Thủy cho `Cực`.
  - `apps/client/src/ui/windows/inventory.{ts,css}` & `apps/client/src/ui/{tips/itemTip.ts,kit/tooltip.css}`: đổi nút **Mắt thần** (`#bag-god-eye`) thành **Giám định** (`#bag-appraisal`), tô viền 5 màu trên ô đồ (Đỏ / Vàng / Xanh lá / Tím / Cam) và hiển thị khối `Giám định: <Hạng> · <Điểm>đ` kèm chi tiết điểm từng dòng trong tooltip.
  - `docs/giam-dinh-trang-bi.md` & `AGENTS.md`: ghi tài liệu chuẩn và gắn vào mục tra cứu bắt buộc cho các phiên sau.
  - `tools/{equip-appraisal,roll-1a-compare}.html`: trang HTML độc lập để thử nghiệm/cân chỉnh trọng số và so sánh cơ chế roll.
  - `tests/equip-appraisal.test.ts`: bổ sung 3 test cho `appraiseEquip()`, MAX 100%, Ngũ hành bộ Thủy, Song Đao và config tùy chỉnh.
- **Kiểm chứng:** `node --import tsx --test tests/equip-appraisal.test.ts tests/item-filter.test.ts` (**11/11 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-16 · Phân bổ ngũ hành quái theo 2 nhóm bản đồ, rơi trang bị theo hệ quái & lọc/hiển thị tỉ lệ ở Xa phu

- **Thay đổi:**
  - `packages/shared/src/maps/{map-series.json,series.ts,index.ts}`: trích xuất 96 bản đồ ngũ hành đặc thù từ `Client_VLTK_SHXT/settings/maplist.ini` (dạng thập phân `0.1..0.8`), các bản đồ còn lại thuộc nhóm cân bằng (`0.2` đều 5 hệ); thêm `mapSeriesRates()`, `isElementalMap()`, `mapElementRate()`, `rollMapElement()`, `formatMapSeriesRates()` (dạng `Hỏa 0.6`, `Kim 0.2`, không dùng `%`), và `matchesMapSeriesFilter()`.
  - `apps/server/src/world/systems/{spawner.ts,effects.ts,drops.ts}`: `updateSlots()` roll ngũ hành cho quái thường & Boss Xanh theo `rollMapElement(w.meta.id)` (giữ nguyên slot `fixed`, `dummy`, `wildHorse`, Boss Hoàng Kim); `refreshMonsterCombat()` dùng `sim.element ?? def.element` thay vì `def.element`; `dropLoot()` + `buildDroppedItem()` ép trang bị ngũ hành (`armor`, `helm`, `melee`, `range`, `amulet`, `ring`, `pendant`, `boot`, `belt`, `cuff`) rơi theo đúng hệ của quái vừa hạ (không ghi đè Hoàng Kim, đá Tẩy Tủy, thuốc, ngựa, phi phong, mặt nạ).
  - `apps/client/src/ui/windows/{travelSearch.ts,travel.ts,travel.css}`: hiển thị các pill tỉ lệ ngũ hành dạng thập phân dưới tên bản đồ có quái; thêm thanh lọc `Tất cả / Cân bằng / Ngũ hành / Kim / Mộc / Thủy / Hỏa / Thổ` (sắp xếp giảm dần theo tỉ lệ hệ khi lọc theo từng hệ); lưu bền vững trạng thái checkbox **Tìm tất cả** (`vltk.travel.search_all`, mặc định bật).
  - `tests/{map-series-and-drops.test.ts,travel-search.test.ts}`: bổ sung unit test cho phân loại/format/roll ngũ hành bản đồ, rơi trang bị cùng hệ quái và lọc/sắp xếp trong Xa phu.
- **Kiểm chứng:** `node --import tsx --test tests/map-series-and-drops.test.ts tests/travel-search.test.ts tests/drop-config.test.ts tests/server-event.test.ts tests/wild-horses.test.ts` (**34/34 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-16 · Mở toàn bộ bản đồ game cho Kịch bản Bot UI & bổ sung đầy đủ bãi luyện công (`Trường Bạch sơn Nam/Bắc`…)

- **Nguyên nhân:** `botMapIds()` trong `packages/shared/src/bots/index.ts` chỉ lọc `type` là `'Field' | 'Cave'` (cộng `140`), làm thiếu `61` bãi luyện công có `type: ""` (gồm `321` Trường Bạch sơn Nam, `322` Trường Bạch sơn Bắc, `225–227` Sa Mạc 1–3, `124` Cán Viên động, `194` Ngọc Hoa động…) và `55` Đào Hoa Nguyên (`type: "Others"`). Đồng thời `BotPanel.scenarioMapOptions()` giới hạn theo `botMapIds('both')` (`73/190` map), còn `tools/bots/server.ts` và `apps/server/src/dev/botAdmin.ts` kiểm tra `String(id)` thay vì `isMapEnabled(id)` + `mapAssetSuffix(id)` nên bỏ sót map tự dựng (`9100`, `9101`).
- **Thay đổi:**
  - `packages/shared/src/bots/index.ts`: thêm `isBotTrainingMap()` nhận mọi map đang bật, không `safe`, không phải `Country` có `mapLevelBand(id)` (hoặc `Field`/`Cave`/`140`), nâng `botMapIds('training')` lên `129` và `botMapIds('both')` lên `137` (giữ `town = 8`, `both = town ∪ training`).
  - `tools/bots/server.ts` & `apps/server/src/dev/botAdmin.ts`: dùng `isMapEnabled(id)` + `mapAssetSuffix(id)` cho `/api/maps`, `/api/dev/bots/maps`, `/api/dev/bots/configure`, `placeMap()` và `syncBotMaps()`, phủ đủ `190/190` map có `nav.json` (kể cả `9100`, `9101`).
  - `tools/bots/ui/BotPanel.ts`: cập nhật `scenarioMapOptions()` trả toàn bộ bản đồ khả dụng và đang bật trong game (`190/190` map).
  - `tools/bots/ui/SetupDialogs.ts`: hỗ trợ tìm kiếm không dấu tiếng Việt (`truong bach` → `Trường Bạch sơn Nam/Bắc`) và hiển thị đúng nhãn loại bản đồ (`Thành thị` / `Thôn trấn` / `Bãi luyện công` / `mapTypeLabel`).
  - `tests/bot-map-confinement.test.ts`: bổ sung test kiểm chứng `botMapIds` chứa `321`, `322`, `225–227`, `124`, `194`, `55`, `9100`, `9101` và toàn bộ bãi luyện công có spawn.
- **Kiểm chứng:** `node --import tsx --test tests/bot-map-confinement.test.ts` (**7/7 pass**), `npm run typecheck` (**0 lỗi**), `esbuild tools/bots/ui/main.ts` (**thành công**), kiểm tra phủ map (`190/190` trong `/api/maps`, `botMapIds('both') = 137`, có `321/322/9100/9101`), `git diff --check` (**0 lỗi**). Lưu ý `tests/bots-tool.test.ts` có 1 fail sẵn có ngoài phạm vi (`ENOENT tools/bots/data/templates/cap-40-69.json`, 3/4 pass). Chưa commit/push.

## 2026-12-16 · Tối ưu hiệu năng server & bot runner (SpatialGrid trong `SkillEngine`, zero-alloc `attackable`, `enmityByTarget` AOI, tắt `S2C.fx` cho bot)

- **Nguyên nhân:** Khi chạy 122 bot trên 2 bản đồ (`319`: ~474 sims, `336`: ~430 sims), server bão hòa ~100% CPU trên 1 luồng do `SkillEngine` (`collide`, `area`, `pulseAura`) duyệt toàn bộ `combatants()` và gọi `affects()`/`attackable()` (cấp phát 2 object `info()` mỗi lần) trước khi kiểm tra khoảng cách; `AoiManager.syncClient()` quét toàn map tìm `enmityTarget`; và `MapRoom` lọc + gửi `S2C.fx` cho cả 122 bot.
- **Thay đổi:**
  - `packages/shared/src/skills/engine/SkillEngine.ts`: thêm `CombatantGrid` (ô `256×256` tái sử dụng bucket), dựng lại trong `update()` khi có missile/aura, dùng `candidatesNear()` cho `collide()`, `area()`, `pulseAura()`, bỏ `[...this.port.combatants()]`, và kiểm tra AABB / `isoDistance` trước `affects()`.
  - `apps/server/src/world/targeting.ts`: tái sử dụng 2 object `_infoA`/`_infoB` trong `attackable()` qua `fillInfo()` và thêm early-exit rẻ trước `isHidden()` / `canAttack()`.
  - `apps/server/src/world/systems/aoi.ts`: thêm `enmityByTarget` trong `AoiManager` (nạp ở `rebuildGrids`) để tra cứu `O(1)` trong `syncClient()`.
  - `apps/server/src/net/MapRoom.ts` & `tools/bots/runner/BotClient.ts`: thêm `noFx?: boolean` (`noFxSessions`) để bỏ qua `filterFxForClient` và không gửi `S2C.fx` cho bot; `BotClient` đếm `deaths++` qua `me.hp` trên `onStateChange`; gom `bossMarkers` & `teamMembers` 1 lần mỗi 1.5s trong `MapRoom.tick()`.
  - `tests/server-perf-hotpaths.test.ts`: bổ sung 3 test cho `CombatantGrid`, micro-benchmark 500 combatants + 100 missiles (`2.33 ms`), và `enmityByTarget` ngoài AOI.
- **Kiểm chứng:** `tests/server-perf-hotpaths.test.ts` + `tests/minimap-aoi.test.ts` (**9/9 pass**), 9 file test kỹ năng/combat (**56/56 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-16 · Nút Mắt thần (highlight đồ xịn/kém trong Hành trang) & nút Bán ngay (tắt confirm đến khi reload)

- **Thay đổi:**
  - `packages/shared/src/items/filter/evaluate.ts`: thêm `EquipQualityTier` (`'good' | 'poor'`) và `classifyEquipQuality()` dùng lại `evaluateItem()` + `PRESET_VALUABLE_DEFAULT` (hỗ trợ custom filter, Hoàng Kim/Tím/Bạch Kim/đồ cố định = `'good'`, đồ trắng = `'poor'`, đồ xanh >5 dòng hoặc đạt bộ lọc = `'good'`, bỏ qua vật phẩm không phải trang bị và ngựa/mặt nạ/phi phong thường).
  - `apps/client/src/ui/windows/inventory.{ts,css}`: thêm nút **Mắt thần** (`#bag-god-eye`, state `godEye` độc lập dùng được song song với `Bán` / `Vứt` / `Định giá`) và vòng sáng highlight `::before` + `box-shadow` xanh lá (`.eye-good`) cho đồ xịn, đỏ (`.eye-poor`) cho đồ kém; tự render lại khi `autoUseItemFilter` / `autoItemFilter` thay đổi; ẩn tooltip khi click bán.
  - `apps/client/src/ui/windows/{tradeConfirm.ts,tradeConfirm.css,shop.ts}`: thêm nút **Bán ngay** (`#trade-sell-now`) trong hộp thoại xác nhận bán; khi bấm sẽ bán ngay và đặt cờ `skipSellConfirm = true` trong RAM để bỏ qua hộp thoại xác nhận cho các lần bán tiếp theo cho tới khi reload trình duyệt.
  - `tests/item-filter.test.ts`: bổ sung unit test cho `classifyEquipQuality()`.
- **Kiểm chứng:** `node --import tsx --test tests/item-filter.test.ts` (**7/7 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main` (`dd14625`), chưa push.

## 2026-12-16 · Khảm nạm trang bị xanh/trắng bằng Thủy Tinh tại Thợ Rèn

- **Thay đổi:**
  - `packages/shared/src/formulas/tuning.ts`, `packages/shared/src/items/{taytuy,tremble,index}.ts`, `packages/shared/src/protocol.ts`: thêm `TREMBLE` (`upgradeSuccessRate = 0.1`, `maxLevel = 10`, `lamLuck = 15`, `lucLuck = 35`, `fee = 0`), cập nhật mô tả 3 viên Thủy Tinh, thêm `isTrembleEquip`, `findNextLevelDef`, `trembleError`, `rollTrembleMagic`, `applyTremble`, cùng `C2S.tremble` / `S2C.trembleResult`.
  - `apps/server/src/world/tremble.ts` & `apps/server/src/net/MapRoom.ts`: xử lý khảm nạm atomic trong thành thị (`combatRulesAt(...).safe`), kiểm tra chỗ trống hành trang trước khi trừ Tử Thủy Tinh khi trang bị nâng cấp đổi kích thước ô, giữ nguyên trang bị nếu nâng cấp trượt, đồng bộ túi đồ và gửi `S2C.trembleResult`.
  - `apps/client/tools/gen-ui.ts`, `apps/client/public/assets/ui/tremble-fx.webp`, `apps/client/src/{state/tremble,net/room,game/ports,game/WorldScene}.ts`, `apps/client/src/ui/windows/{tremble.ts,tremble.css,shop.ts,shop.css}`, `apps/client/src/ui/hud/Hud.ts`: thêm cửa sổ Khảm nạm tại Thợ Rèn với đồ hình Ngũ Hành vẽ sắc nét bằng CSS + SVG (1 ô trang bị trung tâm + 5 ô Kim/Thủy/Mộc/Hỏa/Thổ + 2 ô Đẳng cấp/Linh lực) kèm hiệu ứng 27 frame (`tremble-fx.webp`), hỗ trợ kéo-thả `quickbarCarry` lẫn chạm/click chọn nhanh cho PC & Mobile; đưa `Chế tạo`, `Khảm nạm`, `Đổi Hoàng Kim` vào hộp thoại đối thoại NPC Thợ Rèn (`NpcTalk`).
- **Kiểm chứng:** `node --import tsx --test tests/tremble-crystal.test.ts tests/tay-tuy-dao.test.ts` (**12/12 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-16 · Hệ thống Bang hội tối giản (nền tảng Công Thành Chiến) & Quản lý Bang hội trong Bot UI

- **Thay đổi:**
  - `docs/bang-hoi.md`: ghi đặc tả chi tiết Bang hội tối giản (3 khối lõi, ngưỡng `TONG_CONFIG` cơ bản/thấp nhất để bang đạt `>= 20` thành viên tham gia hoạt động & Công Thành).
  - `packages/shared/src/{tong/index,index,combat/rules,maps/city-tax,protocol,bots/index}.ts`: thêm `TONG_CONFIG` (`minCreateLevel = 20`, `createFee = 100_000`, `minActivityMembers = 20`, `cityWarSignUpFee = 100_000`), 3 cấp chức vụ (`leader` / `elder` / `member`), `TongActionMsg`, `C2S.tong` / `S2C.tong*`, kênh chat `'tong'`, đầu nối combat `tongId` & `cityWarMode` trong `canAttack()` / `pvpAllowed()`, `governorTongId` trên `CityTreasuryRecord` / `CityTreasuryMsg`, và `tongId/tongName/tongRole` trên `BotInfo`.
  - `apps/server/src/{account/db,world/tong,world/teams,world/targeting,net/schema,net/MapRoom}.ts`: thêm bảng SQLite `tongs` + `tong_members` (dirty tracking + `setCityOwner` + `claimCityTaxToTong`), nghiệp vụ `world/tong.ts` (tạo/giải tán, mời/xin/duyệt, phân quyền 3 cấp, Ngân quỹ Bang, chat bang cross-room, đăng ký Công Thành `>= 20` người, chủ thành & thu thuế thành), đồng bộ `Actor.tongId/tongName/tongRole`, và đổi màu tên theo trận doanh bang trong `refreshCamp()`.
  - `apps/client/src/{state/tong,state/actor,net/room,game/ports,game/WorldScene,game/actors/ActorView,ui/windows/tong.{ts,css},ui/windows/character.{ts,css},ui/windows/inspect,ui/hud/chat,ui/hud/quickbar.{ts,css},ui/hud/Hud}.ts`: thêm cửa sổ Bang hội (`#tong-open` trên Quickbar), tab chat **Bang hội**, hiển thị `<Tên Bang> - <Chức vụ>` trên đầu nhân vật (`ActorView`), điền **Xưng hiệu** ở `F3` (`character.ts`), và thêm dòng **Bang hội** ở cửa sổ Xem nhân vật (`inspect.ts`); toàn bộ chữ Bang hội dùng `font-weight: normal` và tô màu theo phe (`CAMP_COLORS`, tự động đổi theo màu phe đội trưởng khi lập tổ đội).
  - `apps/server/src/dev/botAdmin.ts` & `tools/bots/ui/{BotTongManager,BotPanel,botPanel.css}`: thêm API `/api/dev/tongs*`, trả danh sách `tongKimScenarios` ở `/api/dev/bots/files`, và giao diện **Quản lý Bang hội** trong `bots:ui` (tạo nhanh bang qua 1 bot làm Bang chủ, chọn đủ 20 người `1+19`, phân bổ/gỡ bot vào bang, gán chủ thành test; hỗ trợ tìm kiếm không dấu theo tên nhân vật/bot, tự động loại bỏ bot dùng cho Tống Kim, bot đã có bang hội và chỉ hiển thị bot có `20 < cấp < 110`).
  - **Tối ưu hiệu năng Bang hội:** gộp dòng `<Tên Bang> - <Chức vụ>` vào chung 1 `Phaser.Text` 2 dòng trên `ActorView.ts` (giảm 50% WebGL Text texture & draw call chữ), bỏ qua `TongWindow.render()` khi cửa sổ đóng, gom nhịp `broadcastTong` (`1500 ms` + hydrate 1 lần/bang) khi online/offline, và dùng index `charToTong` O(1) trong `db.getTongByChar()`.
- **Kiểm chứng:** `node --import tsx --test tests/tong.test.ts tests/city-bazaar.test.ts tests/sqlite-db.test.ts` (**12/12 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `esbuild tools/bots/ui/main.ts` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-15 · Đảo Tẩy Tủy (map 242), Tẩy Tủy Đại Sư, Cọc gỗ / Mộc nhân / Bao cát, Tinh Hồng Bảo Thạch & 3 Thủy Tinh

- **Thay đổi:**
  - Map `242` sinh bằng `gen:maps -- 242`; sprite `enemy041/179/180` (`gen-assets.ts`) và 4 icon `items/{tinhhong-baothach,lam-thuytinh,tu-thuytinh,luc-thuytinh}.webp`.
  - `packages/shared/src/items/taytuy.ts`: 4 vật phẩm; bán tại Kỳ Trân Các (`50.000` / `100.000` lượng), rơi từ Boss Hoàng Kim (`GOLDEN_BOSS_SPECIAL_ITEMS`), Boss Xanh (4%, `drops.ts`), Boss Sát Thủ (20%), Dã Tẩu (15% mỗi lượt + mốc 50/70/100 trong `datau.ts` / `activities.ts`).
  - `packages/shared/src/maps/taytuy.ts`, `town-safe-zones.json` (vùng an toàn trung tâm), `npcs/towns.ts` (Tẩy Tủy Đại Sư, Rương, Dược điếm), `spawns/242.json` (84 dummy, `auto: false`), `monsters.ts` (414 Mộc nhân, 415 Bao cát), `SpawnFixed/SpawnSlot` thêm `hp/element/name`; chặn Thổ Địa Phù trên đảo, chặn teleport vào/ra 242 ngoài luồng, đánh dummy không cộng thục luyện (`combat.ts`).
  - `apps/server/src/world/taytuy.ts` + `C2S.tayTuy`: `enter` (miễn phí lần đầu / 3 Thủy Tinh / 6 Tinh Hồng / cả hai, cấp ≥ 50 + có phái, chỉ từ 7 thành thị), `wash` (giữ kỹ năng 90/120/150 qua `washPoints(..., { keepTierSkills })`), `addStat`, `leave`. DB lưu `tayTuyFreeUsed/tayTuyMode/tayTuyReturnMap`.
  - Client: `ui/windows/taytuy.{ts,css}`, Xa phu có thêm "Đi Tẩy Tủy Đảo", Tẩy Tủy Đại Sư mở cửa sổ tẩy / cộng nhanh / rời đảo; map 242 ẩn khỏi danh sách Xa phu.
- **Kiểm chứng:** `tests/tay-tuy-dao.test.ts` (6/6 pass); các lệnh còn lại xem mục kết quả bên dưới. Chưa commit/push.

## 2026-12-15 · Bổ sung Auto tự mua & dùng Thiên Sơn Bảo Lộ + Quế Hoa Tửu (`autoLuckElixir`)

- **Thay đổi:**
  - `packages/shared/src/auto/settings.ts`: thêm `autoLuckElixir` (mặc định `false`) vào `AutoSettings` / `DEFAULT_AUTO` (tự chuẩn hóa qua `normalizeAuto`).
  - `packages/shared/src/auto/AutoPlay.ts`: thêm `luckBuffs?` và `wallNow?` vào `AutoHost`; bổ sung `LUCK_ELIXIR_ORDER` (`['guihuajiu', 'tianshanyulu']`), `LUCK_ELIXIR_TARGET` (`2` Quế Hoa Tửu, `1` Thiên Sơn Bảo Lộ), `LUCK_ELIXIR_MIN_RESERVE = 10_000`, `buyLuckElixirs()` trong bước 3 tiếp tế (`town()` / `townResupplyStep()`) và `maintainLuckElixirs()` ngoài bãi (uống cách `500 ms`, chống uống đúp `5s`, về thành mua lại khi hết bình với giãn nhịp `60s`, không rời instance/đội trưởng/nhiệm vụ).
  - `apps/client/src/game/WorldScene.ts` & `apps/client/src/ui/windows/auto.ts`: nối `progress.get()?.luckBuffs` vào `AutoHost` và thêm checkbox trong tab **Thuốc** (`AutoWindow`).
  - `tools/bots/runner/BotClient.ts` & `tools/bots/ui/BotPanel.ts`: nối `this.stats?.luckBuffs` cho bot và thêm nhãn `autoLuckElixir` vào `AUTO_LABELS`.
  - `tests/auto-scavenge-and-potions.test.ts` & `docs/auto.md`: bổ sung 5 unit test mới và cập nhật tài liệu.
- **Kiểm chứng:** `node --import tsx --test tests/auto-scavenge-and-potions.test.ts tests/luck-elixirs.test.ts` (**17/17 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

- **Bổ sung (cùng ngày):**
  - `packages/shared/src/bots/{faction-profiles.json,profiles.ts,needs/index.ts}` & `tools/bots/runner/{BotNeeds,BotProgression}.ts`: cấu hình 12 phái luyện ngoại công giai đoạn `train` (`< 90` hoặc chưa đạt 9x cấp `20`), ưu tiên vũ khí hệ Thủy (`series = 2`, tốc đánh + băng sát + hút NL/SL), giữ trước đồ cực phẩm cho `targetRouteId`, và tự động lên Đảo Tẩy Tủy (`map 242`) bằng lượt miễn phí hoặc Tinh Hồng Bảo Thạch + Thủy Tinh khi đạt mốc 9x cấp `20` để tẩy/cộng lại điểm theo tuyến đích. Kiểm chứng bổ sung: `bot-gear-awareness` + `bot-faction-profiles` + `bot-needs` + `starter-village-and-progression` + `classic-gold-longngu` (**43/43 pass**), `test:market` (**19/19 pass**), `typecheck`, `build`, `git diff --check` (**0 lỗi**).

## 2026-12-15 · Bot tự nhận biết đồ yếu theo cấp, ưu tiên Hoàng Kim cổ điển & dùng thuốc May mắn

- **Thay đổi:**
  - `packages/shared/src/bots/needs/{build-profiles.json,index.ts}`: đồng bộ trọng số chất lượng đồ xanh theo `docs/research/blue-item-rare-attributes.md` (lọc sát thương nội công theo phái, phạt giày không tốc chạy), thêm `expectedEquipTier(level)`, `isClassicGoldItem(def)`, chấm điểm chỉ số gốc (`base`) theo bậc kỳ vọng cho vũ khí & 5 ô giáp/mũ/giày/đai/bao tay, ưu tiên bộ Hoàng Kim cổ điển (chỉ thay bằng đồ xanh khi dòng ẩn kích sáng vượt trội), và chỉ ưu tiên trang sức May mắn (`lucky_v`) khi `purpose === 'boss_hunt'`.
  - `tools/bots/runner/{BotNeeds,BotProgression,BotStallMarket,BotClient}.ts` & `packages/shared/src/auto/AutoPlay.ts`: truyền `level`/`faction`/`purpose` vào `BotNeeds`, nối `shouldKeepEquip` vào `AutoPlay.sellJunk()`, tự mở Lễ bao cổ điển khi đủ chỗ trống, chủ động nâng cấp vũ khí/giáp ở Thợ Rèn khi yếu hơn bậc kỳ vọng `>= 2` cấp (chừa `BOT_SHOP_RESERVE_MONEY`), không bán Hoàng Kim cổ điển lên sạp, và tự bật `autoLuckElixir` (Thiên Sơn Bảo Lộ + Quế Hoa Tửu) khi săn Boss Sát Thủ (`>= 25k`) hoặc luyện công cấp `>= 50` (`>= 50k`, không đang gom tiền bí kíp 90).
  - `tests/bot-gear-awareness.test.ts` & `docs/research/bot-needs-spec.md`: bổ sung 7 unit test mới và cập nhật tài liệu.
- **Kiểm chứng:** `tests/bot-needs.test.ts` + `bot-gear-awareness.test.ts` + `classic-gold-longngu.test.ts` + `starter-village-and-progression.test.ts` + `auto-scavenge-and-potions.test.ts` (**50/50 pass**), `npm run test:market`, `npm run typecheck`, `npm run build`, `git diff --check`. Chưa commit/push.

## 2026-12-15 · Trang bị Hoàng Kim cổ điển (Thiên Hoàng, Kim Phong, Hiệp Cốt, Nhu Tình), Lễ bao, Dã Tẩu 50/70/100+, Nhiệm vụ Long Ngũ, Auto & Bot

- **Thay đổi:**
  - `apps/client/tools/gen-classic-gold.ts` & `packages/shared/src/items/gold-classic.gen.ts`: trích xuất 26 món Hoàng Kim cổ điển (`suite 41..44`: Thiên Hoàng cấp 20+, Kim Phong, Hiệp Cốt, Nhu Tình), icon túi đồ và `zhuanyunbao_big.webp`; kiểm chứng đủ sprite mặc nhân vật (`look 10, 11, 13, 14` Nam/Nữ).
  - `packages/shared/src/items/{classic-gold,items,potions,describe,token,index}.ts`, `apps/server/src/world/{inventory,token}.ts`, `apps/client/src/ui/windows/token.ts`: thêm 4 Lễ bao trang bị (`lebao-thienhoang`, `lebao-kimphong`, `lebao-hiepcot`, `lebao-nhutinh`), kiểm tra đủ chỗ trống khi mở, và thêm nút nhận Lễ bao cổ điển vào Lệnh bài tân thủ để test.
  - `packages/shared/src/activities/datau.ts`, `apps/server/src/world/activities.ts`, `apps/client/src/ui/windows/activities.ts`: mở rộng mốc thưởng Dã Tẩu theo chu kỳ `50 / 70 / 100 / 150 / 170 / 200 ...` (Hiệp Cốt, Nhu Tình, Thiên Hoàng) và giữ nguyên thưởng các mốc lớn (`500..10000`).
  - `packages/shared/src/{activities/longngu,activities/types,npcs/towns,npcs/placements,npcs/town-placements.json}`, `apps/server/src/world/{activities,entity}.ts`, `apps/client/src/{game/ports,game/WorldScene,ui/windows/activities,ui/hud/questTrackerItems}.ts`: thêm NPC **Long Ngũ** tại 7 thành thị & thôn trấn, chuỗi 3 nhánh (`chinh`, `trung`, `ta`) × 5 mốc (`20/30/40/50/60`) = 15 chặng với Boss `ln_<stageId>_`, thưởng 9 món Kim Phong, EXP và 3 món Thiên Hoàng ngẫu nhiên.
  - `packages/shared/src/auto/{settings,AutoPlay}.ts`, `apps/client/src/ui/windows/auto.ts`, `tools/bots/{ui/BotPanel,runner/BotClient}.ts`, `tools/bots/data/nhiem-vu-long-ngu.json`, `docs/auto.md`: tích hợp `autoLongNgu` (ưu tiên `Vượt Ải → Long Ngũ → Sát Thủ → Dã Tẩu → Luyện công`) và kịch bản bot mẫu.
- **Kiểm chứng:** `npx tsx --test tests/classic-gold-longngu.test.ts` (**6/6 pass**), `npm run test:market` (**19/19 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). `npm run test:auto` đạt **104/106 pass** (2 fail sẵn có ngoài phạm vi: `auto-behavior.test.ts:139` Vũ Hồn buff và `training-return.test.mts:68`). Chưa commit/push.

## 2026-12-15 · Mở Chiến trường Tống Kim 3 tầng độc lập (Sơ 60–89 / Trung 90–119 / Cao 120+)

- **Thay đổi:**
  - `packages/shared/src/{battle/tongkim,protocol}.ts`: thêm `TkTier` (`'so' | 'trung' | 'cao'`), `TK_TIERS`, `TK_TIER_NAMES`, `TK_TIER_SPECS` (phí báo danh, cấp/HP/sát thương/kháng NPC·Nguyên Soái·Trụ·Lính và thưởng EXP/Tiên Thảo Lộ/tích lũy theo tầng), `tkTierForLevel()`, `tkTierSpec()`, `tkTierLevelLabel()`, cùng `tkTier` trên `TransferMsg`, `tier` trên `TkActionMsg`, `TkTierSummary` và `tier/tierName/tiers` trên `TkStateMsg`.
  - `apps/server/src/world/tongkim.ts`: tách `TongKimMatch` theo từng tầng (scale chỉ số & thưởng theo `TkTierSpec`) và `TongKimCoordinator` quản lý 3 trận song song (lịch `TK_SCHEDULE` mở cả 3 tầng, `startMatch`/`stopMatch` hỗ trợ từng tầng hoặc `'all'`, tự định tuyến người chơi theo cấp ở map `323`).
  - `apps/server/src/{world/World,world/systems/combat,world/systems/portals,net/MapRoom,index,mapRegistry,account/auth,dev/botAdmin,dev/devtools}.ts` & `apps/client/src/net/{api,room}.ts`: tách phòng `MapRoom` theo `filterBy(['mapId', 'tkTier'])`, dùng `ALL_LIVE_WORLDS` và `hasLiveTkBattleWorld`, `/api/enter-map` trả thêm `tkTier`.
  - `apps/client/src/ui/hud/tongkim.{ts,css}`: hiển thị tầng & khoảng cấp, tóm tắt 3 tầng tại điểm báo danh/Dev, và bộ chọn tầng Dev (`Cả 3 tầng` / `Sơ cấp` / `Trung cấp` / `Cao cấp`).
  - `tools/bots/{run.ts,runner/BotClient.ts,runner/TongKimBehavior.ts,runner/behaviors.ts}`: truyền `tkTier` khi vào/chuyển phòng, thêm poller 10s dùng chung trạng thái 3 tầng và `HybridGrindTongKim` cho kịch bản bật cả `grind` + `tongkim`.
  - `tests/{tong-kim,tongkim-top3-aura}.test.ts` & `docs/tong-kim-battlefield.md`: cập nhật test theo 3 tầng, bổ sung test `Tống Kim 3 tầng` và `HybridGrindTongKim`.
- **Kiểm chứng:** `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**), `node --import tsx --test tests/tong-kim.test.ts tests/tongkim-top3-aura.test.ts tests/bot-tk-gold-gear.test.ts` (**46/49 pass**; `tongkim-top3-aura` & `bot-tk-gold-gear` pass 100%, toàn bộ test mới 3 tầng & `HybridGrindTongKim` pass; còn 3 fail sẵn có ngoài phạm vi tại `tong-kim.test.ts:209` shop 45≠29, `:607` PvP 600≠400, `:2444` `makeFakeBotClient` thiếu `rand`). Chưa commit/push.

## 2026-12-15 · Chuyển DB sang SQLite (`node:sqlite` WAL) + Dirty Tracking & Cache `mapRegistry`

- **Nguyên nhân:** `apps/server/src/account/db.ts` lưu toàn bộ `db.json` (18,13 MB) đồng bộ trên main thread mỗi 300 ms (`JSON.stringify` mất 61,5 ms + ghi đè 18 MB), cộng thêm `mapAvailable()` gọi `fs.existsSync` liên tục trong `MapRoom.tick()` và `trainingList()`, làm event loop server bị nghẽn và gây giật cục di chuyển khi bật 130 bot (kể cả khi đi 1 mình 1 map).
- **Thay đổi:**
  - `apps/server/src/account/db.ts`: chuyển sang `node:sqlite` (`DatabaseSync`, WAL mode, `synchronous = NORMAL`), giữ RAM cache lúc boot và write-behind dirty tracking theo từng thực thể (`users`, `characters`, `mails`, `chat_lines`, `market_sales`, `city_treasuries`, `kv_meta`), gom commit 1 transaction mỗi `2.000 ms` (`.unref()`), tự migrate 1 lần từ `db.json` cũ mà không xóa/sửa file `.json` gốc; thêm `markUserDirty()`, `markChatDirty()`, `markMarketSalesDirty()`, `stats()`, `close()`.
  - `apps/server/src/world/{chat,market}.ts` & `apps/server/src/net/MapRoom.ts`: nối dirty tracking tường minh cho chat/stash/market; gom lưu nhân vật khi nhặt đồ qua `dirtySims` (chu kỳ 3s) thay vì clone/save tức thì mỗi món; bỏ `db.flush()` cưỡng bức ở `onDispose()`.
  - `apps/server/src/index.ts`: gọi `db.close()` khi shutdown; khi `PERF=1`, đo và log `monitorEventLoopDelay` (`p50/p99/max`) cùng thống kê `db.stats()` mỗi 10s.
  - `apps/server/src/mapRegistry.ts`: cache `mapAvailable()` (TTL 2s, tự xóa khi file thay đổi hoặc `force = true`), kiểm tra `mtimeMs` trước khi `readFileSync` trong `refreshMapRegistry()`.
  - `apps/server/.env.example` & `tools/bots/{needs-report,reset-farm-bot-equip,setup-farm-market-squad}.ts`: chuyển mặc định sang `db.sqlite` (`needs-report.ts` đọc được cả `.sqlite` lẫn `.json`).
  - `tests/sqlite-db.test.ts`, `tests/market-pricing.test.mts`, `tests/map-access.test.ts`: bổ sung 4 test SQLite/migration/benchmark/cache và cập nhật 2 test đọc/ghi DB sang SQLite.
- **Kiểm chứng:**
  - `node --import tsx --test tests/sqlite-db.test.ts` (**4/4 pass**; benchmark 350 nhân vật + 3.000 thư, dirty flush 10 nhân vật `< 30 ms`).
  - Migrate thử bản sao `apps/server/data/db.json` (18,13 MB) trong `/tmp`: migrate 332 users, 346 chars, 3.000 mails, 5.000 chat lines trong `577,3 ms`; **dirty flush 10 nhân vật còn `1,86 ms`**; `needs-report.ts` đọc `.sqlite` thành công.
  - `npm run test:market` (**19/19 pass**), `node --import tsx --test tests/map-access.test.ts` (**1/1 pass**), bộ test DB & Map (`activities`, `datau-item-quest`, `mail-system`, `rankings`, `server-event`, `session-cleanup`, `team-map-transfer`, `map-publication`, `sqlite-db`, `map-access`: **pass 100%**).
  - `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-15 · Chống bot Nhặt rác dồn cục 1 map & chừa quỹ mua thuốc

- **Nguyên nhân:** `resolveScavengeTarget()` đếm cả bot đang `scavenging` vào dân số map nên tạo hiệu ứng quả cầu tuyết; `AutoPlay.handleScavenge()` chạy theo cả người chơi `scavenging` và `return true` trước khối kiểm tra xoay map; bot mua bí kíp/ngựa tiêu sạch tiền ngay trong thành rồi kích hoạt Nhặt rác dù vẫn còn bình máu.
- **Thay đổi:**
  - `apps/server/src/net/MapRoom.ts`: thêm `SCAVENGE_MAX_PER_MAP = 3` và `scavengeCapForActive(activePop)` (`min(3, ceil(activePop / 2))`); `resolveScavengeTarget()` mặc định chỉ đếm người chơi đánh thật (`!p.a.scavenging`), loại map đã đạt trần bot nhặt rác, xếp hạng theo tỷ lệ `otherPop / (otherScavengers + 1)` và fallback `resolveTrainingTarget` khi các bãi đông đã bão hòa.
  - `packages/shared/src/auto/AutoPlay.ts`: thêm `scavenging?: boolean` vào `AutoActorState`; `handleScavenge()` chỉ kích hoạt khi vừa thiếu tiền vừa hết bình máu (`potionCount('hp') === 0`), đưa kiểm tra xoay map lên trước nhánh bám theo `nearestPlayer` và bỏ qua mục tiêu đang `scavenging`.
  - `tools/bots/runner/BotProgression.ts`: thêm `BOT_SHOP_RESERVE_MONEY = 10_000` cho `findBookToBuy()` và `findHorseToBuy()` để chừa quỹ mua thuốc.
  - `tests/auto-scavenge-and-potions.test.ts` & `docs/auto.md`: bổ sung 3 unit test mới và cập nhật tài liệu.
- **Kiểm chứng:** `node --import tsx --test tests/auto-scavenge-and-potions.test.ts tests/starter-village-and-progression.test.ts` (**26/26 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-14 · Lời mời tổ đội: mới nhất trên cùng, xóa khi đổi map & tự ẩn sau 30s

- **Thay đổi:**
  - `apps/client/src/state/team.ts`: cập nhật `receiveTeamInvite()` đưa lời mời mới (hoặc lời mời trùng) lên vị trí đầu tiên, thêm `TEAM_INVITE_TTL_MS = 30_000`, `pruneExpiredTeamInvites()` tự ẩn lời mời quá 30 giây (và làm mới TTL khi được mời lại), cùng `clearTeamInvites()` dọn sạch hàng đợi và timer.
  - `apps/client/src/ui/hud/teamInvites.ts` & `apps/client/src/ui/windows/team.ts`: dùng `clearTeamInvites()` khi ẩn HUD hoặc bật tự từ chối lời mời.
  - `apps/client/src/app/App.ts` & `apps/client/src/net/room.ts`: gọi `clearTeamInvites()` trong `transfer()` và `joinMap()` để xóa lời mời tổ đội khi chuyển bản đồ; bọc callback `S2C.teamInvite` tránh truyền tham số thừa vào `now`.
  - `tests/team-invitations.test.ts`: cập nhật và bổ sung test cho thứ tự mới nhất trên cùng, xóa khi chuyển map và tự ẩn sau 30 giây.
- **Kiểm chứng:** `node --import tsx --test tests/team-invitations.test.ts` (**7/7 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**).

## 2026-12-14 · Chuẩn hóa toàn bộ quái & cấp độ bản đồ về chuẩn gốc VLTK 1 (`volam-3005` / `volam-shxt`)

- **Thay đổi:**
  - `packages/shared/src/maps/training-levels.ts`: đưa `TRAINING_STAGES` từ thang `10–200` về chuẩn gốc `10–100` (`[10, 19]` đến `[90, 100]`), gồm Phong Lăng Độ (`336`), Mạc Bắc Thảo Nguyên (`341`), Mạc Cao Quật (`340`), Vi Sơn Đảo (`342`), Trường Bạch Nam/Bắc (`321/322`), Sa Mạc 1–3 (`225–227`) ở tầng `90–100`.
  - `apps/client/tools/gen-spawns.ts`: bổ sung `ORIGINAL_MAP_MONSTERS` (27 bản đồ từ `volam-3005/trainingmap.lua` & `npcs.txt` của SHXT/3005), đặt `COUNTRY_ANIMALS = [31, 42, 43]`, kẹp trần `deeper()` tối đa `85–95`, và thu gọn `poolOf()` các map phụ còn tối đa `2–3` loại quái nhất quán theo chủ đề/vùng.
  - Chạy lại `gen:spawns` (`136` file ghi mới, giữ nguyên `140.json` chỉnh tay, `146` map trong `packages/shared/src/maps/spawn-levels.gen.ts`), `gen:skills` (`3` fx sheet mới) và `gen:assets` (`167` sprite mới, `121` res trong spawn files, `0` thiếu sprite ở `NPC_SHEETS`).
  - `tests/starter-village-and-progression.test.ts`: cập nhật `allowedCountry` sang `[31, 42, 43]` (Kim Miêu, Hươu Đốm, Heo trắng).
- **Kiểm chứng:** `npm run test:map-portals` (**4/4 pass**), `node --import tsx --test tests/starter-village-and-progression.test.ts tests/bot-map-confinement.test.ts tests/bot-social-lifecycle.test.ts` (**30/30 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), kiểm tra `146` file spawn có `0` file `auto: true` vượt cấp `100` và `0` thiếu art trong `NPC_SHEETS`. Đã commit trên `main`, chưa push.

## 2026-12-13 · Bổ sung Quế Hoa Tửu (5.000 lượng) & Thiên Sơn Bảo Lộ (1 vạn) vào Kỳ Trân Các

- **Thay đổi:**
  - `apps/client/public/assets/items/{guihuajiu,tianshanyulu}.webp`: trích xuất icon `.webp` lossless từ `\spr\item\medecine\{zq_icon_004,tianshanyulu}.spr` trong `Client_VLTK_SHXT`.
  - `packages/shared/src/items/{elixirs,items,potions,describe,shops}.ts` & `packages/shared/src/protocol.ts`: thêm `LuckElixirKind`, `LuckBuffs`, `pruneLuckBuffs()`, `activeLuckBuffBonus()`, định nghĩa `guihuajiu` (**Quế Hoa Tửu**: `5.000` lượng, `+20` May mắn trong 30 phút cho bản thân & đồng đội) và `tianshanyulu` (**Thiên Sơn Bảo Lộ**: `10.000` lượng, `+10` May mắn trong 1 giờ) vào `ELIXIR_ITEMS` (bán tại `SHOP_ITEMS.kytran`), cập nhật `usableItem()`, tooltip `describeItem()` và `StatsMsg.luckBuffs`.
  - `apps/server/src/{account/db,world/entity,world/players,world/progress,world/inventory,world/systems/status,net/MapRoom}.ts`: lưu/khôi phục `luckBuffs`, cộng `activeLuckBuffBonus()` vào `lucky_v` trong `refreshStats()`, xử lý `useItem()` (cộng dồn 2 loại, tái sử dụng làm mới thời gian, áp dụng cho đồng đội cùng `a.team` trên cùng bản đồ khi dùng Quế Hoa Tửu), tự dọn hết hạn trong `expireStates()`, và đồng bộ `S2C.stats`.
  - `apps/client/src/ui/hud/status.ts`: nâng cấp `#hud-elixir` hiển thị đồng thời các buff Tiên Thảo Lộ, Quế Hoa Tửu và Thiên Sơn Bảo Lộ kèm thời gian đếm ngược.
  - `apps/client/src/ui/windows/character.ts`: hiển thị điểm Phúc duyên / May mắn (`p.stats.luck`) vào ô `#ca-luck` kèm tooltip phân tích mặc định + trang bị + thuốc (giữ nguyên bố cục form).
  - `tests/luck-elixirs.test.ts` & `docs/research/blue-item-rare-attributes.md`: bổ sung unit test và cập nhật tài liệu.
- **Kiểm chứng:** `node --import tsx --test tests/luck-elixirs.test.ts tests/drop-config.test.ts` (**11/11 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-13 · Sửa lỗi nhánh fallback `rollMagicLines` làm phẳng độ hiếm thuộc tính đồ xanh (`VT13`)

- **Nguyên nhân:** Trong `packages/shared/src/formulas/drops.ts` (`rollMagicLines`), ở vòng lặp 2 chọn thuộc tính cho `hits` dòng, `threshold = Math.floor(rng() * LUCK.range) / f` thường vượt quá trọng số lớn nhất của pool ở mức may mắn thấp (`luck = 5`), khiến `cands` rỗng và rơi vào nhánh fallback bốc đều mọi dòng `weight > 0` — làm tỉ lệ ra dòng siêu hiếm (`allskill_v`, hút SL/NL, băng sát nội công) ở `luck = 5` cao hơn `luck = 25–60`.
- **Thay đổi:**
  - `packages/shared/src/formulas/drops.ts`: bỏ nhánh fallback bốc đều `weight > 0`; thay bằng lấy mẫu có điều kiện theo `limit = min(LUCK.range, ceil(maxW * f))` (kẹp biên dấu phẩy động `(limit - 1) / f < maxW`) để bảo toàn phân phối trọng số và giữ nguyên vòng lặp đếm `hits` + bất biến chẵn/lẻ hiện-ẩn.
  - `tests/drop-config.test.ts`: bổ sung test kiểm chứng parity chẵn/lẻ, không trùng thuộc tính ở `luck = 0/5/25/45/60`, `allskill_v` cực hiếm ở `luck = 5`, và tỉ lệ các dòng hiếm (`attackspeed_v >= 20`, hút SL/NL `>= 6%`, băng sát ngoại `>= 70`, băng sát nội `>= 140`) tăng đơn điệu từ `luck = 5 → 25 → 45 → 60` trên `20.000` mẫu `melee-0-10`.
  - `docs/research/blue-item-rare-attributes.md` & `tasks/BACKLOG.md`: cập nhật ghi chú kỹ thuật và đánh dấu hoàn thành `VT13`.
- **Kiểm chứng:** `node --import tsx --test tests/drop-config.test.ts` (**9/9 pass**), `npm run test:market` (**19/19 pass**), `npm run typecheck` (**0 lỗi**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-13 · Reset trang bị 40 bot farm về 3–5 dòng (70% 3 dòng) & trần 50% max

- **Thay đổi:**
  - `packages/shared/src/bots/equipment.ts`: thêm `halfMaxCap()`, `pickFarmBotLineCount()` (70% 3 dòng, 20% 4 dòng, 10% 5 dòng), `rollFarmBotArmorLines()` (9 ô ngũ hành giữ `seriesPlan`, roll chẵn/lẻ hiện-ẩn theo trọng số `MAGIC_ATTRIBS`, trần ≤ 50% max toàn bảng) và `rollFarmBotWeaponLines()` (giữ `attackspeed_v` 20 hoặc 30; `steallifeenhance_p` 3–5% riêng Thiên Vương, `stealmanaenhance_p` 3–5% cho phái khác; các dòng khác trần ≤ 50% max). Giữ nguyên `botGreenLines()`.
  - `tools/bots/reset-farm-bot-equip.ts` & `tools/bots/setup-farm-market-squad.ts`: tạo script reset riêng `equip` cho 40 bot trong `farm-4-map-gui-thu.json` (giữ nguyên cấp 85–90, kỹ năng/thục luyện, tiền, ngựa, túi đồ, bản đồ) và đồng bộ `setup-farm-market-squad.ts`.
  - `tests/farm-bot-equip-reset.test.ts`: bổ sung 3 unit test kiểm chứng phân phối ~70% 3 dòng, chẵn/lẻ hiện-ẩn, trần 50% max và quy tắc vũ khí theo môn phái.
  - `apps/server/data/db.json`: đã dừng server `:2567`, sao lưu DB tại `/tmp/db.json.before-farm-equip-reset.bak` và chạy reset 40/40 bot farm.
- **Kiểm chứng:** `node --import tsx --test tests/farm-bot-equip-reset.test.ts` (**3/3 pass**), `npm run typecheck` (**0 lỗi**), `git diff --check` (**0 lỗi**); kiểm chứng DB: 40/40 bot giữ nguyên cấp/tiền/map/kỹ năng, 9 ô ngũ hành (360 món: `238` 3 dòng = `66.1%`, `77` 4 dòng, `45` 5 dòng), 34 vũ khí (`24` 3 dòng = `70.6%`, `6` 4 dòng, `4` 5 dòng; `15` tốc 20 + `19` tốc 30; 8 Thiên Vương hút SL + 26 phái khác hút NL), `0` dòng vượt trần 50%. Server `:2567` hiện đang dừng; đã commit trên `main`, chưa push.

## 2026-12-13 · Tăng thời gian thục luyện kỹ năng lên 36h theo độ khó tăng dần (`PRACTICE.levelTiers`) & quy đổi skill 40 bot farm

- **Thay đổi:**
  - `packages/shared/src/formulas/tuning.ts` & `packages/shared/src/skills/core/learning.ts`: nâng `PRACTICE.hours` từ `1` lên `36` giờ và thêm `PRACTICE.levelTiers` (`1–5: 1h`, `6–10: 3h`, `11–15: 10h`, `16–19: 22h`); `practicePerHit(s, level)` tính exp/đòn theo từng chặng cấp (tự co giãn tỷ lệ theo `practiceHours(s)`).
  - `docs/formulas/skills.md` & `tests/skill-practice-tiers.test.ts`: cập nhật tài liệu và bổ sung unit test kiểm chứng thời gian trung bình mỗi cấp tăng dần qua 4 chặng.
  - `apps/server/data/db.json`: dừng server `:2567` và quy đổi lại cấp/exp thục luyện cho 40 bot trong kịch bản `farm-4-map-gui-thu` theo công thức 36h mới (`35` bot, `49` skill có thay đổi; cấp cao nhất sau chỉnh là `6`; bản sao lưu trước khi sửa tại `/tmp/db.json.before-practice-rescale.bak`).
- **Kiểm chứng:** `node --import tsx --test tests/skill-practice-tiers.test.ts` (**2/2 pass**), `npm run typecheck` (**0 lỗi**), xác minh `db.json` hợp lệ đủ 40/40 bot với `maxPracticeLv = 6`. Đã commit trên `main`, chưa push.

## 2026-12-13 · Hỗ trợ danh sách bản đồ hoạt động (`maps`) trong Kịch bản bot & tự đồng bộ không reset nhân vật

- **Thay đổi:**
  - `packages/shared/src/bots/index.ts`: thêm trường tùy chọn `maps?: number[]` vào `BotScenario` và chuẩn hóa trong `normalizeBotScenario` (khử trùng, lọc ID hợp lệ trong `MAPS`, bỏ hẳn trường khi rỗng).
  - `apps/server/src/dev/botAdmin.ts`: thêm `syncBotMaps()` và endpoint `POST /api/dev/bots/sync-maps` cập nhật `char.bot.setup.map` (tự chuyển `mode` khỏi `village` sang `training`/`town`/`both`), xóa `trainingReturn` cũ ngoài danh sách, rải đều `mapId` cho bot offline đang đứng ngoài danh sách mới, giữ nguyên toàn bộ cấp/trang bị/tiền/túi/kỹ năng.
  - `tools/bots/run.ts`, `tools/bots/runner/BotClient.ts`: khi kịch bản có `maps`, runner tự gọi `POST /api/dev/bots/sync-maps` trước khi vào game và thêm `enforceScenarioMaps()` chuyển map nếu bot đang đứng ngoài danh sách.
  - `tools/bots/ui/{SetupDialogs.ts,BotPanel.ts,botPanel.css}`: thêm mục **Bản đồ hoạt động (tùy chọn)** trong **3. Kịch bản chạy** với nút **Chọn bản đồ…** (cho phép chọn rỗng để dùng lại thiết lập từng bot) và **Xóa giới hạn**.
  - `tools/bots/data/farm-4-map-gui-thu.json`, `docs/bots-guide.md`, `tests/bot-map-confinement.test.ts`: thêm `"maps": [167, 77, 194, 24]` vào kịch bản farm 4 map, cập nhật hướng dẫn và bổ sung unit test `normalizeBotScenario` + `syncBotMaps`.
- **Kiểm chứng:** `node --import tsx --test tests/bot-map-confinement.test.ts` (**6/6 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `esbuild tools/bots/ui/main.ts` (**0 lỗi**), `git diff --check` (**0 lỗi**). Chưa commit.

## 2026-12-13 · Chuyển địa điểm bày bán Bot/Auto sang Tương Dương (`78`) & Phượng Tường (`1`) + sửa tên người nhận thư

- **Thay đổi:**
  - `tools/bots/runner/BotStallMarket.ts`, `packages/shared/src/bots/index.ts`, `packages/shared/src/auto/AutoPlay.ts`: đổi danh sách thành bày bán/đi chợ/duyệt sạp Dã Tẩu từ `[78, 37, 1]` sang `[78, 1]` (Tương Dương & Phượng Tường), dùng `pickLeastCrowdedCity` cho cả `allowedCities`.
  - `tools/bots/setup-farm-market-squad.ts`, `tools/bots/data/farm-4-map-gui-thu.json`, `tools/bots/data/thuong-nhan-bay-ban.json`: đổi `STALL_CITIES` / `mail.stallCities` sang `[78, 1]`, đồng thời sửa `mail.recipients` từ tên mặc định `BOT_ROSTER` sang đúng 30 tên nhân vật thật trong `db.json` (`charByOwner.get(b.id)?.name`).
  - `tests/datau-item-quest.test.ts`, `docs/rao-ban.md`: cập nhật test duyệt sạp 2 thành `[78, 1]` và tài liệu.
- **Kiểm chứng:** `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `node --import tsx --test tests/bot-social-lifecycle.test.ts tests/datau-item-quest.test.ts tests/mail-system.test.ts tests/city-bazaar.test.ts` (**23/23 pass**), kiểm tra đối chiếu `farm-4-map-gui-thu.json` với `apps/server/data/db.json` (`matchedRecipients: 30, missingRecipients: 0`).

## 2026-12-13 · Hệ thống Hộp thư (Mail) & Đội hình 40 Bot Farm 4 Map gửi đồ + 30 Bot Thương nhân

- **Thay đổi:**
  - `packages/shared/src/protocol.ts`, `apps/server/src/account/db.ts`, `apps/server/src/world/mail.ts`, `apps/server/src/net/MapRoom.ts`: thêm cơ chế Hộp thư (`MAIL_LIMITS`, `C2S.mailList/mailSend/mailClaim/mailDelete`, `S2C.mailInbox/mailResult`) dùng chung cho người chơi lẫn bot; gửi/nhận vật phẩm (tối đa 12 món/thư, chặn Lệnh bài & Thổ Địa Phù, chặn khi đang bày bán) + ngân lượng nguyên tử, thông báo cross-room khi người nhận online.
  - `apps/client/src/{state/mail.ts,net/room.ts,game/ports.ts,game/WorldScene.ts}`, `apps/client/src/ui/{windows/mail.ts,windows/mail.css,hud/quickbar.ts,hud/quickbar.css,hud/Hud.ts}`: thêm cửa sổ Hộp thư (Hộp thư đến + Soạn thư responsive cho Web/Desktop/Mobile) và nút **Thư** kèm badge số thư chưa đọc/chưa nhận trên Quickbar.
  - `packages/shared/src/{bots/index.ts,bots/social.ts,auto/AutoPlay.ts}`, `tools/bots/runner/{BotMailRelay.ts,BotStallMarket.ts,BotClient.ts}`: thêm `BotMailConfig`, `isDaTauAccessory` / `shouldMailFarmItem` (giữ đồ tốt + nhẫn/ngọc bội/dây chuyền Dã Tẩu khỏi `sellJunk`), `BotMailRelay` (bot farm batch tối đa 12 món/gói giãn nhịp `>= 10s`; bot bán hàng tự nhận thư, mở sạp bất chấp trần 25% khi `forceStallSeller: true` và định giá cả đồ Dã Tẩu).
  - `tools/bots/{setup-farm-market-squad.ts,data/farm-4-map-gui-thu.json,data/thuong-nhan-bay-ban.json,data/.assignments.json}`, `apps/server/src/world/botSetup.ts`: tạo 2 kịch bản Bot Tool và script nâng 40 bot cấp 1 lên cấp 70 (vũ khí cấp 7 tốc độ đánh 30 + băng sát 70 + ngựa cấp 60 `horse-28` + giày tốc chạy 35% + đủ bộ xanh ngũ hành) + 30 bot cấp 1 lên cấp 20 đứng 3 thành chính.
  - `tests/mail-system.test.ts`: bổ sung unit test cho server Mail, bộ lọc đồ Dã Tẩu và `BotMailRelay`.
- **Kiểm chứng:** `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `node --import tsx --test tests/mail-system.test.ts tests/city-bazaar.test.ts` (**8/8 pass**); chạy thử `setup-farm-market-squad.ts` trên bản sao DB tạm `/tmp/jx-farm-squad-test/db.json` xác nhận đủ 40 bot lv 70 + 30 bot lv 20. **Lưu ý:** chưa chạy `setup-farm-market-squad.ts` vào `apps/server/data/db.json` thật vì server `:2567` đang chạy live (cần tắt server → chạy script → khởi động lại server + Bot Tool). Chưa commit.

## 2026-12-13 · Phối hợp bot săn Boss Sát Thủ qua chat tại chỗ, bubble & hàng đợi tuần tự

- **Thay đổi:**
  - `packages/shared/src/protocol.ts`, `apps/server/src/net/MapRoom.ts`, `apps/client/src/game/actors/ActorView.ts`, `apps/client/src/game/WorldScene.ts`: thêm chat tại chỗ `C2S.say` / `S2C.said` (`SAY`: tối đa `80` ký tự, giãn nhịp `1200ms`, tầm `700` iso px, bubble trên đầu `5s` + log `[Quanh đây]`).
  - `packages/shared/src/activities/{satthu,types}.ts`, `apps/server/src/world/activities.ts`: thêm `satthuAssist` (nhận cùng boss với người đang giữ nhiệm vụ ở gần) và cửa sổ thưởng `60s` (`SATTHU_REWARD_RANGE = 1500`) khi người chơi chết hoặc rời đội ngay trước lúc boss chết.
  - `tools/bots/runner/SatThuParty.ts`, `packages/shared/src/auto/AutoPlay.ts`, `tools/bots/runner/{BotClient,behaviors}.ts`, `tools/bots/run.ts`: thêm `SatThuPartyCoordinator` — tuyển `1–3` bot rảnh ở thành (tổng đội `2–4` người, ghép chéo bậc 80/90, loại trừ bot bày sạp/ngoài bãi/instance/`< 80`), ghép vào phiên đang tuyển cùng thành trước khi tạo mới, xếp đội hình vòng tròn cách đều `≥ 50` px, hội thoại bubble, xuất phát nhanh sau `10s` khi thành hết bot rảnh; quá `3` phút không tìm đủ đội hoặc hủy nhiệm vụ quá khó (Sát Thủ / Dã Tẩu) thì tự hủy và chuyển sang luyện công `1` tiếng (`questGrindUntil`) rồi mới quay lại làm nhiệm vụ, hàng đợi tuần tự đổi công cho helper có nhiệm vụ riêng, lập đội ở map boss, `partySatThuBossId` trong `AutoPlay`, xử lý chết/hủy (`helperMaxDeaths = 2`, `ownerMaxDeaths = 3`).
  - `tests/satthu-party.test.ts`, `tests/activities.test.ts`, `docs/auto.md`: bổ sung unit test cho toàn bộ quy trình (kể cả case 2 bot cùng có quest ở Phượng Tường, timeout 3 phút & nghỉ 1 tiếng luyện công).
- **Kiểm chứng:** `npm run typecheck` **0 lỗi**; `node --import tsx --test tests/satthu-party.test.ts tests/activities.test.ts` **33/33 pass**; `npm run test:auto` không phát sinh lỗi mới (chỉ còn 2 lỗi sẵn có từ trước: `auto-behavior` Vũ Hồn và `training-return:68`). Chưa commit.

## 2026-12-12 · Lớp nhu cầu + định giá cho bot (chạy ở tool, không thêm việc cho server)

- **Thay đổi (chưa commit):**
  - `packages/shared/src/bots/needs/{build-profiles.json,index.ts}`: hồ sơ build mục tiêu theo ô/tuyến ngoại–nội công, `evaluateNeeds` / `bestSlotFor` / `upgradeGain` / `buildKindOf`. Chỉ tính dòng hiện + dòng ẩn đang sáng; cộng gộp hệ Dương `*_yan_*` và kháng tất cả như công thức game; trần làm chậm 77.
  - `packages/shared/src/formulas/pricing/index.ts` + `formulas/data/pricing.json`: `quoteItem` (sàn = giá NPC, trần = thu nhập/giờ × 4 giờ × 25 ngày). Đồ xanh: độ hiếm mô phỏng bằng chính `rollMagicLines`. Hoàng kim: pool boss / số món mỗi lần hạ × giờ mỗi lần hạ × √(1/P(gq ≥ g)). Có trộn giá thị trường `w = n/(n+k)`. Mọi hệ số là CHỌN, chỉnh trong JSON.
  - `tools/bots/runner/BotNeeds.ts`: đánh giá 30–60 giây/lần, không gửi lệnh. Chọn chế độ `earn` / `shop` / `content`; quyết định giữ, bán, giá bán, giá mua tối đa; trộn `autoKeepValuable` khi kiếm tiền.
  - `tools/bots/runner/EconomyTracker.ts`: đo thu nhập lúc luyện công ngoài thành (bỏ tiền bán đồ và khoảng tiền giảm), cập nhật ±20% sau ≥ 2 giờ, lưu `tools/bots/data/.economy.json` (gitignore).
  - `BotStallMarket.ts`: mua theo nhu cầu (gain ≥ 0,004, giá ≤ min(high × 1,25; 60% tài sản)), đổi KNB ở Kỳ Trân Các rồi mua. Đi chợ 6 phút / 4 sạp, mỗi 15–25 phút khi ở chế độ shop. Bày bán chỉ món không cần, giá do bot tự tính, rao KNB khi ≥ 5 triệu. `BotProgression.findBetterEquip` mặc đồ theo nhu cầu. `BotClient` rao `tradePost` với giá tự tính (bỏ `autoPrice`; nhánh server giữ để tương thích test).
  - `apps/client/src/ui/windows/bazaar.{ts,css}`: nút **Đề xuất** trong hộp Định giá (tính trên máy người chơi).
  - `tools/bots/needs-report.ts` (`npm run bots:needs`): báo cáo chạy khô, chỉ đọc DB.
  - `tests/bot-needs.test.ts` (đã nối vào `test:market`); tài liệu `docs/research/bot-needs-spec.md`, cập nhật mục 5 và 8 của `item-pricing-spec.md`.
- **Kiểm chứng:** `tests/bot-needs.test.ts` 6/6. Bộ liên quan (bot-social-lifecycle, bot-team, city-bazaar, market-pricing, starter-village) 45/45. `npm run test:market` 19/19. `npm run typecheck` 0 lỗi. `npm run build` đạt. `test:bots` / `test:auto` chỉ còn các lỗi có sẵn (bots-tool thiếu `cap-40-69.json`, bot-roster chọn cân đối, auto-behavior:139 Vũ Hồn, training-return:68). Báo cáo chạy khô trên DB thật: bot cấp ≥ 150 hài lòng 54–72%, 43/49 ở chế độ shop. Chưa chạy runner thật trên server sau thay đổi (chưa đo `lệnh/s`).
- **Chạy thử đo (2026-12-13, server 2568 + bản sao DB, 30 bot, 15 phút/lượt):**
  - Hiệu năng: tắt (A) / bật (B2) lớp nhu cầu cho cùng số lệnh/giây (30,8 / 31,7) và cùng tick server (p99 2,18 / 2,16 ms).
  - Hành vi: 48 lần mặc đồ (không lặp), 57 món tự định giá lên 7 sạp, 6 chuyến đi chợ nhưng **0 lần mua**. Nguyên nhân: bot cấp thấp hết tiền (0–9 vạn), chợ mỏng.
  - Đã sửa giá: tính theo cấp yêu cầu của món, độ hiếm theo điểm hữu dụng.
  - Thêm công tắc `BOT_NEEDS=0` và dòng `[needs]` trong log runner. Chi tiết: `docs/research/bot-needs-spec.md` mục 11.
- **Còn mở:** định nghĩa "30 vạn/ngày"; runner chưa thu giá rao trên sạp để truyền `market`; hồ sơ build chưa tách theo hệ sát thương của chiêu; cần đo lại dài hơn có dấu vết từng chuyến đi chợ.

## 2026-12-12 · Cân bằng Boss Sát Thủ theo bậc 80/90 cho tổ đội 3–4 người

- **Thay đổi:** `packages/shared/src/activities/satthu.ts` (bỏ `SATTHU_BOSS_LEVEL/HP`, thêm `satThuBossStats`, `satThuTierForLevel`, `satThuBossTier`), `apps/server/src/world/activities.ts` (spawn theo bậc, nhận ngẫu nhiên đúng bậc, kháng 15%), `tests/activities.test.ts` (test 1b), `docs/auto.md`. Giữ cấp nhận tối thiểu 80 để không ảnh hưởng bot Dã Tẩu/luyện công.
- **Chưa đo:** hệ số `SATTHU_HP_MUL = 12` chưa kiểm chứng bằng DPS thực tế; chỉnh nếu 3–4 người vẫn quá khó/dễ.

## 2026-12-12 · Nhặt rác: tự rời đội nếu là đội trưởng, giữ đội không theo sau, gắn thẻ `[Nhặt rác]` & xoay vòng nhiều map

- **Thay đổi:**
  - `packages/shared/src/protocol.ts`, `apps/server/src/net/schema.ts`, `apps/client/src/state/actor.ts`: thêm `C2S.scavengeState`, `Actor.scavenging`, `ActorState.scavenging` và mở rộng `TrainMsg.excludeMaps`.
  - `packages/shared/src/auto/AutoPlay.ts` & `tools/bots/runner/BotClient.ts`, `apps/client/src/game/WorldScene.ts`: khi vào chế độ Nhặt rác, chỉ tự thoát tổ đội nếu là đội trưởng (và không gửi lời mời tạo đội mới ở bot), vẫn cho phép nhận lời mời vào đội khác nhưng luôn giữ `followingLeader = false` (không chạy theo đội trưởng); đồng bộ `scavengeState` lên server và xoay vòng qua các map đông người khác khi quá `45s` không có đồ nhặt hoặc `120s` ở 1 map (`excludeMaps`).
  - `apps/server/src/net/MapRoom.ts`: xử lý `C2S.scavengeState` (đồng bộ `sim.a.scavenging`, rời đội nếu đang làm đội trưởng) và cập nhật `resolveScavengeTarget()` hỗ trợ xoay vòng theo `excludeMaps`.
  - `apps/client/src/game/actors/ActorView.ts`: hiển thị hậu tố `[Nhặt rác]` cạnh tên nhân vật khi `s.scavenging` bật.
  - `tests/auto-scavenge-and-potions.test.ts` & `docs/auto.md`: bổ sung 3 test mới (tổng 7 test) và cập nhật tài liệu.

## 2026-12-12 · Sửa lỗi vùng điều hướng, entry, portal & spawns ngoài rìa đen map Điểm Thương sơn (`167`)

- **Nguyên nhân:** `apps/client/tools/gen-maps.ts` trước đó giữ mọi vùng liên thông `sizes[k] >= 2000` (non-city), nên 8 hố đất rìa ngoài vách núi tiếp giáp vùng đen (`voidAdj = 76..622`) trên map `167` vẫn được giữ; do map không có `traps.json`, `autoEntry()` rơi vào hố rìa ngoài ở giữa map (`14256, 5224`), kéo theo bot, 32/48 bãi quái và toàn bộ 14 đầu portal nằm ngoài vách núi.
- **Thay đổi:**
  - `apps/client/tools/gen-maps.ts`: cập nhật `maskBlackVoidFromMinimap()` trả thêm `voidMask`, `analyzeComponents()` tính `voidAdj`, và `autoEntry()` / `finalizeNav()` loại bỏ các thành phần rò rỉ tiếp giáp vùng đen (`voidAdj >= 20`) khi map có vùng sạch (`sz >= 1000 && voidAdj < 20`).
  - Chạy lại `gen:maps -- --nav 167` (`apps/client/public/assets/maps/167/nav.json` còn đúng 1 vùng đi bộ `68.893` ô trên đường núi chính; `packages/shared/src/maps/catalog.gen.ts` cập nhật `entry` về `16304, 7464`).
  - `packages/shared/src/maps/map-portals.json`: cập nhật lại toàn bộ 7 cổng đi từ `167` theo `maptraffic.ini` (`162, 168, 169, 170, 171×2, 332`) và 7 điểm đáp vào `167` cách cổng đi `107–128` iso px trên vùng đi bộ hợp lệ.
  - Chạy lại `gen:spawns -- 167` (`packages/shared/spawns/167.json` gồm 53 bãi giữ cấp `40–49` + Boss Hoàng Kim Đơn Tư Nam `746`, `53/53` bãi nằm trên nền hợp lệ, `0` bãi trên nền đen).

## 2026-12-12 · Giảm giá bí kíp còn 10 vạn, bãi train -30 cấp từ lv50+ & tập trung bot luyện skill 90

- **Thay đổi:**
  - `packages/shared/src/items/books.ts`: giảm `PRICE.learn` cho `book-learn-90`, `book-learn-120`, `book-learn-150` xuống `100_000` lượng (`10 vạn`); giữ nguyên `PRICE.master`.
  - `packages/shared/src/maps/training.ts` & `packages/shared/src/activities/datau.ts`: thêm `trainingLevelGap(level)` giữ chênh `15–20` cấp cho nhân vật `< 50` và nâng lên `30–35` cấp (`TRAINING_LEVEL_GAP_MIN = 30`, `TRAINING_LEVEL_GAP_MAX = 35`) từ cấp `50+` (áp dụng cả `trainingMapsForLevel`, `bestTrainingMap`, `isTrainingMapTooHard` và Dã Tẩu `pickTrainMap`).
  - `tools/bots/runner/{BotProgression,BotStallMarket}.ts`: thêm `tierSkillsForFaction` & `isBotFocusingSkillMastery`; bot cấp `≥ 80` đủ `10` vạn ở ngoài bãi chủ động về thành mua & học bí kíp, ưu tiên mua bí kíp trước giáp/ngựa (giữ tiền nếu chưa học xong tầng 90), và tạm hoãn bày sạp/dạo mua sạp cho tới khi học xong tầng 90 và luyện chiêu 90 chính đạt cấp `16`.
  - `tests/{bot-map-confinement,bot-social-lifecycle,starter-village-and-progression}.test.ts` & `docs/auto.md`: cập nhật và bổ sung test + tài liệu.

## 2026-12-12 · Tự hủy Dã Tẩu khi kẹt không tiến độ & Phương án A cho nhiệm vụ tìm vật phẩm

- **Thay đổi:**
  - `packages/shared/src/auto/AutoPlay.ts`: thêm `AUTO_DATAU_STALL_TIMEOUT_MS` (`kill/exp/money/item = 5 phút`, `map_find = 10 phút`), `daTauProgress` và helper `cancelDaTauQuest()`. Giữ `daTauStallVisitedCities` & `daTauProgress` qua `start()` (chỉ reset khi đổi nhiệm vụ hoặc `stop()`). Khi nhiệm vụ `item` không mua được ở Thợ Rèn lẫn sạp hàng 3 thành `[78, 37, 1]`, tự hủy ngay (không rơi sang `train()` gây lặp); mọi loại nhiệm vụ không tăng tiến độ quá ngưỡng cũng tự hủy qua `datauCancelShxt` / `datauCancel`.
  - `tests/datau-item-quest.test.ts` & `docs/auto.md`: bổ sung test Phương án A, test timeout `kill` (5 phút) / `map_find` (10 phút) và cập nhật tài liệu.

## 2026-12-12 · Chọn bãi luyện công & bản đồ Dã Tẩu thấp hơn 15–20 cấp, giải kẹt `trainingReturn` & reset Dã Tẩu bot

- **Thay đổi:**
  - `packages/shared/src/maps/training.ts`: đặt `TRAINING_LEVEL_GAP_MIN = 15`, `TRAINING_LEVEL_GAP_MAX = 20`, `TRAINING_STARTER_MAX_MID = 6.5`; cập nhật `trainingMapsForLevel()`, `bestTrainingMap()` và `isTrainingMapTooHard()` chọn bãi có cấp trung bình quái thấp hơn nhân vật `15–20` cấp (cấp `1–28` phân tán qua các bãi tân thủ `mid <= 6.5`).
  - `packages/shared/src/activities/datau.ts`: cập nhật `pickTrainMap()` ưu tiên bản đồ `Field`/`Cave` có `mid` thấp hơn nhân vật `15–20` cấp (fallback `<= lv - 15` rồi bãi thấp nhất cho cấp `10–28`); nhiệm vụ luyện công (`exp`/`money`) tiếp tục dùng Auto `train` tìm bãi `≥ 15` cấp thấp hơn.
  - `apps/server/src/world/trainingReturn.ts` & `apps/server/src/net/MapRoom.ts`: thêm `shouldBypassSavedTrainingReturn()` — khi bật `autoMap` (và bot không bị khóa map cố định) mà `trainingReturn` đang lưu map quá mạnh (`isTrainingMapTooHard`), `C2S.train` xóa điểm lưu cũ và chọn lại bãi phù hợp qua `resolveTrainingTarget()`; nâng ngưỡng giữ thôn trấn cho `mode === 'village'` lên `< 29`.
  - `apps/server/src/world/activities.ts` & `apps/server/src/dev/botAdmin.ts`: mở rộng `resetAllDaTau({ botsOnly, activeOnly })` và `POST /api/dev/activities/reset-datau` hỗ trợ reset riêng nhiệm vụ Dã Tẩu đang làm của bot.
  - `tests/{bot-social-lifecycle,bot-map-confinement,starter-village-and-progression}.test.ts` & `docs/auto.md`: cập nhật test theo ngưỡng `15–20` cấp và tài liệu.

## 2026-12-12 · Điều chỉnh EXP quái & bảng EXP lên cấp theo `volam-3005`

- **Thay đổi:**
  - `packages/shared/src/formulas/monster.ts`: thay đường cong EXP `standard.lua` trong `monsterExp(level, bossMul)` bằng bảng tầng thực nhận của `volam-3005` (`NPCEXP × 10`: `1–10: 1.500`, `11–20: 3.000`, `21–30: 5.000`, `31–40: 7.500`, `41–50: 10.000`, `51–60: 12.500`, `61–70: 15.000`, `71–80: 17.500`, `81–90: 20.000`, `91–100: 22.500`) và mở rộng từ `101–110: 24.000`, tăng `+2.500` mỗi 10 cấp tới `191–200: 46.500`. Giữ nguyên `monsterCurve()` (máu/AR/né/sát thương quái) và giữ `LEVEL.rate = 1` để không làm đổi `expOverride` Boss Hoàng Kim (`4.000.000`).
  - `packages/shared/src/formulas/level.ts`: bỏ `EARLY_LEVEL_EXP`, khôi phục `expToNext(level)` đọc thẳng `LEVEL_EXP` (`level_exp.txt` gốc) cho toàn bộ cấp `1–200`.
  - `docs/formulas/level.md` & `tests/starter-village-and-progression.test.ts`: cập nhật tài liệu, sửa test `expToNext` theo `LEVEL_EXP` gốc và bổ sung test kiểm chứng toàn bộ bảng tầng `monsterExp` (`1–200` và Boss xanh `×5`).
- **Kiểm chứng:** `node --import tsx --test tests/starter-village-and-progression.test.ts tests/golden-boss-exp.test.ts tests/server-event.test.ts tests/bot-realtime-report.test.ts` (**26/26 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-12 · Sửa tiếp tế thuốc, chế độ Nhặt rác (`autoScavenge`) & Bộ lọc trang bị nâng cao (`ItemFilter`)

- **Thay đổi:**
  - `packages/shared/src/items/filter/{types,validate,evaluate,describe,presets,index}.ts` & `packages/shared/src/items/index.ts`: xây dựng module `ItemFilter` thuần dữ liệu (AND trong nhóm, OR giữa các nhóm, kiểm tra khoảng `min–max` trực tiếp từ `MAGIC_ATTRIBS`, xử lý dòng ẩn ngũ hành qua `activeHidden`/`assume-lit`/`assume-dark`, đọc cả `def.gold.lines`, và bộ preset `PRESET_VALUABLE_DEFAULT` / `PRESET_HIGH_TIER`).
  - `packages/shared/src/auto/settings.ts` & `packages/shared/src/protocol.ts`: thêm `autoUseItemFilter`, `autoItemFilter`, `autoScavenge`, `autoScavengeMinMoney` (`5.000`), `autoScavengeTargetMoney` (`30.000`) vào `AutoSettings` / `normalizeAuto`, và mở rộng `TrainMsg.scavenge`.
  - `packages/shared/src/auto/AutoPlay.ts` & `apps/server/src/net/MapRoom.ts`:
    - Đảo `sellJunk()` lên bước 0 trước `buyPotions('hp')` / `buyPotions('mp')` trong `town()` và `townResupplyStep()`; `buyPotions()` chọn bậc hợp `maxHp`/`maxMp` và fallback hạ bậc/số lượng `n` khi thiếu ngân lượng.
    - Thêm `handleScavenge()` (tiếp quản khi nghèo, cưỡi ngựa, bỏ đánh quái, nhặt tất cả, đầy túi `>= 80%` về thành bán rồi quay lại cho tới khi đủ `autoScavengeTargetMoney`) và `resolveScavengeTarget()` trên server chọn map đông người nhất có cấp quái an toàn (`<= level`).
    - Export `shouldKeepBlueItem()` nối `ItemFilter` & `PRESET_VALUABLE_DEFAULT` vào `sellJunk()` (loại bỏ tình trạng giữ đồ xanh cấp thấp lởm).
    - Thêm `pushAutoConfigToOnline()` trong `MapRoom.ts` để đẩy cấu hình Auto nóng xuống bot đang online.
  - `apps/client/src/game/WorldScene.ts`, `apps/client/src/ui/windows/{itemFilterDialog.ts,itemFilterDialog.css,auto.ts,auto.css}`: thêm dialog cấu hình bộ lọc nâng cao (preset, kiểm lỗi `min–max`, xuất/nhập JSON) và mục cài đặt Nhặt rác trong tab Nhặt đồ.
  - `apps/server/src/dev/botAdmin.ts`, `tools/bots/runner/BotClient.ts`, `tools/bots/ui/{ItemFilterModal.ts,BotPanel.ts,botPanel.css}`, `tools/bots/data/{hanh-trinh-1-200,hanh-trinh-1-200-so-2}.json`: thêm endpoint `POST /api/dev/bots/sync-item-filter` (cập nhật DB + đẩy nóng cho bot online), modal lọc đồ + nút **Đồng bộ bộ lọc cho bot** trong `BotPanel`, và bật `autoScavenge` trong 2 kịch bản hành trình.
  - `tests/{item-filter,auto-scavenge-and-potions}.test.ts` & `docs/auto.md`: bổ sung 10 test case mới và cập nhật tài liệu.
- **Kiểm chứng:** `node --import tsx --test tests/item-filter.test.ts tests/auto-scavenge-and-potions.test.ts tests/auto-roam.test.ts tests/bot-combat-maintenance.test.ts tests/starter-village-and-progression.test.ts` (**48/48 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Đã commit trên `main`, chưa push.

## 2026-12-12 · Hiển thị lời mời tổ đội nhỏ gọn dưới bản đồ nhỏ (tối đa 3 lời mời FIFO)

- **Thay đổi:**
  - `apps/client/src/state/team.ts`: bổ sung `MAX_VISIBLE_TEAM_INVITES = 3`, `MAX_PENDING_TEAM_INVITES = 20`, `visibleTeamInvites()`, `dismissTeamInvite()`, và cập nhật `receiveTeamInvite()` giữ hàng đợi FIFO chặt chẽ (không đẩy/đảo lời mời đang hiển thị khi có lời mời trùng hoặc vượt quá 3).
  - `apps/client/src/ui/hud/{teamInvites.ts,teamInvites.css}`: tạo widget `TeamInviteHud` (`#hud-team-invites`) nhỏ gọn ngang bề rộng cột `#hud-top-right` (`208px`), hiển thị tối đa 3 lời mời kèm nút **Nhận** / **Từ chối** và nhãn `+<n> chờ` khi còn lời mời trong hàng đợi (lời mời chờ chỉ lên khi từ chối/xử lý lời mời đang hiện).
  - `apps/client/src/ui/hud/Hud.ts` & `apps/client/src/ui/windows/team.ts`: gắn `TeamInviteHud` ngay dưới `MinimapPanel` (trước `QuestTrackerHud`) và ẩn khi `Hud.hide()`; bỏ tự động bật cửa sổ `TeamWindow` (`this.toggle(true)`) khi nhận lời mời, đồng bộ hiển thị tối đa 3 lời mời FIFO và thông báo mỗi lời mời mới đúng 1 lần.
  - `tests/team-invitations.test.ts`: bổ sung test hàng đợi FIFO tối đa 3 lời mời, đẩy lời mời chờ sau khi từ chối, không ghi đè khi trùng/vượt ngưỡng, và kiểm tra nối `TeamInviteHud` / không tự bật `TeamWindow`.
- **Kiểm chứng:** `node --import tsx --test tests/team-invitations.test.ts tests/confirm-dialog.test.ts` (**7/7 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-12 · Hệ thống Hồ sơ Môn phái cho Bot (`faction-profiles.json`) & UI chỉnh sửa có icon chiêu thức (`:4568`)

- **Thay đổi:**
  - `packages/shared/src/bots/{faction-profiles.json,profiles.ts,index.ts}`: tạo hồ sơ luyện công mặc định theo khoảng cấp cho cả **13 môn phái** (`DEFAULT_BOT_FACTION_PROFILES`, `normalizeBotFactionProfiles`, `pickBotProfileRoute`, `resolveBotFactionProfile`). Mặc định **Thiếu Lâm** cấp `1–89` dùng duy nhất `#14` **Hàng Long Bất Vũ** trên ngựa (`mountMode: 'prefer_mounted'`, `weaponMode: 'none'`, `autoRotate: false`); từ cấp `90–200` tự chia đều 3 nhánh **Đao / Côn / Quyền** theo tên bot.
  - `tools/bots/runner/{BotClient.ts,BotProgression.ts}`, `tools/bots/run.ts`, `apps/server/src/{net/MapRoom.ts,dev/botAdmin.ts}`: nối `resolveBotFactionProfile` vào chọn chiêu chính, giữ ngựa khi dùng chiêu cưỡi ngựa, bỏ qua vũ khí khi `weaponMode: 'none'`, truyền `route` cho `C2S.suggest`, nạp `tools/bots/data/faction-profiles.json` khi khởi động và đồng bộ nóng qua `GET/PUT /api/dev/bots/faction-profiles`.
  - `tools/bots/{ProfileRoutes.ts,server.ts,README.md}` & `tools/bots/ui/{BotFactionProfiles.ts,BotPanel.ts,botPanel.css}`: thêm nút **Hồ sơ Môn phái** trên header Bot Manager (`:4568`), modal chọn 13 môn phái theo khoảng cấp, chọn nhiều nhánh để chia đều, và lưới **chọn chiêu chính ưu tiên có icon chiêu thức**, kèm `GET/PUT /api/faction-profiles` và `POST /api/faction-profiles/reset`.
  - `tests/bot-faction-profiles.test.ts`: kiểm chứng đủ 13 môn phái, chia đều 3 nhánh Thiếu Lâm 90+, Thiếu Lâm `1–89` đánh `#14` trên ngựa không cần vũ khí dù đã học `#271`/`#20`, nhánh Đao/Côn/Quyền 90+, và API `ProfileRoutes`.
- **Kiểm chứng:**
  - `node --import tsx --test tests/bot-faction-profiles.test.ts tests/bot-combat-maintenance.test.ts tests/starter-village-and-progression.test.ts tests/bots-tool.test.ts`: **31/32 pass** (`bot-faction-profiles`, `bot-combat-maintenance`, `starter-village-and-progression` pass 100%; 1 fail sẵn có ngoài phạm vi tại `tests/bots-tool.test.ts:17` thiếu `cap-40-69.json`).
  - `npm run typecheck`, `npm run build`, `git diff --check`, và `esbuild` bundle `tools/bots/ui/main.ts`: **0 lỗi**. Chưa commit/push.

## 2026-12-12 · Bot Thiếu Lâm, Thiên Vương, Thiên Nhẫn Thương pháp chỉ dùng 1 chiêu chính khi luyện công

- **Thay đổi:**
  - `packages/shared/src/bots/index.ts`: thêm `BOT_SUPPORT_ATTACK_SKILLS` (`[20, 40]` — Sư Tử Hống, Đoạn Hồn Thích), `isBotSupportAttack()`, và `isBotSingleSkillGrind(faction, levels, weaponType)` nhận diện toàn bộ bot Thiếu Lâm (`shaolin`), Thiên Vương (`tianwang`), và Thiên Nhẫn Thương pháp (`tianren` tuyến `spear` hoặc cầm Thương `weaponType === 3`).
  - `tools/bots/runner/BotClient.ts`: ép `autoRotate: false` trong `autoSettings` khi `isSingleSkillGrind()` là `true`; `layoutBar()` chỉ đặt duy nhất 1 chiêu tấn công chính mạnh nhất lên tay trái/phím (ưu tiên bỏ qua `#20`/`#40` để không dùng nhầm chiêu bổ trợ và vẫn giữ `prepareCombat`/`prefersMountedCombat` tự xuống ngựa); đồng bộ lại `C2S.autoConfig` tối đa 1 lần khi `autoRotate` đổi trạng thái sau khi nhận `S2C.skills`/`S2C.inventory`.
  - `tools/bots/runner/BotProgression.ts`: cập nhật `requiredWeaponType()` ưu tiên bỏ qua `isBotSupportAttack()` để bot Thiên Vương cấp 40–59 không bị `#40` Đoạn Hồn Thích làm trả về `null` và tháo thương.
  - `apps/server/src/net/MapRoom.ts` & `apps/server/src/dev/botAdmin.ts`: ép `autoRotate: false` cho bot thuộc `isBotSingleSkillGrind` trong `onJoin` và `C2S.autoConfig`, đồng thời bổ sung `POST /api/dev/bots/sync-auto-rotate` để đồng bộ hàng loạt trong DB.
  - `tests/{bot-combat-maintenance,starter-village-and-progression}.test.ts` & `docs/auto.md`: bổ sung test cho `isBotSingleSkillGrind`, `Grind` không xoay chiêu ở Thiếu Lâm/Thiên Vương/Thiên Nhẫn Thương (giữ nguyên xoay chiêu ở Ma Nhẫn), đồng bộ `C2S.autoConfig`, `requiredWeaponType` Thiên Vương lv40–59, và cập nhật tài liệu.
- **Kiểm chứng:**
  - `node --import tsx --test tests/bot-combat-maintenance.test.ts tests/starter-village-and-progression.test.ts tests/auto-behavior.test.ts tests/bot-tactical-skills.test.ts`: **82/83 pass** (1 fail sẵn có ngoài phạm vi tại `tests/auto-behavior.test.ts:139` cho `Vũ Hồn`).
  - `npm run typecheck`, `npm run build`, `git diff --check`: **0 lỗi**. Chưa commit/push.

## 2026-12-12 · Auto/Bot chọn bãi luyện công có quái thấp hơn 5–10 cấp

- **Thay đổi:**
  - `packages/shared/src/maps/training.ts`: thêm `TRAINING_LEVEL_GAP_MIN = 5`, `TRAINING_LEVEL_GAP_MAX = 10`, tính cấp trung bình quái trên map `mapMidLevel(t) = (t.lo + t.hi) / 2`, và cập nhật `trainingMapsForLevel()` / `bestTrainingMap()` ưu tiên chọn bãi luyện công có cấp trung bình quái thấp hơn nhân vật ít nhất `5` cấp (rơi vào khoảng `5–10` cấp theo tầng map; cấp `1–9` phân tán qua các bãi tân thủ thấp nhất).
  - `apps/server/src/net/MapRoom.ts`: trong `resolveTrainingTarget()`, nới ngưỡng giữ thôn trấn cho bot `mode === 'village'` từ `level < 10` lên `level < 15` để tránh nhảy qua lại giữa thôn trấn ở cấp 10–18.
  - `tests/{bot-social-lifecycle,bot-map-confinement}.test.ts` & `docs/auto.md`: cập nhật test phân tán/chọn bãi theo mức chênh 5–10 cấp, bổ sung test mốc cấp thấp `1–9` & biên `19/29/30/40`, và cập nhật tài liệu.
- **Kiểm chứng:** `node --import tsx --test tests/bot-social-lifecycle.test.ts tests/bot-map-confinement.test.ts tests/starter-village-and-progression.test.ts` (**24/24 pass**), `npm run test:auto` (**99/101 pass**; 2 fail có sẵn ngoài phạm vi tại `tests/auto-behavior.test.ts:139` Vũ Hồn và `tests/training-return.test.mts:68`), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-12 · Bổ sung checkbox "Tự mời tổ đội" (`autoInviteTeam`) trong cửa sổ Auto

- **Thay đổi:**
  - `packages/shared/src/auto/{settings,AutoPlay}.ts`: thêm `autoInviteTeam: boolean` (mặc định `false`) vào `AutoSettings` / `DEFAULT_AUTO`; thêm `AUTO_TEAM_INVITE_GAP_MS = 5000`, `AUTO_TEAM_INVITE_TARGET_GAP_MS = 60_000`, `AutoHost.{teamState,teamInvite}` và `AutoPlay.maybeInviteTeam()` mời người chơi sống chưa có đội gần nhất cùng bản đồ (khi chưa có đội hoặc đang là đội trưởng còn chỗ, ngoài vùng an toàn, không trong Tống Kim / bày sạp).
  - `apps/client/src/ui/windows/auto.ts`, `apps/client/src/game/WorldScene.ts`, `tools/bots/ui/BotPanel.ts`: thêm checkbox **Tự mời tổ đội** (`data-set="autoInviteTeam"`) vào mục **Tổ đội** của tab **Bãi luyện**, nối `teamState`/`teamInvite` trong `WorldScene` và bổ sung nhãn `autoInviteTeam` trong `AUTO_LABELS`.
  - `tests/auto-roam.test.ts` & `docs/auto.md`: bổ sung test `normalizeAuto` + `AutoPlay.maybeInviteTeam()` và cập nhật tài liệu.
- **Kiểm chứng:** `node --import tsx --test tests/auto-roam.test.ts tests/bot-team.test.ts`, `npm run typecheck`, `npm run build`, `git diff --check`. Chưa commit/push.

## 2026-12-12 · Bot tự động mời tổ đội độc lập & hành động theo đội trưởng (300 px)

- **Thay đổi:**
  - `packages/shared/src/bots/index.ts`: bỏ loại trừ lẫn nhau giữa `autoInviteTeam` và `autoAcceptTeam`, đặt mặc định `DEFAULT_BOT_ACTIVITIES` bật cả hai (`true, true`), và đặt mặc định kịch bản bot `autoFollowLeader: true, autoFollowLeaderRadius: 300` (giữ nguyên `DEFAULT_AUTO` cho người chơi).
  - `tools/bots/runner/{TeamInviter,BotClient}.ts`: thêm `initialDelayMs` (`0..6000 ms` khi bật cả mời & nhận) và `reset()` trong `TeamInviter`, bỏ chặn `!autoInviteTeam` khi nhận lời mời, và chặn mời/nhận khi bot đang bày sạp (`isStalling()`).
  - `packages/shared/src/auto/AutoPlay.ts` & `tools/bots/runner/BotStallMarket.ts`: khi là thành viên tổ đội có `autoFollowLeader: true` và đội trưởng cùng map (`leaderPos !== null`), bỏ qua nhiệm vụ riêng (Vượt Ải / Sát Thủ / Dã Tẩu), bỏ qua tự đổi map khi lên cấp (`autoMap`), và không tự tách đội về thành mở sạp hàng (`tryStartSellPlan`).
  - `tools/bots/ui/BotPanel.ts` & `tools/bots/data/{hanh-trinh-1-200,hanh-trinh-1-200-so-2}.json`: chuyển 3 radio tổ đội sang 2 checkbox độc lập (**Tự động mời tổ đội** & **Tự động nhận lời mời tổ đội**), bảo toàn `autoTeamUp`/`socialLifecycle` khi lưu, và bật `autoInviteTeam: true`, `autoFollowLeader: true`, `autoFollowLeaderRadius: 300` trong 2 kịch bản hành trình.
  - `tests/{bot-team,auto-roam,bot-social}.test.ts` & `docs/{auto,bots-guide}.md`, `tools/bots/README.md`: cập nhật test và tài liệu.
- **Kiểm chứng:** `node --import tsx --test tests/bot-team.test.ts tests/auto-roam.test.ts tests/bot-social.test.ts tests/bot-social-lifecycle.test.ts`, `npm run typecheck`, `npm run build`, `git diff --check`. Chưa commit/push.

## 2026-12-12 · Xóa các khu sinh quái gần cổng portal để tránh bot bước nhầm làm rời tổ đội

- **Thay đổi:**
  - `packages/shared/spawns/*.json` & `packages/shared/src/maps/spawn-levels.gen.ts`: quét toàn bộ 146 file spawn và xóa **146 khu sinh quái** nằm trong phạm vi `< max(600, r + portal.radius + 250)` iso px quanh cổng portal trên **69 bản đồ** (`0` bản đồ chỉnh tay `auto: false` bị ảnh hưởng, `0` bản đồ bị trống hết quái thường).
  - `apps/client/tools/gen-spawns.ts` & `apps/server/src/world/systems/spawner.ts`: thêm `PORTAL_AVOID_ISO = 600` vào vòng chọn `spots` của `gen-spawns.ts` và nâng ngưỡng tránh portal ở `randomCamp()` từ `450` lên `600` iso px để không sinh lại quái sát cổng portal.
  - `tests/map-portals.test.ts`: bổ sung test kiểm chứng toàn bộ `packages/shared/spawns/*.json` giữ khoảng cách an toàn với mọi portal và còn ít nhất 1 bãi quái thường.
- **Kiểm chứng:** `npm run test:map-portals` (**4/4 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-12 · Map Manager: hiển thị đủ 65 map `type === ""`, thêm bộ lọc loại map & sửa lỗi vùng đen `nav`/`spawns` trên 29 bản đồ

- **Thay đổi:**
  - `tools/map-manager/server.ts`: bỏ bộ lọc loại trừ `m.type === ""` trong `GET /api/bootstrap` và thêm `resolveManagerMapType()` phân loại chính xác 65 map có `type` rỗng từ `maplist.ini` (VD `145..152` *Tuyết Báo động tầng 1–8* → `'Cave'`, `136, 225..227, 321..322` → `'Field'`, `337, 464` → `'Others'`) để hiển thị đầy đủ trên sidebar và dropdown Map đích của Portal.
  - `tools/map-manager/ui/{index.html,main.ts,main.css}`: thay `<select id="map-type-filter">` bằng nhóm nút lọc nhanh `#map-type-filters` kèm bộ đếm (**Tất cả**, **Thành thị**, **Thôn trấn**, **Luyện công**, **Hang động**, **Môn phái**, **Chiến trường**, **Đơn đấu**, **Khác**).
  - `apps/client/tools/gen-maps.ts`: thêm `maskBlackVoidFromMinimap()` lọc bỏ các ô vùng đen thuần ngoài bản đồ trước khi chọn `entry` và phân chia thành phần liên thông; cập nhật `autoEntry()` ưu tiên thành phần chứa nhiều `traps` nhất (và tâm trọng số của thành phần cho non-city); giữ đa khu vực chơi được (`trapCount > 0 && size >= 100` hoặc `size >= 2000`) cho non-city để không cắt phòng hang/đảo núi phụ.
  - Chạy lại `gen:maps -- --nav` và `gen:spawns` cho 29 bản đồ bị lỗi vùng đen (`74, 120, 124, 125, 126, 129, 135, 141, 143, 150, 151, 158, 167, 168, 172, 173, 178, 180, 181, 182, 193, 194, 195, 196, 198, 200, 203, 204, 207`), cập nhật `catalog.gen.ts`, `spawn-levels.gen.ts` và đồng bộ lại `147` đầu portal bị chặn trong `packages/shared/src/maps/map-portals.json` (`74` đầu đi + `73` đầu đến).
  - `tests/map-manager-routes.test.ts` & `tools/map-manager/README.md`: bổ sung kiểm thử map `151, 225, 337`, `#map-type-filters` và cập nhật README.
- **Kiểm chứng:**
  - Quét toàn bộ `178` bản đồ: **`inverted=0, leaked=0, fixedBad=0`**; kiểm tra `map-portals.json`: **`Remaining blocked endpoints: 0`**.
  - `npm run test:map-manager`: **11/12 pass** (1 fail có sẵn ngoài phạm vi tại `tests/map-manager.test.ts:84` `'grocer' !== undefined`; toàn bộ test mới trong `tests/map-manager-routes.test.ts` pass).
  - `npm run test:map-portals` (**3/3 pass**), `npm run typecheck` (**0 lỗi**), `npm run build` (**thành công**), `git diff --check` (**0 lỗi**). Chưa commit/push.

## 2026-12-12 · Giữ tổ đội khi dùng Thổ Địa Phù & Trở lại bãi luyện công; rời tổ đội khi đi Xa phu / Portal / đổi bãi

- **Thay đổi:**
  - `apps/server/src/world/{teams.ts,World.ts,inventory.ts,systems/portals.ts}` & `apps/server/src/net/MapRoom.ts`: mở rộng `WorldHooks.transfer(..., opts?: { keepTeam?: boolean })` và thêm `teamLeaveInPlace()` cho portal cùng map. Chỉ giữ tổ đội khi dùng **Thổ Địa Phù** (`useTownPortal`) và **Trở lại bãi luyện công** (`C2S.train` với `returnPrevious: true` có `saved.point`); mọi trường hợp chuyển map / bước vào portal (kể cả cùng map) / dùng Xa phu / tải lại cùng map / đổi bãi mới đều tự động rời tổ đội ngay.
  - `tools/bots/runner/{BotClient.ts,BotProgression.ts}` & `apps/client/src/game/WorldScene.ts`: `goTown()` và luồng về thành mua vũ khí ưu tiên dùng `TOWN_PORTAL_ID` (`C2S.use`) nếu có trong hành trang, chỉ fallback `C2S.teleport` khi không có Thổ Địa Phù.
  - `tests/team-map-transfer.test.ts` & `docs/pk-and-team.md`: bổ sung kiểm thử Thổ Địa Phù / Trở lại bãi giữ đội, Portal (cùng & khác map) rời đội, chia sẻ EXP tổ đội chỉ trong cùng 1 bản đồ (`shareKillExp`), và cập nhật tài liệu.
- **Kiểm chứng:** `node --import tsx --test tests/team-map-transfer.test.ts tests/activities.test.ts tests/team-invitations.test.ts tests/bot-team.test.ts` (**33/33 pass**).

## 2026-12-12 · Chia đều tỉ trọng rơi 10 ô trang bị (10%/ô) & ghi nhận task độ hiếm thuộc tính (chưa triển khai)

- **Thay đổi:**
  - `packages/shared/src/formulas/drops.ts`: sửa `rollEquipmentFromTable()` để gom nhóm các dòng trang bị thường (`genre = 0`, không phải Hoàng Kim) theo `detail` rồi chọn đều `1/10` (`10%` mỗi ô trong 10 ô `DETAIL_KINDS`, giống `volam-3005`), sau đó mới chọn mẫu `particular` theo trọng số `rate` nội bộ của ô (giữ nguyên chia `1/7` cho Triền Thủ ở ô `melee`).
  - `tests/drop-config.test.ts`: bổ sung test `rollEquipmentFromTable` trên `dropTableFor(90)` và `dropTableFor(25)` (`20.000` lượt với PRNG tất định), xác nhận cả 10 ô nằm trong `[8,5%, 11,5%]` và vẫn rơi Triền Thủ (`melee-6-*`).
  - `docs/formulas/drops.md`, `docs/decisions.md`, `tasks/BACKLOG.md`: cập nhật luật chia đều `10%`/ô (`VT8`) và thêm mục **`VT13` (Chưa triển khai)** cho việc tính độ hiếm dòng thuộc tính đồ xanh chuẩn theo trọng số (`rollMagicLines` hiện tại còn nhánh fallback bốc đều làm phẳng độ hiếm).
- **Kiểm chứng:** `node --import tsx --test tests/drop-config.test.ts` (**8/8 pass**), `git diff --check` (**0 lỗi**), `npm run typecheck` pass `packages/shared` (báo 1 lỗi sẵn có ngoài phạm vi tại `apps/server/src/world/inventory.ts:6` `'SHOP_ITEMS' is declared but its value is never read`). Chưa commit/push.

## 2026-12-12 · Tình trạng hiện tại & Ghi chú phiên kế tiếp

- **Đã hoàn thành và commit trên `main`:**
  - Đồng bộ số người online (`S2C.online`) trên thanh chat bar theo chu kỳ **60 giây/lần** (`ONLINE_SYNC_INTERVAL_MS = 60_000`) và chống ghi đè DOM/Store thừa ở client khi số không đổi.
  - Giới hạn trần ngân lượng nhiệm vụ Dã Tẩu (`DATAU_MONEY_MAX = 5_000`) & di trú quest cũ vượt trần (`datau.ts`, `activities.ts`).
  - Thêm kịch bản bot `tools/bots/data/hanh-trinh-1-200-so-2.json` và ghi nhận backlog `BT11` (nhu cầu mua sắm của bot + điểm hài lòng) trong `tasks/BACKLOG.md`.
  - Chuyển `90%` bot bán đồ từ rao chat sang **bày bán sạp hàng tại 3 đại thành chính** (Tương Dương `78`, Biện Kinh `37`, Phượng Tường `1` rải 2 khu Chủ dược điếm), thời lượng `3–4 giờ`, giãn cách không đè vị trí và bot mua chạy lại gần mở/mua sạp qua packet trực tiếp (`BotStallMarket`, `BotClient`).
  - Hệ thống thuế sạp hàng (Thành thị `5%`, Thôn trấn `10%` nộp về 7 thành thị chủ quản có trường Thái Thú trống) + NPC **Quan Thuế** & `CityTaxWindow`.
  - **Đợt 2** (chế độ xã hội & kinh tế bot): phân tán bản đồ luyện công theo mật độ (`trainingMapsForLevel` + `resolveTrainingTarget`), bot cấp ≥ 20 tự bày bán và dạo mua đồ sạp hàng (`BotStallMarket`), vòng đời Online/Rest/Offline tự nhiên & chat ngữ cảnh (`BotLifecycle`).
  - Tổ đội: tự động thoát tổ đội khi bị chết hoặc khi đổi bản đồ (`teamOffline(..., true, 'đã chuyển bản đồ')`).
  - Bot UI: bộ lọc theo Level (`>` / `<`) trong mục **1. Chọn nhân vật** (`levelFilter.ts`, `BotPanel.ts`).

## 2026-12-12 · Chuyển 90% bot bán đồ sang bày bán sạp hàng tại 3 thành chính

- **Thay đổi:**
  - `tools/bots/runner/BotStallMarket.ts`:
    - Sửa 3 lỗi lệch giao thức với `apps/server/src/world/stalls.ts`: gửi `C2S.stallPrice` theo `uid` (thay vì `slot`), tra giá `S2C.stallDetail` theo `detail.prices[item.uid]`, và gửi `C2S.stallBuy` đúng `{ sellerCharId, uid, price, currency }`.
    - Thêm `isStallSellerBot()` chia `90%` bot bày bán sạp hàng / `10%` giữ rao chat `C2S.tradePost`; thêm `StallCoordinator` giữ trần `<= 25%` bot mở sạp đồng thời (`min 3`), phân bố đều về 3 thành chính (`78` Tương Dương & `37` Biện Kinh quanh Dã Tẩu; `1` Phượng Tường rải đều 2 khu Chủ dược điếm), đứng bán **3–4 giờ** (`STALL_DURATION_RANGE_MS`).
    - Thêm `findSpaciousStallSpot()` quét vòng tròn đồng tâm (`180..780 px`) trong vùng an toàn, bảo đảm cách NPC `>= 140 px`, cách sạp khác & điểm đặt chỗ `>= 150 px`, và kiểm tra lại khoảng cách thực tế sau khi chạy tới trước khi `stallOpen`.
    - Luồng dạo chợ (`PendingShop`): bot chạy lại gần sạp (`~80 px`), dừng `1.2–1.8s` rồi gọi `C2S.stallInspect` → `C2S.stallBuy` (áp dụng cho cả sạp người chơi thật).
  - `tools/bots/runner/BotClient.ts`: nối `isStallSellerBot()` vào `LootAnnouncer` và `updateSocial()`, thêm cờ `transferring` để giữ nguyên `sellPlan` khi bot teleport từ bãi train về thành bày bán (`onMapChanged`).
  - `tests/bot-social-lifecycle.test.ts` & `docs/rao-ban.md`: bổ sung kiểm thử tỷ lệ `90/10`, tích hợp trực tiếp với `stalls.ts` (`stallSetPrice`/`stallOpen`/`inspectStall`/`stallBuy`/`stallClose`), giãn cách không đè vị trí & rải 2 khu Phượng Tường, trần `StallCoordinator` và cập nhật tài liệu.
- **Kiểm chứng:** `node --import tsx --test tests/bot-social-lifecycle.test.ts tests/city-bazaar.test.ts` (**11/11 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Đã commit trên `main`, chưa push.

## 2026-12-11 · Đồng bộ số người online ở thanh chat bar mỗi 60s một lần

- **Thay đổi:**
  - `apps/server/src/world/chat.ts`: thêm `ONLINE_SYNC_INTERVAL_MS = 60_000` và `broadcastOnlineCount()`; bỏ phát `S2C.online` tức thời trong `chatOnline()`/`chatOffline()` và chuyển sang bộ đếm định kỳ `setInterval(..., 60_000)` quản lý theo vòng đời `rooms` trong `chatRoomOpen()` (tự hủy khi không còn room).
  - `apps/server/src/net/MapRoom.ts`: giữ gửi `S2C.online` một lần lúc `onJoin` để người chơi mới vào thấy ngay số người online, sau đó đồng bộ định kỳ mỗi 60s.
  - `apps/client/src/{state/chat.ts,net/room.ts,ui/hud/chat.ts}`: thêm `receiveOnlineCount()` chỉ gọi `chatOnlineCount.set(n)` khi giá trị thực sự thay đổi và chỉ cập nhật `#chat-online` `textContent` khi chuỗi hiển thị khác trước, tránh nhấp nháy DOM.
  - `tests/online-sync.test.ts`: kiểm chứng chu kỳ phát `S2C.online` mỗi 60s, dừng timer khi đóng hết room và logic `receiveOnlineCount()`.
- **Kiểm chứng:** `node --import tsx --test tests/online-sync.test.ts` (**2/2 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Đã commit trên `main`, chưa push.

## 2026-12-11 · Bot UI: thêm bộ lọc theo Level (`>` / `<`) ở mục Chọn nhân vật

- **Thay đổi:**
  - `tools/bots/ui/levelFilter.ts`: tách hàm thuần `matchesLevelFilter(level, op, rawValue)` hỗ trợ toán tử `>` (lớn hơn) và `<` (nhỏ hơn), giữ nguyên danh sách khi input rỗng.
  - `tools/bots/ui/{BotPanel.ts,botPanel.css}`: thêm `#bl-level-op` (`>` / `<`) và `#bl-level-val` (nhập số level) ngay trong hàng lọc mục **1. Chọn nhân vật**, nối vào `filtered()` để đồng bộ cả bảng, bộ đếm kết quả và **Chọn nhanh**.
  - `tests/bot-level-filter.test.ts`: kiểm chứng logic `matchesLevelFilter` và DOM/wiring trên `BotPanel.ts`.
- **Kiểm chứng:** `node --import tsx --test tests/bot-level-filter.test.ts` (**2/2 pass**), `npm run typecheck`, `git diff --check`. Chưa commit/push.

## 2026-12-11 · Tổ đội: tự động thoát tổ đội khi bị chết hoặc đổi bản đồ

- **Thay đổi:**
  - `apps/server/src/world/teams.ts`: mở rộng `teamOffline(charId, sim, immediate, reason)` và thêm `teamLeaveOnMapChange(charId, sim)` với lý do `'đã chuyển bản đồ'` (giữ nguyên `teamLeaveOnDeath()` gọi ở `combat.ts:284` khi tử vong).
  - `apps/server/src/net/MapRoom.ts`: trong `transfer()`, nếu `mapId !== this.state.mapId` (đổi sang bản đồ khác) thì gọi `teamOffline(sim.charId!, sim, true, 'đã chuyển bản đồ')` để thoát tổ đội ngay (chuyển quyền đội trưởng cho đồng đội gần nhất nếu còn ≥ 2 người, hoặc giải tán nếu chỉ còn 1 người).
  - `tests/activities.test.ts` (test 18) & `docs/pk-and-team.md`: cập nhật kiểm chứng và tài liệu luật thoát tổ đội khi chết / đổi bản đồ.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts tests/team-invitations.test.ts tests/bot-team.test.ts`, `npm run typecheck`, `git diff --check`. Chưa commit/push.

## 2026-12-11 · Đợt 2: Phân tán bãi train, Bot tự bày bán/dạo mua sạp hàng, Vòng đời xã hội & Chat ngữ cảnh

- **Thay đổi:**
  - `packages/shared/src/maps/training.ts` & `apps/server/src/net/MapRoom.ts`: bổ sung `trainingMapsForLevel()` và `resolveTrainingTarget(..., populationOf?)` (kèm `pickLeastCrowdedMap`) để phân tán bot sang bản đồ ít người chơi nhất trong cùng tầng cấp (thay vì dồn 100% vào một map như Kim Quang Động) và giữ nguyên map nếu bot đã ở trong tầng phù hợp.
  - `tools/bots/runner/BotStallMarket.ts`, `tools/bots/runner/BotClient.ts`, `tools/bots/runner/behaviors.ts`:
    - Bot cấp ≥ 20 ở vùng an toàn thành thị/thôn trấn tự xuống ngựa, dịch khỏi NPC (`> 110 px`), định giá (`C2S.stallPrice` từng món ≥ 1600 ms/lệnh) và mở sạp (`C2S.stallOpen`) trong 3–6 phút (tạm dừng `AutoPlay` khi đang bán).
    - Bot tự dạo xem các sạp đang mở trong vùng an toàn (kể cả sạp của người chơi thật) qua `C2S.stallInspect` → `S2C.stallDetail` và tự mua món trang bị nâng cấp (`C2S.stallBuy`) khớp loại vũ khí đang dùng và giá hợp lý (`<= 1.35×` định giá).
  - `packages/shared/src/bots/index.ts`, `tools/bots/data/hanh-trinh-1-200.json`, `tools/bots/runner/BotLifecycle.ts`: thêm tùy chọn `socialLifecycle?: boolean` (bật trong `hanh-trinh-1-200.json`), mô phỏng chu kỳ Online 40–75 phút rồi nghỉ offline 5–15 phút qua `BotClient.takeBreak()` (không tính là lỗi), kèm chat ngữ cảnh nhẹ khi vào tổ đội hoặc mua được đồ sạp (có throttle toàn cục).
  - `tests/bot-social-lifecycle.test.ts`: kiểm chứng phân tán map theo mật độ, chu trình bày bán & dạo mua của `BotStallMarket` (đảm bảo nhịp `< 30 msg/s`), vòng đời nghỉ giải lao và throttle chat ngữ cảnh.
- **Kiểm chứng:** `node --import tsx --test tests/bot-social-lifecycle.test.ts tests/city-bazaar.test.ts tests/starter-village-and-progression.test.ts tests/bot-team.test.ts` (**26/26 pass**), `npm run typecheck`, `npm run build`, `git diff --check`. Chưa commit/push.

## 2026-12-11 · Xa phu: thêm checkbox "Tìm tất cả" tìm trên toàn bộ bản đồ & tự động active tab khớp

- **Thay đổi:**
  - `apps/client/src/ui/windows/travelSearch.ts`: tách `foldTravelQuery()` và `resolveTravelSearch()` hỗ trợ tìm kiếm toàn cục (`searchAll`), tự động active tab chứa bản đồ khớp (ưu tiên khớp chính xác tên/ID → cùng một tab → khớp tiền tố → tab đang chọn), sắp xếp kết quả khớp chính xác và thuộc tab đang active lên đầu, đồng thời tôn trọng khi người dùng chủ động bấm chuyển tab (`manualTab`).
  - `apps/client/src/ui/windows/{travel.ts,travel.css}`: thêm checkbox `#travel-search-all` (**Tìm tất cả**) cạnh ô tìm kiếm `#travel-search` trong `.travel-search-row` và nối `resolveTravelSearch()` vào `TravelWindow.render()`.
  - `tests/travel-search.test.ts`: kiểm chứng `foldTravelQuery()`, `resolveTravelSearch()` (`searchAll` bật/tắt, tên có/không dấu, ID map `323` tách Phe Tống/Phe Kim, khớp 1 tab/nhiều tab, `manualTab`, rỗng/không khớp) và nối dây DOM/CSS của `TravelWindow`.
- **Kiểm chứng:** `node --import tsx --test tests/travel-search.test.ts` (**8/8 pass**), `node --import tsx --test --test-name-pattern="Điểm báo danh map 323" tests/tong-kim.test.ts` (**1/1 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-11 · Hỗ trợ ẩn nhân vật khỏi bảng xếp hạng & script reset bot ngoài Tống Kim

- **Thay đổi:**
  - `apps/server/src/account/{db.ts,rankings.ts,rankingRoutes.ts}`: thêm cờ `excludeFromRankings?: boolean` vào `CharacterRecord`, lọc bỏ ở `rankingSnapshot()` (cả online lẫn offline, cả Cấp độ lẫn Tài phú) và thêm `invalidateRankingsCache()`.
  - `apps/server/src/dev/botAdmin.ts`: thêm `POST /api/dev/bots/exclude-rankings` và `POST /api/dev/rankings/exclude` (gắn `excludeFromRankings`, flush DB và xóa cache BXH ngay lập tức).
  - `tools/bots/reset-non-tk-bots.ts`: script phân nhóm theo `BOT_ROSTER` + `.assignments.json`, ẩn BXH 57 bot `tong-kim-15-vs-15`, reset 161 bot còn lại về cấp 1 (`tan-thu-cap-1`) và giữ nguyên 100 bot `hanh-trinh-1-200`.
  - Đã áp dụng trên DB server: ẩn BXH 57 bot `tong-kim-15-vs-15` + 27 nhân vật test (`level >= 150`) và reset 161 bot còn lại về cấp 1.
  - `tests/rankings.test.ts`: bổ sung test `excludeFromRankings`, `POST /api/dev/bots/exclude-rankings` và `POST /api/dev/rankings/exclude`.
- **Kiểm chứng:** `node --import tsx --test tests/rankings.test.ts` (**7/7 pass**), `npm run typecheck` (**0 lỗi**), `git diff --check` (**0 lỗi**).

## 2026-12-11 · Hạ cấp bày bán về 20, thêm hệ thống Thuế Thành thị (5%) / Thôn trấn (10%), Thái Thú & NPC Quan Thuế

- **Thay đổi:**
  - `packages/shared/src/items/items.ts`: hạ `STALL_MIN_LEVEL = 20` (từ `60`).
  - `packages/shared/src/maps/city-tax.ts` & `packages/shared/src/{maps/index,protocol,npcs/towns}.ts`: thêm biểu thuế Thành thị `5%`, Thôn trấn `10%`, ánh xạ 10 thôn trấn về 7 thành thị chủ quản (`VILLAGE_TO_CITY`), cấu trúc `CityTreasuryRecord` (có sẵn trường Thái Thú `governorCharId`/`governorName`/`governorGuild` để trống chờ Công Thành Chiến), gói `C2S/S2C.cityTax` và NPC **Quan Thuế** (`action: 'cityTax'`) tại thành thị & thôn trấn.
  - `apps/server/src/{account/db,world/stalls,net/MapRoom}.ts`: thêm bảng `cityTreasuries` trong DB (`getCityTreasury`, `recordCityTax`), cho phép bày bán ở vùng an toàn thôn trấn (`canStallAt`), tự khấu trừ & ghi thuế vào thành thị chủ quản khi `stallBuy` thành công, và xử lý `C2S.cityTax`.
  - `apps/client/src/{state/cityTax,net/room,game/ports,game/WorldScene,ui/hud/Hud,ui/windows/cityTax}.ts`: thêm cửa sổ tra cứu Ngân khố, Thái Thú, biểu thuế & thống kê đóng góp từng thôn trực thuộc khi đối thoại NPC Quan Thuế.
  - `tests/city-bazaar.test.ts` & `docs/rao-ban.md`: cập nhật test cấp `20`, kiểm chứng thuế `5%` thành thị / `10%` thôn trấn đổ về Tương Dương (`78`) và trường Thái Thú trống.

## 2026-12-11 · Sửa lỗi bot cưỡi ngựa đánh tay không & tạo công cụ HTML lập lịch cộng kỹ năng mỗi 5 level

- **Thay đổi:**
  - `tools/bots/runner/BotClient.ts`: bỏ lọc bỏ chiêu `noHorse` trong `layoutBar()` để `this.left` luôn giữ kỹ năng tấn công mạnh nhất hợp vũ khí; khi gặp địch ở gần, bot tự xuống ngựa và dùng chiêu môn phái thay vì rơi về `BASIC_ATTACK = 1` trên ngựa.
  - `packages/shared/src/characters/{skill-milestones.json,suggest.ts}`: tách thứ tự ưu tiên `Trấn Phái → Chính lv10 → Chính tuyến → Phụ trợ (điểm dư)` và nối bảng mốc mỗi 5 level (`10..90`) vào `planSkills()`.
  - `tools/skill-planner.html`: công cụ HTML độc lập hiển thị đủ 13 môn phái, tất cả các tuyến kỹ năng và ma trận mốc 5 level (hỗ trợ Copy JSON, Tải `skill-milestones.json`, Nhập JSON, Reset mặc định).
  - `tests/{bot-combat-maintenance,starter-village-and-progression}.test.ts`: bổ sung test bot cưỡi ngựa xuống ngựa tung skill `35` và test `planSkills` theo mốc 5 level ở Thiên Vương Thương cấp 45.

## 2026-12-11 · Giảm bảng EXP lên cấp 1–80 (~60 phút solo đạt cấp 40, ~5g 14p đạt cấp 70)

- **Thay đổi:**
  - `packages/shared/src/formulas/level.ts`: thêm `EARLY_LEVEL_EXP` cho cấp `1..80` trong `expToNext()` (cấp 1 = `50`, cấp 10 = `1.400`, cấp 40 = `26.500`, cấp 70 = `680.000`, cấp 80 = `2.220.000`; từ cấp `81+` giữ nguyên `LEVEL_EXP` gốc).
  - `tests/starter-village-and-progression.test.ts`: kiểm chứng các mốc `expToNext(1..80)`, tính tăng đơn điệu và cấp `81+`.

## 2026-12-11 · Tối ưu tân thủ 1–10: nhặt/bán đồ nhanh, HP quái từ 15, 4 loài ở thôn trấn & cộng tiềm năng cấp 1–9

- **Thay đổi:**
  - `tools/bots/data/hanh-trinh-1-200.json` & `packages/shared/src/auto/AutoPlay.ts`: bật `autoLootPriority: true` để bot chạy ra nhặt ngay lập tức trong `1200` px; rút ngắn chu kỳ bán đồ thừa từ `30s` xuống `5s` (`JUNK_CROWDED_GAP_MS`) khi túi đầy `>= 70%`.
  - `packages/shared/src/formulas/monster.ts`: điều chỉnh đường cong HP cấp `1..10` (`[1, 12, 3, ...]`) → cấp 1 bắt đầu từ `15` HP, cấp 10 là `42` HP (cấp 11+ giữ nguyên).
  - `apps/client/tools/gen-spawns.ts` & `packages/shared/spawns/{20,53,54,99,100,101,121,153,174,175}.json`: giới hạn quái tất cả map `Country` chỉ sinh 4 loài (`43` Heo trắng, `42` Hươu Đốm, `12` Nhím, `11` Heo rừng) và chạy lại `gen:spawns`.
  - `apps/server/src/world/progress.ts`, `packages/shared/src/characters/suggest.ts`, `tools/bots/runner/BotProgression.ts`: cho phép `applySuggestion(..., 'potential')` hoạt động cả khi chưa vào phái (mặc định ngoại công `str`/`vit` ở cấp 1–9), bot tự cộng mỗi khi tích lũy đủ `>= 10` điểm tiềm năng (~2 cấp).
  - `tests/starter-village-and-progression.test.ts`: bổ sung test HP quái 1–10, 4 loài map thôn trấn, `planPotential` và `BotProgression` cấp 3 cộng tiềm năng.

## 2026-12-11 · Rà soát Dã Tẩu (chặn map vượt cấp ở biên, chia tiến độ tổ đội) & Reset toàn bộ Dã Tẩu

- **Thay đổi:**
  - `packages/shared/src/activities/datau.ts`: `pickTrainMap()` siết điều kiện `c.lo <= lv` ngay từ `exactBand` để ở mọi cấp `10..200`, quái thấp nhất trên bản đồ giao nhiệm vụ không bao giờ vượt cấp nhân vật (sửa lỗi biên lv 50 bị đẩy sang map 59–71 và lv 60 bị đẩy sang map 69–81).
  - `apps/server/src/world/activities.ts`, `apps/server/src/account/db.ts`, `apps/server/src/dev/botAdmin.ts`: chia tiến độ đánh quái/tìm Địa Đồ Chí cho đồng đội cùng tổ đội trong phạm vi `1200` iso px; thêm `ActivityManager.resetAllDaTau()` + endpoint `POST /api/dev/activities/reset-datau` và gọi reset toàn bộ `db.json` (xóa sạch quest cũ tồn đọng).
  - `tests/starter-village-and-progression.test.ts`: kiểm chứng `SPAWN_LEVEL_BANDS[mapId][0] <= lv` trên toàn bộ dải `10..200`.

## 2026-12-11 · Dã Tẩu: tự hủy & đổi nhiệm vụ khác khi chết 3 lần và tránh lặp lại map vừa hủy

- **Thay đổi:**
  - `packages/shared/src/activities/datau.ts` & `apps/server/src/world/activities.ts`: mở rộng `pickTrainMap()` / `rollDaTauQuest()` nhận `avoidMapId`; `ActivityManager` ghi nhận `lastCancelledDaTauMap` khi hủy (`datauCancel` / `datauCancelShxt`) để khi nhận lại (`datauAccept`) tránh giao lại đúng bản đồ quá khó vừa hủy.
  - `packages/shared/src/auto/AutoPlay.ts` & `docs/auto.md`: thêm `AUTO_DATAU_MAX_DEATHS = 3` và bộ đếm `daTauDeaths` (giữ qua `start()` khi hồi sinh) — khi chết 3 lần ở bản đồ nhiệm vụ Dã Tẩu, Auto tự gửi `datauCancelShxt` (nếu có `>= 100` Mảnh SHXT) hoặc `datauCancel` rồi về gặp NPC nhận nhiệm vụ mới.
  - `tests/starter-village-and-progression.test.ts`: bổ sung test `rollDaTauQuest(..., avoidMapId)` và chu trình chết 3 lần tự hủy/đổi nhiệm vụ Dã Tẩu.

## 2026-12-11 · Sự kiện Server (Event) trong Lệnh bài tân thủ (`DEV_TOOLS=1`)

- **Thay đổi:**
  - `packages/shared/src/{events/serverEvent.ts,index.ts,items/token.ts,protocol.ts}`: thêm `ServerEventConfig` (`enabled`, `allDay`, `startTime`, `endTime`, `expMul`, `moneyMul`, `blueDropMul`, `luckBonus`), `ServerEventStateMsg`, `SERVER_EVENT_LUCK_OPTIONS`, chuẩn hóa/tính khung giờ (kể cả qua đêm như `22:00–02:00` và 24/7), thêm `TokenOp = 'serverEvent'` và `S2C.serverEvent`.
  - `apps/server/src/{account/db.ts,world/serverEvent.ts,net/MapRoom.ts,index.ts}`: lưu bền cấu hình xuống `db.json` (`getServerEvent`/`setServerEvent`), thêm `ServerEventManager` phát thông báo toàn hệ thống (`banner = true`) qua `LIVE_WORLDS` khi bấm Lưu và khi đến/hết khung giờ qua `tick()`, đồng bộ `S2C.serverEvent` khi vào map & khi cập nhật, chặn lưu nếu không có Lệnh bài tân thủ hoặc `DEV_TOOLS=0`, kèm endpoint `GET/PUT /api/dev/server-event`.
  - `apps/server/src/world/{progress.ts,systems/drops.ts}`: áp dụng realtime (không cần reload) cho **Quái thường (`boss = 0`) & Boss Xanh (`boss = 1`)**, giữ nguyên Boss Hoàng Kim (`boss >= 2`); EXP sự kiện **nhân chồng** với Tiên Thảo Lộ (VD `2 × 2 = ×4`), nhân `moneyMul`, nhân `equipRatePct` (kẹp trần `<= 100 - specialRatePct - goldRatePct`) và cộng `luckBonus`.
  - `apps/client/src/{state/serverEvent.ts,net/room.ts,ui/windows/token.ts,ui/windows/token.css}`: thêm mục **Sự kiện Server (Event)** trong `TokenWindow` (chỉ hiện khi `progress.get()?.devTools`), form chỉnh bật/tắt, cả ngày, khung giờ `HH:MM`, các hệ số `×N`, select box **Điểm May mắn (+Luck)** có chú thích rõ mức thấp/cao, và nút **Lưu & Thông báo toàn server**.
  - `tests/server-event.test.ts`: kiểm chứng chuẩn hóa/khung giờ, lưu/nạp DB, thông báo toàn server khi lưu & `tick()`, nhân chồng EXP (và loại trừ Boss Hoàng Kim), nhân tiền/đồ xanh/luck trong `dropLoot()` và cấu trúc `TokenWindow`.
- **Kiểm chứng:** `node --import tsx --test tests/server-event.test.ts tests/token.test.ts` (**16/16 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Đã commit trên `main`, chưa push.

## 2026-12-11 · Sửa bot mặc đồ/vũ khí đúng môn phái, mặc định Thiếu Lâm Quyền, Dã Tẩu theo dải cấp & ưu tiên luyện cấp 1–29

- **Thay đổi:**
  - `packages/shared/src/characters/suggest.ts`: đưa nhánh `fist` (Quyền pháp) lên mặc định đầu tiên cho Thiếu Lâm (`shaolin`), chỉ đổi hướng sang `staff`/`blade` khi học kỹ năng cấp 90 (`319`/`321`) hoặc chủ động cộng điểm nhánh khác.
  - `packages/shared/src/activities/datau.ts`: `getDaTauNpcRawPos()` hỗ trợ cả map `Country` (tân thủ thôn); `pickTrainMap()` chọn động từ `SPAWN_LEVEL_BANDS` theo từng dải 10 cấp (`10–19`, `20–29`, `30–39`...) để nhân vật cấp thấp không bị đẩy lên bãi cấp cao, đồng thời giảm nhẹ chỉ tiêu `kill`/`exp` ở cấp 10–39.
  - `tools/bots/runner/BotProgression.ts`: `requiredWeaponType()` đánh giá dựa trên kỹ năng tấn công chính bot đang sử dụng (nếu skill không dùng vũ khí như Thiếu Lâm `14` Hàng Long Bất Vũ / Chưởng / Bùa → `null`: tự tháo vũ khí nếu đang cầm, không mặc và không mua vũ khí; nếu bắt buộc vũ khí như Thiên Vương Thương/Chùy → tự về thành mua & mặc đúng loại); dùng `planSkills(...).spent > 0` trước khi gửi `C2S.suggest` để không kẹt lặp khi `skillPoints > 0` nhưng skill đã chạm trần `levelCap` ở cấp hiện tại; quét mặc đồ ngay khi túi đổi (`lastBagSig`), và mua đồ phòng thủ cơ bản (`armor`/`helm`/`boot`/`belt`) khi ở vùng an toàn (`>= 1500 ms`/lệnh).
  - `packages/shared/src/bots/index.ts`, `tools/bots/runner/BotClient.ts`, `tools/bots/data/hanh-trinh-1-200.json`: bổ sung `activities.autoTeamUp` (~25% bot làm đội trưởng mời & tự nhận tổ đội nhanh) và tắt `autoDaTau` khi `level < 30` để giai đoạn 1–29 tập trung luyện công + ghép tổ đội.
  - `tests/starter-village-and-progression.test.ts`: bổ sung test Thiếu Lâm Quyền, dải cấp Dã Tẩu, `requiredWeaponType` 13 phái, luồng về thành mua/mặc vũ khí và `autoDaTau` theo cấp.

## 2026-12-11 · Fix nghẽn CPU server (`World.players`, `targeting.ts`, `ai/monster.ts`) & tinh chỉnh "Tìm bãi vắng"

- **Thay đổi:**
  - `apps/server/src/world/{World.ts,targeting.ts}` & `apps/server/src/net/MapRoom.ts`: duy trì chỉ mục `World.players` (đồng bộ qua `add`/`removeSim` và cleanup `MapRoom`); `nearest()` lọc `!other.dead` + bounding-box + `isoDistance <= bestDist` trước khi gọi `attackable()`/`clearSegment()`, và `nearestPlayer()` chỉ duyệt `w.players` (trả `undefined` ngay khi map không có player).
  - `apps/server/src/world/{entity.ts,ai/monster.ts}`: thêm `Sim.nextVisionAt` để quái đứng yên quét tầm nhìn theo chu kỳ `250–350 ms` (staggered) thay vì mỗi tick `50 ms` (vẫn giữ phản ứng tức thời cho NPC Tống Kim).
  - `packages/shared/src/auto/AutoPlay.ts` & `docs/auto.md`: tinh chỉnh `autoFindQuietSpot` — nâng `AUTO_QUIET_MIN_OUTSIDERS = 3`, thêm đếm quái sống (`mobs < outsiders + 2`), không cắt ngang khi đang đánh (`!engaged`), và thêm cooldown `AUTO_QUIET_COOLDOWN_MS = 25000` chống bot né qua lại liên tục.
  - `tests/{auto-roam.test.ts,targeting-perf.test.ts}`: cập nhật test `autoFindQuietSpot` và thêm unit test cho `World.players`, `nearestPlayer`, `updateMonster` vision throttling.

## 2026-12-11 · Minimap: bấm vào tọa độ để mở dialog nhập `x,y`, cắm cờ đánh dấu & chạy tới

- **Thay đổi:**
  - `apps/client/src/ui/hud/minimapCoords.ts`: thêm `parseWorldCoords()` kiểm tra cú pháp tọa độ world `x,y` (VD `2312,3493`) và giới hạn trong `meta.raw.size`.
  - `apps/client/src/ui/windows/{coordDialog.ts,coordDialog.css}`: tạo `CoordDialog` (`#coord-dlg`, phong cách `.dlg` khung ngọc, mở ngay dưới minimap, nhấn `Enter` hoặc **Đánh dấu** để xác nhận, `Esc`/`✕` để đóng, chặn phím tắt game khi đang gõ).
  - `apps/client/src/ui/hud/{minimap.ts,minimap.css,Hud.ts}`: chuyển `#hud-pos` thành nút bấm mở `CoordDialog`, nối callback xác nhận để cắm cờ đồng bộ trên minimap + bản đồ lớn (`minimap.plant(x, y)` + `bigmap.dirty()`) và gọi `actions.moveTo(x, y)`, tự đóng dialog khi đổi map.
  - `tests/minimap-coords.test.ts`: kiểm chứng `parseWorldCoords()` (hợp lệ, khoảng trắng, biên, vượt biên, sai cú pháp) và nối dây `MinimapPanel`/`Hud`.
- **Kiểm chứng:** `node --import tsx --test tests/minimap-coords.test.ts` (**4/4 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Đã commit trên `main`, chưa push.

## 2026-12-11 · Bổ sung kỹ năng phụ trợ vào gợi ý cộng điểm Thiếu Lâm, Cái Bang, Thiên Vương

- **Thay đổi:**
  - `packages/shared/src/characters/suggest.ts`: mở rộng `CATALOG` với trường `support?: number[]` (gộp vào `skillRoutes()`, loại trừ khỏi `guessRoute()` giống `shared` để không làm lệch đoán tuyến vũ khí, và xếp vào nhóm `tierRouteRest` sau Trấn Phái → kỹ năng cấp 10 trong `planSkills()`):
    - **Thiếu Lâm (`shaolin`):** thêm `[15, 16, 20, 21, 709]` (Bất Động Minh Vương, La Hán Trận, Sư Tử Hống, Dịch Cân Kinh, Đại Thừa Như Lai Chú).
    - **Cái Bang (`gaibang`):** thêm `[129, 277, 360, 714]` (Hóa Hiểm Vi Di, Hoạt Bất Lưu Thủ, Tiêu Diêu Công, Hỗn Thiên Khí Công).
    - **Thiên Vương (`tianwang`):** thêm `[33, 40, 42, 708]` (Tĩnh Tâm Quyết, Đoạn Hồn Thích, Kim Chung Tráo, Đảo Hư Thiên).
  - `tests/suggest-support-skills.test.ts`: kiểm chứng `skillRoutes()`, thứ tự ưu tiên `planSkills()` (bao gồm trường hợp chưa học bí kíp 120), `guessRoute()` không bị lệch bởi điểm phụ trợ và `planPotential()` giữ nguyên phân loại nội/ngoại công.
- **Kiểm chứng:** `node --import tsx --test tests/suggest-support-skills.test.ts tests/huashan-routes.test.ts tests/xiaoyao.test.ts` (**20/20 pass**; `tests/bot-gold-loadouts.test.ts` có 2 lỗi có sẵn của `vuhontang` trong `gold-loadouts.json`), `npm run typecheck`, `npm run build` và `git diff --check`. Đã commit trên `main`, chưa push.

## 2026-12-11 · Nâng mật độ spawn quái & rút ngắn thời gian hồi sinh toàn bộ bản đồ (`gen:spawns`)

- **Thay đổi:**
  - `apps/client/tools/gen-spawns.ts`: tăng số điểm spawn (`Country`: `10–24` bãi, `Field`/`Cave`: `8–50` bãi), tăng số quái mỗi bãi (`5–8` ở thôn trấn, `6–10` ở bãi luyện, `5–9` ở hang động), rút ngắn thời gian hồi sinh quái thường (`10–12s` ở thôn trấn, `11–18s` ở bãi luyện/hang động) và bỏ sinh Boss trên map `Country`.
  - Chạy `npm run gen:spawns -w @vltk/client`: cập nhật **136** bản đồ tự sinh (`auto: true`), giữ nguyên bản đồ chỉnh tay (`auto: false`), nâng tổng toàn game từ `2.294` khu (`11.400` quái) lên **`4.412` khu (`30.652` quái)**; đồng bộ `packages/shared/src/maps/spawn-levels.gen.ts`.
  - `apps/server/src/world/systems/spawner.ts` & `tests/starter-village-and-progression.test.ts`: đặt mặc định `SPAWN_MULTIPLIER ?? 1` (vẫn hỗ trợ nhân `2..5` qua biến môi trường) và cập nhật test kiểm chứng map `53` (`156` slot, `respawnMs <= 15s`).
- **Kiểm chứng:** `node --import tsx --test tests/starter-village-and-progression.test.ts` (**6/6 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-11 · Thêm "Tìm bãi vắng" trong Auto, phân tán cụm bãi & mở max 300 quái trên Map Manager

- **Thay đổi:**
  - `packages/shared/src/auto/{settings.ts,AutoPlay.ts}`, `apps/client/src/ui/windows/auto.ts`, `tools/bots/ui/BotPanel.ts`, `tools/bots/data/hanh-trinh-1-200.json`: thêm tùy chọn `autoFindQuietSpot` (**Tìm bãi vắng**, mặc định `false`; bật sẵn trong `hanh-trinh-1-200`). Khi bật, kiểm tra bán kính `750` iso px: nếu có `>= 2` người/bot ngoài tổ đội và đông hơn đồng đội (`outsiders > allies`), Auto tự dò đường chạy ngược hướng đám đông qua `roamForTargets()`; nếu đa phần là đồng đội vẫn đứng đánh bình thường.
  - `apps/server/src/net/MapRoom.ts`: phân nhóm `outSlots` thành các cụm bãi cách nhau `>= 800` iso px khi rời vùng an toàn thôn trấn để bot tản đều khắp bản đồ thay vì dồn vào 1 bãi gần nhất.
  - `tools/map-manager/{ui/index.html,README.md}`: nâng `max="300"` cho `#spawn-count` (đồng bộ với backend `SpawnStore.ts` và `spawns.ts` đã nới trần `1..300` con/cụm, `5000` quái/map).
  - `tests/auto-roam.test.ts` & `docs/auto.md`: bổ sung test `autoFindQuietSpot` và cập nhật tài liệu Auto.
- **Kiểm chứng:** `node --import tsx --test tests/auto-roam.test.ts tests/starter-village-and-progression.test.ts` (**18/18 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-11 · Sửa bot tân thủ đứng yên trong thôn trấn, mở khóa đổi bãi 1→200 & nhân mật độ quái

- **Thay đổi:**
  - `apps/server/src/world/trainingReturn.ts`: `resolveSavedTrainingReturn()` bỏ qua lỗi `'Chỉ trở lại bãi luyện công từ trong thành.'` khi đang ở map `Country` (`return {}`) và không khóa `point.mapId` cho bot `mode === 'village'`.
  - `apps/server/src/net/MapRoom.ts`:
    - `resolveTrainingTarget()`: với bot có `map.mode === 'village'`, chỉ giữ thôn trấn ở cấp `< 10`; từ cấp `10+` dùng `bestTrainingMap()` tự chuyển lên các bãi luyện công tới cấp 200.
    - `C2S.train`: khi `res.alreadyThere` nhưng nhân vật đang đứng trong vùng an toàn của thôn trấn (`combatRulesAt(...).safe && !this.world.meta.safe`), server tự `commandMove()` ra top 3 bãi quái gần nhất ngoài vùng an toàn (hoặc điểm `entry.x + 850`).
  - `packages/shared/src/maps/spawns.ts`, `tools/map-manager/SpawnStore.ts`, `apps/client/src/dev/spawn-editor/spawnEditor.ts`: nới trần cấu hình spawn lên **300 quái/khu** và **500 khu/bản đồ**.
  - `apps/server/src/world/systems/spawner.ts`: `createSpawnSlots()` áp dụng hệ số `SPAWN_MULTIPLIER` (mặc định `2`, khoảng `1..5`) cho quái thường trên map `Country`/`Field`/`Cave`, mở rộng bán kính rải `>= 260 px` và rút ngắn thời gian hồi sinh (`>= 5s`).
  - `tests/starter-village-and-progression.test.ts`: bổ sung test `spawnFileError` (300 khu, 200 quái/khu) và `createSpawnSlots` trên map `53`.
- **Kiểm chứng:** `node --import tsx --test tests/starter-village-and-progression.test.ts` (**6/6 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-11 · Bảng Báo cáo Realtime tiến trình Bot & Xem đồ trong Bots UI (`:4568`)

- **Thay đổi:**
  - `packages/shared/src/bots/index.ts`: thêm `BotActivityKind`, `BotReportEntry`, `BotInspectItem` và `BotInspectResult`.
  - `apps/server/src/dev/botAdmin.ts`: thêm `buildBotReportEntry()`, `buildBotInspect()`, route `GET /api/dev/bots/report` (hỗ trợ lọc `?usernames=`, đọc trực tiếp từ `LIVE_WORLDS` khi online và fallback `db` khi offline) và `GET /api/dev/bots/:username/inspect` (tải on-demand 15 ô trang bị, dòng thuộc tính ẩn/hiện, tiềm năng và hành trang).
  - `tools/bots/ui/{BotReport.ts,BotPanel.ts,botPanel.css,page.css}` & `tools/bots/README.md`: thêm cửa sổ modal nổi `.bp-modal-backdrop` **Báo cáo tiến trình Realtime** (mở từ nút đầu trang hoặc nút **Báo cáo** trên từng thẻ kịch bản) và dialog **Xem đồ**; chỉ poll khi đang mở & `!document.hidden`, chọn nhịp `2s / 5s / Thủ công`, lọc/sắp xếp theo cấp, `% EXP`, bản đồ, hoạt động/nhiệm vụ, tọa độ `(x, y)`; nâng cấp độ tương phản nền/viền/chữ/nút/bảng và phân loại màu tag hoạt động cho toàn bộ Bots UI.
  - `tests/bot-realtime-report.test.ts`: kiểm chứng `buildBotReportEntry` (offline/online, EXP, tọa độ, hoạt động/nhiệm vụ, trọng thương) và `buildBotInspect`.
- **Kiểm chứng:** `node --import tsx --test tests/bot-realtime-report.test.ts` (**2/2 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi), live API `:2567` (`/api/dev/bots/report`, `/api/dev/bots/:username/inspect`) trả `200`, và xác nhận bundle mới tại `:4568`. Chưa commit/push.

## 2026-12-11 · Đợt 1: Chuẩn hóa khởi đầu Thôn trấn, Chủ tiệm tạp hóa, Dã Tẩu & Bot hành trình 1 → 200

- **Thay đổi:**
  - **Thôn trấn khởi đầu & vùng an toàn (`packages/shared/src/maps/{index.ts,safe-zones.ts}`):**
    - Thêm `STARTER_VILLAGE_IDS` (8 Tân Thủ Thôn chuẩn: `53, 20, 153, 101, 121, 99, 100, 174`), `DEFAULT_VILLAGE_BY_SERIES` (`kim -> 53`, `moc -> 20`, `thuy -> 153`, `hoa -> 101`, `tho -> 121`), `defaultStarterVillage()` và `isStarterVillage()`.
    - Cập nhật `combatRulesAt()` và `validateSafeZones()` hỗ trợ map `Country`: an toàn trong bán kính `VILLAGE_SAFE_RADIUS = 650` iso px quanh `entry` (khu vực NPC) và cho phép đánh quái ngoài cổng thôn.
  - **Chủ tiệm tạp hóa, Thổ Địa Phù & NPC thôn trấn (`packages/shared/src/items/{books.ts,shops.ts}`, `packages/shared/src/npcs/{towns.ts,placements.ts}`, `apps/client/src/{game/ports.ts,ui/hud/Hud.ts,ui/windows/shop.ts}`, `apps/server/src/world/token.ts`):**
    - Thêm `ShopId = 'grocer'` (**Chủ tiệm tạp hóa**) bán `TOWN_PORTAL_ITEM` (giá `500` lượng); bỏ tự phát `TOWN_PORTAL_ID` trong `ensureToken()`.
    - Đặt NPC **Chủ tiệm tạp hóa** tại cả thành thị (`CITY`) và toàn bộ 10 thôn trấn (`VILLAGE` cho mọi map `Country`, gồm: **Chủ tiệm tạp hóa**, **Thợ rèn**, **Chủ dược điếm**, **Xa phu**, **Rương chứa đồ**, **Bạch Bào Tẩu (Dã Tẩu)**).
  - **Chọn thôn trấn khi tạo nhân vật (`apps/server/src/account/auth.ts`, `apps/client/src/{net/api.ts,app/App.ts,ui/screens/create.ts,ui/screens/screens.css}`):**
    - Màn hình tạo nhân vật cấp 1 bổ sung chọn **Thôn trấn** (mặc định tự động chọn theo hệ Ngũ hành); `POST /api/characters` xác thực `isStarterVillage(mapId)` và đặt nhân vật xuất phát tại thôn trấn đã chọn.
  - **Điều kiện Dã Tẩu (`apps/server/src/world/activities.ts`, `packages/shared/src/auto/AutoPlay.ts`):**
    - `datauAccept()` yêu cầu cấp `>= 10` và đã gia nhập môn phái (`sim.a.faction`); `requireNearDaTauNpc()` hỗ trợ nhận/trả tại khu an toàn của thôn trấn. `AutoPlay.handleDaTau()` chỉ chạy khi đã có môn phái.
  - **Mở rộng Bot Roster & Hành trình 1 → 200 (`packages/shared/src/bots/{roster.ts,index.ts}`, `apps/server/src/dev/botAdmin.ts`, `tools/bots/ui/BotPanel.ts`, `tools/bots/runner/{BotProgression.ts,BotClient.ts,behaviors.ts}`, `tools/bots/data/{templates/tan-thu-cap-1.json,hanh-trinh-1-200.json}`):**
    - Mở rộng `BOT_ROSTER` từ 218 lên **318 danh tính** (+100 bot mới `botfixed_219..318`, chia đều 13 môn phái, đúng ràng buộc giới tính).
    - Hỗ trợ dải cấp `[1, 1]` và `[1, 9]`, `gear: 'starter'`, `map.mode: 'village'` (đặt bot xuất phát đúng thôn trấn theo hệ Ngũ hành).
    - Thêm `BotProgression` tự động gia nhập môn phái ở cấp 10, cộng tiềm năng/kỹ năng, dùng/mua bí kíp 90/120/150, mua Thổ Địa Phù & ngựa, mặc trang bị mạnh hơn trong túi và nhận thưởng mốc Dã Tẩu (giãn nhịp `>= 1500 ms`, `< 30 msg/s`).
    - Tạo sẵn preset `tan-thu-cap-1` và kịch bản `hanh-trinh-1-200` (100 bot mới từ cấp 1 → 200).
- **Kiểm chứng:** `node --import tsx --test tests/starter-village-and-progression.test.ts tests/activities.test.ts tests/token.test.ts` (**37/37 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-11 · Ẩn log debug tốc độ sau cờ localStorage & cấu hình ping WebSocketTransport

- **Thay đổi:**
  - `apps/client/src/game/actors/ActorView.ts`: thêm `isSpeedDebugEnabled()` kiểm tra `localStorage.getItem('vltk.debugSpeed') === '1'` để chỉ ghi log debug tốc độ đánh (`attack1`/`attack2`/`magic`) và tốc độ chạy (`runTrace`) khi bật cờ debug; đặt `this.runTrace = null` khi tắt.
  - `apps/server/src/index.ts`: cấu hình `WebSocketTransport` với `pingInterval: 5000`, `pingMaxRetries: 4`, `maxPayload: 64 * 1024`.
- **Kiểm chứng:** `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Đã commit trên `main`, chưa push.

## 2026-12-10 · Bot Thiếu Lâm Đao & Thiên Nhẫn Kích tự lên ngựa đánh trong Tống Kim

- **Thay đổi:**
  - `tools/bots/runner/BotClient.ts`: ưu tiên chiêu khớp vũ khí đang cầm trong `learnedDefs()`, mở rộng `prepareCombat()` nhận diện người chơi địch trên chiến trường Tống Kim, đồng bộ lại thanh phím ở đầu `attacks()` khi trạng thái cưỡi ngựa thay đổi, đồng thời bổ sung `prefersMountedCombat()` và `requestMount()` (giãn nhịp `>= 1000 ms`).
  - `tools/bots/runner/TongKimBehavior.ts`: thêm `ensureBattleMount()` tự động gọi `requestMount()` trong Hậu doanh và ngoài chiến trường (tránh lên ngựa khi đang chờ xuống ngựa nhảy Khinh Công ở `tryEscapeJump()`).
  - `tests/tong-kim.test.ts`: bổ sung test kiểm chứng `prefersMountedCombat()` (Thiếu Lâm Đao / Thiên Nhẫn Kích = `true`, Thiếu Lâm Côn = `false`), `attacks()` loại bỏ chiêu `noHorse` khi `mounted = true`, giãn nhịp `C2S.mount` `< 30 msg/s` và `TongKimBehavior.ensureBattleMount()`.
- **Kiểm chứng:** `node --import tsx --test --test-name-pattern="Bot Thiếu Lâm Đao|Điểm báo danh map 323" tests/tong-kim.test.ts` (**2/2 pass**), `node --import tsx --test tests/bot-tactical-skills.test.ts` (**7/7 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-10 · Xa phu hỗ trợ chọn thẳng Điểm báo danh Tống Kim (Phe Tống / Phe Kim)

- **Thay đổi:**
  - `packages/shared/src/protocol.ts` & `packages/shared/src/battle/tongkim.ts`: thêm `tkCamp?: 'tong' | 'kim'` vào `TeleportMsg` và hàm `resolveTkSignupCamp(x, y)` xác định trại báo danh gần nhất trên map `323`.
  - `apps/server/src/world/trainingReturn.ts`: `resolveSavedTrainingReturn()` bỏ qua lỗi `'Chỉ trở lại bãi luyện công từ trong thành.'` khi đang ở map `Country` (`return {}`) và không khóa `point.mapId` cho bot `mode === 'village'`.
  - `apps/server/src/net/MapRoom.ts`: cập nhật `C2S.teleport` dùng `TK_SIGNUP_ENTRY[tkCamp]` khi `mapId === TK_SIGNUP_MAP_ID` và cho phép chuyển qua lại giữa Trại Tống ↔ Trại Kim ngay khi đang đứng trên map `323`.
  - `apps/client/src/game/{ports.ts,WorldScene.ts}` & `apps/client/src/ui/windows/travel.ts`: truyền `tkCamp` qua `WorldActions.teleport()`, tách map `323` trong Xa phu thành 2 thẻ **Điểm báo danh Tống Kim (sơ cấp) · Phe Tống** và **Điểm báo danh Tống Kim (sơ cấp) · Phe Kim** (tìm kiếm & đánh dấu `Đang ở đây` theo trại hiện tại).
  - `tests/tong-kim.test.ts`: bổ sung test kiểm chứng `resolveTkSignupCamp()`, độ đi được của 2 điểm đến trên `nav.json` map `323`, `TravelWindow` và `MapRoom`.
- **Kiểm chứng:** `node --import tsx --test --test-name-pattern="Điểm báo danh map 323" tests/tong-kim.test.ts` (**1/1 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-10 · Chuyển thông báo mặc định về tab Hệ thống, chỉ hiện banner nổi cho sự kiện quan trọng

- **Thay đổi:**
  - `packages/shared/src/protocol.ts`: thêm `banner?: boolean` vào `NoticeMsg` và mở rộng `LogKind` với `'notice' | 'danger' | 'victory'`.
  - `apps/server/src/world/World.ts` & `apps/server/src/net/MapRoom.ts`: bổ sung tham số `banner?: boolean` vào `WorldHooks.notify()` và `WorldHooks.announce()` để truyền qua `S2C.notice`.
  - `apps/server/src/world/tongkim.ts`: bỏ banner cho mọi thông báo Tống Kim thường (chỉ ghi tab Hệ thống); **chỉ giữ `banner = true` cho thông báo Nguyên Soái** (xuất trận và bị hạ gục).
  - `apps/server/src/world/systems/spawner.ts` & `apps/server/src/world/ai/boss.ts`: bật `banner = true` khi Boss Hoàng Kim (`boss >= 2`) xuất hiện và khi bị hạ gục.
  - `apps/server/src/world/activities.ts`: mở rộng `announceAll(..., banner = false)`, bật `banner = true` cho mở báo danh Vượt Ải, Boss Vượt Ải (ải 25–28), hoàn thành/hết giờ Vượt Ải, mở bến Phong Lăng Độ và Boss Xanh Thủy Tặc Đầu Lĩnh trên thuyền.
  - `apps/client/src/game/{ports.ts,WorldScene.ts}`, `apps/client/src/ui/hud/{Hud.ts,chat.css}`: `Hud.notice()` luôn ghi mọi thông báo vào `addSyslog` (với màu `.sys-notice`, `.sys-danger`, `.sys-victory`) và chỉ gọi `this.notices.notice()` khi `banner === true`.
  - `tests/notice-routing.test.ts`: kiểm chứng định tuyến thông báo Tống Kim, Boss Hoàng Kim, Vượt Ải/Phong Lăng Độ và client HUD.
- **Kiểm chứng:** `node --import tsx --test tests/notice-routing.test.ts tests/activities.test.ts` (**26/26 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-09 · Tối ưu DOM icon trạng thái, chỉnh vị trí HUD chat/status & thêm log chẩn đoán kết nối

- **Thay đổi:**
  - `apps/client/src/app/{diagLog.ts,App.ts}`, `apps/client/src/game/{index.ts,WorldScene.ts}`, `apps/client/src/net/room.ts` & `apps/server/src/net/MapRoom.ts`: bổ sung `diagLog` ghi nhật ký sự kiện boot/reload/disconnect/WebGL context trên client và log chi tiết `kickSession` / `onLeave` (kèm close code và `msgsLastSec`) trên `MapRoom`, hiển thị mã ngắt kết nối ở client.
  - `apps/client/src/ui/hud/chat.css`: hạ vị trí khung chat `#hud-chat` sát lên trên dãy ô phím tắt quickbar (`bottom: calc(54px * var(--qb, 1) + 2px)`).
  - `apps/client/src/ui/hud/{status.css,status.ts}`: tinh chỉnh vị trí `#hud-top-status` (`top: 8px; left: 8px; max-width: 214px`, breakpoint `@container (max-width: 960px)`) và tái sử dụng các DOM node trong `StatusIcons` thay vì `replaceChildren()` mỗi lần cập nhật.
- **Kiểm chứng:** `npm run typecheck` (0 lỗi), `git diff --check` (0 lỗi).

## 2026-12-09 · Cài đặt Tống Kim (dialog riêng): thời gian trận, thời gian Nguyên Soái xuất hiện & sát thương Boss 2 phe (lưu DB)

- **Thay đổi:**
  - `packages/shared/src/battle/tongkim.ts` & `packages/shared/src/protocol.ts`: thêm `TkSettingsConfig` (`durationSec`, `marshalDelaySec`, `bossDamagePercent`), `TK_SETTINGS_LIMITS` (`durationSec: 60..7200`, `marshalDelaySec: 5..3600`, `bossDamagePercent: 10..10000`), `TK_DEFAULT_SETTINGS` và `normalizeTkSettings()`; bổ sung `op: 'devConfig'`, `bossDamagePercent?` vào `TkActionMsg` và `config?` vào `TkStateMsg`.
  - `apps/server/src/account/db.ts`: thêm `DbShape.tongKim`, `db.getTongKimConfig()` và `db.setTongKimConfig()` để lưu bền cài đặt xuống `db.json`.
  - `apps/server/src/world/tongkim.ts` & `apps/server/src/index.ts`:
    - `TongKimManager` tự nạp cấu hình từ DB khi khởi tạo (`getSettings()`, `reloadSettings()`, `updateSettings()`), trả `config` trong `snapshotFor()`, dùng `settings.durationSec` và `settings.marshalDelaySec` làm mặc định khi mở trận (`startMatch()` / `devStart`) và áp dụng `settings.bossDamagePercent` cho Nguyên Soái & Đại Tướng 2 phe (`makeTkMonsterDef()` + cập nhật tức thì qua `refreshMonsterCombat()` cho boss/trụ đang sống); ở Mode 3 Phá Trụ nhân theo tỉ lệ `TK_SIEGE.towerDamagePercent * (bossDamagePercent / 100)`.
    - Xử lý `C2S.tkAction` (`op: 'devConfig'`) và bổ sung `PUT /api/dev/tongkim/config`.
  - `apps/client/src/ui/hud/{tongkim.ts,tongkim.css}`: tách phần cài đặt khỏi dialog chính `#tk-board` (chỉ đặt 1 nút **Cài đặt** khi `devTools` bật) sang dialog riêng `#tk-config` (`.tk-config-dlg`) gồm 3 trường dọc gọn gàng (**Thời gian trận đấu (phút)**, **Nguyên Soái xuất hiện tại phút:** (nhập theo phút, quy đổi sang giây), **Sát thương Boss 2 phe (%)**) và 2 nút **Hủy** / **Lưu cài đặt**, hỗ trợ `Esc`/click nền đóng và responsive Web / Desktop / Mobile.
  - `tests/tong-kim.test.ts`: bổ sung test kiểm chứng `normalizeTkSettings`, lưu/nạp DB đủ 3 trường qua `devConfig` + `reloadSettings()`, áp dụng `durationSec`/`marshalDelaySec` cho `devStart`/`startMatch()`, `damagePercent` + `outgoingDamageMultiplier` cho Boss 2 phe (kể cả cập nhật live) và trụ Mode 3.
- **Kiểm chứng:** `node --import tsx --test --test-name-pattern="cài đặt thời gian" tests/tong-kim.test.ts` (**1/1 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-09 · Bots UI: click thẻ kịch bản xem danh sách & loại bỏ bot khỏi kịch bản

- **Thay đổi:**
  - `tools/bots/RunManager.ts` & `tools/bots/server.ts`: thêm `RunManager.unassign(scenario, usernames)` và route `POST /api/runner/unassign` để gỡ bot khỏi `.assignments.json` theo đúng kịch bản và tự động dừng bot nếu bot đó đang chạy trong kịch bản tương ứng.
  - `tools/bots/ui/BotPanel.ts` & `tools/bots/ui/botPanel.css`: biến thẻ kịch bản ở section **Kịch bản** thành nút mở/đóng **dialog** `#bot-scenario-dialog` (dùng `dialogs` chung) hiển thị danh sách bot được gán (tên, giới tính, phái/hệ, cấp, bản đồ, trạng thái), hỗ trợ lọc tìm kiếm, chọn nhanh (**Chọn 10**, **Chọn 20**, ô nhập số lượng + **Chọn**, checkbox **Cân đối theo phái**), checkbox chọn tất cả / chọn nhiều bot và nút **Loại bỏ** từng bot hoặc **Loại bỏ đã chọn**; hỗ trợ nút **Đóng**, click nền ngoài và phím `Esc`.
  - `tests/bot-scenario-assignment.test.ts` & `tools/bots/README.md`: bổ sung test `manager.unassign()` (bot đang chạy, bot đã dừng, sai kịch bản, tham số lỗi) và cập nhật hướng dẫn sử dụng.
- **Kiểm chứng:** `node --import tsx --test tests/bot-scenario-assignment.test.ts` (**1/1 pass**), `npm run test:bots` (**25/28 pass**, 3 lỗi có sẵn ở `bot-roster`, `bot-social` và thiếu file `cap-40-69.json`), `npm run typecheck`, `npm run build`, `git diff --check`. Đã commit trên `main`, chưa push.

## 2026-12-09 · Tăng `maxMessagesPerSecond = 60` & tự động xóa/đá phiên cũ khi thoát hoặc đăng nhập

- **Thay đổi:**
  - `apps/server/src/world/trainingReturn.ts`: `resolveSavedTrainingReturn()` bỏ qua lỗi `'Chỉ trở lại bãi luyện công từ trong thành.'` khi đang ở map `Country` (`return {}`) và không khóa `point.mapId` cho bot `mode === 'village'`.
  - `apps/server/src/net/MapRoom.ts`:
    - Tăng `maxMessagesPerSecond` từ `30` lên `60`.
    - Thay `online: Map<string, string>` bằng `Map<string, OnlineSession>` (lưu `roomId`, `room`, `sessionId`, `owner`) và `clearOnlineSession()` đối chiếu đúng `roomId` + `sessionId` để `onLeave` trễ của phiên cũ không xóa nhầm phiên mới.
    - Tách `cleanupPlayer()` bọc `try/finally` cho `onLeave()` (kể cả khi lỗi hoặc `!sim`) và `onDispose()` (dọn sạch mọi `online` thuộc `roomId` của phòng bị hủy).
    - Thêm `KICK_DUPLICATE_CODE = 4001`, `kickSession()`, `evictCharacterSession()` và `evictAccountSessions()`: `onAuth()` tự động đá phiên cũ của nhân vật thay vì trả lỗi `ServerError(409, 'Nhân vật đang ở trong game')`.
  - `apps/server/src/account/auth.ts` & `apps/server/src/index.ts`: thêm `AuthRouteHooks.onLogin` trên `POST /api/login` để gọi `evictAccountSessions(username)` xóa sạch mọi phiên cũ của tài khoản ngay khi đăng nhập.
  - `apps/client/src/game/WorldScene.ts`: hiển thị rõ thông báo `'Tài khoản hoặc nhân vật đã được đăng nhập ở nơi khác.'` khi nhận close code `4001`.
  - `AGENTS.md`: cập nhật mục 3.8 ghi nhận `maxMessagesPerSecond = 60` (giữ nguyên nguyên tắc batch/giãn nhịp `< 30 msg/s` ở client/shared).
  - `tests/session-cleanup.test.ts`: kiểm chứng `maxMessagesPerSecond = 60`, `onLeave` vẫn dọn `online` khi lỗi/`!sim`, `onDispose` dọn sạch `online`, `onAuth` đá phiên cũ (`4001`) không xóa nhầm phiên mới, và `POST /api/login` xóa toàn bộ phiên cũ của tài khoản.
- **Kiểm chứng:** `node --import tsx --test tests/session-cleanup.test.ts tests/activities.test.ts` (**27/27 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Đã commit trên `main`, chưa push.

## 2026-12-09 · Lệnh bài tân thủ: thêm Sắp xếp bot & Mở tiệm rèn Hoàng Kim

- **Thay đổi:**
  - `packages/shared/src/items/token.ts` & `apps/server/src/world/token.ts`: thêm `TokenOp = 'arrangeBots'` và `arrangeVisibleBots(w, sim)` tìm các bot đang sống trong phạm vi nhìn thấy (`AOI_ACTOR_ENTER`), xếp lại vị trí đứng trên lưới đi được sao cho cách nhau và cách người chơi `>= 96` iso px, đồng thời tránh xa mọi cổng chuyển map (`> max(radius, 64) + 260` iso px) và cập nhật xuống `db`.
  - `apps/client/src/ui/windows/token.ts` & `apps/client/src/ui/hud/Hud.ts`: thêm nút **Sắp xếp bot** và nút **Mở tiệm rèn Hoàng Kim** (`onVanLoc -> vanlocWin.open()`) trong `TokenWindow`.
  - `tests/token.test.ts`: bổ sung kiểm chứng `arrangeVisibleBots` (giãn cách bot, tránh portal, giữ nguyên bot ngoài tầm và người chơi thường) và 2 nút mới trong `TokenWindow`.
- **Kiểm chứng:** `node --import tsx --test tests/token.test.ts` (**10/10 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-08 · Chỉnh sửa Tiềm năng, Kỹ năng & Trang bị nhân vật khác / bot (Dev, `DEV_TOOLS=1`)

- **Thay đổi:**
  - `packages/shared/src/items/equip.ts`: mở rộng `equipError(..., { ignorePotentials?: boolean })` chỉ bỏ qua `requirestr`/`requiredex`, giữ nguyên điều kiện giới tính, môn phái, ngũ hành, cấp và tài phú.
  - `packages/shared/src/protocol.ts`: thêm `devTools?: boolean` vào `StatsMsg`; thêm `C2S.devEditChar` / `S2C.devEditChar` (`DevEditCharMsg`, `DevEditCharStateMsg`).
  - `apps/server/src/world/progress.ts`, `apps/server/src/world/inventory.ts` & `apps/server/src/net/MapRoom.ts`:
    - Thêm `setLevelDirect()` (tăng trực tiếp cấp, reset EXP về `0%`, bù đủ điểm tiềm năng/kỹ năng), `learnHighTierSkills()` (học & max cấp 20 toàn bộ kỹ năng 90/120/150), `devEquipFromGmBag()`, `devUnequipToGmBag()` và `devReplaceEquipmentPreset()` (đổi nhanh Đồ xanh theo vũ khí, HKMP, Vân Lộc → Tinh Sương, xóa đồ cũ).
    - Nối `C2S.devEditChar` (chỉ bật khi `devTools()` và mục tiêu khác GM) xử lý `open`, `addPotential`, `raiseSkill`, `suggest`, `wash`, `equipFromBag`, `unequipToBag`, `addFortune`, `addMoney`, `addKnb`, `setLevel`, `learnHighSkills`, `replaceGear`; tự động `saveCharacter(target)` (lưu vĩnh viễn vào `db.json` cho cả bot lẫn người chơi khác), đồng bộ về client mục tiêu và `sendInventory`/`saveCharacter` cho GM khi đổi đồ.
  - `apps/client/src/state/devEdit.ts`, `apps/client/src/net/room.ts`, `apps/client/src/game/{ports.ts,WorldScene.ts}`, `apps/client/src/ui/hud/playerMenu.ts`: thêm mục **Chỉnh sửa (Dev)** trên menu `Ctrl + Chuột phải` (chỉ hiện khi `devTools` bật), tự mở Hành trang kèm cửa sổ chỉnh sửa.
  - `apps/client/src/ui/kit/quickbarCarry.ts`, `apps/client/src/ui/windows/{inventory.ts,devEdit.ts,devEdit.css}`, `apps/client/src/ui/hud/Hud.ts`: tạo `DevEditWindow` chia **3 tab sát nhau kiểu Auto** (`Tiềm năng` | `Kỹ năng` | `Trang bị`); tab Tiềm năng có nút `+`, `Gợi ý`, `Tẩy điểm`, kèm khối dọc tăng trực tiếp **Cấp** (EXP về `0%`), **Tài phú**, **Ngân lượng** và **Kim nguyên bảo**; tab Kỹ năng dùng lưới cột cấp `0, 10..180` giống `SkillsWindow` kèm nút `Học 90/120/150` (max 20), `+`, `Gợi ý`, `Tẩy điểm`; tab Trang bị có 15 ô hỗ trợ kéo thả trực tiếp qua lại với Hành trang GM (hoặc chuột phải tháo nhanh) và nút **Đổi trang bị** (kèm **Preview** danh sách món trước khi áp dụng).
  - `packages/shared/src/rankings.ts`, `apps/server/src/account/rankings.ts`, `apps/server/src/net/MapRoom.ts`, `apps/client/src/ui/windows/{rankings.ts,rankings.css}`: mở rộng Bảng xếp hạng hiển thị trạng thái online/offline + nhãn `Bot`, hỗ trợ click **Xem** (kể cả khác map hoặc offline) và nút **Sửa** (khi `DEV_TOOLS=1` & đang online, hỗ trợ xuyên map qua `LIVE_ROOMS`).
  - `packages/shared/src/protocol.ts`, `apps/server/src/{account/db.ts,world/entity.ts,world/players.ts,net/MapRoom.ts}`, `tools/bots/runner/TongKimBehavior.ts`: thêm cờ bền `manualGear` khi Dev đổi/tráo/tháo trang bị cho bot để `TongKimBehavior.upgradeTkGoldGear()` ở map `323` không tự mua/đổi/mặc đè lại trang bị mặc định.
  - `tests/dev-edit-char.test.ts`: kiểm chứng `equipError({ ignorePotentials: true })`, `devEquipFromGmBag`/`devUnequipToGmBag`, `devReplaceEquipmentPreset`, `addPotential`/`raiseSkill`/`applySuggestion`/`washPoints`, `setLevelDirect`/`learnHighTierSkills`/`fortuneOverride`, `rankingSnapshot`/`rankCharacters` (`isBot` & `online`) và `TongKimBehavior` tôn trọng `manualGear`.
- **Kiểm chứng:** `node --import tsx --test tests/dev-edit-char.test.ts` (**7/7 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-08 · Cân bằng chế độ Phá Trụ (Mode 3) Chiến trường Tống Kim: sát thương 2× Boss Đại Hoàng Kim, máu trụ 5 triệu & tốc độ đánh 240

- **Thay đổi:**
  - `packages/shared/src/battle/tongkim.ts`:
    - Cập nhật `TK_SIEGE`: thêm `towerLevel: 150`, `towerDamagePercent: 200`, `towerAttackSpeed: 240`, đổi `towerAttackMs` sang `Math.round(resolveSpeed('attack', 240).cycleMs)` (`357` ms), `towerMaxMultiTargets: 1` và `towerBaseHp` cố định `{ outer: 5_000_000, guard: 5_000_000, nexus: 5_000_000 }`.
    - Cho `tkTowerDamageScale()` trả về `0` để tắt cơ chế `% maxHP` xuyên khiên và Sóng Xung Chấn lên người chơi.
  - `apps/server/src/world/tongkim.ts`: `spawnSiegeTowers()` tạo trụ cố định `5.000.000` HP, `level: 150`, `damage: monsterDamage(150)`, `damagePercent: 200`, `attackCycleMs: 357`; bỏ thông báo giảm sát thương trụ `% maxHP` khi phá trụ.
  - `apps/server/src/world/ai/monster.ts`: `updateTkTower()` truyền `TK_SIEGE.towerAttackMs` (`357` ms) vào `w.engine.cast()` và bỏ các nhánh bắn `% maxHP` / nổ lan `towerSplashRadius`.
  - `apps/server/src/world/systems/combat.ts`: `applyHit()` chỉ áp dụng `towerPctMode` (`2%–5%` maxHP, đơn mục tiêu, debounce `< 300` ms) cho lính đẩy đường; đòn trụ lên người chơi đi qua sát thương chiêu thức bình thường (`2×` Boss Đại Hoàng Kim) và được khiên nội lực hấp thụ.
  - `tests/tong-kim.test.ts`: cập nhật các test Mode 3 Phá Trụ và bổ sung kiểm chứng `spawnSiegeTowers()` + `SkillEngine` (`damagePercent: 200` bằng đúng `2×` `damagePercent: 100`).
- **Kiểm chứng:** `node --import tsx --test --test-name-pattern="Phá Trụ" tests/tong-kim.test.ts` (**8/8 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-05 · Fix kỹ năng Đoạn Hồn Thích (`#40`, Thiên Vương Bang)

- **Nguyên nhân:** `players.ts` không cho `DASH_FORM = 11` lao khi bấm ra đất trống không có quái; `SkillEngine.cast()` chờ hết `pose` (~500 ms) mới gọi `dash()` (chỉ chạy khi có `targetId` và `clearSegment` thông hoàn toàn); `Effects.ts` chỉ gọi `onBlinkCast()` cho `form === 13` nên không có hiệu ứng lao nhanh + tàn ảnh như Mê Ảnh Tung (`#710`).
- **Thay đổi:**
  - `packages/shared/src/skills/engine/SkillEngine.ts`: xử lý `DASH_FORM = 11` ngay trong `cast()` (dùng `skillRange(s, level)` = `352..480` px cho `#40`, gọi `port.blink()` lao tới trước mặt mục tiêu ~32 px hoặc tới điểm chuột, sau đó `launch()` chiêu con `#224` → đạn `#284` theo hướng lao).
  - `apps/server/src/world/players.ts`: cho phép `form === 11` (`freeDash`) lao tự do ra đất trống hoặc áp sát mục tiêu.
  - `apps/client/src/game/fx/Effects.ts` & `apps/client/src/game/actors/ActorView.ts`: bật `onBlinkCast()` tạo hiệu ứng lướt nhanh + tàn ảnh cho cả `form === 11` và `form === 13`.
  - `tests/doan-hon-thich.test.ts`: bổ sung 4 unit/integration test kiểm chứng lao tới mục tiêu gây sát thương `#284`, lao ra đất trống đúng `skillRange`, `commandCast + World.update`, và `Effects.ts`.
- **Kiểm chứng:** `node --import tsx --test tests/doan-hon-thich.test.ts tests/xiaoyao.test.ts tests/skill-120-tangmen-emei-wudu.test.ts tests/bot-tactical-skills.test.ts` (**29/29 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Đã commit trên `main`, chưa push.

## 2026-12-05 · Thay toàn bộ `confirm()` native bằng `ConfirmDialog` theo style game

- **Thay đổi:**
  - `apps/client/src/ui/windows/{confirmDialog.ts,confirmDialog.css}`: tạo `ConfirmDialog` (`#confirm-dlg`, giao diện `.dlg` khung ngọc, tiêu đề đá, thông báo chính + mô tả phụ, 2 nút `Đồng ý` / `Hủy`, hỗ trợ `Esc` / `✕` hủy) đồng bộ phong cách `TradeConfirm`.
  - `apps/client/src/ui/hud/{context.ts,Hud.ts}`: đăng ký `ConfirmDialog` vào `Hud` và cung cấp `ctx.confirm(ask)` qua `HudContext`.
  - `apps/client/src/ui/windows/skills.ts`: thay `confirm()` khi **Gia nhập môn phái** bằng `this.ctx.confirm(...)`.
  - `apps/client/src/ui/windows/team.ts`: thay 3 lời gọi `confirm()` (**Rời tổ đội**, **Giải tán tổ đội**, **Bổ nhiệm** / **Mời ra**) bằng `this.ctx.confirm(...)`.
  - `tests/confirm-dialog.test.ts`: kiểm chứng toàn bộ `apps/client/src/**/*.ts` không còn lời gọi `confirm()` native và `SkillsWindow` / `TeamWindow` đều dùng `this.ctx.confirm(...)`.
- **Kiểm chứng:** `node --import tsx --test tests/confirm-dialog.test.ts` (**2/2 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Đã commit trên `main`, chưa push.

## 2026-12-04 · Đổi tên Lệnh bài tân thủ & thêm bán toàn bộ trang bị trong Hành trang

- **Thay đổi:**
  - **Đổi tên `Lệnh bài` (`token-lenhbai`) → `Lệnh bài tân thủ`:** cập nhật `TOKEN_ITEM` (`packages/shared/src/items/books.ts`), tiêu đề `TokenWindow` (`apps/client/src/ui/windows/token.ts`), tiêu đề/nhãn chế tạo miễn phí (`apps/client/src/ui/windows/forge.ts`), thông báo chặn rao bán (`apps/client/src/ui/windows/inventory.ts`) và các thông báo server (`apps/server/src/world/{token.ts,inventory.ts}`, `apps/server/src/net/MapRoom.ts`); giữ nguyên `id = 'token-lenhbai'`, `KIND_NAMES.token` và `tk-token` (`Lệnh Bài Chiến Trường` Tống Kim).
  - **Bán toàn bộ trang bị trong Hành trang (chỉ trong Lệnh bài tân thủ):**
    - `packages/shared/src/items/token.ts`: thêm `'sellAllEquip'` và `'sellAllEquipAndTk'` vào `TokenOp`.
    - `apps/server/src/world/token.ts`: thêm `sellAllBagEquip(w, sim, includeTk)` (gọi `sellItems(w, sim, indices)` trong 1 gói `C2S.token` duy nhất; lọc mọi ô trong `sim.bag` có `KIND_SLOTS[def.kind].length > 0`, và khi `includeTk = true` bán luôn vật phẩm Tống Kim `def.tkItem`; chặn khi đang bày bán `stallTitle`, giữ nguyên thuốc thường/bí kíp/nguyên liệu/lệnh bài tân thủ/thổ địa phù và đồ đang mặc `sim.equip`).
    - `apps/client/src/ui/windows/token.ts`: bỏ toàn bộ `window.confirm()` (vốn âm thầm trả `false` trong Tauri WKWebView của `JXLauncher_v0_2_0.app`), thay bằng màn hình xác nhận nội bộ (`confirmSub` / `sellAllMenu`) cho `sellAllEquip`, `sellAllEquipAndTk`, `gender`, `washPotential`, `washSkills` và `faction`.
  - `tests/token.test.ts`: bổ sung 5 unit test kiểm chứng đổi tên `Lệnh bài tân thủ` (không đụng `tk-token`), `sellAllEquip`, `sellAllEquipAndTk` (Vân Lộc, Huyền Viên, vật phẩm Tống Kim), xử lý túi trống / bày bán / > 30 món trong 1 gói lệnh, và đảm bảo `TokenWindow` không gọi `confirm()`.
- **Kiểm chứng:** `node --import tsx --test tests/token.test.ts tests/token-fortune.test.ts tests/high-gold-tiers.test.ts tests/vanloc.test.ts` (**26/26 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-03 · Bỏ hiển thị chữ nổi tên kỹ năng phụ trợ trên đầu nhân vật

- **Thay đổi:**
  - `apps/client/src/game/fx/Effects.ts`: bỏ `STATE_COLORS`, bỏ `'state'` khỏi `FloatCategory`, bỏ `showStateNames` / `setShowStateNames()`, và đổi `case 'st':` sang bỏ qua không dựng `Phaser.GameObjects.Text`.
  - `apps/client/src/game/WorldScene.ts`, `apps/client/src/state/settings.ts`, `apps/client/src/ui/windows/settings.ts`: bỏ cấu hình `showStateNames` và checkbox **Hiện tên kỹ năng phụ trợ** trong cửa sổ Cài đặt (các trạng thái vẫn hiển thị đầy đủ icon trên HUD `#hud-states`).
  - `apps/server/src/world/systems/status.ts`: ngừng phát `FxEvent` `{ t: 'st' }` khi `applyState()` bắt đầu trạng thái mới.
- **Kiểm chứng:** `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-03 · Fix lỗi văng chọn nhân vật khi thoát Vượt Ải & điều tra lỗi thanh HP nhảy với Bế Nguyệt Phất Trần (#712)

- **Mục 1 (Đã sửa):**
  - `apps/server/src/world/activities.ts`: `evacuateVuotAiRoom()` xóa phòng (`vuotAiRooms.delete`, `participants.clear()`) trước khi gọi `w.hooks.transfer()`, hỗ trợ `skipCharId` để `onLeaveVuotAi(..., skipTransferSelf = true)` và nhánh `vuotAiLeave` không gửi trùng gói `S2C.transfer`.
  - `apps/server/src/world/trainingReturn.ts`: `resolveSavedTrainingReturn()` bỏ qua lỗi `'Chỉ trở lại bãi luyện công từ trong thành.'` khi đang ở map `Country` (`return {}`) và không khóa `point.mapId` cho bot `mode === 'village'`.
  - `apps/server/src/net/MapRoom.ts`: thêm guard `if (!this.world.sims.has(sim.id)) return;` đầu `transfer()` và chuyển `activities.onLeaveVuotAi(..., true)` xuống sau `this.world.removeSim(sim.id)`.
  - `apps/client/src/game/WorldScene.ts` & `apps/client/src/app/App.ts`: thêm guard `transferred` / `transferring` chống nhận hoặc chạy trùng `transfer()`.
  - `tests/activities.test.ts`: thêm test #22 kiểm chứng thắng ải 28 và bấm `vuotAiLeave` chỉ gọi `transfer` đúng 1 lần và dọn sạch phòng.
- **Mục 2 (Đã sửa):**
  - `packages/shared/src/status/states.ts`: `applyState()` giữ lại hào quang còn hiệu lực có cấp cao hơn (bỏ qua nhịp pulse cấp thấp hơn từ nguồn khác `st.by !== prev.by && level < prev.level`; vẫn cho phép chính chủ cập nhật, nâng cấp từ người khác hoặc tiếp quản khi hết hạn).
  - `apps/server/src/world/systems/status.ts`: `addState()` bỏ qua `syncStates` / `statesChanged` dư thừa khi nhịp hào quang không đổi `level`/`kind`/số thuộc tính, tránh tính lại `maxHp` và gửi `S2C.stats` liên tục.
  - `tests/skill-120-tangmen-emei-wudu.test.ts`: bổ sung test kiểm chứng `applyState` và 3 Nga My cùng team bật **Bế Nguyệt Phất Trần (`#712`)** lệch pha không làm giật `maxHp`/`hp` hay spam `progress()`.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts` (**22/22 pass**), `node --import tsx --test tests/skill-120-tangmen-emei-wudu.test.ts` (**7/7 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-03 · Điều tra lỗi Vượt Ải văng chọn nhân vật, bật/tắt dò đường & Luôn đi theo đội trưởng trong Auto

- **Mục 1 (Điều tra, chưa sửa code):** Đã xác định nguyên nhân khiến nhân vật vừa thắng Vượt Ải rời map bị đẩy về màn hình chọn nhân vật: `evacuateVuotAiRoom()` (`apps/server/src/world/activities.ts`) gọi `w.hooks.transfer()` → `MapRoom.transfer()` (`apps/server/src/net/MapRoom.ts:898-900`) gọi `onLeaveVuotAi()` **trước** `this.world.removeSim(sim.id)`. Khi `room.participants.size === 0`, `onLeaveVuotAi()` gọi lại `evacuateVuotAiRoom()` khi `sim` vẫn còn trong `w.sims`, làm phát sinh **2 gói `S2C.transfer` liên tiếp** → client chạy 2 `joinMap` song song → lệnh thứ 2 dính `ServerError(409, 'Nhân vật đang ở trong game')` ở `MapRoom.ts:617` và gọi `backToCharacters()`.
- **Mục 2 & 3 (Đã triển khai):**
  - `packages/shared/src/auto/settings.ts`: bổ sung `autoRoam` (mặc định `true`), `autoFollowLeader` (mặc định `false`), `autoFollowLeaderRadius` (`150..1200`, mặc định `500`) vào `AutoSettings`, `DEFAULT_AUTO` và `normalizeAuto()`.
  - `packages/shared/src/auto/AutoPlay.ts`:
    - Cho phép tắt/bật dò đường tìm quái (`opts.autoRoam !== false` trong `canRoam`).
    - Bổ sung `resolveTeamLeaderPos()`, `AUTO_FOLLOW_LEADER_ARRIVE_DIST = 30`, `AUTO_FOLLOW_LEADER_EDGE_RATIO = 0.85`, `AUTO_FOLLOW_LEADER_MOVE_GAP_MS = 350`: khi bật `autoFollowLeader` và nhân vật là thành viên (không phải đội trưởng), Auto giữ `anchor` và bán kính đánh quái/nhặt đồ trong `autoFollowLeaderRadius`; khi đội trưởng rời ra tới gần biên (`>= 85%` phạm vi), Auto dừng đánh quái, tự lên ngựa nếu xa và chạy về phía đội trưởng cho tới khi vào trong phạm vi `<= 30` rồi tiếp tục đánh quái ngay.
  - `apps/client/src/game/WorldScene.ts` & `tools/bots/runner/BotClient.ts`: nối `teamLeaderPos()` từ thực thể AOI và fallback qua `mapMarkers` + tên đội trưởng (`team` / `this.team`) khi đội trưởng ở ngoài AOI.
  - `apps/client/src/ui/windows/auto.ts` & `tools/bots/ui/BotPanel.ts`: thêm checkbox **Tự động dò đường khi không có quái**, checkbox **Luôn đi theo đội trưởng** và thanh trượt **Phạm vi quanh đội trưởng** trong tab **Bãi luyện** và trang quản lý Bot.
  - `tests/auto-roam.test.ts` & `docs/auto.md`: bổ sung 4 test kiểm chứng `normalizeAuto`, `autoRoam=false`, `autoFollowLeader` (đánh trong phạm vi, chạy theo khi chạm biên tới `<= 30`, bỏ qua nếu là đội trưởng, hỗ trợ `teamLeaderPos` ngoài AOI, giãn nhịp `< 30 msg/s`) và cập nhật tài liệu.
- **Kiểm chứng:** `node --import tsx --test tests/auto-roam.test.ts` (**11/11 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-03 · Dọn UI Auto 5 tab, chuyển Dã Tẩu sang tab Nhiệm vụ & bổ sung Auto Săn Boss Sát Thủ, Vượt Ải

- **Thay đổi:**
  - **Shared Activities & Settings (`packages/shared/src/activities/{vuotai,satthu}.ts`, `packages/shared/src/auto/settings.ts`):** nâng `VUOTAI_MAX_PER_DAY` từ `4` lên `20`; thêm `SATTHU_NPC_RANGE = 180` và `getSatThuNpcRawPos()`; bổ sung `autoSatThu`, `autoSatThuLimit` (`1..20`), `autoVuotAi`, `autoVuotAiLimit` (`1..20`) vào `AutoSettings` / `DEFAULT_AUTO` / `normalizeAuto()`.
  - **Shared AutoPlay (`packages/shared/src/auto/AutoPlay.ts`):**
    - Mở rộng `AutoHost` với `activityState?` và `satThuNpc?`; thêm `walkToTownNpc()`, `handleVuotAi()` (vào đúng khung giờ `phase === 'signup'` kể cả khi bật `devTools`, đứng cạnh Nhiếp Thí Trần, tiếp tế trước khi vào, không `goTown()` và không bỏ qua Boss ải 25–28 khi đang trong phòng Vượt Ải) và `handleSatThu()` (đứng cạnh Nhiếp Thí Trần nhận/dịch chuyển, ưu tiên hạ đúng `st_<bossId>_` bất chấp `autoSkipBoss`).
    - Áp dụng thứ tự ưu tiên: Trong phòng Vượt Ải → Vượt Ải (đúng giờ) → Săn Boss Sát Thủ → Dã Tẩu → Luyện công; cập nhật `drink()` cho phép về thành mua thuốc khi bật `autoDaTau` / `autoSatThu` và chặn `goTown()` trong Vượt Ải / thuyền Phong Lăng Độ.
  - **Client & Bot (`apps/client/src/ui/windows/{auto.ts,auto.css}`, `apps/client/src/game/WorldScene.ts`, `tools/bots/{runner/BotClient.ts,ui/BotPanel.ts}`):**
    - Dọn lại UI `AutoWindow` thành **5 tab** (`Chiến đấu | Bãi luyện | Nhiệm vụ | Nhặt đồ | Thuốc`), chia nhóm rõ ràng, làm mờ các tùy chọn phụ thuộc, sửa nhãn `autoLoot` và các ghi chú lỗi thời; đưa mô tả phím tắt và nút **▶ Chạy auto / ❚❚ Dừng auto** (đổi màu đỏ nổi bật khi đang chạy) xuống footer dưới cùng.
    - Nối `activityState` & `satThuNpc` cho `WorldScene` và `BotClient`; thêm nhãn cài đặt mới trong `BotPanel`.
  - **Tests & Docs (`tests/activities.test.ts`, `docs/auto.md`):** cập nhật test #13 (`VUOTAI_MAX_PER_DAY = 20`), thêm test #19 và #20 kiểm chứng `normalizeAuto`, trọn luồng Auto Sát Thủ / Vượt Ải đúng giờ tại Nhiếp Thí Trần, ưu tiên mục tiêu và giới hạn `< 30 msg/s`.
  - **HUD Nhiệm vụ dưới bản đồ nhỏ (`apps/client/src/ui/hud/{questTracker.ts,questTrackerItems.ts,questTracker.css,minimap.css,Hud.ts}`):** thêm `QuestTrackerHud` neo trong `#hud-top-right` ngay dưới `#hud-minimap`, hiển thị ngắn gọn loại hoạt động (`Vượt Ải`, `Săn Boss`, `Dã Tẩu`), tên nhiệm vụ và tiến độ; mục đang diễn ra làm sáng nổi bật (`is-active`), mục đang chờ hiển thị màu trắng (`is-waiting`); hỗ trợ thu gọn/mở rộng (collapse, lưu `localStorage`), tự ẩn khi không có nhiệm vụ và thêm test #21 trong `tests/activities.test.ts`.

## 2026-12-03 · Tự động di chuyển dò tìm quái khi không có quái ở gần (`AutoPlay.roamForTargets`)

- **Thay đổi:**
  - `packages/shared/src/auto/AutoPlay.ts`: bổ sung cơ chế tuần tra có hướng (`roamForTargets()`, các hằng `AUTO_ROAM_STEP = 1100`, `AUTO_ROAM_ARRIVE_DIST = 140`, `AUTO_ROAM_STALL_MS = 1800`, `AUTO_ROAM_LEG_MAX_MS = 6500`, `AUTO_ROAM_MOVE_GAP_MS = 1000`). Khi `autoSeek` (hoặc đang có nhiệm vụ Dã Tẩu) bật và không tìm thấy mục tiêu nào trong AOI, nhân vật tự di chuyển theo hướng (tự lên ngựa nếu xa), lệch nhẹ khi tới điểm đến, bẻ góc gắt luân phiên trái/phải khi kẹt tường, giữ điểm đến trong biên bản đồ `MAPS[mapId]`, giãn nhịp `>= 1000 ms/lệnh` (`< 30 msg/s`) và dừng ngay để đánh khi phát hiện quái mới.
  - `tests/auto-roam.test.ts`, `package.json`, `docs/auto.md`: thêm 7 unit test kiểm chứng tự di chuyển/lên ngựa, điều kiện tắt, giới hạn tốc độ `< 30 msg/s`, nối chặng khi tới nơi, bẻ hướng khi kẹt, giữ trong biên bản đồ và ngắt roam đánh quái ngay khi gặp địch; nối vào `test:auto` và cập nhật tài liệu.
- **Kiểm chứng:** `node --import tsx --test tests/auto-roam.test.ts` (**7/7 pass**), `node --import tsx --test tests/auto-behavior.test.ts tests/auto-hp-mode.test.ts tests/auto-server-target.test.ts tests/activities.test.ts` (**76/77 pass**, chỉ 1 lỗi sẵn có ở Vũ Hồn `auto-behavior.test.ts:139`), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-12-02 · Tạo Tauri v2 wrapper app đa instance (`desktop/`, v0.2.0)

- **Thay đổi:**
  - Khởi tạo codebase độc lập tại `desktop/` (không thuộc npm workspaces của repo game): `package.json`, `ui/settings.html`, `README.md`, `src-tauri/`.
  - Dùng Codex CLI tạo icon `desktop/assets/app-icon.png` (`1024×1024` RGBA PNG) và chạy `npm run icon` (`tauri icon`) sinh đầy đủ bộ icon vào `desktop/src-tauri/icons/`.
  - Triển khai `desktop/src-tauri/src/lib.rs`: mở thẳng URL `http://localhost:5173` (hỗ trợ đổi URL qua menu `Instance → Đổi URL game…` / `Cmd+,`, `JX_GAME_URL`, hoặc `--url`), cấp phát slot `1..=256` bằng file lock (`fs2`) và tách biệt hoàn toàn bộ nhớ từng instance qua `profile_identifier` (macOS/Windows) hoặc `data_directory` (Linux), kèm menu `Cmd+N` (mở instance mới), `Cmd+R` (tải lại), `Cmd+W` (đóng) và menu **Kích thước** (`1291×846` To, `640×400` Nhỏ + áp dụng cho tất cả cửa sổ).
- **Kiểm chứng:** `sips` xác nhận `desktop/assets/app-icon.png` (`1024×1024`, alpha); `cargo test --manifest-path desktop/src-tauri/Cargo.toml` (**5/5 pass**); `cargo check` (0 lỗi, 0 cảnh báo); `npm run build` trong `desktop/` xuất thành công `desktop/src-tauri/target/release/bundle/macos/JXLauncher_v0_2_0.app`. Chưa commit/push.

## 2026-12-02 · Thêm 2 chế độ bơm máu Auto (`normal` / `burst` 2–3 bình liên tục)

- **Thay đổi:**
  - `packages/shared/src/auto/settings.ts`: thêm `AutoHpMode = 'normal' | 'burst'`, `autoHpMode` (mặc định `'normal'`), `autoHpBurstCount` (`2 | 3`, mặc định `2`) vào `AutoSettings`, `DEFAULT_AUTO` và `normalizeAuto()`.
  - `packages/shared/src/auto/AutoPlay.ts`: thêm `POTION_BURST_GAP_MS = 150` và bộ đếm `burst` trong `this.potion`; Chế độ 1 (`normal`) giữ nguyên 1 bình/lượt (kèm `rush` 500 ms khi `< autoHp / 2`); Chế độ 2 (`burst`) cho phép bơm liên tục `2–3` bình HP cách nhau `150 ms` trong cùng một đợt khi HP vẫn dưới ngưỡng `autoHp`% để tận dụng cơ chế xếp chồng pump của server (`apps/server/src/world/systems/potions.ts`) giảm sốc sát thương (MP giữ nguyên 1 bình/lượt, tổng tốc độ gửi gói xa dưới `30 msg/s`).
  - `apps/client/src/ui/windows/auto.ts` & `tools/bots/ui/BotPanel.ts`: thêm chọn **Chế độ bơm máu** và thanh trượt **Số bình máu bơm liên tục (2–3)** (ẩn khi đang chọn Chế độ 1) trong tab **Thuốc** và trang quản lý Bot.
  - `docs/auto.md`, `tests/auto-hp-mode.test.ts`, `package.json`: cập nhật tài liệu, thêm 4 test kiểm chứng `normalizeAuto`, chế độ 1, chế độ 2 (2–3 bình, dừng khi hồi đủ, `< 30 msg/s`, MP không burst) và cộng dồn pump trên server.
- **Kiểm chứng:** `node --import tsx --test tests/auto-hp-mode.test.ts tests/market-auto-profile.test.mts` (**10/10 pass**), `npm run test:auto` (**79/81 pass**, chỉ 2 lỗi có sẵn ở Vũ Hồn `auto-behavior.test.ts` và `training-return.test.mts`), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-12-02 · Sửa kẹt trạng thái "Đang trong ải" & tự động thoát tổ đội khi chết / thoát game / đổi nhân vật

- **Thay đổi:**
  - `apps/server/src/world/activities.ts` & `apps/server/src/net/MapRoom.ts`: thêm `ActivityManager.onLeaveVuotAi(charId, w, now)` xóa `charId` khỏi `room.participants`, đẩy snapshot mới cho client và dọn sạch phòng (`evacuateVuotAiRoom`) khi hết người; gọi khi người chơi bị giết trong ải (`onEntityDeath`), bấm `vuotAiLeave`, thoát phòng (`onLeave`) hoặc chuyển khỏi map Vượt Ải (`transfer`).
  - `apps/server/src/world/teams.ts`, `apps/server/src/world/systems/combat.ts` & `apps/server/src/net/MapRoom.ts`:
    - Thêm `teamLeaveOnDeath(charId, sim, mapId)` (gọi trong `combat.ts:kill()`) và tham số `immediate = true` cho `teamOffline()` khi rời game / đổi nhân vật (`MapRoom.onLeave()`); chuyển map (`transfer()`) vẫn giữ grace period `30s`.
    - Thêm `pickNearestLeader()` trong `removeMember()`: nếu đội trưởng chết hoặc thoát, chuyển quyền đội trưởng cho thành viên cùng map ở gần nhất (hoặc người online kế tiếp nếu không cùng map).
  - `tests/activities.test.ts`: bổ sung test #17 và #18 kiểm chứng xóa trạng thái `inRoom`/dọn phòng khi chết hoặc rời ải, và tự thoát tổ đội + chuyển đội trưởng cho người gần nhất.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts` (**18/18 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chưa commit/push.

## 2026-12-02 · Vượt Ải đợt 2: EXP 5 dải level, ải 20+ dùng 3x–6x cân bằng 5 hệ, giảm khống chế 40%/80%, rơi Hoàng Kim & tổ đội tối đa 3 người

- **Thay đổi:**
  - `packages/shared/src/activities/vuotai.ts`:
    - Thêm `VUOTAI_MAX_TEAM_SIZE = 3`, `VUOTAI_SKILL_LEVEL_90_150 = 20`, `VUOTAI_ELEMENTS`, `VUOTAI_GENERATING_ELEMENT`, `VUOTAI_3X_SKILLS`, bổ sung skill 9x Thiên Vương (`322, 323`) vào `VUOTAI_9X_SKILLS.kim`, thêm `uses3x` vào `VuotAiWaveSpec` và `vuotAiWaveExp(wave, playerLevel)` chia 5 dải cấp (`1–79`, `80–99`, `100–119`, `120–149`, `150–200`; ải 28 cao nhất).
    - Chuẩn hóa **ải 20–24** (`count: 10`, `uses3x: true`, `uses6x: true`, giảm khống chế/phục hồi `40%`) và **ải 25–28** (`count: 10` / hộ vệ 28 `count: 5`, giảm khống chế/phục hồi `80%` cho cả quái và boss).
  - `apps/server/src/world/teams.ts`: thêm `getTeamMemberIds(charId)` để lấy danh sách thành viên trong tổ đội.
  - `apps/server/src/world/activities.ts`:
    - `vuotAiEnter()` giới hạn tổ đội tối đa 3 người và đưa toàn bộ thành viên tổ đội đang online (trên mọi map) vào Vượt Ải bất kể ai trong đội đăng ký.
    - `spawnVuotAiWave()` & `addVuotAiSkills()`: từ ải 20+ chia đều `20%` mỗi hệ cho 5 hệ ngũ hành (`VUOTAI_ELEMENTS[i % 5]`); skill 9x và 150 đặt ở level `20`; Boss ải 25+ bật `multiSchool` dùng skill 9x của hệ bản thân và hệ tương sinh (`≥ 3` hệ phái).
    - `onVuotAiWaveCleared()` & `finishVuotAiRoom()`: thưởng EXP theo `vuotAiWaveExp(wave, level)` của từng người chơi.
    - `dropVuotAiRewards()`: từ ải 20+ rơi đá Hoàng Kim (`vanloc-thach`, `huyenvien-thach`, `kimo-thach`, `xichlan-thach`, `minhphuong-thach`, `trangbi-thach`) và trang bị Hoàng Kim (không rơi ngân lượng, không rơi đồ xanh); Boss ải 25+ rơi 2–3 trang bị Hoàng Kim phẩm chất cao (`gq` 8–10) + 3 đá bậc cao.
  - `tests/activities.test.ts`: bổ sung test #14, #15, #16 kiểm chứng đầy đủ 8 yêu cầu.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts` (**16/16 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chưa commit/push.

## 2026-12-02 · Nâng giới hạn Vượt Ải lên 4 lần/ngày & thêm Reset Vượt Ải vào Lệnh bài

- **Thay đổi:**
  - `packages/shared/src/activities/vuotai.ts`: nâng `VUOTAI_MAX_PER_DAY` từ `2` lên `4`.
  - `packages/shared/src/items/token.ts`, `apps/server/src/world/{activities.ts,token.ts}`, `apps/client/src/ui/windows/token.ts`: thêm `TokenOp = 'resetVuotAi'` (`ActivityManager.resetVuotAiDaily`), nút **Reset số lần Vượt Ải** trong Lệnh bài đặt lại `completedToday = 0` và đồng bộ ngay về client.
  - `docs/activities-report.html`, `tests/activities.test.ts`: cập nhật báo cáo & thêm test #13.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts` (**13/13 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chưa commit/push.

## 2026-12-02 · Vượt Ải nâng cao: HUD hiển thị ải hiện tại, tăng độ khó từ ải 20, kháng khống chế ≥ 60% & skill 6x/9x/120/150

- **Thay đổi:**
  - `packages/shared/src/activities/vuotai.ts`: bổ sung bảng `VUOTAI_6X_SKILLS`, `VUOTAI_9X_SKILLS`, `VUOTAI_120_SKILLS`, `VUOTAI_150_SKILLS` và mở rộng `vuotAiWaveSpec()`:
    - Từ **ải 20–24**: tăng mạnh HP, sát thương, kháng, tốc độ đánh (`attackCooldown`, `attackCycleMs`) và giảm khống chế (`25–45%`) theo từng ải.
    - Từ **ải 25–27**: giảm thời gian làm chậm/choáng/độc/phục hồi `65–75%` (`≥ 60%`), toàn bộ quái dùng skill 6x, mỗi ải có thêm 1 Boss dùng skill 9x.
    - **Ải 28**: Hộ vệ dùng skill 6x; Boss cuối (Hoàng Kim, `2.500.000` HP, kháng `85`, giảm khống chế `75%`) dùng cả skill 9x, 120 và 150.
  - `apps/server/src/world/activities.ts`: cập nhật `spawnVuotAiWave()` áp dụng đầy đủ chỉ số/kháng khống chế/skill mới, đồng thời đẩy `S2C.activityState` realtime (`pushVuotAiRoomPlayers`) khi spawn, khi diệt quái và mỗi giây trong `tick()`.
  - `apps/client/src/ui/hud/{vuotAi.ts,vuotAi.css}` & `Hud.ts`: thêm `VuotAiHud` ở góc trên bên trái khi vào map Vượt Ải (`ẢI X/28`, nhãn `BOSS` từ ải 25+, số quái còn lại & đếm ngược thời gian).
  - `tests/activities.test.ts`: thêm test #12 kiểm chứng độ khó ải 20+, giảm khống chế `≥ 60%` & skill 6x/9x từ ải 25, và Boss ải 28 dùng cả skill 120 & 150.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts` (**12/12 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chưa commit/push.
- **Sửa offset chân NPC Nhiếp Thí Trần (`enemy154`):** cập nhật `encodeSheet()` trong `apps/client/tools/gen-activity-npcs.ts` quy đổi `spr.centerX/centerY` (`18, 66`) sang hệ quy chiếu `JX_FOOT [160, 192]` → tái sinh `activity-npcs.gen.ts` (`54, 69, 142, 126`) để hình NPC đứng đúng vị trí thay vì văng lên trên `(-160, -192)`.

## 2026-12-02 · Ngăn Auto lưu/quay lại địa điểm Vượt Ải (`464`, `480..489`)

- **Thay đổi:**
  - `packages/shared/src/activities/vuotai.ts`: thêm `isVuotAiMap()`.
  - `packages/shared/src/activities/phonglangdo.ts`: bổ sung `...VUOTAI_CANDIDATE_MAP_IDS` (`464`, `480..489`) vào `NO_AUTO_RETURN_MAP_IDS` để `isNoAutoReturnMap()` tự động chặn ở cả `trainingMaps()` và `rememberTrainingReturn()` / `resolveSavedTrainingReturn()`.
  - `apps/server/src/world/trainingReturn.ts`: hiển thị thông báo rõ `'Không thể tự động quay lại khu vực Vượt Ải.'` và xóa `trainingReturn` cũ nếu có.
  - `tests/activities.test.ts`: thêm test #11 kiểm chứng `isNoAutoReturnMap(464/480)`, `rememberTrainingReturn` bỏ qua map `464`, và `resolveSavedTrainingReturn` xóa điểm cũ.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts` (**11/11 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chưa commit/push.

## 2026-12-02 · Tinh chỉnh Phong Lăng Độ trên thuyền (`337`): countdown gọn phía trên, quái ×2 mật độ/tốc đánh & ×4 sát thương, giảm khống chế -40%/-60%, chờ cập bến 5s & ẩn NPC khi chạy

- **Thay đổi:**
  - `apps/client/src/ui/hud/{phongLangDo.css,phongLangDo.ts}`: chuyển đồng hồ đếm ngược pha `sailing`/`arriving` lên góc trên bên trái (`top: 52px; left: 14px`, mobile `top: 48px; left: 10px`) phía trên dải kỹ năng bị động (`#hud-top-status`), bỏ hoàn toàn nền/viền/bo góc của `.pld-corner-timer`.
  - `packages/shared/src/activities/{types.ts,phonglangdo.ts}`: thêm pha `PldPhase = 'arriving'` (`PLD_ARRIVING_SEC = 5`); tăng gấp đôi mật độ quái (`PLD_WAVE_INITIAL_COUNT = 32`, `PLD_WAVE_ADD_COUNT = 20`, `PLD_MAX_ALIVE_MOBS = 72`, `PLD_MOB_COUNT = 52`), tăng gấp đôi tốc đánh (`PLD_MOB_ATTACK_COOLDOWN = 0.6`, `PLD_MOB_ATTACK_CYCLE_MS = 450`; boss `0.8` / `500`), tăng gấp 4 sát thương (`PLD_MOB_BASE_DAMAGE = [960, 1520]`, `PLD_BOSS_BASE_DAMAGE = [2880, 4320]`) và giảm thời gian làm chậm/choáng/trúng độc/phục hồi (`-40%` quái thường, `-60%` Boss Xanh).
  - `apps/server/src/world/activities.ts`: áp dụng sát thương/tốc đánh/`controlReduction`/`hitRecover` khi spawn quái & boss Phong Lăng Độ; thêm `beginPldArrival()` khi hết giờ `sailing` để xóa toàn bộ quái & boss ngay lập tức, giữ người chơi trên thuyền `5s` (`arriving`) rồi mới đưa sang bờ Bắc (`PLD_NORTH_BANK_POS`); đồng bộ `pushPldBoatPlayers` khi chuyển sang `sailing`.
  - `apps/client/src/game/WorldScene.ts` & `apps/client/src/ui/windows/activities.ts`: tự động ẩn/xóa NPC trên thuyền (`syncBoatNpcs`) ngay khi bước vào pha `sailing` hoặc `arriving`, cập nhật nhãn pha `arriving`.
  - `tests/activities.test.ts`: cập nhật test #4 kiểm chứng mật độ, tốc đánh, sát thương, giảm khống chế `-40%`/`-60%`, xóa quái ngay khi hết giờ & chuyển bờ Bắc sau 5s.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts tests/drop-config.test.ts` (**17/17 pass**, 0 fail), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi).

## 2026-12-02 · Nâng cấp Phong Lăng Độ (`336`, thuyền `337`) & Mạc Bắc Thảo Nguyên (`341`)

- **Thay đổi:**
  - `packages/shared/src/activities/phonglangdo.ts` & `apps/client/src/ui/hud/{phongLangDo.ts,phongLangDo.css}`: giảm thời gian chờ lên thuyền `PLD_BOARDING_SEC = 30` (30 giây); khi sang `phase === 'sailing'` tự ẩn hộp thoại thông báo và chỉ hiển thị bộ đếm ngược cỡ lớn (`30px`, mobile `24px`) ở góc trên bên trái.
  - `apps/server/src/world/activities.ts`: sinh quái trên thuyền liên tục theo đợt (`PLD_WAVE_INTERVAL_MS = 25_000`, ban đầu `16` con, thêm `10` con/đợt, tối đa `36` con sống) với tỉ lệ ngũ hành đồng đều 5 hệ (`kim`, `moc`, `thuy`, `hoa`, `tho` = 20%/hệ) và tăng sức mạnh dần theo tiến độ chuyến (`pldWaveScaling`: HP `1×→2.5×`, sát thương `1×→1.8×`, EXP `1×→2.0×`); ở nửa thời gian (`150s`) xuất hiện `4` Boss Xanh (`boss: 1`, `1.500.000` HP, `250.000` EXP) dùng kỹ năng 9x đúng hệ (`PLD_BOSS_9X_SKILLS`) và có rơi đồ (`dropLoot`).
  - `packages/shared/src/maps/training.ts` & `apps/server/src/world/trainingReturn.ts`: chặn Auto tự động quay lại Phong Lăng Độ (`336`, `337..339`) và Mạc Bắc Thảo Nguyên (`341`) qua `isNoAutoReturnMap()` trong `trainingMaps()`, `rememberTrainingReturn()` và `resolveSavedTrainingReturn()`.
  - `apps/server/src/world/systems/{spawner.ts,drops.ts}` & `apps/server/src/world/progress.ts`: áp dụng `getSpecialMapBonus()` tăng EXP, ngân lượng, tỉ lệ & chất lượng đồ rơi tại Phong Lăng Độ và đặc biệt Mạc Bắc Thảo Nguyên (`341`, đồng thời tăng HP `2.2×` / sát thương `1.6×` cho quái, tập trung rơi bí kíp 90/120/150, `huyenvien-lenh`, `kimo-lenh`, `trangbi-lenh`, Xích Lân Lệnh, nhất là từ boss).
  - `tests/activities.test.ts` & `apps/server/src/world/systems/drops.ts`: cập nhật test #4, thêm test #10 (nạp nav/spawn cho map `341` trong `test.before`), sửa optional chaining `killer.a?.team ?? ''` để không lỗi với mock test.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts tests/drop-config.test.ts` (**17/17 pass**, 0 fail), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi).

## 2026-12-02 · Đơn giản hóa Thần Tài (Con Số May Mắn): chọn 3 số (0–9), quay ngay trên giao diện card lớn, lưu bền & tự reset

- **Thay đổi:**
  - `packages/shared/src/activities/{luckyNumber.ts,types.ts}`, `packages/shared/src/items/activities.ts`, `packages/shared/src/npcs/towns.ts`: chuyển sang chọn đúng 3 số khác nhau (`0–9`), quay ngẫu nhiên 3 số (`drawLuckyNumbers`), 3 bậc quà tăng dần (`1 / 2 / 3` số trùng: `20k..1M` lượng, `50k..2M` EXP, `0 / 2 / 10` Mảnh SHXT), cooldown `1.200 ms`, thay op bằng `luckySpin`, lưu `spinsToday`/`totalSpins`/`totalWins`/`lastSpin` (tương thích dữ liệu cũ qua `normalizeCharacterActivities`).
  - `apps/server/src/world/activities.ts` & `apps/server/src/net/MapRoom.ts`: bỏ lịch `16:45`, triển khai `luckySpin` (ưu tiên trừ 1 Phú Quý Cẩm Hạp rồi mới trừ `10.000` lượng qua `sim.money`, trao quà ngay, thông báo toàn server khi trúng 3/3) và gọi `saveCharacter(sim)` ngay khi `res.invChanged` để ghi nhận bền xuống DB.
  - `apps/client/src/ui/windows/{activities.ts,activities.css}` & `apps/client/src/game/WorldScene.ts`: thiết kế màn hình quay số card lớn (3 card sân khấu có hiệu ứng quay, lưới 10 nút số lớn `0–9`, 3 card bậc thưởng, responsive Web/Desktop/Mobile), tự reset màn hình sau `2,5s` (hoặc khi chọn số mới / chuyển tab / đóng cửa sổ).
  - `tests/activities.test.ts`: cập nhật test #3 kiểm chứng quay 3 số `0–9`, 3 bậc quà tăng dần, tương thích dữ liệu cũ, ưu tiên Cẩm Hạp, trừ lượng, cooldown và lưu ngay vào `db`.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts` (**8/8 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi).

## 2026-12-02 · Thoát khi đang trên thuyền Phong Lăng Độ tự reset về bờ Nam (map `336`)

- **Thay đổi:**
  - `apps/server/src/world/activities.ts`: thêm `pldParticipants`, `isOnActivePldBoat(charId)`, `onLeavePldBoat(charId)`; `evacuatePldBoat(w, toNorthBank = false)` chỉ đưa sang bờ Bắc (`PLD_NORTH_BANK_POS`) khi kết thúc chuyến (`endPhongLangDo`), còn khi dọn pha `closed` đẩy về bờ Nam (`dock.raw.entry`).
  - `apps/server/src/world/trainingReturn.ts`: `resolveSavedTrainingReturn()` bỏ qua lỗi `'Chỉ trở lại bãi luyện công từ trong thành.'` khi đang ở map `Country` (`return {}`) và không khóa `point.mapId` cho bot `mode === 'village'`.
  - `apps/server/src/net/MapRoom.ts`: trong `onLeave` và `onDispose`, nếu nhân vật đang ở trên map thuyền Phong Lăng Độ (`isPldBoatMap`) thì gọi `activities.onLeavePldBoat(sim.charId)` và reset DB về bờ Nam map `336` (`4080, 10448`).
  - `apps/server/src/mapRegistry.ts`: trong `resolveCharacterMap()`, nếu nhân vật đang lưu ở map thuyền nhưng `!activities.isOnActivePldBoat(char.id)` (đã thoát giữa chừng / chuyến đã đóng / server khởi động lại) thì tự reset về bờ Nam map `336`.
  - `tests/activities.test.ts`: bổ sung kiểm chứng `isOnActivePldBoat` / `onLeavePldBoat`, `resolveCharacterMap` reset về bờ Nam và `tickWorld` pha `closed` đẩy về bờ Nam.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts tests/map-access.test.ts` (**9/9 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-02 · Cập nhật thời gian Phong Lăng Độ (2 phút chờ, 5 phút vượt sông) & cập bến bờ Bắc

- **Thay đổi:**
  - `packages/shared/src/activities/phonglangdo.ts`: đổi `PLD_BOARDING_SEC = 120` (2 phút) và `PLD_SAILING_SEC = 300` (5 phút); thêm `PLD_NORTH_BANK_POS = { x: 10112, y: 7792 }` (bờ Bắc map `336` theo `volam-3005/Server/script/timertask/task03.lua`).
  - `apps/server/src/world/activities.ts`: `evacuatePldBoat()` đưa người chơi sang `PLD_NORTH_BANK_POS` (bờ Bắc) khi kết thúc chuyến đò (`endPhongLangDo`), còn `pldLeave` trong lúc chờ 2 phút vẫn đưa về `dock.raw.entry` (bờ Nam `4080, 10448`).
  - `tests/activities.test.ts`: cập nhật test #4 kiểm chứng `120s` chờ / `300s` vượt sông, `canStandAt(getGrid(336), 10112, 7792)` và tọa độ cập bến bờ Bắc khi kết thúc chuyến đò.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts` (**8/8 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-02 · HUD đếm ngược cỡ lớn & khóa rời thuyền / chuyển map trên thuyền Phong Lăng Độ

- **Thay đổi:**
  - **Shared (`packages/shared/src/activities/{phonglangdo.ts,types.ts}`, `packages/shared/src/npcs/towns.ts`):**
    - Thêm `isPldBoatMap(mapId)` và `'pldDevSail'` trong `ActivityOp`; bổ sung `aliveMobs` và `bossSpawned` vào `ActivityStateMsg['pld']`.
    - Đổi `npc-pld-ve` (*Thuyền viên*) trên map `337` sang `action: 'phonglangdo'` để đi qua `pldLeave` và tuân theo pha `boarding` / `sailing`.
  - **Server (`apps/server/src/world/activities.ts`, `apps/server/src/net/MapRoom.ts`, `apps/server/src/world/inventory.ts`):**
    - `ActivityManager`: đẩy `S2C.activityState` mỗi giây tới người chơi trên map thuyền (`pushPldBoatPlayers`) và khi spawn/diệt Thủy Tặc hoặc Boss; `pldLeave` chỉ cho xuống thuyền khi chưa vào `sailing`; chặn `pldEnterDock`, `pldBoard`, `satthuTeleport`, `vuotAiEnter` khi đang ở trên thuyền; thêm `pldDevSail` chuyển ngay sang pha `sailing` khi bật `DEV_TOOLS`.
    - `MapRoom.ts` (`C2S.teleport`, `C2S.train`, `C2S.tkAction`) & `inventory.ts` (`useTownPortal` / Thổ Địa Phù): chặn chuyển map khi nhân vật đang ở trên map thuyền Phong Lăng Độ.
  - **Client (`apps/client/src/ui/hud/{phongLangDo.ts,phongLangDo.css,Hud.ts}`, `apps/client/src/game/WorldScene.ts`, `apps/client/src/ui/windows/activities.ts`):**
    - Thêm `PhongLangDoHud` nổi phía trên giữa màn hình với cỡ chữ lớn (`17px` tiêu đề, `24px` đồng hồ đếm ngược, `14–15px` thông tin/cảnh báo) hiển thị trạng thái **Chờ rời bến** (kèm nút **Xuống thuyền về bến**) hoặc **Đang vượt sông** (số Thủy Tặc còn lại, trạng thái Boss Thủy Tặc Đầu Lĩnh, ẩn nút xuống thuyền); tương thích Web / Desktop / Mobile.
    - Cập nhật đối thoại Thuyền viên trên map thuyền (`WorldScene.ts`) và tab Phong Lăng Độ trong `ActivitiesWindow` (khóa nút rời bến khi `sailing`, thêm nút **Dev: Rời bến ngay** khi `boarding`).
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts tests/map-manager.test.ts` (**15/15 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push; chưa test trực tiếp trên trình duyệt thật.

## 2026-12-02 · Tìm VPS từ lịch sử SSH — bị chặn bởi host key thay đổi

- Theo USER, đã tra lịch sử SSH local; tìm được trong ~/.local/share/fish/fish_history. Đích gần nhất 2026-11-12: root@103.121.91.177, cổng 26266 (cũng có user dainh/dainh4).
- Đã thử SSH BatchMode, StrictHostKeyChecking=yes bằng khóa/agent hiện có. Máy chủ phản hồi nhưng host key khác known_hosts:25; SSH dừng trước bước xác thực tài khoản. ED25519 mới: SHA256:oyhlP/nwbgkhRCirrvkzTVZ78ZuWZMh12b4m7EhuPWo.
- Chờ USER xác minh VPS/IP và fingerprint qua console nhà cung cấp hoặc giải thích cài lại VPS. Không xóa known_hosts, không bỏ kiểm tra host key, chưa đăng nhập hoặc đo tài nguyên; chưa kết luận deploy được. Không sửa mã/deploy/commit/push.

## 2026-12-02 · Fix vị trí Thuyền phu Phong Lăng Độ sang bờ Nam (map `336`) & Map Manager

- **Nguyên nhân:**
  - `apps/client/tools/gen-maps.ts` chưa khai báo `ENTRIES[336]` / `EXTRA_REACHABLE[336]` nên `autoEntry()` chọn `{ x: 9744, y: 7176 }` ở **bờ Bắc** và lọc mất toàn bộ thành phần **bờ Nam** (`130.338` ô) trong `apps/client/public/assets/maps/336/nav.json`.
  - `packages/shared/src/npcs/towns.ts` đặt `npc-thuyenphu` tại `dx: 60, dy: -40` quanh entry bờ Bắc.
  - `packages/shared/src/npcs/placements.ts` (`applyTownPlacements`) chỉ nhận `['City', 'Capital', 'Battlefield']` thay vì `isNpcEditableMap(meta)`, khiến cấu hình lưu cho map `336` (`Cave`) từ Map Manager bị bỏ qua khi nạp `TOWN_NPCS`.
- **Đối chiếu `volam-3005` (`phong-lang-do.md`, `Server/script/startgame/khac/othermap.lua`, `Server/script/feature/phonglangdo/thuyenphu.lua`):**
  - 3 bến **bờ Nam** (`origin = { rx: 64, ry: 74 }`, `ox = 32768, oy = 37888`): Bến 1 `(36704, 96544)` → world `(3936, 10384)`, Bến 2 `(41024, 92960)` → world `(8256, 8592)`, Bến 3 `(49184, 89888)` → world `(16416, 7056)`.
- **Thay đổi:**
  - `apps/client/tools/gen-maps.ts`: thêm `ENTRIES[336] = [4080, 10448]` (bờ Nam ngay đầu Bến 1) và `EXTRA_REACHABLE[336] = [[9744, 7176]]` (giữ nguyên cả bờ Bắc), chạy `JX_CLIENT=/Users/hudy/ws/volam-shxt/Client_VLTK_SHXT npm run gen:maps -w @vltk/client -- --nav 336` cập nhật `apps/client/public/assets/maps/336/nav.json` (`308.111/544.768` ô đi được) và `packages/shared/src/maps/catalog.gen.ts`.
  - `packages/shared/src/npcs/towns.ts`: cập nhật `DEFAULT_TOWN_NPCS[336]` `npc-thuyenphu` về `dx: -144, dy: -64` → world `(3936, 10384)` (Bến 1 bờ Nam).
  - `packages/shared/src/npcs/placements.ts`: dùng `isNpcEditableMap(meta)` trong `applyTownPlacements` để bản lưu map `336` (và `337`, `Country`) trong `town-placements.json` từ `tools/map-manager` áp dụng đúng vào `TOWN_NPCS`.
  - `tools/map-manager/ui/main.ts`: sửa thông báo trạng thái mở map dùng `t.npcEditable` để hiển thị đúng hướng dẫn kéo thả/chỉnh NPC trên map `336`.
  - `tests/activities.test.ts`, `tests/map-manager.test.ts`, `tests/map-manager-routes.test.ts`: kiểm chứng entry bờ Nam `(4080, 10448)`, Thuyền phu `(3936, 10384)`, khả năng đi lại ở cả 3 bến bờ Nam + bờ Bắc, và lưu/nạp API `PUT /api/maps/336/npcs` qua Map Manager.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts tests/map-manager.test.ts tests/map-manager-routes.test.ts tests/map-portals.test.ts` (**19/19 pass**), `npm run test:map-manager` (**12/12 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push; chưa test kéo thả trực tiếp trên trình duyệt thật.

## 2026-12-02 · Tự động làm Nhiệm vụ Dã Tẩu trong Auto (`autoDaTau`) & ràng buộc đứng gần NPC trong thành

- **Thay đổi:**
  - **Shared (`packages/shared/src/activities/datau.ts`, `packages/shared/src/auto/settings.ts`, `packages/shared/src/auto/AutoPlay.ts`):**
    - Thêm `DATAU_NPC_RANGE = 180` và `getDaTauNpcRawPos(mapId)` xác định tọa độ NPC Bạch Bào Tẩu trong thành thị an toàn.
    - Thêm `autoDaTau: boolean` (mặc định `false`) và `autoDaTauReward: DaTauRewardChoice` (mặc định `'exp'`) vào `AutoSettings` / `DEFAULT_AUTO` / `normalizeAuto()`.
    - Tích hợp `handleDaTau()` vào `AutoPlay`: tự về thành, chạy tới sát NPC Dã Tẩu để nhận/trả nhiệm vụ; tiếp tế rồi tự dịch chuyển tới map nhiệm vụ (hoặc bãi luyện đối với `exp`/`money`), tự tìm quái toàn map nhiệm vụ, hoàn thành xong tự về thành nộp thưởng và nhận tiếp nhiệm vụ kế tiếp (có giãn nhịp dưới 30 gói/giây).
  - **Server (`apps/server/src/world/activities.ts`):** thêm `requireNearDaTauNpc()` (kiểm tra `w.meta.safe`, có `npc-datau`, `Number.isFinite(dist) && dist <= DATAU_NPC_RANGE`), bắt buộc cho cả `datauAccept` và `datauComplete`.
  - **Client & Bot (`apps/client/src/game/WorldScene.ts`, `apps/client/src/ui/windows/{auto.ts,activities.ts}`, `tools/bots/{ui/BotPanel.ts,runner/BotClient.ts}`):** nối các callback `mapId`, `daTauState`, `daTauNpc`, `teleport`, `activityAction` vào `AutoPlay`; bổ sung UI bật/tắt `autoDaTau` và chọn `autoDaTauReward` trong tab **Bãi luyện** (`AutoWindow`) và `BotPanel`.
  - **Tài liệu & Tests (`docs/auto.md`, `tests/activities.test.ts`):** cập nhật test #2, #8 đặt nhân vật cạnh NPC, bổ sung test #9 kiểm chứng từ chối khi ở ngoài thành / xa NPC và trọn chu trình `AutoPlay` Dã Tẩu.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts` (**9/9 pass**), `npm run test:auto` (**75/77 pass**, chỉ 2 lỗi sẵn có ở Vũ Hồn `auto-behavior.test.ts` và `training-return.test.mts`), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push; chưa test trực tiếp trên trình duyệt thật.

## 2026-12-02 · Fix giao diện & luồng Nhiệm vụ Dã Tẩu (`ActivitiesWindow`)

- **Thay đổi:**
  - **Shared (`packages/shared/src/activities/datau.ts`):** thêm `getDaTauQuestKindLabel()`, `getDaTauProgress()` (tính tiến độ thống nhất cho cả `kill`, `map_find`, `exp`, `money`, `item`), và `getDaTauViewState()` (quyết định trạng thái `empty` / `in_progress` / `completed`, ẩn hoàn toàn phần thưởng khi chưa hoàn thành và chỉ mở khi đạt tiến độ).
  - **Server (`apps/server/src/world/progress.ts`, `apps/server/src/world/activities.ts`, `apps/server/src/index.ts`):** thêm `setExpGainHook()` nối `gainExp()` → `ActivityManager.onExpGain()` để cộng dồn `q.progress` cho nhiệm vụ Dã Tẩu tích lũy EXP (không mất tiến độ khi thăng cấp), xóa `act.daTau.active` trước khi trao EXP thưởng trong `datauComplete()`, và bổ sung thông báo hoàn thành cho `map_find` / `exp`.
  - **Client UI (`apps/client/src/ui/windows/activities.ts`, `apps/client/src/ui/windows/activities.css`):**
    - Mở rộng và bố cục lại thẻ Dã Tẩu to, rõ ràng (lưới chỉ số Chuỗi / Hôm nay / Tổng tích lũy / Mảnh SHXT, tiêu đề & mô tả lớn, thanh tiến độ kèm phần trăm, hỗ trợ `--hud-w`/`--hud-h`, `@container`, `@media (pointer: coarse)` cho Web/Desktop/Mobile), đồng thời theo dõi `inventory` để cập nhật ngay khi tiền/vật phẩm thay đổi.
    - **Khi chưa hoàn thành tiến độ:** ẩn toàn bộ nút nhận thưởng, hiển thị thông báo rõ còn thiếu bao nhiêu và 2 nút Đổi / Hủy nhiệm vụ (dùng `100` Mảnh SHXT giữ chuỗi hoặc hủy thường mất chuỗi về 0).
    - **Khi đã hoàn thành tiến độ:** hiển thị 4 thẻ lựa chọn phần thưởng lớn có icon trực quan (`xiancaolu-sp.webp` EXP, `money.webp` Ngân lượng, `taskobj400.webp` Mảnh SHXT, `taskobj126.webp` Ngẫu nhiên) gửi `datauComplete`.
  - **Tests (`tests/activities.test.ts`):** bổ sung test #8 kiểm chứng `getDaTauProgress` / `getDaTauViewState` và tiến độ `exp` qua mốc lên cấp + trả thưởng `random`.
- **Kiểm chứng:** `node --import tsx --test tests/activities.test.ts` (**8/8 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push; chưa test trực tiếp trên trình duyệt thật.

## 2026-12-02 · Kiểm tra khả năng triển khai VPS — chờ thông tin SSH

- USER yêu cầu SSH vào VPS và đánh giá có deploy game được không; chưa yêu cầu deploy.
- Chưa kết nối VPS: máy có khóa SSH nhưng không có ~/.ssh/config, chưa xác định host/user/port. Đã hỏi USER thông tin kết nối, không yêu cầu gửi mật khẩu trong chat.
- Đã đối chiếu kiến trúc, package scripts, env example và nguồn bootstrap/network: cần Node 22+, server Colyseus/WebSocket, client build, tài nguyên ngoài Git, lưu bền data và cấu hình public (DEV_TOOLS=0, HTTPS/WSS). Chưa xác minh tài nguyên VPS, cổng, dịch vụ đang chạy hoặc tải người chơi.
- HEAD 55a38fe; CURRENT còn ghi thay đổi độc/UI chưa commit dù git log cho thấy đã commit; giữ nguyên các thay đổi hoạt động/Map Manager đang có. Không sửa mã hoặc cấu hình máy/VPS, không commit/push/deploy.

## 2026-12-02 · Sửa lỗi 0 sát thương độc khi giảm thời gian độc 95%, ẩn số 0 thuần độc & nâng Ngũ Độc theo `volam-3005`

- **Nguyên nhân:** Khi mục tiêu mặc đủ bộ Kim Ô (tổng `poisontimereduce_p = 120–140%`, kẹp trần `95%`), thời gian độc 60 frame (`3333 ms`) bị rút còn `167 ms < 556 ms` (`periodMs`), khiến `updateEffects()` không chạy nhịp độc nào (`0 tick`). Ngoài ra `block_rate` (10–20%) và chỉ số Ngũ Độc vẫn đang ở mức SHXT cũ.
- **Thay đổi:**
  - `packages/shared/src/formulas/effects/poison.ts` (`poisonFromHit`) & `docs/formulas/effects.md`: giữ nguyên trần `EFFECTS.poisonReduceMax = 95`, kẹp `totalMs = Math.max(periodMs, Math.round(frames * FRAME_MS))` để luôn nhảy tối thiểu 1 nhịp độc.
  - `packages/shared/src/formulas/damage.ts` (`resolveHit`): hỗ trợ `me2earthdamage_p` và `earth2medamage_p` cho cả sát thương trực tiếp và `parts.poison.tick`.
  - `packages/shared/src/skills/common/skill-overrides.ts`: cập nhật theo `volam-3005` cho **Vạn Độc Thực Tâm (`#73`)** (`poisontimereduce_p` `-105% → -300%`), **Ngũ Độc Kỳ Kinh (`#75`)** (`addpoisondamage_v` / `addpoisonmagic_v` `+5 → +201`, `anti_block_rate` `+30%`, `anti_poisonres_p` `+30%`, `me2earthdamage_p` / `earth2medamage_p` `+20%`, giữ tốc đánh/ra chiêu `+20%`), và **Hình Tiêu Cốt Lập (`#1066`)** (`poisondamage_v` `35 → 700 (lv20) → 910 (lv26)`, giữ `60/10` frame).
  - `apps/client/src/game/fx/Effects.ts`: bỏ qua vẽ số `0` nổi khi đòn thuần độc chạm mục tiêu (`shownDmg <= 0`).
  - `tests/control-effects.test.ts`: thêm 2 test kiểm chứng 1 nhịp độc tối thiểu ở trần `95%` / `140%` và bộ `#75/#73/#1066` đánh Võ Đang full Kim Ô.
- **Kiểm chứng:** `npm run test:effects` (**24/25 pass**; 1 lỗi có sẵn ở `tests/control-effects.test.ts:192` do `PVP.counterDamageScale` là `0.6` thay vì `0.4`, cả 2 test mới đều pass), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` (0 lỗi). Chưa commit/push.

## 2026-12-02 · Cập nhật bảng Trang bị và Thuộc tính (`CharacterWindow`)

- **Thay đổi (`apps/client/src/ui/windows/character.ts`, `apps/client/src/ui/windows/character.css`):**
  - Chuyển ô thuộc tính ngũ hành (`#ca-series`, `hệ ...`) sang bên phải ô Tên (`#ca-name`) trong `.ca-name-row`.
  - Bỏ 3 hàng Sinh lực (`#ca-hp`), Nội lực (`#ca-mp`), Thể lực (`#ca-sta`) và thay 4 hàng cạnh chân dung bằng: `T.Gian làm chậm` (`freezetimereduce_p`, trần `EFFECTS.freezeReduceMax`), `T.Gian choáng` (`stuntimereduce_p`, trần `EFFECTS.stunReduceMax`), `T.Gian trúng độc` (`poisontimereduce_p`, trần `EFFECTS.poisonReduceMax`) và `T.Gian phục hồi` (`p.combat.hitRecover`); mở rộng cột nhãn `.ca-vit` lên `102px 1fr`.
- **Kiểm chứng:** `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt.

## 2026-12-01 · Tích hợp 4 bậc Hoàng Kim (Xích Lân, Minh Phượng, Đằng Long, Tinh Sương) & Trang Bị Lệnh / Trang Bị Thạch dùng chung

- **Mục tiêu:** Chuyển toàn bộ 4 bậc trang bị Hoàng Kim từ `/Users/hudy/ws/volam-3005` sang `jx-system-online`, bổ sung **Trang Bị Lệnh** / **Trang Bị Thạch** dùng chung cho cả 7 bậc (`Vân Lộc → Tinh Sương`), giữ nguyên Lệnh/Thạch riêng từng bậc, và cập nhật menu Lệnh bài chỉ còn nút nhận **Trang Bị Thạch**.
- **Thay đổi:**
  - **Generator & Assets:**
    - Thêm `apps/client/tools/gen-high-gold.ts` (`npm run gen:high-gold -w @vltk/client`): sinh `packages/shared/src/items/{xichlan,minhphuong,danglong,tinhsuong}.gen.ts` (mỗi bậc 290 món / 29 bộ / 13 môn phái gồm cả Hoa Sơn, Vũ Hồn, Tiêu Dao; `needToActive: [4, 7]`) và trích xuất 189 icon `.webp` lossless vào `apps/client/public/assets/items/`.
    - Thêm `apps/client/tools/gen-high-gold-sprites.ts` (`npm run gen:high-gold-sprites -w @vltk/client`): trích xuất 9.000 spritesheet ngoại hình mặc nhân vật (mũ, áo, vũ khí) vào `apps/client/public/assets/char/{man,woman}/`, sinh `apps/client/src/art/jx/high-gold.gen.ts` và nối overlay vào `apps/client/src/art/jx/index.ts`.
  - **Shared (`packages/shared`):**
    - Mở rộng `GoldTier` trong `packages/shared/src/items/gold.ts` (`vanloc | huyenvien | kimo | xichlan | minhphuong | danglong | tinhsuong`).
    - Cập nhật `packages/shared/src/items/vanloc.ts`, `items.ts`, `index.ts`, `packages/shared/src/bosses/types.ts`, `packages/shared/src/protocol.ts`, `packages/shared/src/items/token.ts`: thêm `TRANGBI_LENH_ID` (`trangbi-lenh`), `TRANGBI_THACH_ID` (`trangbi-thach`), `UNIVERSAL_GOLD_CRAFT`, Lệnh/Thạch riêng của 4 bậc mới (`maxStack: 500`), đăng ký vào Quân Nhu Quan (`tongkim`), `GOLDEN_BOSS_SPECIAL_ITEMS`, `VanLocMsg.universal`, và `TokenOp` `'trangbiThach'` (`TOKEN.trangbiThachQty = 100`).
  - **Server (`apps/server`):**
    - `apps/server/src/world/vanloc.ts` (`handleVanLoc`): hỗ trợ ghép `Trang Bị Lệnh` từ `10 Trang Bị Thạch` (`universal: true`), đổi trang bị của bất kỳ bậc nào bằng Lệnh riêng hoặc `Trang Bị Lệnh`, và trùng luyện bằng Thạch riêng (trừ trước) hoặc `Trang Bị Thạch`.
    - `apps/server/src/world/token.ts` (`useToken`): thêm `case 'trangbiThach'` cấp `100 × Trang Bị Lệnh` và `100 × Trang Bị Thạch`.
  - **Client UI (`apps/client`):**
    - `apps/client/src/ui/windows/{vanloc.ts,vanloc.css}`: hiển thị đủ 7 bậc trên thanh chọn, hiển thị số lượng `Trang Bị Lệnh` / `Trang Bị Thạch`, thêm khối **Ghép Trang Bị Lệnh (Dùng chung mọi bậc)** trong tab Ghép Lệnh, và bật nút đổi/trùng luyện khi đủ tổng tài nguyên riêng + dùng chung.
    - `apps/client/src/ui/windows/{token.ts,token.css}`: bỏ 3 nút `vanlocMaterials`, `huyenvienMaterials`, `kimoMaterials`; thêm nút **Nhận Trang Bị Lệnh & Thạch** (`trangbiThach`: `100` Lệnh + `100` Thạch) và nút **Chỉnh sửa điểm Tài phú** (`fortune`: nhập số tùy ý 0–10.000.000, mốc nhanh 10k–500k hoặc trả về mặc định); cập nhật nhãn màu cho 4 bậc mới.
  - **Tài phú tùy chỉnh (`fortuneOverride`):**
    - `packages/shared/src/formulas/fortune.ts` (`isMantleActive`), `packages/shared/src/items/token.ts` (`TokenOp 'fortune'`, `TOKEN.fortuneMax`), `packages/shared/src/protocol.ts` (`TokenMsg.fortune`).
    - `apps/server/src/{account/db.ts,net/MapRoom.ts,world/entity.ts,world/players.ts,world/progress.ts,world/token.ts}`: lưu bền `fortuneOverride` theo nhân vật, áp dụng trực tiếp vào `sim.fortune` và điều kiện kích hoạt Phi phong (`isMantleActive`), đồng bộ ngay qua `progress`.
  - **Trùng luyện Hoàng Kim (`MAX_GOLD_QUALITY = 10` & hiển thị `+gq`):**
    - `packages/shared/src/items/gold.ts` (`MAX_GOLD_QUALITY = 10`), `packages/shared/src/items/describe.ts` (`itemDisplayName`, `describeItem`): tự động gắn `+1`..`+10` ở cuối tên trang bị Hoàng Kim có `gq > 0` trên mọi tooltip.
    - `apps/server/src/world/vanloc.ts` (`handleVanLoc`): chặn trùng luyện khi `(cur.gq ?? 0) >= MAX_GOLD_QUALITY` (không trừ Thạch/lượng, giữ nguyên `+10`).
    - `apps/client/src/ui/windows/vanloc.ts` (`renderReforge`): hiển thị tên kèm `+gq`, nhãn `Trùng luyện: +gq/10` và khóa nút (`Đã đạt tối đa (+10)`) khi đã max.
  - **Nhận cả bộ Hoàng Kim tại Thợ Rèn (`exchangeSuite`):**
    - `packages/shared/src/protocol.ts` (`VanLocMsg`): thêm `op: 'exchangeSuite'`.
    - `apps/server/src/world/vanloc.ts` (`handleVanLoc`): đổi cả bộ 10 món trong 1 lệnh, ưu tiên trừ Lệnh riêng trước rồi bù bằng `Trang Bị Lệnh`, kiểm tra atomic đủ chỗ cho cả 10 món mới trừ lệnh và thêm vào túi.
    - `apps/client/src/ui/windows/vanloc.ts` (`renderExchange`): thêm nút **Nhận cả bộ (10 Lệnh)** ngay cạnh selectbox chọn bộ trang bị.
- **Kiểm chứng (`tests/high-gold-tiers.test.ts`, `tests/token-fortune.test.ts`):**
  - `node --import tsx --test tests/high-gold-tiers.test.ts tests/vanloc.test.ts tests/huyenvien-kimo.test.ts` (**21/21 pass**); `tests/token-fortune.test.ts`, `tests/bot-tk-gold-gear.test.ts`, `tests/sprite-packed-dirs.test.ts` đều pass trước đó.
  - `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-12-02 · Triển khai 5 Nhiệm vụ & Hoạt động (Sát Thủ, Dã Tẩu, Con Số May Mắn, Phong Lăng Độ, Vượt Ải)

- **Bản đồ & Vật phẩm:**
  - Chạy `gen:maps` sinh thêm map `337` (*Bến thuyền 1* cho Phong Lăng Độ) và `464` (*Thách thức thời gian Sơ cấp 1* cho Vượt Ải) vào `packages/shared/src/maps/catalog.gen.ts` (`178` maps).
  - Thêm `packages/shared/src/items/activities.ts`: **Sát Thủ Giản** (`satthu-gian`), **Mảnh Sơn Hà Xã Tắc** (`shxt-piece`), **Phú Quý Cẩm Hạp** (`phuquy-camhap`, bán tại Kỳ Trân Các), đăng ký vào `items.ts` & `shops.ts`.
- **Shared (`packages/shared/src/activities/`):** thêm `types.ts`, `satthu.ts` (20 Boss Sát Thủ tại 5 map `321, 225, 93, 75, 340`), `datau.ts` (roll nhiệm vụ theo cấp + 9 mốc tích lũy `500..10000`), `luckyNumber.ts` (quay 10 số `00..99`, tính trùng khớp 1–6 số), `phonglangdo.ts` (lịch 8 chuyến/ngày), `vuotai.ts` (lịch 18 khung giờ/ngày, 28 đợt quái/boss); mở rộng `protocol.ts` (`C2S.activityAction`, `S2C.activityState`) và `npcs/towns.ts` (Nhiếp Thí Trần, Bạch Bào Tẩu, Thần Tài, Thuyền phu Phong Lăng Độ).
- **Server (`apps/server`):**
  - Cập nhật `account/db.ts` (`CharacterRecord.activities`, `DbShape.luckyNumber`) và `world/entity.ts` (`Sim.activityTag`).
  - Thêm `world/activities.ts` (`ActivityManager`) quản lý vòng đời cả 5 hoạt động, lịch giờ thực `tick()`, xử lý trong từng `World.ts` (`tickWorld`), `systems/combat.ts` (`onEntityDeath`), `net/MapRoom.ts` (`C2S.activityAction` & push `S2C.activityState`) và `index.ts`.
- **Client UI (`apps/client`):**
  - Thêm `state/activities.ts`, nối `S2C.activityState` trong `net/room.ts`, `activityAction` trong `game/ports.ts` & `WorldScene.ts` (kèm đối thoại 4 NPC mới).
  - Thêm cửa sổ 5 tab `ui/windows/activities.ts` + `activities.css`, nối vào `Hud.ts` và thêm nút **HĐ** trên `ui/hud/quickbar.ts`.
- **NPC chuẩn `volam-3005` & Sắp xếp trong Map Manager:**
  - Thêm `apps/client/tools/gen-activity-npcs.ts` (`npm run gen:activity-npcs -w @vltk/client`) trích xuất 5 sprite gốc từ `/Users/hudy/ws/volam-3005/Client/data/*.pak`: `enemy154` (Nhiếp Thí Trần), `enemy081` (Bạch Bào Tẩu), `passerby253` (Thần Tài), `passerby043` (Thuyền phu Phong Lăng Độ), `enemy205` (Thủy Tặc / Thủy Tặc Đầu Lĩnh) → `apps/client/src/art/jx/activity-npcs.gen.ts` + `public/assets/npc/*.webp`, nối overlay vào `apps/client/src/art/jx/index.ts`.
  - Cập nhật `packages/shared/src/npcs/towns.ts`, `town-placements.json` (7 đại thành thị) và `phonglangdo.ts` dùng đúng sprite `volam-3005`.
  - Mở rộng `packages/shared/src/npcs/placements.ts` (`isNpcEditableMap`), `tools/map-manager/{ConfigStore.ts,server.ts,ui/main.ts}` để xem hình ảnh, thêm, kéo thả, đổi hướng và lưu các NPC hoạt động trên cả Thành thị, Thôn trấn (`20, 53, 121`), Chiến trường và Bến Phong Lăng Độ (`336, 337`).
- **Vượt Ải — Tâm võ trường & Transparent Victory Dialog (2026-12-02):**
  - Thêm `464: [2520, 1986]` vào `ENTRIES` trong `apps/client/tools/gen-maps.ts` và chạy lại `gen:maps -- 464` đưa điểm vào về đúng tâm sân gạch võ trường (`walkable = true`, `3649` ô).
  - Dùng `codex exec` tạo icon chiến thắng `apps/client/public/assets/ui/vuotai-victory.webp` (`256×256`, WebP lossless nền trong suốt).
  - Mở rộng `packages/shared/src/activities/types.ts` (`VuotAiClearResult`, `lastClear`), `apps/server/src/world/activities.ts` (`finishVuotAiRoom` ghi `lastClear` & push `S2C.activityState`), và thêm `apps/client/src/ui/windows/{vuotAiVictory.ts,vuotAiVictory.css}` nối vào `Hud.ts` để hiện thông báo dạng transparent dialog kèm icon lớn khi hoàn thành Vượt Ải.
- **Báo cáo & Kiểm chứng:**
  - Tạo file báo cáo HTML độc lập: `docs/activities-report.html`.
  - `node --import tsx --test tests/activities.test.ts` (**7/7 pass**), `npm run typecheck` (0 lỗi ở cả 8 project), `npm run build` (thành công), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-12-01 · Sửa lỗi vũ khí Kim Ô / Vũ Hồn / ngựa quay tròn do SPR `directions = 1` chứa 8 hướng

- **Nguyên nhân:** Một số file `.spr` nguồn (43 sheet `KIMO_SHEETS` gồm Kim Ô Long Huyết Trượng `ma_rw_038_*`/`fm_rw_037_*`, 128 sheet `VUHON_SHEETS` `ma_lw_162_*`, và 3 sheet ngựa `JX_SHEETS` `ma_h*_017_rd02`) ghi `directions = 1` trong header nhưng đóng gói đủ 8 hướng nối tiếp nhau, khiến `PaperDoll.place()` nội suy qua cả 8 hướng trong 1 chu kỳ animation.
- **Thay đổi:**
  - `apps/client/src/art/jx/frame.ts` (re-export qua `apps/client/src/art/jx/index.ts`): tách `spriteRow()` và thêm `resolveLayerFrame()` tự nhận diện `char/*` có `dirs === 1 && perDir >= 16 && perDir % 8 === 0` để tách thành 8 hướng (`row = 0, col = realRow * (perDir / 8) + f`).
  - `apps/client/src/game/actors/PaperDoll.ts`: gọi `resolveLayerFrame()` trong `place()`.
  - `tests/sprite-packed-dirs.test.ts`: kiểm chứng Kim Ô (`88` frame), Vũ Hồn (`120` frame), sheet chuẩn 8 hướng và sheet NPC 1 hướng.
- **Kiểm chứng:** `node --import tsx --test tests/sprite-packed-dirs.test.ts tests/render-perf.test.ts` (**9/9 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-12-01 · Công cụ phân tích Chrome Performance Trace (`tools/trace-analyzer`)

- **Mục tiêu:** Xây dựng bộ phân tích `Trace-*.json` dùng chung (hỗ trợ file lớn 70–100+ MB), CLI (`npm run trace:analyze`), Web UI (`npm run trace:ui`, `:4571` tuân thủ `docs/tools-ui-ux-guidelines.md`) và chế độ so sánh A/B.
- **Thay đổi:**
  - `tools/trace-analyzer/`:
    - `types.ts`, `streamParser.ts`: parser JSON streaming O(N) (`TraceJsonStreamParser`, `parseTraceStream`, `parseTraceFile`) đọc từng sự kiện trong `traceEvents` và `metadata` không giữ toàn bộ file/mảng trong RAM, có yield hợp tác theo chunk.
    - `analyzer.ts` (`TraceAccumulator`, `analyzeTraceFile`, `analyzeTraceStream`, `analyzeTraceString`, `analyzeTraceEvents`): phân tích từng giây (`FPS (RAF/s)`, `Main Thread bận (ms)`, `MaxTask (ms)`, `Long Tasks >= 50 ms`, `GPU Thread bận (ms)`, `GC (ms)` gộp khoảng, `Network gửi/xong`), ghép `Profile` + `ProfileChunk` theo `pid + id` (kể cả khi `ProfileChunk` trên `v8:ProfEvntProc`), loại nhiễu `CpuProfiler::StartProfiling`, trích xuất Top Hotspots toàn trace / hàm `src/` / tổng hợp file `src/` / Call Stack, và chẩn đoán 3 lỗi game (`Decode Image` đồng bộ trên Main Thread, cặp `texImage2D` lặp đôi từ `setTextureFilter` + cặp `Decode Image`, asset > 500 KB tải đồng thời qua sweep-line).
    - `diff.ts`, `format.ts`, `cli.ts`: so sánh A/B (`compareTraces`), xuất terminal/Markdown/JSON (`--markdown`, `--json`).
    - `LocalTraces.ts`, `server.ts`, `ui/{main.ts,TracePanel.ts,charts.ts,tableSort.ts,traceAnalyzer.css,style.d.ts}`, `README.md`: Web UI độc lập ở `127.0.0.1:4571`, kéo-thả 1 hoặc 2 file, chọn file/thư mục (`webkitdirectory`), chọn file cục bộ (`traces/` + `~/Downloads/Trace-*.json`), upload stream qua `POST /api/analyze` có thanh `<progress>`, biểu đồ SVG timeline, tab **Replay màn hình** (`Screenshot` filmstrip phát lại `0.25×`–`2×`, nhảy thẳng `Long Task trước`/`sau` kèm `Decode Image`, hàm `src/` và Call Stack tại khoảnh khắc đó, xem song song A/B qua `GET /api/sessions/:id/frame/:index`), bảng sortable, Call Stack inspector, waterfall asset nặng và xuất Markdown/JSON.
  - `package.json`, `.gitignore`, `tests/trace-analyzer.test.ts`: thêm `trace:analyze`, `trace:ui`, `test:trace`, nối `tsc -p tools/trace-analyzer` vào `typecheck`, bỏ qua `tools/trace-analyzer/traces/*` (giữ `.gitkeep`).
- **Kiểm chứng:**
  - `npm run test:trace`: **6/6 pass** (bao gồm test `filmstrip` và `LongTaskDetail`).
  - CLI & HTTP stream (`POST /api/analyze`, `POST /api/analyze-local`, `GET /api/sessions/:id/frame/:index`) trên `/Users/hudy/Downloads/Trace-20261201T001944.json` (77.01 MB, 284.369 sự kiện): `avg 39.7 FPS`, `min 6 FPS`, `MaxTask 433.1 ms` (`Decode Image` 4 lần / `325.9 ms`, `texImage2D`, `src/game/textureQueue.ts`), `41 Long Tasks`, `450` khung hình `Screenshot` (`image/jpeg`), `Decode Image Main 746 lần (3749.6 ms)`, `setTextureFilter texImage2D 2905.8 ms`, `14 asset > 500 KB` (đồng thời tối đa 5).
  - `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chưa kiểm tra trực tiếp trên trình duyệt thật (Playwright chưa cài trong workspace). Đã commit trên `main` cùng tính năng Bot mua trang bị Tống Kim, chưa push.

## 2026-12-01 · Bot Tống Kim tự động dùng điểm tích lũy mua & mặc full bộ Vân Lộc → Huyền Viên → Kim Ô

- **Mục tiêu:** Sau mỗi trận Tống Kim, bot quay về Điểm báo danh (`323`) dùng điểm tích lũy (`tkAccum`) mua Lệnh bài và ghép/đổi/mặc tuần tự từ **Vân Lộc** → **Huyền Viên** → **Kim Ô** cho đến khi đủ 10/10 món đúng môn phái & tuyến kỹ năng.
- **Thay đổi:**
  - `tools/bots/runner/TkGoldGear.ts`: tạo module thuần lập kế hoạch nâng cấp (`GOLD_SLOT_PRIORITY`, `suiteSlotPlan`, `isFullSuiteWorn`, `pickSuiteForBot`, `selectTargetGoldTier`, `planNextGoldGearAction`); gán chính xác `ring1` / `ring2` cho 2 chiếc nhẫn (kể cả Vũ Hồn cùng `type: 0`), ưu tiên giữ bộ đang mặc dở, tôn trọng `equipError` (`requirelevel`), và gộp mua Lệnh bài trong 1 gói `C2S.buy`.
  - `tools/bots/runner/BotClient.ts`: thêm `invVersion` và `tkStateVersion` tăng khi nhận `S2C.inventory` / `S2C.tkState`.
  - `tools/bots/runner/TongKimBehavior.ts`: thêm `upgradeTkGoldGear()` trên map `323`, chờ đồng bộ dữ liệu mới sau khi rời chiến trường, giãn nhịp gửi lệnh (`500–850 ms`) và chỉ báo danh trận kế tiếp sau khi hoàn tất nâng cấp (giới hạn chờ 15s để không kẹt).
  - `tests/bot-tk-gold-gear.test.ts`: kiểm chứng chọn bộ đa tuyến (`wudang`, `huashan`, `shaolin`, `tangmen`, `vuhontang`, `xiaoyao`), tiến trình `vanloc -> huyenvien -> kimo` qua `handleVanLoc` & `equipItem`, giới hạn cấp (`100`, `130`), và giãn nhịp dưới 30 gói/giây trên map `323`.
- **Kiểm chứng:** `node --import tsx --test tests/bot-tk-gold-gear.test.ts tests/vanloc.test.ts tests/huyenvien-kimo.test.ts tests/bot-tactical-skills.test.ts` (**23/23 pass**), `npm run typecheck` (0 lỗi), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-12-01 · Tối ưu giải mã & upload texture GPU (`ImageBitmap`, vá `setTextureFilter`, time-slice `4 ms/frame`)

- **Phát hiện từ trace (`/Users/hudy/Downloads/Trace-20261201T001944.json`):** đoạn `7–11s` tụt còn `6 FPS` (task dài nhất `433,1 ms`) do `gl.texImage2D` chiếm `6.183,5 ms` toàn trace (`3.712,5 ms` ở `7–12s`): (1) `img.decode()` trên `HTMLImageElement` vẫn khiến Chromium chạy `Decode Image` đồng bộ trên Main Thread (`746` lần = `3.749,6 ms`); (2) Phaser 4 với `antialias: false` gọi `setTextureFilter(1)` → `texture.update()` → `texImage2D` lần 2 cho mỗi texture; (3) `drainTextureUploads` bị gọi 2 lần/frame không có time-budget và `MapView` upload trực tiếp không qua hàng đợi.
- **Thay đổi:**
  - `apps/client/src/game/textureQueue.ts`: chuyển loader sang `fetch` + `createImageBitmap(blob)` (kèm `{ imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' }` khi chạy WebGL vì `gl.texImage2D` bỏ qua `UNPACK_FLIP_Y_WEBGL` trên `ImageBitmap`, fallback `Image` khi không hỗ trợ) và `closeIfBitmap()`; thêm `timeBudgetMs = 4` cho `TextureUploadBudget.drain()` / `drainTextureUploads()`; thêm `patchPhaserSetTextureFilter()` chỉ cập nhật `gl.texParameteri` thay vì gọi `texture.update()`.
  - `apps/client/src/game/index.ts`: gọi `patchPhaserSetTextureFilter(game.renderer)` khi khởi tạo / `BOOT`.
  - `apps/client/src/game/fx/SkillFx.ts`: bỏ lời gọi trùng `drainTextureUploads(this.scene)` (chỉ giữ 1 lần/frame ở `WorldScene.ts`).
  - `apps/client/src/game/map/MapView.ts`: dùng `createImageBitmap` (kèm `flipY` + `premultiply` cho WebGL, fallback `Image` cho môi trường test) và xếp hàng upload theo `UPLOAD_BUDGET_MS = 4` khi streaming sau `ready()`, đóng `ImageBitmap` khi `dropRegion`/`dropChunk`/`destroy`.
- **Kiểm chứng (`tests/render-perf.test.ts`):** `node --import tsx --test tests/render-perf.test.ts tests/map-streaming.test.cjs tests/culling.test.cjs tests/control-effects-render.test.cjs` (**23/23 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-11-30 · Hào quang Top 3 Chiến trường Tống Kim (`tkTopAura`)

- **Assets & Generator (`apps/client/tools/gen-tk-auras.ts`, `apps/client/package.json`):** thêm script `gen:tk-auras`, trích xuất 3 hào quang xếp hạng Tống Kim từ `Client_VLTK_SHXT` (`title_new_dg.spr` Top 1 `145×128`/15f, `title_new_ab.spr` Top 2 `179×148`/15f, `title_new_bj.spr` Top 3 `128×128`/20f) ra `apps/client/public/assets/fx/tk-top{1,2,3}.webp` và `apps/client/src/game/fx/tk-auras.gen.ts`.
- **Shared (`packages/shared/src/battle/tongkim.ts`):** thêm `TK_TOP_AURA_POST_MATCH_MS` (1 giờ), `TkTopAuraRank`, `tkHalfwayReached()` và `tkTop3Ranks()`.
- **Server (`apps/server/src/net/schema.ts`, `apps/server/src/world/tongkim.ts`, `apps/server/src/net/MapRoom.ts`, `apps/server/src/index.ts`):** thêm `Actor.tkTopAura`; trong trận Tống Kim chỉ bật và cập nhật hào quang Top 3 sau khi trôi qua 1/2 thời gian giao chiến (`fightingStartedAt + durationSec/2`); kết thúc trận giữ lại cho Top 3 trong 1 giờ kể cả khi rời map chiến trường/đăng nhập lại; khi bắt đầu trận mới (`startMatch`) hoặc hết 1 giờ (`tickTopAuras`) lập tức xóa hào quang cũ trên mọi `World`.
- **Client (`apps/client/src/state/actor.ts`, `apps/client/src/game/fx/SkillFx.ts`, `apps/client/src/game/fx/StateDecor.ts`, `apps/client/src/game/actors/ActorView.ts`):** nối `TK_TOP_AURA_FX` vào `fxMeta` và vẽ hào quang dưới chân (`UNDER_FEET`, `y - FOOT_LIFT`) khi `tkTopAura` là `1..3` và nhân vật còn sống.
- **Kiểm chứng (`tests/tongkim-top3-aura.test.ts`):** `node --import tsx --test tests/tongkim-top3-aura.test.ts tests/control-effects-render.test.cjs tests/render-perf.test.ts` (**16/16 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chưa commit/push.

## 2026-11-30 · Cài đặt Auto: Tự động sử dụng chiêu 120 (`autoSkill120`)

- **Shared (`packages/shared/src/auto/settings.ts`, `packages/shared/src/auto/AutoPlay.ts`):** hoàn tác `autoSkill150`, thay bằng `autoSkill120: boolean` (mặc định `true`) trong `AutoSettings` / `DEFAULT_AUTO`; `AutoPlay.skillAllowed()` lọc kỹ năng `reqLevel === 120` khỏi `tactical()` (Mê Ảnh Tung `#710`, Ngự Tuyết Ẩn `#713`, Ma Âm Phệ Phách `#715`, Xuất Ứ Bất Nhiễm `#716`), `autoAuraSkill` (`#712`), `plannedAttackSkill`, `mainSkill`, `attackSkills`, `stuck`, `buff` và `curse`.
- **Client UI (`apps/client/src/ui/windows/auto.ts`):** thêm checkbox **Tự động sử dụng chiêu 120 (Mê Ảnh Tung, Ngự Tuyết Ẩn, Ma Âm Phệ Phách…)** (`data-set="autoSkill120"`) trong tab **Chiến đấu**, lưu chung theo nhân vật qua `characterAuto.ts` & `MapRoom.ts` (Web/Desktop/Mobile).
- **Bot (`tools/bots/ui/BotPanel.ts`, `tools/bots/runner/BotClient.ts`, `tools/bots/runner/TongKimBehavior.ts`):** bổ sung nhãn `autoSkill120` và lọc chiêu 120 trong `BotClient.prepareCombat`, `BotClient.attacks`, `BotClient.maintainAura`, `TongKimBehavior.upkeepBuffs` và `TongKimBehavior.tryTacticalSkill`.
- **Kiểm chứng & Tài liệu (`tests/auto-behavior.test.ts`, `docs/auto.md`):** bổ sung test cho `normalizeAuto`, `#710` Mê Ảnh Tung, `#715` Ma Âm Phệ Phách (vẫn giữ `#40`), `#712`→`#86` và `#1232`→`#355`.

## 2026-11-30 · Cài đặt Hiện tên người chơi (`showPlayerNames`) & Chỉ hiện thanh máu của địch (`enemyHpBarsOnly`)

- **Cài đặt (`apps/client/src/state/settings.ts`, `apps/client/src/ui/windows/settings.ts`):** thêm checkbox **Hiện tên người chơi** (`showPlayerNames`, mặc định `true`) và **Chỉ hiện thanh máu của địch** (`enemyHpBarsOnly`, mặc định `false`) trong **Tùy chỉnh → Giao diện**, lưu chung cấu hình thiết bị (Web/Desktop/Mobile).
- **Render (`apps/client/src/game/actors/ActorView.ts`, `apps/client/src/game/WorldScene.ts`):**
  - `setShowPlayerName(on)`: ẩn `label` và `rankLabel` cho `kind === 'player'` khi bỏ tick (bỏ qua cập nhật text/style/position), giữ nguyên thanh máu/cờ đội trưởng/sạp hàng/tên quái/NPC.
  - `setShowHpBar(on)` + `isEnemyForHpBar()`: khi bật `enemyHpBarsOnly`, chỉ vẽ thanh máu (`bar`) cho quái/boss, người chơi/bot/lính/trụ phe đối địch trong Tống Kim, và người chơi đối địch PK/cừu sát; ẩn thanh máu của bản thân và đồng minh.
- **Kiểm chứng:** `node --import tsx --test tests/render-perf.test.ts tests/control-effects-render.test.cjs` (**14/14 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chưa commit/push phần này (đã commit phần Crowd LOD & tùy chỉnh sát thương/buff tại `36721e7`).

## 2026-11-29 · Crowd LOD & Cài đặt Hiệu ứng đông người (giảm tải GPU)

- **Crowd LOD (`apps/client/src/game/crowdLod.ts`):** thêm `CrowdFxMode` (`'auto' | 'full' | 'minimal'`), ngưỡng `CROWD_LOD_MEDIUM = 15` và `CROWD_LOD_HEAVY = 25`, `resolveCrowdLod()`.
- **Cài đặt người chơi (`apps/client/src/state/settings.ts`, `apps/client/src/ui/windows/settings.ts`):** thêm tùy chọn **Hiệu ứng đông người** (`auto` mặc định / `full` / `minimal`), checkbox **Hiện số điểm sát thương** (`showDamageNumbers`, mặc định bật; bỏ tick là ẩn ngay `hit`/`heal`) và **Hiện tên kỹ năng phụ trợ** (`showStateNames`, mặc định bật; bỏ tick là ẩn ngay `st` trong `Effects.ts`), lưu chung với cấu hình thiết bị (Web/Desktop/Mobile).
- **Áp dụng LOD (giữ nguyên 100% bản thân, Boss Hoàng Kim, Trụ Tống Kim và icon Choáng):**
  - `apps/client/src/game/actors/PaperDoll.ts` & `ActorView.ts`: ẩn bóng đổ (`hideShadow`), vòng sáng bùa lợi/bị động (`hideDecor`, vẫn giữ `ctl` Choáng) và phi phong (`hideMantle`, `part === 16`) cho nhân vật khác khi kích hoạt LOD.
  - `apps/client/src/game/fx/{SkillFx.ts,Effects.ts}` & `WorldScene.ts`: hạ trần missile/one-shot của người khác (`32/20` ở mức 1, `24/14` ở mức 2, `0/0` ở `'minimal'`), bỏ `pre-cast` / `mend` ở xa (`> 360 px`), và đếm số actor đang hiển thị (`inView && !isStealthHidden`) mỗi frame.
- **Kiểm tra:** `node --import tsx --test tests/render-perf.test.ts tests/minimap-aoi.test.ts tests/control-effects-render.test.cjs` (**20/20 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chưa commit/push phần Crowd LOD này (đã commit phần trước tại `31a2fb9`).

## 2026-11-29 · Tối ưu hiệu năng Client cho cảnh đông người (69 người chơi Tống Kim)

- **Fix #1 (Giải mã ảnh nền & giới hạn upload GPU mỗi frame):**
  - Thêm `apps/client/src/game/textureQueue.ts` (`TextureUploadBudget`, `queueDecodedTexture`, `drainTextureUploads`, `clearTextureQueue`): tải & `img.decode()` tối đa `6` ảnh song song ngoài Main Thread, giới hạn `3` upload/frame (`4` khi tồn `> 20`), cooldown `5s` khi lỗi.
  - Thay `scene.load.image()` ở `apps/client/src/game/actors/sheets.ts` (`requestSheets`) và `apps/client/src/game/fx/SkillFx.ts` (`fxReady`) bằng `queueDecodedTexture`; gọi `drainTextureUploads()` trong `WorldScene.update()` / `SkillFx.update()` và `clearTextureQueue()` trong `teardown()`.
- **Fix #2 & #3 (Object Pool, BitmapText số sát thương, giới hạn FX & giảm vẽ thừa):**
  - `apps/client/src/game/fx/Effects.ts`: tạo `RetroFont` atlas `dmg-font` một lần cho số sát thương/hồi máu (`BitmapText`, không phát sinh `texImage2D` khi đánh), dùng pool cho cả `BitmapText` và `Text`, thay `tweens.add` bằng vòng `update(dtMs)`, áp ngưỡng đám đông (`SOFT_CROWD_FLOATS = 22`, `MAX_ACTIVE_FLOATS = 42`, ưu tiên bản thân & chí mạng).
  - `apps/client/src/game/fx/SkillFx.ts`: dùng `imgPool` tái sử dụng `Image`, giới hạn tối đa `90` missile + `70` one-shot (ưu tiên bản thân & lân cận `360 px`), và cắt culling theo `camera.worldView ± 160 px` (`isFxInView`).
  - `apps/client/src/game/actors/ActorView.ts`: tránh gọi `leaderFlag.clear()`, `stallBg.clear()`, `elementBadge.setDisplaySize()` lặp lại mỗi frame khi không đổi.
- **Kiểm tra:** `node --import tsx --test tests/render-perf.test.ts tests/minimap-aoi.test.ts tests/control-effects-render.test.cjs` (**19/19 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chưa commit/push.

## 2026-11-29 · Tối ưu Minimap (Mức 1) & Server AOI / Interest Management (Mức 2)

- **Mức 1 (Client culling & tối ưu vòng lặp frame):**
  - `apps/client/src/ui/hud/minimapCulling.ts` + `minimap.ts`: thêm `isPointInMinimapWindow()` cắt biên vẽ cổng và actor ngoài khung minimap; thêm `canDraw()` và truyền thẳng `self` vào `Minimap.draw()` / `BigMap.draw()`.
  - `apps/client/src/game/{ports.ts,WorldScene.ts}`, `apps/client/src/ui/hud/Hud.ts`: cache `npcLabels` khi load map, chỉ thu thập `visibleViews` khi `needsMapActors()` (`minimap`/`bigmap`/`nearby` tới nhịp), và chỉ vẽ `BigMap` khi `isBigMapOpen()`.
- **Mức 2 (Server AOI bằng Colyseus `StateView`, lọc `S2C.fx` & `S2C.mapMarkers`):**
  - `apps/server/src/net/schema.ts`: chuyển `MapState.actors` & `MapState.ground` sang `.view()`, thêm `playerCount: t.uint16()` để HUD hiển thị đúng tổng người chơi toàn map.
  - `apps/server/src/world/systems/aoi.ts` + `MapRoom.ts`: thêm `SpatialGrid` (cell `640`) và `AoiManager` với hysteresis (`enter 1850 / leave 2150` cho actor, `1500 / 1750` cho ground), luôn giữ `self`, Boss Hoàng Kim (`boss >= 2`), Trụ Tống Kim (`tkTower > 0`), cừu sát/theo sau; lọc `S2C.fx` theo bán kính AOI (`1950`) và gửi `S2C.mapMarkers` (tổ đội + Boss Hoàng Kim) mỗi `1.5s`; cập nhật `WorldScene.ts` và `tools/bots/runner/BotClient.ts` nhận `S2C.mapMarkers`.
  - Sửa lỗi mất đồng bộ buff/phụ trợ dưới `StateView`: `apps/server/src/world/systems/sync.ts` (`syncStates`) và `apps/server/src/world/progress.ts` (`passiveFx`) đổi từ gán `new ArraySchema(...)` (làm tách bitmap `StateView`) sang sửa tại chỗ `.splice(0, arr.length, ...)`.
- **Kiểm tra:** `node --import tsx --test tests/minimap-aoi.test.ts tests/auto-passive-fx.test.ts` (**9/9 pass**, gồm test `Encoder`/`Decoder`/`StateView` cho `states`/`stateEnds`/`passiveFx`), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. (Lưu ý: `npm run test:auto` đạt 74/76, 2 lỗi sẵn có không liên quan ở `tests/auto-behavior.test.ts` Vũ Hồn và `tests/training-return.test.mts`). Chưa commit/push.

## 2026-11-28 · Giải thích bóng và lưu ảnh vật thể trong Map Creator

- Chỉ đối chiếu Store.upload/save, exportMap, MapView.loadChunk/dropChunk và Preview; không sửa tính năng. Cây/đá custom không có shadow generator/dynamic lighting: bóng có sẵn trong RGB/alpha đi cùng sprite, ảnh không có bóng thì game không tự thêm; shadow nhân vật trong Preview là pose.shadow riêng.
- Upload lưu WebP lossless trên đĩa projects/<id>/assets ngay; cần Lưu thiết kế để giữ thư viện/tham chiếu, defaultScale và placement. Export world chỉ từ objects đã đặt, resize/dedup cùng asset+kích thước trong mỗi chunk; game stream chunks quanh camera, drop texture xa. Editor loadImages tải các ảnh thư viện/overview vào trình duyệt, khác cơ chế game chỉ tải ảnh world cần dùng theo chunk. Không commit/push.

## 2026-11-28 · Map Creator nhớ tỷ lệ ảnh, chọn/di chuyển/clone nhóm, toàn cửa sổ

- USER yêu cầu workflow nhanh hơn: tỷ lệ riêng theo loại ảnh, chọn nhiều/clone nhiều/kéo nhóm, canvas lớn như Photoshop và công cụ dọc trái, bảng lớp/vật thể phải. Đã triển khai, không sửa/publish map có sẵn hay game ở phiên này.
- Asset.defaultScale optional0.01–4 lưu cùng project (mặc định1 cho project cũ). Chọn ảnh → Tỷ lệ đặt mặc định, hiện kích thước đặt; instance mới dùng giá trị của ảnh, không thay instance cũ/ảnh nguồn. Nới minscale instance0.01, backendvalidate cả defaultScale. Lưu/undo/redo tương thích nguồn cũ.
- Chọn bằng Shift/Ctrl/Cmd+click hoặc kéo vùng trống, Shift+khoanh để thêm, Ctrl/Cmd+A chọn tất cả, Esc bỏ chọn. Chọn nhiều bằng nút cho cảm ứng; danh sách phải cũng toggle chọn. Khoanh/hit theo boundingbox, không alpha. Kéo group giữ delta chung khi sát biên; một lần kéo là một bước undo. Clone số nhóm1–100, chặn trước khi vượt5000object; giữ scale/anchor/collider/depth, IDs/collider riêng. Delete/undo/redo áp dụng nhóm; panelthuộc tính chỉ mở khi chọn1object.
- Main toàn100dvh trên desktop, canvasflex; rail44px dọc bên trái, tabs Tài nguyên/Lớp&vật thể bên phải cuộn riêng; có Ẩn bảng/Toàn màn hình. Thay kích thước giữ tâm góc nhìn, mobile railtrái/canvas và bảng dưới. README ghi ngoại lệ maxwidth1480 theo USER, cách dùng/giới hạn/các bản clone sátbiên cóthểchồng.
- Impact trước sửa validateProjectMEDIUM/UIcontrolsdrawMEDIUM/các hàm còn lạiLOW; endDragUNKNOWN đã đối chiếu pointerup/pointercancel trongsource. Không cóHIGH/CRITICAL. Giữ các thay đổi từ phiên trước, không commit/push.
- 10testCreator (2mới: defaultscale save/legacy/invalid; groupclamp/cloneindependence/limit) +6previewstreaming đạt. Fulltypecheck/clientbuild đạt (chỉ cảnh báo chunk size có sẵn); esbuild bundletool khởi động thành công; diffcheck đạt.
- Browser Chromium1440×1000 và390×844: tỷ lệ từng ảnh/đặt3instance, marquee chọn2, kéo2object100×50, undo/redo, clone2nhóm→4bản mới, keyboardCtrl+A/D/Delete/Z, modifiers và chọn bằng touchscreen giả lập; save/reload giữ preset,0pageerror/0tràn ngang. Desktopcanvas1050×622 ở1440×1000, thửẩn bảng vàfullscreen thật trongbrowser đạt. Thửproject9101 hiện94object chọn cùnglúc ở1920×1080, không sửa. SHA project9100/9101 và registry trước/sau giống nhau.
- Testcổng4579/dirprojectregistrymaps/tmp riêng đã dừng/dọn. Creator4569 đã restart bản mới; game2567/5173/DB không đụng. Evidence tools/map-creator/projects/_verification/group-editor-2026-11-28/{results.json,smoke.mjs,existing-map-9101.png,...}. Chưa phone/native thật. Khi bàn giao nhắc lưu nháp đang sửa trước khi reload tab cũ.

## 2026-11-28 · Map Creator nhập ảnh trực tiếp từ thư mục

- USER muốn dùng Creator tạo map và đặt ảnh lớn trực tiếp vào thư mục, sau đó thêm cây/đá thành lớp riêng. Đã thêm tools/map-creator/imports/ (gitignore, giữ .gitkeep), nút Nhập từ thư mục + chọn ảnh/nền hoặc vật thể/làm mới. Có trạng thái rỗng/lỗi/loading, Esc/trả focus; dùng Dialogs/token sẵn có. Không sửa game hay publish map.
- GET/api/imports liệt kê tên/dung lượng tệp PNG/JPG/WebP trực tiếp; POST/api/projects/:id/import đọc từ đĩa qua ProjectStore.upload, dùng chung chuẩn hóa lossless/giới hạn và khóa xử lý ảnh HTTP. Chặn path traversal, symlink/thư mục con và sai kind. MAP_CREATOR_IMPORT_DIR đổi thư mục nếu cần. Không sửa/di chuyển nguồn; sau nhập/lưu không phụ thuộc thư mục imports. Thay nền giữ xác nhận/undo như upload; lưu thiết kế và bật game vẫn riêng.
- 8tests Creator đạt, gồm2test mới về nguồn/dedup/save/reopen sau xóa source và path/symlink/ảnh giả; native18432×17920 export1260tile vẫn đạt. Fulltypecheck/diffcheck đạt; server khởi động đã bundle tool bằng esbuild thành công. Impact UIupload LOW; callback server đã đối chiếu source route và store không đổi.
- Browser Chromium1440×1000/390×844: nhập world/đặt1vật thể/lưu/reload, xóa nguồn vẫn tải được asset, hủy thay ground giữ world, Esc/trả focus và không tràn ngang đạt/0pageerror. HTTP nhập PNG gốc628342389byte18432×17920 đạt, dùng lại TIFF đã có theo hash (585ms là dedup, không phải thời gian chuyển đổi mới). Chạy cổng4579/dirprojectregistrymaps tạm riêng rồi dọn; main9100revision4/PNG giữ nguyên. Chưa kiểm phone/native thật.
- README có hướng dẫn và giới hạn1GiB nền/32MiBworld; script npmtest:map-creator bao gồm test mới. Evidence tools/map-creator/projects/_verification/local-import-2026-11-28/. Đã mở Creator mới4569, không đụng game2567/5173/DB thật, không commit/push và giữ thay đổi có sẵn.

## 2026-11-28 · Giải thích độ nét map thành phố so với map9100

- Chỉ đối chiếu, không sửa game/map: gen-maps giữ kích thước frame SPR khi ghép ground/đặt object, ground WebP quality90 và object nearLossless quality60. Map9100 hiện dùng PNG native xuất ground lossless, không có worldobjects riêng; cùng MapView/render với originals, custom có overview tạm lúc chờ native.
- Không thể kết luận cũ nét hơn vì PNG hay ít nén: cũ thực tế có nén mất dữ liệu ground. Độ sắc cảm nhận do nét biên/tương phản/kích thước chi tiết so với nhân vật trong art nguồn là suy luận thị giác; chưa có lịch sử dựng Frame14 để kết luận upscale. Tách lớp giúp che khuất/biên tập/tỷ lệ, không tự tăng độ phân giải. Crop khớp PNG chỉ chứng minh không mất thêm trong vùng kiểm, không chứng minh ngang độ sắc art thành phố.

## 2026-11-28 · PNG gốc map9100, sửa độ nét và đo lại game thật

- USER yêu cầu dùng PNG gốc, sửa lọc/tỷ lệ và test trực tiếp; thêm phản hồi mapCreator mềm hơn thành phố gốc. Đã thực hiện, thay kết luận chỉ điều tra ở mục cũ bên dưới.
- Map9100 projectrevision4/buildr4-9e686b17 đã bật qua CreatorAPI, nguồn Frame14.png628342389byte, nguyên18432×17920;1260tile WebP lossless512px, ground392.425MiB. Mainserver2567/api/maps và publictile5173 HTTP200 đã xác nhận; map9101 không đổi. Nguồn vàDB thật không sửa.
- Tăng uploadground1GiB, giữ world32MiB; HTTP ghi luồng ra tệp tạm có giới hạn/backpressure, Store nhận đường dẫn và hash theo luồng, giữ BufferAPI/dedup. PNG upload200~42.2s, export200~56.3s. Giải quyết ENOSPC bằng dọn build thử của chính phiên và hardlink các bản Creator/public giống SHA, giữ cả đường dẫn và build cũ.
- Render fixed viewport: antialias=false (trước chỉ antialiasGL=false nên cònLINEAR), CSSpixelated, căn scale/offset theo pixel vật lý khi đủ chỗ; màn hình nhỏ vẫn fit, backing2×/khung1280×720/800 giữ nguyên. Có thể thêm viền. Chờ image.decode trước addImage lênGPU, tải/giải mã tối đa6.
- Ba tile PNG đầu/giữa/cuối khớp RGB/alpha. Cùng crop256×128: JPG/rendercũ RMSE6.7123, PNG/rendercũ6.6980, PNG/rendermới0 ở2và3physicalpx/sourcepixel; không quy toàn map. Cho thấy blur thêm ở renderer/scale, không chỉ định dạng. BiệnKinh chụp cùngclient; chưa định lượng so nội dung khác nhau, art nguồn vẫn quyết định chi tiết.
- Game thật Chromium151headed/M1Max, cổng riêng2568/5174/DBfake. Finalbefore/after cùngPNG40sđibộ:59.97→59.88FPS, frame>50ms1→0; p95~18.5ms,0mẫu hở nền. Lượt đầu có5–8spike nên đã sửa decode và đo lại; giữ bằng chứng. Local entry574→933ms. Mạng4Mbps/100ms vào bằngoverview3993ms,59.98FPS/0frame>50ms; cache794ms/0bytemap. Chưa phải thời điểm đủ detail. Max42groundtile~42MiBRGBA +overview~19.69MiB, không phải toànRAM/VRAMgame.
- Desktop1920×1080DPR2 qualityRMSE0/60FPSidle; click100worldpx đúng. Mobile390×844DPR3emulation60FPSidle/touch80worldpx đúng; không phải phone/native thật, chưa crowd/combat. Finalbrowser0errors.
- 32tests liên quan đạt:viewport3/Creator6/previewstreaming6/publicationaccessportalsmanager17. Fulltypecheck/build sau decode đạt (build chỉ cảnh báo chunksize có sẵn), diffcheck đạt. Impact trước sửa bootGame/computeViewportCRITICAL đã thông báo và kiểm HUD/input; còn lạiLOW/UNKNOWN đã đối chiếu text. Không commit/push, giữ sửa có sẵn.
- Evidence: tools/map-creator/projects/_verification/png-sharp-2026-11-28/{performance-report.md,summary.json,benchmark/}; đã dừng testserver2568, giữ Creator4569/game2567/5173.

## 2026-11-28 · Kiểm tra PNG Frame14 và độ mềm ảnh trong game (chỉ điều tra)

- USER gửi2ảnh so PNG trong viewer với game9100, hỏi có dùng /Users/hudy/Downloads/Frame 14.png được không. Chưa yêu cầu đổi source/sửa render rõ ràng; chưa thay map hay sửa code.
- PNG18432×17920, RGBA8/sRGB,628342389byte (~599MiB), vượt limit upload512MiB. JPG nguồn423719732byte, cùng kích thước; project9100revision3 vẫn dùngJPG,0worldobjects (cây/đá trong ground đã bake).
- Cropopaque512×512 tại9216,8704: PNG/JPG MAE0,505/255, RMSE0,758, PSNR50,53dB, maxchanneldelta4. Chỉ là một vùng mẫu, không quy toàn bộ ảnh; mức khác nhỏ không tự giải thích hết độ mềm screenshot.
- Mã game render2x rồi fit canvas theo viewport, camera100/150/200%; render.antialiasGL=false chỉ tắtMSAA, render.antialias không đặt nênPhaser mặc địnhtrue (linear filtering), không cósetFilter riêng cho ground. Nguồn PNG dùng được, nhưng cần xem cả nội suy/scale và preview tạm; chưa xác minh runtime đang ở zoom/LOD nào trong ảnh USER.
- Hướng đề xuất: nhậpPNGgiữnative/lossless (cần tănglimit hoặc importerlocal), đồng thời A/B cùngcrop/tỷlệ/đợi detailđủ để tách vấn đề nguồn vàrender. Không commit/push, không tự thaygame/map/DB.

## 2026-11-28 · Đã mở ground gốc map9100 & đo trực tiếp game thật

- Đã đối chiếu trực tiếp3tile đã publish với JPG gốc: khớp từng pixel; đã dừng server2568/Vite5174 và dọn dữ liệu tài khoản thử/tmp, giữ đầy đủ báo cáo/ảnh/script. Map Creator4569 và map9100 bản mới vẫn hoạt động.
- USER duyệt thay ground JPG gốc và kiểm hiệu năng thực tế. Đã sao lưu project/registry trước đổi vào tools/map-creator/projects/_verification/native-ground-game-2026-11-28/; giữ assets/build8K cũ.
- Project9100 bản3:18432×17920, Frame14.jpg gốc; buildr3-f8190798,1260tile lossless512. Đã đóng/mở qua API Map Creator; kiểm mainserver/api/maps thấy enabled/native kích thước/build đúng. Map9101 giữ nguyên. Nguồn vàgameDB thật không bị sửa tay.
- Đo trên Chromium151 headed, ANGLE Metal M1 Max, game client/Colyseus thật, server2568/Vite5174 và DB/spawn/registry riêng. Local trước/sau đi bộ40s119,57→119,72FPS,0frame>50ms. Vùng ground giữ cao nhất42region; overview thêm19,69MiBtexture, không tải cả bộ423,7MiB.
- Phát hiện/sửa: camera quét từ vị trí cũ làm tải dư; WorldScene.create/addView center tại feet trước preload/follow. Minimap giảm từ~6MiB còn1514860byte, chỉ overview nén quality88; ground lossless không đổi. MapView cho custom map hiện overview trước rồi stream detail, chỉ bật overview khi thiếu native trong view+96px để che mép giữa nhịp cull24px; originals giữ luồng cũ, preview fail chờ native, destroy gỡ overview.
- Mạng4Mbps/100ms: trước nền tạm vào~11,34s; sau3,652s vào được (ảnh gốc còn tải dần). Lượt cuối đi bộ40s60FPS/p9518,9ms,0frame>50ms,0mẫu hở không được preview che,0lỗi; quay lại cacheấm724ms,0byte map. Các lượt khác120FPS, không gán nhịp60/120 giữa lượt cho riêng mạng. Viewportmobile390×844 đạt, chưa đo phone/native thật hoặc cảnh đông người/combat.
- 29test liên quan đạt; fulltypecheck/clientbuild vàdiffcheck đạt. Full buildr3 giống byte1260tile/minimap với buildbenchmarkr2-9fbef96c. Báo cáo/tất cả screenshot/JSON/script ở evidence folder, performance-report.md vàsummary.json. Không commit/push. Giữ thay đổi có sẵn từ phiên Map Creator/map-assets/registry trước đó.

## 2026-11-28 · Xác minh nguyên nhân ground mất nét và tải từng phần

- USER hỏi giữ nét so với JPG gốc400MB và cơ chế streaming; phiên này chỉ kiểm tra/giải thích, chưa thay ground hoặc sửa mã.
- Đã xác minh project/map9100 “New trường bạch sơn” hiện bật với nguồn Frame 14-map-creator-8192x7968.webp, kích thước8192×7968 (0object/0vùng tô), vẫn là bản thu nhỏ/nén mất dữ liệu; chưa dùng JPG18432×17920. Registry có thay đổi do thao tác ngoài phiên trước, giữ nguyên.
- Game MapView tải ground512×512 quanh camera, có nạp đệm và loại mảnh xa; không tải toàn bộ1260tile. Pipeline đã sửa hỗ trợ TIFF lossless/native tile từ JPG gốc; overview4096 chỉ xem toàn cảnh, tile native trong editor từzoom50%, kiểm nét ở100%. Đã giải thích bản13MB còn khoảng20% pixel, không phục hồi chi tiết bằng chuyển định dạng/phóng lớn.
- Hướng xử lý: nhập JPG gốc vào9100, lưu/xuất lại và đóng/mở map để áp dụng build mới; chưa thực hiện vì USER đang hỏi phương án. Không commit/push hoặc đụng DB/game đang chạy.

## 2026-11-28 · Map Creator hỗ trợ ground nguyên kích thước 18432 × 17920

- USER yêu cầu giữ ảnh Frame 14.jpg ở kích thước map Trường Bạch sơn Bắc thay vì thu nhỏ để upload.
- Ground nhận PNG/JPG/WebP tối đa512MiB, cạnh24576px, tổng384Mi-pixel; giữ grid32×16. World giữ giới hạn32MiB/8192px. Đồng bộ validator project/registry, không đổi kích thước map gốc hay tự publish.
- Ground trên8192px lưu TIFF lossless chia tile512, bỏ metadata, có overview4096px. Editor tải tối đa4tile đồng thời/giữ128tile, native khi zoom≥50%; tọa độ và sprite giữ1:1. Chơi thử/export dùng alpha đúng tâm ô từ nguồn theo strip512, tránh full-map RGBA.
- Export tối đa4tile đồng thời, WebP lossless effort1; preview map lớn≤4096px, ground/native nav và minimap1:8 giữ kích thước chuẩn. Giới hạn JSON lưu tăng16MiB để tô645120ô không bị từ chối. Có retry tile khi mở lại project.
- Kiểm tra: 6 test Map Creator (gồm ảnh18432×17920 thật được sinh trong test, save/reopen, export1260tile, registry/publish, pixel mép, alpha qua strip); 19 test liên quan publication/access/preview/portals/manager đều đạt; npm run typecheck/build và git diff --check đạt.
- Smoke HTTP dùng chính /Users/hudy/Downloads/Frame 14.jpg (423719732byte): upload200~32.6s, save/reopen đúng18432×17920, export200~67.2s;1260tile, nav576×1120. So pixel tile0_0/18_17/35_34 với nguồnTIFF đều khớp. Lưu JSON vùng tô645120ô/4404913byte HTTP200.
- Browser thật desktop1440×1000/mobile390×844: ground đúng kích thước, player1:1 đi9216,8960→9296,8968, không lỗi console/tràn ngang. Chưa kiểm native/điện thoại thật. Evidence tại tools/map-creator/projects/_verification/fullsize-ground-2026-11-28/ (gitignored).
- Đã restart Map Creator4569 bản mới; không đụng game2567/5173, map/player/DB/registry thật. Kiểm thử HTTP dùng cổng4579 và thư mục/tmp riêng. Không commit/push; giữ CURRENT/map-assets có sẵn trước phiên.

## 2026-11-28 · Thảo luận thế giới bot phát triển từ cấp 1

- USER muốn nâng cấp kịch bản bot thành thế giới thu nhỏ có luyện công, mua bán; mọi bot bắt đầu cấp 1. Phiên này chỉ khảo sát và đề xuất thiết kế, chưa phê duyệt triển khai.
- Đã đối chiếu runner `BotClient`/`behaviors`, `botSetup`, `botBuffs`, market và tài liệu Auto/Rao bán: tái sử dụng AutoPlay; cần lớp mục tiêu dài hạn, tiến trình nhập phái/học kỹ năng/trang bị, ví và mua hàng theo nhu cầu, lưu trí nhớ qua restart.
- Ràng buộc: sạp cần cấp 60; rao qua chat là luồng riêng; preset hiện cấp sẵn sức mạnh/tiền/thuốc, buff bot có đường cấp riêng; Lệnh bài còn nguồn đồ miễn phí. Học giá thị trường chưa có, dữ liệu bot mua hiện không eligible cho học giá người chơi.
- Hướng đề xuất để thảo luận: chế độ đời sống riêng khỏi preset kiểm thử, bootstrap cấp 1 một lần, hành vi theo nhu cầu + các bước thực hiện có xác nhận, kinh tế thu/chi thật, vai trò mềm và lịch lệch nhau; thử vòng sinh tồn trước rồi mới mua bán/tổ đội/sự kiện. Chưa sửa source game, cấu hình bot hoặc DB, không commit/push.
- Đầu phiên HEAD `fd419ac`, working tree đã có sửa CURRENT và `tools/map-assets/`; giữ nguyên công việc ground.

## 2026-11-28 · Hoàn tất ground mới Trường Bạch sơn Bắc từ hai terrain

- Đã có nguồn trong `tools/map-assets`: `image 2034.png` (đá), `image 2077.png` (tuyết); còn 2 cây/3 đá rời chưa đặt vì phạm vi chỉ ground.
- Đã ghép ground độc lập `18432 × 17920 px`, đúng kích thước map 322; lấy texture nội vùng ở tỷ lệ 1:1, không phóng ảnh, không xoay/lật. Bố cục mới tuyết phía bắc/đá phía nam và đường uốn lượn, không sao chép layout/nav map gốc.
- Project: `tools/map-creator/projects/truong-bach-son-bac-ground/` (gitignore), nguồn và script tái tạo nằm trong source. Output có `ground.png`, 1260 mảnh WebP lossless 512×512, preview 1:8, crop 1:1, manifest hash/seed và verification.
- Đã xem preview/crop/mối nối, xác minh kích thước/count/PNG. Chưa tích hợp vào game hoặc Map Creator (giới hạn upload 8192×8192), chưa thay map gốc, chưa tạo nav/cổng/props. Không sửa source game, không commit/push.

## 2026-11-28 · Ghép ground Trường Bạch sơn Bắc — chờ hai terrain nguồn

- USER yêu cầu ghép hai terrain trong `tools/map-assets` thành ground mới, cùng kích thước thật map Trường Bạch sơn Bắc.
- Đã xác minh catalog: map `322`, kích thước `18432 × 17920 px`. Thư mục `tools/map-assets` hiện rỗng, chưa có hai ảnh nguồn để ghép; chưa sinh hoặc thay ground/map game.
- Đầu phiên working tree sạch, HEAD `fd419ac`; checkpoint đầu CURRENT ghi trang bị Huyền Viên/Kim Ô đã commit nhưng không khớp commit mới nhất. Chưa commit/push.

## 2026-11-27 · Bổ sung 27 bộ trang bị Hoàng Kim Huyền Viên (270 món) & 27 bộ Kim Ô (270 món), đổi/ghép tại Thợ Rèn & Lệnh bài (đã commit)

- **USER yêu cầu:** đọc `/Users/hudy/ws/volam-3005/documents/trang-bi-kim-o.md` và `/Users/hudy/ws/volam-3005/documents/trang-bi-huyen-vien.md`, ghép trang bị Kim Ô và Huyền Viên vào dự án, cơ chế đổi tương tự Vân Lộc tại Thợ Rèn bằng **Kim Ô Lệnh / Kim Ô Thạch** và **Huyền Viên Lệnh / Huyền Viên Thạch**.
- **Thay đổi:**
  - **Generator & Assets:** thêm `apps/client/tools/gen-huyenvien-kimo.ts` (`npm run gen:huyenvien-kimo -w @vltk/client` trong `apps/client/package.json`), `apps/client/tools/gen-kimo-sprites.ts` (`npm run gen:kimo-sprites -w @vltk/client`) và hỗ trợ giải nén `method: 1` (`jxcuukiem.pak`) trong `apps/client/tools/jx/pak.ts`; sinh `packages/shared/src/items/huyenvien.gen.ts` (270 món / 27 bộ / 12 phái, gồm 20 món Vũ Hồn từ `slistcache.pak`) và `packages/shared/src/items/kimo.gen.ts` (270 món / 27 bộ / 12 phái) cùng 72 icon `.webp` lossless (bao gồm `xuanyuanling`, `xuanyuanshi`, `jinwuling`, `jinwushi`) vào `apps/client/public/assets/items/`; trích xuất 1.376 spritesheet ngoại hình mặc (mũ `21..27`, áo `47..53`, vũ khí `40..61, 107`) vào `apps/client/public/assets/char/{man,woman}/` + `apps/client/src/art/jx/kimo.gen.ts` và nối overlay vào `apps/client/src/art/jx/index.ts`.
  - **Dữ liệu dùng chung (`packages/shared`):** mở rộng `GoldTier = 'vanloc' | 'huyenvien' | 'kimo'` trong `packages/shared/src/items/gold.ts`; bổ sung `HUYENVIEN_MATERIALS`, `KIMO_MATERIALS`, `ALL_GOLD_TIER_MATERIALS` (`maxStack: 500` cho cả 6 Lệnh/Thạch), `GOLD_TIER_CONFIG`, `goldTierOf`, `goldTierSuites` trong `packages/shared/src/items/vanloc.ts`; đăng ký vào `items.ts`, `index.ts`, `shops.ts` (Quân Nhu Quan), `packages/shared/src/bosses/types.ts` (`GOLDEN_BOSS_SPECIAL_ITEMS`), `token.ts` (`100` Lệnh & `100` Thạch cho Vân Lộc / Huyền Viên / Kim Ô), và mở rộng `VanLocMsg.tier` trong `protocol.ts`.
  - **Server (`apps/server`):** cập nhật `apps/server/src/world/vanloc.ts` (`handleVanLoc`) hỗ trợ ghép Lệnh, đổi trang bị và trùng luyện theo từng `GoldTier` (bắt buộc đúng Lệnh/Thạch từng bậc); cập nhật `apps/server/src/world/token.ts` cấp nguyên liệu Huyền Viên & Kim Ô qua Lệnh bài.
  - **Client UI (`apps/client`):** đổi nút Thợ Rèn ở `shop.ts` thành **Đổi Hoàng Kim**; cập nhật `apps/client/src/ui/windows/{vanloc.ts,vanloc.css}` thêm thanh chọn bậc (`Vân Lộc` / `Huyền Viên` / `Kim Ô`); cập nhật `apps/client/src/ui/windows/{token.ts,token.css}` thêm nút nhận nguyên liệu Huyền Viên / Kim Ô và gắn nhãn màu theo bậc.
  - **Kiểm thử:** thêm `tests/huyenvien-kimo.test.ts`.
- **Kiểm tra:** `node --import tsx --test tests/vanloc.test.ts tests/huyenvien-kimo.test.ts tests/vuhon.test.ts` (**16/16 pass**), `npx tsc -p packages/shared && npx tsc -p apps/server && npx tsc -p apps/client` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-11-27 · Sửa 3 lỗi công thức sát thương vật lý / chiêu con & cân bằng Băng Tước Hoạt Kỳ (Thúy Yên 150) (đã commit)

- **USER yêu cầu:** commit toàn bộ thay đổi đang chờ (`8fb0604`), sau đó triển khai sửa 3 lỗi công thức sát thương và cân bằng **Băng Tước Hoạt Kỳ (`#1063`)** theo Hướng A (giữ 3 tia như `volam-3005`, hạ hệ số sát thương về mặt bằng chuẩn), đồng thời ghi chú theo dõi cân bằng Thúy Yên vào `tasks/BACKLOG.md` (`KN16`).
- **Thay đổi:**
  - `packages/shared/src/formulas/damage.ts` (`skillDamage`):
    - Chiêu con có `addskilldamage` riêng trong `skillBonus` chỉ lấy phần riêng của chính nó (`a.skillBonus[s.id]`), không cộng chồng với `a.skillBonus[root]` (chỉ kế thừa `root` khi chiêu con không có mục riêng).
    - Không cộng lần 2 `addphysicsdamage_v` cho người chơi (`a.kind !== 'player'`), vì `characterStats` đã cộng sẵn vào `physMin`/`physMax`.
  - `apps/server/src/world/progress.ts` (`equipmentBag`, `refreshStats`): lọc `P3` của `addphysicsdamage_p` theo loại vũ khí (`boostsWeapon(lineParam3(def, i), weaponType)`) đối với đồ Hoàng Kim / cố định (`def.gold || def.fixedMagic`), giữ nguyên đồ xanh (`P3 = 6`).
  - `packages/shared/src/skills/factions/cuiyan/tuning.ts`, `apps/client/src/ui/windows/character.ts`: đặt `1063: { damage: 0.48 }` và nhân `tuningOf(id).damage ?? 1` khi hiển thị Lực tay trái/phải trong bảng Nhân vật (`F3`).
  - `tests/physics-damage-and-cuiyan-balance.test.ts`, `tasks/BACKLOG.md`: bổ sung 4 test case kiểm chứng và ghi nhận mục theo dõi `KN16`.
- **Kiểm tra:** `node --import tsx --test tests/physics-damage-and-cuiyan-balance.test.ts tests/damage-floor-and-skillbar-swap.test.ts tests/vanloc.test.ts tests/xiaoyao.test.ts tests/mantle-fortune.test.ts tests/boss-resistance.test.ts` (**33/33 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-11-27 · Hoa Sơn 21 kỹ năng + icon volam-3005, Lệnh bài thẻ nền tối, Tẩy tủy reset 0 (cả 90/120/150), Khóa kỹ năng & tắt test ngựa hoang 9101 (đã commit)

- **USER yêu cầu:** đồng bộ 21 icon kỹ năng Hoa Sơn từ `volam-3005`, rút gọn bảng học Hoa Sơn về 21 kỹ năng chuẩn (0 trùng icon), tăng tạm cooldown cứu nguy Tử Hà Kiếm Khí (`#1365`) lên 45s, đổi giao diện nút Lệnh bài sang thẻ nền tối chia nhóm, tắt `testMode` map Đồng cỏ thử nghiệm (`9101`), tẩy tủy kỹ năng reset mọi chiêu (kể cả 90/120/150) về 0, và bổ sung tính năng **Khóa kỹ năng (`lockedSkills`)** để vô hiệu hóa kỹ năng/bị động/buff/Auto theo ý muốn.
- **Thay đổi:**
  - **Hoa Sơn 21 kỹ năng & icon:** đồng bộ 21 `.webp` (`36×36` lossless) vào `apps/client/public/assets/skill/icon/`; cập nhật `apps/client/tools/data/huashan.ts`, `packages/shared/src/skills/factions/huashan/{index.ts,routes.ts}`, mở rộng `SkillEngine.ts` (`autoattackskill` cho `1369 → 1368`), và tăng cooldown `#1365` lên 45s (`810 ticks`) trong `packages/shared/src/skills/common/skill-overrides.ts`.
  - **Lệnh bài thẻ nền tối:** cập nhật `apps/client/src/ui/windows/{token.ts,token.css}` chia 3 nhóm, 2 cột thẻ tối + mô tả phụ, đồng bộ cho danh sách con.
  - **Tắt `testMode` map `9101`:** đặt `"testMode": false` trong `packages/shared/src/monsters/wild-horses.json`.
  - **Tẩy tủy kỹ năng về 0 & Khóa kỹ năng (`lockedSkills`):**
    - `packages/shared/src/protocol.ts`, `packages/shared/src/skills/engine/{types.ts,SkillEngine.ts}`: thêm `C2S.toggleSkillLock`, `SkillsMsg.locked`, `Combatant.lockedSkills` (bỏ qua trong `levelOf`, `resolveSpMax`, `autocastskill`, `trigger`).
    - `apps/server/src/{account/db.ts,world/entity.ts,world/players.ts,world/progress.ts,world/commands.ts,world/token.ts,net/MapRoom.ts}`: `washPoints('skills')` xóa chiêu `90/120/150` và đặt chiêu thường về `0`; lưu/đồng bộ `lockedSkills`, `toggleSkillLock` gỡ state/aura đang bật và tính lại chỉ số; `commandCast`/`setSlotAura` chặn chiêu đang khóa.
    - `apps/client/src/{state/skillbar.ts,net/room.ts,game/ports.ts,game/WorldScene.ts,ui/hud/status.ts,ui/windows/skills.ts,ui/windows/skills.css}`: đồng bộ `locked`, Auto/Quickbar bỏ qua chiêu khóa, ẩn icon bị động khóa trên HUD, thêm nút **Khóa kỹ năng / Mở khóa** và huy hiệu `🔒` trong bảng Kỹ năng.
- **Kiểm tra:** `node --import tsx --test tests/skill-lock.test.ts tests/huashan-routes.test.ts` (**8/8 pass**), `npx tsc -p packages/shared && npx tsc -p apps/server && npx tsc -p apps/client` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt.

## 2026-11-27 · Bot & Auto: Kích hoạt chủ động 6 kỹ năng chiến thuật (#715, #713, #716, #710, #40, #2118) (đã commit)

- **USER yêu cầu:** bổ sung kích hoạt chủ động theo tình huống cho các kỹ năng chiến thuật / cơ động của bot: **Ngự Tuyết Ẩn (`#713`)**, **Xuất Ứ Bất Nhiễm (`#716`)**, **Mê Ảnh Tung (`#710`)**, **Đoạn Hồn Thích (`#40`)**, **Táp Đạp Lưu Tinh (`#2118`)** và **Ma Âm Phệ Phách (`#715`)**.
- **Thay đổi:**
  - `packages/shared/src/auto/{buffs.ts,tactical.ts,index.ts,AutoPlay.ts}`: tách `#715` khỏi `autoBuffSkills()`; tạo `pickTacticalSkill()` với giãn nhịp `TACTICAL_GAP_MS = 800 ms` và `TACTICAL_DASH_RETRY_MS = 2500 ms` xử lý 6 kỹ năng theo tình huống giao tranh / thoát thân / áp sát; tích hợp vào `AutoPlay.tactical()`.
  - `tools/bots/runner/{BotClient.ts,TongKimBehavior.ts}`: thêm `readyIgnoreMount()`, `requestDismount()` và `tryTacticalSkill()` cho Mode 1/2, `tryTacticalFallback` và Mode 3 (`stepSiegeMode`); ưu tiên rút về hậu doanh khi đang tàng hình `#713` với `HP < 50%`.
  - `docs/auto.md`, `tests/auto-behavior.test.ts`, `tests/bot-tactical-skills.test.ts`: cập nhật tài liệu và bổ sung test kiểm chứng 6 kỹ năng + giãn nhịp.
- **Kiểm tra:** `node --import tsx --test tests/bot-tactical-skills.test.ts tests/bot-buff-learning.test.ts tests/skill-120-cuiyan-tianren.test.ts tests/skill-120-wudang-kunlun.test.ts` (**14/14 pass**), `npx tsc -p packages/shared && npx tsc -p tools/bots && npx tsc -p apps/server && npx tsc -p apps/client` (0 lỗi), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-11-26 · Bổ sung 27 bộ trang bị Hoàng Kim Vân Lộc (270 món), công thức volam-3005, luồng thu thập/đổi & Lệnh bài 2 cột (đã commit)

- **USER yêu cầu:** đọc `/Users/hudy/ws/volam-3005/documents/trang-bi-van-loc.md`, tạo HTML preview, mang công thức `volam-3005` sang và triển khai toàn bộ 27 bộ trang bị Vân Lộc cùng luồng thu thập (Vân Lộc Lệnh / Vân Lộc Thạch), bổ sung nút nhận nguyên liệu vào Lệnh bài và chia menu Lệnh bài thành 2 cột.
- **Thay đổi:**
  - **Generator & Preview:** thêm `apps/client/tools/gen-vanloc.ts` (`npm run gen:vanloc -w @vltk/client` trong `apps/client/package.json`), sinh `packages/shared/src/items/vanloc.gen.ts` (270 món thuộc 27 bộ / 12 phái, gồm 20 món Vũ Hồn từ `slistcache.pak`) + 10 icon `.webp` (`8` Vũ Hồn, `yunluling`, `yunlushi`) vào `apps/client/public/assets/items/`; thêm `docs/van-loc-preview.html` xem trước độc lập.
  - **Công thức `volam-3005`:** cập nhật `packages/shared/src/formulas/{character.ts,combat.ts,damage.ts}` hỗ trợ nhóm thuộc tính hệ Dương (`lifemax_yan_v/p`, `manamax_yan_v/p`, `*res_yan_p`, `allres_yan_p`, `fasthitrecover_yan_v`), xuyên kháng Dương (`anti_*_yan_p`, `anti_allres_yan_p`) và Triệt tiêu sát thương (`sorbdamage_p` + `sorbdamage_yan_p` − `anti_sorbdamage_yan_p`).
  - **Bộ 10 món & nguyên liệu:** cập nhật `packages/shared/src/items/{gold.ts,describe.ts,items.ts,shops.ts,token.ts,index.ts}` + `vanloc.ts` + `packages/shared/src/bosses/types.ts` + `protocol.ts` hỗ trợ `suiteSizeOf` (`5` vs `10` món), `expandActive` (`4/7` món), đăng ký `vanloc-lenh` & `vanloc-thach` vào Quân Nhu Quan (Tống Kim) và `GOLDEN_BOSS_SPECIAL_ITEMS`.
  - **Server & Client Đổi/Trùng luyện + Lệnh bài 2 cột:** thêm `apps/server/src/world/vanloc.ts` (`C2S.vanloc` trong `MapRoom.ts`), `apps/client/src/ui/windows/{vanloc.ts,vanloc.css}` mở từ nút **Đổi Vân Lộc** ở `shop.ts` (`Hud.ts`, `ports.ts`, `WorldScene.ts`), thêm `TokenOp = 'vanlocMaterials'` (`10 × Vân Lộc Lệnh`, `50 × Vân Lộc Thạch`) trong `apps/server/src/world/token.ts`, gắn nhãn `[Vân Lộc 10 món]` / `[HKMP 5 món]` và đổi `#token-main` sang lưới 2 cột responsive (`token.ts`, `token.css`).
- **Kiểm tra:** `node --import tsx --test tests/vanloc.test.ts tests/vuhon.test.ts tests/mantle-fortune.test.ts` (**14/14 pass**), `npx tsc -p packages/shared && npx tsc -p apps/server && npx tsc -p apps/client` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-11-25 · Tool Bot: Chọn nhanh nhân vật cân đối theo môn phái

- **USER yêu cầu:** bổ sung tính năng chọn nhanh theo tỉ lệ cân đối giữa các môn phái trong tool Bot (mặc định bật, chia phần dư ngẫu nhiên giữa các phái).
- **Thay đổi:**
  - `packages/shared/src/bots/index.ts`: thêm `selectBotsBalanced(bots, count, rand)` gom theo `faction`, xáo ngẫu nhiên thứ tự phái và bot trong từng phái (Fisher–Yates), rồi chia vòng (round-robin) cho đến khi đủ số lượng.
  - `tools/bots/ui/BotPanel.ts`, `tools/bots/ui/botPanel.css`: thêm checkbox **Cân đối theo phái** (`#bl-balance`, mặc định `checked`) trong thanh **Chọn nhanh**; cập nhật `selectCount()` dùng `selectBotsBalanced` khi bật (hoặc `slice` từ trên xuống khi tắt) và hiển thị số phái / mật độ bot mỗi phái; căn vùng bấm checkbox `≥ 44px`.
  - `tests/bot-roster.test.ts`, `tools/bots/README.md`: bổ sung test kiểm chứng `selectBotsBalanced` (20 bot đủ 12 phái có `xiaoyao`, 24 bot mỗi phái 2, phái thiếu bot, biên `0`/`-5`/rỗng/vượt tổng, và 2 seed khác nhau cho kết quả khác nhau) và cập nhật hướng dẫn sử dụng.
- **Kiểm tra:** `npx tsc -p packages/shared && npx tsc -p tools/bots` (0 lỗi), `git diff --check` đạt. (Lưu ý: `npm run typecheck` có 1 lỗi sẵn có ở `apps/client/src/game/audio/fxSounds.ts:5`; `npm run test:bots` có 3 lỗi sẵn có gồm `tests/bot-roster.test.ts:15` do `FACTIONS` mới thêm `vuhontang` chưa có bot trong roster). Chưa commit/push.

## 2026-11-25 · Tích hợp môn phái Vũ Hồn (`vuhontang`) theo kiến trúc overlay tách biệt (đã commit)

- **USER yêu cầu:** đọc `/Users/hudy/ws/volam-3005/documents/vu-hon.md` và triển khai thêm môn phái **Vũ Hồn (`vuhontang`)** vào `jx-system-online`.
- **Thay đổi:**
  - **Generator & Assets (`gen:vuhon`):** thêm `apps/client/tools/gen-vuhon.ts` và script `"gen:vuhon"` trong `apps/client/package.json` đọc trực tiếp `volam-3005/Client/data/updatejx15.pak`, `Settings/*` và `Server/script/skill/wuhuntang.lua`, sinh tách biệt: `packages/shared/src/skills/factions/vuhontang/{skills.gen.ts,missiles.gen.ts,tuning.ts,index.ts}` (32 kỹ năng, 14 missile, override 16 hướng `M523`/`M527`, căn giữa pivot `M529`), `packages/shared/src/items/vuhon-items.gen.ts` (`melee-7-1..10` Đao Thuẫn & `melee-8-1..10` Thuẫn Đao kèm 5 icon `obj-shield01..05.webp`), `apps/client/src/game/fx/vuhon-fx.gen.ts` (35 FX, hỗ trợ multi-page WebP cho `Status 234`), `apps/client/src/art/jx/vuhon.gen.ts` (1.206 sheet `SwordShieldW*`/`ShieldSwordW*`, ngoại trang `156..160`, vũ khí `235..246`), và `apps/client/src/game/audio/vuhon-sounds.gen.ts`.
  - **Đăng ký phái, vũ khí & HKMP:** cập nhật `packages/shared/src/characters/{factions.ts,starter.ts,suggest.ts}`, `packages/shared/src/combat/rules.ts` (`vuhontang: 'evil'`), `packages/shared/src/skills/core/{types.ts,info.ts}` (`WEAPON_NAMES` 7/8, `weaponTypeOf`, `HAND_WEAPONS`/`SWING_ON_FOOT`, `specialPointLabel`), `packages/shared/src/formulas/combat.ts` (`weaponClass` ánh xạ `7→11`, `8→12` và `CLASS_BOUND` thêm `11, 12`), `packages/shared/src/skills/index.ts`, `packages/shared/src/items/items.ts`, bổ sung 4 bộ HKMP Vũ Hồn (`suite 33..36` Nam/Nữ, kèm hút nội lực `stealmanaenhance_p` 5–8%) trong `packages/shared/src/items/gold-extra.ts`, và cân bằng thông số + đặt `wait: 0` cho toàn bộ chiêu chủ động Vũ Hồn trong `packages/shared/src/skills/common/skill-overrides.ts` (khóa kỹ năng 180 `#1986`).
  - **Engine combat & Tài nguyên `[Nộ]`:**
    - `packages/shared/src/skills/core/category.ts`: sửa regex `SKILL_ATTR` không loại trừ `skill_enhance`, thêm label trạng thái Vũ Hồn, giải mã bit `1 << 24` trong `triggersOf`.
    - `packages/shared/src/skills/core/describe.ts`, `SkillEngine.ts`, `apps/client/src/ui/hud/{vitals.ts,status.ts}`: hiển thị `[Nộ]` cho Vũ Hồn (và `[Âm Luật]` cho Tiêu Dao), hỗ trợ `autoreplyskill` từ buff chủ động đang active (`1971 → 1973`).
    - `packages/shared/src/status/states.ts`, `apps/server/src/world/systems/{status.ts,combat.ts,potions.ts}`, `apps/server/src/world/players.ts`, `packages/shared/src/formulas/{damage.ts,effects/hurt.ts}`: cài `lock_life`, `cast_when_buff_removed` + `resume_life_p` (`1982 → 1991` theo cấp `1984`), `reset_bufftime` (`1985 → 1988`), `lifereplenish_dec_p`, `block_rate`/`anti_block_rate`, `anti_do_hurt_p`, `me2metaldamage_p`/`metal2medamage_p`.
  - **Client Renderer & FX:** cập nhật `apps/client/src/art/jx/index.ts` (gộp `VUHON_*`, fallback trang phục thường sang bộ Vũ Hồn `156` cho `SwordShieldW*`/`ShieldSwordW*`), `apps/client/src/game/fx/SkillFx.ts`, `apps/client/src/game/audio/fxSounds.ts`.
  - **Tài liệu & Kiểm thử:** thêm `docs/vu-hon.md` và `tests/vuhon.test.ts`.
- **Kiểm tra:** `node --import tsx --test tests/vuhon.test.ts tests/xiaoyao.test.ts tests/damage-floor-and-skillbar-swap.test.ts` (**21/21 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-11-25 · Phím chức năng `1–9`: phân loại chiêu thức, không đưa buff/bị động/vòng sáng lên tay trái & kích hoạt ngay (đã commit)

- **USER yêu cầu:** khắc phục 2 vấn đề của phím tắt `1–9` (và chạm ô `1–9` trên Quickbar): (1) không đưa chiêu bị động / trấn phái dạng buff / hỗ trợ / vòng sáng vào ô chuột trái (`left`), và (2) khi bấm `1–9` phải kích hoạt chiêu thức ngay (chọn phương án **1A + 2A**).
- **Thay đổi:**
  - `apps/client/src/state/skillbar.ts`: thêm `KeySlotKind`, `KEY_CAST_GAP_MS = 100`, `canTriggerKeyCast()`, `SkillBarState.classifyKeySlot()`, `SkillBarState.selectRight()`; cập nhật `selectLeft()` chỉ chấp nhận chiêu `'attack'` (`isCastable && !aura && skillCategory === 'attack'`), chặn tuyệt đối bị động, buff trấn phái, buff tự thân, hỗ trợ, bùa hại và vòng sáng.
  - `apps/client/src/game/{ports.ts,WorldScene.ts}`, `apps/client/src/ui/hud/{quickbar.ts,Hud.ts}`, `apps/client/src/input/keymap.ts`: thống nhất luồng `useKeySlot` dùng chung cho phím `1–9` và click/chạm Quickbar (Web/Desktop/Mobile):
    - Chiêu tấn công (`attack`): gán lên tay trái (`selectLeft`) **và** tung chiêu ngay về hướng chuột (hoặc kẻ địch gần nhất khi chạm Quickbar/ngoài canvas).
    - Buff / Trấn phái buff / Hỗ trợ / Bùa hại: **không** thay tay trái, kích hoạt (`C2S.cast`) ngay (self-buff `SkillStyle.State` cast tại vị trí bản thân).
    - Vòng sáng (`aura`): gán sang tay phải (`selectRight`) để bật vòng sáng qua `C2S.aura`, không đụng tay trái.
    - Chống spam vượt `maxMessagesPerSecond = 30`: bỏ qua `event.repeat` và giới hạn nhịp cast từ `1–9` tối thiểu `100 ms`/lần (`<= 10 msg/s`).
- **Kiểm tra:** `node --import tsx --test tests/damage-floor-and-skillbar-swap.test.ts` (**5/5 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chưa commit/push.

## 2026-11-24 · Map bắt ngựa cấp 120–150 trên Map 9101 (Đồng cỏ thử nghiệm) (đã commit)

- **USER yêu cầu:** triển khai map bắt ngựa cấp `120–150` trên Map `9101` (*Đồng cỏ thử nghiệm*) theo Hướng B (đánh hạ ngựa hoang → rơi vật phẩm ngựa tương ứng), lấy đủ **23 mẫu ngựa/thú cưỡi 120–150**, tạm thời **không khóa bán ở NPC Bán ngựa**, và **tăng mạnh HP + sát thương** của ngựa hoang để tạo độ khó.
- **Thay đổi:**
  - `packages/shared/src/monsters/{wild-horses.json,wild-horses.ts,monsters.ts,index.ts}`: thêm 23 `MonsterDef` ngựa hoang (`91000`–`91022`, `sprite: "horse:<look>"`) đọc từ `wild-horses.json`, chia 3 bậc (`rare` 280k–360k HP / 450% sát thương / rơi 25%, `epic` 520k HP / 600% sát thương / rơi 18%, `mythic` 780k–950k HP / 800% sát thương / rơi 12%), hỗ trợ `overrides` từng con và chế độ `testMode` (`testHp = 500`, giữ nguyên toàn bộ chỉ số khác) qua `getWildHorseConfig`/`setWildHorseConfig`/`syncWildHorseMonsters`.
  - `apps/server/src/dev/devtools.ts`, `apps/client/src/ui/windows/gm.ts`: thêm `GET/PUT /api/dev/wild-horses` lưu atomic vào `wild-horses.json` và cập nhật nóng HP/chỉ số ngựa đang sống trên `LIVE_WORLDS`; thêm tab **Ngựa hoang (9101)** trong **GM Tool** để bật/tắt chế độ TEST 500 HP và chỉnh `%` tỉ lệ rơi (kèm preset `100%` / `Mặc định`).
  - `packages/shared/spawns/9101.json`, `apps/server/src/world/systems/spawner.ts`: cấu hình 3 zone spawn phủ đủ 23 mẫu ngựa hoang trên Map `9101` (`auto: false`, respawn `45s`/`60s`/`90s`); giữ nguyên `bossTier` cho `def.wildHorse` không bị random nâng `blueBossChance`.
  - `apps/server/src/world/systems/drops.ts`: trong `dropLoot`, khi hạ ngựa hoang (`monster.def?.wildHorse`), tung `rollWildHorseDrop` để rơi vật phẩm ngựa `horse-*` có bảo vệ chủ sở hữu (`owner`) và phát thông báo toàn server (`tone: 'victory'`).
  - `apps/client/src/art/jx/index.ts`, `apps/client/src/game/actors/{PaperDoll.ts,ActorView.ts}`: thêm `horsePose`, `resolveHorseRow` (fallback row `14 → 10`, `16 → 13`), `isHorseSprite`/`parseHorseSpriteRow` và nguồn `{ kind: 'horse', row }` trên `JxSprite` để vẽ ngựa hoang 3 lớp không người cưỡi (đứng, chạy, chồm đánh `RideCut`, trúng đòn, chết + bóng đổ) dùng chung Web/Desktop/Mobile.
  - `tests/wild-horses.test.ts`: kiểm chứng đủ 23 mẫu `120–150`, HP/sát thương tăng cao, `packages/shared/spawns/9101.json` hợp lệ, `dropLoot` rơi đúng ngựa + bảo vệ chủ sở hữu + thông báo `victory`, mọi sprite ngựa hoang đều có đủ layer, và chế độ `testMode` (`500 HP`) giữ nguyên toàn bộ chỉ số khác + áp dụng custom `dropRate`/`overrides`.
- **Kiểm tra:** `node --import tsx --test tests/wild-horses.test.ts` (**5/5 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chưa commit/push.

## 2026-11-24 · Tống Kim Chế độ 3: Hồi sinh 30s/60s/90s, Bot tách quân công trụ & Lính ưu tiên Trụ (đã commit)

- **USER yêu cầu:** nâng thời gian hồi sinh Mode 3 theo bậc cấu hình được (`30s → 60s → 90s`), bổ sung chiến thuật Bot tách quân bỏ địch công trụ khi áp đảo quân số cục bộ, và đổi ưu tiên mục tiêu của lính đẩy đường sang **Trụ → Lính → Bot/Người chơi** (chưa đụng Kháng Đơn Chi Giác).
- **Thay đổi:**
  - `packages/shared/src/{battle/tongkim.ts,protocol.ts}`, `apps/server/src/{world/tongkim.ts,index.ts,net/MapRoom.ts}`: thay `respawnMinMs/MaxMs` bằng `TK_SIEGE.respawnStepsSec = [30, 60, 90]`, cập nhật `tkRespawnDelayMs(mode, deaths, stepsSec)` tính theo số lần tử vong (`30s / 60s / 90s+`), cho phép truyền `respawnStepsSec` qua `startMatch`, `devStart` và `POST /api/dev/tongkim/start`; `C2S.respawn` báo đúng số giây còn lại.
  - `apps/server/src/world/ai/monster.ts` (`findLaneMinionTarget`, `updateTkLaneMinion`): lính đẩy đường chỉ nhắm mục tiêu là **Trụ mở** (bỏ qua lính & người chơi/bot địch để tiến thẳng dọc tuyến tới công trình địch).
  - `tools/bots/runner/TongKimBehavior.ts` (`stepSiegeMode`): khi cục bộ trong `900 px` phe ta áp đảo (`allies >= enemies + 3` hoặc `enemies <= 4 && allies >= enemies * 2`) quanh trụ mở, ~2/3 bot (`botIndex % 3 !== 0`) bỏ địch dồn công trụ, ~1/3 giữ chân địch; sửa bug bot đứng tụm giữ Trụ Bảo Vệ mất máu (<85%) dù xung quanh không có địch (chỉ thủ khi có địch `<= 1000 px` hoặc trụ vừa tụt HP trong 5s).
  - `packages/shared/src/battle/tongkim.ts`, `apps/server/src/{world/entity.ts,world/tongkim.ts,world/systems/combat.ts,world/ai/monster.ts}`: thêm cơ chế suy giảm sát thương trụ theo số trụ còn sống của mỗi phe (`tkTowerDamageScale`: 6 trụ = `100%`, 5 trụ = `70%`, 4 trụ = `45%`, ≤ 3 trụ cuối = sát thương chiêu thức bình thường, tắt xuyên khiên / nổ lan / sóng xung chấn); tách sát thương trụ lên NPC binh sĩ sang **đơn mục tiêu** (`tkTarget`) và giảm xuống **2%–5% maxHP/hit**; đặt **Long Trụ cố định `500.000` HP** (trần DPS `10%/s` có lính, `3%/s` backdoor), buff **`+10%` sát thương toàn phe mỗi trụ địch phá được (tối đa `+30%`, mọi mục tiêu)**, và đổi điều kiện thắng thua khi hết giờ Mode 3 sang **tổng HP 6 trụ còn lại**.
  - `apps/client/src/ui/hud/{tongkim.ts,tongkim.css}`: thêm 2 thanh tổng HP + `%` máu công trình đối xứng bên trái (`Tống`) và phải (`Kim`) của nút `Tống Kim (\`) · thời gian` trong Mode 3.
  - `tests/tong-kim.test.ts`: cập nhật test `tkRespawnDelayMs`, test lính chỉ nhắm trụ mở, test bot tách quân công trụ, và test giảm sát thương trụ theo số trụ còn sống.

## 2026-11-24 · Tống Kim Chế độ 3: Phá Trụ (LOL-style 6 trụ/phe, 3 tuyến lính, Ngũ Hành Trụ & chống hội đồng) (đã commit `7d37b25`)

- **USER yêu cầu:** bổ sung chế độ chơi Tống Kim thứ 3 (`mode = 3` — **Phá Trụ**) theo cơ chế LOL trên map mặc định `378`: 2 phe mỗi bên 6 công trình (3 Trụ Đường + 2 Trụ Bảo Vệ + 1 Nhà Chính), khóa bất tử theo tuyến, Trụ dùng chiêu tầm xa theo Ngũ Hành (tầm `750 px` chống góc lag), 1–3 hit hạ người chơi nhưng tách sát thương lính để lính đủ tank, chống hội đồng đông người (scale HP + DPS Cap + Backdoor Protection + bắn đa mục tiêu), sinh đợt lính 3 đường mỗi `30s`, thời gian hồi sinh tăng dần (`5s → 25s`), và nâng cấp Bot cho chế độ mới.
- **Thay đổi:**
  - `apps/client/tools/gen-assets.ts` & `apps/client/public/assets/`: trích xuất thêm 9 sprite (`enemy190` Công Long Trụ, `enemy191` Thủ Long Trụ, `enemy192` Long Trụ Vỡ, `enemy227`–`enemy231` 5 Ngũ Hành Trụ, `boss098` Tháp Pháo) và bật `SPR_ANCHOR_NPCS` (`sprAnchor`) cho các trụ compact SPR để căn thẳng chân trụ, tên, cột máu và vòng tầm bắn.
  - `packages/shared/src/auto/{settings.ts,AutoPlay.ts}`, `apps/client/src/ui/windows/auto.ts`, `tools/bots/ui/BotPanel.ts`, `docs/auto.md`: thêm tùy chọn `autoMount` (mặc định bật) cho phép bật/tắt nhanh tự động lên ngựa trong tab **Chiến đấu** của Auto.
  - `packages/shared/src/{battle/tongkim.ts,battle/tk-maps.json,protocol.ts,auto/AutoPlay.ts,skills/core/info.ts}`: mở rộng `TkMode = 1 | 2 | 3`, nâng `TK_CAMP_KICK_SEC = 60`, đặt thông số cân bằng 20v20 (`towerAttackMs = 500`, `towerMaxMultiTargets = 6`, `towerSplashRadius = 200`, `towerPlayerHitPct = [0.50, 0.75, 1.00]`, `towerPulsePct = 0.40` + choáng `1500 ms`, `minionPlayerDmgMul = 0.5`), danh sách chiêu cố định 90/150 nội công `TK_TOWER_SKILLS = [362, 1076, 365, 1078, 375, 1081]`, thêm `isTangmenTrapSkill` nhận diện toàn bộ bẫy Đường Môn (gồm 90 `#351/#352` và 150 `#1110/#1113`), và cấu hình `siege` (12 trụ + 3 tuyến `top`/`mid`/`bot`) trên map `378`.
  - `apps/server/src/{net/schema.ts,world/entity.ts,world/targeting.ts,world/World.ts,world/systems/effects.ts,world/systems/combat.ts,world/ai/monster.ts,world/tongkim.ts}`: đồng bộ `Actor.{tkTower,tkInvuln,tkTarget}`, AI Trụ bắn nhịp `0.5s` dùng cố định `TK_TOWER_SKILLS`, nổ lan `200 px` + Sóng Xung Chấn 360° mỗi mốc mất 25% HP, đòn trụ xuyên hoàn toàn `staticmagicshield_p` & `manashield_p`, Lính đẩy đường tăng HP 3× (`180k`/`120k`/`480k`/`720k`) và giảm 50% sát thương từ người chơi, và chặn toàn bộ phản đòn + phản độc cho mọi bẫy Đường Môn.
  - `apps/client/src/{state/actor.ts,game/actors/ActorView.ts,ui/hud/tongkim.ts,ui/hud/minimap.ts}`: thêm nút `Mở Phá Trụ (Test)` (`devStart3`), hiển thị tỉ số 6/6 trụ & % HP Nhà Chính trên HUD, marker trụ trên Minimap, vòng tầm bắn `750 px` + nhãn `🛡 Bất tử` trên `ActorView` (dùng chung Web/Desktop/Mobile).
  - `tools/bots/runner/TongKimBehavior.ts`: thêm `stepSiegeMode` cho `mode === 3` (tiến một chiều `siegeWpIdx` qua 3 đường, chủ động phát hiện trụ mở trong tầm `1200 px` và lao vào công trụ không cần chờ lính, chỉ lùi khi bị `tkTarget` lúc máu `< 45%`, quay về thủ khi Trụ Bảo Vệ / Nhà Chính bị đánh).
  - `apps/server/src/world/ai/monster.ts`, `apps/server/src/world/systems/combat.ts`, `packages/shared/src/battle/tongkim.ts`: sửa Trụ thi triển chiêu Ngũ Hành thật qua `w.engine.cast()` (gửi hiệu ứng/missile xuống client; Mộc dùng `#302 Bạo Vũ Lê Hoa`, Thủy `#82`, Hỏa `#362`, Thổ `#375`, Kim `#321`) kèm debounce `700 ms` chống đa tia dồn 1-shot.
  - `tests/tong-kim.test.ts`, `tests/auto-behavior.test.ts`: bổ sung test kiểm chứng thông số/map, Backdoor/DPS Cap/cấm hồi máu/tách sát thương Lính-Người/Call for Help/chiêu thức thật qua `SkillEngine`/debounce 700ms, hành vi Bot Mode 3, và tùy chọn `autoMount = false`.
  - `packages/shared/src/skills/engine/SkillEngine.ts`, `tests/skill-120-tangmen-emei-wudu.test.ts`: sửa đạn cầu vồng (`MoveKind.Parabola`) không nổ sớm giữa không trung trước mặt địch mà bay hết quỹ đạo tới điểm rơi rồi mới đặt bẫy `#1113`; thêm `resolveTichLichLanding` cho **Tích Lịch Loạn Hoàn Kích (`#1110`)** ném **30%** chính xác tại mục tiêu và **70%** rải xung quanh phạm vi `50 px` quanh địch.
  - `tools/bots/ui/BotPanel.ts`, `tools/bots/ui/botPanel.css`: thêm class `.active` và `aria-pressed` cho nút kích hoạt kịch bản (`▶` / `❚❚`) trong tool Bot; khi kịch bản đang chạy, nút chuyển sang nền đỏ (`#c62828`), viền `#e53935`, chữ/icon trắng (`#fff`).
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `node --import tsx --test tests/skill-120-tangmen-emei-wudu.test.ts tests/tong-kim.test.ts` (**39/39 pass**), `npm run build` (thành công), `git diff --check` đạt. Đã commit và push lên `main`.

## 2026-11-24 · Auto: Tự động lên/xuống ngựa theo quãng đường di chuyển và điều kiện kỹ năng (đã commit)

- **USER yêu cầu:**
  1. Đã commit các thay đổi trước đó (`e36ad12`).
  2. Bổ sung chức năng tự động lên/xuống ngựa cho Auto (dùng chung cho người chơi Web/Desktop/Mobile và Bot):
     - Quãng đường di chuyển xa (`> AUTO_MOUNT_TRAVEL_DIST = 450` iso) → tự động lên ngựa.
     - Chiêu thức có thể đánh trên ngựa (`!s.noHorse`) → tự động lên ngựa.
     - Kỹ năng không thể dùng trên ngựa (`s.noHorse`: chiêu tấn công, bùa lợi, bùa hại) → tự động xuống ngựa và chờ xác nhận trước khi thi triển.
- **Thay đổi:**
  - `packages/shared/src/auto/AutoPlay.ts`: thêm `AUTO_MOUNT_TRAVEL_DIST = 450`, `AUTO_DISMOUNT_DIST = 300`, `MOUNT_GAP_MS = 1000`; mở rộng `AutoActorState` (`horse`, `mounted`, `stallTitle`) và `AutoHost` (`usableIgnoreMount`, `mount`); cài `ensureMount()`, `plannedAttackSkill()` và tích hợp vào `update()` (tiếp cận mục tiêu xa, quay về `anchor`), `pick()` (nhặt đồ xa), `attack()`, `buff()`, `curse()`.
  - `apps/client/src/game/WorldScene.ts`, `tools/bots/runner/BotClient.ts`: nối `usableIgnoreMount` và `mount: on => ... (C2S.mount)` vào `AutoHost`.
  - `tests/auto-behavior.test.ts`, `docs/auto.md`: bổ sung 4 test case kiểm chứng tự lên ngựa khi đi xa / dùng chiêu cưỡi ngựa, giữ cưỡi khi áp sát và xuống ngựa trước khi dùng chiêu/buff `noHorse`, giãn nhịp `1000 ms` và bỏ qua khi không có ngựa; cập nhật `docs/auto.md`.
- **Kiểm tra:** `node --import tsx --test tests/auto-behavior.test.ts tests/auto-passive-fx.test.ts tests/auto-server-target.test.ts tests/locked-attack.test.ts tests/bot-map-confinement.test.ts tests/tong-kim.test.ts tests/damage-floor-and-skillbar-swap.test.ts` (**103/103 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. (Ghi chú: chạy `npm run test:auto` có 1 lỗi sẵn có không liên quan ở `tests/training-return.test.mts:68` trên map `37`). Đã commit trên `main`, chưa push.

## 2026-11-24 · Làm tròn xuống (`Math.floor`) điểm sát thương, Phím `1–9` chọn nhanh chiêu lên tay trái & Thông báo hạ Nguyên Soái theo phe (đã commit `e36ad12`)

- **USER yêu cầu:**
  1. Giá trị điểm sát thương hiển thị làm tròn theo số nguyên, làm tròn xuống (`Math.floor`), không làm tròn lên.
  2. Khi người chơi ấn các phím `1–9` (nếu ô đó là chiêu thức của người chơi), tự động hiển thị chiêu thức đó lên ô chuột trái (`left`) mà giữ nguyên chiêu tại ô `1–9` (không swap 2 chiều; vật phẩm/thuốc trên phím `1–9` vẫn dùng ngay như cũ).
  3. Bổ sung 2 thông báo khác màu khi Nguyên Soái Tống Kim bị hạ: phe mất Soái thấy `"Nguyên soái quân ta đã bị ám sát. Tổng tấn công phe địch"` (màu đỏ), phe thắng thấy `"Nguyên soái quân địch đã bị giết."` (màu xanh lá).
- **Thay đổi:**
  - **Làm tròn xuống điểm sát thương:**
    - `packages/shared/src/formulas/damage.ts`: chuyển `resolveHit` (sát thương trực tiếp & độc sát theo tick) và `damageReturn` từ `Math.round` sang `Math.floor` (giữ mức tối thiểu `1` cho sát thương dương `< 1`).
    - `packages/shared/src/skills/engine/SkillEngine.ts`: chuyển scale sát thương trực tiếp sang `Math.floor` và làm tròn xuống `hit.poison.tick * ownerScale` thành số nguyên ngay lúc gán độc.
    - `apps/server/src/world/systems/combat.ts`: chuẩn hóa `dmg`, `absorb` (Hộ Thuẫn Nội Lực tĩnh) và `fromMp` (`manashield_p`) trong `applyHit` bằng `Math.floor`.
    - `apps/client/src/game/fx/Effects.ts`, `apps/client/src/ui/windows/character.ts`: dùng `Math.floor` cho số sát thương nổi và chỉ số Lực tay trái/phải trong bảng Nhân vật (`Q`).
  - **Chọn nhanh chiêu thức `1–9` lên tay trái (không swap):**
    - `apps/client/src/state/skillbar.ts`: thêm `SkillBarState.selectLeft(slot)` gán `bar.left = keySkill` và giữ nguyên `bar.keys[slot]` (bỏ qua ô trống, ô thuốc hoặc trùng chiêu).
    - `apps/client/src/game/WorldScene.ts`, `apps/client/src/ui/hud/quickbar.ts`, `apps/client/src/input/keymap.ts`: phím `1–9` và chạm vào ô chiêu `1–9` trên thanh Quickbar (Web/Desktop/Mobile) gọi `selectLeft` thay cho cast trực tiếp; ô thuốc vẫn dùng ngay, ô trống/chuột vẫn mở bảng Kỹ năng; cập nhật trợ giúp phím tắt.
  - **Thông báo hạ Nguyên Soái theo phe với màu chữ riêng:**
    - `packages/shared/src/protocol.ts`: thêm `NoticeTone = 'default' | 'danger' | 'victory'` và `NoticeMsg.tone`.
    - `apps/server/src/world/World.ts`, `apps/server/src/net/MapRoom.ts`, `apps/server/src/world/tongkim.ts`: truyền `tone` qua `WorldHooks.notify`/`announce`; khi Nguyên Soái bị hạ trong `onTkKill`, gửi `notify` riêng cho từng người chơi theo phe (`'danger'` / `'victory'`).
    - `apps/client/src/game/{ports.ts,WorldScene.ts}`, `apps/client/src/ui/hud/{Hud.ts,notices.ts,notices.css}`: hỗ trợ `notice(text, tone)` với `.notice-danger` (`#ff5c4d`) và `.notice-victory` (`#5dff7a`).
  - `tests/damage-floor-and-skillbar-swap.test.ts`, `tests/tong-kim.test.ts`: kiểm chứng làm tròn xuống cho `resolveHit`, `damageReturn`, `SkillEngine`, `SkillBarState.selectLeft`, và thông báo `danger`/`victory` khi Nguyên Soái bị hạ.
- **Kiểm tra:** `node --import tsx --test tests/damage-floor-and-skillbar-swap.test.ts tests/tong-kim.test.ts tests/mantle-fortune.test.ts tests/control-effects.test.ts tests/boss-resistance.test.ts tests/xiaoyao.test.ts tests/auto-behavior.test.ts tests/golden-boss-damage.test.ts` (**115/115 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chưa commit/push.

## 2026-11-23 · Nén public thành ZIP chia phần 200 MB

- Theo yêu cầu USER, đã nén toàn bộ `apps/client/public` vào `apps/client/zip/public.z01`…`public.z61` và `public.zip` (62 phần, mỗi phần ≤ 200.000.000 byte).
- Lệnh nén hoàn tất mã 0; kiểm tra thứ tự phần liên tục, kích thước và bản ghi kết thúc ZIP đạt. Chưa kiểm CRC toàn bộ dữ liệu giải nén. Không commit/push.

## 2026-11-23 · Cập nhật tên 218 bot theo Bảng xếp hạng Thập Đại Cao Thủ & Võ Lâm Minh Chủ VNG (đã commit)

- **USER yêu cầu:** đổi tên toàn bộ 218 bot cố định (`botfixed_001`..`botfixed_218`) sang tên các cao thủ thực tế từ Bảng xếp hạng **Võ Lâm Minh Chủ** và **Thập Đại Cao Thủ Môn Phái** của VNG (`volam.vnggames.com` — các máy chủ Châu Giang, Ngũ Độc, Cập Phong, Đường Môn, Hoa Sơn, Lưu Tiên, Nhạn Sơn, Lư Sơn, Đại Lý, Phượng Tường) kết hợp các huyền thoại VLTK 1 đời đầu (*LouisVuitton, Hắc-Điểu, TayChơiBốGià, VôĐịchThầnTăng, SunGoHan, HOANG_NGAO_THIEN, Excavator...*) và giữ lại một số tên cũ đẹp để loại bỏ tình trạng trùng họ hàng loạt.
- **Thay đổi:**
  - `packages/shared/src/bots/roster.ts`: cập nhật 218 tên cao thủ đúng theo từng môn phái (12 phái, tất cả `2..16` ký tự, không trùng lặp, giữ nguyên `id`, `gender` và `faction`).
  - `apps/server/data/db.json`: đồng bộ tên mới cho toàn bộ 218 nhân vật bot (`botfixed_001`..`botfixed_218`).
- **Kiểm tra:** `node --import tsx --test tests/bot-roster.test.ts tests/bot-gold-loadouts.test.ts tests/bot-config-delete.test.ts tests/bot-scenario-assignment.test.ts` (**9/9 pass**), `npm run typecheck` (0 lỗi), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-11-23 · Bổ sung 18 bot phái Tiêu Dao (`botfixed_201` → `botfixed_218`), nâng tổng `BOT_ROSTER` lên 218 bot cân đối 12 phái (đã commit)

- **USER yêu cầu:** bổ sung thêm 18 bot cố định cho phái **Tiêu Dao (`xiaoyao`)** theo Phương án 2 (giữ nguyên 200 bot cũ, thêm 18 bot Tiêu Dao để 12 môn phái đều cân đối 18–19 bot/phái, nâng tổng lên **218 bot**).
- **Thay đổi:**
  - `packages/shared/src/bots/roster.ts`: thêm 18 bot cố định `botfixed_201`..`botfixed_218` thuộc phái `xiaoyao` (9 Nam + 9 Nữ xen kẽ, họ `Tiêu`).
  - `packages/shared/src/bots/index.ts`, `apps/server/src/dev/botAdmin.ts`, `tools/bots/RunManager.ts`, `tools/bots/ui/BotPanel.ts`: thay giới hạn cố định `200` bằng `BOT_ROSTER.length` (`218`).
  - `tests/bot-roster.test.ts`: cập nhật kiểm chứng `BOT_ROSTER.length === 218`, đủ 12 môn phái phân bổ đều (`18–19 bot/phái`) và `BOT_LEVEL_BANDS` 4 dải cấp.
  - `apps/server/data/db.json`: khởi tạo sẵn 18 tài khoản và nhân vật `botfixed_201`..`botfixed_218` (template `level-150-200`, trang bị Hoàng Kim `gold`, `2.000.000` lượng, `50× Chiến Cổ` + `50× Lệnh Bài`, `pending: true` để tự mặc bộ Hoàng Kim Tiêu Dao chuẩn khi vào game).
- **Kiểm tra:** `node --import tsx --test tests/bot-roster.test.ts tests/bot-gold-loadouts.test.ts tests/bot-config-delete.test.ts tests/bot-scenario-assignment.test.ts` (**9/9 pass**), `npm run typecheck` (0 lỗi), `git diff --check` đạt. Cần restart server để nạp 18 tài khoản bot mới từ `db.json` (công cụ `bots:ui` tự reload). Đã commit trên `main`, chưa push.

## 2026-11-23 · Đường Môn: Dùng pose nhảy ném ám khí `DartThrow` (`MG01`) cho Phi tiêu (`100`), Phi đao (`101`), Tụ tiễn (`102`) (đã commit)

- **USER yêu cầu:** sửa động tác ra chiêu của Đường Môn từ đứng chưởng (`FreeMagic` `MG02`) sang nhảy bật người lên xoay ném ám khí (`DartThrow` `MG01`) theo đúng dữ liệu gốc `volam-3005` / `Client_VLTK_SHXT`.
- **Thay đổi:**
  - `packages/shared/src/skills/core/info.ts`: thêm `100, 101, 102` vào `HAND_WEAPONS` và `SWING_ON_FOOT` (`'attack'`) để `castAnim()` trả về `'attack'` (`DartThrow` `MG01`) cho các kỹ năng Phi tiêu, Phi đao, Tụ tiễn.
  - `tests/skill-120-tangmen-emei-wudu.test.ts`: bổ sung kiểm chứng `castAnim` trả về `'attack'` cho `#341`, `#249`, `#302`.
- **Kiểm tra:** `node --import tsx --test tests/skill-120-tangmen-emei-wudu.test.ts` (**5/5 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-11-23 · Đường Môn 60/90/150: Xuất hiện chiêu ngay lập tức (`wait = 0`, bung tia ngay khi đặt tâm xoáy `#302`/`#1070`) & Tăng tốc bay gấp đôi (2×) cho Tiểu Lý Phi Đao (`#249`), Nhiếp Hồn Nguyệt Ảnh (`#339`), Vô Ảnh Xuyên (`#1069`) (đã commit)

- **USER yêu cầu:** cho các chiêu thức cấp 60, 90, 150 của Đường Môn xuất hiện ngay lập tức (như *Thiết Liên Tứ Sát `#1070`* và *Bạo Vũ Lê Hoa `#302`*), đồng thời tăng tốc độ bay gấp đôi cho *Tiểu Lý Phi Đao (`#249`)*, *Nhiếp Hồn Nguyệt Ảnh (`#339`)* và *Vô Ảnh Xuyên (`#1069`)*.
- **Thay đổi:**
  - `packages/shared/src/skills/common/skill-overrides.ts`:
    - Đặt `wait: 0` cho toàn bộ chiêu Đường Môn cấp 60/90/150 và chiêu con (`58`, `249`, `301`, `302`, `339`, `340`, `341`, `342`, `1069`, `1070`, `1071`, `1097`, `1098`).
    - **Bạo Vũ Lê Hoa (`#302` → `#301`)** & **Thiết Liên Tứ Sát (`#1070` → `#1098`)**: thêm `events.start` + `skill_startevent` (mở từ cấp 10 giống `skill_flyevent`) và giảm `flyTicks` một nửa (`30 → 15`, `18 → 12`) để ngay khoảnh khắc tâm xoáy xuất hiện là bung ngay đợt 8 tia ám khí đầu tiên thay vì phải chờ 1,5–2,1 giây.
    - **Tiểu Lý Phi Đao (`#249`)**: đổi `form: 6 → 1` để phóng phi đao bay thẳng từ nhân vật tới mục tiêu.
    - **Nhiếp Hồn Nguyệt Ảnh (`#339`)** & **Vô Ảnh Xuyên (`#1069`)**: tăng gấp đôi `missle_speed_v` (`32 → 64` và `40 → 80`).
  - `packages/shared/src/skills/common/missile-tuning.ts`:
    - `106` (*Tiểu Lý Phi Đao*): `move: 1`, `speed: 64`, `life: 6`, `colVanish: true`, `fx.fly` (`skill/fx/d1f0327d`, `tpf: 0.5`) + `fx.collide` (`skill/fx/0ce6b749`, `tpf: 0.5`).
    - `149` (*Nhiếp Hồn Nguyệt Ảnh*): `speed: 64`, `life: 8`, `fx.fly.tpf: 0.5` (giữ nguyên tầm bay `512 px`, bay nhanh gấp đôi).
    - `331` (*Vô Ảnh Xuyên*): `speed: 80`, `life: 7`, `fx.fly.tpf: 0.5` (giữ nguyên tầm bay, bay nhanh gấp đôi).
  - `tests/skill-120-tangmen-emei-wudu.test.ts`: bổ sung test kiểm chứng `wait = 0`, tốc độ bay 2× của `#249`/`#339`/`#1069`, và việc `#302`/`#1070` bung ngay 8 tia `M126`/`M360` khi xuất hiện.
- **Kiểm tra:** `node --import tsx --test tests/skill-120-tangmen-emei-wudu.test.ts tests/xiaoyao.test.ts` (**16/16 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Cần restart server & reload client để áp dụng (dùng chung Web/Desktop/Mobile). Đã commit trên `main`, chưa push.

## 2026-11-23 · Sửa Táp Đạp Lưu Tinh (`#2118` → `#2119`) dịch chuyển tự do kèm tàn ảnh như Mê Ảnh Tung & Tăng tốc gấp đôi (2×) chiêu Kiếm 10 (`#2114`), 40 (`#2120`), 90 (`#2124`) (đã commit)

- **USER yêu cầu:**
  1. Tăng tốc độ của các chiêu thức cấp 10, 40, 90 của Tiêu Dao Kiếm nhanh hơn gấp đôi.
  2. Sửa chiêu **Táp Đạp Lưu Tinh (`#2118`)** của Tiêu Dao cho đúng cơ chế giống **Mê Ảnh Tung (`#710`)** của Đường Môn: di chuyển cực nhanh từ vị trí hiện tại sang vị trí con trỏ chuột và để lại hình ảnh mờ (tàn ảnh).
- **Thay đổi:**
  - `apps/server/src/world/players.ts`, `apps/server/src/world/systems/combat.ts`, `packages/shared/src/skills/engine/SkillEngine.ts`:
    - Sửa lỗi `selfCast` trong `processPending` (`players.ts`): trước đây chỉ nhận `!s.child` nên `#2118` (có `child: 2119`) bị ép tìm quái `nearestHostile` tại con trỏ (bấm ra đất trống bị hủy lệnh, bấm vào quái lại chạy bộ tới sát 16 px). Nay mở `selfCast` cho mọi kỹ năng `s.form === 13` (`BLINK_FORM`) để bấm bất kỳ đâu cũng lập tức phi thân về hướng chuột tối đa `280 px`.
    - `blink()` xoay hướng nhân vật (`face`) theo hướng lướt; `SkillEngine.cast()` trả về `ms: 0` cho kỹ năng `BLINK_FORM` (`#2118` / `#710`) và `castNow()` không gọi `playOnce` cũng như không khóa `sim.castUntil` (`castUntil = 0`, `anim = 'idle'`), giúp nhân vật chỉ dịch chuyển sang vị trí mới mà không múa kiếm tấn công và có thể di chuyển / lướt tiếp ngay lập tức không bị delay.
  - `apps/client/src/game/actors/ActorView.ts`, `apps/client/src/game/fx/Effects.ts`: thêm `onBlinkCast()` & chuỗi bóng mờ tàn ảnh (`spawnAfterimages` / `updateAfterimages`) khi nhận sự kiện `cast` của kỹ năng `form === 13` (`#2118`, `#710`), tạo 4 bóng mờ nhân vật dọc đường lướt mờ dần kèm tốc độ lướt thân nhân vật cực nhanh sang điểm đích.
  - `packages/shared/src/skills/common/missile-tuning.ts`, `packages/shared/src/skills/common/skill-overrides.ts`, `packages/shared/src/skills/core/describe.ts`:
    - `#2118` / `#2119` (`M638`): `wait: 0`, `tpf: 0.5` (chạy hết 20 frame vệt kiếm ảnh trong `10 ticks`), đồng bộ dòng mô tả `"Khoảng cách di hình tối đa: 280"`.
    - `#2114` (`M637`): `wait: 1`, `life: 5`, `tpf: 0.5` (chạy hết 10 frame trong `5 ticks ≈ 278 ms`).
    - `#2120` (`M649`): `wait: 1`, `life: 9`, `tpf: 0.5` (rơi hết trọn vẹn 17 frame trong `9 ticks = 500 ms`).
    - `#2124` (`M641` → `M639`/`M640`): `speed: 64`, `life: 5`, `flyTicks: 1.5`, `M639`/`M640` `tpf: 0.5` (rải xong 3 thanh `#2125` + 1 thanh `#2126` trong `278 ms` và rơi hết 18 frame trong `500 ms`).
  - `tests/xiaoyao.test.ts`, `docs/tieu-dao.md`: bổ sung test kiểm chứng `commandCast` + `w.update()` cho `#2118` dịch chuyển ra đất trống không cần mục tiêu quái và thông số tăng tốc 2×.
- **Kiểm tra:** `node --import tsx --test tests/xiaoyao.test.ts tests/skill-120-tangmen-emei-wudu.test.ts` (**15/15 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Cần restart server & reload client để áp dụng (dùng chung Web/Desktop/Mobile). Đã commit trên `main`, chưa push.

## 2026-11-23 · Auto & Kỹ năng Tiêu Dao: Kiểm tra tầng `[Âm Luật]` (`cost_sp`) trong `canPaySkillCost`, ưu tiên chiêu tay trái & chờ hồi chiêu khi tắt `autoRotate` (đã commit)

- **USER yêu cầu:**
  1. Điều tra `volam-3005` kiểm chứng chiêu **Thập Bộ Nhất Sát (`#2129`, Tiêu Dao Kiếm 150)** có yêu cầu tầng `[Âm Luật]` không → Đã xác minh trong `Server/settings/skills.txt:1864` và `Server/script/skill/xiaoyao.lua:226-230` có `cost_sp = 3` tầng `[Âm Luật]` (tích từ bị động chung cấp 20 **Di Cung Hoán Vũ `#2116`**).
  2. Sửa lỗi đặt **Thập Bộ Nhất Sát (`#2129`)** ở ô tay trái nhưng Auto luôn đánh **Kiếm Quyết Phù Vân (`#2124`)**; khi tắt **Xoay vòng kỹ năng (`autoRotate = false`)** thì bắt buộc chờ hồi chiêu/đủ tài nguyên của chiêu tay trái chứ không chuyển sang chiêu khác.
- **Thay đổi:**
  - `packages/shared/src/skills/core/casting.ts`, `packages/shared/src/skills/engine/SkillEngine.ts`: thêm `skillSpCost(s, level)` và trường `sp?: number` vào `SkillResourceCost` / `SkillVitals`; cập nhật `canPaySkillCost()` kiểm tra `(vitals.sp ?? 0) >= cost.sp` để Client/Bot biết chính xác khi nào đủ tầng `[Âm Luật]` trước khi gửi `C2S.cast`; giữ nguyên thông báo lỗi tách biệt giữa Nội lực/Sinh lực và `[Âm Luật]` trong `SkillEngine.check()`.
  - `packages/shared/src/auto/AutoPlay.ts`:
    - Khi `autoRotate = false`: chỉ dùng `mainSkill()` (chiêu tay trái); nếu `!this.host.ready(skill)` (đang hồi chiêu hoặc chưa đủ `[Âm Luật]` / nội lực) thì `return` chờ hồi chiêu, không nhảy sang phím `1–9` hay đánh thường.
    - Khi `autoRotate = true`: đòn đầu tiên lên mục tiêu luôn ưu tiên `list[0]` (`mainSkill()` ở tay trái) thay vì cộng `rotateIdx + 1` làm nhảy cóc sang phím `1–9`.
  - `apps/client/src/game/WorldScene.ts`, `tools/bots/runner/BotClient.ts`: bỏ gọi sớm `skillbar.startCooldown()` ngay lúc gửi gói `C2S.cast` trong `AutoHost.cast` (để `Effects.ts` chỉ bắt đầu đếm cooldown khi nhận sự kiện `cast` thực sự từ Server, tránh khóa cooldown giả 3s khi nhân vật còn đang chạy tiếp cận hoặc thiếu `[Âm Luật]`); đồng bộ `skill_mintimepercast_v` / `skill_mintimepercastonhorse_v` trong `BotClient.cast()`.
  - `tests/auto-behavior.test.ts`, `docs/auto.md`: bổ sung test kiểm chứng `canPaySkillCost` với `cost_sp = 3` của `#2129`, hành vi chờ hồi chiêu & `[Âm Luật]` khi `autoRotate = false`, và ưu tiên đánh `#2129` trước `#2124` khi `autoRotate = true`.
- **Kiểm tra:** `node --import tsx --test tests/auto-behavior.test.ts tests/auto-passive-fx.test.ts tests/auto-server-target.test.ts tests/locked-attack.test.ts tests/xiaoyao.test.ts` (**74/74 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Cần reload client (và restart server/bot runner nếu đang chạy) để áp dụng (dùng chung Web/Desktop/Mobile). Đã commit trên `main`, chưa push.

## 2026-11-23 · Auto: Phím tắt `F` bật/tắt nhanh, Tự buff ngay ngoài vùng an toàn, Bùa hại hỗ trợ PK, Tùy chọn `Tự động đánh quái` (`autoMonster`) & Nhặt đồ lướt qua (`pickupRange = 180`, `noWalk`) (đã commit)

- **USER yêu cầu:**
  1. Bổ sung phím tắt **`F`** để bật/tắt nhanh Auto.
  2. Tự buff bùa lợi ngay khi bấm Play ở **bên ngoài vùng an toàn / điểm tập trung** (trong vùng an toàn / điểm tập trung thì không buff), khắc phục lỗi Thúy Yên đi PK Tống Kim không tự buff khi chưa xác nhận đòn đánh `engaged`.
  3. Cho bùa hại (`autoCurse`) trên phím `1–9` tự kích hoạt lên cả mục tiêu **người chơi địch (`kind === 'player'`)** khi PK.
  4. Bổ sung thêm tùy chọn **Tự động đánh quái (`autoMonster`, mặc định bật)** để có thể tắt đánh quái/lính NPC, chỉ đánh người khi đi PK.
  5. Nâng phạm vi tự nhặt đồ (`DROPS.pickupRange`) và cho phép nhân vật vừa chạy lướt qua là tự nhặt luôn mà không bị khựng/kéo ngược lại.
- **Thay đổi:**
  - `packages/shared/src/auto/{settings.ts,AutoPlay.ts}`: thêm `autoMonster: boolean` (`DEFAULT_AUTO.autoMonster = true`); bỏ điều kiện chặn `(!target || this.engaged)` ở `this.buff()` và `this.engaged` ở `this.curse()` để nhân vật tự buff ngay khi ở ngoài vùng an toàn (`!this.host.safe()`); mở `curse()` cho `target.state.kind === 'player'`; lọc bỏ `v.state.kind === 'monster'` trong `candidate()` khi `opts.autoMonster === false`; nâng `LOOT_NEAR` lên `260` và gửi `noWalk = true` trong `pickInRange()`.
  - `packages/shared/src/formulas/tuning.ts`, `packages/shared/src/protocol.ts`, `apps/server/src/world/systems/drops.ts`, `apps/server/src/net/MapRoom.ts`, `apps/client/src/game/WorldScene.ts`, `tools/bots/runner/BotClient.ts`: nâng `DROPS.pickupRange` từ `80` lên `180` iso; thêm `PickupMsg.noWalk?: boolean` để lệnh nhặt lướt qua ngoài tầm không xóa `sim.pending` và không bẻ đường chạy ngược lại.
  - `apps/client/src/{input/keymap.ts,game/WorldScene.ts,ui/windows/auto.ts,ui/hud/notices.ts}`, `tools/bots/ui/BotPanel.ts`: thêm `KEYS.autoToggle = { code: 'F', label: 'F' }` bật/tắt nhanh Auto (giữ cả `Shift+Z`), thêm checkbox `Tự động đánh quái` (`data-set="autoMonster"`) trong tab Chiến đấu, cập nhật nhãn `autoCurse` và `AUTO_LABELS`.
  - `tests/auto-behavior.test.ts`, `docs/auto.md`: cập nhật và bổ sung test kiểm chứng tự buff ngay ngoài vùng an toàn (không buff trong vùng an toàn), bùa hại lên người chơi địch, `autoMonster = false` bỏ qua quái/boss, và nhặt lướt qua trong bán kính `180` với `noWalk = true`.
- **Kiểm tra:** `node --import tsx --test tests/auto-behavior.test.ts tests/auto-passive-fx.test.ts tests/auto-server-target.test.ts tests/locked-attack.test.ts` (**63/63 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Cần restart server & reload client để nhận `pickupRange = 180`, phím tắt `F` và UI mới (dùng chung Web/Desktop/Mobile). Đã commit trên `main`, chưa push.

## 2026-11-23 · Bảng JSON trang bị Hoàng Kim theo phái & tuyến kỹ năng cho bot (`gold-loadouts.json`) (đã commit)

- **USER yêu cầu:** điều tra thực trạng mặc đồ Hoàng Kim của toàn bộ bot, sau đó tạo file JSON ánh xạ trực tiếp trang bị `gold` theo từng hệ phái và tuyến kỹ năng với thứ tự ưu tiên: (1) full bộ Hoàng Kim môn phái đúng tuyến kỹ năng đang theo, (2) lấp ô trống bằng đồ Hoàng Kim khác cùng phái không xung khắc vũ khí, (3) lấp nốt ô thiếu bằng đồ xanh ngũ hành; gắn Phi phong vừa đủ Tài phú kích hoạt, ngựa để `auto:horse`, Càn Khôn Giới Chỉ theo cờ `ring` của template bot (Cách A), và áp dụng lại cho toàn bộ bot `gold` hiện có.
- **Thay đổi:**
  - `packages/shared/src/bots/gold-loadouts.json`, `goldLoadouts.ts`, `index.ts`: thêm bảng cấu hình tường minh 12 phái × mọi tuyến kỹ năng (tách `byGender` Nam/Nữ cho Tiêu Dao, `mantle-3` cho 11 phái có bộ HK và `mantle-2` cho Hoa Sơn, `horse: "auto:horse"`, `"auto:green"` cho ô còn thiếu) cùng `BOT_GOLD_LOADOUTS` và `resolveBotGoldLoadout()`.
  - `apps/server/src/world/botSetup.ts`: thêm `buildBotGoldEquipment()`, `regearSimGold()`, `regearCharRecordGold()` đọc từ `gold-loadouts.json`, tự điều chỉnh tiềm năng `str`/`dex` nếu thiếu khi mặc lại đồ; cập nhật `applyBotSetup()` nhánh `gear === 'gold'` dùng trực tiếp `buildBotGoldEquipment()`.
  - `apps/server/src/dev/botAdmin.ts`: thêm endpoint `POST /api/dev/bots/regear-gold` mặc lại đồ chuẩn cho toàn bộ bot `gear === 'gold'` (online lẫn offline trong `db.json`, giữ nguyên ngựa, tiền, thuốc, hành trang) và đã chạy áp dụng cho **57/57 bot `gold`** đã vào game (**88 bot `pending`** sẽ tự nhận khi vào game lần đầu).
  - `tests/bot-gold-loadouts.test.ts`: kiểm chứng đủ 12 phái × mọi tuyến × giới tính, hợp lệ toàn bộ `itemId`, tương thích vũ khí với mọi chiêu đánh tuyến, đủ 10 ô + Phi phong kích hoạt ở `gq = 0`, đủ bộ chính `fullSuite` và đúng quy tắc cờ `ring`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `node --import tsx --test tests/bot-gold-loadouts.test.ts` (**2/2 pass**), `POST /api/dev/bots/regear-gold` (`updated: 57, pending: 88`), `git diff --check` đạt. Luật chạy ở `shared` + `server` nên dùng chung Web/Desktop/Mobile. Đã commit trên `main`, chưa push.

## 2026-11-23 · Binh Sĩ Hiệu Phù không tái sinh khi chết & tự đẩy khỏi Hậu doanh sau 20s (đã commit)

- **USER yêu cầu:**
  1. Binh sĩ triệu hồi từ Binh Sĩ Hiệu Phù bị đánh chết sẽ **không tái sinh** nữa; không giới hạn thời gian sống; vẫn rơi đồ và cộng điểm bình thường.
  2. Bot/người chơi đứng quá **20 giây** trong điểm tập trung Hậu doanh khi trận đang giao chiến sẽ tự động đẩy ra ngoài điểm đáp bên ngoài cổng (không đưa về điểm báo danh).
- **Thay đổi:**
  - `packages/shared/src/battle/tongkim.ts`: giảm `TK_CAMP_KICK_SEC` từ `180` xuống `20` giây.
  - `apps/server/src/world/entity.ts`, `apps/server/src/world/tongkim.ts`:
    - Thêm `Sim.tkSummoned?: boolean`, truyền `summoned = true` khi `useBattleItem` (`clarion`) gọi `spawnOneNpc`; trong `onTkKill` giữ nguyên cộng điểm & rơi đồ nhưng bỏ qua `npcRespawns.push` khi `target.tkSummoned === true`.
    - Thêm `pushOutOfCamp()` trong `TongKimManager` (đẩy ra điểm đáp cổng `tk-<camp>-out` hoặc `gateExit`, tránh rơi vào vùng an toàn Hậu doanh, bật `pk = 1`, `entry.inCamp = false`) và gọi trong `tickBattleWorld` khi ở Hậu doanh quá `20s` lúc đang giao chiến.
  - `tests/tong-kim.test.ts`: bổ sung 2 test kiểm chứng lính Hiệu Phù không tái sinh nhưng vẫn cộng điểm/rơi đồ, và đứng quá 20s trong Hậu doanh tự đẩy ra ngoài cổng.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `node --import tsx --test tests/tong-kim.test.ts` (**27/27 pass**), `git diff --check` đạt. Luật chạy phía server & shared nên dùng chung Web/Desktop/Mobile; cần restart server để nhận thay đổi mới. Đã commit trên `main`, chưa push.

## 2026-11-23 · Context Menu người chơi/bot (`Ctrl + chuột phải` / nhấn giữ Mobile): Mời tổ đội, Xem thông tin, Cừu sát 10s & Theo sau (đã commit)

- **USER yêu cầu:** triển khai menu ngữ cảnh kiểu VLTK cũ khi `Ctrl + chuột phải` vào người chơi/bot (nhấn giữ trên Mobile) gồm 4 mục: (1) Mời tổ đội, (2) Xem thông tin (tên, phái, cấp độ + 15 ô trang bị đang mặc), (3) Cừu sát (đếm ngược 10 giây, chặn trong chiến trường Tống Kim, bot bị cừu sát tự đánh trả), (4) Theo sau (bám theo trong cùng bản đồ).
- **Thay đổi:**
  - `packages/shared/src/{combat/rules.ts,protocol.ts,auto/AutoPlay.ts}`: thêm `ENMITY_COUNTDOWN_MS = 10_000`, `isEnmityActive()` tích hợp vào `canAttack()`, thêm gói `C2S.{inspect,enmity,follow}` và `S2C.inspect`; cho `AutoPlay` tự đánh trả đối thủ cừu sát đang active kể cả khi `autoPk = false`.
  - `apps/server/src/{net/schema.ts,net/MapRoom.ts,world/entity.ts,world/targeting.ts,world/commands.ts,world/players.ts,world/World.ts,world/systems/combat.ts}`: đồng bộ `Actor.{enmityTarget,enmityAt,followTarget}`; cài `C2S.inspect` trả đầy đủ hồ sơ & `equip`; cài `commandEnmity` (đếm ngược 10s, chặn trong Tống Kim / vùng an toàn / tân thủ / đồng đội, tự hủy khi chết hoặc rời map) và `commandFollow` (bám theo server-side không spam `C2S.move`, tự hủy khi di chuyển / ra chiêu / bày bán / mục tiêu rời map hoặc chết).
  - `tools/bots/runner/BotClient.ts`: truyền `enmityTarget`/`enmityAt` vào `canAttack()` để bot tự đánh trả khi bị cừu sát.
  - `apps/client/src/{state/actor.ts,state/inspect.ts,net/room.ts,game/ports.ts,game/WorldScene.ts,game/actors/ActorView.ts,ui/hud/Hud.ts,ui/hud/playerMenu.{ts,css},ui/windows/inspect.{ts,css}}`: mở `PlayerContextMenu` bằng `Ctrl + chuột phải` (Desktop/Web) hoặc nhấn giữ `500 ms` (Mobile), dựng cửa sổ `InspectWindow` chỉ đọc với 15 ô trang bị + tooltip, và hiển thị nhãn `⚔ Cừu sát (Xs)` / `⚔ Cừu sát` trên đầu nhân vật.
  - `tests/player-context-menu.test.ts`: kiểm chứng luật cừu sát 10s, chặn trong Tống Kim, bot/AutoPlay tự đánh trả khi `autoPk = false`, và theo sau server-side.
- **Kiểm tra:** `node --import tsx --test tests/player-context-menu.test.ts` (**4/4 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Cần restart server & reload client để nhận thay đổi mới. Đã commit trên `main`, chưa push.

## 2026-11-23 · Rải ngẫu nhiên vị trí tại Điểm báo danh 323 & Điểm tập trung Hậu doanh 2 phe Tống/Kim (đã commit)

- **USER yêu cầu:** khi bot/nhân vật trở về điểm báo danh Tống Kim (`323`) hoặc vào/hồi sinh tại điểm tập trung Hậu doanh 2 phe Tống/Kim thì đặt vị trí ngẫu nhiên để tránh đứng trùng khít lên nhau.
- **Thay đổi:**
  - `apps/server/src/world/tongkim.ts`: thêm `scatterTkPoint(center, 60, 240)` (tỉ lệ iso Y = 0.5), `safeCampSpawn()` (snap `nearestWalkable` và kiểm tra nằm gọn trong `isInTkSafeCamp`) và `signupPoint()` áp dụng cho cả bot lẫn người chơi ở `onEnterBattleMap`, `useBattlePortal` (về Hậu doanh), hồi sinh `tkRespawnAt`, `evacuateAll`, và `leave`.
  - `apps/server/src/world/trainingReturn.ts`: `resolveSavedTrainingReturn()` bỏ qua lỗi `'Chỉ trở lại bãi luyện công từ trong thành.'` khi đang ở map `Country` (`return {}`) và không khóa `point.mapId` cho bot `mode === 'village'`.
  - `apps/server/src/net/MapRoom.ts`: rải ngẫu nhiên + snap `nearestWalkable` khi dịch chuyển (`C2S.teleport`) vào Điểm báo danh `323`.
  - `tests/tong-kim.test.ts`: bổ sung test kiểm chứng `scatterTkPoint` tạo nhiều tọa độ phân tán hợp lệ quanh tâm trong bán kính `60..240 px`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `node --import tsx --test tests/tong-kim.test.ts` (**29/29 pass**), `git diff --check` đạt. Cần restart server để áp dụng (dùng chung Web/Desktop/Mobile). Đã commit trên `main`, chưa push.

## 2026-11-23 · Bảo vệ Nguyên Soái khi mất ≥ 20% HP (30% quân + Nga Mi buff #93) & Cân bằng xuất trận 2 phe Tống/Kim (đã commit)

- **USER yêu cầu:** khi Nguyên Soái bị đánh mất ≥ 20% máu thì cắt cử 30% quân về bảo vệ và điều Nga Mi về buff máu cho Nguyên Soái; đồng thời cân bằng để phe Tống không luôn tổ chức tấn công trước phe Kim.
- **Thay đổi:**
  - `tools/bots/runner/TkTactics.ts`:
    - Sửa `isMarshalRusherSlot(botIndex)` sang `Math.floor(Math.abs(botIndex) / 2) % 10 < 7` và thêm `isMarshalDefenseReserve(botIndex)` (`< 3`) để cả phe Tống (chẵn) lẫn phe Kim (lẻ) đều cân bằng tuyệt đối **70/70** và **30/30**.
    - Thêm `reportOwnMarshalHp()`, `MARSHAL_HURT_THRESHOLD = 0.8` và trạng thái `support_hurt_marshal` trong `resolveMarshalEndgame()`: khi Nguyên Soái phe mình còn `≤ 80%` HP, cắt cử đúng **30%** quân thường + **toàn bộ Nga Mi (`emei`)** về bảo vệ & buff máu cho Nguyên Soái.
  - `tools/bots/runner/TongKimBehavior.ts`:
    - Cân bằng xuất trận 2 phe: gửi trực tiếp `C2S.tkAction { op: 'exitGate' }` ngay khi hết `gateWaitSec` thay vì chạy bộ qua quãng đường portal lệch nhau giữa 2 hậu doanh.
    - Bổ sung `tryHealOwnMarshal()`: bot Nga Mi chạy về áp sát Nguyên Soái nhà (`≤ 380 px`) và chủ động cast **Từ Hàng Phổ Độ (`#93` / `#1234`)** hồi máu cho Nguyên Soái.
  - `tests/tong-kim.test.ts`: bổ sung test kiểm chứng cân bằng 70/70 & 30/30 giữa 2 phe, kích hoạt `support_hurt_marshal` khi Nguyên Soái còn ≤ 80% HP, và bot Nga Mi chạy về cast `#93` lên Nguyên Soái.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `node --import tsx --test tests/tong-kim.test.ts` (**28/28 pass**), `git diff --check` đạt. Chỉ sửa `tools/bots/`, `bots:ui` tự nạp lại. Đã commit trên `main`, chưa push.

## 2026-11-23 · Nâng cấp công thành Nguyên Soái theo Đợt (Wave) + Đội trưởng + 3 tiểu đội + Bọc sườn đổi cánh (đã commit)

- **USER yêu cầu:** nâng cấp giai đoạn phe mất Nguyên Soái công thành cho toàn bộ các chiến thuật mới (`flank`/`tactical`/`defend`/`random`, giữ nguyên `charge`) để khắc phục việc bot lao lẻ nạp mạng.
- **Thay đổi:**
  - `tools/bots/runner/TkTactics.ts`: thêm `assignSiegeRole()` (3 tiểu đội `breacher` / `slayer` / `support`), vòng đời **Đợt công thành (Wave)** lặp lại trên `TkCampDirector` (`rallying` → `marching`, tự reset gom đợt mới sau `>= 12s` khi đợt cũ tan vỡ), luân phiên cánh bọc sườn Trái (`1`) / Phải (`2`) theo từng đợt, và `getSiegeWave()` tự bầu Đội trưởng ưu tiên `breacher`.
  - `tools/bots/runner/TongKimBehavior.ts`:
    - `rally_for_rush`: bật sẵn buff (Chiến Cổ, Lệnh Bài, Phi Tốc/Hoàn) ngay tại điểm tập kết, giữ lại Lệnh Bẫy & Binh Sĩ Hiệu Phù để bung khi giao tranh.
    - `rush_enemy_marshal`: hành quân bám Đội trưởng (`MARSHAL_SQUAD_COHESION_RADIUS = 320 px`) theo cánh bọc sườn của Wave cho tới khi Đội trưởng áp sát `<= 720 px` quanh Nguyên Soái địch rồi mới ập vào đồng loạt; `breacher` chủ động đánh & khống chế địch chắn đường, `slayer` ưu tiên Nguyên Soái địch và chỉ tự vệ khi địch áp sát `<= 160 px`, `support` (Nga Mi) bám cụm đồng đội.
  - `tests/tong-kim.test.ts`: mở rộng test kiểm chứng Đợt 1 (Cánh Trái, bầu Đội trưởng `breacher`), hành vi 3 tiểu đội + bám Đội trưởng của `slayer`, và tự động gom Đợt 2 đổi sang Cánh Phải khi Đợt 1 bị đánh tan.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `node --import tsx --test tests/tong-kim.test.ts` (**27/27 pass**), `git diff --check` đạt. Chỉ sửa `tools/bots`, `bots:ui` tự nạp lại. Đã commit trên `main`, chưa push.

## 2026-11-23 · Chiến lược chế độ Nguyên Soái, Binh Sĩ Hiệu Phù 70/20/10, 5 Lệnh Bẫy Ngũ Hành cấp 20 & Chế độ Tàng hình kiểm thử (đã commit)

- **USER yêu cầu:**
  1. Chiến lược chế độ Nguyên Soái: khi 1 bên hạ Nguyên Soái địch, bên còn Nguyên Soái tập trung dồn về bảo vệ Nguyên Soái phe mình; bên mất Nguyên Soái dồn **70%** quân bỏ qua bot địch, lao thẳng về doanh trại địch để cố giết Nguyên Soái địch.
  2. **Binh Sĩ Hiệu Phù** triệu hồi ngẫu nhiên: **70% Binh sĩ (`soldier`), 20% Hiệu úy (`captain`), 10% Thống lĩnh (`commander`)**.
  3. Thêm nút bật/tắt **Tàng hình kiểm thử** trong Dialog `` ` `` giúp không bị quái, boss, bot, người chơi khác phát hiện và hiển thị làm mờ 40% (`alpha = 0.6`) cho bản thân để kiểm tra tính năng app.
- **Thay đổi:**
  - `packages/shared/src/battle/tongkim.ts`, `packages/shared/src/protocol.ts`: thêm `rollClarionNpcRole()` (70/20/10), `TkActionMsg.op = 'devStealth'` và `TkStateMsg.me.stealth`.
  - `apps/server/src/world/tongkim.ts`, `apps/server/src/net/{schema.ts,MapRoom.ts}`, `apps/server/src/world/{targeting.ts,World.ts,systems/combat.ts}`:
    - Chế độ Nguyên Soái (`mode === 1`): hạ 1 Nguyên Soái không dừng trận ngay mà tiếp tục tới hết giờ; khi hết giờ ưu tiên phe còn Nguyên Soái thắng, nếu tình trạng 2 Soái giống nhau mới so tổng điểm.
    - `Binh Sĩ Hiệu Phù` dùng `rollClarionNpcRole()` triệu hồi ngẫu nhiên 70% Binh sĩ / 20% Hiệu úy / 10% Thống lĩnh.
    - Thêm `Actor.stealth` (lưu theo `charId` trong `TongKimManager.devStealthChars` để giữ qua chuyển map), chặn hoàn toàn target/hit/sát thương trong `isHidden()` / `World.hostile()` / `applyHit()`.
  - `tools/bots/runner/{TkTactics.ts,TongKimBehavior.ts,BotClient.ts}`: thêm `TkCampDirector.resolveMarshalEndgame()` — phe đang thắng chờ **30 giây** (`MARSHAL_DEFEND_DELAY_MS`) sau khi hạ Soái địch mới dồn toàn lực về bảo vệ Soái nhà (`defend_marshal`); phe mất Soái gom nhóm **70%** tập trung đủ **100%** tại điểm Nguyên Soái phe mình vừa chết (`rally_for_rush`, bán kính `450 px`, timeout an toàn `45s`) rồi mới đồng loạt lao thẳng về `enemy.marshal` bỏ qua bot địch (`rush_enemy_marshal`); ẩn mọi actor `stealth` khỏi `BotClient.actors()` và `TongKimBehavior`.
  - `apps/client/src/{state/actor.ts,game/WorldScene.ts,game/actors/ActorView.ts,ui/hud/tongkim.ts}`: thêm nút `Tàng hình: Đang bật / Tắt` trong Dialog `` ` `` (khi `devTools` bật, dùng chung Web/Desktop/Mobile), hiển thị mờ 40% (`alpha = 0.6`) cho bản thân và ẩn hoàn toàn với mọi người chơi khác.
  - `packages/shared/src/items/tongkim-items.ts`, `packages/shared/src/skills/common/skill-overrides.ts`, `packages/shared/src/skills/engine/SkillEngine.ts`, `apps/server/src/dev/botAdmin.ts`:
    - Thêm **5 Lệnh Bẫy Ngũ Hành cấp 20** (`tk-trap-phys` `#343`, `tk-trap-poison` `#303`, `tk-trap-cold` `#345`, `tk-trap-fire` `#347`, `tk-trap-light` `#349`) vào Quân Nhu Quan (`29` vật phẩm) & bảng rơi Tống Kim; tăng sát thương bẫy cấp 20 trong `skill-overrides.ts` lên `1.500–1.600` (Độc `160/nhịp`), bật co giật `doHurt: 100` cho **Xuyên Tâm Thích (`#343/#344`)**, xuyên kháng `35%–50%`; đặt bẫy qua `SkillEngine.castByItem()` ở cấp 20; bot tự đặt bẫy khi giao tranh ngoài doanh trại.
    - Bổ sung thưởng vật phẩm kết thúc trận cho mỗi bot trong `TongKimManager.grantEndRewards`: mặc định **50× Phi Tốc Hoàn** (`tk-pill-190`) + **50× 1 món ngẫu nhiên** trong `TK_BOT_REWARD_POOL` (Chiến Cổ, Lệnh Bài, Hoàn Vật lý / Băng / Độc / Hỏa / Lôi, và 5 Lệnh Bẫy).
    - Thêm `POST /api/dev/bots/grant-items` và đã cấp ngay **50× Chiến Cổ + 50× Lệnh Bài** cho **200/200 bot** trong `apps/server/data/db.json` (0 bot đầy túi).
  - `apps/server/src/world/ai/monster.ts`: tắt reset đầy máu khi `returning` riêng cho **Nguyên Soái Tống Kim** (`sim.tkRole !== 'marshal'`); giữ nguyên hành vi reset máu cho mọi quái/boss/NPC khác.
  - `tests/tong-kim.test.ts`: cập nhật test luật kết thúc Nguyên Soái và bổ sung test mới kiểm chứng chiến lược Nguyên Soái (tập kết 100% + 70% tổng lực bỏ qua bot + phe thắng trễ 30s), Binh Sĩ Hiệu Phù 70/20/10, chế độ Tàng hình kiểm thử `devStealth`, Nguyên Soái không reset đầy máu khi quay về `home`, 5 Lệnh Bẫy Ngũ Hành cấp 20 khắc hệ lớn và thưởng bot 50× Phi Tốc + ngẫu nhiên.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run test:effects` (**23/23 pass**), `node --import tsx --test tests/tong-kim.test.ts` (**25/25 pass**), `npm run build` & `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-11-22 · Chiến thuật Bot Tống Kim (5 chế độ + Đổi chiến thuật nóng + `bots:ui` tự watch) (đã commit)

- **USER yêu cầu:** giữ nguyên cách đánh Tống Kim cũ (`charge`), bổ sung các chiến thuật mới thông minh hơn (tách 3 cánh đa-map, điều phối phe, cứu Soái, kiting, khắc hệ…) và cho phép chọn/đổi chiến thuật trực tiếp trong `tools/bots` mà không đụng `apps/server` hay `apps/client`.
- **Thay đổi:**
  - `packages/shared/src/bots/index.ts`: thêm `BOT_TONGKIM_TACTIC_IDS`, `BotTongKimTactic`, `BOT_TONGKIM_TACTICS` (`charge` · `flank` · `tactical` · `defend` · `random`), trường `BotTongKimConfig.tactic` (mặc định `'charge'`) và chuẩn hóa trong `normalizeBotScenario`.
  - `tools/bots/runner/TkTactics.ts` *(mới)*: tách 3 mũi tiến công đa-map (`buildTacticalLanes` đọc `frontlines`/`npcSpawns` hoặc vòng cung 22% trục), bảng điều phối phe trong bộ nhớ `TkCampDirector` (cân bằng lane, gom tốp regroup, cảnh báo cứu Nguyên Soái, focus fire, random theo phe), `assignTkRole`, `scoreTargetUtility` (máu thấp + ngũ hành `ELEMENT_COUNTERS` + focus fire + cứu Soái) và `computeKitePoint`.
  - `tools/bots/runner/TongKimBehavior.ts`: giữ nguyên 100% đường đi cũ cho `charge`, tích hợp `flank`/`tactical`/`defend`/`random` và `setLiveTactic(tactic, camp?)` để đổi chiến thuật nóng mà vẫn giữ nhịp gửi lệnh dưới ngưỡng `30 msg/s`.
  - `tools/bots/{RunManager.ts,run.ts,server.ts,ui/BotPanel.ts,ui/botPanel.css,README.md}`: thêm `POST /api/runner/tactic` + IPC `tk-tactic` cho phép đổi chiến thuật nóng chung hoặc riêng phe Tống/Kim ngay trên `localhost:4568`, thêm select `Chiến thuật mặc định` trong cấu hình kịch bản Tống Kim, khung `Chiến thuật Tống Kim đang chạy` (nút `.bp-main`, chỉ hiện khi có bot Tống Kim chạy), và danh sách mô tả đầy đủ 5 chiến thuật (`.bp-tactic-list`) tự highlight mục đang chọn ở cả hai nơi. Không sửa `apps/server/` hay `apps/client/`.
  - `tools/bots/{dev.ts,server.ts,README.md}`, `package.json`: bổ sung watcher `tools/bots/dev.ts` (theo chuẩn `tools/map-manager/dev.ts`, chỉ watch `tools/bots`, `packages/shared/src/bots`, `packages/shared/src/battle`, bỏ qua `data/` và mã game) kèm `/__tool-version` & `/__tool-reload.js` để `npm run bots:ui` tự khởi động lại và tự reload tab trình duyệt khi mã công cụ bot thay đổi.
  - `tests/tong-kim.test.ts`: bổ sung 2 test kiểm chứng chuẩn hóa `tactic`, tách 3 cánh đa-map (`329`/`384`/`868`), `RunManager.setTkTactic`, hành vi `tactical` (khắc hệ + máu thấp, kiting, cứu Soái), `defend`, đổi nóng `setLiveTactic` và đảm bảo không vượt `30 msg/s`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `node --import tsx --test tests/tong-kim.test.ts` (**21/21 pass**), bundle `tools/bots/ui/main.ts` thành công, smoke test `tools/bots/dev.ts` (`/__tool-version` & `/__tool-reload.js`) đạt, `git diff --check` đạt. Đã commit trên `main`, chưa push.

## 2026-11-22 · Fix Bot chạy cổng đa-map, mở đặt/xóa NPC trên Chiến trường & Tự động rải quân 2 phe Tống Kim (đã commit `e567787`)

- **USER yêu cầu:** (1) sửa bot tự chạy đúng cổng ra/vào trên mọi chiến trường Tống Kim; (2) mở quyền thêm, kéo thả di chuyển, chỉnh và xóa NPC trên map Chiến trường (`Battlefield`); (3) thêm tự động rải quân riêng cho 2 phe Tống/Kim trong tab Tống Kim (`K`) và khóa đặt quái thường (`M`) trên Chiến trường.
- **Thay đổi:**
  - `tools/bots/runner/TongKimBehavior.ts`: thay hardcode `OUTGOING_PORTAL`/`BACK_PORTAL` map `378` bằng `outgoingPortalFor(mapId, camp)` & `backPortalFor(mapId, camp)` đọc trực tiếp từ `MAPS[mapId].portals` (`tk-<camp>-out` / `tk-<camp>-back`, fallback `exitGate` nếu chưa đặt portal).
  - `tools/map-manager/{ConfigStore.ts,server.ts,ui/main.ts}`: mở `npcEditable` cho `['City', 'Capital', 'Battlefield']`, thêm 4 template NPC Tống Kim (Mộ Binh Quan, Quân Nhu Quan, Đặc thám, Cổng xuất trận); giữ Pen vùng an toàn thành thị chỉ cho `City`/`Capital`; khóa tab Quái/Boss Xanh (`M`) trên map `Battlefield`.
  - `tools/map-manager/ui/{TkEditor.ts,index.html}`: thêm nút **Tự động rải quân 2 phe (Tống / Kim)** tự rải `general`/`deputy`/`commander`/`captain`/`soldier` + 6 điểm `frontlines` cho cả 2 phe theo trục `gateExit` và lưới walkable ngoài vùng an toàn hậu doanh; tách `hitTest` khi đang chọn tool `npc`/`frontline` để không bị điểm khác cướp click.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `node --import tsx --test tests/tong-kim.test.ts` (**19/19 pass**), `npm run test:map-manager` (**11/11 pass**), `git diff --check` đạt. Chưa commit/push.

## 2026-11-22 · Dialog Tống Kim: Lưới chọn chiến trường có ảnh preview & Không tự mở khi vào báo danh (đã commit `7d53148`)

- **USER yêu cầu:** commit code trước đó (`beb81c9`); sửa lỗi không select được chiến trường trong Dialog Tống Kim, đổi sang hiển thị ảnh preview + tên chiến trường theo lưới 2 cột mỗi hàng ở trên, 2 nút `Mở Nguyên Soái (Test)` / `Mở Cừu Sát (Test)` ở hàng cuối, và không tự động mở dialog khi vào điểm báo danh `323` (chỉ mở khi ấn `` ` `` hoặc nút Tống Kim).
- **Thay đổi:**
  - `apps/client/src/ui/hud/tongkim.ts`, `tongkim.css`:
    - Nguyên nhân lỗi `<select>`: `tkState` broadcast mỗi 1 giây làm `render()` gán lại `innerHTML` nên popup `<select>` bị hủy khỏi DOM ngay khi mở. Đã thay bằng lưới thẻ `.tk-map-grid` (2 cột/hàng) hiển thị ảnh `thumb.webp` (fallback `minimap.webp`) + tên chiến trường, kèm cache `lastBoardHtml` để không re-render khi nội dung không đổi.
    - Đặt 2 nút `Mở Nguyên Soái (Test)` / `Mở Cừu Sát (Test)` ở `.tk-actions` hàng cuối bên dưới lưới chiến trường.
    - Đặt `this.panelOpen = false` trong `bind()` để không tự mở dialog khi vào map báo danh `323`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run build` & `git diff --check` đạt. Cần reload client để nhận UI mới. Chưa commit/push.

## 2026-11-22 · Đa-map Tống Kim: Chọn map trong Dialog & Trình cấu hình Tống Kim trên Map Manager (đã commit `beb81c9`)

- **USER yêu cầu:** cho phép custom nhiều map Tống Kim khác nhau (điểm tập trung doanh trại Tống/Kim, điểm nhảy từ doanh trại ra ngoài, điểm nhảy từ ngoài vào điểm tập trung, Nguyên Soái, tiền tuyến, lính) ngay trên Map Manager, và chọn map trong Dialog Tống Kim để bấm bắt đầu test là chơi được.
- **Thay đổi:**
  - `packages/shared/src/battle/tk-maps.json`, `tongkim.ts`, `protocol.ts`: tách cấu hình chiến trường khỏi hardcode map `378` thành `TK_MAPS` đọc từ `tk-maps.json`; thêm `validateTkBattleMap`, `applyTkMaps`, `isTkBattleMap`, `tkBattleMapOptions`; mở rộng `TkActionMsg.battleMapId` & `TkStateMsg.{battleMapId, availableMaps}`. Cho phép portal nội bộ Tống Kim (`tk-*` cùng map) trong `packages/shared/src/maps/portals.ts`.
  - `apps/server/src/world/tongkim.ts`, `index.ts`, `World.ts`, `systems/portals.ts`, `inventory.ts`, `mapRegistry.ts`, `MapRoom.ts`: động hóa `TongKimManager.battleMapId` theo trận đang mở thay cho `TK_BATTLE_MAP_ID` cứng.
  - `apps/client/src/ui/hud/tongkim.ts`, `tongkim.css`, `game/WorldScene.ts`: thêm dropdown chọn map Tống Kim ngay cạnh nút `Mở Nguyên Soái (Test)` / `Mở Cừu Sát (Test)` khi `devTools` bật; phát playlist nhạc Tống Kim cho mọi map trong `TK_MAPS`.
  - `tools/bots/runner/TongKimBehavior.ts`: hỗ trợ đa-map, tự sinh 3 mũi tiến công từ `gateExit` tới `marshal` địch cho các map custom mới.
  - `tools/map-manager/{TkMapStore.ts,PortalStore.ts,DisabledMapStore.ts,NavOverrideStore.ts,server.ts,ui/{TkEditor.ts,NavEditor.ts,index.html,main.ts,main.css}}`: thêm tab **Tống Kim (`K`)**; bổ sung bộ lọc **Loại bản đồ** (tách riêng **Đơn đấu**); thêm công cụ **Sửa vùng chặn (`N`)** (cọ tẩy/vẽ ô `32×16`, lưu vào `packages/shared/src/maps/nav-overrides.json` không bị mất khi `gen:maps`) và nút **Tắt/Bật map** (lưu vào `packages/shared/src/maps/disabled-maps.json`, trừ Biện Kinh `37`).
  - `packages/shared/src/maps/{index.ts,disabled-maps.json,nav-overrides.json}`, `apps/server/src/{mapRegistry.ts,world/trainingReturn.ts,net/MapRoom.ts}`: áp `nav-overrides.json` và `disabled-maps.json` dùng chung; khi map bị tắt thì ẩn khỏi danh sách map người chơi, tự chuyển người đang ở map đó về Biện Kinh (`37`) và xóa `trainingReturn` trỏ vào map bị tắt.
  - `tests/tong-kim.test.ts`: bổ sung test đa-map `TK_MAPS`/`TongKimManager` và `TkMapStore`/`PortalStore.replaceTkPortals`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `node --import tsx --test tests/tong-kim.test.ts` (**19/19 pass**), `npm run test:map-manager` (**9/9 pass**), `npm run test:map-portals` (**3/3 pass**), `npm run build` & `git diff --check` đạt. Chưa kiểm tra tương tác UI Map Manager trực tiếp bằng trình duyệt thật lượt này. Cần restart server & reload client (và restart `npm run map:manager` nếu đang mở) để nhận thay đổi. Chưa commit/push.

## 2026-11-22 · Bổ sung option Ngựa 150 ngẫu nhiên & Ngũ Hoa Ngọc Lộ Hoàn max 60 lọ vào Lệnh bài (đã commit)

- **USER yêu cầu:** trong Lệnh bài, bổ sung thêm option: (1) mua ngựa 150 — random 1 con trong Bôn Tiêu, Phiên Vũ, Dương Sa; (2) mua Ngũ Hoa Ngọc Lộ Hoàn max ×60 lọ.
- **Thay đổi:**
  - `packages/shared/src/items/token.ts`: mở rộng `TokenOp` thêm `'horse150' | 'potionMax'`, thêm `TOKEN.horsePool = ['horse-60', 'horse-70', 'horse-260']` (Bôn Tiêu, Phiên Vũ, Dương Sa), `TOKEN.potionId = 'potion-2-5'`, `TOKEN.potionMax = 60`.
  - `apps/server/src/world/token.ts`: xử lý `horse150` (random 1 trong 3 ngựa, kiểm tra chỗ trống `2×3` trong hành trang) và `potionMax` (dùng `roomFor` để nạp tối đa tới trần `MAX_BAG_POTIONS = 60` bình thuốc trong hành trang, tự gộp/tách stack 50 + 10).
  - `apps/client/src/ui/windows/token.ts`: thêm 2 nút tương ứng trong menu Lệnh bài.
  - `tests/token.test.ts`: bổ sung test cho `horse150` và `potionMax`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `node --import tsx --test tests/token.test.ts` (**4/4 pass**), `npm run build` & `git diff --check` đạt. Cần restart server & reload client để nhận thay đổi mới (dùng chung Web/Desktop/Mobile). Chưa commit/push.

## 2026-11-22 · Tặng 100 vạn cho toàn bộ bot & Thưởng kết thúc Tống Kim cho bot (đã commit)

- **USER yêu cầu:** tặng cho toàn bộ bot 100 vạn (`1.000.000` lượng); mỗi trận Tống Kim đánh xong thưởng cho mỗi bot `200 vạn` (`2.000.000` lượng) và `50.000.000` EXP, nhân hệ số theo thứ hạng: Top 10 `×2`, Top 5 `×3`, Top 3 `×3.5`, Top 1 `×5`.
- **Thay đổi:**
  - `packages/shared/src/battle/tongkim.ts`: thêm `TK_POINTS.botBaseMoney = 2_000_000`, `TK_POINTS.botBaseExp = 50_000_000` và hàm `tkBotRewardMultiplier(rankPos, points)` (`×5` / `×3.5` / `×3` / `×2` / `×1`).
  - `apps/server/src/world/tongkim.ts`: trong `grantEndRewards`, bổ sung phần thưởng kết thúc trận cho toàn bộ bot tham gia `this.entries` (cộng `moneyReward` qua `addMoney` + `gainExp` + `w.hooks.inventory` khi online, fallback cập nhật `db.updateCharacter` khi offline).
  - `apps/server/src/dev/botAdmin.ts`: thêm endpoint `POST /api/dev/bots/grant-money` cộng bạc cho toàn bộ bot (online qua `LIVE_WORLDS`, `pending` qua `setup.money`, và offline qua `char.money`), gọi `db.flush()`. Đã chạy cấp `+1.000.000` lượng cho **200/200 bot** (44 bot đang online).
  - `tests/tong-kim.test.ts`: bổ sung test kiểm chứng `TK_POINTS.botBaseMoney`/`botBaseExp` và `tkBotRewardMultiplier`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `node --import tsx --test tests/tong-kim.test.ts` (**17/17 pass**), `git diff --check` đạt; đã xác minh trên `apps/server/data/db.json` toàn bộ bot tại map `323` hiện có tối thiểu `964.050` lượng (sau khi tự mua thuốc). Đã commit trên `main`, chưa push.

## 2026-11-22 · Cập nhật Tooltip hover đầy đủ cho toàn bộ 10 chiêu 120 Thập Đại Phái (đã commit)

- **USER yêu cầu:** cập nhật phần chỉ số/mô tả động trên tooltip hover (`describeSkill`) cho chuẩn xác với cơ chế thực tế của cả 10 chiêu 120, giữ nguyên toàn bộ khung chuẩn (cấp hiện thời, nội lực tiêu hao, giới hạn, Đẳng cấp kế tiếp, ghi chú cuối).
- **Thay đổi:**
  - `packages/shared/src/skills/core/describe.ts`: sửa `describeAttr()` hiển thị chuẩn cho `ignoreskill_p`, `lifereplenish_p`, `autoreplyskill` (fix lỗi `128%`, hiển thị đúng `100%` + giãn cách `5.2 giây`), `autoattackskill` (`711→719`, `714→720` kèm đầy đủ chỉ số tầng 2), `autodeathskill` (`715`), `autorescueskill` (`717→721+722`), `skill_appendskill` (`712` liệt kê đủ 5 aura + quy tắc cấp thấp nhất), `hide` (`713`, ẩn dòng CD trên ngựa do `noHorse`), `skill_param1_v` (`710` Blink `520`), `randmove` (`723` kèm bán kính `EFFECTS.randMove.maxRadius`), và `716`/`738` (tỉ lệ giải đồng đội, giải & miễn dịch bản thân).
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `tests/skill-120-*.test.ts` + `tests/xiaoyao.test.ts` (**21/21 pass**), `npm run test:effects` (**23/23 pass**), `npm run build` & `git diff --check` đạt. Dùng chung Web/Desktop/Mobile; cần reload client (build lại nếu chạy bản production). Chưa commit/push.

## 2026-11-22 · Hoàn thiện 2 phái cuối Skill 120: Võ Đang (`716`/`738`) & Côn Lôn (`717`/`721`/`722`) — Đủ 10/10 Thập Đại Phái (đã commit)

- **USER yêu cầu:** áp dụng nốt các phái còn lại trong bảng skill 120 Thập Đại Phái (Võ Đang & Côn Lôn).
- **Thay đổi:**
  - `packages/shared/src/skills/common/skill-overrides.ts`: đồng bộ theo `volam-3005` cho Võ Đang `716`/`738` (CD `35s→10s`, `missle_missrate` `90%→0%` đồng đội / `85%→0%` bản thân) và Côn Lôn `717`/`721` (`autorescueskill` `15%→70%` CD `20s`, `staticmagicshield_p` `1800→50000` trong `1s→5s`).
  - `packages/shared/src/skills/engine/SkillEngine.ts`: đổi ngưỡng kích hoạt `rescue` (Côn Lôn `717`) từ `HP < 30%` sang `HP < 25%`; cho phép cast skill giải trạng thái (`ignorenegativestate_p`) ngay cả khi đang bị `randmove`.
  - `apps/server/src/world/{systems/status,systems/effects,systems/combat,commands,players}.ts`: thêm `clearNegativeStates()` xóa sạch debuff & khống chế (`stun`, `slow`, `poison`, `randmove`) khi nhận `716`/`738`, và chặn toàn bộ debuff/khống chế mới khi có miễn dịch `ignorenegativestate_p >= 100` (thứ tự chuẩn JX1: miễn dịch → bỏ qua bùa → phản bùa).
  - `docs/skill-120-status.md`, `tests/skill-120-wudang-kunlun.test.ts`: cập nhật **10/10 phái `RESOLVED`** và bổ sung test cho Võ Đang & Côn Lôn.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), 4 bộ test skill 120 (**11/11 pass**), `npm run test:effects` (**23/23 pass**), `npm run build` & `git diff --check` đạt. Dùng chung Web/Desktop/Mobile; cần restart server & reload client. Chưa commit/push.

## 2026-11-22 · Triển khai Skill 120 Thiếu Lâm (`709`), Thiên Vương (`708`), Cái Bang (`714`/`720`), Đường Môn (`710`), Nga Mi (`712`), Ngũ Độc (`711`/`719`) & Ngũ Độc Kỳ Kinh (`75`) (đã commit)

- **USER yêu cầu:** triển khai skill 120 Đường Môn, Nga Mi, Ngũ Độc, Thiếu Lâm, Thiên Vương, Cái Bang; chỉnh Ngũ Độc Kỳ Kinh (`#75`) đạt `attackspeed_v = 20%` & `castspeed_v = 20%` ở cấp 30+.
- **Thay đổi:**
  - `packages/shared/src/skills/common/skill-overrides.ts`: đồng bộ theo `volam-3005` cho `708` (`lifereplenish_p`, `ignoreskill_p`), `709` (`returnskill_p` `5%→80%`, `autoreplyskill` Sư Tử Hống 100% khi hết CD `10s→4s`), `710` (`skill_param1_v` `120→520`, CD `15s→3s` / `15s→5s`), `711` (`autoattackskill` `1%→30%`, CD `10s`), `712` (`radius: 320`), `714`/`720` (`autoattackskill` `1%→10%`, debuff `720` đủ 6 dòng gồm `fastwalkrun_p` `-9%→-50%`), và `#75` Ngũ Độc Kỳ Kinh (`attackspeed_v` & `castspeed_v` `+20%` ở lv30+).
  - `packages/shared/src/skills/engine/SkillEngine.ts`: giới hạn cấp 5 aura con `[86, 89, 92, 282, 332]` của Nga Mi `712` theo `min(cấp đã học 5 chiêu con, trần cấp 712)`.
  - `apps/server/src/world/systems/status.ts`: xử lý `ignoreskill_p` (Thiên Vương `708`) và `returnskill_p` (Thiếu Lâm `709`, chống phản kép) khi nhận bùa hại từ đối phương.
  - `apps/server/src/world/systems/combat.ts`, `potions.ts`, `players.ts`: xử lý `poison2decmana_p` (Ngũ Độc `719` trừ nội lực theo `%` độc sát DoT), `poisondamagereturn_p` (Thiếu Lâm `709` phản `%` độc sát DoT), và `lifereplenish_p` (Thiên Vương `708` tăng `%` hồi máu từ thuốc, regen & trị thương).
  - `packages/shared/src/formulas/effects/tuning.ts`, `apps/server/src/world/{entity,systems/status,systems/movement}.ts`: thêm `EFFECTS.randMove = { intervalMs: 333, maxRadius: 50 }` và lưu `randMoveOrigin` để nhân vật/quái bị hoảng loạn chỉ chạy loạn trong bán kính `50 px` quanh chỗ đứng ban đầu.
  - `docs/skill-120-status.md`, `tests/skill-120-tangmen-emei-wudu.test.ts`, `tests/skill-120-shaolin-tianwang-gaibang.test.ts`: cập nhật 8/10 phái sang `RESOLVED` và bổ sung test kiểm chứng.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), 3 file test skill 120 (**9/9 pass**), `npm run test:effects` (**23/23 pass**), `npm run build` & `git diff --check` đạt. Dùng chung Web/Desktop/Mobile; cần restart server & reload client. Chưa commit/push.

## 2026-11-22 · Bảng thống kê Skill 120 Thập Đại Phái & Fix Thúy Yên (`713`), Thiên Nhẫn (`715`/`723`), Cooldown Client (đã commit)

- **USER yêu cầu:** ghi lại bảng thống kê trạng thái skill 120 Thập Đại Phái, áp dụng fix cho Thúy Yên (Ngự Tuyết Ẩn `713`: tàng hình, không chịu sát thương, vô hình trong mắt quái/boss/đối thủ) và Thiên Nhẫn (Ma Âm Phệ Phách `715` → `723`: hoảng loạn áp dụng cả người lẫn quái/boss, kích hoạt khi chết), cùng cooldown Client, và đánh dấu trạng thái `RESOLVED` để kiểm tra.
- **Thay đổi:**
  - `docs/skill-120-status.md`: lập bảng thống kê tiến độ 10 skill 120 Thập Đại Phái, đánh dấu `RESOLVED (chờ kiểm tra)` cho Cooldown Client, Thúy Yên (`713`) và Thiên Nhẫn (`715` → `723`).
  - `packages/shared/src/skills/common/skill-overrides.ts`: đồng bộ thông số theo `volam-3005` cho `713` (`hide` `5s→15s`, `fastwalkrun_p` `+1%→+30%`, CD `60s→35s` lv20 / `30s` lv30) và `715` (CD `45s→15s` lv20).
  - `packages/shared/src/skills/engine/SkillEngine.ts`: cho phép `autodeathskill` kích hoạt trên skill không phải `Passive` (`715`), xử lý `missle_missrate`, bỏ gắn buff rỗng 30s trên caster khi `SkillStyle.State` không có `stateAttrs`, cấm cast khi đang `randmove`, và tự phá `hide` khi ra chiêu tấn công/debuff.
  - `apps/server/src/world/{entity,targeting,World,commands,players,ai/monster,systems/combat,systems/movement,systems/status}.ts`:
    - `hide`: `attackable()` & `EnginePort.hostile()` chặn target/hit từ quái/boss/đối thủ (quái & boss mất target ngay); `applyHit()` chặn toàn bộ sát thương khi đang `hide`; `allowDeadAttacker` trên `hostile()` để `autodeathskill` của Thiên Nhẫn trúng kẻ địch sau khi chết.
    - `randmove`: cấm `commandMove` / `commandCast` / `castNow`, hủy lệnh đang chờ khi trúng debuff, và tự chạy ngẫu nhiên (`updateConfusedMove`, đổi hướng mỗi `333ms` trong vùng walkable) cho **cả người chơi lẫn quái & boss**.
  - `apps/client/src/{state/skillbar,game/actors/PaperDoll,game/actors/ActorView,game/WorldScene}.ts`: đồng bộ cooldown Client theo `skill_mintimepercast_v` / `skill_mintimepercastonhorse_v`; render ẩn hoàn toàn sprite/tên/HP/FX/chấm minimap+bigmap & chặn click đối với đối thủ đang `hide`, hiển thị mờ `alpha = 0.45` cho bản thân & đồng đội.
  - `tests/skill-120-cuiyan-tianren.test.ts`: bổ sung test kiểm chứng toàn bộ hành vi Thúy Yên `713` & Thiên Nhẫn `715`/`723` (người, quái, boss, `missle_missrate`, `autodeathskill`).
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `tests/skill-120-cuiyan-tianren.test.ts` (**2/2 pass**), `npm run test:effects` (**23/23 pass**), `npm run build` & `git diff --check` đạt. Dùng chung Web/Desktop/Mobile; cần restart server & reload client để nhận thay đổi mới. Chưa commit/push.

## 2026-11-22 · Cân bằng bộ chỉ số kỹ năng Tiêu Dao & hiển thị tầng 3 + giãn cách trên tooltip (đã commit)

- **USER yêu cầu:** commit thay đổi trước đó (`3ed553f`) và triển khai bảng cân bằng thông số kỹ năng cho toàn bộ phái Tiêu Dao (giữ `attackspeed_v = 65` & `castspeed_v = 65` theo chuẩn Võ Đang cấp 30 để không làm yếu tuyến nội công Cổ Cầm).
- **Thay đổi:**
  - `packages/shared/src/skills/index.ts`: merge từng key `attrs` khi áp dụng `SKILL_OVERRIDES` (giữ nguyên các thuộc tính khác và hỗ trợ xóa thuộc tính qua `undefined`).
  - `packages/shared/src/skills/common/skill-overrides.ts`: cân bằng bị động (`2121`, `2122`, `2123`), Kiếm 90/150 (`2124..2126`, `2129`, `2130`) và Cổ Cầm 90/150 (`2141..2143`).
  - `packages/shared/src/skills/core/describe.ts`: mở rộng `levelBlock` tới `depth < 2` (dùng `seen` chống lặp) để tooltip `2129` hiển thị rõ tầng 3 (`2130` bất tử / không thể bị chọn) và hiển thị `Thời gian giãn cách: X giây` khi `cooldown > 0`.
  - `tests/xiaoyao.test.ts`, `docs/tieu-dao.md`: bổ sung test kiểm chứng toàn bộ chỉ số cân bằng mới, cooldown 3s và tooltip tầng 3 của `2129`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `node --import tsx --test tests/xiaoyao.test.ts` (**10/10 pass**), `npm run test:effects` (**23/23 pass**), `npm run build` & `git diff --check` đạt. Cần restart server & reload client để nhận thay đổi mới (dùng chung Web/Desktop/Mobile). Chưa commit/push.

## 2026-11-22 · Fix bị động cấp 0 tự kích hoạt (`SkillEngine.trigger`), đưa `2132` (cấp 180) về cột `180` trạng thái `inactive` & cân bằng `staticmagicshield_p` (đã commit)

- **USER yêu cầu:** commit thay đổi trước đó (`4ceaee3`), triển khai cân bằng `staticmagicshield_p` (`scale: 0.15`, trần `100% MaxHP`, không hồi đầy khi cùng skill còn hiệu lực), sửa lỗi skill bị động cấp 0 (`2127`/`2132`) tự kích hoạt, xác minh `2132` bên `volam-3005` (`factionhead.lua:532` thuộc nhóm cấp 180 / Thất truyền) và chuyển sang cột `180` ở trạng thái hoàn toàn `inactive` (do game hiện chỉ mới hỗ trợ đến cấp 150).
- **Thay đổi:**
  - `packages/shared/src/formulas/tuning.ts`, `damage.ts`, `apps/server/src/world/systems/status.ts`, `packages/shared/src/skills/core/describe.ts`: thêm `STATIC_SHIELD = { scale: 0.15, maxHpRatio: 1.0 }`, `staticShieldPool()`, chặn bơm đầy lại `shieldHp` khi cùng skill còn hiệu lực (`!wasActive`) và đồng bộ tooltip `staticmagicshield_p`.
  - `packages/shared/src/skills/core/types.ts`, `common/skill-overrides.ts`, `core/learning.ts`, `formulas/combat.ts`, `engine/SkillEngine.ts`: thêm cờ `SkillDef.inactive`, gắn `2132: { inactive: true, reqLevel: 180 }`, chặn `trigger()` khi `rawLevel <= 0` hoặc `passive.inactive`, chặn `tickAutoCast()` / `passiveBag()` / `skillBonuses()` / `levelCap()` / `raiseError()` cho skill `inactive`.
  - `apps/server/src/world/progress.ts`: `unlockSkills` bỏ qua và giữ cấp `0` cho skill `inactive`.
  - `apps/client/src/ui/windows/skills.ts`, `tips/skillTip.ts`, `hud/status.ts`: thêm cột `180` vào `COLUMN_LEVELS`, hiển thị ô skill `inactive` ở cột `180` dạng mờ/disabled (cấp 0, không nút `+`, không kéo/đặt phím tắt, tooltip báo chưa hỗ trợ quá cấp 150, ẩn khỏi HUD bị động).
  - `tests/control-effects.test.ts`, `tests/xiaoyao.test.ts`, `docs/formulas/damage.md`, `docs/tieu-dao.md`: bổ sung test kiểm chứng `staticShieldPool`, bị động cấp 0 (`2127`) không kích hoạt và `2132` cấp 180 hoàn toàn `inactive`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run test:effects` (**23/23 pass**), `tests/xiaoyao.test.ts` (**9/9 pass**), `npm run build` & `git diff --check` đạt. Cần restart server & reload client để nhận thay đổi mới (dùng chung Web/Desktop/Mobile). Đã commit trên `main`, chưa push.

## 2026-11-22 · Tăng ngũ hành tương khắc PvP & Độc sát DoT bỏ qua Hộ Thuẫn tĩnh (`staticmagicshield_p`) (đã commit)

- **USER yêu cầu:** tăng hiệu quả ngũ hành tương khắc (Mộc đánh Thổ) và cho độc sát DoT bỏ qua lớp khiên tĩnh `staticmagicshield_p`.
- **Thay đổi:**
  - `packages/shared/src/formulas/tuning.ts`: tăng `PVP.counterDamageScale` từ `0.3` lên `0.4` (gấp 2× `PVP.damageScale = 0.2`).
  - `packages/shared/src/formulas/damage.ts`: trong `effectiveResist()`, kẹp trần kháng mục tiêu `cap` **trước** khi trừ xuyên kháng và `seriesdamage_p` khắc hệ để trang bị overcap kháng không vô hiệu hóa ngũ hành tương khắc.
  - `apps/server/src/world/systems/combat.ts`: thêm điều kiện `!hit.dot` cho nhánh `target.shieldHp` (`staticmagicshield_p`, vd. Tiêu Dao `2139`/`2134`, Côn Lôn 120) để độc sát DoT trừ thẳng HP giống `manashield_p`.
  - `packages/shared/src/skills/engine/SkillEngine.ts` & `tests/control-effects-render.test.cjs`: guard `typeof this.port.combatants === 'function'` trong `tickAutoCast` và truyền `fxMeta` vào sandbox test `StateDecor` (khôi phục xanh toàn bộ `test:effects`).
  - `tests/control-effects.test.ts`, `docs/formulas/damage.md`, `docs/tieu-dao.md`: bổ sung test kiểm chứng độc DoT xuyên `shieldHp`, overcap kháng bị trừ đúng theo `seriesdamage_p`, `PVP.counterDamageScale = 0.4` và cập nhật tài liệu.
- **Kiểm tra:** `npm run test:effects` (**22/22 pass**), `tests/tong-kim.test.ts` (**16/16 pass**), `tests/xiaoyao.test.ts` (**8/8 pass**), `npm run typecheck` (0 lỗi), `npm run build` & `git diff --check` đạt. Cần restart server để nhận thay đổi mới (dùng chung Web/Desktop/Mobile). Đã commit trên `main`, chưa push.

## 2026-11-22 · Độc sát (DoT) trừ thẳng HP, bỏ qua Tọa Vọng Vô Ngã (`manashield_p`) (đã commit)

- **USER yêu cầu:** đảm bảo sát thương độc sát trừ trực tiếp vào sinh lực (HP), không bị Tọa Vọng Vô Ngã (`manashield_p`) chuyển sang nội lực để giữ đúng tương khắc hệ Mộc → hệ Thổ.
- **Thay đổi:**
  - `apps/server/src/world/systems/combat.ts`: thêm điều kiện `!hit.dot` vào nhánh `manashield_p` trong `applyHit` (đòn trực tiếp vẫn chuyển sang nội lực theo `manashield_p`; sát thương độc theo nhịp trừ thẳng HP).
  - `tests/control-effects.test.ts`: bổ sung test kiểm chứng đòn trực tiếp vẫn dùng `manashield_p`, còn độc sát (`dot: true`, gồm cả qua `updateEffects` và tick kết liễu) giữ nguyên MP và trừ toàn bộ vào HP.
  - `docs/formulas/effects.md`, `docs/formulas/damage.md`: cập nhật ghi chú độc sát DoT bỏ qua `manashield_p`.
- **Kiểm tra:** `npm run test:effects` (**21/21 pass**), `npm run typecheck` (0 lỗi), `git diff --check` đạt. Luật chạy phía server nên dùng chung Web/Desktop/Mobile; cần restart server để nhận mã mới. Chưa commit/push.

## 2026-11-22 · Triển khai môn phái Tiêu Dao (Kiếm + Cổ Cầm, `updatejx16.pak`) (đã commit)

- **USER yêu cầu:** điều tra khả năng triển khai Vũ Hồn & Tiêu Dao từ `volam-3005/documents/vu-hon-va-tieu-dao.md`, sau đó thử triển khai trước **Tiêu Dao phái**.
- **Thay đổi:**
  1. **Trích xuất trực tiếp `.pak` & overlay Tiêu Dao:** thêm [pak.ts](apps/client/tools/jx/pak.ts) (giải nén UCL NRV2B + index từ EOF + tự căn chỉnh dịch offset `SPR\0`) và [gen-xiaoyao.ts](apps/client/tools/gen-xiaoyao.ts) (`npm run gen:xiaoyao -w @vltk/client`) sinh **29 skill**, **13 missile** (kèm `M275` buff carrier, override 16 hướng `M645`, sửa state FX `2128 → 253` & `2139 → 254`), **10 Cổ Cầm** (`range-3-1..10`), **25 skill FX**, và **1311 sheet nhân vật** (`GuqinW*` + ngoại trang `161..164` + vũ khí `247..254`) vào các file `xiaoyao*.gen.ts` tách biệt khỏi 11 phái SHXT.
  2. **Đăng ký phái & renderer:** thêm `xiaoyao` (hệ Thổ, Trung lập, `MENPAI[12]`) và `103: 'Cổ Cầm'` vào `factions.ts`, `rules.ts`, `equip.ts`, `skills/core/types.ts`, `items.ts`, `starter.ts`, `suggest.ts`, `skills/index.ts`; merge overlay vào [art/jx/index.ts](apps/client/src/art/jx/index.ts) (tự fallback áo/mũ sang bộ Tiêu Dao `161` khi cầm Cổ Cầm `GuqinW*`), [SkillFx.ts](apps/client/src/game/fx/SkillFx.ts) và [StateDecor.ts](apps/client/src/game/fx/StateDecor.ts).
  3. **Core Engine & Combat + HUD:** bổ sung tài nguyên stack **`[Âm Luật]`** (`special_point_base`, `special_point_add`, `cost_sp`, `autocastskill` trên passive & active state), Blink có skill con (`Form=13`, `2118 → 2119`), `missle_hitcount`, sát thương nội công `%` (`lightingdamage_p`, `addlightingmagic_p`), `add_damage_p`, `me2waterdamage_p`/`water2medamage_p`, Hộ Thuẫn Nội Lực tĩnh (`staticmagicshield_p` cho `2139`/`2134`) và trạng thái bất tử/không bị chọn/định thân/cấm công (`2130`) trên `SkillEngine.ts`, `damage.ts`, `schema.ts`, `entity.ts`, `status.ts`, `combat.ts`, `World.ts`, `movement.ts`; thêm hiển thị `Âm Luật X/Y` trên HUD (`vitals.ts`, `vitals.css`, `Hud.ts`, dùng chung Web/Desktop/Mobile).
  4. **Bổ sung Đàn, Chế tạo đồ xanh, Gợi ý & Lệnh bài 90/120/150:** trích xuất đủ 5 icon Đàn (`obj-lyre01..05.webp`) cho 10 cấp Cổ Cầm (`range-3-1..10`), thêm nhãn `Cổ Cầm (Đàn)` vào [forge.ts](apps/client/src/ui/windows/forge.ts) & `Ám khí / Cổ Cầm` trong [items.ts](packages/shared/src/items/items.ts); giữ `skill_skillexp_v` trong [gen-xiaoyao.ts](apps/client/tools/gen-xiaoyao.ts) để skill 90/150 Tiêu Dao đạt `levelCap = 20`; sửa [token.ts](apps/server/src/world/token.ts) cho option Học kỹ năng 90/120/150 tự tăng cấp lên 150 rồi học toàn bộ skill 90/120/150; chuẩn hóa [suggest.ts](packages/shared/src/characters/suggest.ts) chỉ giữ `shared: [2123]` (Trấn phái). Đã xác minh `volam-3005` `GoldEquip.txt` (5629 dòng) dừng ở Hoa Sơn (`req=39,10`), chưa có bộ Hoàng Kim môn phái của Tiêu Dao.
  5. **Sửa Kiếm Quyết Phù Vân (`2124`) & bóng nhân vật cầm Cổ Cầm:** sửa `event()` trong [SkillEngine.ts](packages/shared/src/skills/engine/SkillEngine.ts) đặt tâm sinh của `fly` / `vanish` tại vị trí hiện tại `(m.x, m.y)` và kế thừa góc bay `m.angle` của đạn mẹ `M641` để tạo dải kiếm (`2125` `M639` ×3 + `2126` `M640` ×1) chạy thẳng từ nhân vật tới mục tiêu; sửa cột `CollidRange` trong [gen-xiaoyao.ts](apps/client/tools/gen-xiaoyao.ts) và bỏ va chạm cho đạn carrier `collide === 0` (`M641`); trích xuất đủ 18 sprite bóng `MA/FM_YY_999_*` cho các action `GuqinW*` (`XIAOYAO_SHADOWS`) và nối vào [art/jx/index.ts](apps/client/src/art/jx/index.ts).
  6. **Chế tạo đồ xanh — Nhận toàn bộ trang bị ngũ hành còn lại & nút Gợi ý:** thêm `suggestForgeLines()` ([magic.ts](packages/shared/src/items/magic.ts)) ưu tiên kháng / thời gian làm chậm / phục hồi / choáng ở 4 dòng đầu cho đồ phòng thủ-trang sức và tốc đánh / sát thương cho vũ khí; mở rộng `ForgeMsg.batch` ([protocol.ts](packages/shared/src/protocol.ts)) + `forgeItems()` ([inventory.ts](apps/server/src/world/inventory.ts), [MapRoom.ts](apps/server/src/net/MapRoom.ts)) tạo nguyên tử cả 9 món còn lại trong **1 gói `C2S.forge` duy nhất** (an toàn dưới ngưỡng `30 msg/s`); cập nhật [forge.ts](apps/client/src/ui/windows/forge.ts) đổi nút thành **Nhận toàn bộ trang bị ngũ hành còn lại** và thêm nút **Gợi ý** cạnh **Xóa dòng**.
  7. **Hoàn thiện Tooltip tiếng Việt, SFX, hiệu ứng va chạm 90/150, HUD bị động/Âm Luật & Trấn phái max 30:** bổ sung mô tả tiếng Việt + lưu phái `1301..1306` trong [describe.ts](packages/shared/src/skills/core/describe.ts) (`autocastskill` / `special_point_base` / `cost_sp` / `lightingdamage_p` / `staticmagicshield_p`…); trích xuất 8 file `SF_XY_*.mp3` từ `updatejx16.pak` qua [gen-xiaoyao.ts](apps/client/tools/gen-xiaoyao.ts) → [xiaoyao-sounds.gen.ts](apps/client/src/game/audio/xiaoyao-sounds.gen.ts) & nối vào [fxSounds.ts](apps/client/src/game/audio/fxSounds.ts); sửa tên cột `ColVanish` (`M645`, `M647`), cho đạn `autoExplode && colVanish` (`M647` *Mai Hoa Tam Lộng* 150) va chạm trực tiếp trên đường bay để nổ `2143` (*Dương Quan Tam Điệp*) ngay trên mục tiêu, và phát hiệu ứng va chạm `fx.collide` lên từng mục tiêu trong `area(m)` của [SkillEngine.ts](packages/shared/src/skills/engine/SkillEngine.ts); hiển thị toàn bộ skill bị động đang có hiệu lực ở góc trái ([status.ts](apps/client/src/ui/hud/status.ts), [status.css](apps/client/src/ui/hud/status.css)) kèm badge số tầng `[Âm Luật]` ngay trên icon *Di Cung Hoán Vũ (`2116`)*; nâng trần *Thiên Lý Độc Hành (`2123`)* lên **30** trong [skill-overrides.ts](packages/shared/src/skills/common/skill-overrides.ts).
  8. **Hoàng Kim môn phái Tiêu Dao tách riêng Nam (`suite 29/30`) & Nữ (`suite 31/32`):** trích xuất thêm icon kiếm mới `items/obj-sword56.webp` từ `updatejx16.pak` qua [gen-xiaoyao.ts](apps/client/tools/gen-xiaoyao.ts); tách **Tiêu Dao Cầm Chi** (`look: 161` + Đàn `254`) và **Tiêu Dao Kiếm Chi** (`look: 162` + Kiếm `250`, icon `obj-sword56`) trong [gold-extra.ts](packages/shared/src/items/gold-extra.ts) theo giới tính (`sex: 'm'` với `obj-ma-cloth03-3`/`obj-ma-cap05-2` cho Nam; `sex: 'f'` với `obj-fm-cloth14-1`/`obj-fm-cloth03-2`/`obj-fm-cap03-2` cho Nữ); lọc theo giới tính trong `factionSuites(faction, gender?)` ([token.ts](packages/shared/src/items/token.ts), [server token.ts](apps/server/src/world/token.ts), [client token.ts](apps/client/src/ui/windows/token.ts)) để nhân vật Nữ chỉ thấy và nhận bộ Nữ (và Nam chỉ thấy/nhận bộ Nam) trong Lệnh bài.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run build` (thành công), `node --import tsx --test tests/xiaoyao.test.ts` (**8/8 pass**), `git diff --check` đạt. Đã bổ sung tài liệu tại [docs/tieu-dao.md](docs/tieu-dao.md), [docs/decisions.md](docs/decisions.md) và [docs/regenerate-assets.md](docs/regenerate-assets.md). Cần restart server & reload client để nhận thay đổi mới. Đã commit trên `main`, chưa push.

## 2026-11-22 · Commit theo từng phần: PvP ngũ hành, Lệnh bài điểm tích lũy, tinh chỉnh Tống Kim & Bot 150–200 (đã commit)

- **USER yêu cầu:** commit toàn bộ code hiện tại, chia theo từng phần (không push).
- **Các commit đã tạo trên `main`:**
  1. `b82632d` — `feat(combat)`: thêm hệ số sát thương PvP khắc hệ ngũ hành (`PVP.counterDamageScale`, `formulas/damage.ts`).
  2. `b8ad77d` — `feat(token)`: bổ sung tùy chọn nhận `100.000` điểm tích lũy Tống Kim trong Lệnh bài (`items/token.ts`, `world/token.ts`, `MapRoom.ts`, `windows/token.ts`).
  3. `3f1b586` — `feat(tongkim)`: dừng giao tranh & dọn NPC ngay khi kết thúc trận (đóng sau tối đa 10s), bỏ NPC Đặc thám/Cổng ở Hậu doanh map `378`, chuẩn hóa dialog/CSS Tống Kim (`.dlg`/`.jade`/`.btn`), cập nhật shop Quân Nhu Quan hiển thị điểm tích lũy và phân màu xanh/đỏ phe ta/địch trên Minimap & BigMap.
  4. `1de526a` — `feat(bots)`: thêm dải cấp `150–200` (tự ép Hoàng Kim + skill 150), nâng cấp chiến thuật Bot Tống Kim (3 cánh gọng kìm, Khinh công thoát vây, về mua máu, dùng vật phẩm TK) và lưu template/kịch bản bot (`level-150-200.json`, `tong-kim-bots.json`).
  5. Commit test & quy ước: bổ sung test trong `tests/tong-kim.test.ts`, quy ước `.agents/rules/tong-kim.md` và cập nhật `tasks/CURRENT.md`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `git diff --check` đạt, `tests/tong-kim.test.ts` (**15/16 pass**; 1 test `PvP ngũ hành` đang assert `400` theo `0.4` trong khi `packages/shared/src/formulas/tuning.ts` đang đặt `counterDamageScale: 0.3` → trả về `300`, giữ nguyên theo code hiện tại và đã báo lại USER). Không push.

## 2026-11-21 · Tinh chỉnh Tống Kim (sprite SHXT gốc, màu/vị trí danh hiệu, spawn 2 cánh, kháng Đại tướng/Nguyên Soái & sửa bot) (đã commit)

- **USER yêu cầu:** đồng bộ màu danh hiệu/tên Tống (`#e8b878`) & Kim (`#d58cff`), đặt danh hiệu lên trên đầu và sửa lỗi sót chữ khi chết, trích xuất sprite NPC gốc theo `volam-3005/Server/Settings/Npcs.txt`, spawn quái liên tục cả trung lộ + 2 cánh trái/phải, gán skill cho Thống lĩnh→Đại tướng, chỉ giữ kháng/giảm hiệu ứng cho Đại tướng & Nguyên Soái, tăng thời gian test lên 10 phút, và sửa lỗi bot chạy ngược về kiểm tra Nguyên Soái.
- **Thay đổi:**
  - `apps/client/tools/gen-assets.ts`, `src/art/jx/data.gen.ts`: trích xuất đủ 12 sprite NPC Tống Kim gốc (`enemy034/029/026/021/017/004` và `enemy028/031/036/024/023/006`) từ `Client_VLTK_SHXT`.
  - `packages/shared/src/battle/tongkim.ts`, `apps/server/src/world/tongkim.ts`: cập nhật `TK_CAMP_COLORS`, tăng điểm hạ NPC và cộng công theo sát thương cao nhất (`dmgBy`) khi NPC phe mình kết liễu, rút `respawnMs` (`25s..120s`), thêm cụm spawn cánh trái/phải cho 2 phe, gán skill cho Thống lĩnh→Đại tướng, giới hạn kháng/giảm hiệu ứng cho Đại tướng (`40%`) và Nguyên Soái (`75%`), thời gian test `600s` (10 phút).
  - `apps/client/src/game/actors/ActorView.ts`, `src/ui/hud/tongkim.{ts,css}`: tách `rankLabel` đặt trên đầu nhân vật cùng màu phe, ẩn `rankLabel` khi actor khuất/chết, đồng bộ CSS & nút test 10 phút.
  - `tools/bots/runner/TongKimBehavior.ts`: chọn waypoint tiến công từ giữa bản đồ trở lên khi vừa ra khỏi doanh trại (khắc phục lỗi bot nhảy Đặc thám xong chạy ngược về `wpIndex = 0` cạnh Nguyên Soái nhà).
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run build` thành công, `tests/tong-kim.test.ts` (**5/5 pass**), `tests/team-leader-render.test.cjs` (**1/1 pass**), `git diff --check` đạt. Đã commit trên `main`, không push.

## 2026-11-21 · Đợt 2 Bot Tống Kim (Giai đoạn 1) & nâng cấp Nguyên Soái/Tướng (đã commit)

- **USER yêu cầu:** triển khai Đợt 2 (Bot Tống Kim Giai đoạn 1 trong `tools/bots` dùng 200 profile có sẵn), cố định Nguyên Soái tại `720/469` (Tống) & `1677/224` (Kim) với phạm vi di chuyển `1000`, tách riêng hình ảnh 6 bậc NPC (`Binh sĩ / Hiệu úy / Thống lĩnh / Phó tướng / Đại tướng / Nguyên Soái`) và tăng tốc đánh/kháng/giảm hiệu ứng cho Nguyên Soái.
- **Thay đổi:**
  - `packages/shared/src/battle/tongkim.ts`, `apps/server/src/world/tongkim.ts`: thêm `deputy` (Phó tướng) & `general` (Đại tướng), gán sprite riêng cho từng cấp/phe, đặt Nguyên Soái tại `5760, 7504` (Tống) & `13416, 3584` (Kim) với `leash = 1000`, `boundedHome: true`, `attackCooldown = 0.6s`, `attackCycleMs = 420ms`, `resist = 0.75`, `controlReduction` (`95/77/95/90`), `hitRecover = 95`.
  - `packages/shared/src/bots/index.ts`, `tools/bots/{run.ts,runner/BotClient.ts,runner/behaviors.ts,runner/TongKimBehavior.ts,ui/BotPanel.ts}`: thêm hoạt động **Tống Kim** vào UI kịch bản `tools/bots` và `TongKimBehavior` FSM 10 trạng thái (tự tới `323`, tự cân bằng phe, đăng ký, xuất trận qua cổng/Đặc thám, tự bơm thuốc/bùa/aura, ưu tiên mục tiêu, waypoint + chống kẹt, rời trận khi kết thúc, giữ nhịp `< 30 msg/s`).
  - `tests/tong-kim.test.ts`: thêm test tọa độ Nguyên Soái và kiểm chứng `TongKimBehavior` không vượt ngưỡng `30 msg/s`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run build` thành công, `tests/tong-kim.test.ts` (**5/5 pass**), `npm run test:auto` (**67/67 pass**), `git diff --check` đạt. Đã commit trên `main`, không push.

## 2026-11-21 · Đợt 1 Chiến trường Tống Kim (map 323 → 378, theo `volam-3005`) (đã commit)

- **USER yêu cầu:** triển khai core Chiến trường Tống Kim trên map báo danh `323` và chiến trường Xung phong `378` theo tài liệu `volam-3005` (2 chế độ Bảo vệ Nguyên soái & Cừu sát, điểm + Liên trảm + 5 quân hàm, thanh HP xanh/đỏ theo phe, tên lính màu trắng bỏ cấp và trộn 5 hệ, dialog trong suốt bật/tắt bằng phím `` ` ``, dialog thắng/thua khi kết thúc, mở lại 2 đảo nghỉ ngơi góc Tây Nam/Đông Bắc, 4 portal nội bộ map `378`, cho phép chỉnh NPC chiến trường trong Map Manager).
- **Thay đổi:**
  - `packages/shared/src/battle/tongkim.ts`, `combat/rules.ts`, `maps/{index,safe-zones,nav/grid}.ts`, `npcs/{towns,placements}.ts`, `protocol.ts`: thêm luật phe `battleCamp`, vùng an toàn 2 Hậu doanh, 4 portal nội bộ trên map `378` (`386/567` → `706/467`, `574/505` → `351/578`, `2060/119` → `1646/221`, `1761/193` → `2146/94`), NPC báo danh/Quân Nhu/Đặc thám/Cổng, giao thức `C2S.tkAction`/`S2C.tkState`, mở đa đảo `>= 300` ô cho `decodeGrid` và hỗ trợ chỉnh NPC `Battlefield` trong Map Manager.
  - `apps/server/src/world/{tongkim,World,entity,inventory,progress,targeting,ai/monster,systems/combat,systems/portals}.ts`, `net/{MapRoom,schema}.ts`, `account/db.ts`, `index.ts`: `TongKimManager` singleton (lịch + dev API `/api/dev/tongkim/*`), kiểm cấp ≥ 60 & phí 3.000 lượng & cân bằng phe, lính trộn 5 hệ + Nguyên Soái 5.000.000 HP, điểm/liên trảm/5 quân hàm, hồi sinh 5s, đổi điểm tích lũy `1:100 EXP`, thưởng Top 10, chặn tổ đội/Thổ Địa Phù/Lệnh bài/bày bán trong trận.
  - `apps/client/src/{state/tongkim,state/actor,net/room,game/ports,game/WorldScene,game/actors/ActorView,ui/hud/Hud,ui/hud/tongkim.{ts,css}}`, `apps/client/tools/gen-maps.ts`, `tools/map-manager/server.ts`: HUD trong suốt bật/tắt bằng phím `` ` `` + nút pill, bảng Top 10, dialog kết thúc thắng/thua, thanh HP xanh/đỏ theo `battleCamp`, sinh lại `nav.json` map `378` giữ 2 đảo Tây Nam/Đông Bắc.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run build` thành công, `tests/tong-kim.test.ts` (**4/4 pass**), `npm run test:map-portals` (**3/3 pass**), `npm run test:map-manager` (**9/9 pass**), `git diff --check` đạt. Dùng chung Web/Desktop/Mobile; cần restart server và reload client/Map Manager. Đã commit trên `main`, không push.

## 2026-11-21 · Gộp bán Auto (`sellBatch`), giới hạn nhịp `pickInRange` & loại trừ `autoSellAllBlue` ↔ `autoKeepValuable` (đã commit)

- **USER yêu cầu:** khắc phục lỗi ngắt kết nối (quay về màn hình chọn nhân vật) do gửi quá `maxMessagesPerSecond = 30` khi Auto bán nhiều đồ xanh; áp dụng cả gộp bán và giới hạn nhịp nhặt đồ, đồng thời chỉ chọn 1 trong 2 giữa bán toàn bộ đồ xanh và giữ đồ xanh giá trị.
- **Thay đổi:**
  - `packages/shared/src/protocol.ts`, `packages/shared/src/auto/{AutoPlay,settings}.ts`: mở rộng `SellMsg` hỗ trợ `indices?: number[]`; `AutoPlay.sellJunk` gom slot gọi `host.sellBatch` (fallback `host.sell`); `AutoPlay.pickInRange` giới hạn tối đa `PICKUP_BURST_MAX = 2` lệnh mỗi đợt và giãn `PICKUP_IN_RANGE_GAP_MS = 120` ms; `normalizeAuto` tự tắt `autoKeepValuable` khi `autoSellAllBlue` bật.
  - `apps/server/src/world/inventory.ts`, `apps/server/src/net/MapRoom.ts`: thêm `sellItems` bán nhiều slot trong 1 lượt và phát 1 thông báo/log tổng hợp, chỉ gọi `sendInventory` + `saveCharacter` 1 lần.
  - `apps/client/src/game/{ports,WorldScene}.ts`, `tools/bots/runner/BotClient.ts`: nối `sellBatch` qua `C2S.sell` với `{ indices }`.
  - `apps/client/src/ui/windows/auto.ts`, `tools/bots/ui/BotPanel.ts`: tick `autoSellAllBlue` tự bỏ tick `autoKeepValuable` và ngược lại.
  - `tests/auto-behavior.test.ts`: thêm test kiểm tra `sellBatch`, giới hạn nhịp `pickInRange` và chuẩn hóa `autoSellAllBlue`/`autoKeepValuable`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run test:auto` (**67/67 pass**), `npm run build` thành công. Dùng chung Web/Desktop/Mobile; cần restart server và reload client/bot runner để nhận mã mới. Chưa commit/push.

## 2026-11-21 · Thay Chợ thành thị bằng Bày bán trực tiếp trên Hành trang & lọc Mua bán 30 phút / 50 tin (đã commit)

- **USER yêu cầu:** thay chức năng Chợ danh sách bằng cơ chế Bày bán trực tiếp trên Hành trang theo JX1 (`co-che-bay-ban.md`): bán tối đa 2 trang đầu Hành trang (120 ô), người mua thấy 1 trang lớn `10×12` (120 ô), hỗ trợ Ngân lượng + KNB, áp dụng cấp ≥ 60 & tránh NPC chức năng, giới hạn lời rao 20 ký tự, giải mã 3 SPR bảng hiệu `VLTK-SHXT`, giữ kênh chat Mua bán với bộ lọc 30 phút / tối đa 50 tin.
- **Thay đổi:**
  - `packages/shared/src/items/items.ts`, `protocol.ts`: thêm `Item.stallPrice`, `STALL_MIN_LEVEL = 60`, `STALL_NPC_CLEARANCE = 80`, `CHAT.tradeWindowMs` / `tradeMaxLines`; bỏ `stallList`/`stallPut`/`stallTake`/`stallMove`.
  - `apps/server/src/net/{schema,MapRoom}.ts`, `world/{stalls,commands,inventory,market,chat}.ts`: đồng bộ `Actor.stallTitle`, kiểm tra `PermitTrade` khi mở sạp, khóa di chuyển/chiêu/ngựa/túi khi đang bày bán, xóa `stallPrice` khi đổi chủ hoặc rời 2 trang đầu, lọc kênh `trade` 30 phút / 50 tin.
  - `apps/client/tools/gen-ui.ts`, `src/game/{WorldScene,actors/ActorView,ports}.ts`, `src/state/{actor,chat,stall}.ts`, `src/net/room.ts`, `src/ui/{hud/Hud,hud/quickbar,kit/tooltip.css,tips/itemTip,windows/bazaar,windows/inventory}.{ts,css}`: giải mã `stall-{left,mid,right}.webp`, vẽ bảng hiệu lời rao trên đầu nhân vật, click nhân vật mở sạp `10×12`, bố cục nút Hành trang 2 nút/hàng, đồng bộ nút `Bày bán`/`Ngưng bán` qua `ownStallTitle`, style giá hover theo `.dlg-title`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run build` thành công, `tests/city-bazaar.test.ts` + `tests/team-leader-render.test.cjs` (**4/4 pass**), `npm run test:market` (**13/13 pass**). Giữ ngoài commit `theme.css`, `bosses/config.json`, `bosses/config.ts`. Đã commit trên `main`, không push.

## 2026-11-21 · Đồng bộ dải cấp quái từ spawn files vào mapLevelBand (đã commit)

- **USER yêu cầu:** hiển thị đầy đủ cấp quái cho các bãi luyện công/hang động mới trong hộp thoại Xa phu thay vì `"Chưa có dữ liệu cấp quái"`.
- **Thay đổi:** sinh [packages/shared/src/maps/spawn-levels.gen.ts](packages/shared/src/maps/spawn-levels.gen.ts) cho **145 bản đồ** có file spawn, cập nhật [gen-spawns.ts](apps/client/tools/gen-spawns.ts) tự đồng bộ file này khi chạy, và cập nhật `mapLevelBand` trong [training-levels.ts](packages/shared/src/maps/training-levels.ts) fallback sang `SPAWN_LEVEL_BANDS[id]` (dùng chung Web/Desktop/Mobile).
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run build` thành công, `git diff --check` đạt. Giữ ngoài commit `theme.css`, `bosses/config.json`, `bosses/config.ts`. Đã commit trên `main`, không push.

## 2026-11-21 · Nạp map Tống Kim + 86 bãi luyện công, nối 453 cổng, sửa minimap/Tab/Xa phu (đã commit)

- **Thay đổi:**
  1. Nạp thêm 2 bản đồ Tống Kim (`44, 323`), 16 bản đồ chiến trường/đơn đấu (`326, 329, 344–384, 868–902`) và 86 bản đồ bãi luyện công/hang động ([packages/shared/src/maps/catalog.gen.ts](packages/shared/src/maps/catalog.gen.ts) lên **176 bản đồ gốc**); sinh spawn cho 11 map còn thiếu (`packages/shared/spawns/{55,113,114,136,206,207,225..227,321,322}.json`) qua [gen-spawns.ts](apps/client/tools/gen-spawns.ts).
  2. Hỗ trợ đa khu vực đi lại (`323` Trại Tống Nam `766,3035` / Trại Kim Bắc `2693,1163`) trong [gen-maps.ts](apps/client/tools/gen-maps.ts) và [grid.ts](packages/shared/src/maps/nav/grid.ts); nối **453 cổng** trên **149 bản đồ** vào [map-portals.json](packages/shared/src/maps/map-portals.json); đặt Rương chứa đồ + 2 Binh sĩ báo danh (`enemy029`, `enemy031`) ở `323`, `326`, `329` ([towns.ts](packages/shared/src/npcs/towns.ts), [WorldScene.ts](apps/client/src/game/WorldScene.ts), [gen-assets.ts](apps/client/tools/gen-assets.ts), [data.gen.ts](apps/client/src/art/jx/data.gen.ts)).
  3. Cập nhật UI & Map Manager: mở rộng bộ lọc [tools/map-manager/server.ts](tools/map-manager/server.ts); tách tab `Đơn đấu`, đổi `Tong` → `Môn phái` ([maps/index.ts](packages/shared/src/maps/index.ts), [travel.ts](apps/client/src/ui/windows/travel.ts), [tools/boss/server.ts](tools/boss/server.ts)), bỏ tab `Tất cả` trong Xa phu; portal màu trắng trên [minimap.ts](apps/client/src/ui/hud/minimap.ts) & [bigmap.ts](apps/client/src/ui/windows/bigmap.ts); đồng bộ cắm cờ 2 bản đồ và bỏ tự xóa cờ theo timeout; bỏ nút zoom `+` ở minimap; phím `Tab` xoay vòng minimap `1 → 2 → 0 → 1` ([Hud.ts](apps/client/src/ui/hud/Hud.ts)) và `Shift + Tab` mở Xa phu ([keymap.ts](apps/client/src/input/keymap.ts)); thêm skill [.agents/skills/shxt-maps-and-portals/SKILL.md](.agents/skills/shxt-maps-and-portals/SKILL.md).
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run test:map-portals` (**3/3 pass**), `npm run test:map-manager` (**9/9 pass**), `npm run build` thành công. Giữ ngoài commit `theme.css`, `bosses/config.json`, `bosses/config.ts`. Đã commit trên `main`, không push.

## 2026-11-20 · Nối 129 cổng chuyển bản đồ cho 64 map theo SHXT (đã commit)

- **USER yêu cầu:** nối cổng đi bộ (`Portal`) giữa các thành thị, thôn trấn, môn phái và bãi luyện công đã nạp dựa theo dữ liệu VLTK-SHXT.
- **Thay đổi:** đối chiếu `maptraffic.ini`, `traps.json` và `nav.json` để ghi **129 cổng** trên **64 bản đồ** vào [packages/shared/src/maps/map-portals.json](packages/shared/src/maps/map-portals.json) (giữ nguyên vị trí cổng `37 -> 319` tại `30853, 5116`, đặt điểm đáp cách cổng ngược lại `>= 80 px` trên ô đứng được). Dùng chung Web/Desktop/Mobile; cần restart server và tải lại client/Map Manager để nhận cấu hình mới.
- **Kiểm tra:** `npm run test:map-portals` (**3/3 pass**), `npm run typecheck` (0 lỗi), `git diff --check` đạt. Giữ ngoài commit các thay đổi có sẵn (`theme.css`, `bosses/config.json`, `bosses/config.ts`). Đã commit trên `main`, không push.

## 2026-11-20 · Nạp 27 bản đồ thành thị, thôn trấn và môn phái từ SHXT (đã commit)

- **USER yêu cầu:** kiểm tra các bản đồ chưa load theo VLTK-SHXT, nạp **5 thành thị** (`11, 78, 80, 162, 176`), **10 thôn trấn** (`20, 53, 54, 99, 100, 101, 121, 153, 174, 175`) và **12 bản đồ chính môn phái** (`13, 25, 45, 59, 81, 103, 115, 131, 154, 183, 332, 333`).
- **Thay đổi:** chạy `gen:maps` với nguồn `Client_VLTK_SHXT` sinh assets + `nav.json` + `traps.json` trong `apps/client/public/assets/maps/` (nằm trong `.gitignore`) và cập nhật [packages/shared/src/maps/catalog.gen.ts](packages/shared/src/maps/catalog.gen.ts) lên **70 bản đồ gốc**.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `git diff --check` đạt. Giữ ngoài commit các thay đổi có sẵn (`theme.css`, `bosses/config.json`, `bosses/config.ts`). Đã commit trên `main`, không push.

## 2026-11-20 · Tăng thêm tốc độ rơi Thiên Ngoại Lưu Tinh (đã commit)

- **USER yêu cầu:** tăng tốc độ đạn rơi lên nữa (sau commit `a1489bd`).
- **Thay đổi:** [packages/shared/src/skills/common/missile-tuning.ts](packages/shared/src/skills/common/missile-tuning.ts) giảm `171: { life: 7 }` → `171: { life: 4 }` (`~222 ms` thay vì `~389 ms` ở bản trước và `~778 ms` gốc).
- **Kiểm tra:** `npm run typecheck` (0 lỗi). Dùng chung Web/Desktop/Mobile; cần restart server và reload client để nhận thông số mới. Đã commit trên `main`, không push.

## 2026-11-20 · Sửa tốc độ rơi, điểm nổ & dung nham Thiên Ngoại Lưu Tinh (đã commit `a1489bd`)

- **USER yêu cầu:** tăng gấp đôi tốc độ rơi của viên đạn skill 90 Thiên Ngoại Lưu Tinh (`#362` -> missile `#171`), sửa hiệu ứng va chạm nổ trên quái (không nổ trên không trung) và giữ hiệu ứng dung nham bắn lên (**Nghiệp Hỏa Phàn Thành** `#363` -> missile `#170`) đứng yên tại cùng 1 điểm.
- **Thay đổi:**
  1. [packages/shared/src/skills/common/missile-tuning.ts](packages/shared/src/skills/common/missile-tuning.ts): thêm `171: { life: 7 }` (rơi nhanh gấp đôi: `14` -> `7` tick) và `170: { move: 0, speed: 0 }` (giữ cột dung nham đứng yên tại điểm rơi thay vì trôi `speed: 2` theo `MoveKind.Line` trong `33` tick).
  2. [apps/client/src/game/fx/SkillFx.ts](apps/client/src/game/fx/SkillFx.ts): trong `case 'mend'`, đạn rơi từ trên trời (`def?.zSpeed && def.zSpeed < 0`) dùng `height = 0` thay vì `def.height` (`320`) để hiệu ứng va chạm/tan biến nổ đúng trên quái.
- **Kiểm tra:** `npm run typecheck` (0 lỗi). Dùng chung Web/Desktop/Mobile; cần restart server và reload client/build lại để nhận cấu hình mới. Chưa commit/push.

## 2026-11-20 · Auto nhặt đồ tổ đội song song, ưu tiên nhặt 1200, bán toàn bộ đồ xanh & Shift+Z (chưa commit)

- **USER yêu cầu triển khai:**
  1. **Nhặt đồ đồng đội & nhặt song song không delay/lock:** đồng bộ thêm `Ground.team` (`apps/server/src/net/schema.ts`, `world/systems/drops.ts`); `AutoPlay.canTake` cho phép nhặt đồ của mình, đồng đội cùng `team` hoặc vô chủ; `pickInRange` gửi lệnh nhặt ngay lập tức cho mọi đồ/tiền trong `DROPS.pickupRange = 80` song song với combat, cast và `manualPauseAt`.
  2. **Ưu tiên nhặt đồ phạm vi 1200 (`autoLootPriority`):** tùy chọn mới trong `AutoSettings` (mặc định `false`), hiển thị trên UI Auto (`apps/client/src/ui/windows/auto.ts`) và UI Bot (`tools/bots/ui/BotPanel.ts`). Khi bật, Auto quét đồ rơi hợp lệ trong bán kính `AUTO_LOOT_PRIORITY_RADIUS = 1200` và ưu tiên nhặt trước mọi giao tranh/quái/boss.
  3. **Bán toàn bộ đồ xanh (`autoSellAllBlue`):** tùy chọn mới bán mọi trang bị xanh (`QUALITY.magic`) bất kể số dòng hay thuộc tính (vẫn giữ Hoàng Kim/thuốc/bí kíp/ngựa/lệnh bài); đồng thời cho phép `town()` tự bán mỗi 30s ngay cả khi đứng thành mà tắt tự động đi bãi.
  4. **Phím tắt `Shift + Z` bật/tắt nhanh Auto:** `WorldScene.ts` bắt `keydown-Z` kèm `event.shiftKey` để gọi `this.ui.setAuto(!this.ui.auto)`, giữ `Z` mở hộp thoại; cập nhật hướng dẫn phím tắt trong `keymap.ts`, `auto.ts` và `docs/auto.md`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run test:auto` (**66/66 pass**), `npm run build` thành công, `git diff --check` đạt. Dùng chung Web/Desktop/Mobile; cần restart server và reload client/bot runner để nhận schema `Ground.team` và mã mới. Chưa commit/push.

## 2026-11-20 · Sửa SFX nam Hoa Sơn dùng nhầm giọng nữ (commit riêng theo USER)

- USER yêu cầu sửa; HEAD `37300d9` nối tiếp commit EXP Boss trong checkpoint. Giữ thay đổi theme, cấu hình Boss thật và tracking có sẵn. GitNexus MCP không khả dụng; đối chiếu trực tiếp nguồn hiện tại và bảng SHXT.
- Bảng gốc skills.txt: 1363/1364/1368/1369 có ManCastSnd=0, FMCastSnd=sound_k009.wav. gen-sounds trước đây điền chéo giới tính `[m || f, f || m]`, khiến nam phát giọng nữ. Generator nay giữ `[m, f]`; fxSound chỉ phát cast khi đúng giới có âm thanh, nếu thiếu dùng nhánh âm thanh động tác/vũ khí đúng giới có sẵn. Quy tắc áp dụng chung tránh cùng lỗi ở các phái khác; không tự gán giọng kỹ năng mới.
- Chạy gen:sounds với JX_CLIENT SHXT: sinh lại sounds.gen.ts, không chuyển đổi thêm file âm thanh, manifest không đổi; các tham chiếu thiếu có sẵn vẫn được báo. Ba test chạy fxSound production kiểm bốn chiêu lỗi nam/nữ, bảy chiêu Hoa Sơn có đủ hai giọng và fallback đánh/cưỡi ngựa đều đạt; npm run typecheck đạt. Chưa nghe thử gameplay/native. Web/Desktop/Mobile dùng chung đường âm thanh, reload client; production cần build lại. USER yêu cầu commit riêng phần SFX và kiểm thử; không push. Commit nền `37300d9`; hash mới xem git log.


## 2026-11-20 · Commit cài đặt và sửa lưu EXP Boss Hoàng Kim theo USER

- USER yêu cầu commit, không push. Nền `a2bacc2`; commit gồm shared/server/tool EXP và sửa validation EXP trống, kiểm thử và tài liệu liên quan.
- 8/8 kiểm thử form/EXP/lưu/Apply và typecheck đạt ở lượt triển khai; kiểm staged diff trước commit. API kiểm trên cấu hình/server thử riêng, chưa gameplay/native.
- Giữ ngoài commit thay đổi theme, lịch sử UI khác và cấu hình Boss thật vừa chỉnh (config.json/config.ts).

## 2026-11-20 · Sửa lưu/áp dụng EXP Boss Hoàng Kim (chưa commit)

- USER duyệt sửa và kiểm tra lại, chưa commit. HEAD `a2bacc2`; giữ toàn bộ thay đổi có sẵn.
- `tools/boss/public/app.js`: validateInputs cho phép cả HP và EXP để trống; EXP trống dùng mặc định4.000.000, không còn chặn lưu khi boss khác chưa đặt EXP. Giữ giới hạn số nguyên0–2.000.000.000 và các trường bắt buộc khác.
- Thêm `tests/golden-boss-form.test.cjs` chạy hàm UI production: nhiều boss custom/default/0, giới hạn EXP, trường bắt buộc, chặn Apply trước Lưu, giữ nháp/thử lại khi lưu hoặc áp dụng lỗi. Mở rộng golden-boss-apply: PUT lưu configJSON/TS trong thư mục tạm rồi POST Apply xác nhận custom6triệu/0/default4triệu; server cũ/saiEXP bị từ chối.
- 8/8 test form/EXP/Apply đạt; npm run typecheck đạt. GET app.js tại tool4567 xác nhận đang phục vụ bản sửa; người dùng cần tải lại trang (lưu ý nháp chưa lưu). Không đổi config/DB thật, không gọi reload game thật, không restart tiến trình; chưa kiểm trình duyệt tương tác hoặc gameplay/native. Luật server chungWeb/Desktop/Mobile. Không commit/push.

## 2026-11-20 · Điều tra không lưu/áp dụng EXP Boss Hoàng Kim (chưa sửa)

- USER yêu cầu kiểm tra; HEAD `a2bacc2` khớp checkpoint gần nhất, giữ toàn bộ thay đổi EXPBoss/theme/tracking có sẵn. GitNexus MCP không khả dụng; đối chiếu trực tiếp nguồn hiện tại.
- Xác minh `tools/boss/public/app.js:1281`: validateInputs chỉ miễn ô HP trống, còn EXP trống bị setCustomValidity bắt buộc dù UI/backend quy định trống =4.000.000. Chỉ một boss chưa nhập EXP cũng chặn toàn bộ Lưu; bản nháp chưa lưu khiến Áp dụng bị khóa. Chạy chính hàm production với DOM giả lập: HP trống pass, EXP trống fail. GET app.js của tool đang chạy4567 xác nhận có cùng lỗi.
- 4/4 test golden-boss-exp và golden-boss-apply đạt trên cấu hình/server giả lập cô lập; chưa chứng minh Apply trên game thật vì không gửi reload thay đổi thế giới người dùng. Hướng sửa: cho phép EXP trống như HP, bổ sung kiểm thử luồng validation nhiều boss.
- Chưa sửa code/config/DB, không restart game/tool, không commit/push; chờ USER duyệt sửa. Không tick BACKLOG vì chưa hoàn tất triển khai. Luật EXP server dùng chung Web/Desktop/Mobile.

## 2026-11-19 · Cài đặt điểm kinh nghiệm (EXP) Boss Hoàng Kim trong tool Boss (chưa commit)

- **USER yêu cầu:** thêm cài đặt EXP khi hạ Boss Hoàng Kim trong tool Boss; mặc định mỗi con **4.000.000 EXP**, dùng thêm **Tiên Thảo Lộ** thì nhân đôi.
- **Thay đổi:**
  1. `packages/shared/src/bosses/{types,index}.ts`, `packages/shared/src/monsters/monsters.ts`: thêm `GOLDEN_BOSS_DEFAULT_EXP = 4_000_000`, trường tùy chọn `GoldenBossEntry.exp` (`0–2.000.000.000`, số nguyên), `MonsterDef.expOverride` (mặc định `b.exp ?? GOLDEN_BOSS_DEFAULT_EXP`), không sửa `config.json`/`config.ts` thật.
  2. `apps/server/src/world/progress.ts`, `apps/server/src/dev/devtools.ts`: `shareKillExp` ưu tiên `monster.def.expOverride` (xử lý đúng `0` EXP không bị sàn `1`, giữ luật chia tổ đội 80%/ngoài đội theo sát thương và nhân Tiên Thảo Lộ `EXP_ELIXIR` mặc định ×2 -> 8.000.000); `/api/dev/bosses/reload` trả `exp` để tool xác nhận server mới. Luật server chung Web/Desktop/Mobile.
  3. `tools/boss/{server.ts,README.md,public/index.html,public/app.js}`: thêm ô **Kinh nghiệm khi hạ gục (EXP)** cho từng Boss và chế độ chỉnh nhóm (**Giữ từng Boss / Đặt EXP chung / Mặc định 4.000.000**); `POST /api/apply` kiểm `applied.exp` chống báo thành công với server cũ.
- **Kiểm tra:** 19/19 test Boss (`golden-boss-exp`, `golden-boss-apply`, `golden-boss-combat`, `golden-boss-damage`, `boss-resistance`) pass; `npm run typecheck` (0 lỗi); `npm run build` đạt; kiểm API `PUT /api/config` trên thư mục tạm và xem ảnh chụp Chrome headless 1440×1000 / 390×844. Cần restart server game & tool Boss rồi tải lại trang; chưa kiểm gameplay/native thật. HEAD `2869162`, không commit/push.

## 2026-11-19 · Commit riêng sửa điểm neo Đường Phong theo USER

- USER yêu cầu commit riêng, không push. Commit gồm generator, metadata/cache enemy157, kiểm thử và tracking riêng của lỗi này; giữ thay đổi EXP Boss/HUD và điều tra khác ngoài commit. Nền `2869162`; hash commit mới xem git log.
- 9 kiểm thử đạt; typecheck/build đã đạt ở lượt triển khai, kiểm staged diff trước commit. Chưa kiểm gameplay/native. Không push.

## 2026-11-19 · Sửa điểm neo Boss Đường Phong theo hình gốc (chưa commit)

- USER duyệt sửa và kiểm đủ tư thế/hướng. HEAD `2869162`; giữ nguyên thay đổi EXP Boss/HUD và các công việc khác.
- gen-assets.sheet/writeSheet thêm chế độ chuẩn hóa box về chân160/202 bằng centerX/Y SPR, chỉ bật cho enemy157 (cả nhánh bóng nếu có); key cache riêng spr-anchor-v1 tránh dùng metadata cũ. Không sửa công thức tọa độ chung hoặc bù tên/HP riêng. Sinh bằng JX_CLIENT SHXT, chỉ5entry JX_SHEETS và5cacheentry mới thay đổi; metadata sprite khác giữ nguyên.
- Đứng/idle: box146/135; chạy137/136; chịu đòn136/135; chết98/135; đánh/magic124/113. Gen lại5sheet, pixel giữ nguyên; không sửa asset bằng tay. Generator vẫn báo các tham chiếu thiếu có sẵn ngoài phạm vi.
- tests/duong-phong-anchor.test.cjs chạy JxSprite/ActorView production với mock Phaser:960tổ hợp pose/hướng/frame, plate ở3zoom=2880tổ hợp; anchor/height/frame/name/bar/death đạt. Tổng9test cùng team-leader-render đạt. Typecheck/build đạt (cảnh báo chunk lớn cũ); diff-check đạt sau chuẩn hóa EOFtracking.
- Đã xem contact sheet sprite thật5action×8hướng×3frame đại diện tại /tmp/jx-duong-phong/anchor-review.png; đây là bảng rà soát, không phải ảnh gameplay. Chưa kiểm game đang chạy/native. Web/Desktop/Mobile dùng chung renderer; reload client, production build lại. Không restart game/đổi DB/config thật, không commit/push. GitNexus MCP không khả dụng, kiểm phụ thuộc trực tiếp qua generator→metadata→PaperDoll→ActorView.

## 2026-11-19 · Điều tra thanh máu Đường Phong lệch thân (chưa sửa code)

- USER cung cấp ảnh và yêu cầu điều tra. HEAD `2869162` khớp CURRENT; giữ mọi thay đổi EXP Boss/HUD có sẵn. GitNexus MCP không khả dụng; đối chiếu nguồn hiện tại trực tiếp, không dựa index cũ.
- Boss522 dùng enemy157. SPR nguồn SHXT enemy157_st: canvas50×73, center14/67, frame offset0/0; attack92×104 center36/89, walk58×77 center23/66. Metadata đã sinh giữ box0/0 cho mọi action, không giữ center SPR.
- writeSheet(gen-assets.ts) chỉ ghi unionBox, bỏ centerX/Y; PaperDoll.place luôn trừ FOOT160/202. Khi đứng, góc sprite=(actor.x−160,actor.y−202), trong khi anchor riêng yêu cầu(actor.x−14,actor.y−67): sai −146X/−135Y. Alpha bounds frame đầu8hướng xác nhận tâm thân nằm trái actor134.5–139.5world units. ActorView.drawPlate đặt tên/thanhHP quanh actor.x, vì vậy thân và plate tách nhau. Height cũng suy từ FOOT_Y−boxY=202 thay vì chiều cao theo anchor riêng.
- Kết luận xác minh lỗi chuẩn hóa anchor trong pipeline tài nguyên/render, phù hợp lệch ngang trong ảnh; chưa đo runtime phiên USER hoặc giải thích định lượng toàn bộ độ lệch dọc ảnh. Đề xuất chuẩn hóa metadata NPC theo center SPR và tái sinh có vô hiệu cache liên quan, kiểm đủ tư thế/hướng và các sprite cũ; chưa được duyệt triển khai. Chung renderer Web/Desktop/Mobile, chưa kiểm native. Chỉ cập nhật tracking, không sửa code/asset/DB, không commit/push; không thêm/tick BACKLOG vì chỉ điều tra.

## 2026-11-19 · Commit HUD và Auto theo USER

- USER yêu cầu commit: thanh Cấp/HP/MP/EXP/Hạng sát trên căn giữa, minimap đơn giản và nút Auto gọn cạnh Cấp. Commit trên main, không push; mốc trước088a8fe. Checkpoint này nằm cùng commit triển khai (xem git log để lấy hash).
- Typecheck/build đã đạt ở lượt sửa cuối, git diff --check đạt trước commit. Chưa kiểm gameplay/native. Các ghi chú chưa commit bên dưới là lịch sử trước checkpoint này.

## 2026-11-19 · Auto gọn cạnh ô Cấp (chưa commit)

- USER yêu cầu đồng bộ style Auto/play và đặt cạnh mô tả Cấp. Notices chuyển nút vào đầu flex của hud-char, ngay trái Cấp; bỏ tọa độ tuyệt đối, kích thước62×20, viền vuông/nền xanh đen/font cùng thanh chỉ số, chạy xanh lá với pause/dừng play, có focus và tooltip. Không đổi logic Auto. Thay vị trí left8/top48 của lượt trước.
- HEAD hiện088a8fe (công việc Chợ/màu tên đã commit song song; khác checkpointcc393f0 cũ), giữ các thay đổi khác. Typecheck/build đạt; diff-check đạt. Chưa kiểm gameplay/native; chung HUD Web/Desktop/Mobile, nút gọn còn nhỏ khi fit trên điện thoại, cần bố cục chạm riêng sau. Không commit/push.

## 2026-11-19 · Dời nút Auto tránh che thanh máu (chưa commit)

- USER phản hồi nút Auto chồng HP sau đổi HUD. Sửa notices.css: chuyển left350/top8 → left8/top48, tối thiểu76×44; bỏ override container cũ. Nằm dưới hàng chỉ số kết thúc y40 và trên trạng thái bắt đầu y112, không đổi logic chạy/dừng. Dùng chung tọa độ HUD fit Web/Desktop/Mobile; chưa kiểm native.
- HEAD cc393f0, giữ các thay đổi song song. Đây là thay đổi vị trí CSS; typecheck/build đạt; kiểm vị trí theo tọa độ CSS, chưa kiểm lại trong gameplay, không commit/push.

## 2026-11-19 · HUD thanh ngang trên cùng và minimap đơn giản (chưa commit)

- USER yêu cầu sửa theo ảnh VLTK: Cấp → HP → MP → EXP → Hạng sát mép trên/căn giữa khung game. Vitals bỏ khung chân dung khỏi hiển thị, thanh ngang rộng840 trong HUD1280, số HP/MP/%EXP ở dưới. Hạng là nút mở bảng xếp hạng hiện có, chưa hiển thị thứ hạng cá nhân bằng số.
- Minimap sát góc trên phải208×180, ảnh bản đồ phía trên/tên chồng lên ảnh, tọa độ dưới trái; nút cắm cờ, mở rộng bản đồ, zoom1×/2×/4×, chuyển map và thu gọn dưới phải. Giữ click/chạm bản đồ để cắm cờ và di chuyển, nút cờ bật viền chỉ dẫn. Dùng chung HUD fit cho Web/Desktop/Mobile, không đổi preset1280×720/800 hay render2×; mobile native chưa kiểm.
- Kiểm tra: client build đạt, diff-check đạt; xem bố cục bằng browser với HTML/CSS thật của hai component trên nền trống (không phải gameplay). Typecheck toàn repo còn lỗi đang có trong bazaar.ts150/295 (HudContext.meta), ngoài phần HUD này. Chưa kiểm gameplay/ảnh map thật hoặc tương tác tích hợp, không commit/push. HEAD cc393f0; giữ các thay đổi Chợ bày bán/màu tên đang làm song song.

## 2026-11-19 · Triển khai Chợ Bày Bán theo thành thị (2 tab × 60 ô) (đã commit)

- **USER duyệt kế hoạch** [plan-city-bazaar-stall.md](file:///Users/hudy/.gemini/antigravity/brain/b0d246c1-5d10-47a4-b403-ff1197080435/plan-city-bazaar-stall.md) triển khai Chợ Bày Bán theo thành thị (song song kênh chat Mua bán cũ):
  1. **Shared (`packages/shared/src/items/items.ts`, `protocol.ts`):** thêm `STALL_PAGES = 2`, `STALL_SIZE = 120` và bộ thông điệp `C2S.stall*` / `S2C.stallList` / `stallDetail` / `stallClosed`.
  2. **Server (`apps/server/src/world/stalls.ts`, `net/MapRoom.ts`):** quản lý 1 nhân vật = 1 gian hàng (2 tab × 60 ô), tách riêng theo từng thành thị (`meta.safe`), chặn Lệnh bài/Thổ Địa Phù, chỉ hỗ trợ Ngân lượng & KNB, khóa chỉnh sửa khi đang mở bán, giao dịch mua nguyên tử (kiểm tiền, chỗ trống, trần 2 tỷ, tự đóng khi bán hết). Khi chủ sạp thoát game, tự đóng gian hàng và hoàn toàn bộ đồ về `bag`/`bagSpill` (chuyển map giữ grace 30s). Đã ghi chú & thiết kế sẵn `entrustedUntil?: number` cho **Kỹ năng Ủy thác** sau này.
  3. **Client (`state/stall.ts`, `net/room.ts`, `game/ports.ts`, `game/WorldScene.ts`, `ui/kit/itemGrid.ts`, `ui/tips/itemTip.ts`, `ui/windows/{bazaar.ts,bazaar.css,inventory.ts,inventory.css,stash.ts}`, `ui/hud/{context.ts,quickbar.ts,quickbar.css,Hud.ts}`):** thêm icon **Chợ** cạnh Bảng xếp hạng; dialog danh sách gian hàng theo thành thị (Lời mời chào, Tên người bán tô màu `CAMP_COLORS`, số món, lọc nhanh); dialog Quầy hàng 2 tab **Quầy 1 / Quầy 2** × 60 ô hỗ trợ kéo thả kèm **highlight preview điểm đặt (xanh hợp lệ / đỏ cấn ô)** dùng chung cho Quầy hàng + Hành trang + Rương chứa đồ; chế độ **Định giá** dùng con trỏ bán (`--cur-sell`), món đã định giá hiện **icon dấu tích xanh** nhỏ ở góc trên-phải (không đè số tiền, giữ nguyên hình ảnh và border vàng có beam `.q-gold`); tooltip hiển thị thuộc tính + **Giá bán**, click mở `TradeConfirm` xác nhận mua.
  4. **Tài liệu & kiểm thử:** cập nhật `docs/rao-ban.md`; thêm `tests/city-bazaar.test.ts` (**3/3 pass**), `npm run typecheck` (0 lỗi), `npm run build` (thành công). Cần restart server và reload client; chưa kiểm gameplay/mobile thật; chưa commit/push.

## 2026-11-19 · Cập nhật màu tên nhân vật Chính phái & thêm trận doanh Xuất sư (màu đỏ) (đã commit)

- **USER yêu cầu triển khai** màu sắc tên nhân vật trước khi tiếp tục thiết kế Chợ bày bán:
  1. `packages/shared/src/combat/rules.ts`: đổi màu Chính phái (`justice`) từ `#ffd94e` sang vàng cam dịu `#e8b878` (đo từ ảnh VLTK-SHXT); thêm trận doanh Xuất sư (`free`, `CAMP_NAMES.free = 'Xuất sư'`, `CAMP_COLORS.free = '#ff3333'`); mở rộng `campOf(faction, graduated?)`. Luật PK Chiến đấu (`pvpAllowed`) tự động hỗ trợ phe thứ 5 độc lập.
  2. `packages/shared/src/items/token.ts`, `apps/server/src/account/db.ts`, `apps/server/src/world/{entity,players,teams,token}.ts`, `apps/server/src/net/MapRoom.ts`: lưu `graduated?: boolean` vào `CharacterRecord` & `Sim`, đồng bộ màu phe của đội trưởng (kể cả khi xuất sư) trong `teams.ts`, thêm `TokenOp = 'graduate'` để bật/tắt Xuất sư trong Lệnh bài (đổi môn phái tự reset `graduated = false`).
  3. `apps/client/src/ui/windows/token.ts`, `docs/pk-and-team.md`: thêm nút `Xuất sư / Về trận doanh phái (màu đỏ ↔ màu phái)` trong Lệnh bài; dùng chung Web, Desktop và Mobile (mọi nơi vẽ tên/chấm bản đồ đều đọc `CAMP_COLORS`).
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt, kiểm assert `campOf`/`CAMP_COLORS`/`pvpAllowed` đạt. Cần restart server và reload client; chưa commit/push.

## 2026-11-19 · Nâng cấp biểu tượng ngũ hành quái/Boss sang huy hiệu ngọc vẽ bằng mã (đã commit)

- **USER duyệt triển khai:** sau khi xem preview so sánh `\spr\ui3\npc\series0..4.spr` (18×18 px) của VLTK-SHXT với bản vẽ lại bằng vector/Canvas 2D, USER chọn thay vào bản vẽ lại bằng mã (không cần file ảnh ngoài).
- **Thay đổi:**
  1. `apps/client/src/game/actors/elementBadges.ts`: vẽ 5 viên ngọc ngũ hành viền bạc, nền radial gradient có phản sáng và chữ Hán **金 / 木 / 水 / 火 / 土** bằng nét vector Canvas 2D thuần (không phụ thuộc font hệ thống), dựng sẵn 1 lần vào Phaser `CanvasTexture` `36×36` (render `2×`).
  2. `apps/client/src/game/actors/ActorView.ts`: dùng `Phaser.GameObjects.Image` hiển thị huy hiệu `18×18` (scale theo `zoomPlate` 100%/150%/200%) bên trái tên của quái thường, Boss Xanh và Boss Hoàng Kim; căn giữa cả cụm, ẩn khi chết/culling, hủy khi `destroy()`, không tạo cho người chơi/NPC. Dùng chung Web, Desktop và Mobile.
  3. **Kiểm thử:** cập nhật `tests/monster-element-dot.test.cjs`, `tests/team-leader-render.test.cjs`, `tests/control-effects-render.test.cjs` — **28/28 pass**, `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Chỉ cần reload client (server đã có `Actor.series` từ commit `5babae7`). Đã commit trên `main`, không push.

## 2026-11-19 · Hiển thị hình tròn ngũ hành bên trái tên Quái vật / Boss Xanh / Boss Hoàng Kim (đã commit)

- **USER yêu cầu triển khai:** hiển thị hệ ngũ hành (`kim`, `moc`, `thuy`, `hoa`, `tho`) bằng hình tròn có màu ở bên trái tên của quái vật, Boss Xanh và Boss Hoàng Kim.
- **Thay đổi:**
  1. **Server (`apps/server/src/net/schema.ts`, `world/systems/spawner.ts`, `world/players.ts`):** thêm trường `series` vào schema `Actor` và đồng bộ `def.element` cho mọi quái vật, Boss Xanh, Boss Hoàng Kim (cùng `series` cho người chơi).
  2. **Client (`apps/client/src/state/actor.ts`, `game/actors/ActorView.ts`, `dev/skill-lab/SkillLabScene.ts`):** vẽ hình tròn màu ngũ hành có viền đen sắc nét nằm bên trái tên của `kind === 'monster'` (gồm quái thường `boss=0`, Boss Xanh `boss=1`, Boss Hoàng Kim `boss=2`), tự căn giữa cả cụm `[● Tên (cấp)]`, tự scale theo mức zoom 100%/150%/200%, ẩn khi chết/culling và không vẽ trên người chơi/NPC. Bảng màu: Kim `#ffdf4a` (vàng ánh kim), Mộc `#3fd65c` (xanh lá), Thủy `#3ea4ff` (xanh dương), Hỏa `#ff3b30` (đỏ lửa), Thổ `#b5743a` (nâu đất). Dùng chung renderer cho Web, Desktop và Mobile.
  3. **Kiểm thử (`tests/monster-element-dot.test.cjs`):** 28/28 test (`monster-element-dot`, `team-leader-render`, `control-effects-render`) pass, `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Cần restart server và reload client để nhận trường `series` mới trên schema `Actor`. Đã commit trên `main`, không push.

## 2026-11-19 · Tăng trần thuốc hành trang lên 60, thông báo rõ & màu chữ cửa hàng (đã commit)

- **USER yêu cầu triển khai:**
  1. **Tăng trần thuốc (`packages/shared/src/items/stack-config.ts`):** nâng `MAX_BAG_POTIONS` từ `50` → `60` bình (tính gộp toàn hành trang, giữ `POTION_STACK_MAX = 50`/ô).
  2. **Thông báo rõ khi chạm trần (`apps/client/src/ui/windows/shop.ts`):** kiểm tra `isStackablePotion(def) && bagPotionCount(bag) >= MAX_BAG_POTIONS` trước `roomFor` để hiển thị `"Hành trang đã đạt tối đa 60 bình thuốc (tính chung cả sinh lực và nội lực)."` thay vì `"Hành trang không đủ chỗ."`.
  3. **Màu tên vật phẩm cửa hàng (`apps/client/src/ui/windows/shop.ts`, `shop.css`):** gắn `data-shop` trên `#shop-panel` và class `is-gold` cho trang bị hoàng kim (`def.gold || def.kind === 'mantle'`). Ở **Chủ dược điếm (`drug`)** và **Kỳ Trân Các (`kytran`)**, tên vật phẩm thường đổi sang màu trắng (`#f0f0f0`), `font-weight: 400`; riêng trang bị hoàng kim/quý hiếm (như Phi phong Hoàng kim) giữ màu vàng đậm (`var(--gold)`, `font-weight: 700`). Áp dụng chung Web, Desktop, Mobile.
- **Kiểm tra:** `node --import tsx --test tests/potion-stack-and-autosort.test.ts` (6/6 pass), `npm run typecheck` (0 lỗi), `npm run build` (thành công), `git diff --check` đạt. Cần restart server và reload client để nhận thay đổi. Đã commit trên `main`, không push.

## 2026-11-19 · Tăng bán kính phát hiện Boss Hoàng Kim

- USER yêu cầu gấp đôi bán kính phát hiện: goldenBossFromEntry.vision420→840 đơn vị isometric, chung toàn bộ Boss Hoàng Kim. Không đổi leash/phạm vi đuổi, tầm kỹ năng hoặc quái khác. Nguồn shared, server thực thi cho ba nền tảng.
- Impact graph HIGH do helper dùng khi khởi tạo/nạp config, directcaller syncGoldenBossMonsters; đã đối chiếu mã thật vì index cũ4commit. Sửa đúng một số; USER duyệt commit riêng trên main (mốc trước8e24d33), không branch/push; giữ toàn bộ thay đổi Phi phong song song.
- Cần nạp lại server để nhận mã mới. git diff --check đạt. Typecheck bị chặn bởi thay đổi Phi phong đang làm song song: formulas/fortune.ts nhập MAGIC_ROWS chưa được export; không liên quan dòng vision. Đã kiểm TypeScript shared trên snapshot staged riêng: đạt (không chứa thay đổi Phi phong). Graph staged9symbol/0flow không partial/truncated; thay đổi chính là literalvision. Chưa kiểm gameplay/native.

## 2026-11-19 · Triển khai Phi phong Hoàng kim & Tài phú Binh giáp (đã commit)

- **USER duyệt triển khai** theo 4 quyết định đã chốt:
  1. **Tài nguyên (`apps/client/tools/gen-mantles.ts`, `gen:mantles`):** trích xuất 11 icon (`items/pifeng_01..11.webp`), 22 ảnh preview mặc lên nhân vật (`mantles/preview-{m,f}-{0..10}.webp`), 792 spritesheets áo choàng (`char/{man,woman}/*`) và metadata `apps/client/src/art/jx/mantles.gen.ts`.
  2. **Shared (`items/mantles.ts`, `items.ts`, `shops.ts`, `equip.ts`, `describe.ts`, `characters/look.ts`, `formulas/fortune.ts`, `formulas/tuning.ts`, `formulas/damage.ts`, `protocol.ts`):** 11 bậc Phi phong Hoàng kim (`mantle-1..11`, đồng giá `100 KNB` tại Kỳ Trân Các, yêu cầu `require_fortune_value` 200→280.000, không làm 3 nhánh kỹ năng); công thức Tài phú Binh giáp `equipmentFortune` (loại trừ `mantle` chống vòng lặp); sát thương `skill_enhance` (+% mọi kỹ năng tấn công) và Trọng kích `enhancehit_rate` (`HEAVY_HIT` ×1.5 toàn đòn trực tiếp).
  3. **Server (`net/schema.ts`, `net/MapRoom.ts`, `world/entity.ts`, `world/progress.ts`, `world/inventory.ts`, `world/players.ts`, `world/systems/spawner.ts`, `world/systems/drops.ts`):** đồng bộ `Actor.mantle` & `StatsMsg.fortune`, mua Phi phong bằng `100 KNB` kiểm Tài phú, rơi Phi phong từ Boss Đại Hoàng Kim (`tier: 'major'`, 25%), tạm ẩn/vô hiệu hóa Phi phong nếu tụt Tài phú.
  4. **Client (`art/jx/index.ts`, `game/actors/ActorView.ts`, `state/{actor,progress}.ts`, `ui/tips/itemTip.ts`, `ui/kit/tooltip.css`, `ui/windows/{shop,tradeConfirm,character}.ts`):** vẽ lớp áo choàng `Mantle` (part 16 theo `JX_SORT`), hiển thị **Tài phú** trên F3, click/chuột phải trong hành trang tự mặc vào ô `mantle` F3 + cập nhật thuộc tính, **hover** (Mobile chạm) hiện ảnh preview mặt trước/sau mặc lên nhân vật; hộp xác nhận mua hỗ trợ `KNB`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run build` (thành công), `node --import tsx --test tests/mantle-fortune.test.ts` (3/3 pass). Cần restart server và reload client để nhận tính năng mới; chưa kiểm gameplay/native/mobile thật. Không commit/push.

## 2026-11-19 · Hoàn tất commit từng phần trên main

- USER yêu cầu commit từng phần, không branch mới; đã hoàn tất trên **main**, không push.
- `1030f6e` — runtime Boss: HP, pose/nhịp, home radius, cấp kỹ năng chính xác, hệ số sát thương/độc và giảm hiệu ứng; validation/Apply response; test combat/damage và docs công thức.
- `5b55356` — công cụ: chọn riêng/phái/kết quả lọc, chỉnh chung/giữ riêng, picker kỹ năng và thêm150đúngphái, HP/nhịp/hệ số/giảm hiệu ứng; xác nhận server và test Apply.
- `a147e85` — snapshot config USER đã lưu (44boss có nhịp,2HPriêng,4bộchiêucấpcốđịnh), JSON/TS khớp và validation đạt, không tự đổi giá trị.
- **Mốc nghiệp vụ cuối `a147e85`; commit checkpoint tài liệu này đứng ngay sau mốc đó.** Đây là ngoại lệ có chủ ý khi đối chiếu git log với CURRENT: tài liệu không tự ghi hash của chính nó.
- Kiểm cuối đạt: typecheck/build,16test Boss+20effects+12speed (48test), git diff --check; graph staged cho từng phần không partial/truncated trong kết quả, runtime/tool critical do engine/apply chung và đã có test/browser trước. Index có giới hạn phủ luồng nên không coi nó là bằng chứng đầy đủ; config có1symbol/0flow đã đối chiếu nguồn/parity/test.
- Thư mục làm việc dự kiến sạch sau checkpoint; không còn code chờ commit của lượt này. Không áp dụng/reset server/DB/asset thật. Chưa kiểm native/gameplayWS trong lượt commit; browser desktop/mobile đã kiểm ở các lượt triển khai dưới đây.

## 2026-11-19 · Đã commit công cụ Boss

- `1030f6e` runtime/shared/server và test combat/damage; `5b55356` tool chọn riêng/nhóm, picker kỹ năng150, hệ số sát thương, giảm hiệu ứng, kiểm xác nhận Apply và test integration.
- main, không branch/push. Đã làm mới index và phân tích staged tool45symbol/24flow, không partial/truncated trong kết quả detect_changes; index có giới hạn truy vết luồng nên kiểm chứng thêm bằng test/browser đã ghi ở dưới.48test/typecheck/build đạt.
- Còn commit riêng config USER:44boss có nhịpđánh,2HPriêng,4bộchiêucấpcốđịnh; không sửa giá trị.

## 2026-11-19 · Đã commit phần runtime Boss

- Commit `1030f6e`: cấu hình HP/nhịp/phạm vi/kỹ năng/hệ số sát thương/giảm hiệu ứng, server thực thi và trả thông số Apply, test combat/damage cùng docs công thức. Commit trên main, không tạo branch/push.
- Graph staged đủ53symbol/18flow (không partial/truncated), critical do engine chung;48test/typecheck/build đạt. Tiếp theo commit tool rồi cấu hình USER.

## 2026-11-19 · Đóng gói commit theo phần trên main

- USER yêu cầu commit từng phần, không tạo branch. Nhánh main, mốc trước commit3186ae7 khớp checkpoint.
- Chia phạm vi: (1) runtime/shared/server + test combat/damage và tài liệu công thức; (2) tool UI chọn riêng/nhóm/kỹ năng + xác nhận Apply và test/tool docs; (3) config.json/config.ts do USER đã chỉnh. Không push.
- Kiểm cuối: typecheck/build,16Boss+20effects+12speed; cấu hình JSON/TS phải khớp và hợp lệ. Giữ thay đổi USER, không tự đổi số liệu hoặc áp dụng lại game.

## 2026-11-19 · Hệ số sát thương và giảm thời gian chịu hiệu ứng của Boss

- USER duyệt damagePercent riêng/nhóm nhưHP/tốc; mặc định100%,1–10000%. Owner multiplier qua refreshMonsterCombat→SkillEngine.strike cho direct/child, độc nhân tick một lần lúcgắn trướcgiảm/trần, khôngnhânlạikhi tick/không tăng heal/phảnđòn/duration.
- USER xác nhận chỉ chỉnh hiệu ứng boss phải chịu. controlReduction hurt0–100(default60),cold0–77,stun/poison0–95(default0); hurt→hitRecover, các mức khác cộng bag rồi passive/state, giữ công thức/trần. Tool có riêng từngboss và chếđộGiữ/Đặtchung4mức, vẫn sửa riêng saubatch. Apply kiểm hệ số/mứcgiảm server trả, tránh success với servercũ.
- 16test Boss damage/combat/apply/resistance đạt (realengine skill1/1055/1066 ở50/100/150/200, poisonthật, cácduration50%, giới hạn/olddefault);20effects+12speed/typecheck/build đạt. Chromium1440/390 batch2boss,invalidcold78,riêngdamage200/hurt100,lưu/reload,giữbosskhác/0JSerrors/khôngtrànngang, ảnhđãxem. Configtest riêng /tmp/jx-boss-controls-check, khôngsửa configthật hoặc apply2567; chưa gameplayWS/native.
- Cập nhật README/formulas/AGENTS, HEAD3186ae7 khớp checkpoint. Chưa commit/push, giữ thay đổi và config USER có sẵn.

## 2026-11-18 · Cài kỹ năng Boss riêng/nhóm và thêm chiêu150 đúng phái

- USER yêu cầu thêm cài skill do chưa thấy boss dùng chiêu150. Xác minh0boss trong config hiện tại có chiêu150; AI chỉ chọn attack đã gán, không có chặn cấp150 riêng cho monster. Không tự sửa config thật (USER đang chỉnh song song).
- Tool thêm dialog chọn chiêu/icon/tìm tên/lọc phái/150/cấp luyện, thêm/bỏ và Hủy/Esc không đổi. Chỉnh riêng hoặc thay cùng danh sách cho nhóm; preset thêm150theophái giữ chiêu/cấp đã có, không trùng, báo skip phái thiếu. Lưu/Áp dụng cũ, vẫn chỉnh riêng sau cập nhật nhóm.
- skillLevelsFixed:true cho danh sách chỉnh qua editor/preset để monsterAt không tự scale cấp đã chọn. Boss cũ chưa sửa giữ scale cũ. Backend kiểm1–32chiêu, mã/cấp/trùng/ít nhất1attack; API apply xác nhận lại danh sách và cấp thực nhận để chặn game cũ.
- 11test Boss combat/apply/resistance đạt: World/spawn/SkillEngine thật sinh1055/1056/1057 đúng cấp20/16/11 và AI phát cast1055; chặn invalid/level/trùng và phản hồi game sai skill. Typecheck/build đạt. Chromium1440/390 kiểm edit/cancel/Esc/invalidlevel/lưu/reload, batch150đúngphái/giữcấpcũ, batchthaylist/giữbosskhác;0JSerror/khôngtrànngang, ảnh đã xem. Navtest tổnghợp/configtest riêng /tmp/jx-boss-skills-check; chưa gameplayWS/native. HEAD3186ae7, chưa commit/push.

## 2026-11-18 · Chọn nhiều Boss theo từng con/môn phái và chỉnh chung HP/nhịp đánh

- USER xác nhận HP/nhịp đã hoạt động; yêu cầu checkbox từng boss/phái và giữ chỉnh riêng. Thêm lựa chọn độc lập ô bật xuất hiện, chọn môn phái trong kết quả hiển thị/chọn kết quả lọc, trạng thái một phần, bộ đếm cả boss ẩn và bỏ chọn tất cả. Lọc giữ lựa chọn, không làm dirty cấu hình.
- Panel chung cho HP/attackCooldown, mặc định Giữ từng Boss; HP có xóa override về Theo cấp. Cập nhật chỉ chép giá trị đã chọn vào bản nháp của các ID tích chọn (kể cả bị ẩn), vẫn chỉnh riêng ở từng dòng. Giữ Lưu/Áp dụng, không đổi config thật/server/gameplay. Giữ mở phần combat khi render lại.
- Chromium1440×1000/390×844: chọn riêng/phái/lọc, trạng thái một phần, giữ IDẩn, chặn số sai, cập nhật đúng2boss/giữ enabled và boss khác, chỉnh riêng sau cập nhật nhóm, lưu file thử, xóa HP về theo cấp/giữ tốc riêng đều đạt;0JSerror/không tràn ngang, ảnh đã xem. Typecheck/build đạt. Cấu hình thử riêng /tmp/jx-boss-combat-check, chưa kiểm native. HEAD3186ae7, chưa commit/push.

## 2026-11-18 · Khắc phục nhịp đánh Boss không đổi sau Áp dụng

- USER báo HP/nhịp đánh chưa thấy đổi. Config thật đã có Huyền Giác #740 HP500000/attackCooldown0,2; giữ nguyên giá trị USER. HP mặc định cấp150 là426600. Xác minh HP đi đúng qua reloadSpawns→updateSlots→Actor.hp/maxHp; chưa kết luận trạng thái bản game USER trước lúc sửa.
- Lỗi nhịp đánh: AI nextAttack đọc0,2s nhưng castTiming/SkillEngine vẫn khóa pose1250ms. Thêm attackCycleMs chỉ khi boss có cấu hình attackCooldown rõ ràng, dùng cho pose/primary release/actionMs; giữ multiplier tốc độ/băng và cooldown riêng, player/BossXanh/boss thiếu override không đổi timing.
- API reload trả combatTuningVersion và thông số định nghĩa thực nhận; tool chặn server cũ hoặc HP/chu kỳ/phạm vi sai, hiện HP/chu kỳ xác nhận và nhắc boss sinh lại theo lịch. Không bấm áp dụng vào server2567 của USER. Browser dùng mock game/cấu hình riêng4588/4589; hình1440/390 đã xem, kiểm xác nhận500000/200ms và servercũ báo restart đạt.
- Kiểm:10test Boss combat/apply/resistance,12test speed,20test effects, typecheck/build đạt. Test effects-render vốn thiếu hai dependency trackBasePercent/getActiveSpeedConfig trong VM; bổ sung đúng helper để kiểm hồi quy, không sửa renderer. Test mới dùng World/spawn/SkillEngine thật trên nav tổng hợp, đo AI200ms và Actor.actionMs200, HP500000; chưa kiểm gameplay qua WebSocket/native. Không commit/push. HEAD3186ae7.

## 2026-11-18 · Boss Hoàng Kim: HP riêng, nhịp đánh và phạm vi hoạt động

- USER duyệt bổ sung trong công cụ Boss. Thêm hp/attackCooldown/leash tùy chọn, xác minh phía server; dữ liệu cũ giữ HP theo cấp, nhịp1,2giây và radius1100. HP riêng đi xuyên monsterAt vào spawn, không bị công thức cấp ghi đè.
- AI trước đây bỏ leash với mọi boss. Boss cấu hình Hoàng Kim nay quay về khi bản thân hoặc mục tiêu ngoài bán kính isometric tính từ home, giữ returning tới gần home; không thay Boss Xanh. Cần restart server/tool và reload trang để nhận mã mới, sau đó Lưu/Áp dụng theo luồng cũ. Chưa áp dụng vào game thật/đổi config boss thật.
- 8 test boss combat/resistance đạt; typecheck/build đạt. Chromium1440×1000 và390×844 kiểm nhập/lưu/reload/xóa HP tùy chọn, không tràn ngang/không JSerror; config/drop file thử riêng /tmp/jx-boss-combat-check, ảnhdesktop/mobile đã xem. Chưa kiểm native hoặc trận đánh gameplay thật. README tool cập nhật, chưa commit/push.
- HEAD hiện3186ae7 (đã đổi từ9d9b4e0 trong lúc phiên chạy bởi công việc khác); giữ mọi thay đổi đồng thời.

## 2026-11-18 · Sửa hiệu ứng & tầng chiêu 80/150 các môn phái (đã commit)

- **USER yêu cầu commit** phần sửa animation/FX, tầng chiêu 2/3 và tuning chiêu 80/150 (không tạo branch mới, không push).
- **Nội dung gồm:**
  1. `packages/shared/src/skills/core/types.ts`, `engine/SkillEngine.ts`, `index.ts`, `common/missile-tuning.ts`, `common/skill-overrides.ts`: Thêm `homingDelay` (bay song song 5 tick trước khi bẻ góc vào quái cho Cái Bang `#357`, `#359`, `#1074`); nhánh `rangeDmg` phát `mend` (`c: 1`) khi chạm mục tiêu (khắc phục mất FX va chạm `#1055` Đại Lực Kim Cang Chưởng); `autoExplode` khi `area()` trúng mục tiêu phát `event('collide')` và `mend` (`c: 1`) (Côn Lôn `#372`, `#1080` mở tầng 2, `#1108`/`#370` dùng cột lốc `skill/fx/ac0e461d`, `#375`/`#387` bổ sung `vanish` FX); Thiên Vương `#1060` (`childNum: 2, genData: 5`, đạn `#350` `speed: 24, life: 6`); Đường Môn `#302`/`#1070` tăng tốc xoay (`tpf: 1` / `0.5`); Ngũ Độc `#1067` (`move: 1, colVanish: false` bay thẳng xuyên quái); Cái Bang `#1074` (3 tia song song); Võ Đang `#365`, `#1078` (`wait: 1`, `life: 36`/`45`); Thúy Yên `#1063` (3 tia tỏa góc ~10° `form: 2, childNum: 3, p1: 1.8`).
  2. `apps/client/src/game/fx/SkillFx.ts`: Tính độ cao `z(t)` cho đạn rơi thẳng (`zSpeed < 0`, khắc phục Thiên Nhẫn `#362` đứng trên không) và đồng bộ `homingDelay` trong `move()`.
- **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run build` (thành công), `SkillEngine` harness kiểm tra các kịch bản đạt. Cần restart server và reload client.

## 2026-11-18 · Demo restyle Hành trang / Trang bị & Thuộc tính

- USER yêu cầu restyle hai dialog theo ảnh. Chỉ sửa `demo/`: khung gỗ mun, viền đồng mảnh, header/close thống nhất, tab son đỏ, nền ô trung tính. Hành trang5trang/6×10, ví và4action; nhân vật chia thuộc tính/trang bị, giữ các số liệu mẫu để xem thiết kế.
- Đọc inventory.ts/css và character.ts, trích subset icon trang bị từ ITEMS bằng prepare-game-data.ts. Demo có chọn món/chuyển trang/Xếp phản hồi, nút cộng điểm khóa khi0, nút Vật phẩm chuyển dialog. Chưa drag-drop/tooltip đầy đủ hoặc nối game thật.
- JS syntax đạt; Chromium kiểm mở2dialog,5tab,chọnmón,nútVậtphẩm,màn390 không tràn rộng;0JS/HTTPerrors; đã xem ảnh desktop. Không sửa UI/game/assets gốc, không commit/push. Chờ USER góp ý.

## 2026-11-18 · Demo gameplay toàn cửa sổ

- Theo USER: bỏ thanh menu chuyển màn ngoài game, gameplay phủ kín cửa sổ; menu Hệ thống/Esc có Tiếp tục, Đổi nhân vật, Thoát về đăng nhập. Chỉ đổi demo, không đổi preset renderer game thật.
- Chromium kiểm phủ đúng viewport1440×900/1280×720/390×844, không tràn ngang; kiểm chuyển về chọn nhân vật/đăng nhập qua Hệ thống. Sửa ánh xạ Escape cho demo; không commit/push.

## 2026-11-18 · Demo redesign gỗ mun – son đỏ (chưa commit)

- USER yêu cầu khảo sát code hiện tại và tạo demo HTML/CSS đủ login/chọn/tạo nhân vật/gameplay trong `demo/`, tái sử dụng asset gốc. HEAD `0b82438` khớp checkpoint; giữ nguyên sửa `gm.ts` có sẵn.
- Demo độc lập buildless, cổng5198; asset subset riêng, animation idle theo metadata/anchor; tạo theo hệ/giới tính, phái lọc từ FACTIONS; HUD trên mỏng, thuốc trái/chat-tiện ích giữa/chiêu phải, minimap footer tọa độ/nút. README ghi nguồn, review UI, lệnh chạy/tái tạo và giới hạn.
- Chromium headless đủ 4 màn: login mẫu, chọn/tạo nữ Thủy, tạo tên/chuyển gameplay, Auto, chat textContent và dialog; 390/768/1280 không tràn ngang, 0 pageerror/HTTP lỗi; đã xem ảnh desktop. JS syntax và typecheck đạt. Gameplay DOM minh họa khung1280×720fit, chưa gameplay/server/native/mobile thật, mobile HUD chưa tối ưu chạm.
- Không sửa code game/DB/assets gốc, không commit/push. Chờ USER xem và góp ý demo, chưa duyệt tích hợp.

## 2026-11-18 · Tối ưu tốc độ phản hồi Auto, `autoManualPauseMs` (150ms) & sửa URL GM Tool (đã commit)

- **USER yêu cầu commit** phần sửa lỗi URL `/api/exp-elixir` trong GM Tool, tối ưu tốc độ đánh quái/buff/nhặt đồ và biến `autoManualPauseMs` (không push).
- **Nội dung gồm:**
  1. `apps/client/src/ui/windows/gm.ts`: Dùng `SERVER_URL` (`:2567`) cho `/api/exp-elixir` và `/api/dev/speed` kèm parse JSON an toàn, sửa lỗi `Unexpected end of JSON input` khi bấm Lưu hệ số EXP.
  2. `apps/server/src/world/{entity,commands,players}.ts`: Thêm `Sim.queuedMove` để `commandMove` lúc `w.now < sim.castUntil` không bị rớt lệnh, chạy ngay khi hết pose đánh.
  3. `packages/shared/src/auto/{AutoPlay,settings}.ts`, `apps/client/src/ui/windows/auto.ts`, `tools/bots/ui/BotPanel.ts`, `tests/auto-behavior.test.ts`: Giảm `WALK_GAP_MS` (`300ms`), `STALL_MS` (`2500ms`), `BUFF_GAP_MS` (`350ms`), `PICKUP_WAIT_MS` (`1500ms`), mở khóa `waitForUtility` ngay khi hết pose/idle; thêm `autoManualPauseMs` (mặc định `150ms`) chờ đi tới đích (`anim !== 'run'`) rồi đánh ngay.
- **Kiểm tra:** `npm run test:auto` (63/63 pass), `npm run typecheck` (0 lỗi), `npm run build` (thành công). Cần restart server và reload client.

## 2026-11-18 · Xếp chồng thuốc, Auto sắp xếp hành trang & Tiên Thảo Lộ (đã commit)

- **USER yêu cầu commit từng phần code** (không push).
- **Nội dung gồm 3 phần:**
  1. **Xếp chồng vật phẩm, giới hạn 50 bình thuốc, tách & kéo đè gộp (`stack-config.ts`, `bag.ts`, `drops.ts`, `inventory.ts`, `stash.ts`, `tradeConfirm.ts`, `slot.ts`, `ports.ts`)**: Cấu hình xếp chồng tập trung (`STACK_LIMITS_BY_KIND`, `STACK_LIMITS_BY_ID`, `ItemDef.maxStack`), trần 50 bình thuốc toàn hành trang, `splitStackInGrid` / `C2S.bagSplit` (nút `Tách` & `Shift+Click`), kéo đè cùng loại tự động cộng dồn, hiển thị `.qty` ở ô hành trang/rương và thanh `1–9`.
  2. **Auto tự động sắp xếp hành trang (`AutoPlay.ts`, `settings.ts`, `auto.ts`, `WorldScene.ts`, `BotClient.ts`, `BotPanel.ts`)**: Thêm tùy chọn `autoSort` (mặc định bật) để tự gộp/sắp xếp toàn hành trang (`page: -1`) khi túi phân mảnh không đủ chỗ nhặt đồ hoặc sau khi bán đồ thừa.
  3. **Tiên Thảo Lộ & Tiên Thảo Lộ đặc biệt (`elixirs.ts`, `items.ts`, `shops.ts`, `describe.ts`, `db.ts`, `index.ts`, `MapRoom.ts`, `progress.ts`, `gm.ts`, `status.ts`)**: Thêm 2 vật phẩm với sprite gốc (`xiancaolu.webp`, `xiancaolu-sp.webp`, gitignore) vào Kỳ Trân Các, nhân EXP đánh quái theo hệ số cấu hình (`EXP_ELIXIR` lưu bền vững trong `db.json` qua `/api/exp-elixir` và tab GM Tool), và hiển thị icon đếm ngược dưới danh sách skill góc trên bên trái (`#hud-elixir`).
- **Kiểm tra:** `tests/potion-stack-and-autosort.test.ts` (6/6 pass), `npm run test:auto` (62/62 pass), `npm run typecheck` (0 lỗi), `npm run build` (thành công). Cần restart server và reload client.

## 2026-11-17 · Bổ sung 10 cấp vũ khí Triền Thủ thường/xanh vào bảng rơi đồ & sprite mặt đất (đã commit)

- **USER yêu cầu commit** phần bổ sung vũ khí Triền Thủ (`melee-6-1..10`) vào vật phẩm thường/xanh rơi từ quái và sprite rơi mặt đất (không push), nền `20d35a3`.
- **Nội dung gồm:**
  1. `packages/shared/src/items/extra-items.ts`, `items.ts`, `index.ts`: Thêm `EXTRA_ITEMS` (`melee-6-1..10`, từ `meleeweapon.txt` dòng 61–70 của `volam-shxt`, dùng chung giới hạn thuộc tính đồ xanh `melee` trong `magicattrib.gen.ts`) và `extraGroundObjSprite` (dùng chung sprite rơi mặt đất `obj_zb_014` / `obj_zb_013` với Bao tay, cùng sprite tương ứng cho `gold-ext-532..536`).
  2. `packages/shared/src/formulas/drops.ts`: Thêm `resolveMeleeParticular` chia đều `1/7` xác suất rơi `particular = 6` (Triền Thủ) trên các bảng rơi có đủ 6 loại vũ khí cận chiến gốc (`0..5`).
  3. `apps/client/src/ui/windows/forge.ts` & `apps/client/src/game/actors/GroundView.ts`: Thêm `'Triền thủ'` vào danh sách Thợ Rèn; dùng `extraGroundObjSprite` làm fallback trước `def?.icon`.
  4. **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run build` (thành công), `tests/drop-config.test.ts` (7/7 pass).

## 2026-11-17 · Bổ sung Bộ Mộng Long mở rộng (9 món, gồm Triền Thủ) (đã commit)

- **USER yêu cầu commit** phần bổ sung 5 món Mộng Long mở rộng gộp vào Bộ Mộng Long (`suite: 1`) và bỏ `Mộng Long Đạt Ma Tăng hài` (`gold-5`), giữ đúng 9 món (không push), nền `4da2fc0`.
- **Nội dung gồm:**
  1. `packages/shared/src/items/gold-extra.ts` & `packages/shared/src/items/items.ts`: Thêm `EXTRA_GOLD` (`gold-ext-532..536`: Dây chuyền, vũ khí Triền Thủ `type: 6` `Mộng Long Chi Bồ Đề Tiền Thủ`, Giày, Bao tay, Nhẫn — lấy chỉ số từ `platinaequip.txt` dòng 532–536 của `volam-shxt`) gộp vào `suite: 1`, và `EXCLUDED_GOLD_IDS` lọc bỏ `gold-5` mà không sửa `gold.gen.ts`.
  2. `packages/shared/src/items/describe.ts`: Tooltip liệt kê đủ 9 món trong Bộ Mộng Long; tô xanh dòng kích hoạt ẩn khi mặc đủ `Math.min(set.pieces.length, SUITE_SIZE)` (5 món).
  3. `packages/shared/src/skills/core/types.ts` & `apps/client/src/ui/windows/token.ts`: Thêm `6: 'Triền thủ'` vào `WEAPON_NAMES`; bỏ chữ cố định `5 món` ở danh sách chọn bộ Hoàng Kim của Lệnh bài.
  4. **Kiểm tra:** `npm run typecheck` (0 lỗi), `npm run build` (thành công), runtime check `SUITES[1]` có đúng 9 món và `factionSuites('shaolin')` trả `1:Mộng Long(9)`.

## 2026-11-17 · Trích xuất và hiển thị sprite vật phẩm rơi trên mặt đất (đã commit)

- **USER yêu cầu commit** phần trích xuất và hiển thị sprite đồ rơi trên mặt đất (không push), nền `da554d4`.
- **Nội dung gồm:**
  1. `apps/client/tools/gen-ground-objs.ts` & `apps/client/package.json` (`gen:ground-objs`): Trích xuất 45 sprite `.spr` từ `objdata.txt` / `moneyobj.txt` / `ObjID` sang `public/assets/obj-items/*.webp` (gitignore) và sinh `packages/shared/src/items/ground-objs.gen.ts` (1.531 vật phẩm + 5 mốc ngân lượng).
  2. `packages/shared/src/items/index.ts` & `apps/client/src/game/actors/GroundView.ts`: Dùng `groundObjSprite(defId, amount)` vẽ sprite nhỏ trên mặt đất thay cho icon hành trang, tự căn vị trí nhãn tên theo chiều cao sprite.
  3. `tests/drop-config.test.ts`: Bổ sung test `groundObjSprite` (7/7 pass), `npm run typecheck` (0 lỗi), `npm run build` (thành công).

## 2026-11-17 · Đồng bộ 2 chiều Boss Hoàng Kim <-> drop-config và rải vị trí đồ rơi (đã commit)

- **USER yêu cầu commit** phần đồng bộ 2 chiều giữa `tools/boss` và `drop-config.json` cùng cải tiến rải vị trí vật phẩm rơi từ boss (không push), nền `cc64abb`.
- **Nội dung gồm:**
  1. `packages/shared/src/drops/config.ts` & `drop-config.json` & `packages/shared/src/bosses/config.{json,ts}`: Thêm `syncGoldenSettingsToDropConfig`, `applyDropConfigToGoldenSettings`; bỏ `rolls`/`goldRatePct` khỏi `byTier` để `tools/boss` và `goldenBoss.default` khớp 1:1; đồng bộ sẵn `dropRolls: 30`.
  2. `tools/boss/server.ts` & `apps/server/src/dev/devtools.ts`: `tools/boss` đọc `drop-config.json` khi load, ghi ngược vào `drop-config.json` khi Lưu; `/api/dev/bosses/reload` cập nhật cả `setDropConfig` trong RAM server dev.
  3. `apps/server/src/world/systems/drops.ts`: Khi rơi `> 6` món, `dropOffset` rải đều theo xoắn ốc góc vàng (`GOLDEN_ANGLE`) trong phạm vi bán kính `200–250` px để tên vật phẩm không đè lên nhau.
  4. Tài liệu & test: `docs/formulas/drops.md`, `tests/drop-config.test.ts` (6/6 pass), `npm run test:map-manager` (9/9 pass), `npm run typecheck` (0 lỗi), `npm run build` (thành công).

## 2026-11-17 · Cấu hình tỉ lệ rơi đồ theo loại quái/boss (đã commit)

- **USER yêu cầu commit** phần cấu hình tỉ lệ rơi trang bị, ngân lượng, đồ xanh và vật phẩm đặc biệt theo từng nhóm/boss (không push), nền `892016f`.
- **Nội dung gồm:**
  1. `packages/shared/src/drops/drop-config.json` & `config.ts`: Hỗ trợ tách cấu hình `normal`, `blueBoss`, `goldenBoss` (`default` + `byTier`) và `overrides[monsterId]`, giữ đồng bộ tỉ lệ Boss Hoàng Kim từ `tools/boss`.
  2. `packages/shared/src/formulas/drops.ts` & `packages/shared/src/bosses/index.ts`: Thêm `rollEquipmentFromTable`, `rollMoneyWithProfile`, `rollGoldenBossItemWithRates`.
  3. `apps/server/src/world/systems/drops.ts`: `dropLoot` dùng `resolveDropProfile`, tung đủ `rolls`, tung bù nếu thiếu `minItems`, áp `luckBonus`, `moneyRatePct` và `moneyMul`.
  4. Tài liệu & test: `packages/shared/src/drops/README.md`, `docs/formulas/drops.md`, `docs/architecture.md`, `tests/drop-config.test.ts`.
- **Kiểm tra trước commit:** `node --import tsx --test tests/drop-config.test.ts` (4/4 pass), `npm run typecheck` (0 lỗi), `npm run build` (thành công). Cần restart server để áp dụng cấu hình mới.

## 2026-11-17 · Commit Bảng xếp hạng theo USER

- USER yêu cầu commit phần Bảng xếp hạng Cấp độ/Tài phú, không push. Commit `feat(rankings): add level and wealth leaderboards`, nền82fc6ba; checkpoint này nằm trong commit đó.
- Stage riêng icon/dialog, HTTP API đăng nhập/cache60s, kiểu dữ liệu shared, tests/rankings.test.ts và tracking GD9. Giữ ngoài commit toàn bộ thay đổi drops/bosses/docs kiến trúc đồng thời.
- Lượt triển khai đã đạt typecheck/build,5/5test và browser module thật với dữ liệu mẫu; chưa kiểm gameplay/native/mobile thật. Cần restart server/reload client. Không có quyết định chờ USER.
- Kiểm lại chính xác bản index trong snapshot độc lập (workspace shared trỏ snapshot): typecheck/build và5/5test đạt. Build snapshot không chép assets gitignore nên có cảnh báo URL ảnh resolve lúc runtime, cùng cảnh báo chunk lớn; không sinh/sửa assets. Staged diff-check đạt.

## 2026-11-17 · Bảng xếp hạng Cấp độ / Tài phú (chưa commit)

- USER bỏ Lực chiến/Binh giáp, giữ Cấp độ và Tài phú. Đã thêm icon cúp SVG cạnh GM/Kỳ Trân Các, dialog dùng khung game hiện có, hai tab, lọc môn phái, Top100, tô hàng nhân vật hiện tại; trạng thái tải/rỗng/lỗi và hỗ trợ chuyển tab bằng phím.
- API /api/rankings yêu cầu đăng nhập, kiểm kind/faction, chỉ trả dữ liệu công khai. Snapshot toàn server gồm offline từ DB và giá trị live từ LIVE_WORLDS, cache60s dùng chung hai tab/lọc. Cấp giảm dần→EXP→ID ổn định; Tài phú tiền túi giảm dần→ID, không cộng tiền rương tài khoản/KNB/giá trị đồ. Cùng cấp nên so EXP tương đương so phần trăm EXP. Không có Binh giáp hoặc công thức sức mạnh.
- typecheck/build đạt (cảnh báo chunk lớn có sẵn); tests/rankings.test.ts5/5 gồm sort/filter/top100/live overlay/legacy wallet/HTTP thật với DB tạm, auth401/query400/cache/public fields. Browser thật IAB trên5187 dùng module Quickbar/RankingsWindow production và API dữ liệu mẫu: click icon/mở/chuyển hai tab/lọc Nga My/đóng; xem screenshot khung1280 thu vừa. Không tuyên bố đã kiểm phiên gameplay thật hoặc thiết bị Mobile/native. Preview tạm đã gỡ, server thử đã dừng; không đụng2567/5173 hoặc DB thật.
- Shared web UI/HTTP dùng chung Web/Desktop/Mobile, không đổi preset/render. Cần nạp lại server và reload client để nhận tính năng. Giữ toàn bộ thay đổi drops/bosses đồng thời; HEAD82fc6ba; không commit/push. Không còn chờ duyệt công thức Binh giáp.

## 2026-11-17 · Đề xuất Bảng xếp hạng (chờ duyệt công thức)

- USER yêu cầu icon mở Bảng xếp hạng gồm Cấp độ, Tài phú, Lực chiến/Binh giáp. Sau làm rõ, USER chọn Tài phú theo ngân lượng, Binh giáp theo trang bị cá nhân và yêu cầu đề xuất công thức trước. Chưa triển khai UI/server hoặc tạo icon.
- Đã kiểm nguồn: chưa có hệ thống ranking; CharacterRecord có level/progress/money/equip; stashMoney thuộc tài khoản, không thuộc từng nhân vật. HUD dùng Quickbar và Dialogs, giữ preset game hiện tại.
- Đề xuất: level giảm dần, hòa so tiến độ EXP; tài phú dùng tiền túi từng nhân vật (không cộng rương tài khoản vào nhiều nhân vật); Binh giáp = tổng điểm thuộc tính trang bị đang mặc đã chuẩn hóa theo mốc chuẩn và trọng số cấu hình, chỉ dòng đang kích hoạt, không điểm cộng màu/cấp đồ riêng. Đây là công thức CHỌN mới chưa duyệt, không phải công thức JX gốc. Bao gồm ngựa đang trang bị độc lập lên/xuống ngựa; loại đồ chỉ đổi hình không có chỉ số. Đề xuất Top100, lọc phái, dữ liệu toàn server kể cả offline, server cập nhật định kỳ60s.
- HEAD82fc6ba khớp checkpoint đầu; giữ thay đổi drops/bosses có sẵn, không sửa DB/assets, không commit/push. Chờ USER duyệt quy tắc, nhất là tiền rương và trọng số Binh giáp, rồi mới triển khai. Chưa chạy test vì chỉ khảo sát/ghi tracking.

## 2026-11-17 · Sửa lỗi hào quang Vô Hình Độc, tỉ lệ figure chọn nhân vật, GM Tool tốc độ, ngựa khi load & dialog (đã commit)

- **USER yêu cầu commit** toàn bộ các sửa đổi hiện tại (không push).
- **Nội dung commit gồm:**
  1. **GM Tool thử nghiệm tốc độ (`apps/client/src/ui/windows/gm.ts`, `gm.css`, `quickbar`, `devtools.ts`, `MapRoom.ts`, `speed.ts`, `ActorView.ts`...)**: Cho phép tùy chỉnh tốc độ chạy/đánh trực tiếp, chỉnh sửa bảng mốc `SPEED`, lưu/reset và trích xuất mã TS.
  2. **Nới lỏng biên kéo dialog (`apps/client/src/ui/kit/dialog.ts`)**: Cho phép kéo dialog chìm ra ngoài viewport (giữ safe margin 60px ngang, 32px tiêu đề).
  3. **Sửa lỗi tốc độ ngựa khi mới load (`apps/server/src/world/players.ts`)**: Khởi tạo `sim.a.horse` và `sim.a.mounted` trước khi gọi `applyEquipment(sim, true)`.
  4. **Sửa lỗi hào quang Vô Hình Độc (`packages/shared/src/status/states.ts`, `SkillEngine.ts`)**: Hào quang gây hại (`kind === 'debuff'`) chỉ gắn trạng thái hiển thị (`visualOnly: true`) lên chủ thể, không áp dụng thuộc tính trừ `-50%` tốc chạy vào bản thân người chơi.
  5. **Sửa độ cao nhân vật ở màn hình chọn (`apps/client/src/ui/screens/figure.ts`)**: `showFigure()` chỉ scale theo chiều cao (`el.clientHeight / art.idleHeight`) để vũ khí ngang rộng (như Thiếu Lâm) không làm thu nhỏ nhân vật.
- **Kiểm tra trước commit:** `npm run test:speed` (12/12 pass), `npm run typecheck` (0 lỗi), `npm run build` (thành công). Không push theo quy định.

## 2026-11-17 · Commit quản lý kịch bản bot và quay lại bãi theo USER

- USER yêu cầu commit, không push. Commit chứa checkpoint này: `feat(bots): persist scenarios and restore training return positions`, nền4733032/main.
- Gồm giữ gán kịch bản sau dừng, chạy tiếp/thẻ play-pause, cờ đội trưởng, Auto2tùy chọn, điểm nhớ server và Xa phu; test/tài liệu đi kèm. Giữ riêng GM/tốc độ/ngựa/dialog đang có trong working tree; các file chung được stage riêng từng phần, không đưa DB/mẫu/assets vào commit.
- Kiểm chính xác bản index qua snapshot riêng /tmp/jx-bots-commit-snapshot: typecheck/build đạt; Auto62/62; bots27/28, failduynhấtpresetthiếucap-40-69.json từtrước. Không khôi phục mẫu bị xóa. WS/browser thật đã kiểm lượt triển khai ở dưới; không chạy lại trận game thật trong lượt commit.
- GitNexusCLI1.6.12 đã refresh graph/FTS/PDG tớiHEAD4733032; runnerIdentityStatuscurrent/incompleteReasons[]. detect_changes staged bản JSON đầy đủ227symbol/46flow, khôngpartial/truncated; riskcritical doactor/MapRoom/Auto/runner/UIentrypoints, đối chiếu diff và các ca test/WS/browser trước. Danh sách process của analyzer có giới hạn toàngraph nên không coi thiếu flow là chứng minh không ảnh hưởng; staged offsets khác working tree GM nên đối chiếu vịtrí nguồn trực tiếp.
- Không commit phần GM, tốc độ, sửa ngựa khi đăng nhập, kéo dialog, không push. Cần nạp lại server/runner/tool/client để nhận mã mới.

## 2026-11-17 · Sửa lỗi điểm tốc độ ngựa không được cộng khi mới load game theo USER

- USER phản ánh lúc mới load game, nếu nhân vật đang cưỡi ngựa thì không thấy điểm tốc độ của ngựa được cộng vào nhân vật; phải xuống ngựa, lên ngựa lại mới được cộng.
- Nguyên nhân: `apps/server/src/world/players.ts` trong hàm `addPlayer` gọi `applyEquipment(sim, true)` trước khi gán `sim.a.mounted = !!sim.a.horse && !!char.mounted`. Tại thời điểm `applyEquipment` chạy, `sim.a.mounted` vẫn là `false` nên hàm `equipmentBag` đã bỏ qua ô Ngựa (`if (slot === 'horse' && !mounted) continue;`), dẫn đến `sim.combat`, `sim.stats` và `sim.moveScale` ban đầu bị tính thiếu ngựa. Chỉ khi gọi `setMounted` (xuống/lên ngựa lại), `refreshStats` mới được chạy với `mounted = true`.
- Khắc phục: Khởi tạo `sim.a.horse` và `sim.a.mounted` từ record nhân vật trước khi gọi `applyEquipment(sim, true)`. Khi vào game hoặc đổi map, `applyEquipment` nhận diện `sim.a.mounted = true` ngay từ đầu, cộng đầy đủ `fastwalkrun_p` và các thuộc tính của ngựa vào `bag` và đồng bộ chính xác xuống Client qua `S2C.stats`.
- Kiểm thử: Viết unit test xác thực tại `tests/gm-speed-tuning.test.ts` (kiểm tra `mounted = true`, `fastwalkrun_p` có mặt trong `sim.combat.bag` và `moveScale > 1.0` ngay từ `addPlayer`). Toàn bộ 11/11 test `test:speed` pass, `typecheck` 0 lỗi, `build` thành công. Chưa commit/push theo quy định.

## 2026-11-17 · Triển khai Auto quay lại điểm luyện công và Xa phu (chưa commit)

- USER duyệt tách2tùy chọn, nhớmap/tọađộ, Xa phu và botcũ ởthành; testkỹ/chưacommit. HEAD4733032 khớp checkpoint. Giữ mọi thay đổi bot/GM/dialog trước, không commit/push hoặc sửa DB/mẫu/assets thật.
- autoReturnTraining mặc địnhtrue, normalizeAuto/normalizeBotScenario tự bổ sung cho dữliệucũ, false rõràng được giữ; autoMap giữ cấp. Auto town ưu tiên returnPrevious nếu bậtquaylại, nếuchỉautoMap thìchọncấp, tắtcảhai chờ. Mua thuốc được phép vềthành khi bật mộttronghai; autoRevive chỉhồisinh. CảWorldScene vàBotClient gửi returnPrevious cho train.
- Server world/trainingReturn.ts: ghi CharacterRecord.trainingReturn khi transfer bãi hợplệ→thành, dùngchoThổĐịaPhù/Auto/teleport/hồisinh. Kiểm map/tọađộ/quyền mapbot, snapToMap giữđúngđiểm khiđứngđược; bịchặn tìmđiểmđứnggầnnhất/thôngbáo; mất/tắt/hỏng hoặcngoàilist thìbáolỗi/khôngâmthầmđổicửamap. Thành→thành/bãi→bãi khôngghiđè. Botcũ chưađiểm bootstrap bãi hợp lệ trongsetup.maps; khôngcóbãi thìgiữthành/báolỗi, khôngfallbacktoànserver. Người thường thiếuđiểm chỉfallbacktheocấp nếubậtautoMap.
- StatsMsg owner-only trảđiểm; Xa phu có Trở lại + map/tọađộ, khóakhichưađiểm/ngoàithành/maptắt, serverchặntrọngthương. UIAuto vàtoolbot cóhaioption/nhãn hồi sinhđúngphạmvi. Shared/server/client/runner dùngchung; chưawrappernative/điệnthoạithật, viewport390game vẫngiữpresetfitUSER.
- Unit mới5ca gồm4tổhợpbậttắt/ưutiên/levelsync→levelup/townthuốc/migrationfalse, server giữtọađộ/snap/maptắt/thiếufile/tọađộhỏng/botngoàilist/khôngghiđè/đọcDBởprocessthứhai. test:auto62/62, typecheck/build/diffcheck đạt; warningchunkcũ. test:bots27/28, failduynhấtpresetcũthiếucap-40-69.json đãcótừtrước, khôngkhôiphụcmẫuUSER.
- WS thật productionMapRoom trên2578/DBriêng: đi bộ rồiThổĐịaPhù tại140(5410,9620)→thành→trainreturn đúngtọađộ; teleportthành/hồisinh/đăngnhậplại giữđiểm. Botcũ thành37chưađiểm, autoMapfalse/returntrue tựvào140duynhấttronglist; vềthành rồi quaylạiđúng(5280,9600). Đãchạylạivớisourcemới nhất. Chết đượcđiềukhiểntrongharnessriêngđểkiểmluồngrespawn, khôngkhẳngđịnhtestcânbằngchiếnđấu.
- Chromiumthật client5184/game2578: Xa phu clickreturn→đúngtọađộ, ngoàithànhdisabled; Auto2checkboxđộclập/uncheck/save/reloadfalse/checktrue. Tool4589/BOTS_DIRriêng: mẫucũdefaulttrue/readonly/custom/uncheck/save/reloadfalse,1440/390khôngtrànngang/0pageerror. ĐãxemảnhXaPhu/Auto/tool; khôngnóitestnative. 2568/5174đangcóphiênthửkhác nênkhôngđụng; khôngđụnggame2567/client5173. Artifacts /tmp/jx-return-live và/tmp/jx-return-tool, logs/tmp/jx-return-*. GitNexusMCPkhôngcótrongphiên; xácminhsource/testthựctế, khôngkếtluậntừgraphcũ.
- READMEbot/docsAuto/botsguide/AGENTS cậpnhật. Cần nạplạiserver,tool,runner vàreloadclient đểbotthậtnhậnmã; khôngresetbot/khôngsửahàngloạtDB. KhôngcóquyếtđịnhcầnUSERchọn.

## 2026-11-17 · Nới lỏng biên di chuyển dialog chìm ra ngoài viewport theo USER

- USER yêu cầu cho phép các dialog di chuyển ra ngoài vùng viewport; phần dư ra sẽ biến mất hoặc chìm vào vùng biên.
- `apps/client/src/ui/kit/dialog.ts`: Cập nhật hàm `place(el, x, y)` cho phép kéo cửa sổ chìm sang trái/phải/dưới với safe margin 60px (chiều ngang) và giữ thanh tiêu đề (32px ở đáy / top >= 0), phần vượt ngoài biên viewport tự động được `#hud` cắt bằng `overflow: hidden;`. Click đúp thanh tiêu đề vẫn trả về vị trí mặc định giữa màn hình.
- Kiểm tra: `typecheck`, `test:speed` (10/10) và `build` đạt 100%. Chưa commit/push theo quy định.

## 2026-11-17 · Điều tra bot đứng Biện Kinh khi chạy kịch bản (chưa sửa)

- HEAD4733032 khớp checkpoint; giữ toàn bộ thay đổi bot/GM có sẵn. USER chỉ yêu cầu điều tra, không sửa mã/cấu hình/DB, không restart/commit/push.
- GET runner4568:16bot online (san-boss4, san-boss-ban-do-tu-nhan-to-doi12), không runner error. GET game2567 + DB xác nhận11bot map37,3map56,1map336,1map224. Cả16 setup.maps=[224,336,195,56], không37; pendingfalse. Hai scenario và auto đã lưu của cả16 đều autoMapfalse/enabledtrue.
- AutoPlay.update gặp safe chuyển town(); town() return ngay nếu !autoMap nên không gửi train, không thực hiện chuỗi mua/bán trong town. Checkbox UI ghi “Tự đổi bãi luyện công theo cấp” nhưng thực tế còn điều khiển ra bãi từ thành. BotClient.autoSettings lấy sc.auto nguyên trạng; connect dùng /api/enter-map theo map nhân vật đã lưu, không đặt lại spawn theo thiết lập khi chạy lại. placeMap chỉ dùng lúc tạo/cập nhật thiết lập.
- Mô phỏng AutoPlay production25giây trong bộ nhớ: autoMapfalse→0train, true→3train (tắt mua/bán trong harness), không tác động game thật. resolveTrainingTarget server giới hạn theo setup.maps, ưu tiên bãi hợp lệ trong danh sách. Nguồn không cho biết lịch sử nguyên nhân từng bot về thành (hồi sinh/mapfallback...), không khẳng định tất cả do chết.
- Đề xuất: bật autoMap trong kịch bản để dùng luồng có sẵn, hoặc tách chính sách bot quay lại bản đồ thiết lập khỏi tự đổi bãi theo cấp/đổi nhãn UI sau USER duyệt. Chưa áp dụng phương án nào; không thêm/tick triển khai BACKLOG.

## 2026-11-17 · Lưu kịch bản theo bot, chạy tiếp/thẻ nhóm và cờ đội trưởng

- USER yêu cầu triển khai trực tiếp; HEAD `4733032`. Checkpoint cũ chưa ghi commit này; giữ nguyên thay đổi GM/tốc độ đang có và phát sinh đồng thời. Không commit/push, không sửa DB/config mẫu/assets hoặc restart tiến trình thật.
- RunManager lưu username→scenario riêng BOTS_DIR/.assignments.json (atomic rename/gitignore), status trả cả gán và lượt chạy. Dừng giữ gán; resume gom theo kịch bản, overwrite dừng/chờ Offline rồi chạy mới, chặn bot online ngoài tool. Thẻ Kịch bản trên roster có tên/tổng bot/play-pause toàn nhóm; bảng giữ tên khi Offline. Lượt đã dừng trước cập nhật cần gán lại một lần; dùng nội dung mới nhất của file mẫu. Xóa mẫu giữ tên tham chiếu cũ, resume báo chọn mẫu khác.
- Actor.teamLeader server xác định qua refreshCamp, đổi quyền/rời/giải tán cập nhật; client vẽ cờ vàng nhỏ trên đầu, theo đầu/ngựa/khinh công, ẩn chết/culling và destroy cùng actor. Chung renderer ba nền tảng, chưa kiểm cờ trong scene game thật/native/điện thoại.
- Kiểm mới 5/5: IPC child thật với game API giả lập xác nhận stop/persist reload/resume nhiều nhóm/overwrite/toggle/không trùng; team formation/transfer/dissolve và renderer lifecycle. Typecheck/build đạt (warning chunk lớn cũ). Bộ test:bots cuối 27/28, ca còn lại thiếu templates/cap-40-69.json đã không có từ trước; không tự khôi phục mẫu USER. Khi thử renderer cũ thêm 5 ca lỗi do mock thiếu trackBasePercent từ thay đổi GM có sẵn, giữ ngoài phạm vi; test cờ riêng đạt.
- Chromium1440×1000/390×844 thật trên tool4588/BOTS_DIR riêng, API game/runner giả lập: resume/stop/giữ tên/card play-pause/nút44px/không tràn ngang/0pageerror, đã xem ảnh. Artifacts /tmp/jx-scenario-ui; log /tmp/jx-bot-scenarios-*. Không tuyên bố kiểm kết nối game thật. GitNexus MCP không có trong phiên; xác minh nguồn trực tiếp và test thay thế, không dùng graph cũ để kết luận.
- Cần khởi động lại bots:ui/server và reload client để nhận mã; không reset nhân vật. README/AGENTS/docs tổ đội cập nhật. Không có quyết định mới cần USER chọn.

## 2026-11-17 · Triển khai GM Tool thử nghiệm và trích xuất tốc độ chạy & đánh theo USER

- USER yêu cầu tạo công cụ GM tool trực tiếp trong bản production đặt cạnh Kỳ Trân Các để test trực tiếp tốc độ chạy và trích xuất cài đặt tốc độ chạy + tốc độ đánh chính xác. Yêu cầu tuân thủ đúng công thức hiện tại, sao lưu snapshot cài đặt gốc để reset lại bất cứ lúc nào, cho phép custom tốc độ người chơi trực tiếp và save cài đặt dễ dàng.
- `packages/shared/src/formulas/speed.ts`:
  + Lưu snapshot gốc `DEFAULT_SPEED = Object.freeze(structuredClone(SPEED))`.
  + Bổ sung `getActiveSpeedConfig()`, `setActiveSpeedConfig(config)`, `resetSpeedConfig()`.
  + Bổ sung `formatSpeedCode(config)` chuẩn hóa khối code TypeScript `export const SPEED = { ... } as const;`.
  + Chuẩn hóa `resolveSpeed()` tính đúng sải chân ngựa (`horseStridePixels`) khi `mounted = true`.
- `packages/shared/src/protocol.ts`: Thêm `C2S.devSpeed` và interface `DevSpeedMsg`.
- `apps/server`:
  + `apps/server/src/dev/devtools.ts`: Thêm endpoint `GET /api/dev/speed` và `PUT /api/dev/speed` (lưu vĩnh viễn vào `packages/shared/src/formulas/tuning.ts` và cập nhật live runtime).
  + `apps/server/src/net/MapRoom.ts`: Xử lý `C2S.devSpeed` (hỗ trợ `runPercent`, `attackPercent`, `mounted`, `config`, `reset`).
  + `apps/server/src/world/systems/movement.ts`, `effects.ts`, `progress.ts`: Đồng bộ `sim.devRunPercent` và `sim.devAttackPercent` với `moveScale` và `followPath`.
- `apps/client`:
  + `apps/client/src/game/actors/ActorView.ts`: Sửa lỗi tính `cycleMs` chu kỳ bước chân dùng đúng `trackBasePercent('run', getActiveSpeedConfig())` (100%) thay vì `SPEED.basePercent` (10%), khớp 100% giữa sprite bước chân và vận tốc di chuyển.
  + `apps/client/src/ui/hud/quickbar.ts` & `quickbar.css`: Thêm icon nút `GM` bên cạnh Kỳ Trân Các (`left: 666px; top: -50px`).
  + `apps/client/src/ui/windows/gm.ts` & `gm.css`: Cửa sổ `GmToolWindow` (`#gm-dlg`) với tab Tốc độ Di chuyển & Đánh gồm 3 phần: Live Test trên nhân vật, Bảng tinh chỉnh Frame/Sải chân/Quãng đường, và Cụm nút Lưu/Khôi phục gốc/Sao chép mã.
- Kiểm thử: 10/10 test `npm run test:speed` đạt 100% (bao gồm 5 test mới tại `tests/gm-speed-tuning.test.ts`), `npm run typecheck` đạt 0 lỗi, `npm run build` thành công. Chưa commit theo quy định.

## 2026-11-16 · Ràng buộc bản đồ bot theo thiết lập nhân vật và sửa AutoPlay level sync

- USER yêu cầu bot khi chạy kịch bản bắt buộc phải di chuyển trong các bản đồ thuộc thiết lập nhân vật (`char.bot.setup.map.maps`), không tự ý bị chuyển sang La Tiêu Sơn, Trúc Tơ Động, Thanh Loa Đảo.
- `AutoPlay.ts`: Sửa `leveledUp = this.level > 0 && self.state.level > this.level`. Khi mới kết nối (`this.level = 0`), việc nhận cấp ban đầu của actor chỉ là đồng bộ cấp khởi điểm, không kích hoạt giả lệnh `train(true)`. Chỉ khi thực sự lên cấp trong lúc đánh quái mới kích hoạt đổi bãi theo cấp.
- `MapRoom.ts`: Thêm `resolveTrainingTarget(sim, currentMapId, list)` xử lý `C2S.train`. Nếu nhân vật là bot có `botMaps`:
  + Đang ở một bản đồ trong danh sách thiết lập và không phải vùng an toàn: giữ nguyên bản đồ, không đổi map.
  + Đang ở vùng an toàn (về thành mua thuốc) hoặc bản đồ ngoài danh sách: chọn bãi luyện công phù hợp nhất hoặc bản đồ hợp lệ nằm trong danh sách thiết lập của bot (`setup.map.maps`), tuyệt đối không chuyển ra ngoài.
  + Người chơi thông thường không có ràng buộc bot tiếp tục dùng `bestTrainingMap` theo cấp toàn server.
- Test `tests/bot-map-confinement.test.ts` (2 ca) đạt 100%; `npm run test:auto` (57 ca), `typecheck` và `build` đạt 100%. Đã commit `fix(bots): confine bot training map to configured setup and fix initial level sync`, chưa push theo quy định.

## 2026-11-16 · Triển khai Thiên Vương nhịp riêng và tiêu hao sinh lực theo USER

- USER duyệt phương án Thiên Vương nhịp riêng và tiêu hao sinh lực, giữ nguyên tốc độ hiện tại và ngưỡng dự trữ 25% HP. Đã commit `feat(skills): implement Tianwang custom cadence and life cost`.
- Cấu hình duy nhất tại `packages/shared/src/skills/factions/tianwang/tuning.ts`: 3 nhóm nhịp fixed (500ms, 400ms, 2000/7ms), 18 chiêu tiêu hao HP với ngưỡng dự trữ 25% maxHp.
- Kết quả benchmark 10s: 34 lần cast, 170 hit (đủ 5 hit/combo), tiêu hao 2210 HP, 99.790 damage (khoảng 300ms/cast ở 20 tick/s).
- 19 test chuyên biệt tại `tests/tianwang-casting.test.ts` đạt 100%. Giữ 4 file mẫu bot đã xóa và các thay đổi locked-attack ngoài commit.

## 2026-11-16 · Triển khai Auto phản ứng nhanh và giữ mục tiêu click tay theo USER

- USER duyệt phương án xử lý độ trễ bật Auto và giữ mục tiêu click tay khi bị khống chế. Commit `feat(auto): speed up auto start and restore clicked targets after control`.
- `AutoPlay.ts`: `start()` xóa thời gian nghỉ cũ (`pausedUntil = 0`), client kích hoạt `update()` ngay lập tức trong frame bật; ưu tiên đòn đánh đầu tiên vào quái trước khi buff.
- `commands.ts`, `entity.ts`, `players.ts`, `combat.ts`: Thêm `Sim.lockedAttack` lưu ý định click tay của người chơi; khi dính `hurt`/`stun`, `pending` bị hủy nhưng `lockedAttack` giữ lại; hết khống chế server tự động dựng lại `pending` để tiếp tục tấn công. Click chạy xóa ngay; quái chết/mất tích/vào safe zone tự động hủy.
- 55 test `npm run test:auto` (bao gồm 12 test mới trong `tests/locked-attack.test.ts` và 9 test mới trong `tests/auto-behavior.test.ts`) đạt 100%. Giữ 4 file mẫu bot đã xóa ngoài commit.


- USER mở rộng nghiên cứu web + /Users/hudy/ws/volamidle.pages.dev/src, bổ sung xuất chiêu Thiên Vương dùng sinh lực; vẫn không triển khai. jx HEAD91731b7; volamidle HEAD7f8aa64. Graph vltk-web chậm1commit (metadata2026-11-10), query/context chưa đủ hàm legacy nên xác minh nguồn và chạy runtime thật, không reindex/sửa repo tham chiếu.
- volamidle skills-01.js h4 dòng434–460 có nhịp riêng; attributes-02.js dòng46/68 dùng cadence?o7(cadence):aspdP, tức bỏ tốc đánh trang bị/ChiếnÝ cho các chiêu có bảng. 150 map1058→322/1059→323/1060→325 (ghi đúng mapping hiện có, không khẳng định đúng nhánh vũkhí SHXT). o7=n*18/(n*d+1); 322=3,323=5.625,325=3.6; qua bảng tốc chung trần300%/70FPS/20frame đều285.714ms. Đây là nhịp thực thi volamidle, không đồng nhất rawRate với số lần tung nguyên combo trên SHXT. Ngoại lệ40 không có h4, rawRate vẫn theo aspdP, cd27ticks.
- Chạy adapter runtime.withProgression +F2 tại cấp20, đổi aspdP1→3:11chiêu thuộc bảng/150 giữ rawRate,40 đổi1→3. Không chạy trận hoặc xác minh native Web/Desktop/Mobile.
- volamidle i4 nhận cost===2, ji/o4 kiểm/trừ life, chừa25%HP; F2cost chia sốhit với h4. Tuy nhiên Rustonline Skill/catalog thiếu costLife ở attacks, movement.rs110–112 vẫn kiểm/trừ mp: không tuyên bố online đã đồng nhất. SHXT các chiêu29–37/40/41/42/322–325/1058–1060 có SkillCostType2; không áp cả phái vì708/724cost0. Template cũ MANA|LIFE|STAMINA|MONEY không tự đủ chứng minh enum runtime.
- jx hiện SkillEngine.check/cast dòng129/146 kiểm/trừ mp mọi chiêu người chơi; describe COST_KIND index2 ghi Thể lực. Cần ghi nhận lệch tiêu hao ThiênVương, chưa sửa. Tốc hiện dùng attackTiming chung, chưa bảngcadence ThiênVương như volamidle.
- Web nguồn chính: https://ctc.vnggames.com/bai-viet/cam-nang.tinh-nang-dac-sac/lien-dau.html ghi kỹ năng ThiênVương hao sinh lực; https://jx1.efun.vn/b/thap-dai-mon-phai/thien-vuong mô tả Thương đánh nhiều phát nhanh (nhánhEfun, không thay SHXT); bảngCTC2023 https://ctc.vnggames.com/tin-tuc/tinh-nang/can-bang-mon-phai-nam-2023-vltk-cong-thanh-chien.html ThiênVương đểdấu–, không suy thành miễn tốcđánh. Chưa thấy tài liệu chính thức chứng minh mọichiêu ThiênVương bỏ qua tốcđánh. Không dùng tài liệu Mobile/MAX/KiếmThế làm chuẩn SHXT.
- Điều chỉnh nhận định lượttrước: việc ChiếnÝ cộng attackspeed_v không chứng minh chỉsố được dùng cho mọichiêu; volamidle cung cấp phảnvídụ rõ. Chỉ nghiên cứu/tracking, không code/config/DB/asset/gen/commit/push; không tick mục triển khai BACKLOG.

## 2026-11-16 · Điều tra tốc đánh Thiên Vương từ SHXT (không triển khai)

- USER yêu cầu kiểm nguồn VLTK-SHXT về nhận định Thiên Vương không chịu tốc đánh; không triển khai. HEAD91731b7 khớp checkpoint; giữ4filemẫu bot đã xóa ngoài commit.
- Đọc nguồn thật Client_VLTK_SHXT: tianwang.lua dòng232 có attackspeed_v của Thiên Vương Chiến Ý (cấp1=5,cấp30=65); skills.txt các chiêu chính IsPhysical=1, TimePerCast=0, ngoại lệ Đoạn Hồn40=27 cả đi bộ/ngựa. Thương90 id323 có ChildSkillNum5/MslsGenerateData3; Thương150 id1060 cũng5/3. Đây là cấu hình, chưa chứng minh cách engine áp tốc vào chuỗi.
- GitNexus query tại Client_VLTK_SHXT chỉ có file,0flow; metadata index2026-11-02 không có commit đối chiếu. Kiểm trực tiếp Lua/bảng để lấy bằng chứng. Thư mục không có nguồn engine C/C++; không kết luận dứt khoát ngoại lệ tốc đánh hoặc suy công thức từ tài liệu nghiên cứu cũ. Các bảng breakpoint cũ không được dùng làm bằng chứng engine.
- Chỉ cập nhật tracking; không sửa code/công thức/config/asset/DB, không chạy game/gen/test, không commit/push. Không thêm/tick mục triển khai BACKLOG vì chưa có việc được duyệt hoặc hoàn tất.

## 2026-11-16 · Commit Auto bot, tổ đội và xóa template theo USER

- USER yêu cầu commit toàn bộ phần sửa trong cuộc chat, chưa push. Commit chứa checkpoint này: `fix(bots): repair auto combat, team invites and template deletion`, nền `8115d8a` main. Bao gồm mã,15test mới, hướng dẫn và tracking của Auto/buff/bot cũ/tổ đội/xóa mẫu.
- Kiểm bản index riêng (giữ mẫu mặc định ở bản kiểm tra, không khôi phục mẫu USER đã xóa):105test đạt =bots25+Auto34+effects20+speed5+safezones4+market13+fixedcold4; typecheck/build đạt, warningchunkcũ. Bản sao dùng dependencyworkspace trỏ đúng bản snapshot để tránh tách registry. WS/browser đã kiểm ở các lượt triển khai bên dưới; không chạy lại trận/native trong lượt commit.
- Giữ4filemẫu đã xóa ngoài commit: tools/bots/data/{luyen-cong-30,luyen-cong,mac-dinh}.json vàtemplates/mac-dinh.json. Không reset/khôi phục các file này hoặc sửa DB/assets. Phần băng đã có commit8115d8a riêng, không gộp lại. Staged diff/graph được kiểm ngay trướccommit; khôngpush.

## 2026-11-16 · Commit băng cố định theo USER

- USER yêu cầu commit riêng băng60iso/s và4FPSchuẩn, chưa push. Commit chứa checkpoint này: `feat(effects): synchronize fixed cold movement and gait`, nền e349beb main.
- Chỉ gồm công thức/tuning băng, di chuyển có tọa độ lẻ, ActorView, kiểm thử và tài liệu liên quan. Giữ riêng thay đổi bot/tổ đội/xóa mẫu trong working tree.
-36test/typecheck/build đạt ở lượt triển khai; staged diff/graph kiểm trước commit. Chưa browser sprite thật/WS/native. Không đổi thời gian băng/trần77, tốc đánh hoặc PvP.

## 2026-11-16 · Xóa mẫu thiết lập/kịch bản bot theo USER (chưa commit)

- USER yêu cầu bổ sung xóa template nhân vật và kịch bản trong tools/bots. Nền e349beb main; giữ công việc Auto/team trước và băng cố định của phiên đồng thời. Không commit/push/restart tool USER, không sửa file mẫu thật/DB/assets/gameplay cho đầu việc này.
- UI có nút Xóa thiết lập/Xóa kịch bản cạnh selector, danger/44px, custom/loading/saving/deleting khóa; confirm nêu chỉ xóa mẫu. Thành công giữ thông số form ở Tự cài đặt, gỡ option ở danh sách chạy, xóa saved command/last selection. Lỗi/cancel giữ lựa chọn và dữ liệu; không tự chạy/dừng hoặc cập nhật nhân vật.
- ConfigStore.remove + ConfigRoutes DELETE kiểm kind/name/path/origin,404 khi mất,409 khi dependency hoặc running. Mẫu còn được saved scenario.initialSetup tham chiếu thì chặn/báo tên; scenario hỏng chặn kiểm dependency tới khi sửa/xóa. RunManager.usesScenario giữ cả child đang chạy và counter chuẩn bị async, kể cả2start đồng thời; không tự kill child. Chỉ guard lượt do tool quản lý, không tuyên bố theo dõi CLI ngoài tool.
- 25test:bots đạt gồm5mới store/delete/dependency/path/pendingstart/HTTP thật (4ca mới fail trước triển khai); typecheck/build/diffcheck đạt, warningchunkcũ. HTTP kiểm origin403/conflict409/missing404/malformed400 và giữ file. Chromium1440/390: customdisabled, hủy bằng bàn phím, busy/1DELETE, xóa2loại/persistreload/giữform/clearselector+copy/dependencyerror; viewport390 không tràn ngang,nút44px,0pageerror,đãxemảnh. Không native/touch thật.
- Artifacts /tmp/jx-bot-config-delete: tests.log/typecheck-final.log/build.log/ui-result.json vàcontrols-desktop/mobile.png. Tool thử4586/BOTS_DIR riêng được dừng sau kiểm; game GET được giả lập ở browser, không gọi game USER. Nạp lại bots:ui để có bundle mới. README/AGENTS/tracking cập nhật. Graph impacts tool LOW, constructor/HTTPentry UNKNOWN đã đối chiếu main/newBotPanel/servercallback và kiểm thực tế; finaldetect gồm thay đổi Auto/cold đồng thời, không coi đó là rủi ro chỉ của feature tool này hoặc projectionCLI là đầy đủ.

## 2026-11-16 · Băng cố định60 và4FPS chuẩn theo USER (chưa commit)

- USER duyệt chung người/quái/boss/cưỡingựa, giữ giảmthờigian/testkỹ/chưacommit. HEADe349beb; giữ thayđổi bot/team đồngthời. Không commit/push, không sửa DB/assets hoặc serverUSER.
- EFFECTS.coldMovement +helpershared:60iso/s,4FPSchuẩn8frame=2giây/vòng/sải120. followPath dùng vận tốc tuyệtđối bỏspeed riêng/distanceScale/AI/bonus khi cócờbăng; tọađộlẻ nộibộ tránh cộngdồn làmtròn, reset khi teleport/hếtbăng. Khóa chết/choáng/jump/bấtđộng giữưu tiên.
- ActorView dùngcùng chu kỳ2giây cho4loạiactor vàmounted, bỏnhâncoldLoopRate0,5 vào vòngchạy; idle vẫnnhịpriêng. Tốcđánh/cast vàcoldDurationMs/trần77 giữnguyên. Hếtbăng cậpnhật theo baghiệntại, khôngsnapshot.
-36test đạt gồm4fixedcold (288tổhợpvậntốc/10giây +thờigian/khóa/teleport) vàrenderer/effects/speed/boss/safezones. Typecheck/build đạt (warningchunkcũ); log/tmp/jx-fixed-cold-*.log. Renderer classproduction+hìnhgiảlập, chưa browser sprite thật/WSscene/native/touch, khôngkhẳngđịnh đãkiểmchântrênmọisprite.
- AGENTS/effects/speed cậpnhật trạngthái đãtriểnkhai, proposal cũ giữlịch sử. Graph followPath/ActorViewHIGH đãđốichiếu callers playerAI/monsterAI; finalrefresh/detectchanges bao gồmthayđổi đồngthời cầnphânbiệt, không coi graphbịgiớihạn làđầyđủ.

## 2026-11-16 · Đề xuất băng cố định và đồng bộ bước chân (chưa triển khai)

- USER muốn vận tốc/FPS băng cố định chung người/quái/boss, chỉ đề xuất. Đọc effects/speed và kiểm movement/ActorView: đề xuất60isođơnvị/s,4FPS chuẩn8frame,2giây/vòng,sải120; phươngán75 cần sải150. Cốđịnh chu kỳ, FPSảnh thực tùy sốframe, không đánhđồng4FPSchuẩn với4ảnh/s mọi sheet.
- Nhánhbăng server bỏ nhân speed riêng/distanceScale/AI/bonusngựa; client bỏ nhân0,5 phụ cho vòngchạy. Giữ tốcđánh/cast theo cơchế cũ, thời gian/khángbăng không đổi. Tốc thường<60 sẽ tăng lên60 theo yêu cầu tuyệtđối; min chỉlàphươngánkhác. Giữ khóađứng/chết/choáng và tínhlại khihếtbăng.
- Chi tiết docs/research/fixed-cold-movement-proposal-2026-11-16.md. Chưa sửa mã/config/runtime, chưa test gameplay mới/commit/push; giữ thayđổi bot/team đồngthời. Chung3nềntảng, cần kiểm sprite thật trước khẳngđịnh chốngtrượt.

## 2026-11-16 · Tra cứu băng làm chậm FPS (không sửa mã)

- Đọc effects.md/speed.md và đối chiếu mã: tổng % chạy/đánh/cast nhân0,5 trước chọn mốc, không khóa FPS cố định; chạy100/180/260% tương ứng8/16/24FPS chuẩn, bịbăng5/6/10. Client nhân thêm coldLoopRate0,5 cho vòng đứng/chạy, không nhân thêm vận tốc hoặc oneshot. Áp dụng chung người/quái/boss; spriteFPS phụ thuộc số ảnh thực. Băng4FPS/75pxs vẫn chỉ là đề xuất cũ, chưa triểnkhai.
- HEAD e349beb; giữ thay đổi bot/team đang có của phiên khác. Chỉ tra cứu và kiểm số từ resolver, không sửa gameplay/commit/push.

## 2026-11-16 · Sửa Auto bot và lời mời tổ đội theo USER (chưa commit)

- USER duyệt cả3phần, áp dụng bot đã tạo không reset, test kỹ/chưa commit. HEAD `e349beb` main; giữ ghi chú điều tra trước. Không commit/push, không restart tiến trình USER hoặc ghi DB/config/assets thật.
- Cuối lượt xuất hiện tài liệu untracked `docs/research/fixed-cold-movement-proposal-2026-11-16.md` từ công việc đồng thời; giữ nguyên, không thuộc thay đổi Auto/tổ đội này.
- BotClient chuẩn bị xuống ngựa khi chiêu phái ưu tiên noHorse và có quái600px hoặc cần buff/aura đi bộ; thử1giây/lệnh, chờ Actor.mounted=false rồi xếp lại bar. Hook tùy chọn AutoHost chạy sau thuốc/hồi sinh/town, không chặn xử lý khẩn cấp. Chiêu cho phép cưỡi giữ ngựa; không tự lên lại. Chỉ xoay chiêu phái khi có chiêu dùng được, loại common1/2/53 khỏi bar trong trường hợp này. Auto người chơi không được thêm chính sách xuống ngựa.
- `world/botBuffs.ts` chỉ đăng ký từ char.bot đã xác thực trong MapRoom, WeakMap theoSim/cấp/phái; cấp buff/aura thường ở cap hợp lệ như bước thiết lập bot, không tiêu/phân lại điểm, không giảm skill hiện có/đụng thục luyện. Không cấp bí kíp90/120/150 hoặc ẩn thân/giải trạng thái theo tình huống. Bot cũ cập nhật/lưu khi vào map, kiểm lại tăng cấp/đổi phái; nhân vật thường/autoBuff=false không tham gia. Không chạy lại applyBotSetup với bot cũ.
- Server xóa lời mời chờ cho cả thành viên và đội trưởng mới khi lập/vào đội. Client receiveTeam xóa mọi pending khi có membership; receiveTeamInvite bỏ gói đến muộn lúc đang có đội. Rời đội nhận lời mời mới; quyền đội trưởng/tối đa8 giữ nguyên. Kiểm thêm lỗi leader còn pending bằng test fail→pass.
- 96test đạt: bots20 (10mới), Auto34, effects20, speed5, safezones4, market13. Typecheck/build/diffcheck đạt, build chỉ warningchunk cũ. 6test mount/common/team đã fail trên mã cũ rồi pass; helper buff kiểm11phái×7mốccấp,0điểm,giữtiếntrình,idempotent,optout,tăngcấp.
- WS thật2568/DBriêng:20bản sao bot đã khởi tạo vào MapRoom/lưu buff, so sánh chính xác cấp/EXP/điểm/đồ/túi/tiền/KNB/thục luyện/chiêu tấn công giữ nguyên. 5fixture xác nhận mountedfalse→chiêu319/1079/336/372, buffCY100/109/KL171 thật, EM1114 giữ cưỡi và aura712+5; không common. API tạo2bot mới kiểm pending setup/buff mặc định và explicitoff/lưu thật.
- Chromium+WS5174:2lời mời→Đồngý→0; chặn mời người đã có đội, leader thêm thành3, chuyển140→37 giữđội3 và0pending, rờiđội nhận/từchối lời mời mới. Đã xem ảnh desktop/viewport390, không pageerror. Chưa native/điệnthoại/cảmứng thật. Script/log/ảnh/results `/tmp/jx-bot-fix-live/`, tests/graph logs `/tmp/jx-bot-auto-audit/`. Server/Vite thử riêng được dừng sau kiểm; không đụng2567/5173.
- Graph refreshfull tớiHEAD; initial impact BotClient/layout/updatePlayer/teamOrder LOW, joinMap HIGH doenter/transfer nên kiểm WS/browserchuyểnmap; onJoin UNKNOWN (framework dispatch) xác minh MapRoom registration + join thật. Finaldetect40symbol/23flowCRITICAL theo scopeMapRoom/clientshared, CLIprojectdanh sách cógiớihạn; đọcdiff/code mới riêng và testtíchhợp, không coi graph làbằngchứngkhôngrủiro. DocsAuto/tool/team/AGENTS cập nhật. Cần nạp lại server+runner/tool vàreloadclient đểbot thật nhậnmã; botcũ không cần reset. Chưa commit theoUSER.

## 2026-11-16 · Điều tra bot cưỡi ngựa, thiếu buff và lời mời tổ đội (chưa sửa mã)

- USER yêu cầu kiểm tra/nguyên nhân, chưa duyệt triển khai. HEAD `e349beb` main khớp checkpoint; cây sạch lúc bắt đầu. GitNexus CLI repo `volam-jx` đã refresh tới HEAD, đối chiếu nguồn trực tiếp và chạy mô phỏng bộ nhớ; không restart server/runner USER, không ghi DB/config/assets, không commit/push.
- `applyBotSetup` mặc ngựa rồi setMounted(true); BotClient.usable/layoutBar loại noHorse, AutoHost/AutoPlay không có bước xuống ngựa. Đòn thường chỉ nhận diện ID1; ID2/53 pack common vẫn lọt danh sách xoay nên có thể xen vào chiêu môn phái. Snapshot DB mặc định:200bot,180pending chưa khởi tạo,20đã khởi tạo/17lưu mounted=true (không phải số online). Mô phỏng20bộ skills/equip × cưỡi/đi bộ:6bot khi cưỡi chỉ gửi common, đi bộ có chiêu phái; không phát lệnh mount. 150 vẫn cần đủ cấp/đã học, không coi bot110–149 thiếu150 là lỗi.
- Tự buff đang bật ở toàn bộ setup/snapshot và5scenario đã chuẩn hóa. Thiếu chính ở học chiêu: planSkills chỉ cộng tuyến hiện tại, giữ điểm dư; applyBotSetup dùng gợi ý này rồi học tiers90/120/150, không học bổ sung buff cơ bản. Bot ThiênVương33/42, ThúyYên100/109, CônLôn171, VõĐang157/159 đều0; một số còn điểm dư. Mô phỏng ThiếuLâm273/CáiBang130/ThiênNhẫn150+715/HoaSơn1358+1364 vẫn gửi buff, NgaMy chọn712; không kết luận mọi buff đều hỏng. Giới hạn ngựa là yếu tố phụ với chiêu noHorse, không phải nguyên nhân các buff0.
- Tổ đội: server chặn lời mời mới tới người đã có đội; chỉ đội trưởng mời thêm, tối đa8. Harness teamOrder thật xác nhận A↔B lập đội, C→B bị chặn, A→D vẫn gửi, B→D bị từ chối. Thiếu cleanup: accept chỉ xóa lời mời vừa chọn ở server/UI, S2C.team không xóa teamInvites; lời mời cũ còn hiển thị và server còn giữ tới expiry/được xử lý.
- 34test:auto +10test:bots đạt; harness40biếnthể và4seat thật trong bộnhớ đạt assertions. Kết quả/script/log `/tmp/jx-bot-auto-audit/`; không WS/browser/livecombat/native trong lượt này. Hướng đề xuất chờ USER: chính sách xuống ngựa theo chiêu, loại toàn bộ common khỏi vòngxoay khi có chiêu phái, bổ sung kế hoạch học buff riêng bot đúng cấp/điểm và cập nhật bot cũ không reset, dọn lời mời khi vào đội. Luật chung Web/Desktop/Mobile; UI/native cần kiểm riêng khi sửa.

## 2026-11-16 · Commit kháng riêng Boss và tool theo USER

- USER yêu cầu commit phần đã triển khai. Commit chứa checkpoint này: `feat(combat): add boss resistance profiles and editor controls`, nền ef330c1 trên main; không push.
- Bao gồm generator/dữ liệu43NPC SHXT, hồ sơ Xanh50/trần95, runtime và tool TheoSHXT/Tự cài đặt, kiểm tra dữ liệu,4test boss và tài liệu nghiên cứu/công thức/README. Không đổi configBoss thật/DB/assets hoặc luật kháng dư/trầnPvP.
-22test/typecheck/build đã đạt ở lượt triển khai; kiểm diff và staged graph trước commit. Chưa kiểm trận hai tài khoảnWS hoặc native/mobile thật. Giữ rõ giới hạn trong checkpoint triển khai bên dưới.

## 2026-11-16 · Triển khai kháng riêng Boss và cấu hình tool (chưa commit)

- USER duyệt kháng riêng BossXanh/HoàngKim và tool, yêu cầu test kỹ/chưa commit. Nền HEAD ef330c1 main (phiên Manager đã commit riêng); giữ nghiên cứu/tracking có sẵn. Không commit/push, không sửa configBoss thật/DB/assets/serverUSER.
- Generator gen-boss-resists.ts đọc PAK thắng SHXT, xác minh Linear/makeboss, sinh43profile năm cặp A/B và trần95 vào resistance-data.json. Công thức shared boss-resistance.ts tính theo cấp; NPC10031 giữ25/trần75 có nhãn thiếu nguồn. Xanh theo Actor.boss của instance dùng50x5/trần95 từ tuning; refresh bùa không mutateDef/quái thường.
- Tool Kháng trong mỗi dòng: TheoSHXT readonly/theocấp; Tựcàiđặt năm kháng cốđịnh −1000..1000, trần0..95 trongNângcao; chuyểnchếđộ/đổicấp giữdetailsđangmở. UIpreview dùngbundle modulecôngthứcshared quaresistance.js, schema/APIvalidate/persist vàMonsterDef/runtimerefresh nhận cấu hình. Lưu/Ápdụng giữhai bước.
- Không đổi thứtự kẹp kháng/ngũhành/PvP0,5; raw243 vẫn bịkẹp theo luậtcũ trướcđòn. Khángdư vàtrầncuốiPvP95 trongproposal chưatriểnkhai, ngoài scope USERduyệtlượt này.
-22test đạt (4boss +effects/speed/safezones/ManagerHTTP),typecheck/build đạt; warningchunkcũ. APIthật4585/tmp:browser lưukháng180,GETđọclại,PUTcap96 bị400 vàgiữbảnlưu; bundlepreview endpoint/import kiểmđạt. BrowserIAB đãxemSHXT150/100/150/162/50,chuyểntựđặt/lưu180;ảnh /tmp/jx-boss-resistance-ui.png. Chưa testhaiaccountWS trậnthật hoặcnative/mobileviewport tronglượt này. Log /tmp/jx-resist-*.log; không coi môphỏnglượttrước làtestluậtmới.
- READMEtool/docsdamage cậpnhật; cầnrestartgameserver vàreloadtool đểnhậnmãmới. Finalgraph refresh/detect-changes đối chiếu helper/caller sinhquái/bùa/skilllab; không coi projectionCLIgiớihạn làtoànbộảnhhưởng.

## 2026-11-16 · Thảo luận kháng trong tool Hoàng Kim (chưa triển khai)

- USER hỏi có cần thêm cấu hình kháng vào tool. Đề xuất mặc định Theo SHXT, xem năm kháng gốc theo cấp/trần; Tự cài đặt mở năm kháng cố định và trần nâng cao. Đổi cấp cập nhật preview ở chế độ SHXT; không nhầm kháng gốc với kháng cuối từng đòn. Kháng gốc được vượt95.
- Đã đọc guideline tools/AGENTS/README Boss; cần schema/API/runtime cùng hỗ trợ, không chỉ input UI. Chưa sửa code/config; ghi bổ sung vào docs/research/boss-resistance-pvp-proposal-2026-11-16.md. Giữ nguyên staging công việc Manager/Boss của phiên khác, không commit/push.

## 2026-11-16 · Commit Map Manager/Boss theo USER

- USER yêu cầu commit toàn bộ phần Map Manager/Boss của cuộc chat: spawn editor/cấu hình/ảnhchọnquái/DelBackspace, gom HoàngKim và tựreload riêng tool. Commit feat(map-manager): add monster spawn editor and integrated boss tools (SHA xem git log); nền1055fac main. Không push.
- Typecheck9testManager và kiểm supervisor thật đạt; build đạt ở lượt triển khai, chỉ warningchunk cũ. Browser các lượt trước kiểm click2điểm/Xanh5con/ảnh/lưuTMP/1440–390; chưa browserreload thật/native/touchthật. Không thay cấuhình thật/DB/assets/gameplay.
- Chỉ stage tracking liênquan Manager; giữ riêng2tài liệu nghiêncứu khángBoss/PvP và checkpoint của phiênkhác, không gộp vào commit này.

## 2026-11-16 · Map Manager tự reload mã tool theo USER

- map:manager chạy dev.ts supervisor polling500ms, watch whitelist toolManager/Boss/toolsUI/kit ts/js/css/html; không quét assets/DB/game/config. Code đổi restart child/bundle, endpoint instanceUUID + clientpoll1s tựreload Manager và /boss/; giữ nháp bằng trìhoãn dirty/busy/drag/dialog Manager, dirtyBoss. CtrlC dừng cả supervisor/child; lỗicode có thể sửa để tự chạy lại.
- Kiểm tiến trình thật cổng4580: thêm fileprobe → instance đổi/restart thànhcông, BossHTML córeloadclient; đãxóa probe/dừngtestprocess. Typecheck9testManager/diffcheck đạt; chưa browserreload thật. Không commit/push, giữ thayđổi đồngthời/HEAD1055fac. Cần USER chạy lại map:manager một lần để bật supervisor.

## 2026-11-16 · Gọn bảng sinh quái và phím xóa theo USER

- Bỏ selector khu/hướng dẫn trong ảnh/tọa độ/nút Đặt lại/nút Xóa khu. Chọn điểm bằng map; Delete/Backspace xóa ngay bản nháp rồi bỏ chọn, chống keyrepeat; guard typing/dialog/busy/drag giữ nguyên. Không xóa loại quái trong pool bằng shortcut này. Khu Auto cũ vẫn giữ dữ liệu, không còn bộ chọn để chuyển vị trí trong UI.
- Typecheck và9testManager đạt, diffcheck đạt. Chưa kiểm browser lại lượt nhỏ này; không commit/push hoặc đổi cấu hình spawn thật. Giữ các thay đổi đồng thời và HEAD1055fac.

## 2026-11-16 · Đổi UX sinh quái sang bấm map theo USER (chưa commit)

- Bấm công cụM rồi bấm vùng trống tạo điểm ngay; bấm điểm cũ chọn/kéo. Bỏ Thêm khu/ManualAuto/ôXY; tọa độ readonly khi chọn. Điểm mới5con kểcảBossXanh, radius220/respawn30. Mỗi điểm có pool nhiều loại/cấp riêng; pickerảnh/tìmkiếm +ảnhcác loại đang có, APIảnh whitelistMonster/framegốc/cache. Giữ Auto cũ, chọn Đặt lại rồi bấm map để chuyển thành điểm; không tự đổi dữ liệu cũ.
- Typecheck và9testManager đạt; browser tạo2điểm/saveTMP/Xanh5con/ảnh3loạisói nạp đúng, thêm loại thứ2; body375≤390. Ảnh/tmp/jx-click-spawn-picker.jpg đã xem. Không thử native/touchthật; không sửa gameplay/DB/assets/cấu hình thật/commit/push. HEAD1055fac; giữ nghiên cứu/đềxuấtkháng đồngthời. Restart MapManager để nhận bundle.

## 2026-11-16 · Đề xuất kháng Boss và trần/ngũ hành PvP (chưa triển khai)

- USER yêu cầu đề xuất áp kháng riêng BossXanh/HoàngKim theo SHXT và rà PvP, chưa sửa code. HEAD1055fac; giữ nguyên công việc MapManager/Boss đồng thời, không commit/push.
- Tra resolver PAK thắng: makeboss→property→lib xác minh kháng A|B=floor(A×cấp+B),43/44boss có đủ5kháng/trần95;10031 tự tạo thiếu nguồn. Bảng44con và nguồn/hash ở docs/research/boss-resistance-pvp-proposal-2026-11-16.md; bổ sung báo cáo điều tra cũ. Không chạy engineSHXT.
- Đề xuất: HoàngKim lấy từngID/cấp; Xanh profile50x5/trầnthựcdụng95 dựa mẫuLãnhtụ (cácháp/ánhxạ làCHỌN). PvP giữRraw đểbù giảm/xuyên trước trầnthường75, rồi±seriesdamage vàtrầncuối95/sàn−75; giữPK0,5. Khángdư khôngbù hệsốkhắc nằmsautrần. Chưa coi thứtự này đãxácminh engineSHXT; lưu rõ rủiroMộc→Kim125→25 trênphầngốc1000 khiR50/S50.
- Chỉ tài liệu/tracking; không code/config/runtime/DB/assets/UI. MẫuXanh100/50/kếthừatầngchiêu/HP/PVPscale chưađềnghịđổi. Kiểm số học độc lập và dữliệuPAK, chưa cótest của luật mới;32ca trước vẫn làluật hiện tại. Chung3nềntảng, chưanative.

## 2026-11-16 · Map Manager: sinh quái Manual/Auto, Boss Xanh và trang Hoàng Kim (chưa commit)

- USER yêu cầu triển khai điểm spawn quái Manual/Auto (mặc định khu mới Auto), Boss Xanh và gom tool Boss Hoàng Kim thành page riêng. HEAD1055fac main; giữ nguyên nghiên cứu sát thương/kháng và tracking đồng thời của phiên khác. Không commit/push.
- SpawnEditor ở công cụ M: nhiều khu, Auto thiếu XY/camps, Manual click/kéo/nhậpXY, loại thường/Xanh, pool nhiều quái/cấp riêng, count/radius/respawn, thêm/xóa có confirm. Giữ nháp khi đổi công cụ, cảnh báo chuyển map/reload/rời trang; Lưu chỉ active mode. File cũ giữ nguyên cách đặt; không tự chuyển các điểm cũ sang Auto hoặc tự sinh quái lúc mở tool.
- SpawnStore/API ghi atomic/CAS packages/shared/spawns/<id>.json, auto:false bảo vệ generator (khác mode Auto), nav/clearance/bounds/integer/camps/tổng5000 kiểm backend; giữ note/fixed/legacy gold và map khác. Nguồn runtime hiện có nhận trực tiếp sau restart server; không sửa spawner/combat/shared formulas/asset/DB và không hot-patch room.
- /boss/ dùng lại handler/UI tools/boss cùng tiến trình/cổng4570, relative API/static và nguồnconfig/Lưu/Áp dụng cũ. Thêm package type module để dùng cùng instance shared/nav với Manager; nếu thiếu sẽ lỗi snap (đã tái hiện và xác minh sửa). Map tự dựng có trong picker và snap được. npm run boss:4567 vẫn tương thích (thử riêng4582); không chạy thêm tiến trình4567 khi mở Manager.
- 9test Manager gồm4spawn/store/runtime +4NPC +1HTTPintegrated đạt;8test portal/zone/publication/preview hồi quy đạt. Runtime tạo13slot thật (3cụm×4quái ID0 +1ManualXanh), bảo toàn cấp/toạđộ/hồi sinh; HTTPsameserver/snap/nav/Origin/stale/save côlập. Typecheck/build/diffcheck đạt; warning chunk lớn cũ.
- Browser1440×1000/390×844: Auto/save/reopen, Manual/Xanh/kéo1792→2071,1890/save, đổiAuto2cụm, cancelxóa/chuyểnmap, giữnháp; Boss44/ảnh/lưutemp/dialog/chọnmap9101/snap/xácnhận và quaylại Manager đạt. Body375≤390. Ảnh /tmp/jx-spawn-ui/evidence/{desktop,mobile}.jpg đã xem; chưa native/touch thật/WSscene. Thử source riêng MAP_MANAGER_SPAWNS_DIR và BOSS_CONFIG_DIR trong/tmp, giữ nguyên sourcegame/NPC/zone/portal/registry/project/DB/assets; dừng tool thử4580/4582 khi kết thúc.
- GitNexus refresh tớiHEAD; impact Manager controls/draw/list MEDIUM, load/save/mode LOW; classSpawnStore/Editor trực tiếp Manager LOW. HandlerHTTP UNKNOWN đã đọc cả route/entrypoint và kiểm tích hợp (không coi0caller là an toàn). Finalgate15file/49symbol/31flowCritical do helper/UIBoss dùngchung; đối chiếu diff chỉtools/docs/scripts, file mới kiểm trực tiếp/test, không coi giới hạn graph hoặc projectionCLI15symbol/10flow là toàn bộ. Không có shared gameplay đổi. Tài liệu README/AGENTS cập nhật; cần restart Map Manager đang chạy để nhận bundle mới.

## 2026-11-16 · Điều tra sát thương Boss/PvP và đối chiếu SHXT (chưa sửa)

- USER yêu cầu điều tra kháng/ngũ hành khi đánh BossXanh/HoàngKim/người chơi và test Kim→Mộc, Mộc→Kim, Mộc→Thủy; bổ sung đối chiếu Client_VLTK_SHXT. HEAD1055fac main khớp checkpoint; giữ thay đổi tool đồng thời, không gameplay/DB/assets/commit/push.
- 32ca harness:22strike/formula/HP +10cast/timer/missile/collision/applyHit. Kháng và ngũhành có tác dụng; cast skill58 với kháng đều50: Mộc→Kim232máu/4hit, Mộc→Thủy460, Mộc→Thổ924; skill19 Kim→Mộc562/2hit. Độc kiểm nhịp riêng. Fixture bộnhớ dùng engine/server thật, không WS/browser/tài khoảnUSER.
- BossXanh giữ def.resist quái gốc (thường5%), NPCcatalog cờboss20%, HoàngKim25%, đều chung5loại; tier chỉ nhânHP/EXP, không có giảmdamage riêng. Tầng1113 thiếu seriesdamage nên không đổi theo hệ khi kháng bằng nhau; chưa kết luận lỗiSHXT. Kháng/trần NPC và template SHXT chưa được generator nhập.
- SHXT có script seriesdamage và bảng5kháng/template, không có sourceengine server trong cây để chốt hệsốBoss/PvP. pkrate rate20 chưa rõ ýnghĩa, không coi là20%/chia20. Chi tiết docs/research/combat-resistance-audit-2026-11-16.md; harness/results /tmp/jx-damage-audit*.
- Chưa sửa; chờUSER quyết định nếu muốn nhập/cân bằngkhángBoss, rà trần/khángdư hoặc ngũhành tầngchiêu. Không có mục backlog triển khai hoàn tất. ChungWeb/Desktop/Mobile, chưa native/UI.

## 2026-11-16 · Tích hợp toàn bộ vào main và xuất bản origin/main

- USER duyệt kiểm tra/merge tất cả vào main và push origin. Đã commit cấu hình USER `b8f6f95` (37→319 Lâm Du Quan); tích hợp toàn bộ nhánh codex/viewport-culling vào main bằng merge commit riêng, giữ lịch sử từng tính năng. Main cũ1668d90 là tổ tiên, không xung đột, không squash/rebase/reset hoặc xóa nhánh.
- Cây mã sau merge khớp nhánh nguồn; chỉ thêm checkpoint và sửa AGENTS về main/origin hiện tại.110test/typecheck/build đã đạt trước merge, không đổi logic sau kiểm. Sourceđiểm37→319 đã validate/nav hai đầu; DB/assets/userNPC/vùng an toàn giữ nguyên. Cảnh báo build chỉ chunk lớn hiện có.
- Đích giao nộp origin/main; USER đã ủy quyền push, dùng push thường không force và đối chiếu SHA remote sau push. Nhánh làm việc từ đây là main; không còn tính năng Map Creator/Manager dở dang. Native/touch thật chưa kiểm ở các lượt tool. Log /tmp/jx-main-merge-*.log.

## 2026-11-16 · Kiểm tra tích hợp main và cấu hình điểm chuyển USER

- USER yêu cầu kiểm tra, merge toàn bộ vào main rồi push origin. HEAD1c941a0 trên codex/viewport-culling, main1668d90 là tổ tiên; origin git@github.com:hudy9x/volam-jx đã có (khác ghi chú repo cũ), fetch thành công, chưa có origin/main tại thời điểm kiểm tra.
- Phát hiện USER lưu map-portals.json chưa commit: map37 có1điểm Tới Lâm Du Quan319, IDportal-cb6c98aa-014c-475b-88d2-f03c2ff143d1, source30853,5116/radius40/dest8208,7432. Giữ nguyên đúng bản lưu, không tự khôi phục Dược Vương Cốc. validatePortals + nav/clearance cả2đầu đạt; commit cấu hình riêng trước merge.
- Toàn bộ23filetest:110test đạt, typecheck/build đạt (cảnh báo chunk lớn cũ); git diff --check đạt. Log /tmp/jx-main-merge-{tests,typecheck,build}.log. Không thay DB/assets/NPC/zone hoặc bật/tắt serverUSER; testserver tự cô lập.

## 2026-11-16 · Commit giao diện Map Manager và switch nền

- USER yêu cầu commit khi xong. Đã commit `c261353` feat(maps): configure portal placements and destinations cho cấu hình/runtime/API/store/3test. Commit giao diện tiếp theo feat(map-manager): add portal editor and compact view controls gồm editor đặt/kéo điểm, icon/tooltip/shortcut dùng chungCreator, switch nền ngoài cùng bên phải và nút option Vùng chặn.
- Switch aria-checked Mapthật, Z đổihai chiều/Spacekhi focus hoạtđộng, nhậpchữz trongsearch không đổi nền; nút Vùngchặn aria-pressed. Chỉ nhóm tác vụ bên trái cuộn, switch giữ cạnhphải10px desktop/mobile; body390 khôngtràn. Không thay đổi coordinate/nháp do đổi nền/lớp phủ; Toànmap vẫn vềminimap, XemNPCthật bậtMapthật. Ảnh /tmp/jx-manager-switch-evidence/{desktop,mobile}.jpg đã xem.
- Typecheck/build đạt(cảnh báo chunk cũ),19test liên quan trước đó đạt; mới chỉ sửaUI sau các test ấy. Coregate10file/63symbol/26flowCritical doMAPS chung đã đốichiếu source và tests; không coi graph giới hạn là đầyđủ. Không push, không đổi điểm thật/mapsourceNPC/zone/DB/assets. Sau commit này không còn code Manager chờ commit; restart tool để nhận bundle mới. Tooltest4580 dừng sau kiểm; server USER giữ nguyên.

## 2026-11-16 · Commit dữ liệu/API điểm chuyển map

- USER yêu cầu commit sau khi đổi switch nền và nút tùy chọn. Chia phần Manager thành2commit để bảo trì: dữ liệu/API điểm chuyển trước; UI/editor/switch và icon dùng chung ngay sau. Commit này gồm shared map-portals/config adapter/default37↔140, PortalStore/API và3test +script.
- Portal3/NPC4/zones4/publication3/Creator5=19test đã đạt; typecheck/build đạt. Không sửa source NPC/zone/registry/project/assets/DB; config điểm chuyển nguồn khởi tạo maps:{}, giữ điểm thật mặc định.
- UI đã kiểm IAB: switch Minimap/Mapthật ngoài cùng bên phải, Z hai chiều/Space, nhập chữz không đổi nền; nút Vùng chặn aria-pressed. Desktop/mobilebody390 và switch cách mép10px; ảnh /tmp/jx-manager-switch-evidence/{desktop,mobile}.jpg. Giao diện sẽ đi commit riêng ngay sau, không push.

## 2026-11-16 · Map Manager icon/phím tắt và điểm chuyển map (chưa commit)

- Creator đã chia commit `a8cde42` UI/UX và `64bee57` Chơi thử theo USER, không push. Sau đó USER duyệt action Manager theo Creator và đặt/di chuyển điểm tới map khác; đã hoàn tất, phần Manager mới chưa commit.
- Toolbar icon/tooltip/shortcut V NPC/B Pen/T chuyển map/H pan/Space tạm/0,+−/CtrlCmdS/Delete/?; trợ giúp Tab/Esc/trả focus, guard input/dialog/drag. Lưu ngắn gọn theo công cụ, pen/NPC action giữ nguyên. Icon dùng chung tools/ui/actions.ts, Creator re-export giữ contract.
- Nguồn `packages/shared/src/maps/map-portals.json` version1/maps:{}; adapter configuredPortals áp vào MapMeta (cả custom registry), giữ DEFAULT_MAP_PORTALS37↔140 nếu thiếu override, clone không để snap runtime sửa nguồn; [] là bỏ hết điểm rõ ràng. Không sửa cataloggen. Manager PortalEditor: chọn/drag/click/nhậpXY/name/radius8–256, chọn map đích/điểm đến hoặc canonicalentry, thêm/xóa có confirm. Không tự sinh chiều về. PortalStore nav hai đầu+clearance9/largestcomponent, destination enabled, atomic/CAS theo map và giữ map khác. Source map tắt vẫn quản trị được; target tắt từ chối save.
- Bản nháp NPC/pen/portal độc lập, đổi mode giữ nháp, đổi map/reload/đóngtrang cảnh báo đủ. Lưu chỉ active mode; không đổi serviceNPC/PK/spawn. Portal runtime đi qua checkPortals/transfer đang có, cần restartserver/reloadclient/buildproduction, không hot-patch room. Chưa tự chuyển vị trí thật37→140; sourcefile maps:{} giữ nguyên defaults.
- Browser IAB1440×1000: mởportal37to140, click đặt20388,13168 → lưu file/tmp → reload giữ ID/toMap140/toX5280/toY9600; drag→20508 rồi discard, chọn9101 tựđến1792,1792/tênmặcđịnhđổi, thêm/xóa/Hủy chuyểnmap/giữ nháp, V/B/T/helpTab/Esc đạt. API400đíchsai/403origin; sourceNPC/zone/DB/registry/assets không đổi. Test dùng MAP_MANAGER_PORTALS_CONFIG=/tmp/jx-manager-portals-test.json trên4580, không lưu thử source.
- Mobile390×844 form/toolbar kiểm ảnh: body390, toolbar cuộn nội bộ; document.scrollWidth695 do môi trường có lớp chú thích ngoàibody, không coi phép đo root là đạt. Form vừa viewport, không cắtinput. Native/touch thật chưa kiểm. Ảnh /tmp/jx-manager-portals-evidence/{desktop,mobile}.jpg đã xem.
- Typecheck/build đạt(cảnh báo chunk cũ). Portal3 (store/default/CAS/empty/nav/invalid +production trigger vị trí mới), NPC4/safe-zone4/publication3/Creator+Preview5 =19ca đạt. GitNexus refresh và finalgate13file/46symbol/26flow Critical do sharedMAPS/metadata chung, checkPortalsimpactLOW3; đã rà source +19ca liên quan, file mới chưatracked kiểm trực tiếp/tests. Không coi graph thiếuflow là không có tác động. Tooltest4580 đã dừng, serverUSER giữ nguyên. Không commit/push phần Manager.

## 2026-11-16 · Đã chia commit Creator; triển khai Map Manager theo USER

- Đã commit UI/UX `a8cde42`, Chơi thử `64bee57`; typecheck/5test và staged gates đạt, không push, working tree sạch trước yêu cầu tiếp theo.
- USER duyệt chỉnh action Manager theo Creator và công cụ đặt/di chuyển điểm chuyển map. Đang triển khai nguồn JSON riêng, giữ mặc định37→140 và140→37 khi chưa cấu hình, vị trí kéo/click/tọa độ, map đích/điểm đến, nav validation/CAS. Không tự đặt lại điểm thật củaUSER; config nguồn ban đầu rỗng.

## 2026-11-16 · Commit Chơi thử Map Creator

- USER yêu cầu chia commit, đã hoàn tất UI/UX ở `a8cde42` (feat(map-creator): streamline editor layout and controls). Commit tiếp theo feat(map-creator): preview maps with game characters and monsters chỉ thêm Chơi thử: API whitelist sprite, metadata player/quái, renderer/animation/depth, nav/A*/camera và khoá chỉnh sửa trong phiên thử; README/AGENTS/script +2test riêng.
- Typecheck toàn repo và5test Creator/Preview đều đạt ở /tmp/jx-creator-commit-split/{final-typecheck,final-tests}.log. UI-only tsc/bundle/DOM refs đã kiểm trước commit đầu; final source không thay đổi trong lúc chia commit. Build và browser desktop/mobile/đi lại/Esc/giữ nháp từ các checkpoint trước vẫn áp dụng, không chạy lại server USER. Không sửa project9101/registry/assets/DB/NPC/zone hay luật game.
- Không push. Cả phần UI/UX và Chơi thử đã được chia vào2commit; không còn code Creator chờ commit. Cần restart Map Creator để nhận bản đã commit. Native/touch thật chưa kiểm.

## 2026-11-16 · Commit UI/UX Map Creator

- USER yêu cầu chia commit UI/UX và Chơi thử. Commit này chỉ gồm bố cục header/toolbar/tài nguyên phải, icon/tooltip/phím tắt, Lưu thiết kế vs Mở/Đóng map, dialog thuộc tính/xác nhận, chấm tròn đỏ nháy/xanh và README. Chơi thử được giữ ngoài commit này để commit riêng ngay sau.
- Đã dựng cây staged riêng ở /tmp/jx-creator-commit-split/ui-tree: tsc tool và bundle cùng plugin CSS của server đạt; không phụ thuộc Preview.ts/PreviewAssets/API mới. GitNexus staged5file/53symbol LOW; không coi0flow là không ảnh hưởng. Các kiểm tra browser desktop/mobile/focus từ lượt triển khai vẫn áp dụng; không đổi hành vi khi chia commit.
- HEAD nền751fb47; không push. Nguồn9101/registry/assets/NPC/vùng an toàn/DB giữ nguyên; không khởi động/dừng server USER.

## 2026-11-15 · Đổi pulse thành chấm tròn

- USER đính chính icon trạng thái cần hình tròn. Đã thay đường nhịp tim bằng SVGcircle tô currentColor; giữ đỏ nhấp nháy/map mở và xanh tĩnh/map đóng, reduced-motion và nhãn. Chỉ đổi hình icon, không đổi hành vi hoặc dữ liệu. Kiểm SVG/diff đạt; không commit/push, HEAD751fb47.

## 2026-11-15 · Pulse trạng thái nút Mở/Đóng map

- USER hỏi ý nghĩa Thiết kế bản3: revision bản lưu, bản đang dùng trong game có thể khác bản đã lưu mới. USER yêu cầu map bật dùng icon pulse đỏ nhấp nháy trên Đóng map, chưa bật/đã tắt dùng pulse xanh và nhãn Mở map. Đã sửa riêng icon/class theo trạng thái publication trả về; giữ nguyên hành vi/backend.
- CSS animation1,6s chỉ trên icon đỏ; prefers-reduced-motion dùng đỏ tĩnh, nhãn vẫn rõ. Đây là ngoại lệ animation theo yêu cầu USER, đã ghi README. Typecheck/diffcheck đạt; IAB thực trạng thái mở=rgb248,113,113/animationmap-live-pulse, đóng=rgb185,216,191/none và đúng nhãn. Ảnh /tmp/jx-map-pulse/{open,closed}.jpg đã xem.
- Kiểm với registry bản sao /tmp/jx-map-pulse/registry.json và tool4581, không tắt map thật9101/không thay project/assets/DB. Tooltest đã dừng; server USER giữ nguyên. HEAD751fb47, không commit/push; UI trước và lượt này vẫn chưa commit.

## 2026-11-15 · Creator bố cục gọn và preview nhân vật/quái (chưa commit)

- USER yêu cầu gom toolbar/phím trợ giúp1hàng, gộp chọn map + trạng thái game và tên map, thuộc tính qua icon, tài nguyên sang phải; bổ sung preview có nhân vật/quái thật kiểm tỷ lệ. Đã triển khai; giữ HEAD751fb47 và toàn bộ UI chưa commit từ lượt trước. Không commit/push.
- Header chung có tên map chỉnh tại chỗ, icon mở điểm vào qua Dialogs. Editor bên trái, resource/inspector bên phải; desktop tools trái/views phải cùng hàng; mobile cuộn nội bộ không tràn trang. Cọ theo mode, tên/hint dưới canvas; Chơi thử có hàng điều khiển riêng.
- PreviewAssets chỉ đọc metadata sprite gốc và serve22sheet tham chiếu qua API whitelist. MapPreview vẽ nhân vật nam mặc định nhiều lớp+bóng và3quái thật có sprite sẵn (3hổ), không placeholder; frame/dir/anchor/scale theo metadata. Đứng/chạy/đổi hướng, depth cùng world; click/touch đi A* + nav alpha/manual/collider/clearance9 dùng chung shared, tốc nền theo SPEED resolver. Camera theo người/entry/zoom1:1, stop/Esc trả camera cũ; preview khoá chỉnh sửa và không ghi actor/spawn/project/serverDB. Không phải combat/AI server; tool spawn vẫn riêng.
- Browser IAB1440×1000/390×844: toolbar tất cả cùngY, header có1namefield, rightsidebar đúng, không tràn1425/375; icon settings/Esc, sprite+bóng/che khuất, clicknhânvật1792,1792→1904,1880, vềentry vàdừngzoom15%, chơi bản nháp chưa lưu/giữ dirty rồi discard đạt. Source9101revision3/94objects/enabled giữ nguyên. Ảnh /tmp/jx-map-preview-evidence/{desktop,mobile,mobile-preview}.jpg, desktop/mobile đã xem. Chưa thiết bịtouch/native thật.
- GitNexus refresh hoàn tất; diff gate gồm UI/server tool và tracking, file preview mới kiểm trực tiếp qua source/tests (chưa tracked). Không coi graph thiếu flow là không ảnh hưởng.
- Typecheck/build đạt(cảnh báo chunk cũ), Creator3ca + preview2ca đạt. Không sửa gameplay/formulas/generated/assets/DB. Tooltest4581 dừng sau kiểm, không đụng server USER4569/2567/5173; restart Creator4569 để nhận UI/API mới. README/AGENTS/BACKLOG cập nhật.

## 2026-11-15 · Commit Bật/Tắt map và tối ưu UX Map Creator

- USER yêu cầu commit hiện trạng rồi tối ưu UI. Đã commit `751fb47` feat(maps): publish custom maps and return stranded players to town, không push; đây là commit nguyên khối đăng ký/pipeline/runtime/client/bot/tool/test. HEAD khớp, không đổi nhánh hiện có codex/viewport-culling.
- Tiếp theo UX Creator: icon SVG riêng cho công cụ, tooltip/phím tắt kiểu editor, chữ ngắn; tách Lưu thiết kế với Mở/Đóng map trong game. Đã xong và kiểm tra, chưa commit phần UI mới. Icon/tooltip/shortcut V/I/H/B/E/P, Spacepan, zoom0/+−, cỡcọ[/], Ctrl/Cmd+D/undo; bỏ qua input/dialog/busy/drag, save chốt thuộc tính. Công cụ có tên/hint thường trực, phím trợ giúp/focus/Esc; cọ theo mode, thuộc tính nâng cao đóng mặc định. Lưu thiết kế tách khối Trong game, Mở/Đóng map; xuất/backup vào Tùy chọn tệp. Confirm bỏ nháp/thay nền dùng dialog tool (confirm browser làm gián đoạn Chrome, đã thay và kiểm Hủy/Bỏ thay đổi).
- Typecheck/build + Creator3ca đạt. Chrome thử phím/inputguard/duplicate95→undo94; IAB desktop1440×1000 và390×844 không tràn ngang (375px), inspector không tràn, tooltip focus/help Tab/Esc/trả focus và bỏ nháp đạt. Ảnh /tmp/jx-map-creator-ux/{desktop,mobile}.jpg đã xem desktop/mobile; chưa native/touch thật. Không lưu thay đổi demo,9101revision3/94objects/enabled giữ nguyên, không đụng DB/assets/luật game. README cập nhật.
- GitNexus refresh HEAD751fb47, gate7file/35symbol LOW,0flow; setMode trùng tên đã đối chiếu UID Creator LOW8 và callsite nguồn. Không coi graph thiếu flow là không ảnh hưởng. Test4581 đã dừng; USER đã tự bật lại4569/2567/5173, giữ các tiến trình đó; cần restart Creator4569 để nhận bundle UI mới.
- Trước đó USER yêu cầu dừng server: đã dừng2567/5173/2568/5174/4569/4570; lượt UX chỉ khởi động tool kiểm thử riêng.

## 2026-11-15 · Bật/Tắt map Creator và fallback Biện Kinh (chưa commit)

- USER duyệt triển khai bật/tắt, thêm yêu cầu trả người đang ở map không còn dùng được về Biện Kinh37. HEAD87eccd9 giữ nguyên; không commit/push, không sửa cấu hình NPC/vùng an toàn USER.
- Creator thêm loại map + nút/xác nhận Bật/Tắt; pipeline PublicationStore xuất/dùng lại immutable build, kiểm nav/entry, cập nhật manifest rồi registry custom-maps.json atomic/revision. Giữ nguồn/build khi tắt; không sửa catalog.gen.ts. Manager làm mới danh sách/focus/10giây, map tắt giữ preview/nhãn Đã tắt, giữ bản nháp.
- Server đọc registry động, chặn join/teleport và room build cũ; online chuyển37 qua transfer chuẩn, offline canonicalize lúc đọc/enter-map; logout không ghi lại map hỏng. Mất đăng ký/thiếu map.json/nav.json cũng fallback. Client/bot sync registry/preflight; travel/training lọc map tắt. MapState.mapId đổi uint32 để giữ ID1000–999999 (test91001 bắt được lỗi uint16).
- Map9101 Đồng cỏ thử nghiệm revision3 đã BẬT qua UI, build r3-bc3ba525; nguồn3584×3584/94world giữ nguyên. Chrome thật: vào9101 → Tắt → thông báo/chuyển Biện Kinh; Manager còn nhãn Đã tắt → bật lại nhận map. Ảnh /tmp/jx-map-enable-evidence/{creator-enabled,manager-enabled,returned-bien-kinh,grass-game}.jpg. HUD xác nhận chuyển map; screenshot scene game bị đen trong phiên thử nên không coi là bằng chứng render địa hình. Dùng server2568/client5174 và DB /tmp/jx-map-enable-demo, không thao tác DB người dùng2567.
- GitNexus đã refresh; diff gate30file/82symbol/80flow riskCritical do đường tick/transfer/auth dùng chung. Đã đọc nguồn và hồi quy liên quan; đồ thị bị giới hạn nhánh/entry, không coi thiếu flow là không có tác động. File mới chưa tracked được kiểm nguồn/test trực tiếp.
- Typecheck/build đạt (cảnh báo chunk lớn cũ). Publication/access3ca gồm build reuse/revision/CAS/collision, real Colyseus join/teleport/online/offline/mất đăng ký/thiếu tài nguyên đạt. Creator3/Manager4/Auto34/bots10/safe-zones4 =55ca hồi quy đạt. Bot team fixture thêm HTTP preflight mock. Native/mobile thật chưa kiểm. Tài liệu Creator/Manager/root/AGENTS cập nhật; cần restart server/build client khi cài code lần đầu, sau đó bật/tắt đọc động; remote phải triển khai cả asset/manifest.

## 2026-11-15 · Kiểm tra animation ngựa cho ý tưởng thuần hóa

- USER hỏi sprite có hỗ trợ ngựa tấn công; chỉ điều tra, chưa duyệt triển khai. HEAD87eccd9 khớp CURRENT, giữ thay đổi tracking có sẵn.
- Metadata hiện có tách 3 lớp HorseFront/Middle/Back (12/13/14), các mẫu row3/4/7/8/11/22 có RideCut/ha01 và RidePuncture/ha02 đủ8hướng. Mẫu Hắc Mã row3: Cut12frame/hướng, Puncture14; có đứng/chạy/wound/die. Đây là pose khi cưỡi, chưa phải actor ngựa hoang.
- Đã ghép và xem sprite thực Hắc Mã không người cưỡi: /tmp/jx-horse-actions.png, hàng đứng/Cut/Puncture. Cut có chồm và nhấc hai chân trước, phù hợp tái dụng làm đòn ngựa; Puncture chuyển động nhẹ, không khẳng định có cú đá hậu/cắn riêng. Art vẫn có yên/cương.
- Chức năng map ngựa/AI chiến đấu/rơi vật phẩm ngựa chưa triển khai; có thể dùng chung luật server cho Web/Desktop/Mobile, cần bổ sung render actor3lớp. GitNexus index87eccd9, queryhorsePreview đối chiếu source. Không sửa code/assets/DB, khôngcommit/push; không thêm/tick backlog vì mới hỏi khả năng.

## 2026-11-15 · Thảo luận bật/tắt map tự dựng (chưa triển khai)

- USER hỏi cần action enable/disable và khienable có xuất hiện MapManager. Đã xác minh Creator chỉexport build/catalog-entry; sharedMAPS lấycataloggen vàManager bootstrap lọc loạiCity/Capital/Field/Cave/Country + kiểmasset. Chưa có registry/toggle map dùng tronggame.
- Đề xuất action Bật map thực hiện kiểm bảnlưu/build/tài nguyên/nav/entry và đăngký/phânphối qua pipeline, dùngcấuhình custom riêng khôngsửataygen; sauđó Manager cùnggameđọcnguồnchung. MapđăngkýbịTắt vẫnhiệntrongManager kèmtrạngthái đểquảntrị, gamechặnjoin/teleport/portal vànhânvậtcũvềthành. Projectnháp vẫnởCreator, chưađưa vàogame. Chỉthảoluận,chưaduyệttriểnkhai; khônghứalivepatch.
- HEAD87eccd9 khớp checkpoint, chỉcậpnhậttracking, khôngsửamã/config/project/DB/commit.

## 2026-11-15 · Xác minh nơi lưu map thử Map Creator

- USER hỏi không thấy map đã tạo. Đã xác minh file projects/9101/project.json và API4569/projects trả Đồng cỏ thử nghiệm,revision3; ground3584×3584,94objects (44cây/6đá/44bóng theo lịch sử), buildr3-a0dd7623 còn trên ổ đĩa. Không có9101 trongcatalog chính nên chưa hiển thị MapManager/Xaphu; bản chơi thử trước dùng bootstrap riêng trong/tmp, khôngpublish.
- HEAD87eccd9 (commitNPC củaUSER) mới hơn checkpoint a4b836e; đã báo và giữnguyên. Lượt này chỉ kiểm tra/lưu checkpoint, không sửa code/config/project/commit.

## 2026-11-15 · Đã chia commit luật chiến đấu và giao diện pen/minimap

- USER yêu cầu commit phần mới, tách luật chiến đấu và giao diện tool. Luật đã commit `d9a7828` (`feat(combat): enforce town safe zones by world coordinates`): shared hình học/config, server/client/bot và3test core. Cấu hình USER lưu map1 (9điểm)/map37 (42điểm) đã validate và đi cùng commit luật.
- HEAD (commit chứa checkpoint này): `feat(map-manager): add safe-zone pen and zoomable minimap` — UI pen/minimap/zoom/xemNPCthật, API+store atomic/CAS, test store riêng, scripts/README. Đây là commit thứ hai, phụ thuộc commit luật ngay trước; test core không import store của tool.
- Typecheck/build đạt (cảnh báo chunk lớn hiện có); safe-zone4/NPC4/Auto34/effects20/bots10 =72test đạt. Các kiểm tra Chrome về pen/minimap/zoom/390×844 ở checkpoint trước vẫn áp dụng; lượt này chỉ chia commit/tách file test, không sửa gameplay hay giao diện.
- GitNexus stagedgate core16file/52symbol/31flow Critical do luật combat dùng chung; đã đối chiếu đúng phạm vi và hồi quy. Gate all trướccommit bao gồm cả fileNPC USER sửa, không có nghĩa file đó được stage/commit. Không push.
- Giữ ngoài hai commit: `packages/shared/src/npcs/town-placements.json` (vị trí NPC USER đã lưu) và `.codex-attachments/` (ảnh tham chiếu local). Không xóa/ghi lại dữ liệu này, không sinh asset/đụng DB. Không còn code pen/minimap chờ commit sau checkpoint này.

## 2026-11-15 · Minimap làm nền chính, zoom và xem NPC thật (chưa commit)

- USER yêu cầu preview zoomin/out, toàn map dùng minimap, chỉ xem khu NPC thật khi cần hướng. Đã sửa tools/map-manager UI: mởmap mặcđịnh mini/fit, nền mini/detail chọn rõ ràng; zoomwheel/+− giữmini ởmứcphónglớn; fitScale làm mốc100%mini, giới hạnthu nhỏ theo map; Toànmap quaymini, Vềđiểmvào zoomentry. XemNPCtrênmapthật focusđúngNPC/100%native, ground+object chỉtảiởdetail/khuvựcnhìnthấy. Nềnmini chỉhiệntênNPCchọn tránhchồngchữ.
- Typecheck đạt. Chrome thật4570: mặcđịnh toànBiệnKinh, +12lần→2330%mini, −đạt; nútNPCdetail→resdetail/zoom100%/tọađộNPC20238,13118, đãxemhình thật. Penmini vẽ4điểm/khépđạt, zoom+/− giữnguyên tọađộ; discard quaMởlạibảnlưu giữsourcemaps:{}. 390×844 width375≤390, zoom130%đạt; ảnh /tmp/jx-minimap-evidence/{minimap-pen,mobile}.jpg, desktopđãxem, chưathiếtbịtouch/native thật.
- GitNexusimpact draw/inspector có nhiều symbol trùng; openTownLOW2callers. Thayđổi chỉcamera/renderUI, giữnguồnNPC/vùng vàgameplayđãlàmtrước. HEAD8c7efc6 khớp checkpoint; khôngcommit/push/asset/DB. Bản4570/tabminimap/Pen khôngnháp sẵnUSER dùng. README/AGENTS cậpnhật.

## 2026-11-15 · Pen vùng an toàn thành thị đã triển khai (chưa commit phần mới)

- USER yêu cầu commit hiện trạng trước rồi triển khai pen. Đã chia 4305c35 MapCreator; 62cce60 MapManager/NPC8hướng; 8c7efc6 nghiên cứu/tracking, không push. Ảnh .codex-attachments giữ local ngoài commit.
- Map Manager4570 thêm Công cụ Pen: vẽ click/chạm, khép/click điểm đầu, lùi/hủy nét, chọn/đổi tên vùng, kéo đỉnh/click cạnh thêm điểm/chọn điểm nhậpXY/xóa, nhiều polygon/tô lớp phủ, reset toàn map có xác nhận và Lưu riêng. Bản nháp NPC tách vùng; chuyểnmap/reload cảnh báo cả hai. Atomic store/CAS theo map, kiểm hình học trước ghi, mapluyệncông bị chặn. Không cho lưu vùng rỗng mở PK cả thành; reset null xóa override về fullsafe.
- Shared safe-zones.ts + town-safe-zones.json; trong polygon/biên chặn cast chủ động/PK/hit cả hai phía, ngoài giữ luật PK hiện có. Server command/queuedcast/castNow/targeting/hit kiểm tọa độ, regen theo vùng; clienttarget/Auto/bot/dáng đứng chạy theo vị trí. Hàoquang/bịđộng giữ cũ, trạngthái vẫn chạy hạn nhưng không gây sát thương khi một phía an toàn. Không đổi quyền NPC/ID/action/buy/stash/KNB hoặc spawn. Cấu hình cần restartserver/reloadclient/buildproduction, khônglivepatch.
- Typecheck/build đạt(cảnhbáochunkcũ); safe-zone4ca gồm biên/vùnglõm/nhiềuvùng/cạnhthẳng/CAS/reset + cast/PK/hit ngoài–trong thật đạt. Auto34/effects20/NPC4/bots10 đạt. API400vùngrỗng/stale/field và403origin, filekhôngđổi. Graph impact commandCastLOW, targeting/updatePlayer/applyHit/castNow/regenHIGH do dùng chung; đã báo trước và kiểm hồi quy. Một số UI/update UID UNKNOWN, xác minh trực tiếp source/caller, không coi graph rỗng là an toàn.
- Chrome thật4580/file/tmp: vẽ4điểm, khép, kéođỉnh, đổi tên qua input, save/reopen giữ đúng; lùi/hủy nét và Hủy chuyểnmap giữnháp đạt. 390×844 khôngtrànngang; ảnh /tmp/jx-pen-evidence/{desktop,mobile}.jpg, desktop/mobile đã xem. Bản cuối4570 đã thử clickcạnh thêmđiểm4→5 vàxóađiểm5→4, sauđódiscard khôngghi source. Nguồn NPC/zone thực maps:{} khôngđổi; bản4570 đã mởBiệnKinh/Pen khôngnháp đểUSER dùng. Vùngdemo chỉ ở/tmp, không tự áp ranhthành. Chưa kiểm native/mobilethật hoặc giaochiến trong scene với polygon tùy chỉnh. Luật shared dùng cả3nền tảng.
- HEAD8c7efc6, phần pen/gameplay mới chưacommit theo thứ tự USER yêu cầu commit hiện trạng trước; README/rootAGENTS/research có ghi nguồn và cách dùng. Final graph gate bao gồm file mới theo intent-to-add; do chạm combat dùng chung, riskCritical/31flows ở lượt đầu, đã kiểm nguồn và các test liên quan. CLI hiển thị danh sách rút gọn, không coi là đồ thị đầy đủ. Không đụng DB hay sinhasset ở lượt này.

## 2026-11-15 · Triển khai pen vùng an toàn theo USER

- Đã chia commit hiện tại: 4305c35 MapCreator; 62cce60 MapManager/NPC8hướng; 8c7efc6 nghiên cứu/tracking. Không push, ảnh tham chiếu .codex-attachments giữ local. USER đã duyệt triển khai khoanh vùng bằng pen, đang thực hiện; chưa có vùng thật áp dụng.

## 2026-11-15 · Commit Map Manager theo USER

- Đã commit 62cce60: NPC placement/sidebar/8hướng, shared adapter, generator metadata, README và kiểm thử. Test4ca/typecheck đạt; graph gate235symbols/7flows tập trung tool. CLI chỉ in15symbols dù --limit1000; phạm vi đã đối chiếu staged files/source, không xem là danh sách hiển thị đầy đủ. Tiếp theo commit nghiên cứu/tracking rồi triển khai pen.

## 2026-11-15 · Commit Map Creator theo USER

- Đã commit 4305c35: tool Map Creator + kiểm thử/cấu hình chạy/tài liệu riêng. Test3ca/typecheck đạt; giữ project upload/ảnh tham chiếu ngoài commit. Tiếp theo commit Map Manager rồi tài liệu nghiên cứu, sau đó triển khai pen vùng an toàn đã được USER yêu cầu.

## 2026-11-15 · Nghiên cứu vùng an toàn thành thị (chưa triển khai)

- USER chỉ yêu cầu study: cấm dùng chiêu/PK trong thành, ra ngoài vẫn luyện công/PK, tham khảo SHXT. Tài liệu docs/research/town-safe-zones-study.md ghi hiện trạng, nguồn gốc, giới hạn và thiết kế đề xuất. Hiện safe/pvp áp toàn map; City/Capital không có ranh theo vị trí. SHXT xác minh FightState/script station/waypoint và TRAPX/Y safe↔fight ở map đặc thù; chưa phục hồi ranh gốc 1/37 (hash trap không khớp Lua biết tên).
- Đề xuất vùng polygon cấu hình trong Map Manager, shared query theo tọa độ, server kiểm cả hai bên lúc cast/hit, giữ luật PK hiện có ngoài vùng; không gộp quyền NPC/regen vào biến combat. Ngoại lệ hào quang hiện có và chính sách trạng thái đang tồn tại cần chốt riêng nếu cấm tuyệt đối. Chưa được duyệt triển khai.
- GitNexus current HEAD aca6c91/context commandCast/canAttack khớp mã; nguồn SHXT graph không có flow phù hợp, kiểm script PAK thắng trực tiếp. Chỉ ghi nghiên cứu/tracking, không sửa mã/config/assets/DB/commit. Giữ toàn bộ thay đổi trước.

## 2026-11-15 · Bổ sung NPC 8 hướng theo USER (chưa commit)

- Sinh bằng gen-assets từ VLTK-SHXT các passerby004_4/037_4/040_4 (đủ 8 hướng), generator giữ bản _1. Mẫu NPC trong towns.ts dùng bản _4, giữ nguyên ID/name/action/dx/dy/dir; bản lưu cũ giữ nguyên res. Không sửa tay *.gen.ts/publicassets; manifest chỉ pack npc đổi.
- Map Manager có 9 hình: 6 mẫu hiện tại + 3 hình cũ cố định. Tên hướng la bàn, 1 hướng khóa select và có hướng dẫn chọn hình 8 hướng, Rương 2 hình; metadata dirs từ sprite thực. Đổi res/dir không ghi action. README cập nhật; nguồn placements vẫn maps:{}.
- Typecheck/build đạt (cảnh báo chunk lớn cũ). 4 test đạt, có kiểm cả 6 chức năng qua đủ 8 dir: save/reopen/adapter giữ ID/action/tọa độ và NPC_WINDOWS đúng. Chrome thật xoay Thợ rèn NW, Xa phu SE, Bán ngựa NW/SE giữ shop/travel/horse; thử hình cũ khóa hướng và giữ action. Đã xem ảnh /tmp/jx-map-manager-evidence/npc-directions.jpg, ảnh đầy đủ npc-directions-full.jpg. Bỏ toàn bộ bản nháp thử, tool4570/tabBiệnKinh sẵn dùng. Chưa thử giao dịch thực trong scene hoặc native/mobile thật; logic tương tác/server không sửa.
- HEAD aca6c91 khớp checkpoint; giữ các thay đổi trước, không commit/push. Dữ liệu dùng chung Web/Desktop/Mobile, tool loopback và chưa đóng gói native.

## 2026-11-15 · Xác minh NPC 8 hướng trong VLTK-SHXT

- Theo USER, tra trực tiếp bảng npcres và header/giải mã SPR của Client_VLTK_SHXT. Có passerby004_4 (Thợ rèn), passerby037_4 (Bán ngựa), passerby040_4 (Xa phu), dùng các file *z.spr với 8 hướng thật; lần lượt 152/152/80 frame. Bản _1/_2/_3 dùng *s1/s2/s3.spr, mỗi file chỉ 1 hướng.
- Đã xem contact sheet đủ 8 hướng tại /tmp/jx-npc-directions/preview.png; bản _4 là dáng đứng, riêng Thợ rèn không kèm bàn/lò rèn. Nguồn bảng 普通npc资源.txt + 人物类型.txt, giải quyết đường PAK qua source.ts/hashindex.ts; chi tiết file/hash ở /tmp/jx-npc-directions/results.json. Generator hiện chưa chọn các bản _4.
- Kết luận có thể bổ sung tài nguyên gốc để chọn NW/SE trong Map Manager và game; chưa sinh asset, đổi sprite, sửa UI/config hoặc commit/push. Đây là điều tra, chờ USER yêu cầu triển khai. HEAD aca6c91, giữ các thay đổi sẵn có.

## 2026-11-15 · Sidebar map có preview trong Map Manager

- USER yêu cầu thay select thành sidebar map thành thị/luyện công, có tên và ảnh preview. Đã đổi tools/map-manager: sidebar trái có43card, nhómThànhthị2/Luyệncông41, tìm tênkhôngdấu/ID, thumb→minimapfallback, lazyload và trạngtháichọn/thiếuasset. NPC list + inspector chungcộtphải; mobile sidebar lêntrên với vùngcuộn riêng.
- Bootstrap thêm Field/Cave/Country vào nhóm luyệncông; chỉ cho xemmap, tắt Thêm/LưuNPC và không gọi endpointNPCthành. Backend vẫn từchốighiNPC mapluyệncông; chưa triểnkhai spawn/BossXanh. Chuyểnmap cóbảnnháp dùng Xácnhận/Hủy, không tự lưu.
- GitNexusimpact openTownLOW(1caller), controls/inspectorMEDIUM(7affected), đãgiữphạmvitool; khôngsửagameplay/sharedconfig. HEADaca6c91 khớp checkpoint, giữ thayđổitrước/ngườikhác.
- Typechecktoànrepo/testmapmanager3ca/diffcheckđạt. Chrome thật: chọnBiệnKinh→sửanháp→Hủygiữtên→XácnhậnmởPhượngTường; tìm140/mởDượcVươngCốcpreview vànútLưuoff đạt. APIbootstrap43map/2city/41training/0editabletraining, PUTNPC140 trả400. 1440×1000/390×844 khôngtrànngang,43ảnhpreview; đãxemảnh /tmp/jx-map-manager-evidence/sidebar-{desktop,mobile}.jpg. Toolbảncuốichạy4570, tabBiệnKinh giữdeliverable.
- SourceNPC town-placements.json vẫn maps:{}, khôngsavebảnnháp/khôngđụngDB hoặc publicassets/khôngcommitpush. README cậpnhật; chưa native/điệnthoạithật.

## 2026-11-15 · Map Manager NPC thành thị theo USER (chưa commit)

- USER yêu cầu tool map mới, NPC thành thị trước, spawn quái/Boss Xanh sau; Lưu ghi trực tiếp cấu hình trong code. HEADaca6c91 khớp checkpoint; giữ thay đổi MapCreator và sprite Rương/gen-assets/data.gen/cachemeta có sẵn, không commit/push.
- Tool tools/map-manager, npm run map:manager, localhost4570. UI theo guideline: chọn thành, danh sách/tìm NPC, add/delete/role/name/res/dir, click/kéo vị trí, x/y/snap, pan/zoom/minimap/ground+objectchunks/nav/previewframegốc. Chỉ6dịch vụ hiệncó, chưa mọi NPC/quest hoặc spawn. Không Phaser/HMRgame/dependency mới. Dùng Dialogs chung cho xác nhận/Hủy/Esc/focus sau khi phát hiện nativeconfirm không ổn định qua extension; dialog nội bộ đã thử xóa/lưu và Esc không đổi dữ liệu.
- Source packages/shared/src/npcs/town-placements.json(version1/maps), shared placements.ts adapter absolute→offset và TOWN_NPCS áp override theo thành. DEFAULT_TOWN_NPCS giữ fallback/map140 và sprite Rươngpasserby198 từ thay đổi có sẵn. Backend atomic save/CAS theo map, chỉloopback/sameorigin, giới hạn dữ liệu/IDs/action/res/dir/tọađộ và canStandAt/getGrid. Giữ nguyên thành khác; [] có nghĩa xóa hết NPC thành đó. Một tiến trình tool/file, chưa khóa liên tiến trình.
- Lưu trực tiếp source theoUSER, không nútApplygiả: watcher dev có thểreload/restart; production cầnbuild/tảilạiclient, chưa livepatchscene. Cấu hình nguồn mặc định giữ maps:{} lúc bàn giao; mọi thao tác thử ghi /tmp/jx-map-manager-test-config.json qua cổng4580, không đặt lại NPC thật/DB/assets.
- Kiểm typecheck toànrepo/buildclient đạt(cảnhbáochunklớncũ),3caunit validation/save/reopen/stalerevision/mapisolation/emptylist/gameadapter. HTTPstale/blocked/origin rejected và file không đổi. Chrome thật rename(inputevent)/x/snap/dir/drag20270,13118→20305,13138/add7→save→PhượngTường6→BiệnKinh7/delete→save6/Esc đạt. 1440×1000 và390×844 khôngtrànngang, đãxemảnh /tmp/jx-map-manager-evidence/{desktop,mobile-final,final}.jpg; bản4570 mở BiệnKinh mặc định và giữtabdeliverable. Chưa native/điệnthoạithật hoặc chạy lại scene game bằng vị trí tùy chỉnh; adapter/build kiểm đường dữ liệu.
- GitNexuscontext/impactTOWN_NPCS UNKNOWN không cócallergraph; đã xác minh text WorldScene/npcState trước sửa và giữcontract. Indexrefresh xong, kiểmdifftrước bàn giao; không coi graph rỗng là không ảnh hưởng. MC2xong trongphạmviNPC, READMEtool/root/AGENTS đãghi. Quái/BossXanh chưa triểnkhai.

## 2026-11-15 · Tạo map thử từ terrain pack theo USER

- USER cho phép thay ảnh chưa truy xuất được bằng cách tạo ground pack nhiều mảnh ngẫu nhiên rồi ghép. Đã dùng built-in ImageGen tạo texture cỏ mới1254×1254 (không phải ảnh gốc sessionTerrain); prompt/source lưu trong tools/map-creator/projects/9101/source.
- Cắt24crop512×512, đặt81lượt với overlap96px, chọn theo sai khác vùng chồng và đường cắt min-error bằng DP; giữ nativepixel, không xoay/lật/upscale. Source/quilt.cjs + recipe.json tái lập seed9101. Ground3584×3584 WebP lossless12.834.132bytes; đã xem preview và crop mép nối1:1.
- Tạo project9101 “Đồng cỏ thử nghiệm”, upload qua APItool vì Chromeextension filechooser yêu cầu Allow access to file URLs; không đổi quyền extension. Lưu revision1, entry1792/1792, world0/blockedtay0. Exportbuildr1-ecd76e96 có49ground512×512/nav112×224, kiểm kích thước và toàn bộ mask khôngchặn đạt; verification.json lưu nguồn.
- Mở lại bản lưu trên Chrome thật localhost4569, chọn Vừa khung, thấy map/ground3584/revision1 đúng; giữ tab deliverable. Screenshot source/editor.jpg. Chưa chơi tronggame/đăngkýcatalog hoặc đặtworld/quái; spawn tool vẫn đểsau. Chưa lấy ảnh gốc sessionTerrain, không còn bị chặn bản demo theo hướng mới.
- Chỉ thêm dữ liệu project gitignore và tracking, giữ source tool/thay đổi trước, HEADaca6c91; khôngcommit/push/DBgame/publicassets. Dữ liệu demo lưu tools/map-creator/projects/9101; tool vẫn chạy4569.

## 2026-11-15 · Triển khai Map Creator theo USER (chưa commit)

- USER yêu cầu tool Map Creator: upload ground/world, sắp xếp/cài đặt world rồi lưu; tách tool spawn quái/Boss Xanh để làm sau. HEAD `aca6c91` khớp checkpoint; giữ thay đổi tracking có sẵn, không commit/push.
- Tool Node/esbuild/Canvas độc lập ở tools/map-creator, lệnh npm run map:creator, localhost4569. Không thêm dependency hoặc nạp Phaser/game entrypoint. UI token guideline tools, bundle Dialogs dùng chung với skin tool, responsive desktop/mobile. Skill design-taste không áp dụng editor/admin nên dùng guideline repo; isometric-map-creator dùng để đối chiếu phân lớp, không dùng schema tool khác thay game schema.
- Có create/list/open/save project theo ID, ảnh upload PNG/JPG/WebP chuẩn hóa WebP lossless/hash, ground giữ kích thước, world instances kéo/đặt/nhân bản/xóa, anchor/scale/depth/collider ellipse, paint/erase blockers/entry, undo/redo50bước, zoom/pan/grid, backup JSON. Atomic save/revision chống ghi đè tab khác; kiểm dữ liệu backend, same-origin/Host/loopback và giới hạn upload/path. Ảnh/project/build gitignore.
- Export lưu snapshot rồi cắt ground512, world pages/frame/piece theo MapView (dùng lại frame trong chunk), nav32×16 gồm manual+collider+alpha, catalog-entry/minimap/thumb/preview. Giữ nguồn manual blockers riêng tránh collider cũ. Xuất vào project/builds, chưa tự đăng ký/publish game, không sửa shared MAPS/gen-maps/public/assets/manifest/DB. Chưa chơi map tự dựng trong game hoặc chứng minh đường liên thông; sprite lớn/công trình phức tạp còn cần tích hợp/phân mảnh.
- Kiểm: typecheck toànrepo/buildclient đạt (cảnh báo chunk lớn cũ);3caunit có upload/save/revision/collider move/edge tile/alpha/entry/depth. Chromium thật1440×1000 và390×844: create/upload/place/drag/scale/collider/duplicate/undo/redo/paint/save/reload/export/Esc đạt, không pageerror/tràn ngang; touch mô phỏng đặtworld, sai scale rollback, delete/undo, Esc trảfocus và API stale revision/origin/ID rejection đạt. Dữ liệu thử riêng /tmp/jx-map-creator-browser, ảnh/harness /tmp/jx-map-creator-check. Chưa native/điện thoại thật hoặc che khuất runtimegame.
- GitNexusCLI index nềnaca6c91; impact MAPS UNKNOWN đã đối chiếu source, writeCatalog CRITICAL nhưng không chỉnh hai symbol này. Symbol tool mới chưa có index lúc kiểm impact, đã kiểm callsites nguồn; refresh graph và kiểm diff trước bàn giao. MC1 xong trong phạm vi editor/lưu/xuất; tool spawn và bước đăng ký game để sau theo USER. READMEtool/root/AGENTS cập nhật.

## 2026-11-15 · Điều tra tầng 2 chiêu 80/150 Côn Lôn (chưa sửa mã)

- USER yêu cầu điều tra và đọc docs; xác nhận phạm vi Côn Lôn. HEAD `aca6c91`, nhánh `codex/viewport-culling`, cây làm việc sạch lúc bắt đầu; khớp checkpoint culling hiện tại. Đã đọc `docs/skills-layers.md`, `docs/formulas/skills.md` và đối chiếu KN10.
- Đã xác minh lỗi Đao: Ngạo Tuyết Tiêu Phong372 → Khiếu Phong Tam Liên Kích373 và Cửu Thiên Cương Phong1080 → Phong Minh Ngọc Toái1108 đều mở từ cấp chiêu11. Đạn178/342 có `autoExplode=true`; SkillEngine.step bỏ collide, chỉ gọi area cho nhịp nổ và lúc hết hạn. area gây sát thương nhưng không gọi event collide, nên tầng2 không được launch dù dữ liệu và tooltip có. Đây là lỗi engine dùng chung, không phải thiếu skill con hoặc asset.
- Harness chạy SkillEngine thật với mục tiêu bất tử ở100px, bước25ms/8giây, cấp chiêu10/11/20 (12 tổ hợp):372/1080 không launch con và không gọi collide ở cả3cấp;375 Lôi Động Cửu Thiên launch387 từ11 (4→8hit trong fixture);1081 Thiên Lôi Chấn Nhạc launch1109 từ11 (2→7hit). Các số hit chỉ mô tả fixture, không phải benchmark cân bằng. Chưa tái hiện mất tầng của hai chiêu Lôi trong browser phiên USER.
- Nguồn gốc kiểm đọc PAK thắng ưu tiên tại `Client_VLTK_SHXT/data_extract/slistcache/_unnamed/dat/ec1243ff.dat` (skills), `27c30c17.dat` (kunlun.lua), missles qua source.ts với JX_CLIENT chỉ định; đường mặc định jx-origin/data_extract không tồn tại trên máy. Lua xác nhận mốc11 và các ID. Đạn370 của1108 không có bất kỳ AnimFile nào ngay trong bảng gốc: riêng tầng này không được tự suy luận cần một sheet riêng hoặc thiếu gen. Đạn179 của373 có hình thật. Kiểm đồ thị104skill liên quan80/150 và114FXkey đang tham chiếu: metadata/các trangWebP đều tồn tại, không chứng minh mọi đạn cóFX.
- GitNexusCLI index đã refresh đếnHEAD; context eventSkill trả liên kết không phù hợp nguồn nên không dùng làm bằng chứng caller. Kết luận dựa mã thật + registry + chạy engine. Lab mặc định cấp10 là yếu tố riêng, chưa biết có phải tình huống USER. Đề xuất sửa đường phát collide cho đạn autoExplode khi thật sự chạm mục tiêu, giữ nhịp/đời đạn và tránh phát sai khi nổ rỗng; cần test hồi quy trước sửa dùng chung. Chờ USER duyệt triển khai.
- Chỉ cập nhật tracking; không sửa gameplay/gen/asset/DB, không commit/push. Luật shared áp dụng Web/Desktop/Mobile; chưa kiểm hình browser/native. KN10 mở lại một phần vì lỗi Đao mới xác minh.

## 2026-11-15 · Commit culling và báo cáo hiệu suất theo USER

- USER hủy yêu cầu đánh giá VPS, yêu cầu commit code hiện tại. Commit `perf(client): cull offscreen ground and actors` (mã xem git log), nền1668d90, nhánhcodex/viewport-culling; không push/deploy.
- Gồm culling,29ca kiểm hồi quy, tài liệu/trace review và dữ liệu A/B18lượt. Typecheck/build/tests/browser đã đạt ở lượt triển khai; source không đổi từ đó. Kiểm lại diff và graph trước commit. Giới hạn/thời gian mainthread tăng~1ms ghi ở02§11; chưa PF2/PF3 hoặc kiểm Mobile thật.

## 2026-11-15 · Triển khai culling ground/actor theo USER (chưa commit)

- USER duyệt triển khai; HEAD1668d90, nhánh `codex/viewport-culling`. Giữ tài liệu điều tra chưa commit từ lượt trước; không commit/push.
- MapView cull ground còn giữ với margin96px, streaming/eviction không đổi. ActorView xét metadata bounds sprite/shadow/fallback/oneshot/frozen +128px; ngoài khung ẩn sprite/plate/decor và không requestSheets, nhưng tiếp tục tọa độ/anchor/clock/frame ảo và xử lý hết hạn. Không thay gameplay, viewport/render2×/MSAAoff hoặc PF2/PF3.
- Typecheck/build, effects20 + culling2 + viewport2 + speed5 (29ca) đạt; build còn cảnh báo chunk lớn cũ. Browser thật kiểm18actor/19ground ngoài khung ẩn, quay lại hiện, zoom và preset800 buffer2560×1600 đạt. Đã kiểm lại sau guard bounds oneshot/frozen/NPC; không đổi kịch bản A/B, chưa lặp toàn ma trận sau guard.
- A/B Chromium/MetalM1Max:18lượt=3cảnh×3lặp×2cấu hình×30s,49actor/31ground warmed. GPU median đứng3,868→2,706ms, camera pan3,934→2,390ms, combatmôphỏng3,983→2,798ms (-30–39%); FPS vòng game59,13/59,23/58,11→~60. RenderList346→261. Mainthreadwall quanh update/render tăng~0,9–1ms, không khẳng định CPUgiảm. Zero pageerror/disjoint. Probe10s khung800 sau guard: presentation56,6→60FPS, drawcall104→67, chỉ1lượt cótracing.
- Báo cáo02§11 và raw/harness/checks ở `docs/performance/measurements/2026-11-15-culling/`. Camera pan và attack/số sát thương mô phỏng client, chưa combatserver/chiêu bay đông/native/WebKit/điện thoại thật. Không so trực tiếp với trace map50. Tối ưutexture/depth/plate/minimap chưa làm.
- Server2568/Vite5174/browser/DB/spawn thử riêng đã dừng; không đụng2567/5173/DB thật. GitNexus kiểm impact (ActorView/JxSpriteHIGH dùng chung skill-lab; giữAPI), refresh và kiểm thay đổi cuối. Tiếp theo đo máy yếu/Mobile, cân nhắc chi phíCPU/bounds và PF2/PF3; chưa tự triển khai tiếp.

## 2026-11-15 · Rà soát hiệu suất sau viewport (chưa sửa game)

- USER yêu cầu kiểm tra `Trace-20261115T112206.json` và tìm tối ưu tiếp. HEAD `1668d90` khớp checkpoint viewport; không commit/push, không thay game/asset/DB hoặc chạy server thật.
- Trace 6,974s: rAF cadence42,08FPS, median23,876/p9525,770ms, 0/282khoảng>33,334ms; presentation41,66FPS so với17,20FPS ở trace14/11. CallbackCPU median1,716/p952,212ms. Khác cảnh/cỡcửa sổ nên không coi làA/B. Task đầu259,705ms chủ yếu bật profiler258,865ms; GC7,245ms tổng, chưa là nút nghẽn. Không gọi GPUTaskwall làGPUhardwarebusy.
- Xác minh mã: object đã cull; ground còn giữ và actor ngoài camera chưa cull. PaperDoll luôn setDepth và Phaser queue sort kể cả giá trị cũ; thanh máu redraw theo vị trí. Minimap có58forcedlayout8,070ms +58style10,014ms từ đọc kích thước sau HUDwrites, nhưng chi phí này nhỏ. Sprite prefetch9pose/texture khôngLRU vẫn là PF2/PF3, chưa chứng minh thiếu RAM bằng trace7giây.
- Báo cáo `docs/performance/02-do-luong.md` §10; script tái lập và summary nhỏ ở `measurements/2026-11-15-trace-review/`. Không dùng CPUProfileChunk có1.250delta âm để công bốms từnghàm. Graph repo đã refresh và đối chiếu nguồn thật; không benchmark mới/native/mobile. PF1 vẫn một phần, PF10 giữ xong.
- Đề xuất chờ USER duyệt: A/B culling ground/actor trước, giữ2preset/render2×/MSAAoff; đoGPUtimer/drawcall/presentation trong cùng cảnh/lộ trình, rồi mới quyết định batching hoặc thay chất lượng. Tiếp theo có giảm depth/plate/minimap và PF2/PF3. Chưa duyệt triển khai các bước này.

## 2026-11-15 · Commit viewport/HUD/input theo USER

- USER yêu cầu commit code hiện tại, thay chỉ đạo chưa commit trước đó. Commit `feat(client): add fixed viewports and synchronize HUD input` (mã xem git log), nền727a7e1; không push.
- Gồm code viewport2preset/render2×/MSAAoff, HUD/input/maps/modal, kiểm thử, tài liệu và dữ liệu A/B hiện tại; kế hoạch06 giữ trạng thái đề xuất ở các phần chưa triển khai.
- Typecheck/build, viewport2/effects18/speed5 và24kiểm Chromium đã đạt ở lượt triển khai; mã không đổi từ lượt đó. Kiểm diff và graph trước commit. Chưa WebKit/native/điện thoại thật; không thêm culling hoặc PF2/PF3.

## 2026-11-15 · Triển khai2viewport/MSAAoff + HUD/input theo USER (chưa commit)

- USER đã chốt1280×720/1280×800, render2×/MSAAoff, triển khai HUD/input cùng khung và **không commit**. HEAD727a7e1/main giữ nguyên; giữ kế hoạch06 untracked và dữ liệu/tài liệu A/B trước.
- `platform/viewport.ts` nguồn2preset/renderScale2/layout fit và watch; Tùy chỉnh cóauto/720/800, lưu/sanitize. Canvaschỉ2560×1440/2560×1600, fit/căn giữa/viền trống, không nhânDPR/cỡmàn; camera2×zoom100/150/200. Sửa Scale.NONE để không giữ CSSheightcũ lúc zoomcanvas=1. Devgallery/skill-lab/maptest giữ khung riêng; login/characters không đổi.
- HUD1280×H transformtheofit, CSS--hud-w/h/containerquery. LocalPoint quy client→HUD cho dialog/tooltip/skillpopup/chatpicker/gridgrab/drop; cửa sổ clamp và ResizeObserver khi đổi nội dung; modal tiềm năngnative tự căn/scale vìtoplayer. Textworlddùng13pxlogical/resolution2, khôngnhânDPR; minimap/bigmapbackingDPR×fit. Pointerđượcđổi theo camerahiệntại, viềntrốngkhônggửilệnh. Khôngsửa gameplay/server/asset/culling/PF2/PF3/nộisuy.
- Kiểm đạt: typecheck/build (cảnhbáochunklớncũ), test:viewport2 + effects18 + speed5; Chromium/MetalM1Max **24checks**, khung1500/1920/800/390/2560 và resizevềCSSzoom1, worldclick/chọnquáichuộtphải/zoom, dialogdrag/tooltip/nativebagMove0→30, bigmap/minimap, Tab/Esc, presetselect/reload, nativeModalresize/focus/Enter12điểm, DPR1mouse/DPR3touchmôphỏngngang844×390, skilllab800×600khungcũ; khôngpageerror. Lệnh chỉ kiểm phía client, chặn trước áp vào thế giới thử, chưa combat/serverflow mới.
- Đã xemảnh viewport; dữliệubền `docs/performance/measurements/2026-11-15-viewport-implementation/` và báo cáo02§9. Smoke1lượt4s/preset camera tựbámnhânvật khoảng51,7/55,1FPS, bufferđúng/MSAA0; khôngphảiA/Bđủlặp hoặc bằngchứng800nhanhhơn720. ChưaWebKit/wrappernative/điệnthoạithật; GD4 vẫnthiếubốtụcchạm, fixedHUDthu nhỏkhônghoànthànhMobileUI.
- Server2568/Vite5174/browser/DB/tài khoản/spawn thửriêng; đãdừng, khôngđụng2567/5173/DBthật. Harness/ảnhđầyđủtạm/tmp/jx-viewport*. GitNexusimpactcácAPIgame/UIphạmvirộngCRITICAL/HIGH, tooltipUNKNOWNđãđốichiếucallersthật; graphđãrefreshvàkiểmthayđổi, khôngcoimứccriticallàlỗihaybỏquaảnhhưởng. AGENTS/README/ui-platforms/architecture đãghi quyếtđịnhmới; PF10xong, PF1vẫnmộtphần. Khôngcommit/push.

## 2026-11-15 · Đo A/B canvas/MSAA theo USER, chờ chốt viewport

- USER duyệt đo A/B độ phân giải canvas và MSAA, báo kết quả trước khi chốt viewport; chưa duyệt triển khai tối ưu. HEAD `727a7e1`, giữ kế hoạch06 untracked và tài liệu điều tra trước.
- Hoàn tất32lượt hợp lệ trên Chromium151 mở cửa sổ thật, ANGLE Metal/Apple M1Max/WebGL1; loại headless vì probe dùng SwiftShader CPU. Server2568/Vite5174/DB/tài khoản/spawn riêng `/tmp/jx-perf-ab`; không tác động game2567/5173. Biến thể chỉ qua Vite transform trong bộ nhớ, không sửa source app; bootGame impactCRITICAL (2caller/7process/3module) đã kiểm và giữ phạm vi thử riêng.
- Ma trận24lượt=4backing×MSAA4/0×3lượt6s, camera cùng3000×2002world; chuẩn hóa residency trước đo, cùng49actor/42ground/503piece/285visible/568renderList. 6,006Mpx MSAA4→off:35,9→39,5FPS trung vị, GPUquery13,46→10,42ms (~-22,6%), frame>33,33ms14,5→2,7%. Sau tắtMSAA, giảm xuống0,961Mpx chỉ39,5→41,5FPS (~+5,1%), không đủ để hứa60FPS; CPU1–1,2ms. Không dùng lượt thăm dò có số ground khác nhau làm kết quả cuối.
- Ma trận viewport8lượt=1280×720/1280×800×1/2××2lượt6s, MSAAoff: khung720 1×54,9FPS/2×54,3; khung800 1×54,1/2×51,0. RenderList335/350 và ground20; FOV nhỏ thực sự nên không quy mọi chênh giữa hai ma trận thành giảm pixel. GPUtimer mỗi8frame; tổng8.412frame/1.037GPUmẫu, không disjoint/pageerror; buffer và MSAA đúng. Không benchmark combat/missile/di chuyển/64người/native/mobile.
- Ảnh2× rõ hơn1×; crop ground tĩnh1300×240pixel RGB giống hệt giữa MSAAon/off ở backing6M (chỉ vùng kiểm này). Đề xuất CHƯA CHỐT:2preset1280×720(16:9)/1280×800(16:10), mặc định2×+MSAAoff cho máy tương tự, backing3,69/4,10Mpx;1×cho giảm tải sau kiểm máy yếu/Mobile. Chỉ1preset ưu tiên tốc chọn720;800thêm80worldpx chiều cao. Chưa HUD/nameplate/input/resize hoàn thiện, chưa đổi1:1 ứng dụng thật hoặc culling.
- Báo cáo `docs/performance/02-do-luong.md` §8; mẫu gốc/tổng hợp/ảnh bền ở `docs/performance/measurements/2026-11-15-canvas-msaa/`. Runner/fixture tạm `/tmp/jx-perf-ab`. Browser/server thử đã đóng; không đổi DB thật/asset/config/source, không commit/push. PF1 vẫn một phần: chưa overlay/các mốc tải/2chếđộmạng/cache đầy đủ. Chờ USER chốt viewport và duyệt mã; các bước sau còn culling/PF2/PF3 và kiểm compositor/draw-call nếu cần.

## 2026-11-15 · Điều tra trace hiệu suất và viewport cố định (chưa sửa mã)

- USER yêu cầu điều tra `Trace-20261114T210657.json` và docs/performance, nghi canvas lớn/thiếu culling, muốn1–2khung viewport cố định. HEAD `727a7e1`, nhánh thực tế main; mới hơn mốc đầu CURRENT. Giữ nguyên `docs/performance/06-render-gpu-va-chuyen-dong.md` untracked có sẵn; nội dung kế hoạch không là ủy quyền triển khai trong lượt này.
- Đã đọc docs01–06, phân tích lại65.389events/8,135s:139rAF≈17,09FPS, khoảngframe median57,944/p9562,399ms; callback sau profiler median2,453/p952,797ms. Task274msđầu chứa CpuProfiler270,562ms; GC4lần tổng2,491ms. Đường đồ họa là nghi vấn mạnh, không gọi walltimeGPUTask là %GPUphầncứng hoặc khẳng định fill-rate/MSAA4× của phiên trace.
- Trace có viewport1500×1001 CSS/DPR2; mã hiện tại backing3000×2002=6,006Mpx. Ground chỉ streaming384/KEEP1400, khôngcull; object cócull+96/24px; ActorView mọiactor nhậnđược vẫn render/plate/xinsheet9nhóm, khôngxét camera. Phaser4.2.1 plainImage không tự cull biên; GPU vẫn clipping nên submitngoàimàn khôngđồngnghĩa tôpixeltoànmap.
- Harness Chromium/Phaser thật tại5174, khônggameServer/DB: groundtại20000,20000 vẫnvisible/renderWebGLStep/renderList; objectngoàiviewẩn, objecttrongviewhiện; canvas/buffer3000×2002đúng. Context thử antialiastrue/SAMPLES4, khônggán cho phiêntrace. Khôngpageerror; browser/server thửđãđóng. Script/sốliệu `/tmp/jx-perf-investigation/`; khôngđoFPSgameA/B/native/mobile.
- Kết quả bền ở docs/performance/02-do-luong.md §4/§7. ĐềxuấtCHƯADUYỆT1280×720/1280×800 và giới hạnbackingđộc lậpDPR;1×giảmpixel83–85%,2×32–39%, khôngdựbáoFPS. ChỉcốđịnhworldView/CSSkhôngđủ. ChờUSERduyệttriểnkhai và chọnđánhđổinét/tỉlệ/viềntrống; Web/Desktopchung, MobilecầnHUDchạm/ngânsáchriêng. PF1chuyểnnghiêncứumộtphần, cònoverlay/tải/cache/2chếđộmạng.
- GitNexusCLI cậpnhật graphđến727a7e1, query/context + nguồnthật; cógiớihạnflow/bỏdata.genlớn. Khôngsửamãứngdụng/asset/DB/1:1, khôngcommit/push; chỉ docs/tracking. ChưathựchiệncácbướcR1–R6trong06.

## 2026-11-15 · Tách module hiệu ứng và commit theo USER

- USER yêu cầu tổ chức độc lập, tài liệu AI tự tra cứu và commit code hiện tại. Commit phần hiệu ứng + refactor + docs/tests với tiêu đề `feat(effects): render control states and isolate effect formulas` (mã xem git log); không push. Giữ scenario untracked không liên quan ngoài commit. HEAD nền6d8df48.
- Gameplay thuần ở shared/formulas/effects/{cold,stun,poison,hurt,types,tuning}.ts; effects.ts giữ API hitEffects/mergePoison và thứ tựRNG. tuning.ts chung xuất lại EFFECTS, khôngnhân bản cấuhình. Client fx/controlEffects.ts giữ CONTROL_VISUALS/controlAppearance cho màu, nhịpvẽ và vịtrívòngsáng; ActorView giữ clock/frame, StateDecor giữ preload/render/lifecycle. Server tiếp tục hệ effects chung.
- Đã gộp code trước: băngvàng/độcxanh, giữframe/hướngchoáng, Status50thaychữ và preload, hurt ngắt primarycast chưaphát, choángthật×2. Băng75px/s+4FPS vẫn CHỈđềxuất chưa duyệt/triểnkhai; refactor giữ nguyên hànhvi trước tách.
- docs/formulas/effects.md là nguồnchuẩn: bảng file cầnchỉnh, sơđồ luồng, côngthức/nguồn, quytrìnhkiểm, đãlàm/chưalàm. AGENTS/CLAUDE/GEMINI bắtbuộc đọc khinhắc hiệuứng; docs/formulas/README và architecture đãcậpnhật ngoại lệ tuning chủđề.
- Kiểm đạt: effects18 + speed5/typecheck/build/diff-check; 96tổhợp chiêu/cấp/giảmthờigian/RNG/tốcđộ/gộpđộc trước-sau refactor bằngnhau chínhxác. Chromium/Phaser/ảnhgốc4loại đãkiểm ở lượtsửa trước, khôngchạy lại native/luồngWS trậnthật. Build còn cảnhbáochunklớncũ.
- GitNexusCLI1.6.12 đã cậpnhật index --index-only --pdg, kiểmimpact trước tách: hitEffects/mergePoisonLOW; speedCRITICAL/viewHIGH nên giữ API và đốichiếu bằngnguồn/test. Index cógiới hạn flow và bỏfiledata.gen>512KB; khôngcoi kếtquảgraph là chứngminh khôngcó phụthuộc khác. Phân tích staged trướccommit; chi tiết output ở /tmp/jx-effects-*.
- Không sửa DB thật hoặc asset bằngtay; Status50 sinh qua gen-skills trong lượttrước, cần chạy gen:skills với JX_CLIENTSHXT khi máy khác thiếu sheet. Web/Desktop/Mobile dùngchung, chưa kiểm wrappernative. Khôngpush.

## 2026-11-15 · USER duyệt thử choáng gấp đôi; thảo luận băng cố định

- USER chọn tăng thời gian choáng thật gấp đôi. Thêm EFFECTS.stunDurationMultiplier=2 (USER), nhân trước làm tròn ms tại hitEffects; không đổi xác suất, giảm thời gian từ trang bị, tăng thời gian từ người đánh hoặc luật khôngchồngchoáng.
- test:effects18 đạt; ca mới skill20lv20 1500→3000ms, giảm40/80/100(trần95) còn1800/600/150ms; enhancer50%=4500ms; miss/chance khôngđổi. Player/monster ctl bật tớiđúng hạn rồi tắt. Typecheck đạt; không đổi mã vẽ so với Chromium lượt trước, chưaWS/native cho multiplier.
- USER hỏi ý kiến băng dùng tốcchạy+FPS cố định, hếtphụchồi: đồngý hướng thiết kế; cần tính lại tốc hiện tại lúc hết thay vì restore snapshot cũ nếu gear/buffđổi. Chưa tự triển khai hoặc chọn số cố định; chưa chốt xửlý tốcđánh, ngựa, người đangchậm hơn ngưỡng. Đềxuất cấu hình chung fixedrun ở tuning, server/client cùng đọc, bỏ nhânchậm thêm phía vẽ khi triểnkhai. Đây là phần thảo luận, chưaduyệt số cụ thể.
- HEAD6d8df48; giữ toàn bộ sửaFX trước và scenario, khôngcommit/push/DB/assets trong lượt này.

## 2026-11-15 · Giảm FPS băng và vòng sáng choáng (chưa commit)

- USER phản hồi nhịp quái bị băng vẫn nhanh, yêu cầu thử giảm frame; choáng dùng vòng sáng trên đầu thay chữ và thời gian khó thấy. Hỏi lựa chọn giảm vận tốc thật/chỉ FPS và giữ/tăng thời gian qua câu hỏi bất đồng bộ; chưa có đáp án ở lúc ghi. Giữ công thức/vận tốc thật/thời gian choáng theo chỉ đạo trước, chỉ thử giảm thêm50% nhịp hoạt ảnh chạy đang bị băng.
- Generator gen-skills thu riêng Status50 thành CONTROL_FX.stun (skill/fx/072376a5,10frame50ms). Đã chạy với JX_CLIENT SHXT; chỉ fx.gen và cachemeta thay đổi, thêm1sheet, manifest tựcậpnhật; khôngsửa tay gen/assets. 5missingart cũ không liênquan Status50.
- StateDecor preload vòng sáng trước choáng ngắn, vẽ ở đầu theo chiều cao thật của player/quái, chạy độc lập khi thân đóngbăng; hếtchoáng/chết/destroy xóa ngay. Effects bỏ chữChoáng. Khôngkéo dài vòngsáng giả sau khi đãhồi phục.
- Dữ liệu skill cấp20:271choáng5frame~278ms;16510frame~556ms;20=27frame1.5s;40=18frame1s;181=36frame2s, trướcgiảmthờigian. Chưa có cơsở quy lỗi timing; chờUSER chọn nếu muốn thay gameplay.
- test:effects17 + speed5/typecheck/build/diff-check đạt; Chromium/Phaser/ảnhgốc4loại player/thường/Xanh/Vàng: ringhiện/đổiframe trongkhi thânđứngim/hếtẩn, khôngpageerror, đãxemảnh /tmp/control-stun-glow.png. Testpage tạm đãxóa; cổng5174 thử đãdừng. ChưaWS trậnthật/native. Cùngbộvẽ3nềntảng.
- HEAD6d8df48, giữ côngviệc trước và scenario untracked; khôngcommit/push/DBthật. Hai lựa chọn cân bằng còn chờUSER; khôngtự tăngduration hoặcgiảmvậntốc.

## 2026-11-15 · Sửa biểu hiện băng/độc/choáng và co giật ngắt chiêu (hoàn tất, chưa commit)

- USER duyệt sửa bốn lỗi, giữ công thức hiện tại, kiểm người chơi/quái và không commit. HEAD đầu lượt1c6d0bb; phiên UI khác commit6d8df48 trong lượt, giữ nguyên. Không có GitNexus tool khả dụng, kiểm phụ thuộc bằng nguồn và kiểm thử trực tiếp.
- PaperDoll nhuộm từng lớp thân vàng0xffdf55 khi băng, xanh0x70ff70 khi độc; độc ưu tiên màu khi cảhai, bóng khôngnhuộm, hết trạngthái/chết trảtrắng. ActorView giữ đúng action/frame/hướng khi choáng, loại thời gian pause khỏi clocks khi thả; chết vẫn chạy ngay. FPS đứng chờ khi băng theo slowFactor hiệncó; chạy/đánh dùng tốc/thời lượng server đãtínhchậm, khôngnhânlần2; đánh vẫn snapshot lúc bắt đầu như trước.
- Server hurt bỏ điều kiện chờ castUntil kết thúc, ưu tiên choáng; xóa path/pending, thay posehurt và hạnkhóa theo hurtMs hiệncó. SkillEngine.interrupt chỉ hủy primarycast chưaphát, giữ aura/đạnđãbay/secondaryđãphát. Timer có cờcancel để đòn bịngắt cùngtick khôngvẫnphát; giữ attackTarget/cooldown/chi phí đãtrừ. Khôngsửa tuning/hitEffects/damage/stat/formula.
- Kiểm đạt: npm run test:effects16ca + test:speed5ca, typecheck, build, diff-check. 8ca render chạy với mãHEAD trước sửa đều fail đúng lỗi freeze/FPS, bản sửa đạt. Server dùng enginecast thật: cả player/monster đònchờ bịhủy khôngphátmissile, sauphụchồi cast mới hoạtđộng; giữ aura/launched work, same-tickcancel, stun ưu tiên và poison tick/expiry.
- Chromium thật/Phaser+sheetgốc qua harness cổng5174: player6lớp, thường/Xanh/Vàng1lớp; kiểm tint/reset/bóng, run/cast đóngbăng+giữhướng, thaw khôngnhảyframe, FPSidle nửa, die vẫnchạy; khôngpageerror, đãxemảnh /tmp/control-effects-browser.png. Harness /tmp/check-control-browser.cjs; trangtest tạm đãxóa, Vite thử đãdừng. Đây là harness bộvẽ thật và engine server; chưa kiểm cảluồng WS trận thật hoặc wrapper Desktop/Mobile/điệnthoại. Dùngchung logic3nềntảng.
- Giữ scenario untracked; khôngassetgen/DBthật, khôngcommit/push. Docs effects và script test:effects đãcậpnhật. Build còn cảnhbáochunklớncũ.


## 2026-11-15 · Điều tra biểu hiện choáng/băng/độc/co giật (chưa sửa)

- USER yêu cầu tìm nguyên nhân trước, đối chiếu SHXT và volamidle. HEAD1c6d0bb khớp điểm dừng; giữ thay đổi tasks/scenario có sẵn. Không có GitNexus tool khả dụng, đọc nguồn trực tiếp, chưa tái hiện runtime.
- Client Effects chỉ floatText ctl; ActorView/PaperDoll không tint theo ctl và không khóa frame khi stun. Server stun khóa castUntil/xóa path/pending nhưng resolveAnim không giữ frame; hoạt ảnh vẫn tiến.
- Server effects chỉ áp hurt khi now>=castUntil nên không ngắt chiêu đang thi triển. Công thức DoHurt/recover<100 còn khiến nhiều quái miễn hurt theo cách diễn giải hiện tại; monsterHurtFrames cố định thay vì từng NPC.
- Chậm có moveFactor/castTiming, độc có updateEffects→applyHit(dot), giảm thời gian poison/freeze/stun và fasthitrecover đã được đọc từ bag. Chưa xác minh dữ liệu nhân vật/chiêu cụ thể hoặc HP thực tế; không kết luận mọi trường hợp đều đúng.
- SHXT thư mục chỉ có dữ liệu/script, không có cpp/c/h engine. Loose settings/gamesetting.ini có PlayerPoisonDamageMax600000 khác tuning600 và dữ liệu nghiên cứu PAK cũ; không tự thay chuẩn. volamidle cold-status/status.rs dùng chậm theo damage/(damage+200), độc budget và hurt ngưỡng15%HP, không phải công thức SHXT đã xác minh.
- Chưa sửa gameplay/client/asset/DB, không commit/push; chỉ cập nhật tracking theo quy ước. Logic dùng chung Web/Desktop/Mobile, chưa kiểm runtime/native.

# Điểm dừng hiện tại

## 2026-11-15 · Commit sửa die và xác chết theo USER

- USER yêu cầu commit riêng phần chết: die18FPS cho player/quái/boss, ẩn tên ngay, xác ẩn sau2s hoặc hồi sinh/về thành, bỏ fade. Commit `fix: play death animations and remove corpses without fading` (mã xem git log), nền206b4be; không push.
- Kiểm lại typecheck, harness ActorView/PaperDoll4loại và diff-check đạt; build đã đạt ở lượt triển khai. Chưa kiểm hình browser/native/WS hồi sinh. Giữ scenario untracked ngoài commit.


## 2026-11-15 · Commit Auto vùng gần600px theo USER

- Commit riêng Auto người chơi/bot vùng600px, xác nhận giao chiến từ server, giữ địch tới chết và sửa bỏ nhầm do6giây; commit `206b4be fix(auto): prioritize nearby enemies and retain confirmed combat`. Không push.
- Bản chuẩn bị commit đã được kiểm riêng: Auto34/typecheck/build đạt (bản riêng không chứa asset sinh nên build báo URL asset để runtime tải).
- Kiểm đã đạt: Auto34/bots10/market13/typecheck/build, WSbotboss/Chromiumblue và giữ12,5sHPkhônggiảm+bossgần+loot; xem mục triển khai. Giữ riêng hoạt ảnh chết GP8 và scenario untracked ngoài commit; combat chỉ lấy dòng xóa attackTarget khi chết.


## 2026-11-14 · Vùng gần600px / đang đi được đổi / đã đánh giữ tới chết (hoàn tất, chưa commit)

- USER duyệt vùng600px isometric, gặp quái gần trên đường thì chọn, đã đánh phải tới chết; rà bỏ nhầm sau6giây, dùng chung bot và test kỹ. HEAD nền e86caf5 (buff đã commit riêng, không push).
- AutoPlay: quái trong600px quanh nhân vật được xét trước đích xa; trong vùng xếp bậc rồi khoảng cách theo boss/blue, near chỉ khoảng cách. Hết quái gần mới đi xa; đích đi xa giữ ổn định tới lúc gặp quái gần. Giữ lọc radius quanh anchor khi autoSeekfalse, SkipBoss/blue loại vàng/đổi chế độ/thao tác tay.
- Actor.attackTarget do server ghi khi processPending đã kiểm điều kiện/tầm và bắt đầu tấn công; xếp hàng chạy tới/hồi chiêu/cast lỗi chưa xác nhận. Buff giữ xác nhận, di chuyển/chết/hồi sinh/room mới xóa. Auto latches engaged, theo dõi các đích đã gửi để xử lý ack trễ (giới hạn32, clear theo lifecycle). Đã đánh không đổi vì boss mới, HPkhônggiảm, buff/debuff/loot, cả3chếđộ.
- Bỏ tiêu chí HPkhônggiảm6s→ban. Chỉ đích chưa giao chiến đứng ngoài tầm liên tục>6s không tiến12px mới tạm bỏ10s; loại thi triển/đánh/hurt/jump/choáng/chờchiêu hoặc NL. Dùng tầm chiêu đang gửi kể cả fallback. Địch đã giao chiến bị kẹt thì retry/nudge cùng địch, khôngban.
- Kiểm:4ca tái hiện fail trước sửa; test:auto34 (22cũ+12mới), test:bots10, test:market13, typecheck/build/diff-check đạt; build chỉcảnhbáochunklớncũ. Test server queue/range/ready/reject/buff/manualmove dùng hàm production không phụ thuộc asset.
- WS bot chế độboss và Chromium client chế độblue: thường90px trước bossxa2200px; hạ thường→đi xa→gặpquái trênđường→giữgiao chiến12,5s khôngmấtHP dù bossgầnhơn/tiềnrơi; chỉsauhạmớichọnboss. Clientblue có thêmvànggần vẫn bỏ. Damage bị chặn riêng trong harness để kiểm khôngHPgiảm; không phải cân bằng boss thật.1440/390 khôngpageerror/trànngang, đã xemảnh. Đã chạy lại luồng thật sau thêm xử lý acktrễ.
- DB/script/ảnh riêng `/tmp/jx-auto-near/`, server2568/client5174, dừng saukiểm; không sửa DB/game thật. Cần reload/restart server/client/runner để nhận schema/mã mới; chưa wrapperDesktop/Mobile/điệnthoạithật, logic dùngchung. Khôngcommit/push phầnmới. Giữ thayđổi GP8 đồngthời (WorldScene/ActorView/PaperDoll/combat) và scenario untracked; combat chỉ thêm xóa attackTarget khi chết, không nhận phần die thành công việc Auto. GitNexus không có tool khả dụng, xác minh nguồn/kiểmthửtrực tiếp.


## 2026-11-14 · Sửa hoạt ảnh chết và vòng đời xác theo USER

- Player/quái/Boss Xanh/Hoàng Kim dùng die18FPS theo sốframe, bỏ actionMs999s; server giữ die nhờ dead, actionMs0. Ẩn tên ngay HP0; client ẩn thân+bóng sau2000ms kể từ nhận chết, reset khi hồi sinh. Quái/boss server xóa sau2s. Player giữ thực thể chết để nút Về thành còn dùng được; hồi sinh/chuyển map bỏ xác cũ ngay, không fade.
- Bỏ nhánh tween fade600ms khỏi JxSprite, đồng bộ destroy callers. Typecheck/build/diff-check đạt; build còn cảnh báo chunk lớn. Harness chạy ActorView/PaperDoll thật với đối tượng vẽ giả lập:4loại, frame5tại300ms/framecuốitại700ms, hiện1999/ẩn2000, ẩntên, hồi sinh, chết lần2, destroy không tween đạt. Script /tmp/jx-check-death.cjs. Chưa kiểm hình trong browser/native hoặc luồng WS Về thành; ba nền tảng dùng chung code.
- HEAD e86caf5 (mới hơn điều tra trước8a8b6ff); giữ toàn bộ thay đổi Auto/server/test đồng thời. Không DB/assets/commit/push.


## 2026-11-14 · Commit buff và thảo luận ưu tiên quái gần (chưa sửa chọn mục tiêu)

- Đã commit phần buff/checkbox bot/FX Côn Lôn và tài liệu theo USER: `e86caf5 feat(auto): maintain learned buffs and faction auras`; không push. Giữ ghi chú GP8 BACKLOG và scenario untracked ngoài commit. Kiểm chứng45ca/typecheck/build/WS/Chromium ở lượt trước, staged diff-check sạch; mã không đổi trước commit.
- USER báo Auto boss/blue chạy quá xa, có lúc bỏ con chưa chết; yêu cầu trao đổi trước thực thi. Xác minh AutoPlay dùng radiusInfinity khi autoSeek=true, xếp bậc trước khoảng cách, focus giữ ngay từ lúc chọn dù còn ở rất xa. Tái hiện read-only: quái thường50px/bossxanh10000px chọnxanh và move10000. Tái hiện ngoại lệ: boss100pxHPkhônggiảm>6s thì bịban10s và đổi sangthường dù bosscònsống; chưa kết luận nguyên nhân phiên chơiUSER. Ngoại lệ kẹt1.5s, mất/khônghợplệ,đổicấuhình/thaotá tay/vềthành/đổimap cũng phảiphânbiệt. KhôngcóGitNexus tool khảdụng, đọcnguồn+chạyhàmthật.
- Đề xuất CHƯA DUYỆT: ưu tiênboss cục bộ trong vùng quanhnhânvật (vídụ600pxcầnduyệt); khi khôngcóquáigầnmớiđitìmxa. Tách đangđiđường và đãgiaochiến: trênđườngchochọnquáigầnmớigặp, rađònrồi thìgiữtớichết; modebluevẫnbỏHoàngKim. Ràchốngkẹt/khôngsátthương riêng, khôngbỏbảovệ hoặcquy mọi casebỏđịchlàđổipriority. Chưa sửa gameplay/code/UI/testchọnmụctiêu; chờ USER chốt. ÁpdụngchungAuto/bot, Web/Desktop/Mobile; chưatestnative.


## 2026-11-14 · Auto buff mọi kỹ năng đã học + bot mặc định bật + FX Côn Lôn (hoàn tất, commit theo USER)

- USER yêu cầu commit phần đã kiểm chứng; không push. Commit xem `git log -1` với tiêu đề `feat(auto): maintain learned buffs and faction auras`. Chưa sửa chọn mục tiêu; USER yêu cầu trao đổi trước.
- USER duyệt triển khai: Auto không phụ thuộc thanh phím, duy trì hào quang phù hợp; bỏ Ngự Tuyết Ẩn; Nga My712 gộp5aura; FX bị động Côn Lôn173/178. USER bổ sung checkbox thiết lập tạo bot mặc địnhcheck, kể cảbot cũ, chỉ tắt khi người dùng lưu lựa chọn mới.
- Shared auto/buffs.ts chọn từ kỹ năng đã học>0; AutoHost bổ sung learnedSkills/aura, player/bot dùng chung. Kiểm ready/vũ khí/ngựa, không713/716/397, giữ focus qua buff. Buff server đã xác nhận rồi hết được tái dùng ngay theo gap800ms, lệnh chưa xác nhận vẫnretry15s; chết xóa lịchretry. Auto aura ưu tiên tầng cao/NgaMy712, stop/off trả lại aura tay người chơi; bot opt-out không tựaura. Reset cacheaura bot khi vào room mới.
- Actor.passiveFx riêng, refreshStats chỉ cập nhật mảng khi thay đổi; ActorView dùng StateDecor/hìnhgốc, không cộng lạiActiveStates/thuộc tính. Bỏhọc/level0xóavisual; khi chết bộvẽ cósẵnẩn.
- BotTemplate.autoBuff mặc địnhtrue; UI mớicheck/lưu/nạp/readonly/ápdụng. BotLogin gửi lựa chọn từngnhânvật, runtime/DBdùngeffective. Scenario cũautoBufffalse→true theoUSER, markerbuffVersion1 giữfalse khi ngườidùnglưulại; setupmớihoặcscenario mới chủđộngtắtthìkhôngbuff/aura. Botcũkhôngcầnresetprogressđểnhậnmặcđịnh; chưarestart app/runner/game thật.
- Kiểm: test:auto22 + test:bots10 + test:market13/typecheck/build/diff-check đạt (build chỉcảnhbáochunklớncũ). WSthật11phái thanhphímtrống, CY100/109không713, EM712+5aura, KLvisual khôngnhânchỉsố. APIconfigure/login→runner/DBxácnhậnlegacyon/explicitoff. Chromium1440/390 tooldefaultcheck/savefalse/readonly/scenariomarker/reload/khôngtràn; gameKLhaiFXđổiframe/CYbuffkhôngphím/EMstoptrảaura86; đãxemảnh. DB/script/ảnhriêng `/tmp/jx-auto-buffs/`, server2568/client5174/tool4578; dừng tiếntrìnhthửsaukiểm.
- Giới hạn: WS11phái dùng HoaSơnKhíTông; KiếmTông1349/1364/1369 làm hồiNLâm là vấnđềcũ đãđiềutra, chưasửacôngthức/khítrường/kíchnổ/cânbằng; hếtmpthìAutochờđủđiềukiện. Chưa wrapperDesktop/Mobile/điệnthoạithật. Codekhôngsửaassetgen/DBthật, khôngcommit/push. HEAD3fa3fff; giữscenario untracked vàghi chúGP8đồngthời.


> **2026-11-14 · Commit Hoa Sơn theo USER:** commit KN15 + tài liệu điều tra nội lực, mã commit xem `git log -1`; không push. Lỗi hồi nội lực âm chỉ được điều tra, chưa sửa trong commit này. Giữ scenario `tools/bots/data/san-ban-do-hkmp.json` và ghi chú GP8 đang dở của phiên khác ngoài commit. Các kiểm chứng KN15 ở dưới đã đạt; diff-check và phân tích thay đổi trước commit đã chạy.

2026-11-14 · Điều tra die (chưa sửa): HEAD8a8b6ff. Server gọi playOnce(die,999giây), actionMs999000 được client dùng làm thời lượng hoạt ảnh; phép tính8/10/16/20frames đều còn frame0 sau2,5s. Quái/boss xóa sau2,5s rồi fade600ms; tên không ẩn khi chết; player chưa có hạnẩnxác2s, giữ tới hồi sinh/rời map. USER yêu cầu chỉ điều tra trước; chưa sửa code/asset/DB/commit/push. Yêu cầu đích: die đúng tốc độ, ẩn tên, xác mất sau2s hoặc vềthành sớm hơn. Xác minh nguồn và phép tính, chưa kiểm hình thật/asset từng loại; không có GitNexus tool khả dụng. Giữ các thay đổi đồng thời.

> **2026-11-14 · Nội lực Hoa Sơn Kiếm Tông (chỉ điều tra USER):** skillCost các chiêuKiếm=0/bảngPAKCostValue0 nên tooltip không inTiêu hao.1349bị động cómanareplenish_v=-10000 từcấp1;regen cộnghồiâm→tick50ms trừkhoảng1000NL. Hàmregen thật táihiện600→0 với1349cấp1, không1349 thì600→600.1364/1369 cũng cóthuộctínhâm. Chưa xemnhânvậtUSER/chưa xácminhsemanticsenginegốc; chưa sửa gameplay/code/DB.HEAD8a8b6ff, giữKN15chưacommit. Chi tiếtHISTORYđầu.

> **2026-11-14 · Hoa Sơn KN15 đã triển khai theo USER (chưa commit):** kiểm tra lại cập nhật Gợi ý đã có2tuyến/ưu tiên Trấn phái→cấp10→tuyến→giữ dư, giữ nguyên thuật toán. Thêm metadata28entry dùng chung, loại công rõ, nhận diện tuyến từ mọi ID đặc trưng; thêm1363/1368 Kiếm Tông và1365 dùng chung khi đã học. Mô tả tuyến/vai trò/bảy cặp icon, sửa1381/1365 theo Lua, cảnh báo runtime thiếu. Popup có Mô tả mở dialog cuộn cho chạm; giữ màu/asset1:1. 5test +448so sánh10phái +typecheck/build/diff-check +Chromium/WS thật2568/5174 đạt, kỹ năng/tiềm năng server khớp preview; DB riêng `/tmp/jx-huashan-kn15/`. Chưa native/botrunner thật. Không mở rộng KN14/khí trường/cân bằng/thục luyện; không commit/push. HEAD đầu lượt7bd7da5; trong lượt phiên khác commit Auto thành8a8b6ff, giữ nguyên; scenario đồng thời giữ ngoài thay đổi. Chi tiết `docs/huashan-skill-routes.md` §7.

## Chia tab cài đặt Auto — 2026-11-14

- USER yêu cầu gom cài đặt Auto thành tab và tăng độ rộng. `auto.ts/.css`: 4 tab Chiến đấu/Bãi luyện/Nhặt đồ/Thuốc, rộng340→560px và co theo viewport; nút Chạy/Dừng và tab ở ngoài vùng nội dung cuộn, hướng dẫn đặt theo nhóm. ARIA tab/panel, roving tabindex, trái/phải/Home/End. Giữ binding/lưu cài đặt và gameplay hiện tại.
- Typecheck/build đạt (cảnh báo chunk lớn có sẵn). Chromium harness dùng AutoWindow thật: chuyển4tab, chỉ1panel hiện, giữ priority qua đổi tab, bàn phím, Chạy/Dừng và không tràn nội dung ở1440×1000/390×844/844×390 đạt; xem ảnh390. Harness không tải artwork gốc, chưa kiểm toàn luồng đăng nhập hoặc wrapper Desktop/Mobile thật. Script/ảnh `/tmp/jx-auto-tabs/`.
- HEAD `7bd7da5` mới hơn phần đầu bàn giao (đã báo USER); giữ untracked `tools/bots/data/san-ban-do-hkmp.json`. USER đã yêu cầu commit riêng phần Auto và tài liệu liên quan; không push, không tác động server/DB người dùng. Các thay đổi Kỹ năng/Hoa Sơn đồng thời giữ ngoài commit. Commit xem `git log -1` với tiêu đề `style(auto): organize settings into wider tabbed dialog`.


> **2026-11-14 · Kiểm tra và commit ưu tiên mục tiêu Auto/bot theo USER (mã commit xem git log -1):** commit riêng phần Auto/bot: blue, giữ focus đến chết, nhặt giữa kills, bùa không quên mục tiêu; giữ tooltip.css/skillTip.ts và scenario mới ngoài commit. Kiểm bản index độc lập trước commit: typecheck, auto12/bots10/market13 và build; xem kết quả ghi trong HISTORY. Không push.

> **2026-11-14 · Ưu tiên Boss Xanh và giữ đánh hết mục tiêu (hoàn tất, commit theo USER; mã xem git log -1):** checkpoint toàn bộ theo USER0d9c684 (tooltip/dialog/nhập điểm, nền26cfb31). Thêm autoPriority=blue vào shared normalizer/bot normalizer/UI Auto+bot (Xanh→thường, bỏ Hoàng Kim). Hai chế độ boss chọn bậc cao nhất/gần nhất rồi giữ đến chết/mất/không hợp lệ, không đổi giữa trận; near giữ hành vi cũ. Xác minh2test fail trước sửa: đổi sang boss cùng bậc gần hơn; tiền rơi hủy lock để đi nhặt. Tách focus khỏi cast, buff/curse giữ focus và reset failure clocks; nhặt giữa lượt hạ mục tiêu. Vẫn chống kẹt/không gây sát thương/radius/SkipBoss/manual/emergency. Đạt auto12+bots10+market13/typecheck/build; WS thật2568 với mục tiêu kiểm soát:8sHPgiảm/không đổi sang boss gần/không pickup, hạ vàng1→vàng2→xanh→thường (giảm HP thử về1 để engine kết liễu). Chromium1440/390 tool+Auto blue/lưu scenario/DB/reload đạt, ảnh đã xem; không cân bằng boss thật/native. DB/config/script/ảnh riêng `/tmp/jx-auto-focus/`, client5174/tool4578, đã dừng tiến trình thử. GitNexus không có tool/index dùng được trong session, điều tra bằng nguồn và kiểm thử trực tiếp. Giữ các thay đổi tooltip và scenario mới từ phiên khác, không game/DB thật/push. Commit riêng theo USER; mã xem git log -1.

> **2026-11-14 · Thu gọn bảng màu tooltip kỹ năng về 3 màu chính theo USER (hoàn tất, chưa commit):** cập nhật `apps/client/src/ui/tips/skillTip.ts` và `apps/client/src/ui/kit/tooltip.css`. Bỏ màu inline từ `magicdesc.ini` và class màu phân loại riêng trong `fillSkillTip`, tập trung toàn bộ tooltip kỹ năng vào 3 màu chính: Vàng (`--gold`) cho tên kỹ năng và cảnh báo vũ khí (`.tip-bad`); Xanh dương (`--blue`) cho chỉ số / thuộc tính; Trắng hơi xám (`#d8d8d8`) cho mô tả, phân loại, cấp yêu cầu, giới hạn và ghi chú (riêng tiêu đề `Đẳng cấp kế tiếp` dùng màu trắng `#ffffff` và bỏ đậm). Không ảnh hưởng tooltip trang bị. `npm run typecheck` và `npm run build` đạt. Không commit/push.

> **2026-11-14 · Checkpoint toàn bộ hiện tại theo USER:** commit tooltip kỹ năng/nhập điểm tiềm năng/dialog và tài liệu điểm dừng đang có, nền26cfb31; không push. Tiếp theo USER đã duyệt: thêm ưu tiên Boss Xanh→Quái thường dùng chung Auto/bot, điều tra/sửa chọn bậc cao nhất gần nhất và giữ đánh đến chết, tránh đánh một cái bỏ đi.

> **2026-11-14 · Chia section tooltip kỹ năng & bỏ đường kẻ phân cách tooltip theo USER (hoàn tất, chưa commit):** cập nhật `apps/client/src/ui/tips/skillTip.ts` và `apps/client/src/ui/kit/tooltip.css`. `fillSkillTip` chia thành 5 `.tip-section` tương tự trang bị (tên/mô tả cơ bản, chỉ số hiện tại, giới hạn vũ khí/ngựa, đẳng cấp kế tiếp, ghi chú); bỏ `border-top` divider line ở `.tip-section + .tip-section` (chỉ giữ khoảng cách `margin-top: 9px`) và đồng bộ padding `12px 16px` cho `#item-tip.skill-tip`. `npm run typecheck` và `npm run build` đạt. Không commit/push.

> **2026-11-14 · Dialog nhập nhanh điểm tiềm năng ở Trang bị và Thuộc tính theo USER (hoàn tất, chưa commit):** cập nhật `apps/client/src/ui/windows/character.ts`, `apps/client/src/ui/windows/character.css` và `apps/client/src/ui/kit/dialog.ts`. Ấn dấu `+` bên cạnh 4 chỉ số tiềm năng (`Sức mạnh`, `Thân pháp`, `Sinh khí`, `Nội công`) sẽ mở dialog nhỏ (`<dialog id="ca-pot-dlg">` dùng `showModal()` + `closedby="any"` + fallback click ngoài): hàng 1 gồm các nút fill nhanh `10`, `20`, `50`, `100`, `Tất cả` vào input; hàng 2 gồm ô input số điểm tiềm năng và 2 nút icon tick (đồng ý) / cancel (hủy bỏ). `npm run typecheck` và `npm run build` đạt. Không commit/push.

> **2026-11-14 · Phím tắt mới, Hành trang 1–5 + Sắp xếp/Swap, NPC Rương chứa đồ tài khoản (vật phẩm + Ngân lượng/KNB), Tooltip 5 section & Dòng rơi Hiện/Ẩn (đã commit theo USER):**
> - Phím tắt Phương án B (`keymap.ts`): `Q` Nhân vật, `W` Hành trang, `E` Kỹ năng, `R` Ngựa, `A` PK, `D` Thợ rèn, `Z` Auto, `P` Tổ đội, `T` Chuyển map, `V` Kỳ Trân Các.
> - Hành trang (`inventory.ts/.css`): giữ 5 tab đánh số `1–5` cao `20px`; thêm nút `Xếp` (`C2S.bagSort` / `sortGridPage`); `moveOrSwapInGrid` cho phép thả đè hoán đổi 1 món; sửa lỗi đứt drag khi rê qua tab và hoãn render giữa lúc đang kéo.
> - NPC Rương chứa đồ (`npc-ruong` trong thành, `stash.ts/.css`): 3 tab `1–3` (`STASH_SIZE = 180`), kéo thả 2 chiều với Hành trang, gửi/rút Ngân lượng & Kim nguyên bảo (`C2S.stashCurrency`, `S2C.stash`), lưu theo tài khoản (`UserRecord.stash`, `stashMoney`, `stashKnb`) chia sẻ mọi nhân vật cùng account.
> - Tooltip trang bị (`itemTip.ts`, `tooltip.css`): chia 5 `.tip-section` với padding `12px 16px` và khoảng cách `9px` giữa các section.
> - Rơi đồ (`formulas/drops.ts rollMagicLines`): giữ chuẩn dòng lẻ (`1, 3, 5`) = Hiện (`prefix`), dòng chẵn (`2, 4, 6`) = Ẩn (`suffix`).
> - Kiểm chứng: `npm run typecheck`, `npm run build`, `git diff --check` đạt; test Node 2000 món `rollMagicLines` (3333 dòng 100% đúng chẵn/lẻ) và `moveOrSwapInGrid`/`sortGridPage` đạt. Commit toàn bộ theo yêu cầu USER, không push.

> **2026-11-14 · Cho lưu kịch bản bot khi chưa chọn nhân vật (hoàn tất, chưa commit):** bỏ guard picked.size trong saveScenario; giữ kiểm hoạt động/tên. Lưu được bots.usernames=[]/count0, không chạy; thông báo hướng dẫn chọn nhân vật/kịch bản ở mục1, khóa copyCLI khi danh sách rỗng để không đưa lệnh không chạy được. Luồng Chạy vẫn cần chọn nhân vật, không nới validator runner. Typecheck/build/diff-check và Chromium lưu/nạp0nhân vật/không khởi chạy/chọn người rồi mở nút Chạy đạt, dùng tool4578/config `/tmp/jx-bot-empty-scenario` riêng; đã dừng tool thử. HEAD8a7517e khác mốc5d02f15 của ghi chú trước do commit kho/hành trang từ phiên khác, giữ các thay đổi kho/gợi ý/cấu hình và UI bot đang có. Không bot/DB thật, không commit/push.

> **2026-11-14 · Lọc bot theo Thiết lập nhân vật (hoàn tất, chưa commit):** thêm select cạnh Nam và nữ, lấy các template/thiết lập riêng thực tế trên roster + Tự cài đặt/Chưa thiết lập/Tất cả. Lọc bằng định danh template (hoặc tên thiết lập riêng), kết hợp tab/phái/giới/search; chọn nhanh/header checkbox dùng cùng kết quả lọc. Refresh giữ lựa chọn kể cả template không còn người, không âm thầm trả về Tất cả; đổi bộ lọc xóa thông báo chọn nhanh cũ. Typecheck/build/diff-check đạt; Chromium1440/390/API giả lập kiểm vị trí/select/template/custom/unset/cross-filter/quick/header/refresh/missing-template, ảnh đã xem, khôngpageerror/tràn ngang. HEAD5d02f15; giữ toàn bộ thay đổi kho/hành trang/gợi ý/cấu hình bot của phiên khác. Tool thử4578 đã dừng, config riêng `/tmp/jx-bot-filter-config`, script/ảnh `/tmp/jx-bot-setup-filter/`; không bot/DB thật, chưa native/mobile thật. Không commit/push.

> **2026-11-14 · Sửa chức năng Gợi ý cộng điểm kỹ năng theo USER (hoàn tất, chưa commit):** cập nhật `packages/shared/src/characters/suggest.ts` và `apps/client/src/ui/windows/suggest.ts`: (1) Luôn ưu tiên cộng tối đa kỹ năng Trấn Phái (`maxLevel = 30`) trước tiên; (2) Sau đó ưu tiên cộng tối đa các kỹ năng cấp 10 thuộc tuyến hiện tại; (3) Tiếp theo san đều điểm cho các kỹ năng còn lại trong tuyến võ công hiện tại (bổ sung phân tuyến Kiếm Tông / Khí Tông cho Hoa Sơn, loại bỏ các kỹ năng phụ trợ ngoài tuyến khỏi `shared` của các phái); (4) Điểm kỹ năng còn dư sau khi tính toán xong được giữ lại (`remaining`), không tự động san sang các kỹ năng khác. Đã kiểm chứng toàn bộ 11 môn phái / tất cả các tuyến, `npm run typecheck` và `npm run build` đạt. Không commit/push.

> **2026-11-14 · Chọn nhanh số nhân vật bot (hoàn tất, chưa commit):** USER yêu cầu nút10/20/30 và input số lượng. Thêm form Chọn nhanh dưới các tab: chọn Nđầu tiên đúng thứ tự bảng trong tab/bộ lọc hiện tại; thay lựa chọn trong kết quả lọc, giữ các lựa chọn ngoài phạm vi. Số nguyên dương, hỗ trợ Enter; thiếu người chọn số hiện có và báo rõ; kết quả rỗng khóa nút. Đạt typecheck/build/diff-check và Chromium1440/390/API giả lập: presets/custom/Enter/chính xácN/giảm30→20→10/giữ ngoài phạm vi/lọc/thiếu người/invalid/refresh, ảnh đã xem, khôngpageerror/tràn trang. HEAD5d02f15 khớp bàn giao, cây sạch đầu lượt. Tool thử4578/config riêng `/tmp/jx-bot-quick-config`, script/ảnh `/tmp/jx-bot-quick/`; đã dừng tool thử. Không tác động bot/DB thật, chưa native/mobile thật; không commit/push. Cần restart công cụ để nạp bundle mới (không tự restart app đang quản lý bot).

> **2026-11-14 · Radio tổ đội bot + Mua bán chỉ lượng/KNB (hoàn tất, commit theo USER; mã xem git log -1):** đã checkpoint toàn bộ trước bổ sung bằngfd69fc0 (nền2374d6b), gồm bảng bot4tab/checkbox/giới tính và docs. Bổ sung radio Chủ động mời/Tự nhận/Tắt; autoInviteTeam và autoAcceptTeam loại trừ, file cũ tương thích/ưu tiên invite nếu bật cả hai. TeamInviter chọn player sống/chưa đội/gần nhất cùngmap; chỉ chưa đội hoặc đội trưởng còn chỗ;5s/bot,60s/tên, giữ chỗ lời mời chờ trong8chỗ; chờ snapshot team, chạy độc lập cooldown chat. Bỏ Liên hệ khỏi form/TradePostMsg; server chặn contact/đơn vị lạ, giá nguyên dương; tin contact cũ chỉ xem snapshot/thông báo cần rao lại, không mua/không đổi thành giá0. Đạt typecheck/build/diff-check, test:bots10 + test:market13 + test:auto4. WS thật2bot+1người chơi: inviter không tự nhận, accepter vào đội, đội trưởng mời thêm người chơi, mua lượng/KNB/DB và chặn contact đạt. Chromium1440/390 radio/keyboard/grind visibility/lưu-nạp/readonly/form2tiền/giárequired/legacy preview đạt, ảnh đã xem. Test2568/5174/tool4578/DB và config riêng `/tmp/jx-bot-team-market/`; không game/DB thật, chưa native/mobile thật. Các tiến trình thử đã dừng. Cần restart server/runner/app bot để nạp; không restart app thật vì đang quản lý bot. Commit toàn bộ phần bổ sung theo USER, không push.

> **2026-11-14 · Checkpoint toàn bộ theo USER:** commit toàn bộ code/doc hiện tại (bảng bot4tab, ký hiệu giới tính và checkbox header); nền2374d6b. Typecheck/build/Chromium đã đạt ở lượt trước. Bước đã được USER yêu cầu tiếp theo: radio mời tổ đội/tự nhận/tắt và Mua bán chỉ lượng/KNB, không liên hệ. Không push.

> **2026-11-14 · Thêm cột Step cho bảng Mốc Tốc Độ Đánh & cập nhật mốc FPS tấn công theo USER:** USER yêu cầu bổ sung cột Step (+FPS) và nút Áp vào tab Mốc Tốc Độ Đánh trên panel `?skills` (tương tự như bảng chạy) để cài đặt hàng loạt nhanh hơn. Đã triển khai vào `SkillLabPanel.ts`. Đồng thời người dùng tinh chỉnh bảng FPS tấn công mới trong `packages/shared/src/formulas/tuning.ts` (mốc 70%: 28 FPS, mốc 85%->260% áp step 3 FPS từ 32 FPS -> 59 FPS); đồng bộ `tests/speed-phases.test.ts`. `npm run test:speed` (5/5 pass), `npm run typecheck` (0 lỗi), `npm run build` hoàn tất. Commit theo yêu cầu USER, không push.

> **2026-11-14 · Bổ sung tab Tất cả và ký hiệu giới tính theo USER (hoàn tất, chưa commit):** ♂ màu vàng#ffd700 cho Nam / ♀ xanh dương#5cb8ff cho Nữ, giữ nhãn truy cập; thêm Tất cả trước Online, có tổng số và chọn/bỏ đúng phạm vi lọc. Giữ tab Online mặc định như bản trước. Typecheck/build và Chromium1440/390/API giả lập đạt; kiểm200hàng/Tất cả/chọn-bỏ200/lọc, màu thực/ký hiệu, tab/bàn phím/refresh, ảnh đã xem. Tool thử4578 đã dừng; không sửa bot/DB thật, không restart app thật. HEAD03be358; giữ thay đổi speed/skill-lab của phiên khác. Không commit/push.

> **2026-11-14 · Chỉnh bảng nhân vật công cụ bot theo USER (hoàn tất, chưa commit):** ba tab Online/Offline/Chưa thiết lập + tổng số cuối nhãn, bỏ select trạng thái; giữ lọc phái/giới/tìm kiếm. Bỏ cột Giới, ghép 👨/👩 sau tên có nhãn Nam/Nữ; 🟢 Online/🔴 Offline, trạng thái trung gian giữ riêng. Bỏ hai nút Chọn kết quả lọc/Bỏ chọn, thay checkbox đầu bảng chọn/bỏ đúng kết quả lọc của tab hiện tại; có indeterminate/rỗng disabled, giữ lựa chọn tab khác và qua refresh. Tab có bàn phím trái/phải/Home/End và ARIA, checkbox vùng bấm44px. Typecheck/build/diff-check đạt; Chromium1440/390 với API giả lập kiểm tổng/emoji/select-all/filter/tab/empty/refresh transition, ảnh đã xem, khôngpageerror/tràn ngang. Không thao tác bot/DB thật. Test tool4578, script/ảnh `/tmp/jx-bot-tabs/`; đã dừng tool thử. HEAD03be358 cây sạch đầu lượt, CURRENT trước còn ghi chuẩn bị commit tốc độ (đã commit); mốc hiện tại03be358. Cần khởi động lại app bots:ui để nạp bundle mới, việc này dừng bot do app quản lý nên không tự restart app người dùng. Không commit/push.

> **2026-11-14 · Cập nhật nền chạy 100% (10 điểm), đồng bộ Sải Chân & Vận Tốc và nâng cấp panel ?skills theo USER:** USER yêu cầu: tốc độ chạy mặc định mức nền 100% (hiển thị 10 điểm chạy), bảng mốc rút gọn 11 mốc (50, 70, 100, 120, 140, 160, 180, 200, 220, 240, 260); tốc độ đánh giữ nền độc lập 10%; bổ sung tham số thứ 3 sải chân `stridePixels` (người 120px, ngựa 180px) để tính vận tốc thực tế `velocity = (fps / 8) * stride` giúp nhịp bước chân khớp hoàn hảo với tốc độ dịch chuyển bản đồ (chống trượt chân). Nâng cấp panel `?skills` (title `VTLK - SKILL Test`): 2 tab Chiêu thức & Tốc độ riêng biệt, giao diện cấu hình mốc dạng bảng theo hàng có cột Step + nút Áp, nhãn `Base Đánh (%) = 10` & `Base Chạy (%) = 100`, nút sao chép mã SPEED TypeScript. Cập nhật `speed.ts`, `tuning.ts`, `SkillLabPanel.ts`, `SkillLabScene.ts`, `tests/speed-phases.test.ts` (5/5 pass), `docs/formulas/speed.md` §14, `AGENTS.md`. Typecheck và build đạt. Chuẩn bị commit theo yêu cầu USER, không push.

> **2026-11-14 · Lưu nghiên cứu định giá thị trường cho session sau:** USER yêu cầu chỉ lưu, không triển khai. Thêm `docs/research/market-pricing-plan.md`: tư duy kinh tế/nguồn chế tạo miễn phí, giá cấu hình đã có vs học giá chưa có, DB marketSales/giới hạn/dữ liệu thiếu, gom món/độ tin cậy/trung vị/biên giá, offline và thời gian có thể bán, lượng/KNB, lộ trình tính thử→bật có giới hạn→đo kinh tế, tiêu chí kiểm. AGENTS/CLAUDE/GEMINI/rule always_on + docs/rao-ban dẫn tài liệu theo từ khóa định giá/giá thị trường/cung cầu/học giá/marketSales. `learningEnabled:true` hiện bị từ chối, không phải bật để học. HEAD36c9489 khớp bàn giao; giữ mọi thay đổi bot/speed/boss/khác đang dở. Chỉ tài liệu/tracking, không commit/push hoặc thay gameplay.

> **2026-11-14 · Bot rao bán tự định giá (hoàn tất bản giá cấu hình; chưa commit):** USER duyệt sau thảo luận bộ tiêu chí xanh/hoàng kim + ghi giao dịch, học thị trường để sau. Thêm `packages/shared/src/formulas/data/market-pricing.json` (trọng số theo dòng/loại, phối hợp, sàn/trần, override theo món, chọn lượng/KNB), export qua tuning; `formulas/market.ts` chuẩn hóa đúng loại/cấp/hệ/tiền-hậu tố và khoảng roll riêng hoàng kim. Runner fresh-pickup yêu cầu server `autoPrice`; server xác thực bot, đọc món thật, tự tính giá và snapshot lý do. Preview có lý do + nút mua; bảo vệ đồ đạt định giá khỏi Auto bán NPC. `db.marketSales` lưu giao dịch thành công riêng chat, giới hạn5000/UID đầu tiên, đánh dấu loại cùng tài khoản/buyerbot khỏi học. Chưa tự tăng/giảm giá, học trung vị/cung cầu, rao lại hoặc chống nhiều tài khoản thông đồng; JSON `learningEnabled` chỉ hỗ trợ false. Giá xanh thấp vì Lệnh bài còn chế tạo miễn phí. `test:bots`6 + `test:market`12 + `test:auto`4 đạt; typecheck/build/diff-check đạt (cảnh báo chunk lớn có sẵn). WS + Chromium mua thật qua pickup queue→giá→preview→thanh toán→DB đạt trên2568/5174, DB `/tmp/jx-bot-pricing/db.json`; tool4578 + preview1440/390 và ảnh đã xem, khôngpageerror/tràn ngang. Chưa thử native/mobile thật hay cân bằng kinh tế. HEAD36c9489; giữ mọi thay đổi speed/skill-lab/keymap/kiến trúc/untracked của phiên khác. Không commit/push, không tác động DB thật. Cần khởi động lại server/runner/app tool để nạp bản mới; script/ảnh ở `/tmp/jx-bot-pricing/`.

> **2026-11-14 · Cập nhật bảng tốc độ đánh & nâng cấp panel thử tốc độ theo USER (commit `36c9489`; mã xem `git log -1`):** chia panel `?skills` thành 2 tab độc lập (Chiêu thức & Tốc độ); giao diện cài đặt mốc tốc độ chuyển sang dạng bảng theo hàng, cột Percent & FPS, hàng Base & Step (+FPS) tự động điền các mốc tiếp theo và cho phép sửa trực tiếp; bổ sung nút sao chép toàn bộ khối mã TS `export const SPEED = ... as const;` vào clipboard; xóa bỏ validate mốc tốc độ phải tăng dần trong `packages/shared/src/formulas/speed.ts` (cho phép đặt FPS tùy ý); cập nhật bảng mốc `attack` mới của USER trong `packages/shared/src/formulas/tuning.ts` (base 14 FPS, step 3 FPS từ 5%->11 FPS đến 260%->56 FPS); cập nhật kiểm tra `tests/speed-phases.test.ts`. Đạt `npm run test:speed` (5/5 pass), `npm run typecheck` (0 lỗi), `npm run build` đạt. Commit theo yêu cầu USER, không push; giữ các thay đổi ngoài phạm vi (keymap N, docs Tống Kim / kiến trúc, untracked docs).

> **2026-11-14 · Sửa lỗi giật tốc độ chạy do Aura và thêm log đối chiếu tốc độ (commit theo USER; mã xem `git log -1`):** xử lý dứt điểm hiện tượng dao động nhịp chạy (moveScale 1.67 <=> 1.17) khi mang hào quang (như Lưu Thủy Nga My +66% chạy, P2=18 frames ~1000ms). Cập nhật `packages/shared/src/status/states.ts` (`stateAttrsAt`, `applyState`) để thuộc tính hào quang không bị hết hạn sớm theo P2 mà tồn tại suốt thời lượng aura. Bổ sung log console devtool plain-text trong `ActorView.ts` so sánh chuẩn cấu hình (frames/FPS/thời lượng) với sprite thực tế khi đánh và chạy. Bổ sung test aura speed attributes trong `tests/speed-phases.test.ts`. Đạt `npm run test:speed` (5/5 pass), `npm run typecheck` (0 lỗi), `npm run build` đạt. Commit theo yêu cầu USER, không push; giữ các thay đổi ngoài phạm vi (keymap N, docs Tống Kim / kiến trúc, untracked docs).


> **2026-11-14 · Tách tài liệu Auto / Rao bán theo USER (commit tài liệu; mã xem git log -1):** `docs/auto.md` ghi điều khiển Z/dialog/quick toggle, lưu DB/cache từng nhân vật, resume, chọn chiêu/boss, loot và bán NPC; `docs/rao-ban.md` ghi tin gắn món/preview, giá lượng/KNB/liên hệ, giao dịch, lịch sử công khai và bot rao. Mỗi tài liệu có mã nguồn, kiểm chứng thực tế, giới hạn và commit triển khai `a7180d3`/`7491d71`. AGENTS mục0 + CLAUDE/GEMINI + `.agents/rules/auto-rao-ban.md` always_on bắt buộc đọc đúng chủ đề khi nhắc từ khóa; đọc cả hai nếu liên quan cả hai. README/bots-guide dẫn trực tiếp; `auto-and-market.md` chỉ giữ liên kết tương thích, không nhân bản nghiệp vụ. Kiểm link và diff; chỉ đổi tài liệu, không chạy lại gameplay. Commit tài liệu theo USER, không push; giữ ActorView/frameTrace (xóa đã stage), đổi C→N, kiến trúc và nghiên cứu Tống Kim ngoài commit.

> **2026-11-14 · Auto theo nhân vật + Mua bán/KNB theo USER (checkpoint theo yêu cầu USER; mã xem git log -1):** đã commit checkpoint trước `a7180d3` (12 file Auto/bot, giữ staged xóa frameTrace và mọi thay đổi ngoài phạm vi). Z/AUTO chỉ mở dialog; nút Chạy/Dừng và play/pause cạnh tên, DB CharacterRecord.auto + cache từng charId, server đối chiếu cache và reload tiếp tục; trong thành tắt autoMap thì chờ. Bot ghi Auto kịch bản vào DB và dừng tắt. Mua bán có chat thường, tin snapshot món do server lấy, preview ảnh/thuộc tính, rao từ hành trang theo lượng/KNB/liên hệ, mua trực tiếp khi seller online; chống thiếu tiền/full bag/UID hoặc thuộc tính đổi/tự mua/replay/trần ví; lưu hai ví và món, tin sold. Lịch sử Mua bán công khai cho người vào sau; Thế giới vẫn riêng tài khoản. KNB mặc định0, Kỳ Trân Các trong thành giá100vạn/đơn vị, hiển thị dưới lượng; moneyText và tiền đất/log dùng vạn. Tài liệu `docs/auto-and-market.md`. Typecheck/build đạt (chunk lớn có sẵn); test:auto4 + test:market6 + test:bots6 đạt. WS thật lượng/KNB/replay/DB/rejoin đạt; Chromium1440/390px Z/start/reload/pause/rao/preview đạt, UI mua KNB + Kỳ Trân Các + số dư đạt, đã xem ảnh. Tất cả dùng2568/5174, DB `/tmp/jx-market-auto/db.json`, không đụng game người dùng; chưa native/mobile thật. Không bán offline/đổi trang bị/escrow. Giữ thay đổi ActorView/frameTrace/keymap/character, kiến trúc, nghiên cứu Tống Kim từ phiên khác, Bản snapshot commit kiểm riêng: typecheck và16test đạt, không lấy phụ thuộc ActorView đang sửa ở working tree. Commit riêng phần Auto/Mua bán/KNB theo yêu cầu USER, không push; phần keymap chỉ lấy hướng dẫn Z, giữ đổi C→N ngoài commit.

> **2026-11-14 · Auto/bot theo USER (đã commit a7180d3):** sửa xoay chiêu cả boss, fallback sang chiêu sẵn sàng và lọc đánh thường khỏi vòng có chiêu thật; bot refresh thanh chiêu theo cưỡi/noHorse. Mặc định mới không bỏ boss, ưu tiên Hoàng Kim→Xanh→thường; sửa lỗi giữ mục tiêu thường dù boss xuất hiện. Thêm nhặt ngân lượng độc lập, bỏ qua trang bị không vừa túi, bán xanh opt-in + giữ món đủ tiêu chí rao; preset30 bật bán bảo vệ. Cấu hình cũ đã lưu vẫn giữ lựa chọn, cần đổi/chạy lại; không reset tài khoản. test:auto 3 ca, test:bots 6 ca, typecheck và build đạt (cảnh báo chunk lớn có sẵn). Chưa xác minh combat/nhặt bán qua WS hoặc QA trực quan mới; chưa sửa dữ liệu game thật. HEAD7b9be06; giữ mọi thay đổi ngoài phạm vi và staged xóa frameTrace.

> **2026-11-14 · Commit toàn bộ tạo Boss theo USER (mã xem git log -1):** `feat(boss): integrate configurable golden boss spawning and drops` hoàn tất phần còn lại sau aec1052: MONSTERS theo cấu hình44Boss, điểm xuất hiện/lịch/hồi sinh, bảng rơi, API reload và gen-assets + metadata/cache141sheet/22res/39shadowmapping. Kèm kết quả5BossWS/Chromium từ vòng trước; không ghi ảnh WebP sinh vào git. README bỏ ghi chú tích hợp chưa commit. Bản commit kiểm riêng ở /tmp/jx-boss-integration-check: typecheck toàn repo, tsc tool và build đạt; WS5Boss + API tắt/bật đạt trên2571/DBriêng, sau2,10–2,18s. Build báo asset runtime do snapshot không chứa asset sinh và chunk lớn có sẵn. Giữ thay đổi keymap/kiến trúc theo phímN, ActorView/frameTrace và nghiên cứu Tống Kim ngoài commit, kể cả phần frameTrace đã stage trước phiên. Không push.

> **2026-11-14 · Kiểm chứng xuất hiện 5 Boss Hoàng Kim (đạt):** USER yêu cầu test3–5Boss. Chạy server riêng2568/client5174, DB `/tmp/jx-boss-spawn-test/db.json`, AUTH_SECRET thử riêng; không gọi API thay đổi game2567 hoặc tool4567. Dùng cấu hình hiện tại continuous10s, không ghi config. 5Boss cấp95/HP390300: Huyền Giác Đại Sư740/map320; Đường Bất Nhiễm741/map340; Thanh Tuyệt Sư Thái743/map21; Mạnh Thương Lương583/map224; Đạo Thanh Chân Nhân562/map6. WebSocket thật xác nhận ban đầu chưa có, sau2,09–2,19s đúng1con/mục, boss2/sprite/cấp/HP/tọa độ đúng cấu hình/nav. Reload tắt740: chỉ740mất,4conkhác vẫn có; bật lại đủ5,không trùng. Chromium1440×1000 xác nhận5sprite có texture thật/đang vẽ/trong camera, tên vàng#ffd700; không pageerror hoặc assetHTTP4xx/5xx; đã xem cả5ảnh. Chỉ đổi camera client thử để quan sát, nhân vật thử đứng ở điểm vào map. Script/kết quả/ảnh `/tmp/jx-boss-spawn-test/`. HEADaec1052; phần tích hợp gameplay được test là working tree chưa commit, không phải chỉ HEAD. Không sửa mã/asset/config/gameplay; không commit/push. Chưa test đánh chết/hồi sinh tự nhiên, cân bằng hay native/mobile; reload là bài kiểm tra vòng xuất hiện riêng.

> **2026-11-14 · Commit tool Boss theo USER (mã xem `git log -1`):** `feat(boss-tool): improve golden boss administration UX` gồm tools/boss, script npm, shared/bosses + export làm phụ thuộc cần thiết và tracking. Tích hợp gameplay trong monsters/spawner/drops/combat/devtools, asset generator, keymap và nghiên cứu Tống Kim vẫn ngoài commit. API Áp dụng cần phần tích hợp game dev đang có trong working tree; checkout riêng commit này chưa cung cấp route reload game. Kiểm bản index độc lập: typecheck toàn repo, tsc tool, bootstrap44Boss/dialog bundle đạt. Không push.

> **2026-11-14 · Review và sửa UI/UX tool Boss Hoàng Kim (hoàn tất):** theo `docs/tools-ui-ux-guidelines.md`, chỉnh `tools/boss` hiện có: danh sách Boss trước cấu hình chung, điều hướng nhanh, token xanh trung tính, bảng cuộn riêng, 44 Boss có tìm/lọc/số kết quả/trạng thái bật-tắt, danh sách đồ rơi thu gọn. Chỉ mở thông số lịch đang dùng; báo lỗi giá trị thay vì tự clamp. Dialog dùng lại `ui/kit/dialog.ts` bundle độc lập, kéo/Esc/focus/Tab, Hủy giữ nguyên; bulk trang bị đúng kết quả lọc, xác nhận tọa độ qua snap và bỏ phản hồi cũ khi đổi/hủy. Tách Lưu (ghi cấu hình) và Áp dụng (API game), chặn gửi trùng, lỗi giữ bản nháp; UI/README nêu game dev watcher có thể tự reload khi lưu. Tool chỉ loopback, asset theo manifest; README mới có cách dùng/giới hạn nền tảng. Chromium1440×1000/390×844 và ảnh render đạt; test trạng thái/lỗi/duplicate409 dùng upstream giả và PUT hợp lệ giả lập, hash config không đổi, không gọi game thật. Typecheck toàn repo + tsc tool riêng + build đạt (cảnh báo chunk lớn có sẵn). Chưa thử wrapper native/điện thoại thật. HEAD38645fb, không commit/push; giữ mọi thay đổi gameplay/Boss/dữ liệu đang có. Tool thử :4577; ảnh/script `/tmp/jx-boss-ui/`.

> **2026-11-14 · GD8 guideline tool (checkpoint theo yêu cầu USER; mã xem git log -1):** tạo `docs/tools-ui-ux-guidelines.md` làm nguồn duy nhất dựa trên Bot UI: tokens/style/component, form/template readonly, save-vs-apply, bulk selection, bảng/dialog/status, responsive/a11y, app độc lập và checklist tự kiểm. Root AGENTS/CLAUDE/GEMINI + tools/AGENTS + `.agents/rules/tools-ui-ux.md` always_on yêu cầu đọc toàn bộ trước khi đề xuất/kế hoạch/code tool. Đã đối chiếu tài liệu chính thức Gemini/Antigravity cho vị trí rule, kiểm link/frontmatter/diff; không thay UI hoặc mã chạy. USER đã yêu cầu commit riêng guideline với title `docs(tools): establish shared UI UX guidelines for AI agents`; không push. Commit nền465ae65/main; giữ thay đổi Boss/asset/keymap/nghiên cứu đang có. Quy tắc repo không tự áp dụng được cho chat không truy cập repo.

> **2026-11-14 · Checkpoint bot theo yêu cầu USER:** checkpoint `feat(bots): ship standalone bot tools and continuous scenarios` (mã commit: `git log -1`) gồm tools/bots, roster200, UI chạy trực tiếp, preset30, protocol pickup và tài liệu. Kèm4phụthuộc client bị thiếu ở HEAD nền: speedSample/frameTrace/PaperDoll.frame-action/ActorState.ctl; không thay công thức tốc độ. Đã kiểm bản index độc lập tại/tmp: typecheck, test:bots6checks, test:speed4checks, build và diff-check đều đạt. Giữ Boss/asset/keymap/Tống Kim/nghiên cứu ngoài commit; không push. Các điểm dừng cũ bên dưới là lịch sử, mốc mã hiện tại xem git log.

> **2026-11-14 · BT10 app bot riêng + preset + chạy từ bảng (hoàn tất):** UI/runner/config chuyển `tools/bots`, `npm run bots:ui`→localhost4568, build UI1lần không Vite/HMR; ConfigStore tự đọc/lưu và preview không cần gamefrontend. App.ts?bots chỉ chuyển4568. Spawn thêmboth thành+bãi(default). Có3templatecap40–69/70–90/110–150 và `luyen-cong-30` (30têncốđịnh,10/dải,3/s,liên tục), initialSetup chỉtạoaccountthiếu/giữprogresscũ. Bảng có chọn/chạy kịchbản chỉkhichecktên, Online theoIPC/connection vàcộtKịchbản, dừngriêngIDkhôngdừngngườikhác. CLI/root/serveraliases vàpaths/types/checks/docs đãđổi. Typecheck/test:bots6checks/build/diff đạt; Chromium desktop/mobile,2botđúngcheckbox/levels/stopsubset, UIreloadvẫnonline,invalid/cross-originblock, chạyđủ30botOnline10/dải vàdọnsạch đềuđạt trênDBriêng/tmp/jx-bots-tool. HEAD897f9ec/main khớp bàn giao, giữ việcboss/speed/assetskhác; khôngcommit/push, khôngchạybotởDBthật. Côngcụ4568 đượcgiữmở; test2568/4570 đãdừngcuốivòng.

> **2026-11-14 · BT10 scenario liên tục + BT8 một phần:** UI template/custom readonly giống nhân vật, lưu hỏi tên + commandcopy; bỏ duration/seed/tỉ lệ/modes cũ. Chỉ3activitygrind/chat/sell đồng thời, grind có autoAcceptTeam mặc định bật. Chỉ chat/rao khi groundpickup thành công và món>5dòng hoặc ẩn hiếm(weight≤1200)/lớn(≥90%max); gold theo maxdòngriêng. DedupeUID,60s/bot,5s/runner; không tự giao dịch. Join3/4/5(s mặc định3) từng người cáchđều, duration luôn0 vàrunnerkhôngtimerkểcảfilecũ; Ctrl+C dừng. Chromium1440/390,unitroster/social,APIclamp,WS nhậnđộiON/OFF và1tinworldsaupickup,runnerjoin809/1135/1462ms vàcònonlinequáduration1/Ctrl+Coffline đều đạt. Build, typecheck toàn repo chạy lại cuối vòng và diff-check đều đạt. DBriêng/tmp/jx-bot-social; HEADf9ccdd8/main, chưa commit/push, giữ công việc khác.

> **2026-11-14 · Áp dụng bảng tốc độ mới theo USER (hoàn tất, commit `897f9ec`):** nền mặc định 10% (`basePercent = 10`, 10% = 1 điểm chạy, lượng frame tại 10% bằng mốc 50% cũ), mở rộng dải mốc 5%–260% theo USER. Đánh (chuẩn 20 frame): 5–260% (16–40 FPS). Chạy (chuẩn 8 frame): 5–260% (6–13 FPS). Bảng F3 / N hiển thị `T.Độ Chạy` = `speedPoints(totals.run)` (nền 10% = 1 điểm). `?skills` mặc định 10%, hiển thị `10% = tốc nền`. Đạt `npm run test:speed` (4 test pass), `npm run typecheck`, `npm run build`, `git diff --check`. Đã commit phần tốc độ theo yêu cầu USER (`897f9ec`); không push. Chi tiết `docs/formulas/speed.md` §13.

> **2026-11-14 · Lưu hướng dẫn cấu hình speed theo USER:** bổ sung speed.md§12 và đường dẫn AGENTS: vai trò speed.ts/tuning.ts, mức nền100% chưa có khóa cấu hình, ví dụ79→179 và giảm nền, phân biệt mốc/FPS/frame/quãng đường, lưu ý không thay mọi số100. Chỉ tài liệu, không đổi công thức/commit; HEADf9ccdd8/main, giữ việc khác.

> **2026-11-14 · BT10 bổ sung theo USER (hoàn tất):** bỏ picker/summary map lặp ở form chính, chỉ chọn tại Nâng cao. Vũ khí xanh bot bắt buộc hútSL10%+NL10% max toàn bảng, hai prefix luôn bật, ngoại lệ option chỉ cho bot kể cả cấp vũ khí thấp; helper `shared/src/bots/equipment.ts`. Default thuốc Ngũ Hoa Ngọc Lộ Hoàn hồi5000SL+5000NL, 50+50=100bình chung; dropdown ưu tiên dual. Thêm giải thích5input scenario ngay tại form. Roster tests quét mọi loại/cấp/hệ vũ khí; WS3band xác nhận maxsteals/100pills/skillcaps; Chromium desktop/mobile và typecheck/build/diff đạt. DB riêng `/tmp/jx-bot-options`, không DB thật/commit/push; HEADf9ccdd8 main, giữ việc khác.

> **2026-11-14 · Đã đọc log USER79:** file speed-frames-1794623781070.json có320mẫu; atk79/cast75/run104→tổng179/175/204, actionMs500, moveScale2. Đo thực median đòn500ms, chạy2,996855vòng/s; renderer~31,885FPS. Game khớp mốc150đánh/200chạy. Lab nhập79tổng sẽ là1000ms, cần179ngoại/175nội và204chạy để so cùng điều kiện. Chưa có loglab ghép cặp, chưa đổi công thức hoặc commit. Chi tiết cuối speed.md.

> **2026-11-14 · BT10 form thiết lập theo USER (hoàn tất):** template có tiêu đề/select nhóm Tự cài đặt và template đã lưu, chọn tự tải + khóa toàn bộ form để review. Ba dải40–69/70–90/110–150; xanh/gold; ngựa random đủ cấp, từ110 chỉ nhóm tốc gần mạnh nhất; auto học90/120/150 đủ điều kiện; bỏ giới chỉ. Bỏ tạo/nạp, dùng Cập nhật thiết lập (upsert offline roster, giữ identity/charId/mật khẩu cũ) và Lưu Thiết lập (dialog hỏi tên, chỉ lưu, không áp). Dialog map dùng kit/dialog, preview minimap, cuộn, lựa chọn thành/bãi mặc định tất cả đã sinh, OK cập nhật ID; advanced có ID đăng nhập. Bảng roster cập nhật cấp/đồ/ngựa/map/title. Typecheck/build/diff/roster tests và Chromium1440/390 đạt; WebSocket3phái/3band mặc10ô xanh, ngựa đủ cấp, skill đúngcap; gold5món bộ đã mặc, online skip. DB/scenario riêng `/tmp/jx-bot-config-v2*`, không DB thật. HEAD `f9ccdd8` main khớp bàn giao, chưa commit/push; giữ GP6/Tống Kim/KN14 đang có.

> **2026-11-14 · Chờ log trường hợp79 của USER:** đã thêm nút dev Ghi frame10giây trong game, tảiJSON frame/nhịp/vị trí/thuộc tính/mốc. Chưa xác minh trường hợp79; kết quả so game/lab trước chỉ đúng bộ mẫu thử. Typecheck đạt; chưa kiểm thao tác tải trong trình duyệt, chưa commit.

> **2026-11-14 · Đổi phím nhân vật theo USER:** Trang bị và Thuộc tính mở bằng **N** thay C do trùng. Khai báo ở `apps/client/src/input/keymap.ts` → KEYS.char; HUD/help tự theo bảng. Hướng dẫn đối chiếu tốc cập nhật N→Thử tốc độ. HEAD f9ccdd8/main, chưa commit phần đổi phím; giữ thay đổi khác.

> **2026-11-14 · GP6 đối chiếu game / skills** (HEAD `f9ccdd8`, main, bổ sung chưa commit): USER thấy lệch cả đánh/chạy. Xác minh đơn vị khác nhau: C hiển thị đánh cộng thêm/chạy điểm; lab nhập tổng%. Thêm C→Thử tốc độ (dev) mang snapshot tổng ngoại/nội/chạy sau bùa/chậm, phái/chiêu/cấp/giới/ngựa quaURL; tooltip và nhãn giải thích rõ, không sửa mốc/FPS. Chromium game thật + WebSocket/DB riêng: game/lab cùng3vòng/s và400ms/đòn với mẫu đánh+125/nội+90/chạy20điểm; chưa có số từ tài khoản USER để quy mọi khác biệt về đơn vị. Typecheck/4test/build đạt, không pageerror. Chi tiết speed.md§11; không sửa DB thật, không commit/push và giữ Bot/Tống Kim/KN14 đang có.

> **2026-11-14 · GP6 commit theo yêu cầu USER** (commit `f9ccdd8`, nhánh thực tế `main`; khác nhánh `feature/skill-system` ghi trong AGENTS, không tự đổi nhánh): đã lưu cấu hình tốc độ và chỉ dẫn AI tại `packages/shared/src/formulas/tuning.ts` → `SPEED`, `AGENTS.md` §6 và `docs/formulas/speed.md` §10.1. Commit gồm mốc đánh/chạy, chuẩn hóa hoạt ảnh, cài đặt `?skills` và kiểm tra tốc độ; không push. Các thay đổi Bot/KN14/Tống Kim khác được giữ ngoài commit. Kiểm chứng: typecheck/test:speed/build và các kiểm tra trình duyệt/WebSocket ở §10.4.

> **2026-11-14 · GP6 đã áp dụng mốc volamidle + trang thử theo USER** (commit nền `460930c`, chưa commit): cấu hình chung `tuning.ts SPEED` tổng25–300%, đánh20frame/chạy8frame, distanceScale1.15. Cộng Dương/chậm trước chọn mốc; server snapshot duration/Actor.actionMs, client chuẩn hóa bộ đi chân/cưỡi. Pose hoàn tất phát1chiêu chính; tầng phụ giữ nhịp riêng. `?skills` có nhập/chọn mốc đánh/chạy, Đứng/Tự đánh/Tự chạy/Chạy&đánh, cưỡi và sửa/reset cấu hình thử không ảnh hưởng game. Typecheck/3test/build đạt; Chromium75tổ hợpFPS/frame-count, tự đánh800/400/285,7ms, đi chân/ngựa cùng200%=3vòng/s;2WebSocket thật nhận đúngphase/duration/mount. DB riêng, server thử2569 (2568 đang có phiên khác), không đụng DB/server chính. Chi tiết speed.md§10. Chưa thử wrapper native; giữ toàn bộ thay đổi Bot/KN14/Tống Kim khác, không commit/push.

> **2026-11-14 · BT10 hoàn tất (USER duyệt triển khai):** 200 danh tính tĩnh `shared/src/bots/roster.ts` (tên/giới/phái cố định), chọn tên/lọc/chọn hàng loạt, mẫu sức mạnh riêng, Nâng cao và input thống nhất; activity selector chỉ hiện tùy chọn tương ứng. Scenario lưu usernames cụ thể, lệnh hiển thị có sao chép và yêu cầu lưu sau khi sửa. API tạo kiểm trùng và idempotent, reset giữ charId/identity; legacy prefix/count tương thích, bot cũ giữ nguyên. Đã kiểm typecheck/build/diff, test roster/schema, API200 reset đảo thứ tự, Chromium desktop/mobile, runner2bot và setup thực. Chỉ dùng DB `/tmp/jx-bot-roster/db.json`, không sửa DB thật. Không thêm dependency, chưa kiểm native wrapper. Commit nền `460930c`, chưa commit/push; giữ thay đổi GP6/skill-lab/Tống Kim đang có. Hướng dẫn `docs/bots-guide.md`.

> **2026-11-14 · GP6 đối chiếu mốc (chỉ đọc):** USER thấy quá nhanh, yêu cầu bảng2cột và tham khảo volamidle/SHXT. Xác minh `volamidle/src/client/speed/config.ts`: tổng25–300%, bảng chạy chuẩn8frame3→36FPS, đánh chuẩn20frame5→70FPS; chọn mốc thấp hơn, có trần. Bản hiện tại chạy18FPSảnh×rate tuyến tính chưa trần/chưa chuẩn hóa sheet; ngựa10frame tổng200% hiện36FPS, volamidle30FPSảnh (nhanh hơn20%). SHXT chỉ xác minh cấu hình nền, chưa chứng minh bảng mốc tương đương. Chi tiết speed.md§9. Chưa đổi gameplay/commit; giữ công việc KN14/KN15/Tống Kim khác.

> **2026-11-14 · Chốt lại phạm vi session (USER):** session này chỉ điều tra và xử lý việc chiêu **80/120/150 chưa nhận đúng hỗ trợ kỹ năng** (KN14), gồm dữ liệu/mapping, bonus thực chiến và hiển thị hỗ trợ. Chưa triển khai code. **Hoa Sơn phân tuyến Kiếm Tông/Khí Tông + Gợi ý cộng điểm + mô tả bảng Kỹ năng** tách KN15, bàn giao tại `docs/huashan-skill-routes.md`; người dùng tự tạo session riêng. Không tự gộp cân bằng sát thương, cơ chế khí trường/kích nổ hoặc thục luyện vào hai việc này. Commit nền `460930c`; lần này chỉ thêm tài liệu và cập nhật tasks, không commit/push; giữ các thay đổi GP6/Tống Kim đang có.

> **2026-11-14 · Hoa Sơn/KN15 (chỉ điều tra):** KN14 vẫn chưa triển khai. Đã xác minh28 entry học/21 icon/7 cặp trùng do cùng đường dẫn nguồn; bảng học dựng tay đưa cả chiêu thành phần/kích hoạt thành entry. Hoa Sơn thiếu CATALOG tuyến nên Gợi ý trộn hai tông và luôn dùng tỷ lệ ngoại công65/5/30/0; tái hiện người cấp60 đã cộng1372=20 vẫn bị gợi ý1349 (bị động làm giảm hồi nội lực-10000). Cơ chế Khí Tông và tiến trình1363/1368 còn thiếu/lệch, cần rà trước triển khai. Chi tiết đầu HISTORY; BACKLOG KN15. Commit `460930c`; giữ GP6/Tống Kim, chỉ sửa tasks, không commit/push. Chờ duyệt hướng xử lý.

> **2026-11-14 · Tống Kim — chờ duyệt gameplay:** USER cho tự thiết kế phần thiếu nguồn. Đã có `docs/tong-kim-gameplay-proposal.md`: Bảo vệ Nguyên Soái, PK, năm quân hàm, 27 món chiến đấu và soái sáu nhóm chiêu. Chưa được duyệt viết code; số tự chọn gắn CHỌN. Commit nền `460930c`; giữ thay đổi GP6 đồng thời.

> **2026-11-14 · GP6 đã sửa nhịp di chuyển theo yêu cầu USER** (commit nền `460930c`, chưa commit): thêm `Actor.moveScale`, truyền hệ số nhịp chạy qua `followPath` cho mọi client; `ActorView` tích lũy phase theo hệ số, áp dụng cả đi chân/cưỡi/chậm. Typecheck/build/diff-check đạt; Chromium 36 tổ hợp30/60/120FPS + cảnh Phaser thật; hai WebSocket nhận đúng tốc/bị chậm/hết chậm/lên-xuống ngựa. Dùng server thử2568/Vite5174 và DB riêng, không chỉnh DB thật. Phần tốc đánh/xuất chiêu vẫn chờ triển khai; cadence hiện tại là lựa chọn trải nghiệm, chưa chứng minh công thức engine gốc. Chưa kiểm wrapper native. Chi tiết `docs/formulas/speed.md` §8; giữ nguyên thay đổi Tống Kim và công việc khác.

> **2026-11-14 · GP6 bổ sung di chuyển** (commit nền `460930c`, chỉ điều tra): đã xác minh nhịp chạy client cố định 18 frame/s, tách rời hệ số dịch chuyển server, cả `RideRun`. Schema chưa truyền tốc/cadence tới mọi actor. Bản PAK và file rời `basevalue.ini` khớp: `RunFrame=14`, `WalkFrame=12`; số10/5 là RunSpeed/WalkSpeed. Đã bổ sung `docs/formulas/speed.md` §7 và BACKLOG GP6; cadence theo tốc là đề xuất, chưa chứng minh cách engine gốc tính. Chưa sửa gameplay/commit/push; giữ nguyên thay đổi Tống Kim và công việc khác đang có.

> **2026-11-14 · Tống Kim/SHXT:** đã viết lại tài liệu theo USER, cao cấp trước, một trận/tầng, lịch mở tùy lúc, bắt buộc báo danh+sảnh chờ. Nguồn PAK ở `docs/research/tong-kim-shxt-sources.md`; điều phối/điểm/thưởng/thời lượng còn thiếu, chưa thể coi là đặc tả 1:1 hoàn chỉnh. Commit `460930c`, chưa code/commit. Xem mục cuối cùng bên dưới.

> Điều tra mới nhất **2026-11-14 · KN14** (chưa triển khai, commit `bb9ae2e`): đã xác minh thiếu mapping bảng ngoài việc khác nguồn Lua; hỗ trợ34/45 vẫn có tác dụng dù mất tooltip; Thúy Yên111 đã hỗ trợ1065=58%, thiếu1093=58%; Côn Lôn173 có hỗ trợ trong Lua rời nhưng cả hai bảng không khai báo; Hoa Sơn1384 cần cơ chế candetonate chưa được engine xử lý. Cần kiểm tra nguy cơ cộng root+child hai lần, độc1066 đổi duration/period và độ phủ bảng rời trước khi đổi nguồn. Chi tiết/số liệu/giới hạn ở đầu `tasks/HISTORY.md`. Chỉ cập nhật tasks, giữ thay đổi đang có; không commit/push. Chờ người dùng duyệt phạm vi triển khai; chưa tự đổi chính sách PAK sang mod.

> Điểm dừng mới nhất **2026-11-14**: rà soát cơ chế **Tốc độ đánh & Xuất chiêu** đối chiếu `/Users/hudy/ws/volam-shxt/Client_VLTK_SHXT` (`settings/npc/player/basevalue.ini`, `game.exe`, `settings/magicdesc.ini`, `script/skill/*.lua`) và lập tài liệu kỹ thuật chi tiết tại **`docs/formulas/speed.md`** + cập nhật **`tasks/BACKLOG.md` mục `GP6`** (chưa sửa code, chờ người dùng triển khai sau):
> - Xác minh chuẩn gốc: `AttackFrame = 18`, `CastFrame = 18` ở `18 FPS` (`1000 ms` ở `0%` tốc độ đánh); số frame thực tế `floor(18 * 100 / (100 + pct))` (tối thiểu `6 frames` = `333 ms` ở `158%+`).
> - Ghi nhận 4 nguyên nhân khiến tốc độ đánh hiện tại cố định và quá nhanh: (1) `ActorView.ts:11,112` khóa cứng hoạt ảnh `attack1`/`attack2`/`magic` ở `30 FPS` (~400–533 ms), `combat.ts:28` gọi `playOnce` quên nhân `scale` và chưa đồng bộ thời lượng động tác xuống client; (2) `SkillEngine.ts:144` đặt chu kỳ gốc `530–600 ms` thay vì `1000 ms`; (3) `SkillEngine.ts:241,325` hẹn giờ các thức liên hoàn (`genData`, `wait`) theo `JX_TICK_MS` cố định, không nhân `scale`; (4) `speed.ts:17` & `character.ts:142` chưa cộng `attackspeed_yan_v` / `castspeed_yan_v` (Dương).

> Trước đó **2026-11-14**: phân loại 3 bậc **Quái thường (tên Trắng `#ffffff`) / Boss Xanh (`boss = 1`, tên Xanh dương `#5cb8ff`) / Boss Hoàng Kim (`boss = 2`, tên Vàng `#ffd700`)** chuẩn VLTK 1 (USER 2026-11-14, GP11):
> - Cập nhật màu tên trên đầu (`ActorView.ts`), chấm bản đồ nhỏ (`minimap.ts`) và bản đồ lớn (`bigmap.ts`).
> - Bổ sung 20 **Boss Hoàng Kim** kinh điển trong `packages/shared/src/monsters/monsters.ts` (`GOLDEN_BOSS_LIST`: *Cổ Bách, Vương Tá, Huyền Giác Đại Sư, Hàn Mông, Đường Bất Nhiễm, Lam Y Y, Bạch Doanh Doanh, Đường Phong, Thanh Tuyệt Sư Thái, Hà Liên Phiêu, Chung Linh Tú, Yến Hiểu Tranh, Hà Nhân Ngã, Mạnh Thương Lương, Gia Luật Tị Ly, Đoan Mộc Duệ, Hoàn Nhan Tuyết Y, Đạo Thanh Chân Nhân, Đơn Tư Nam, Tuyền Cơ Tử*) kèm bộ kỹ năng 90 môn phái và bảng rơi `boss/*droprate`.
> - Phân bổ trên toàn bộ **40 bãi luyện công** (`gen-spawns.ts` + `spawns/*.json`) và **Dược Vương Cốc (`140.json`)**: mỗi bãi có 2 điểm **Boss Xanh** cố định (`boss: 1`, máu/exp ×5, 4 lần tung đồ), 1 điểm **Boss Hoàng Kim** cố định ở sâu trong bản đồ (`boss: 2`, máu/exp ×12, 8 lần tung đồ `boss/*droprate` có tỉ lệ rơi Hoàng Kim môn phái), kèm 3% tỉ lệ quái thường khi hồi sinh tự hóa thành **Boss Xanh** ngay tại bãi (`DROPS.blueBossChance`).
> - Đã chạy `gen:spawns`, `gen:skills`, `gen:assets` (sinh thêm 103 sprite sheet hình + bóng của 20 Boss Hoàng Kim vào `public/assets/npc/`), kiểm chứng `npm run typecheck` và `git diff --check` đạt; đã commit (xem `git log -1`), không push.

> Trước đó **2026-11-14**: chỉnh sửa cửa sổ **Trang bị và Thuộc tính** (`Chạy` → `T.Độ Chạy`, `Công kích` → `T.Độ đánh`, giá trị `T.Độ đánh` dạng `125/90` không có `%`, đồng bộ nền ô đang mặc xanh/đỏ theo điều kiện mặc giống hành trang, tự đổi sang nền đỏ khi tẩy tủy tiềm năng mà vẫn giữ nguyên trang bị và thuộc tính đang kích hoạt), **Tooltip trang bị** (tô màu riêng tên hệ Ngũ hành `Kim`/`Mộc`/`Thủy`/`Hỏa`/`Thổ`, xóa dòng `"Click / chuột phải..."`, thêm dòng gợi ý 2 món + hệ tương sinh kích dòng ẩn cho đồ xanh), và **hiệu ứng 2 tia beam vàng xoay quanh viền** trang bị Hoàng kim (`.slot.filled.q-gold`, chu kỳ `4s`, dày `1px`, góc `80°`). Kiểm chứng `npm run typecheck` và `git diff --check` đạt; đã commit (`bb9ae2e`), không push.

> Trước đó **2026-11-14**: đã khảo sát bản đồ gốc, kết xuất ảnh xem trước và lập tài liệu thiết kế chi tiết **Chiến trường Tống Kim (Chế độ PK & 26 Vật phẩm Quân Nhu)** tại **`docs/tong-kim-battlefield.md`** (cập nhật `tasks/BACKLOG.md` mục **SK1**, `AGENTS.md`, `tasks/HISTORY.md`), kèm đầy đủ đường dẫn tham khảo sang `/Users/hudy/ws/volamidle.pages.dev/src` và `settings/item/004/magicscript.txt`. Commit nền ghi ở vòng này (đã cũ; hiện tại `bb9ae2e`): `e2b67ea fix: increase fullExpGap default value to 200 in tuning formulas`.

> Trước đó **2026-11-13**: đã chỉnh lại giao diện và logic bảng Kỹ năng võ công (cột `0` bên trái, kỹ năng `common` tự học không cần cộng điểm, cột rộng bằng icon `40px`, hàng chân `.sk-foot` chứa cấp + nút `+` đỏ đô chữ vàng, màu cấp trang bị `.boosted` sáng hơn).

> Cập nhật: **2026-11-13** (vòng 23–31: lệnh bài, 4 rương, màn chọn / tạo nhân vật gốc, PK + tổ đội, bùa theo màu chữ, exp tổ đội,
> gợi ý cộng điểm + tẩy tủy, Auto theo jx-web-main, thuộc tính hoàng kim + Càn Khôn Giới Chỉ + popup kỹ năng; vòng 31: Auto tiếp cận /
> chỗ kẹt + dọn codebase; **vòng 32**: tư thế chiêu vũ khí, hào quang ô tay tự bật, hút sinh lực, Thổ Địa Phù, lệnh bài Nhận đồ xanh,
> tốc độ ngựa, kênh chat Thế giới + reaction + lịch sử theo tài khoản; **vòng 33**: lệnh bài ở Kỳ Trân Các 1 lượng, thanh % kinh nghiệm,
> kênh Hệ thống (chỉ lưu ở client), chat bấm để gõ, "N online", thanh máu xanh / đỏ khi PK; commit cuối `git log -1`;
> **vòng 34**: PF4 cache asset phần web — `assetUrl()`, `manifest.json`, Service Worker, nút xóa bộ nhớ đệm; cờ trên bản đồ nhỏ;
> **vòng 35**: bot giả lập người chơi — trang `/?bots`, `npm run bots -- <kịch bản>`, AutoPlay chuyển sang shared)
> Trước đó: **2026-11-12** · nhánh `feature/skill-system` (không có `main`, không có remote) · commit cuối: vòng 12–13 (`git log -1`).
> Đầu phiên sau: đối chiếu `git status` / `git log -1` với mục này. Commit cuối: vòng 15 (cửa sổ Trang bị và Thuộc tính,
> tách hành trang, nút + F3); trước đó `ceef178` (vòng 14). Bước 2 (TB1–TB4) và bước 3 (VT1 thuốc + VT3 tiền + GP9 uống thuốc)
> **đã commit** (vòng 12, 13 trong `tasks/HISTORY.md`). Sau đó: sửa lỗi bấm NPC lần thứ hai (`472ea7e`). Vòng 14 đã commit (`ceef178`).

## 1. Trạng thái repo

| Commit | Nội dung |
|---|---|
| (vòng 15, `git log -1`) | **GD1** cửa sổ Trang bị và Thuộc tính (F3, nút thanh dưới), hành trang thành cửa sổ riêng |
| `ceef178` (vòng 14) | **TB18** hành trang lưới 6 × 10 theo cỡ + kéo thả; tooltip / ô theo ảnh SHXT; **TB6** bảng `magicattrib.txt` (`gen:magic`) + **Thợ rèn → Chế tạo**; **TB7** dòng ẩn + kích hoạt tương sinh (hiển thị) |
| `472ea7e` | Sửa NPC chỉ mở thoại lần đầu |
| `c219294` (vòng 12–13) | **TB1–TB4** món đồ cụ thể, đủ cột bảng, 15 ô mặc, tooltip gốc; **VT1** thuốc trên phím 1–9 (bơm 0,2 s); **VT3** tiền lượng, Chủ dược điếm, Mua / Bán theo giá gốc; **GP9** Auto uống thuốc |
| `63c8d49` (vòng 11) | Đổi tên thư mục + tham chiếu đã xóa; `tools/jx/magicattr.ts` (tên thuộc tính từ exe) + sinh lại tài liệu hoàng kim; **HU3–HU6 bóng đổ**; **KN9 Khinh công bay thật**; `apps/server/.env.example` |
| `9558ad7` | **Repo tạo lại** sau khi chuyển thư mục sang `study-me/jx-system-online` (mốc; gồm mọi thứ đến hết vòng 10). Lịch sử cũ (`b9ad7c2` … `3bd96bd`) đã mất |

Asset mới (bóng, động tác nhảy, icon thuốc, NPC Chủ dược điếm, icon ngân lượng) đã sinh trên máy này; máy khác phải chạy lại
`gen:assets` và `gen:ui`. Mỗi máy tạo `apps/server/.env` từ `apps/server/.env.example` (không vào git).

Thư mục làm việc: `/mnt/e/study-me` gồm `jx-system-online/` (repo), `jx-origin/` (client gốc), `jx-web-main/` (tham khảo).
Các thư mục `jx1-vs2022-main`, `jx1-gameplay-research`, `jxdocs-master` **đã bị xóa** (người dùng: có virus) — đừng tìm lại.
Bộ nhớ Claude Code đã chuyển sang `~/.claude/projects/-mnt-e-study-me/memory/`.

Server dev của người dùng (nếu đang chạy từ đường dẫn cũ) phải tắt và chạy lại `npm run dev`. Agent thử nghiệm ở `:2568` / `:5174` (mục 6).

## 2. Game hiện có gì

- Client Phaser 4 + giao diện HTML theo hình gốc; server Colyseus 20 tick/giây; ~300 bản đồ gốc (37, 140 trong git), quái theo file spawn.
- 11 phái (cả Hoa Sơn), kỹ năng từ bảng gốc + thất truyền + 3 kỹ năng chung, hiệu ứng 1:1, mô tả kỹ năng kiểu gốc.
- Click trái khóa mục tiêu, Auto (Z, tự uống thuốc), con trỏ gốc, âm thanh / nhạc gốc, bóng đổ, Khinh công bay, ngựa (54 loại).
- Hành trang **lưới 6 × 10 theo cỡ món** (kéo thả) + 15 ô mặc (món đồ cụ thể, tooltip kiểu SHXT, nền xanh / đỏ sẫm theo điều kiện mặc),
  **Thợ rèn → Chế tạo** đồ xanh (chọn món, ngũ hành, từng dòng, giá trị tối đa; dòng ẩn sáng theo tương sinh — chỉ hiển thị), **tiền túi** (20000 khởi đầu), Thợ rèn / **Chủ dược điếm** / Bán ngựa
  bán theo giá bảng gốc (mua nhiều, bán = 1/4 giá), **thuốc** trên phím 1–9 (bơm mỗi 0,2 giây, không độ trễ).
- **Chưa có:** cấp / exp, tiềm năng, rơi đồ (cả tiền rơi), kho, tác dụng của thuộc tính trang bị (TB8), hoàng kim, chat, tổ đội, bang hội, event.
  Sát thương theo **công thức** gốc, bùa / hiệu ứng có tác dụng (2026-11-12, `docs/formulas/`).

## 3. Tiến độ theo nhóm (`tasks/BACKLOG.md`)

| Nhóm | Mã | ✅ | 🟡 | ⬜ | ⏸ | Việc nổi bật đang chờ |
|---|---|---|---|---|---|---|
| Trang bị | TB | 5 | 4 | 11 | 0 | TB11 hoàng kim môn phái → TB12 Thiên Tứ → TB13 bộ; TB8 chỉ số có tác dụng; TB19 mặt nạ |
| Vật phẩm, tiền, rơi đồ | VT | 2 | 1 | 8 | 1 | VT12 nghiên cứu may mắn, VT7–VT9 rơi đồ (cả tiền), VT5 kho (VT1, VT3 xong) |
| Kỹ năng | KN | 6 | 1 | 8 | 0 | KN12 giới hạn cấp chiêu, KN5 học chiêu bằng điểm, KN1 rà phase 2 |
| Hiệu ứng | HU | 6 | 0 | 1 | 2 | HU7; HU1–HU2 trạng thái có tác dụng (⏸) — HU3–HU6 bóng đổ xong |
| Giao diện | GD | 3 | 2 | 3 | 2 | GD1 F3, GD2 chat, GD4 mobile |
| Gameplay | GP | 3 | 7 | 8 | 1 | GP1–GP2 cấp / tiềm năng; GP4 công thức sát thương (⏸) |
| Event và nhiệm vụ | SK | 0 | 1 | 10 | 0 | SK1 đang nghiên cứu SHXT, cao cấp trước; thiếu script điều phối/điểm/thưởng; chưa có gameplay |
| Hạ tầng | HT | 2 | 1 | 7 | 0 | HT1 đóng gói Desktop / Mobile |
| Hiệu năng tải (cache) | PF | 3 | 1 | 5 | 2 | **Cache còn dở:** PF6 server thật phục vụ asset (⏸ chờ chọn nginx / Caddy / CDN), PF7 Desktop / Mobile (⏸ chờ HT1), PF8 đo + kiểm chứng đủ (sau PF1), PF9 việc nhỏ (CSS chưa `?v=`); PF1 có trace/A/B, chưa overlay/đo tải đầy đủ; PF10viewport/HUD/input đã xong2026-11-15; PF2–PF3/culling chưa làm |
| Map Creator/Manager | MC | 4 | 0 | 0 | 0 | MC1–MC4 xong: editor/NPC/Pen/minimap/Bật Tắt/preview/điểm chuyển; spawn riêng chưa làm |
| Bot + hiệu năng server | BT | 5 | 1 | 5 | 0 | **Phần 1 bot xong** (vòng 35, `/?bots` + `npm run bots -- <kịch bản>`); Phần 2 đo đếm: BT1 số đo → BT9 kịch bản đo → BT5 baseline → BT6 sửa nghẽn |

Người dùng hỏi **"thống kê công việc"**: in bảng trên (đếm lại từ `BACKLOG.md`) + liệt kê mọi mục 🟡 / ⬜ / ⏸ đáng chú ý, **luôn có
phần cache còn dở PF6–PF9** tới khi chúng xong.

## 4. Quyết định đã chốt và đang chờ

Đã chốt (chi tiết trong `AGENTS.md` §6, `tasks/BACKLOG.md`):
- Nền tảng mục tiêu **Web + Desktop app + Mobile**; mọi câu trả lời kỹ thuật phải cân nhắc cả ba (`AGENTS.md` §1).
- Cấu trúc codebase theo `docs/architecture.md` (đã làm, `d8a677b`).
- **TB0**: tool được đọc bảng file rời `settings/item/` (bản mod) khi `data_extract` không có (`AGENTS.md` §7).
- Phạm vi trang bị: **TB11 hoàng kim môn phái + TB12 Thiên Tứ trước, sau đó TB15** các loại khác.
- **TB8**: chỉ số trang bị có tác dụng cho **đồ xanh + đồ hoàng kim môn phái**; Thiên Tứ và loại khác ở TB17 (làm sau).
- **VT7**: đồ rơi tồn tại **60 giây**; **20 giây đầu** chỉ người đánh chết quái + tổ đội được nhặt.
- **VT9**: quyền nhặt / bảng rơi theo **người đánh chết quái**; chia exp vẫn theo sát thương như bản gốc.
- **VT1 thuốc**: đặt lên phím 1–9, uống không độ trễ, bơm theo dải (bình 5000 = 500 mỗi 0,2 giây); có chủ hiệu thuốc; giá agent quyết.
- **VT3 tiền**: làm cả phần tiền lượng, hiển thị theo giao diện gốc.
- Sát thương theo công thức + bùa / hiệu ứng có tác dụng (USER bỏ tạm dừng 2026-11-12); jx-web-main chỉ tham khảo (không lấy tốc độ, hiệu ứng).

- **Chốt 2026-11-12 (chạy bước 4 → 8):** được **commit sau mỗi bước**; **bỏ tạm dừng GP4 / HU1 / HU2** (sát thương theo công thức,
  trạng thái có tác dụng); nhân vật **về cấp 1**, **cấp 10 chọn phái**, kỹ năng hiện đủ khi đạt cấp học; chiêu 90 / 120 / 150 có chiêu
  lên bằng thục luyện, có chiêu cộng điểm được (nghiên cứu lại bản gốc + jx-web-main); **may mắn mặc định 5**; agent tự chọn các điểm
  chưa rõ của công thức nhưng **công thức phải nằm ở module riêng dễ chỉnh / dùng lại**, có tài liệu trong `docs/` và link từ
  `CLAUDE.md`, `AGENTS.md`; chỉ còn **một phiên** làm việc.

Đang chờ người dùng:
0k. **Vòng 34 (đã commit)** — PF4 web làm xong (`docs/performance/05-cache-va-phien-ban.md` §0); **phần cache còn lại = BACKLOG PF6–PF9**. Agent tự chọn, chờ xem:
   bản build **không chép** `public/assets` vào `dist/` (phải phục vụ `/assets` riêng); chưa có file cấu hình server thật — **còn chờ
   chọn nơi phục vụ asset** (nginx / Caddy / CDN, §8.1), `vite preview` đã gửi đúng header để thử; ngân sách mặc định theo tài liệu
   (2 GB máy tính / 500 MB điện thoại); không có thông báo "Có bản cập nhật" (không cần). Desktop / Mobile chờ HT1.
   Cờ bản đồ nhỏ: cờ đỏ + đường vàng, tự mất khi tới nơi / đứng yên 1,2 s / đi xa cờ 320; bấm Bản đồ lớn cũng cắm cờ.
   `gen:manifest` toàn bộ đã chạy trên máy này (303 gói, 297 bản đồ, 14,4 GB, lần đầu 26 phút); máy khác chạy lại một lần
   (bản đồ chưa có trong manifest thì URL không có `?v=`: vẫn chạy, chỉ không được cache lâu). Bot đã làm ở vòng 35 (mục 0i).
0h. **Vòng 32 (đã commit)** — agent tự chọn, chờ xem: chiêu ngoại công kiếm / đao / côn / thương có tư thế Magic → trên ngựa dùng
   `RideCut` (chém xuống) cho cả thương (bảng gốc không ghi, suy luận từ hình); hào quang ở ô tay bật cả trong thành, không tốn nội lực;
   cả 2 ô cùng là hào quang thì ô phải thắng (chỉ 1 hào quang một lúc); click ô hào quang = đánh bằng chiêu tay kia. Chưa thử trình duyệt.
   Phần 2: tư thế đi bộ đao / thương = Attack2, côn = Attack1, kiếm / chùy giữ Magic; hút sinh lực: cộng % chiêu + % đồ, trần 50 %;
   Thổ Địa Phù: vùng → thành do agent chọn (Lưỡng Hồ → Tương Dương, Đông Bắc / Đặc thù → Biện Kinh), không có độ trễ dùng, không có
   phù quay lại chỗ cũ; Nhận đồ xanh miễn phí; phương án ngũ hành dùng luật dòng ẩn suy luận hiện có (`activeHidden`).
   Phần 4: tốc độ ngựa khi cưỡi giờ = 100 % + `fastwalkrun_p` (bỏ hệ số `horseSpeed` cũ nên ngựa chậm hơn trước); chat Thế giới
   1,5 giây / dòng, 120 ký tự, chưa có lọc từ ngữ / chặn người; reaction 6 emoji (agent chọn), lịch sử theo tài khoản = dòng nhận khi
   online (200 / tài khoản, kho chung 2000) — tài khoản offline không thấy dòng nói lúc vắng mặt.
0j. **Vòng 33 (đã commit)** — agent tự chọn, chờ xem: kênh Hệ thống ghi giết quái kèm exp, exp chia cho đồng đội, nhặt đồ / lượng,
   mua / chế tạo / bán, vào bản đồ (thông báo giữa màn hình vẫn giữ); Enter không còn mở ô chat; "online" = số nhân vật (một tài khoản
   2 nhân vật = 2); thanh máu đỏ cả khi Đồ sát; thanh máu của chính mình cũng đỏ khi bật PK.
0i. **Vòng 35 (đã commit) — bot giả lập người chơi** (`docs/bots.md`): tách bot (Phần 1, xong) khỏi đo đếm (Phần 2, chưa làm, chờ
   người dùng bảo bắt đầu). Dùng: `npm run dev` → `/?bots` (mẫu tài khoản, tạo bot, kịch bản) → `npm run bots -- <tên>`. Agent tự chọn,
   chờ xem: bot thấp cấp nhận bộ hoàng kim cần cấp thấp nhất (món chưa đủ cấp để trong túi); ngựa ngẫu nhiên chỉ trong số cưỡi được;
   thanh kỹ năng bot = chiêu tấn công cấp học cao nhất + 2 bùa lợi + 2 bùa hại + hào quang ô phải; bot PK tự về bãi luyện theo cấp rồi
   bật PK, bot tân thủ chỉ đi dạo. Chưa có: bot tự cộng điểm khi lên cấp / mặc đồ nhặt, hành vi tổ đội / chat / ra vào (BT8).
0g. **Hiệu năng tải tài nguyên (PF, 2026-11-13)** — người dùng chọn làm PF1 đo lường, PF2 giới hạn bộ nhớ texture, PF3 tải theo ưu tiên,
   PF4 cache (nhấn mạnh cache). Đã viết hướng dẫn `docs/performance/` (chưa có code). Chờ duyệt để bắt đầu PF1, và chờ chọn: nơi phục vụ
   asset bản build (tự chạy nginx / Caddy hay CDN), bộ đóng gói Desktop / Mobile (đề xuất Tauri 2), ngân sách cache — `05-cache-va-phien-ban.md` §8.
0d. **Vòng 23–26** — agent tự chọn, chờ xem: lệnh bài có sẵn mọi nhân vật (công cụ thử, không theo gốc); bán trong hành trang ở mọi
   nơi; đồ vứt nằm đất 60 s (người vứt nhặt trước); 4 rương mở sẵn; đổi phái được mọi phái hợp giới; bố cục màn chọn nhân vật (gốc không
   có .ini); chưa có nút Xóa nhân vật; màu chữ phe (vàng / xanh lá / tím / trắng); người bị đánh không cần bật PK; chưa có sát khí / tù;
   exp tổ đội: giết 100 % / đồng đội gần 80 % (vòng 27, đồng đội phải ở gần quái); phản đòn = % sát thương nhận, không phản lại lần nữa. Phím G / K / B.
0f. **Vòng 31** — agent tự chọn, chờ xem: Auto đứng ở 60 % tầm chiêu tầm xa, cận chiến áp sát 40 (chỉnh trong cửa sổ Auto); quái xa hơn
   1200 thì đi bộ tới; kẹt 1,5 s / không mất máu 6 s → bỏ con đó 10 s; kẹt 2 lần → bước sang bên 240. `castRange` không vượt quãng đạn bay
   (ảnh hưởng cả bấm tay và quái). Lệnh dev đổi cấp chiêu cần DEV_TOOLS. **Database (HT6)**: agent đã trả lời phương án, chờ người dùng chọn.
   6 chiêu Hoa Sơn ⚠️ trong `docs/skills-audit.md` (phân loại chưa rà). Thiên Vương 150 thử nghiệm giết quái Mạc Cao Quật chậm (~30 s / con).
0e. **Vòng 28–30** — agent tự chọn, chờ xem: bãi luyện công lấy từ file spawn của mình (dữ liệu quái chỉ tới cấp ~109, trên cấp 101 đều
   về Mạc Cao Quật); Auto chưa tự mặc đồ / cưỡi ngựa / sửa đồ, chưa thử trên trình duyệt phần về thành mua thuốc và tự hồi sinh;
   8 món hoàng kim thiếu hình trong `goldequipres.txt` mượn hình món thường cùng loại, cùng cấp (**suy luận**, kiểm bằng dữ liệu 76/76,
   chưa chụp màn hình); khóa Thiên Tứ trong `HIDDEN_LINES` chờ TB12; Càn Khôn Giới Chỉ = dòng 428 bảng mod + bật mọi dòng ẩn (USER).
0c. **Vòng 21–22** — ủy thác / Bạch Câu Hoàn kỹ năng chưa làm. (Giá vật phẩm: USER giao agent tự quyết, không cần chờ duyệt.)
0b. **Vòng 17–19** — đã chốt: 120 cộng điểm, 150 thục luyện như 90, thục luyện 1 giờ. Còn chờ: may mắn 5
   là mức **trung tính** (đang dùng) hay cộng thẳng (dòng hiếm gấp đôi gốc). Bảng rơi: chỉ dùng bảng gốc data_extract (không cần bản mod).
   Các số CHỌN của chiến đấu (trúng 40 %, trần chí mạng 75 %, chậm 1,5 s mặc định / 50 %, PK × 0,5, boss sinh lực × 12…) nằm trong
   `formulas/tuning.ts`, giải thích ở `docs/formulas/`.
0a. **Vòng 14** — agent tự chọn, chờ người dùng xem: (a) danh sách bộ hoàng kim (TB13) sẽ **hiện đủ, món chưa có màu xám** thay vì ẩn;
   (b) Chế tạo là chức năng chơi thật, giá = giá bảng × (1 + số dòng); (c) luật sáng dòng ẩn (mỗi ô kích hoạt tương sinh + hệ nhân vật
   tương sinh = 1 dòng) là **suy luận**; (d) màu chữ tooltip lấy mẫu từ ảnh (`TIP_COLORS`), màu ô theo `随身物品.ini` + mẫu ảnh;
   (e) nhân vật "123123" trong `db.json` có 15 món chưa vừa lưới, đang chờ trong `bagSpill` (dọn hành trang rồi vào lại để nhận).
0. **Bước 3 (vòng 13)** — các lựa chọn agent tự đặt, chờ người dùng xem (giá đã giao agent quyết): giá = giá bảng gốc; tiền khởi đầu 20000 (quà tân thủ gốc);
   bán = 1/4 giá (ghi chép cũ, nguồn đã xóa); hiệu thuốc = `buysell.txt` dòng 53 bỏ giải độc; uống 2 bình liền thì **cả hai cùng bơm**;
   thuốc không chồng ô (bảng gốc); Auto mặc định uống khi Sinh lực < 50 %, Nội lực < 20 %; số tiền hiện dạng số trơn (suy luận từ
   `随身物品.ini`, không có mã engine để xác minh); nút dev +100 vạn lượng.
1. **KN9 Khinh công** đã làm theo cách hiểu "người đang bay **không nhận** sát thương" (bản gốc vẫn nhận) — người dùng xem thử,
   đổi được ở `World.ts` (`hostile`) + `systems/combat.ts` (`applyHit`). Độ cao bay (`JUMP.peak*`) và Khinh công bị chặn trong thành
   (mọi chiêu đều bị chặn ở bản đồ an toàn) chờ người dùng nhận xét.
2. **VT10 may mắn**: chưa quyết; chờ kết quả **VT12** (nghiên cứu may mắn + bảng tiêu chí xếp hạng vật phẩm + số liệu).
3. **Bắt đầu nhóm việc nào** (mục 5).
4. **GP4 / HU1 / HU2**: khi nào bật công thức sát thương và cho trạng thái có tác dụng ("làm sau").
5. **GD5 / GD6**: làm lại giao diện (công nghệ, mobile) và hình 1:1 trên điện thoại — quyết khi làm.
6. Phím **Z** / Auto không cần Bạch Câu Hoàn (agent tự chọn, có thể đổi); xóa `../jx-web-main.zip` (355 MB)? — **không tự xóa**.

## 5. Bước tiếp theo gợi ý (agent đề xuất, người dùng chưa duyệt)

Chỗ đặt code cho từng việc: `docs/architecture.md` §6–§7. Thứ tự:

1. ~~HU3–HU6 bóng đổ + KN9 Khinh công~~ — xong 2026-11-12 (`63c8d49`).
2. ~~TB1–TB4 nền trang bị~~ — xong 2026-11-12 (vòng 12–13). Việc mới tách ra: TB18 hành trang lưới, TB19 mặt nạ biến hình.
3. ~~VT1 thuốc + VT3 tiền (+ phần uống thuốc của GP9 Auto)~~ — xong 2026-11-12 (vòng 12–13).
3b. ~~TB18 hành trang lưới, tooltip SHXT, TB6 bảng + Chế tạo, TB7 dòng ẩn (hiển thị)~~ — xong 2026-11-12 (vòng 14, `ceef178`).
3c. ~~GD1 cửa sổ Trang bị và Thuộc tính~~ — xong phần giao diện (vòng 15, đã commit); số liệu còn "—" chờ GP1–GP3.
4. ~~KN10 tầng chiêu 90 / 150 + KN11 tên chiêu 1084~~ — xong 2026-11-12 (vòng 16).
5. ~~GP1–GP2 cấp, exp, tiềm năng + KN5, KN12, TB5~~ — xong 2026-11-12 (vòng 17).
6. ~~Lõi chiến đấu GP4–GP6, HU1, HU2, GP10 (đường cong)~~ — xong 2026-11-12 (vòng 18).
7. ~~VT12, VT7–VT9 rơi đồ + nhặt, TB8 chỉ số đồ xanh~~ — xong 2026-11-12 (vòng 19).
8. ~~TB11 hoàng kim môn phái, TB13 đủ bộ, TB14 hình mặc~~ — xong 2026-11-12 (vòng 20). Còn: **TB12 Thiên Tứ** (dữ liệu + cường hóa
   +0…+10 + kỹ năng bạch kim; chỉ số Thiên Tứ có tác dụng là TB17 — USER để sau), **TB15** hoàng kim đời sau.
9. Còn lại: nhóm KN, GP, GD, **SK** (bắt đầu bằng SK0 nền event), HT.
10. **PF hiệu năng tải** (người dùng chọn 2026-11-13): PF1 → PF2 → PF3, PF4 song song sau PF1 — theo `docs/performance/README.md`.

## 6. Ghi chú để làm tiếp nhanh

- Tài liệu: `docs/architecture.md` (cấu trúc mã), `docs/combat-formulas.md` (công thức), `docs/equipment-gold-thientu.md` (hoàng kim /
  Thiên Tứ, sinh bằng `cd apps/client && npx tsx tools/doc-gold.ts`), `docs/shadows.md` (bóng đổ), `docs/ui-and-platforms.md`,
  `docs/regenerate-assets.md`; nghiên cứu cơ chế: `jx1-gameplay-research/` (đã xóa) (09 vật phẩm / rơi đồ, 05–07 event).
- Kiểm tra sau khi sửa: `npm run typecheck`; bot: `npx tsx apps/server/src/dev/bots.ts 4 30 http://localhost:2568`.
  Luật phụ thuộc client: lệnh grep trong `docs/architecture.md` §5.
- Tool sinh dữ liệu không nằm trong `typecheck`; kiểm bằng một tsconfig tạm (`include: apps/client/tools/**/*.ts`,
  `allowImportingTsExtensions`, `types: ["node"]`).
- Server + client thử nghiệm (không đụng server của người dùng):
  - `cd apps/server && PORT=2568 DB_PATH=<scratch>/test-db.json SPAWNS_DIR=<scratch>/spawns-copy npx tsx src/index.ts`
  - `cd apps/client && npx vite --port 5174 --strictPort`, mở `http://127.0.0.1:5174/?server=http%3A%2F%2Flocalhost%3A2568`
  - Tắt bằng pid lấy từ `ss -ltnp` (đừng `pkill -f`, sẽ giết luôn shell).
- Chạy thử trên trình duyệt bằng Playwright có sẵn trên máy: `/root/.npm/_npx/9833c18b2d85bc59/node_modules/playwright-core`, Chromium
  `/root/.cache/ms-playwright/chromium-1148/chrome-linux/chrome` (cờ `--use-gl=angle --use-angle=swiftshader --no-proxy-server`).
  Bản dev có `window.__vltk.room()` / `window.__vltk.game()` để đọc trạng thái. Lần tải đầu trên `/mnt` mất 1–3 phút.
  Phím do Phaser xử lý (F, Tab…) có thể trễ khi đang chụp ảnh bằng swiftshader: chờ trạng thái DOM thay vì chờ cố định;
  Tab trong lúc chụp ảnh không mở được Bản đồ lớn ở cả bản cũ lẫn bản mới (chạy riêng thì mở bình thường).
- Build thử không chép 15 GB `public/`: `npx vite build --config <scratch>/vite.build.mjs` với `publicDir: false`, `outDir` trong scratch.
- Proxy công ty chặn GitHub / trang Trung Quốc (407): WebFetch/curl không mở được, chỉ WebSearch dùng được.
- Script nháp (chụp màn trước / sau, chơi thử) nằm trong scratchpad của phiên, sẽ mất; viết lại khi cần (HT8: đưa vào repo).

## 7. Vấn đề đã biết

- Auto chết nhanh trong bầy quái: quái cũng đánh ngẫu nhiên 50–150 mỗi đòn (đã có thuốc tự uống, nhưng chưa có nguồn kiếm tiền ngoài
  nút dev / bán đồ).
- Hành trang lưới: kéo thả chỉ bằng chuột (HTML5 drag), chưa có chạm cho mobile; ô 28 px nhỏ cho ngón tay (GD4 / GD6).
- Tên "Thất Bảo cà sa (Nữ)" nhưng bảng gốc yêu cầu giới tính Nam (dữ liệu gốc, chưa xử lý).
- Tooltip ô thuốc trên phím 1–9 không tự cập nhật số "Còn N" khi đang mở (rê chuột lại là đúng).
- Mô tả kỹ năng chưa cộng điểm từ trang bị / kỹ năng hỗ trợ; `addblockrate` (Hạo Nhiên Chi Khí) chưa rõ nghĩa nên không hiện.
- Tên đạn Hoa Sơn trong `missiles.gen.ts` lỗi mã; `gen:skills` thiếu 6 file hình gốc (`born01`, `BZ_棰`, `mag_npc_短毛`,
  `mag_tr_09_偷天换日`, `kl_17/18_魔法施放`).
- Bản đồ 356 Trường đấu (1) và 357 Đơn đấu Bình nguyên hỏng từ dữ liệu gốc.
- Đường Môn (bẫy) quá mạnh; chiêu hút máu / nguyền chưa có tác dụng.
- Server chưa kiểm tra người chơi đứng gần NPC khi mua đồ (chỉ kiểm tra "trong thành"); dữ liệu NPC đã ở shared nên làm được.
- Bảng mod: 6 món Thiên Tứ trùng tên món hoàng kim nhưng khác ô; ~320 món hoàng kim tên tiếng Trung chưa dịch.

## Cài đặt máy macOS — 2026-11-13 (đã sinh asset)

- Bản project hiện tại không có `.git`, không đối chiếu được commit cũ; không commit/push.
- Đã `npm install`, tạo `apps/server/.env` từ mẫu nếu chưa có.
- Client gốc: `/Users/hudy/ws/volam-shxt/Client_VLTK_SHXT`; truyền qua `JX_CLIENT` khi gen (trỏ tới cha của `data/`).
- Đã thêm `tools/jxpak/from-volam.py` + README: tái dùng hash/NRV2B từ `volam-shxt/scripts/unpack_pak.py`, hỗ trợ cờ 1/32, SPR nén frame cờ 17, thứ tự package.ini, manifest 10 cột và tên tương đối WAV/NPC. Không sửa nguồn client.
- Đã tạo `data_extract`: 28 gói, 155.655 ID bản thắng; 155.654 giải nén đúng kích thước, 11.120 ID có tên. Một entry nguồn lỗi `ui:8420d4fe` (七剑光环.spr), payload 32 byte zero dù cờ SPR. Báo trong extraction-report.json; tool trả mã 1 để không che lỗi.
- Cả sáu lệnh gen đã thành công: assets, skills, maps (37 Biện Kinh + 140 Dược Vương Cốc), ui, sounds, gold. Chưa gen toàn bộ ~300 bản đồ.
- Kết quả: 9.439 sprite sheet (~438 MB), 1.383 vật phẩm, 54 ngựa, 1.193 quái (63 nhóm hình theo spawn); 238 hiệu ứng kỹ năng, giao diện + 11 con trỏ; 295 âm thanh + 30 nhạc; 140 món hoàng kim. Các generator tự cập nhật manifest.
- Cảnh báo thiếu đúng số đã ghi trong docs: 4.726 tham chiếu hình, 5 hình kỹ năng, 121 âm thanh/nhạc (nguồn không có). Entry UI lỗi không cản sáu lệnh gen.
- Đã kiểm tra kích thước file trong manifest, thứ tự bản thắng, JSON hai bản đồ; xem ảnh thumb Biện Kinh.

Kiểm chứng cuối (2026-11-13): `npm run typecheck` và `npm run build` đều thành công. Build có cảnh báo chunk lớn hiện có. Chưa kiểm thử gameplay trong trình duyệt.

## Khởi động game trên macOS — 2026-11-13

- Người dùng yêu cầu cài package và thử khởi động game: `npm install` thành công (up to date).
- Đã thử trên cổng riêng 2568/5174, DB riêng `/tmp/jx-game-smoke/db.json`: trình duyệt đăng ký tài khoản thử, tạo KiemThuMac, vào Biện Kinh; thấy bản đồ, nhân vật, NPC và HUD hiển thị. Không ghi tài khoản thử vào DB chính.
- Đã khởi động bản chính bằng `npm run dev`: client http://localhost:5173 và Colyseus ws://localhost:2567, cả hai HTTP 200. Giữ tiến trình chạy để người dùng dùng; tab trình duyệt ở màn đăng nhập.
- Đã tắt hai tiến trình server/client thử nghiệm sau khi kiểm tra. Ảnh kiểm tra ở `/tmp/jx-game-smoke/game-running.jpg`.

## Điều tra bảng thuộc tính trang bị — 2026-11-13

- Repo hiện có commit `03158ba initial commit`, khác ghi chú cũ chưa có .git. Không có chỉ mục GitNexus/runner ở repo; đã lần trực tiếp mã và kiểm chứng qua WebSocket thật.
- Chưa sửa code gameplay. Nguyên nhân đã xác nhận: equipItem/unequipItem → applyEquipment → refreshStats tính lại sim.stats/sim.combat; nhưng inventoryOp trong MapRoom chỉ sendInventory (inventory + skills), không sendStats. Client progress.get() giữ snapshot cũ; render lại cũng đọc dữ liệu cũ. onJoin có sendStats nên reload/vào lại mới đúng.
- Tái hiện trên server riêng :2568, DB `/tmp/jx-game-smoke/equipment-db.json`, không đụng dữ liệu game chính: trước mặc vũ khí lực tay 8/9; sau mặc nhận inventory + skills, 0 stats, vẫn 8/9; reconnect nhận stats và lực tay 11/14.
- Hướng sửa đề xuất (chưa triển khai): gửi StatsMsg mới sau mặc/tháo trang bị thành công, dùng dữ liệu server đã tính; không chỉ ép render UI. Cần kiểm tra cả mặc/tháo, đổi món và các chỉ số kháng/tốc độ/lực tay.
- Đã tắt server thử :2568. Bản chính :2567/:5173 được giữ nguyên.

## Sửa đồng bộ thuộc tính trang bị — 2026-11-13

- Người dùng đã duyệt sửa. `MapRoom.inventoryOp` giữ tham chiếu stats trước thao tác, gửi S2C.stats nếu thao tác thành công đã tính lại stats. Bao phủ mặc/tháo/đổi đồ và dùng bí kíp có tính lại stats; thao tác hành trang không ảnh hưởng stats không gửi thừa. `refreshStats` hiện luôn tạo đối tượng stats mới.
- Đã kiểm tra qua WebSocket thật trên :2568 và DB riêng: mặc vũ khí, đổi sang món có chỉ số khác, tháo, mặc lại đều nhận đúng 1 stats mới; lực tay/tốc độ đánh cập nhật ngay; snapshot stats/combat bằng sau reconnect. Mặc ô trống thất bại và chuyển đồ trong túi không gửi stats thừa.
- `npm run typecheck` và `git diff --check` thành công. Không đổi công thức hoặc giao diện, cơ chế thông điệp dùng chung Web/Desktop/Mobile.
- Đã tắt server thử :2568. Server chính :2567 được watcher tự khởi động lại với code mới; client :5173 vẫn chạy. Phiên cũ bị ngắt khi server khởi động lại có thể cần vào game lại một lần.
- Không commit/push. Commit gốc vẫn `03158ba`. Script kiểm tra tạm: `/tmp/jx-game-smoke/verified-equipment-stats.mts` (chạy từ gốc repo để resolve package, xem bản sao cũ để tái hiện trước sửa).

## Kiểm tra chỉ số từ buff/hào quang — 2026-11-13

- Chỉ điều tra theo yêu cầu, chưa sửa thêm gameplay; giữ thay đổi trang bị đã được duyệt ở MapRoom.ts. Repo `03158ba`, không có chỉ mục GitNexus; kiểm trực tiếp nguồn và chạy thực tế.
- Luồng addState/removeState/expireStates → statesChanged → refreshStats + hooks.progress → S2C.stats → client progress.watch → renderStats đã đầy đủ.
- WebSocket thật, cổng thử :2568, DB riêng `/tmp/jx-game-smoke/buff-network-db.json`: Tĩnh Tâm Quyết 33 chính xác 370→658, nhận 1 stats; Lưu Thủy 86 +66% fastwalkrun_p, nhận stats; đổi sang Phổ Độ Chúng Sinh 332 kháng vật công 0→40 và các kháng khác thay đổi, tắt về baseline, không reconnect.
- Mô phỏng World/SkillEngine thật với đồng hồ điều khiển: buff áp dụng/làm mới cấp/đến hạn; từng thuộc tính hết hạn trước state; aura lên bản thân/đồng minh/rời phạm vi/đổi/tắt; Bế Nguyệt Phất Trần 712 cùng các aura kèm theo — đều phát progress với đúng snapshot. Aura kèm theo/đồng minh có thể lưu tới 2,5s do AURA_STATE_MS (hạn gốc), không phải UI kẹt.
- Phát hiện lỗi mới: clearStates(sim) dùng khi chết/hồi sinh chỉ refreshStats mà không hooks.progress. Tái hiện buff 33: trước chết client AR=360; chết server AR=72, 0 progress; revive vẫn 0 progress, client AR còn 360. Khi không có sự kiện stats khác, bảng giữ số cũ. Chưa sửa vì yêu cầu chỉ kiểm tra. Hướng xử lý: đồng bộ stats sau clear trạng thái trong vòng đời chết/hồi sinh, gửi sau khi các cập nhật liên quan đã hoàn tất.
- Phạm vi: kiểm các đường đồng bộ và chiêu đại diện, chưa rà từng chiêu 11 phái. Kỹ năng chỉ hồi máu không tự tăng các chỉ số tấn công/kháng; Sinh lực hiện tại đi qua schema actor.
- Đã tắt server thử, không thay đổi DB/bản chạy chính. Script kiểm tra ở `/tmp/jx-game-smoke/check-buff-{stats,network}.mts`, đưa về gốc repo khi chạy để resolve package.

## Chốt commit — 2026-11-13

- Người dùng yêu cầu commit code hiện tại. Gồm bản sửa MapRoom.ts và cập nhật CURRENT/BACKLOG/HISTORY về điều tra trang bị, kết quả kiểm tra buff/hào quang.
- Kiểm chứng đã hoàn tất: WebSocket thật mặc/đổi/tháo/mặc lại cập nhật ngay, thao tác túi không gửi thừa stats; typecheck thành công. `git diff --check` sạch trước commit.
- Commit: `fix(server): sync recalculated stats after inventory changes` (hash xem `git log -1`). Không push.
- Việc chờ tiếp: lỗi đồng bộ chỉ số khi mất buff do chết/hồi sinh, chưa được yêu cầu sửa.

## Sửa buff chết/hồi sinh và điều tra bản đồ — 2026-11-13

- Người dùng đã duyệt sửa lỗi buff chết/hồi sinh, sau đó yêu cầu điều tra vì sao chỉ có 2 bản đồ.
- Đã thêm hooks.progress cho người chơi ở cuối kill (sau clearStates, tháo cưỡi và tính lại stats), và cuối revive (sau clearStates/clearEffects/syncVitals). Gửi snapshot hoàn chỉnh, không gửi sớm trước khi bỏ bonus ngựa. Không đổi công thức hoặc giao thức; client Web/Desktop/Mobile nhận cùng StatsMsg.
- Test tái hiện trước sửa thất bại do 0 progress khi chết; sau sửa pass các trường hợp buff chết/hồi sinh, chết khi cưỡi ngựa, aura chết/hồi sinh, không có trạng thái. Kiểm tra các luồng buff/làm mới/hết hạn/aura/đồng minh/712 trước đó vẫn pass. `npm run typecheck` và `git diff --check` đạt. Script tạm ở `/tmp/jx-game-smoke/check-buff-lifecycle.mts` (đưa về gốc repo khi chạy).
- Đã xác minh từ bảng gốc qua JX_CLIENT: maplist.ini có 977 mục ID, sau loại đường dẫn trùng và kiểm tra .wor còn 299 bản đồ phân biệt. Trên máy chỉ có 2 thư mục bản đồ kèm nav.json: 37, 140. Có 297 bản đồ nguồn chưa sinh (chưa bảo đảm tất cả render được; docs ghi 356/357 hỏng).
- Nguyên nhân: quy trình cài đặt đã chạy gen:maps -- 37 140 theo bước tối thiểu. gen-maps.writeCatalog dựng catalog.gen.ts từ các thư mục có nav.json; MAPS dựng từ catalog, TravelWindow liệt kê Object.values(MAPS). Không phải cửa sổ đang lọc mất bản đồ. Không được thêm tay catalog vì thiếu ảnh/lưới đi lại.
- Muốn sinh phần còn thiếu: `JX_CLIENT=/Users/hudy/ws/volam-shxt/Client_VLTK_SHXT npm run gen:maps -w @vltk/client -- --skip-existing`. Docs ước lượng toàn bộ khoảng 15–16GB, vài giờ. Chưa chạy vì người dùng chỉ yêu cầu điều tra.
- Chưa commit/push thay đổi mới; commit cuối c65b55d. Không đụng dữ liệu tài khoản thật để thử.

## Ảnh động màn chọn / tạo nhân vật — 2026-11-13

- Theo yêu cầu người dùng: thay paper-doll nhỏ ở cả hai màn bằng ảnh động lớn gốc. Đã khôi phục tên theo hash: `角色_{hệ}_{giới}_0.spr`, 10 tổ hợp. Bộ này theo hệ/giới, không theo từng phái; màn chọn dùng hệ của phái, màn tạo dùng hệ đang chọn.
- `tools/gen-login-figures.ts` được gọi trong `gen:ui`: sinh WebP lossless + `art/login-figures.gen.ts`, cập nhật manifest core. Đã chạy toàn bộ `gen:ui` thành công với JX_CLIENT hiện tại.
- Kiểm chứng: typecheck/build đạt (cảnh báo chunk lớn có sẵn); Playwright kiểm tra 10 ảnh tải được, frame thay đổi, không pageerror; xem màn chọn 3 nhân vật và tạo mới ở desktop + viewport 390×844. Sửa căn giữa grid để màn nhỏ không cắt bên phải. Chưa thử wrapper Desktop/Mobile thật; cùng DOM/CSS và assetUrl dùng chung.
- Preview: `/tmp/jx-character-preview/select-updated.png`, `create-updated.png`, `create-mobile.png`. Không sửa DB thật. Không commit/push; commit nền hiện tại `c65b55d`. Giữ nguyên các thay đổi server và nhật ký từ công việc khác đang có sẵn.

## Danh sách đề xuất Phượng Tường + 40 bãi — 2026-11-13

- Người dùng muốn xem danh sách, cần Phượng Tường và 40 bãi luyện công cấp 10–200. Chưa chạy gen thêm.
- Đã xác minh bảng maplist.ini gốc: Phượng Tường ID 1 (City). Trong 299 bản đồ phân biệt chỉ 21 Field (nhãn UI Luyện công), 42 Cave. Đề xuất 40 bãi = 21 Field + 19 Cave; tên từ bảng gốc, cấp quái thực tế từ spawn project (ước lượng của tool cũ, không phải cấp chính thức client).
- Danh sách 40 ID đề xuất, theo cấp hiện tại: 2,3,19,4,43,70,167,5,22,24,92,21,56,41,14,74,90,195,23,6,26,27,179,193,68,122,38,28,7,39,50,40,224,336,93,319,342,320,340,341. Phượng Tường 1 thêm riêng, không tính trong 40.
- Cấp quái hiện có trong toàn bộ spawn của 299 map cao nhất 111; danh sách 40 hiện trải 19–111. Muốn phủ 10–200 cần người dùng duyệt phân bổ lại cấp quái thay vì chỉ sinh ảnh/nav.
- Đã gửi câu hỏi lựa chọn: dùng cả hang động + chia lại cấp 10–200, hoặc giữ cấp quái hiện có và chỉ gen thêm. Đang chờ câu trả lời; không tự sửa số liệu.
- Quan sát git status có thêm thay đổi UI chọn/tạo nhân vật và tool hình đăng nhập từ công việc khác; không chỉnh/commit các file đó.

## Đang triển khai 41 bản đồ — 2026-11-13

- Người dùng đã chọn 40 bãi gồm cả hang động, phân bổ cấp quái 10–200. Đã bắt đầu gen Phượng Tường (1) + 40 ID đề xuất, giữ 37/140. Log `/tmp/jx-maps-41.log`; gen:maps có --skip-existing để chạy tiếp khi ngắt. Chưa hoàn tất.
- Đã thêm bảng cấp 20 mốc (10–19, 20–29, …, 190–199, 200), mỗi mốc hai bãi tại packages/shared/src/maps/training-levels.ts; gen-spawns ưu tiên bảng và chặn mức quái trong band, có khu quái đúng cấp đầu mốc để Auto chọn đúng cấp.
- Tài liệu danh sách + lệnh tái sinh: docs/training-maps.md. Sau gen:maps: chạy gen:spawns chỉ 40 ID, gen:skills, gen:assets; kiểm tra 43 catalog, nav/spawn, cấp10–200, Auto, typecheck/build và trình duyệt trên cổng thử.
- Không commit/push, không sửa thay đổi UI màn nhân vật của công việc khác.

## Sửa nhịp và hoạt cảnh khi chọn nhân vật — 2026-11-13

- Người dùng báo giật, yêu cầu chưa chọn idle tối màu, click phát động tác gốc. Nguyên nhân xác minh: nhiều SPR idle/action ghi interval=1; code trước dùng 1 ms trực tiếp, một số khác 250 ms.
- gen-login-figures sinh cả hậu tố 0 idle + 1 action (20 sheet); chung crop, anchor và tỷ lệ theo vùng idle để giữ vị trí/kích thước khi đổi động tác. Interval action nguồn 50/80/100/120 ms được giữ; giá trị 1 dùng 80 ms (chọn cho UI, chưa xác minh engine gốc).
- figure.ts: idle tĩnh, action một lần khi click/tap/chọn mũi tên, trở lại idle; bấm lại phát lại, đổi nhân vật hủy action cũ, preload/decode trước khi chạy và dùng requestAnimationFrame theo thời gian. Áp dụng màn chọn và tạo mới; không đổi hình trong thế giới.
- Kiểm chứng: generator chạy thành công; Playwright kiểm tra 10 biến thể, idle tĩnh, click chạy action, hoàn tất về idle, click lại phát từ đầu và hủy action khi đổi chọn; không pageerror. Typecheck/build và diff --check đạt, cảnh báo chunk lớn hiện có. Chưa kiểm thử wrapper native thật.
- Không commit/push. Các thay đổi map/server khác đang có sẵn được giữ nguyên. Script kiểm tra tạm `/tmp/jx-character-preview/check-actions.cjs`.

## Hoàn tất Phượng Tường + 40 bãi — 2026-11-13

- Đã triển khai theo lựa chọn người dùng: 41 bản đồ mới, giữ 37/140, catalog tổng 43. Tất cả gen:maps thành công, không có FAILED. Manifest cache được các tool cập nhật.
- Đã thêm `packages/shared/src/maps/training-levels.ts`: 20 mốc, hai bãi mỗi mốc; 10–19 tới 190–199 và 200. gen-spawns ưu tiên bảng, clamp cấp quái trong band, khu đầu đúng cấp đầu mốc cho Auto; giữ nguyên bảo vệ auto:false. Đã kiểm tra cả 40 file được chọn là auto, không có file chỉnh tay bị ghi đè. Các spawn ngoài danh sách không thay đổi.
- Đã chạy gen:spawns (40 written), gen:skills và gen:assets (ảnh/hiệu ứng hiện có đủ, không cần encode mới). Không thay công thức chỉ số/exp/damage, cấp quái áp dụng công thức hiện có. Tên/hình gốc, cấp quái là cấu hình riêng theo USER.
- Kiểm tra tất cả 40 file spawn: monster ID hợp lệ, cấp đầu đúng band, không vượt band/200, trung tâm zone + điểm vào trên vùng đi lại. Auto chọn đúng mốc ở mọi cấp10–200. Lưu ý Trúc Tơ tầng3 (28) có 2 zone do hình dạng/lưới nhỏ; vẫn có đủ3 lựa chọn monster/cấp để vào danh sách Auto.
- Trình duyệt thật trên server thử :2568 / :5174 và DB riêng: Xa phu hiển thị43, chuyển tới Phượng Tường/Hoa Sơn/Mạc Cao Quật, hình và minimap tải được. WebSocket phòng thật: Hoa Sơn142 quái cấp10–19, Mạc Cao Quật153 quái cấp200, Mạc Bắc Thảo Nguyên154 quái cấp200.
- `npm run typecheck`, `npm run build`, kiểm tra tsc riêng gen-spawns và `git diff --check` đạt. Build chỉ có cảnh báo chunk lớn có sẵn. Chưa kiểm chứng wrapper Desktop/Mobile thực tế; metadata/giao thức/tài nguyên dùng chung.
- Đã chạy lại --catalog sau khi hoàn tất spawn để watcher nạp đủ dữ liệu. Tắt hai tiến trình thử; bản chính :2567/:5173 giữ chạy. Không chỉnh DB thật.
- Danh sách20 mốc +40bãi và lệnh sinh lại: docs/training-maps.md. Ảnh: `/tmp/jx-map-smoke/phuong-tuong.jpg`, `list-43.jpg`; script kiểm tra tạm cùng thư mục (đưa về gốc repo khi chạy).
- Không commit/push. Giữ nguyên thay đổi UI màn nhân vật của công việc khác đang có sẵn.

## Commit giao diện chọn / tạo nhân vật — 2026-11-13

- Người dùng yêu cầu commit: ảnh động gốc, sửa nhịp, idle tối màu và phát hoạt cảnh khi chọn. Commit `fix(client): use original character selection animations` (hash xem git log -1). Không push.
- Kiểm chứng trước commit: typecheck/build và Playwright 10 tổ hợp + phát lại/hủy/về idle đạt; diff --check sạch. Các thay đổi bản đồ/server từ công việc khác không nằm trong commit này.

## Điều tra bộ lọc Thành thị — 2026-11-13

- Người dùng báo bấm Thành thị chỉ thấy Biện Kinh, thắc mắc thiếu Phượng Tường. Chưa sửa gameplay/UI.
- Dữ liệu hiện tại: Phượng Tường1 type City → Thành thị; Biện Kinh37 type Capital → Kinh thành. travel.ts lọc chính xác nhãn MAP_TYPE_NAMES, nên hiện hai tab riêng, mỗi tab có một thành.
- Bấm thử trình duyệt trên :5174/:2568, DB thử riêng: tiêu đề43; Thành thị chỉ hiện Phượng Tường; Kinh thành chỉ hiện Biện Kinh. Không tái hiện mô tả người dùng trên bản hiện tại. Ảnh `/tmp/jx-map-smoke/filter-city.jpg`.
- Tab IAB localhost:5173 đang ở màn đăng nhập khi kiểm tra, không tương tác tài khoản thật. Vite :5173 đang phục vụ module shared trực tiếp từ repo, không thấy dấu hiệu prebundle shared cũ; chưa xác minh tab/trình duyệt người dùng đang xem có giữ bản cũ hay không.
- Đã hỏi người dùng tiêu đề Xa phu là43 hay2 để phân biệt dữ liệu cũ; chưa kết luận do cache. Nếu muốn cảhai thành cùng một tab cần gộp City/Capital trong bộ lọc, hiện chưa được yêu cầu đổi cách phân loại.
- Đã tắt hai tiến trình thử, giữ bản chính và các thay đổi đang có. Commit hiện tại1241445 từ công việc UI nhân vật; chưa commit phần map/server.

## Gộp Thành thị và sửa thẻ bản đồ ít mục — 2026-11-13

- Người dùng yêu cầu gộp Kinh thành/Thành thị và sửa thẻ bị kéo cao như ảnh chụp.
- Đổi nhãn Capital sang Thành thị trong MAP_TYPE_NAMES; City vẫn Thành thị. travel.ts vốn lọc/khử trùng theo nhãn, nên có đúng một tab Thành thị và hiện Biện Kinh + Phượng Tường. Không đổi type gốc, luật an toàn, catalog hay tài nguyên.
- travel.css: align-content:start cho danh sách và thẻ, align-items:start cho danh sách, tránh grid giãn hàng và dàn nội dung khi còn1–2mục. Giữ chiều rộng auto-fill và cuộn nhiều bản đồ.
- Kiểm tra trình duyệt trên cổng thử/DB riêng: Tất cả43; Thành thị2 đúng tên; tìm Phượng Tường còn1; không khớp0; thẻ cao151.9px ở cả1 và2 kết quả, không còn giãn theo list469.5px; danh sách43 vẫn cuộn (scrollHeight1458>clientHeight470). Viewport390×844: hai thẻ nằm gọn trong khung, không tràn ngang; đã reset viewport sau thử. Chưa kiểm wrapper native Desktop/Mobile thực tế, cùng DOM/CSS.
- npm run typecheck và git diff --check đạt. Ảnh `/tmp/jx-map-smoke/cities-merged-desktop.jpg`, `cities-merged-mobile.jpg`.
- Đã tắt server/client thử :2568/:5174, giữ bản chính; không sửa DB thật, không commit/push. Commit nền1241445, các thay đổi map/server chưa commit vẫn giữ nguyên.

## Xa phu hiển thị cấp quái — 2026-11-13

- Người dùng yêu cầu thay mô tả loại map/PK bằng cấp quái và sắp theo cấp để so với cấp nhân vật.
- Chuyển bảng40bãi từ tools/data/training-maps.ts sang shared/src/maps/training-levels.ts, xuất mapLevelBand dùng chung UI + gen-spawns, tránh import tool vào client và tránh sao chép bảng cấp. Dược Vương Cốc giữ band3–7 theo spawn hiện có; hai thành ghi Thành thị · An toàn.
- TravelWindow sắp thành an toàn đầu, các bãi theo min/max tăng dần, tên làm tiêu chí phụ. Mô tả Quái cấp X–Y, đỏ + Vượt cấp của bạn khi min lớn hơn cấp nhân vật; giữ Đang ở đây. Đọc lại cấp khi mở và theo dõi thay đổi cấp để làm mới khi đang mở; không chặn đi tới bãi khó.
- Kiểm tra trình duyệt thật DB riêng :2568/:5174: đủ43 mục đúng thứ tự3–7 tới200, nhân vật1 các bãi đỏ; dùng nút dev lên11, mở lại thì3–7/10–19 không đỏ,20–29 trở lên vẫn cảnh báo. Ảnh `/tmp/jx-map-smoke/map-levels.jpg`.
- npm run typecheck, tsc riêng gen-spawns sau di chuyển bảng, git diff --check đều đạt. Cùng DOM/CSS/metadata cho3nền tảng; không kiểm wrapper native. Đã tắt server thử, không sửa DB thật. Không commit/push.

## Chốt commit bản đồ và Xa phu — 2026-11-13

- Người dùng yêu cầu commit toàn bộ trạng thái hiện tại của công việc này. Commit `feat: add leveled training maps and improve travel picker` (hash xem git log -1).
- Bao gồm43 bản đồ trong catalog,40 file spawn cấp10–200 và bảng cấp dùng chung/tool gen; giao diện Xa phu gộp Thành thị, CSS thẻ ít mục, sắp theo cấp và cảnh báo vượt cấp; bản sửa đồng bộ buff khi chết/hồi sinh; tài liệu và tiến độ liên quan.
- Asset sinh không đưa vào git, cần tái sinh theo docs/training-maps.md trên máy khác. Các kiểm chứng typecheck, tsc tool và trình duyệt/World/WebSocket đã ghi ở các mục trên; git diff --check sạch trước commit. Không push.

## Tra cứu Tống Kim — 2026-11-13

Đã xác minh maplist.ini gốc: ID44 Chiến trường Tống Kim (Battlefield), có file .wor trong data_extract; ID323/324/325 điểm báo danh sơ/trung/cao dùng chung hình bản đồ. Chưa gen các map này, chưa có trong43map hiện tại. Gameplay Tống Kim vẫn chưa triển khai (BACKLOG SK1). Chỉ tra cứu, không gen/sửa code. Commit nền21bbcb5.

## Chỉnh giao diện bảng Kỹ năng võ công — 2026-11-13

- Theo yêu cầu người dùng: chuyển cột kỹ năng `Khác` từ cuối phải sang đầu bên trái với nhãn `0`; các cột mốc cấp bỏ chữ `Cấp `, chỉ hiển thị `10`, `20`, `30`, `40`, `50`, `60`, `90`, `120`, `150`.
- Kỹ năng cột `0` (`s.pack === 'common'`: Khinh công, Vũ Lộ Xuân Phong, Kiếp Phú Tế Bần, Công kích vật lý) tự động học và dùng được ngay mà không cần cộng điểm kỹ năng (`learning.ts`, `SkillEngine.ts`, `progress.ts`, `skillbar.ts`, `skills.ts`).
- Độ rộng mỗi cột kỹ năng (`.sk-col`, `.sk-col-head`) rộng đúng `40px` bằng độ rộng ô icon skill (`.sk-cell`).
- Tách phần chân `.sk-foot` thành hàng riêng bên dưới `.sk-ico` (`36×36`), không đè lên icon skill: bên trái là số cấp (`.lv`), bên phải là nút `.sk-add` màu đỏ đô (`#781217`), dấu `+` màu vàng (`var(--gold)`), bấm cộng 1 điểm kỹ năng (`raiseSkill`).
- Đổi màu cấp cộng thêm từ trang bị (`.boosted`) sang xanh dương sáng (`#66e6ff`) dễ nhìn trên nền tối.
- Kiểm chứng: `npm run typecheck` và `git diff --check` đạt. Đã commit `feat(skills): restyle skill window layout and auto-learn common skills` (hash xem `git log -1`), không push.

## Review tài liệu Tống Kim — 2026-11-14

- Người dùng yêu cầu điều tra/review `docs/tong-kim-battlefield.md`, chưa yêu cầu triển khai hoặc sửa thiết kế. Đã đối chiếu tài liệu với mã hiện tại, nguồn volamidle được dẫn và bảng loose `Client_VLTK_SHXT/settings/item/004/magicscript.txt` (nguồn mod, không đồng nhất với PAK gốc).
- Commit hiện tại `bb9ae2e`; có nhiều thay đổi gameplay/quái/drop/map chưa commit từ công việc khác, giữ nguyên.
- Phát hiện: BACKLOG ghi 18 Hoàn nhưng danh mục đủ 26 = 20 Hoàn + 3 hiệu lệnh + 3 bẫy; nhiều dẫn chiếu dòng magicscript sai (Chiến Cổ thực tế dòng158, Kháng Đơn Chi Giác216; các dẫn chiếu bẫy cần phân biệt bao sự kiện với món dùng trực tiếp); đường dẫn formulas/stats.ts không tồn tại (hiện có character.ts/combat.ts).
- Cần bổ sung trước triển khai: vòng đời/trận độc lập theo phân tầng; lịch mở, giới hạn và cân bằng phe; quyền vào/ra mọi đường chuyển map + Auto/respawn/token; tách score/rank/tk_merit, cấp/trừ điểm một lần và lưu bền; cấu hình spawn/AI/NPC theo tầng và tọa độ nav; thứ tự công thức và buff khi chết/rời/reconnect; stack Item + giao dịch nguyên tử; tiêu chí nghiệm thu Web/Desktop/Mobile. Luật drop120s/chỉ killer khác quyết định chung60s/killer+tổ đội phải ghi rõ ngoại lệ/chờ duyệt.
- Chưa sửa tài liệu thiết kế/code, không commit/push; chỉ ghi điểm dừng theo quy ước tasks. Các đề xuất review chưa là quyết định USER.

## Tống Kim chuyển chuẩn VLTK-SHXT — 2026-11-14

- USER: lấy cơ chế SHXT làm chuẩn, ngoại lệ lịch mở tùy lúc; tối đa1trận/tầng trên toàn server; chỉ cao cấp trước, sơ/trung cùng cơ chế/bộ lọc cấp để sau; bắt buộc điểm báo danh và sảnh chờ. Chưa yêu cầu code gameplay.
- Đã viết lại `docs/tong-kim-battlefield.md`, lập sổ nguồn PAK `docs/research/tong-kim-shxt-sources.md`, giữ thiết kế volamidle cũ ở `docs/research/tong-kim-volamidle-legacy.md` (không áp dụng). Cập nhật AGENTS và SK1 sang nghiên cứu một phần.
- Xác minh PAK: cấp40–59/60–89/từ90; map báo danh323/324/325; Giới Kiều384/385/386 theo tầng, Bình nguyên326/327/328. Map44 chưa đủ liên kết để coi là cao cấp SHXT. Tuyến bắt buộc báo danh→sảnh chờ→Hậu doanh→Đại doanh→chiến đấu; vị trí NPC và chi tiết sảnh chờ còn thiếu. Đề xuất325+328 chưa phải USER chốt địa hình.
- Có18Hoàn178–195, thêm Ngoại Độc; Binh Sĩ Hiệu Phù triệu hồi2lính; lệnh bẫy393–397 dùng skill gốc và50lượt; skill661 máu/kháng theo cấp trạng thái. Bỏ mặc địnhvolamidle20phút/hồi sinh tăng dần/26món/nhân buff0–20%; thiếu nguồn cho điều phối, điểm/thưởng và thời lượng.
- Đã tra tên và hash PAK nhưng chưa thấy battlehead/battleinfo và các tên điều phối thử; không kết luận đã đủ luật server. Nguồn chính thức web khác năm/nhánh chỉ ghi tham chiếu. Không dùng dữ liệu Miễn Phí/CTC tự thay SHXT.
- Tool gen-maps hiện khử trùng .wor theoIDđầu, cần hỗ trợ maplogic325/328 dùng chungảnh323/326 khi triển khai; chưa chạygen/sửaasset.
- Commit hiện tại460930c (khác ghi chúreviewtrướcbb9ae2e). Giữ nguyên thay đổi nghiên cứu tốc độ/KN14 đang có từ công việc khác. Chỉ thay tài liệu/tracking, không code/gameplay/clientgốc, không commit/push. Kiểm tra liên kết nội bộ và diff --check trước kết thúc.

## Đề xuất gameplay Tống Kim đủ vòng chơi — 2026-11-14

- USER cho phép tự thiết kế phần thiếu nguồn, rồi người dùng duyệt trước triển khai. Mục tiêu: PK, danh hiệu, dùng vật phẩm, Nguyên soái nhiều kỹ năng mạnh. Không tự viết code trong lượt này.
- Đã tạo `docs/tong-kim-gameplay-proposal.md`, cập nhật tài liệu chính/AGENTS/SK1 để phân biệt DATA và CHỌN; thiếu script SHXT không còn là chặn thiết kế. Đề xuất chưa phải phê duyệt thực hiện.
- Phương án: Bảo vệ Nguyên Soái; map325 có báo danh/sảnh chờ, map328 chiến đấu; từ90; 32người/phe, chênh tối đa2 khi nhận người mới; phí3000lượng. Báo danh10phút + chuẩn bị1phút + đánh60phút + kết thúc2phút, soái xuất hiện phút30; giờ mở tùy đặt.
- Quân trạng/assist/điểm phe/tích lũy tách riêng; quân hàm0/1000/3000/6000/10000, +20–60%HP và0–20điểm kháng theo ánh xạCHỌN skill661. Hồi sinh10giây, bảo vệ5giây; giữ điểm và buffQuânNhu còn hạn. Thắng ưu tiên soái còn sống rồi điểmphe/PK/hòa, không kết thúc ngay khi soái chết.
- 27món chiến đấu=18Hoàn+3hiệu lệnh+HiệuPhù+5lệnh bẫy; thêm ChiêuThư thành28định nghĩa. Có giá/nguồn nhận, điểm khởi đầu1000mộtlần/nhânvật, giới hạn stack/charges/summon/trap, luật tương tác/tiêu hao và thưởng cuối trận rõ. Các nhóm đồ phụ/Cờ/đổiEXP/tuần để sau.
- Hai soáiHP6triệu,6nhómchiêu,3phase, tầm giữdoanh/cảnhbáo/AI và tiêu chí cân bằng đội6–10người150hạ3–5phút. Đây là chỉ số ban đầu phải đo khi làm, không khẳng định đã chạy cân bằng. Registry hiện có357/359/361/362/375 và5skillbẫy, thiếu491/492/510/661/433; phải bổ sung qua generator/pack, không sửagen.ts.
- Commit nền460930c lúc kiểm tra. Có thay đổi GP6/hoạtảnh di chuyển đồng thời từ công việc khác; giữ nguyên. Chỉ sửa docs/tracking cho task này, chưa code/gameplay/gen/commit/push. Kiểm tra liên kết, số lượng/mốc và diff --check cho tài liệu liên quan.

## Đánh giá sẵn sàng triển khai Tống Kim — 2026-11-14

- Người dùng hỏi đã đủ điều kiện triển khai chưa; đây là đánh giá sẵn sàng, chưa phải lệnh viết code.
- Kết luận: đủ thiết kế/phạm vi để bắt đầu bản cao cấp theo `docs/tong-kim-gameplay-proposal.md`; thiếu script SHXT đã được xử lý bằng phương án CHỌN theo ủy quyền thiết kế. Không cần tiếp tục chờ nguồn cũ.
- Các việc gen/map logic/skill chiến trường còn thiếu/stack và charges/AI soái là hạng mục triển khai đã biết, không phải điều kiện bắt người dùng bổ sung. HP/damage/nhịp soái, cân bằng và tải32v32 phải đo khi thực hiện; chưa khẳng định đã đạt. Web là nơi kiểm chứng đầu, Desktop/Mobile dùng chung luật và cần kiểm chứng điều khiển/chạy native riêng.
- Commit nền460930c, giữ nguyên thay đổi GP6/Hoa Sơn/công việc khác. Vẫn chờ USER duyệt thực hiện, không code/gen/commit/push trong lượt này.


## 2026-11-14 · Điều tra buff có lợi và Auto (chưa sửa code)

- USER: bỏ Ngự Tuyết Ẩn khỏi danh sách buff mong muốn của Thúy Yên; Nga My chỉ cần một hào quang ô tay khi đã đủ bộ; bổ sung Nhất Khí Tam Thanh/Thiên Thanh Địa Trọc Côn Lôn vào nhóm luôn có hiệu lực và điều tra thiếu animation. Chỉ kiểm tra Auto, chưa triển khai.
- Xác minh: Nga My712 Bế Nguyệt Phất Trần là tầng120, tuning.appendSkills=[86,89,92,282,332], engine pulse cả5;150 là Ngọc Tuyền Tâm Kinh1114 tấn công/hồi phục, không phải hào quang gộp. Côn Lôn178/173 stylePassive, passiveBag cộng chỉ số; cả2 có stateFx và metadata FX. ActorView/StateDecor chỉ vẽ Actor.states, passive không được đưa vào danh sách này: thiếu đường nối hình ảnh, chưa kiểm hình runtime/PNG thật.
- AutoPlay.buff chỉ quét keys1–9, không quét mọi chiêu đã học/ô tay; loại aura/passive/support, không kiểm host.ready trước cast, mỗi800ms/từng chiêu thử lại15s khi chưa thấy state; chỉ kiểm ID hiện diện, không thời hạn từng thuộc tính. Không buff trong thành. Hào quang ô tay có đường duy trì riêng, ưu tiên phải; server tự giữ/khôi phục sau hồi sinh hoặc hết hạn chế vũ khí/ngựa, độc lập autoBuff.
- Bot layoutBar lấy tối đa2buff, ưu tiên ReqLevel cao: Thúy Yên đủ120 chọn713+109 bỏ100; Hoa Sơn đủ150 chọn1369+1364 bỏ1358/1376. Chưa có whitelist loại ẩn thân/chiêu đặc biệt, chính sách chọn bộ buff theo phái, hồi phục/giải trạng thái theo nhu cầu. Người chơi mặc định chỉ tự xếp chiêu tấn công.
- Kiểm bằng đọc nguồn và truy vấn registry/metadata thực tế; chưa kiểm tích hợp mọi phái, chưa sửa code/asset/DB, không commit/push. HEAD hiện3fa3fff (phiên khác đã commit Hoa Sơn, khác8a8b6ff đầu lượt trước); giữ thay đổi BACKLOG/scenario đồng thời. Web/Desktop/Mobile dùng chung luật, chưa kiểm native.


## 2026-11-15 · Điều tra tooltip bị Hành trang che (chưa sửa)

- HEAD `1c6d0bb`, khớp commit die mới nhất trong CURRENT; giữ scenario untracked. USER hỏi nguyên nhân, chưa yêu cầu triển khai.
- Xác minh nguồn: tooltip.css đặt #item-tip z-index cố định100; Dialogs.z bắt đầu20, front() tăng khi đưa một cửa sổ khác lên đầu, không giới hạn/reset. register bắt pointerdown, open cũng gọi front. Khi z dialog vượt100 thì che tooltip. Click liên tục chính cửa sổ trên cùng không tăng do guard en.z===this.z. Tooltip và dialog cùng HUD.
- Chưa đo DOM phiên USER hoặc tái hiện browser; ảnh phù hợp lỗi thứ tự lớp. Đề xuất quản lý lớp dialog có giới hạn và lớp tooltip riêng cao hơn; chưa sửa code/commit/push. Web/Desktop/Mobile dùng chung HTML, native chưa kiểm. Không có GitNexus tool khả dụng, điều tra nguồn trực tiếp.


## 2026-11-15 · Sửa tooltip bị dialog che theo USER

- USER duyệt triển khai; HEAD1c6d0bb. Dialogs.front bỏ bộ đếm tăng vô hạn, sắp thứ tự hiện tại rồi đánh lại z từ20 theo số dialog đã đăng ký; giữ cửa sổ vừa mở/bấm trên cùng và ESC theo thứ tự. Tooltip dùng lớp1000 riêng (số dialog hiện tại thấp hơn ngưỡng).
- Typecheck/build/diff-check đạt, build còn cảnh báo chunk lớn cũ. Harness chạy class Dialogs production đã transpile, DOM giả lập:10.000lần chuyển3cửa sổ chỉ20–22, bấm lại trên cùng/ESC/đưa cửa sổ đóng lên đầu và thứ tự so tooltip đạt. Chưa kiểm hình browser/native; không khẳng định đã test hover thực tế.
- Dùng chung Web/Desktop/Mobile; không đổi cách mở tooltip bằng chạm. Không commit/push, giữ scenario untracked và thay đổi tracking đồng thời.


## 2026-11-15 · Commit sửa lớp tooltip theo USER

- USER yêu cầu commit riêng sửa tooltip: `fix(ui): keep tooltips above repeatedly focused dialogs`, nền1c6d0bb; không push.
- Typecheck/build/harness10.000lần chuyển đã đạt ở lượt triển khai; staged diff-check kiểm trước commit. Chưa kiểm hình browser/native. Giữ riêng ghi chú điều tra khống chế và scenario untracked ngoài commit.


## 2026-11-15 · Tra cứu cấu hình spawn quái và Boss Xanh

- USER hỏi cơ chế tự sinh và khả năng chỉnh vị trí/loại/cấp theo map; chỉ điều tra, chưa yêu cầu triển khai. HEAD `aca6c91` khớp CURRENT; giữ các thay đổi tracking có sẵn.
- Xác minh gen-spawns ghi zones vào shared/spawns/<id>.json; server đọc file và sinh/hồi sinh theo slot, Boss Xanh có zone boss:1 và xác suất chung3% cho slot thường mỗi lần sinh. Level map ở training-levels.ts; cấp thực tế ở từng cặp [monsterId,level] trong JSON.
- Tab → Quái(dev) hỗ trợ tạo/xóa khu, loại/cấp/số lượng/bán kính/hồi sinh; lưu auto:false và reload quái ngay. UI Boss còn checkbox true→tier2, không chọn riêng tier1; spawner hiện bỏ tier2 trong zones vì Hoàng Kim đã chuyển sang cấu hình trung tâm. Không dùng checkbox này để đặt Boss Xanh.
- GitNexus CLI query + nguồn trực tiếp; index commit aca6c91. Chưa thử UI runtime; không sửa code/DB/asset, không commit/push; không thêm hoặc hoàn tất backlog. Luật server chung3nền tảng; editor hiện phục vụ desktop, chưa xác minh thao tác chạm.


## 2026-11-15 · Tra cứu cách thêm và tự tạo map

- USER hỏi các bước tạo map, chưa giao triển khai. HEAD aca6c91; chỉ tra cứu gen-maps, shared/maps metadata và tài liệu sinh tài nguyên.
- Phân biệt thêm map gốc bằng gen:maps (nguồn maplist/.wor/region, xuất ground/object/nav/minimap/catalog) với dựng địa hình mới. Repo hiện chưa có map editor/importer map tự dựng; gen:maps không tạo địa hình từ ảnh hoặc prompt. Map tự dựng cần pipeline xuất đúng định dạng renderer/nav/catalog, giữ source ngoài public/assets và kiểm đường đi/che khuất/entry.
- Giải thích quy trình thêm map gốc, cấp/spawn, cổng và kiểm thử; chưa gen/sửa gameplay/asset/DB hoặc commit/push. GitNexus CLI query tại index aca6c91 và đối chiếu mã thật; không có mục backlog mới hoặc mục hoàn tất.

## 2026-11-15 · Thử ground cỏ từ hội thoại Terrain (chờ lấy ảnh nguồn)

- USER yêu cầu lấy ground cỏ từ session “TẠO TERRAIN NGẪU NHIÊN”, ghép3584×3584 rồi upload/tạo map thử. Tìm được ChatGPT conversation6af30f13-25cc-83ec-8107-dd49d74c09d0 qua connector; read_thread chỉ có user text, attachments rỗng, chưa có ảnh.
- Mở đúng hội thoại bằng Chrome nhưng bị chuyển tới trang đăng nhập. Đã hỏi USER đăng nhập tab nguồn hoặc cho đường dẫn ảnh local; chưa lấy ảnh, chưa ghép/tạo project thay thế bằng ảnh khác. Không điều khiển app ChatGPT native vì CUA từ chối truy cập. Tab Chrome giữ handoff để USER đăng nhập.
- Đã khởi động lại Map Creator localhost4569 (tool ở tools/map-creator, project ở tools/map-creator/projects); chưa sửa source/code/assetgame/DB, không commit/push. HEADaca6c91 khớp checkpoint, giữ thay đổi trước. Khi có ảnh nguồn: kiểm ảnh, ghép không upscale quá mật độ nguồn, upload/save/export rồi kiểm preview.

## 2026-11-15 · World và bằng chứng nhân vật trên map9101

- Đã thêm44cây/6đá, alpha sprite riêng/colliderellipse, projectrevision2 và buildr2-0ed11ff8. Source và scripts trong projects/9101/source (gitignore), không sửa game source/publicassets.
- Chạy gameplay production trên Colyseus2568/Vite5174, DB/spawn/maploader riêng /tmp/jx-custom-map-9101. Server bootstrap thêm MAPS9101 trongbộnhớ, Vite bổsung catalog và serve bảnxuất trongphiênthử; chưa publish/catalogchính.
- Đăng nhập nhânvật Thử Map quaUIChrome thật; clickdi chuyển, minimap224/112→253/115→229/109. Evidence01-start.jpg/02-after-move.jpg/03-return.jpg trong projects/9101/evidence. Nhânvật thật/phaser/server thật, không ảnhghép. Chưa kiểm đầyđủ collider/occlusionmọivậtthể/native/mobile. Giữtabgame để xem, khôngđụng2567/5173/DBthật, khôngcommit/push.


## 2026-11-15 · Thay hình NPC rương theo USER

- Đổi npc-ruong từ passerby023 sang passerby198 theo bảng NPC VLTK-SHXT; cập nhật danh sách gen-assets và sinh lại bằng JX_CLIENT trỏ Client_VLTK_SHXT. Giữ vị trí/action stash.
- gen:assets hoàn tất, sprite passerby198.webp và metadata đã có; manifest cập nhật nhóm npc. Typecheck đạt. Chưa kiểm hình trong game; generator còn báo các tham chiếu thiếu khác. Không commit/push; HEAD aca6c91, giữ thay đổi có sẵn.

## 2026-11-15 · Bổ sung bóng cây map9101 theo USER

- USER phản hồi thiếu bóng. Thêm44instance Bóng cây từ silhouette alpha cây chiếu phải/dưới, alpha32%/blur2; ảnh riêng tree-shadow.webp, anchor tại chân, depthOffset-4096 dưới world/actor và trên ground, collider tắt. Không sửa renderer hoặc bóng nhânvật.
- Projectrevision3, buildr3-a0dd7623;94objects gồm44cây/6đá/44bóng. Kiểm nav bản3 giống hệt bản2. Preview crop từ project thật ở evidence/04-tree-shadows.png đã xem; chưa chụp lại gameplay sau thêm bóng. Source/add-shadows.cjs và shadow-verification.json lưu projectgitignore, cập nhật world-verification cho bootstrap thử dùng bản mới.
- Đã đọc docs/shadows.md: bản đồ gốc họa sĩ bake bóng, map tự dựng dùng assetbóng riêng theo USER. Không sửa shared/client/server/publicassets/DBthật, khôngcommit/push.

## 2026-11-15 · Tra cứu hướng đứng NPC

- USER hỏi NPC có quay NW–SE không. Đã kiểm metadata sprite đã sinh và spriteRow: engine8hướng0S/1SW/2W/3NW/4N/5NE/6E/7SE. Dượcđiếm/BáchBảo8hướng; Thợrèn/Xaphu/Bánngựa1hướngcốđịnh; Rương2hướng. Mộthướng không khẳngđịnh hình nhìnSouth, phải xemart.
- Tool hiện8lựachọn chung gâyhiểunhầm cho sprite1/2hướng. Đềxuất chỉhiện hướngthực vàtênla bàncho8hướng; chọnspritekhác/bổsungartnếucần hướngthiếu. Basepasserby004/037/040 chưa có trongassetđãsinh, chưatra nguồn gốc đểkhẳngđịnh cóđủ8. Chỉđiềutra/đềxuất, khôngsửacode/art/config/commit.
