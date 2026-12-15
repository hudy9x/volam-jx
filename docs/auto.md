# Auto — cài đặt, lưu và chạy theo nhân vật

> Nguồn chuẩn cho chủ đề **Auto / AUTO / tự động đánh** trong game và bot. Cập nhật 2026-11-14. Mã triển khai: `a7180d3` (chọn chiêu/boss/loot) và `7491d71` (lưu theo nhân vật, nút điều khiển và khôi phục).

## Hai tùy chọn đi bãi độc lập — USER 2026-11-17

- **Tự đổi bãi luyện công theo cấp** (`autoMap`): giữ lựa chọn bãi theo cấp khi tăng cấp thật hoặc xuất phát từ thành nếu không bật quay lại. Mặc định chọn bản đồ có **cấp trung bình quái thấp hơn cấp hiện tại `15–20` cấp với nhân vật `< 50` (`TRAINING_LOW_LEVEL_GAP_MIN = 15`, `TRAINING_LOW_LEVEL_GAP_MAX = 20`) và `30–35` cấp với nhân vật `≥ 50` (`TRAINING_LEVEL_GAP_MIN = 30`, `TRAINING_LEVEL_GAP_MAX = 35`)** trong `packages/shared/src/maps/training.ts`; khi nhân vật cấp thấp chưa có map nào vượt tầng tân thủ (`<= TRAINING_STARTER_MAX_MID = 6.5`), phân tán qua các bãi tân thủ thấp nhất. Bot vẫn giới hạn trong `bot.setup.map.maps` (với `mode === 'village'`, giữ thôn trấn tới trước cấp 29). Nhiệm vụ Dã Tẩu loại `kill` / `map_find` cũng dùng cùng `trainingLevelGap(level)` để chọn bãi an toàn tương ứng; nhiệm vụ luyện công (`exp` / `money`) tự dùng Auto (`C2S.train`) tìm bãi phù hợp. Bot cấp `≥ 80` khi đủ tiền mua bí kíp (`book-learn-90/120/150` giá `100.000` lượng) sẽ chủ động về thành mua/học ngay và tạm hoãn bày sạp/dạo chợ (`BotStallMarket`) cho tới khi học đủ tầng 90 và luyện chiêu 90 chính đạt cấp `16`.
- **Tự quay lại bãi luyện công trước đó** (`autoReturnTraining`, mặc định bật): sau chuỗi tiếp tế trong thành, gửi ý định trở lại điểm lưu; không chọn bãi theo cấp. Tuy nhiên, nếu nhân vật đang bật `autoMap` (và bot không bị khóa map cố định) mà `trainingReturn` cũ thuộc bản đồ vượt ngưỡng an toàn (`isTrainingMapTooHard`), server sẽ tự bỏ qua điểm lưu cũ để chuyển sang bãi đúng cấp. Cấu hình cũ thiếu trường được chuẩn hóa bật, lựa chọn false mới được giữ. Nếu bật cả hai, từ thành ưu tiên điểm quay lại; tăng cấp tại bãi vẫn xét autoMap. Tắt cả hai thì chờ trong thành, không tự về thành mua thuốc.
- **Tự hồi sinh** (`autoRevive`) chỉ quyết định hồi sinh; đi tiếp do hai lựa chọn trên quyết định. `autoReturn` cũ vẫn là quay về chỗ bắt đầu khi hết quái trong cùng map, không phải tính năng trở lại từ thành.
- Server lưu riêng `CharacterRecord.trainingReturn={mapId,x,y}` khi chuyển từ bãi hợp lệ về thành: Thổ Địa Phù, Auto về tiếp tế, chuyển thành thủ công và hồi sinh. Không ghi đè khi đi giữa các thành hoặc giữa các bãi. Điểm lấy từ Actor trên server ngay trước chuyển, tồn tại qua đổi phòng/đăng nhập lại/khởi động lại server; không chứa tọa độ do client gửi.
- Xa phu có **Trở lại bãi luyện công**, hiển thị map/tọa độ qua StatsMsg owner-only. Chỉ dùng trong thành và khi còn sống; chưa có điểm thì nút khóa. Auto và Xa phu cùng dùng `C2S.train {returnPrevious:true}`. Map/tọa độ hợp lệ giữ nguyên; điểm bị chặn tìm điểm đứng hợp lệ gần nhất và báo rõ; map tắt/mất dữ liệu/tọa độ hỏng báo lỗi, không chuyển ngầm sang cửa map khác. Bot không trở lại map ngoài danh sách thiết lập hiện tại.
- Bot cũ ở thành chưa có điểm nhớ: khi bật quay lại, chọn bãi hợp lệ trong danh sách thiết lập làm điểm khởi đầu. Không tự reset bot hoặc sửa file mẫu/DB hàng loạt. Nhân vật thường chưa có điểm chỉ chọn bãi theo cấp khi autoMap bật; tắt autoMap thì báo chưa có điểm và giữ trong thành.
- Luật chung Web/Desktop/Mobile; client mới nhận tùy chọn và Xa phu, runner mới nhận đường gửi returnPrevious. Cần nạp lại server/runner/tool/client; không tác động runner đang chạy để cập nhật nóng. Kiểm riêng cổng2578/5184 vì2568/5174 đang có phiên thử khác, DB/artifacts `/tmp/jx-return-live`; unit + WS thật + browser desktop/mobile, chưa native/điện thoại thật.

## Điều khiển và lưu cài đặt đã triển khai

- Cửa sổ cài đặt rộng tối đa 560px, tự co theo màn hình; chia 5 tab **Chiến đấu / Bãi luyện / Nhiệm vụ / Nhặt đồ / Thuốc**. Nút **▶ Chạy auto / ❚❚ Dừng auto** (đổi màu đỏ nổi bật khi đang chạy) và dòng hướng dẫn phím tắt nằm cố định ở footer dưới cùng; đổi tab giữ nguyên giá trị. Tab hỗ trợ phím trái/phải, Home/End; nội dung cuộn riêng khi thiếu chiều cao.

- **Z** hoặc nút AUTO trên thanh chức năng mở hộp thoại; **F** (hoặc **Shift + Z**) bật/tắt nhanh Auto play. **Chạy auto / Dừng auto** trong hộp thoại và nút **▶ / ❚❚ Auto** ngay bên trái ô Cấp, cùng hàng chỉ số trên cùng (nút gọn62×20, viền vuông xanh sẫm; đang chạy màu xanh lá) bật/tắt.
- Mỗi nhân vật có `CharacterRecord.auto` gồm cài đặt và trạng thái bật. Server xác thực nhân vật từ kết nối, chuẩn hóa giá trị và lưu DB; không lấy ID nhân vật do client gửi.
- Cache `vltk.auto.character.<charId>` giúp hiện cài đặt nhanh. Khi vào bản đồ, bản server luôn đối chiếu và thay cache cũ. localStorage bị chặn/hỏng vẫn lấy được server. Không dùng cài đặt Auto toàn máy cho nhân vật khác.
- Reload/đăng nhập lại tự tiếp tục nếu lần trước bật. Đây là Auto trong phiên chơi, không chạy khi người chơi đã đóng game. Trong thành, nếu tắt cả tự đổi bãi và tự quay lại thì chờ, không tự tắt trạng thái đã lưu.
- Bot lấy lựa chọn từ kịch bản, ghi cấu hình Auto đang chạy vào nhân vật; dừng runner ghi trạng thái tắt. Tổ đội khi luyện công chọn một chế độ mời/nhận/tắt, xem [hướng dẫn bot](bots-guide.md); không tự mời/nhận khi tắt luyện công.


## Kỹ năng, quái và boss

- Người chơi dùng chiêu tấn công trên thanh phím; bot tự xếp chiêu đã học theo ReqLevel, vũ khí và trạng thái cưỡi. **USER2026-11-24 (mở rộng chung cho cả người chơi Web/Desktop/Mobile và bot trong `AutoPlay`):**
  - **Quãng đường di chuyển xa (`> AUTO_MOUNT_TRAVEL_DIST = 450` iso):** khi tiếp cận mục tiêu ở xa, quay về vị trí ban đầu (`autoReturn`), hoặc chạy đi nhặt đồ ở xa và nhân vật có trang bị ngựa (`horse`), Auto tự gửi lệnh lên ngựa (`C2S.mount { on: true }`, giãn nhịp `1000 ms`).
  - **Chiêu đánh được trên ngựa (`!s.noHorse`):** nếu đang đi bộ và có ngựa, Auto tự gửi lệnh lên ngựa khi ra đòn (song song, không chặn cast).
  - **Kỹ năng không dùng được trên ngựa (`s.noHorse`, gồm chiêu tấn công, bùa lợi và bùa hại):** khi ở xa mục tiêu, Auto giữ trạng thái cưỡi ngựa để chạy lại gần (`AUTO_DISMOUNT_DIST = 300`); khi vào tầm đánh hoặc trước lúc tung bùa lợi/bùa hại `noHorse`, Auto tự gửi lệnh xuống ngựa (`C2S.mount { on: false }`, giãn nhịp `1000 ms`) và chờ server xác nhận `mounted = false` rồi mới thi triển. Bot vẫn xếp lại thanh chiêu sau xác nhận; các đòn common 1/2/53 không xen vào khi có chiêu phái dùng được.
- Xoay chiêu áp dụng cả trên boss:
  - Khi **bật Xoay vòng kỹ năng (`autoRotate = true`)**: luôn bắt đầu bằng chiêu chính ở ô tay trái (`mainSkill()`) khi sẵn sàng, sau đó mới xoay qua các chiêu tấn công trên phím `1–9` (hoặc tạm chuyển sang chiêu khác dùng được khi chiêu chính đang hồi chiêu / thiếu tài nguyên như `[Âm Luật]`, trước khi fallback về đánh thường). Không đưa đánh thường vào vòng xoay khi có chiêu tấn công thật.
  - Khi **tắt Xoay vòng kỹ năng (`autoRotate = false`)**: chỉ sử dụng duy nhất chiêu chính (`mainSkill()`, ưu tiên ô tay trái); khi chiêu chính đang hồi chiêu hoặc chưa đủ điều kiện tài nguyên (nội lực, sinh lực dự trữ, hoặc số tầng `[Âm Luật]` `cost_sp`), Auto **chờ hồi chiêu / đủ tài nguyên** chứ không nhảy sang chiêu ở phím `1–9` hay đánh thường.
  - **Bot Thiếu Lâm, Thiên Vương, Thiên Nhẫn Thương pháp (`isBotSingleSkillGrind`):** khi luyện công luôn tắt `autoRotate` (`false`) và chỉ đặt duy nhất 1 chiêu tấn công chính mạnh nhất lên thanh phím (ưu tiên bỏ qua `#20` Sư Tử Hống / `#40` Đoạn Hồn Thích vốn có cooldown dài để tránh đánh nhầm hoặc làm sai nhận diện vũ khí).
  - `skillResourceCost()` & `canPaySkillCost()` (`packages/shared/src/skills/core/casting.ts`) kiểm tra cả `cost_sp` (số tầng `[Âm Luật]` trên `ActorState.sp`), và Client chỉ bắt đầu đếm hồi chiêu (`skillbar.startCooldown`) khi nhận sự kiện `cast` thực tế từ Server (`S2C.fx`), tránh khóa cooldown giả khi mới gửi lệnh tiếp cận hoặc khi chưa đủ `[Âm Luật]`.
- Chiêu 90/120/150 vẫn cần đủ điều kiện cấp và đã học. Không có tầng chiêu 70 riêng trong dữ liệu hiện tại. Template bot có tùy chọn tự học đủ điều kiện; chạy kịch bản không tự reset tiến trình tài khoản cũ.
- Có3chế độ dùng chung cho Auto và bot: **Hoàng Kim (2) → Boss Xanh (1) → quái thường (0)** (`boss`, mặc định); **Boss Xanh → Quái thường** (`blue`, bỏ Hoàng Kim); **Gần nhất** (`near`). Bật Bỏ qua boss vẫn loại mọi boss, chỉ đánh quái thường.
- **Tự động đánh quái (`autoMonster`, mặc định bật):** khi tắt trong tab **Chiến đấu**, Auto bỏ qua toàn bộ quái thường, Boss và lính/tướng NPC (`kind === 'monster'`), chỉ tìm đánh người chơi địch khi bật `autoPk` (hoặc đối thủ cừu sát).
- **Tự động lên ngựa (`autoMount`, mặc định bật):** bật/tắt nhanh trong tab **Chiến đấu**; khi tắt, Auto không tự động lên ngựa lúc di chuyển xa hoặc ra chiêu cưỡi ngựa (vẫn giữ tự xuống ngựa nếu chiêu thức có `noHorse`).
- **Tự động sử dụng chiêu 120 (`autoSkill120`, mặc định bật):** bật/tắt trong tab **Chiến đấu**; khi tắt, Auto bỏ qua mọi kỹ năng có `reqLevel === 120` — bao gồm nhóm chiêu chiến thuật 120 tự kích hoạt (`#710` Mê Ảnh Tung, `#713` Ngự Tuyết Ẩn, `#715` Ma Âm Phệ Phách, `#716` Xuất Ứ Bất Nhiễm), hào quang 120 (`#712` Bế Nguyệt Phất Trần) và chiêu đánh 120 (`#1232` Hồn Ảnh Tùng Sanh) — áp dụng chung cho cả người chơi lẫn bot.
- **Tự động đánh người (`autoPk`, mặc định tắt):** khi bật trong tab **Chiến đấu**, Auto nhận diện người chơi địch hợp lệ (theo luật PK / `battleCamp` Tống Kim và vùng an toàn) và **ưu tiên đánh người cao hơn mọi quái/boss** (kể cả chế độ Gần nhất hay Boss Hoàng Kim). Trong Tống Kim, Auto cũng tự bỏ qua lính/tướng cùng phe (`battleCamp`). Bùa hại (`autoCurse`) trên phím `1–9` cũng tự động kích hoạt lên mục tiêu là người chơi địch (`kind === 'player'`), tương tự như khi đánh Boss.
- **USER chốt vùng gần600px:** ưu tiên tập quái hợp lệ trong bán kính600px isometric quanh vị trí hiện tại; bên trong vùng này mới xếp Hoàng Kim→Xanh→thường hoặc Xanh→thường (bỏ Hoàng Kim), rồi chọn gần nhất trong cùng bậc. Không có quái gần mới chọn đích xa; giữ đích xa ổn định cho tới khi gặp quái gần. Chế độ Gần nhất dùng cùng vùng và chọn theo khoảng cách, không xếp bậc.
- **Đang đi được đổi, đã đánh thì giữ:** lệnh cast có thể mới chỉ xếp hàng chạy tới, chưa là giao chiến. Server chỉ ghi `Actor.attackTarget` sau kiểm tra hồi chiêu/tầm/điều kiện và thực sự bắt đầu chiêu tấn công vào địch. Auto dùng xác nhận đó để chốt mục tiêu, giữ qua buff/debuff/không mất máu/boss mới/nhặt đồ; áp dụng cả3chế độ và bot. Hạ xong mới xét lại quanh vị trí hiện tại. Mục tiêu chết/mất/không hợp lệ, thao tác tay, đổi chế độ, phạm vi tìm giới hạn, về thành khẩn cấp vẫn là ngoại lệ.
- `autoSeek:true` cho tìm xa khi hết quái gần, không làm bậc boss xa vượt qua quái trong600px. `autoSeek:false` vẫn lọc theo bán kính quanh điểm bắt đầu (`autoRadius`), rồi áp dụng ưu tiên600px trong tập hợp lệ; không tự nới vùng cài đặt.
- Mục tiêu tập trung (`focus`) tách khỏi lệnh đánh gần nhất (`target`): buff/debuff tạm thay lệnh server nhưng không làm quên mục tiêu; xong bùa khóa lại đúng con cũ. Không gửi lệnh nhặt giữa lúc có mục tiêu sống; nhặt gần giữa các lượt hạ mục tiêu hoặc khi hết mục tiêu. Thuốc/hồi sinh/về thành khẩn cấp, điều khiển tay và đổi cấu hình vẫn hoạt động.
- Cài đặt cũ đã lưu không bị mặc định mới ghi đè. Muốn đánh boss, tắt **Bỏ qua boss** và chọn ưu tiên boss. Mục tiêu phải cùng bản đồ, còn sống, trong vùng tìm kiếm và không đang bị loại tạm vì kẹt/không gây sát thương.

## Lịch sử điều tra bỏ boss giữa trận trước bản vùng gần (2026-11-14)

Đã tái hiện2ca thất bại trên mã trước sửa: (1) boss cùng bậc khác gần hơn hẳn khiến đổi mục tiêu; (2) tiền rơi gần làm gửi pickup và xóa mục tiêu đang đánh. Server `world/systems/drops.ts` khi đi nhặt sẽ xóa `sim.pending`, nên nhân vật rời đòn đánh để chạy nhặt. Buff/curse cũng từng xóa trường giữ mục tiêu, lần chọn sau có thể đổi boss.

Bản sửa trước tách focus/lệnh đánh, trì hoãn loot giữa các lượt hạ mục tiêu, giữ focus qua buff/curse và đặt lại đồng hồ chống kẹt khi dùng bùa. **Ngoại lệ cũ sau đây đã được thay bởi bản600px bên dưới:** mục tiêu bị loại sau đứng không tiến được1,5giây hoặc ở tầm mà không mất máu6giây, bỏ tạm10giây; phạm vi `autoSeek:false` vẫn giới hạn theo bán kính. Đây là suy luận chống kẹt, không phải phát hiện đường đi/kháng hoàn hảo. Không khẳng định đã chẩn đoán dữ liệu phiên chơi cụ thể của USER.

`test:auto`12ca gồm chọn bậc/gần nhất/giữ mục tiêu/chuỗi2Hoàng Kim→2Xanh→thường, blue bỏ vàng, buff/debuff, loot giữa trận, đổi cấu hình, chống kẹt và chuẩn hóa. Hai ca hồi quy được chạy fail trước sửa rồi pass sau sửa. `test:bots`10 + `test:market`13, typecheck/build đạt.

WS thật trên2568, DB riêng `/tmp/jx-auto-focus/db.json`: runner Auto đánh mục tiêu kiểm soát, boss sống mất máu trong8giây dù đưa boss khác cùng bậc tới gần hơn và thêm tiền rơi cạnh nhân vật; không đổi khóa/không pickup giữa trận. Sau khi giảm HP các mục tiêu thử về1 để đòn engine kết liễu, quan sát đúng thứ tự Hoàng Kim1→Hoàng Kim2→Xanh→thường. Đây là kiểm luồng lệnh/engine, không đo cân bằng boss thật. Chromium1440/390 kiểm lựa chọn blue ở tool và Auto, lưu kịch bản, lưu DB nhân vật/reload vẫn blue; đã xem ảnh. Không sửa spawn/config/DB game thật; chưa native/mobile thật. Script/ảnh tại `/tmp/jx-auto-focus/`.


## Vùng gần600px và xác nhận giao chiến từ server

- Mã chọn/giữ mục tiêu vẫn dùng chung `AutoPlay` cho client và runner bot; không cần đổi kịch bản để nhận quy tắc mới. Hằng số `AUTO_NEAR_RADIUS=600`, tính theo isometric; vùng này di chuyển theo nhân vật.
- `Actor.attackTarget` là địch của đòn tấn công đã bắt đầu ở server. Lệnh tiếp cận, chưa đủ nội lực/hồi chiêu hoặc cast bị từ chối không xác nhận giao chiến. Buff không xóa xác nhận; di chuyển tay, chết/hồi sinh và room mới xóa. Auto giữ trạng thái giao chiến đã xác nhận qua những lần địch đi xa hay buff thay lệnh đánh.
- **Bỏ điều kiện bỏ địch chỉ vì6giây HPkhônggiảm.** Đánh chậm, đánh hụt, khiên, thiếu nội lực và chờ hồi chiêu không làm nhảy sang địch khác. Khi đã giao chiến, kể cả đứng kẹt lúc đuổi theo thì thử lại đường/né sang bên và vẫn giữ đúng địch.
- Chỉ tạm bỏ một **đích chưa giao chiến** khi liên tục hơn6giây đứng ngoài tầm mà không đi được12px. Thời gian này không cộng khi đang thi triển/đánh/bị thương/nhảy, bị choáng hoặc chiêu chưa sẵn sàng vì hồi chiêu/nội lực. Dùng tầm chiêu thực tế đang gửi (kể cả đánh thường thay thế), không mặc định tầm chiêu chính. Đích bị kẹt tạm bỏ10giây; kẹt lặp lại có bước né như trước. Đây vẫn là suy luận từ chuyển động, không phải chứng minh đường đi hoàn hảo.
- Kiểm hồi quy:4ca mới fail trên mã cũ (boss xa thắng quái gần, không đổi đích khi đi, bỏ địch khi HPđứng yên, biên600px). Sau sửa `test:auto`34ca gồm bộ22ca cũ và12ca mới, thêm kiểm server thực tế xếp hàng/tầm/hồi chiêu/từ chối không xác nhận, buff giữ xác nhận/di chuyển tay xóa; xác nhận trễ vẫn khóa địch đã ra đòn dù đã chọn đích di chuyển khác; kiểm isometric/đổi chế độ/lọc radius/blue/đích kẹt và bảo toàn giao chiến.
- WS thật bot chế độboss: thường90px trước vàng2200px; sau hạ chạy tới đích xa, gặp quái mới trên đường thì dừng; giữ quái đó12,5giây HPkhônggiảm dù có vàng gần và tiền rơi; chỉ sau hạ mới chọn vàng tiếp. Chromium client thật chế độblue: cùng luồng với xanhxa/xanhgần, thêmvàngtrongvùng vẫn bỏ;1440/390 khôngpageerror/trànngang, đã xem ảnh. Damage/HP được điều khiển riêng ở harness để tái hiện không mất máu; không tuyên bố đo cân bằng chiến đấu thật.
- DB/script/ảnh riêng `/tmp/jx-auto-near/`, server2568/client5174; không sửa DB/game thật, không đổi cấu hình đang chạy. Cần nạp lại server/client/runner để có schema và mã mới; chưa wrapperDesktop/Mobile/điệnthoạithật, dùng chung luật cho ba nền tảng.

## Nhặt đồ và bán cho NPC

- **Nhặt đồ tổ đội và nhặt song song (USER 2026-11-20, cập nhật 2026-11-23):** Server đồng bộ thêm `Ground.team` (mã tổ đội của người kết liễu). `AutoPlay` cho phép nhặt đồ rơi của chính mình, của đồng đội cùng tổ đội (`canTake`), hoặc đồ vô chủ. Các vật phẩm/ngân lượng đã nằm trong tầm nhặt (`DROPS.pickupRange = 180`) được gửi lệnh nhặt song song (`pickInRange`, kèm cờ `noWalk: true`, tối đa 2 món/đợt cách nhau `120 ms` để không vượt giới hạn `30 msg/s` của phòng), không bị khóa bởi thao tác đánh quái, combat hoặc `manualPauseAt`, và nếu nhân vật chạy lướt qua ngoài tầm khi gói tin tới server thì bỏ qua chứ không hủy đòn đánh hay bẻ đường chạy ngược lại.
- **Ưu tiên nhặt đồ phạm vi 1200 (`autoLootPriority`, mặc định tắt):** Khi bật, Auto quét đồ rơi hợp lệ trong bán kính `AUTO_LOOT_PRIORITY_RADIUS = 1200` đơn vị isometric và ưu tiên chạy tới nhặt trước mọi hành động khác (kể cả đang đánh quái thường hay Boss).
- Nhặt ngân lượng là tùy chọn riêng, không cần chỗ trong túi và không phụ thuộc bật nhặt trang bị. Trang bị chỉ nhặt khi còn vùng trống đủ kích thước.
- Lọc đồ: tất cả, xanh trở lên hoặc chỉ tiền; kết hợp công tắc nhặt ngân lượng độc lập.
- Tự bán đồ trắng không mặc được; tùy chọn **Tự bán đồ xanh trong túi** (`autoSellBlue`, giữ món đạt tiêu chí `autoKeepValuable` nếu bật) và **Tự bán toàn bộ đồ xanh** (`autoSellAllBlue`, bán mọi đồ xanh bất kể số dòng hay thuộc tính) kiểm tra mỗi 30 giây (cả khi đứng trong thành nếu tắt đi bãi) và khi về thành. Các slot cần bán được gộp thành **1 gói tin** (`C2S.sell { indices }`) để tránh vượt giới hạn gói tin/giây và chỉ đồng bộ túi 1 lần. Hai tùy chọn **Tự bán toàn bộ đồ xanh** và **Giữ đồ xanh trên 5 dòng / có giá trị** loại trừ lẫn nhau trên UI (tick cái này tự bỏ tick cái kia). Mặc định cả hai mục bán xanh đều tắt cho cài đặt mới; preset `luyen-cong-30` bật `autoSellBlue` kèm bảo vệ.
- Bảo vệ đồ xanh có giá trị & **Bộ lọc trang bị nâng cao (`ItemFilter`)**: `AutoPlay.sellJunk()` dùng `shouldKeepBlueItem()` — khi bật `autoUseItemFilter` sẽ đánh giá món đồ qua `evaluateItem(item, autoItemFilter)` (`packages/shared/src/items/filter/`), ngược lại nếu bật `autoKeepValuable` sẽ giữ món trên `5` dòng hoặc đạt bộ lọc chuẩn `PRESET_VALUABLE_DEFAULT` (tránh giữ đồ xanh cấp thấp giá trị thấp). Không bán hoàng kim, ngựa, thuốc, bí kíp, lệnh bài hoặc đồ đang mặc.
- **Thứ tự tiếp tế trong thành & mua thuốc:** trong `town()` và `townResupplyStep()`, `sellJunk()` luôn chạy trước (`case 0`) rồi mới mua bình Sinh lực (`case 1`) và Nội lực (`case 2`). `buyPotions()` chọn bậc bình phù hợp với `maxHp`/`maxMp` trong ngân sách `20%`, và khi thiếu tiền sẽ tự hạ bậc thuốc và số lượng `n` (kể cả mua `1–5` bình nhỏ khi đang `0` bình) để tránh về bãi tay không.
- **Chế độ Nhặt rác khi nghèo (`autoScavenge`, mặc định tắt cho người chơi, bật trong kịch bản hành trình bot):** khi ngân lượng dưới `autoScavengeMinMoney` (mặc định `5.000`) và **hết bình máu** (`potionCount('hp') === 0`), Auto tạm tiếp quản luồng luyện công (`handleScavenge()`): cưỡi ngựa, tắt đánh quái/bỏ `goTown()` do hết máu, tự thoát tổ đội nếu đang là đội trưởng (vẫn có thể nhận lời mời vào đội khác nhưng **không đi theo đội trưởng** và không tự mời tạo đội), hiển thị thẻ `[Nhặt rác]` cạnh tên nhân vật, gửi `C2S.train { scavenge: true, excludeMaps }` để server xoay vòng qua các bãi đông người đánh thật (`resolveScavengeTarget`, chỉ đếm `!scavenging`, cấp quái `<= level`, giới hạn tối đa `SCAVENGE_MAX_PER_MAP = 3` bot nhặt rác/map theo `min(3, ceil(activePop / 2))` và fallback `resolveTrainingTarget` khi các bãi đông đều bão hòa; tự đổi map sau `45s` không có đồ nhặt hoặc `120s` ở một bãi, chạy trước nhánh bám theo người chơi `!scavenging`), nhặt mọi tiền & trang bị rơi, đầy túi `>= 80%` về thành bán rồi quay lại cho tới khi ngân lượng đạt `autoScavengeTargetMoney` (mặc định `30.000`). Ở `BotProgression`, bot luôn chừa sẵn `BOT_SHOP_RESERVE_MONEY = 10.000` lượng khi mua bí kíp/ngựa để không tự tiêu cạn tiền trong thành.
- Túi toàn món được bảo vệ thì bỏ qua trang bị không vừa, vẫn nhặt tiền; cần dọn túi. Tự bán NPC khác với đăng tin Rao bán, không tự biến thành giao dịch người chơi.

## Bản đồ mã nguồn

| Phần | File |
|---|---|
| Cài đặt mặc định, chuẩn hóa và kiểu bản lưu | `packages/shared/src/auto/settings.ts` |
| Bộ não Auto chung người chơi/bot | `packages/shared/src/auto/AutoPlay.ts` |
| Database nhân vật | `apps/server/src/account/db.ts` → `CharacterRecord.auto` |
| Nhận/lưu/gửi cài đặt theo kết nối | `apps/server/src/net/MapRoom.ts` → `C2S/S2C.autoConfig` |
| Cache và đối chiếu server | `apps/client/src/state/characterAuto.ts` |
| Cài đặt runtime, tách khỏi cấu hình toàn máy | `apps/client/src/state/settings.ts` |
| Dialog và nút điều khiển | `apps/client/src/ui/windows/auto.ts`, `apps/client/src/ui/hud/Hud.ts`, `notices.ts` |
| Phím Z và nối bộ não vào game | `apps/client/src/input/keymap.ts`, `apps/client/src/game/WorldScene.ts` |
| Thanh chiêu, đồng bộ Auto của bot | `tools/bots/runner/BotClient.ts` |

## Kiểm chứng và giới hạn

- `npm run test:auto`: 12ca; xem phần kiểm chứng bổ sung ở trên.
- `npm run test:market`: có ca tách cache từng nhân vật, server thay cache cũ và localStorage lỗi; các ca còn lại thuộc tài liệu Rao bán.
- Typecheck/build và `npm run test:bots` đạt. WebSocket thật xác nhận lưu DB và khôi phục khi vào lại. Chromium desktop1440 và viewport390px xác nhận Z chỉ mở, nút chạy/dừng, reload tiếp tục và quick pause; đã xem ảnh.
- Kiểm thử riêng cổng2568/5174, DB `/tmp/jx-market-auto/db.json`; không tác động game người dùng. Chưa kiểm wrapper native/điện thoại thật hoặc cân bằng kỹ năng/boss toàn bộ môn phái.
- Cache dùng localStorage trên web và wrapper cung cấp API này; server vẫn là nguồn đối chiếu. Trạng thái enabled không đồng nghĩa tự chơi khi đã đóng game.


## Tự buff toàn bộ kỹ năng đã học — USER 2026-11-14

- Auto người chơi và bot đọc các kỹ năng đã học có cấp hiệu lực >0, không cần đặt trên thanh phím, không giới hạn hai buff. Chỉ dùng khi đúng vũ khí/ngựa, đủ nội lực và hết hồi chiêu. Buff đang có không thi triển lại; sau khi server xác nhận rồi hết trạng thái thì được dùng lại, không phải chờ chặn thử lại15giây. Lệnh chưa được xác nhận vẫn giãn15giây; giữa các buff cách ít nhất800ms. Hồi sinh xóa lịch thử buff cũ.
- Loại **Ngự Tuyết Ẩn713**, **Xuất Ứ Bất Nhiễm716** và **Ma Âm Phệ Phách715** khỏi vòng buff duy trì (`autoBuffSkills()`), đồng thời bổ sung bộ kích hoạt chiến thuật theo tình huống (`packages/shared/src/auto/tactical.ts`, dùng chung cho `AutoPlay` và `TongKimBehavior`) cho 6 kỹ năng: `#715` (gây hoảng loạn khi có địch `≤ 180 px`), `#713` (tàng hình thoát thân khi HP `< 50%` hoặc tàng hình áp sát người chơi địch), `#716` (giải/miễn khống chế khi dính debuff hoặc giao tranh nguy hiểm), `#710` Mê Ảnh Tung & `#2118` Táp Đạp Lưu Tinh (lướt thoát thân hoặc lao áp sát), và `#40` Đoạn Hồn Thích (lao áp sát ở `105–200 px`, không bị lọc ở cấp 150+). Hồi máu/dịch chuyển vẫn là hỗ trợ theo tình huống, không nằm trong vòng buff duy trì. Không tự thi triển Vũ Lộ Xuân Phong397 (bảng hiện tại không có thuộc tính có lợi để áp dụng).
- Hào quang được chọn từ kỹ năng đã học, đủ điều kiện, ưu tiên tầng cao hơn. Thiếu Lâm La Hán Trận, Võ Đang Thất Tinh Trận; Nga My ưu tiên **Bế Nguyệt Phất Trần712 (cấp120)**, mang kèm86/89/92/282/332; chưa học712 thì chọn hào quang cấp cao nhất đã học. Ngũ Độc duy trì Vô Hình Độc (hào quang gây hại). Server giữ một hào quang chính, tự khôi phục sau hồi sinh/hết hạn chế trang bị. Hào quang được chọn cả trong thành, buff thi triển vẫn chỉ ngoài thành.
- Auto người chơi dùng lựa chọn trên trong lúc bật **Tự buff**; dừng Auto/tắt Tự buff trả lại hào quang đặt ở tay (phải ưu tiên). Không sửa/lưu đè thanh phím. Hào quang tay do người chơi đặt vẫn chạy độc lập khi Auto tắt. Với bot bỏ tick tự buff thì không tự chọn hào quang.
- Hoa Sơn có Huyễn Nhãn Vân Yên và các trạng thái kiếm pháp, trường có lợi1376/1380; ưu tiên buff thường trước hai trạng thái1364/1369 làm giảm hồi nội lực. Đây không phải triển khai thêm khí trường/kích nổ hay sửa lỗi hồi nội lực âm đã được điều tra. Nếu hết nội lực thì Auto chờ điều kiện thi triển; bộ kỹ năng Kiếm Tông có1349 vẫn chịu lỗi cũ. Kiểm WS11phái dùng Hoa Sơn Khí Tông; không khẳng định đã cân bằng hoặc hoàn thiện toàn bộ Hoa Sơn.

### Thiết lập tạo bot và cấu hình cũ

- **Bổ sung học buff cơ bản — USER2026-11-16:** server cấp các buff duy trì/hào quang thường của phái ở cấp tối đa hợp lệ theo cấp nhân vật. Đây là bước cấp kỹ năng riêng cho bot, tương tự thiết lập tầng chiêu; không tiêu hoặc phân lại điểm kỹ năng, không giảm chiêu đã có, không tẩy nhân vật. Gợi ý cộng điểm của người chơi giữ nguyên. Chỉ áp dụng khi thiết lập nhân vật cho phép tự buff; không tự mở bí kíp90/120/150, Ngự TuyếtẨn hoặc hỗ trợ theo tình huống.
- Áp dụng cả bot mới và bot đã tạo ngay khi vào map bằng bản server mới, lưu bổ sung vào nhân vật; khi tăng cấp/đổi phái thì kiểm lại một lần. Giữ cấp/EXP/điểm/đồ/túi/tiền/thục luyện và chiêu tấn công. Bỏ tick không xóa buff đã học. Nguồn `world/botBuffs.ts`, đăng ký từ bản ghi bot đã xác thực trong MapRoom; nhân vật thường không được cấp theo đường này. Runner đang chạy cần nạp mã mới; không tự reset hoặc ghi DB trực tiếp để chuyển đổi.

- **Thiết lập nhân vật** có checkbox **Tự động buff kỹ năng đã học và duy trì hào quang**, mặc định bật (`BotTemplate.autoBuff`). Template/nhân vật cũ thiếu trường này được hiểu là bật; không cần đặt lại cấp/trang bị của bot cũ. Bỏ tick rồi **Cập nhật thiết lập** mới áp dụng cho nhân vật; **Lưu Thiết lập** chỉ lưu template.
- Kịch bản cũ, kể cả từng có `auto.autoBuff:false`, được chuyển mặc định sang bật theo USER. Kịch bản mới lưu `buffVersion:1` để giữ lựa chọn tắt rõ ràng qua lưu/nạp/chạy lại. Không đổi các lựa chọn Auto khác. Tùy chọn tự buff trong kịch bản vẫn là công tắc cho lượt chạy; một trong thiết lập nhân vật/kịch bản mới chủ động tắt thì bot không tự buff/hào quang.
- API login bot gửi lựa chọn đã chuẩn hóa theo từng nhân vật; runner dùng riêng từng bot, không ghi đè cấu hình chung giữa các bot. Khi vào bằng game, cấu hình bot cũ cũng được đối chiếu với thiết lập này. Muốn áp dụng mã mới cần restart server/runner/tool và reload client; agent không restart tiến trình thật đang quản lý bot.

### Hình ảnh bị động Côn Lôn

- Nhất Khí Tam Thanh178 và Thiên Thanh Địa Trọc173 có chỉ số luôn được tính từ `passiveBag`. Server gửi riêng `Actor.passiveFx`; client vẽ cùng bộ StateDecor và hình gốc, giữ tỉ lệ1:1. Không đưa vào ActiveStates, không cộng hai lần hoặc tạo buff hết hạn giả. Người xung quanh cũng nhận được hình ảnh; chết thì ẩn theo đường vẽ có sẵn.
- Khi kỹ năng về0/bỏ học thì danh sách hình ảnh tự cập nhật; không gửi lại mảng khi không đổi. Không sửa file sinh hoặc asset bằng tay.

## Phản ứng bật Auto và giữ mục tiêu click tay — USER 2026-11-16

- **Auto phản ứng ngay lập tức:** Khi người chơi bật Auto (`start()`), thời gian nghỉ của thao tác tay trước đó được xóa sạch (`pausedUntil = 0`). Client kích hoạt `update()` ngay lập tức trong cùng frame mà không cần chờ tick sau. Khi đứng bên ngoài vùng an toàn / điểm tập trung (`!safe()`), Auto ưu tiên tự buff ngay các bùa lợi đã học đang thiếu rồi mới tung bùa hại (`autoCurse`) và ra đòn tấn công (bằng cờ trạng thái `waitForApplied`), không bị chặn bởi trạng thái chưa giao chiến (`engaged === null`). Trong vùng an toàn / điểm tập trung (`safe()`), Auto chỉ chọn hào quang và không tự buff bùa lợi.
- **Giữ mục tiêu click tay (`Sim.lockedAttack`):**
  - Khi người chơi click chuột trái vào quái, client gửi `C2S.cast` có cờ `lock: true`. Server lưu riêng ý định này vào `sim.lockedAttack`, tách biệt với hành động `pending` đang thi triển.
  - Khi bị khống chế (**co giật `hurt`** hoặc **choáng `stun`**), server xóa động tác tức thời `pending = null`, nhưng vẫn giữ nguyên `sim.lockedAttack`.
  - Ngay khi nhân vật thoát khỏi trạng thái khống chế (hoặc sau khi hoàn tất một chiêu buff phụ trợ), nếu không có `pending` mà vẫn còn `lockedAttack`, server **tự động dựng lại `sim.pending`** để nhân vật tiếp tục lao vào đánh mục tiêu đã chọn ban đầu mà không cần client gửi lại lệnh.
  - **Hủy / Chuyển mục tiêu:**
    - Click di chuyển (`commandMove`): xóa ngay lập tức `sim.lockedAttack = undefined; sim.pending = null; sim.a.attackTarget = '';`.
    - Click quái khác: chuyển `lockedAttack` sang con quái mới.
    - Quái chết, biến mất khỏi bản đồ, hoặc vào vùng an toàn (safe zone): server tự động hủy `lockedAttack`.
    - Nhân vật chết hoặc hồi sinh (`kill`, `revive`): tự động hủy `lockedAttack`.
- Logic này chạy trên server và client dùng chung cho cả 3 nền tảng Web, Desktop và Mobile.


### Kiểm chứng lượt này

- `test:auto`22ca:11phái với thanh phím trống, Thúy Yên100/109 không713, aura712/fallback/stop, sẵn sàng và trạng thái đang có, buff ngắn/hồi sinh/chống spam, migration cũ→bật và lựa chọn tắt mới, bot opt-out, passiveFX không nhân chỉ số.
- WS thật11phái trên2568/DBriêng: lệnh buff dù thanh phím trống, Thúy Yên đủ100/109, Nga My712+5aura, Côn Lôn173/178 chỉ làvisual. APIconfigure/login→runner/DB xác nhận mặc định bật và bỏ tick tắt cả buff/hào quang. Chromium thật1440/390: template mặc định check/lưu/nạpfalse/readonly, scenariofalse+marker/reload, không tràn ngang; game: hai FX Côn Lôn thực sự đổi frame, Nga My dừngAuto trả về tay86, Thúy Yên thanh trống vẫn buff, không713. Đã xem ảnh.
- Script/DB/ảnh riêng `/tmp/jx-auto-buffs/`, client5174/tool4578, không tác động DB/game thật. Chưa kiểm wrapper Desktop/Mobile hay điện thoại thật; ba nền tảng dùng chung luật và bộ vẽ.

## Tự động làm Nhiệm vụ (Vượt Ải, Săn Boss Sát Thủ, Dã Tẩu) — cập nhật USER 2026-12-03

- **Tùy chọn cài đặt (`AutoSettings`, tab Nhiệm vụ):**
  - **Vượt Ải:** `autoVuotAi` (mặc định tắt) và `autoVuotAiLimit` (`1..20`, mặc định `20`; `VUOTAI_MAX_PER_DAY = 20`). Chỉ tự tham gia **đúng khung giờ mở báo danh (`phase === 'signup'`)**, kể cả khi bật `devTools`. Khi đủ điều kiện (cấp `≥ 80`, `≥ 30.000` lượng, `≥ 1` Sát Thủ Giản), Auto chạy về thành đứng cạnh **Nhiếp Thí Trần**, tiếp tế đầy đủ rồi gửi `vuotAiEnter`. Trong phòng Vượt Ải (`isVuotAiMap`), Auto dọn toàn bộ 28 ải (không bỏ qua Boss ải 25–28 kể cả khi bật `autoSkipBoss`) và **không tự `goTown()`** khi hết thuốc để tránh mất lượt.
  - **Săn Boss Sát Thủ:** `autoSatThu` (mặc định tắt) và `autoSatThuLimit` (`1..20`, mặc định `20`). Với nhân vật cấp `≥ 80`, Auto chạy về thành đứng cạnh **Nhiếp Thí Trần** nhận lệnh (`satthuAccept`), tiếp tế rồi dịch chuyển (`satthuTeleport`), chạy tới tọa độ Boss và ưu tiên tiêu diệt đúng Boss mục tiêu (`st_<bossId>_`, không bị `autoSkipBoss` hay `autoPriority: 'blue'` bỏ qua).
  - **Cân bằng Boss Sát Thủ (2026-12-12):** cấp nhận vẫn `≥ 80`. Boss có 2 bậc: cấp `80–89` gặp boss cấp `80` (map 321, 225), cấp `90+` gặp boss cấp `90` (map 93, 75, 340); nhận ngẫu nhiên đúng bậc. HP = Sinh lực quái thường cùng cấp × `12` (≈245k / ≈309k), sát thương × `3–4,5`, kháng `15%` (`satThuBossStats` trong `packages/shared/src/activities/satthu.ts`). Thiết kế cho tổ đội 3–4 người; solo quá khó thì hủy nhiệm vụ hoặc tổ đội.
  - **Phối hợp đội Sát Thủ qua chat tại chỗ & bubble (2026-12-13):**
    - Chat tại chỗ `C2S.say` / `S2C.said` (`SAY`, tầm `700` iso px, giãn nhịp `1200ms`, hiển thị bubble trên đầu nhân vật ở `ActorView` trong `5s` và ghi log `[Quanh đây]`).
    - Server bổ sung `satthuAssist` (nhận cùng boss với chủ nhiệm vụ đang đứng trong tầm nghe) và cửa sổ thưởng `60s` (`SATTHU_REWARD_RANGE = 1500`) cho người cùng mục tiêu từng đứng gần boss trước khi boss chết.
    - `tools/bots/runner/SatThuParty.ts` (`SatThuPartyCoordinator`): bot hô tuyển `1–3` bot trợ giúp (tổng đội `2–4` người, ghép chéo cả bậc 80 và 90) ở thành (bỏ qua bot bày sạp, ngoài bãi, instance, `< 80`), ưu tiên ghép vào phiên đang tuyển cùng thành trước khi mở mới, đứng đội hình vòng tròn cách đều `≥ 50` px (`computeFormationPositions`), xuất phát nhanh sau `10s` khi không còn bot rảnh khác. Nếu quá `3` phút không tìm đủ đội hoặc nhiệm vụ bị hủy vì quá khó (Sát Thủ / Dã Tẩu), bot chủ động hủy nhiệm vụ (`satthuCancel` / `datauCancel`) và chuyển sang chế độ luyện công trong `1` tiếng (`questGrindUntil` trong `BotClient.ts`, tạm tắt `autoSatThu`/`autoDaTau`/`autoVuotAi`), hết `1` tiếng tự quay lại làm nhiệm vụ bình thường. Đẩy nhiệm vụ Sát Thủ riêng của helper vào hàng đợi tuần tự (đổi công), dịch chuyển và lập đội tại map boss (`AutoPlay` ưu tiên `partySatThuBossId` kể cả khi bật `autoFollowLeader`), xử lý hồi sinh/bỏ cuộc (`helperMaxDeaths = 2`, `ownerMaxDeaths = 3`) và hủy khi `< 2` người.
  - **Dã Tẩu:** `autoDaTau` (mặc định tắt), `autoDaTauReward` (`'exp' | 'money' | 'item' | 'random'`, mặc định `'exp'`), `autoDaTauBuySmith` (mặc định bật — tự tới Thợ Rèn mua vật phẩm nhiệm vụ nếu Thợ Rèn có bán và đủ tiền) và `autoDaTauBuyStall` (mặc định bật — tự tìm mua vật phẩm nhiệm vụ tại sạp hàng người chơi/bot khác), cấu hình trong tab **Nhiệm vụ**. Xem chi tiết loại nhiệm vụ thu thập tại [Nhiệm vụ Dã Tẩu](da-tau.md).
- **Thứ tự ưu tiên khi bật nhiều nhiệm vụ:** Đang trong phòng Vượt Ải → Vượt Ải (đúng giờ báo danh) → Săn Boss Sát Thủ → Dã Tẩu → Luyện công thường (không kích hoạt khi đang trên thuyền Phong Lăng Độ hoặc trong chiến trường Tống Kim).
- **Ràng buộc thực tế Dã Tẩu tại NPC trong thành (`ActivityManager.requireNearDaTauNpc`):** server chỉ cho phép nhận (`datauAccept`) và trả (`datauComplete`) khi nhân vật đang ở trong thành thị an toàn (`MAPS[id].safe`) có NPC **Bạch Bào Tẩu (Dã Tẩu)** và đứng trong bán kính `DATAU_NPC_RANGE = 180` iso px quanh NPC.
- **Vòng đời tự động trong `AutoPlay.handleDaTau()`:**
  1. Nếu chưa có nhiệm vụ hoặc đã hoàn thành tiến độ: tự về thành (`goTown`), chạy tới sát NPC Dã Tẩu (`move`, tự lên ngựa nếu xa), rồi gửi `datauAccept` hoặc `datauComplete` (theo `autoDaTauReward`) với giãn nhịp chống vượt ngưỡng `30 msg/s`.
  2. Nếu đang làm nhiệm vụ chưa xong: tiếp tế trong thành (mua thuốc/bán đồ nếu bật), sau đó tự dịch chuyển tới bản đồ nhiệm vụ (`teleport(q.mapId)`) hoặc ra bãi luyện công (`train`) đối với nhiệm vụ tích lũy EXP/Ngân lượng, tìm quái toàn map nhiệm vụ cho tới khi đủ tiến độ rồi quay về thành trả và nhận tiếp nhiệm vụ mới.

## Hai chế độ bơm máu — USER 2026-12-02

- **Tùy chọn cài đặt (`AutoSettings`):** `autoHpMode` (`'normal' | 'burst'`, mặc định `'normal'`) và `autoHpBurstCount` (`2 | 3`, mặc định `2`), cấu hình trong tab **Thuốc** của `AutoWindow` (dùng chung Web/Desktop/Mobile và `BotPanel`).
- **Chế độ 1 (`normal`, mặc định):** uống 1 bình khi Sinh lực dưới `autoHp`%, chờ hết thời gian bơm (`potionMs + POTION_SLACK_MS`) mới uống bình tiếp theo (trừ khi máu tụt dưới `autoHp / 2`% thì kích hoạt `rush` cách `POTION_RUSH_GAP_MS = 500 ms`).
- **Chế độ 2 (`burst`):** khi Sinh lực dưới `autoHp`%, cho phép bơm liên tục `2–3` bình (`autoHpBurstCount`) cách nhau `POTION_BURST_GAP_MS = 150 ms` trong cùng một đợt (tận dụng các pump độc lập cộng dồn trên server trong `apps/server/src/world/systems/potions.ts`) để giảm sốc sát thương; nếu máu hồi lên đạt ngưỡng thì dừng ngay không uống thừa, và tốc độ gửi gói `C2S.use` luôn xa dưới giới hạn `30 msg/s`. Nội lực (`autoMp`) vẫn giữ nguyên 1 bình/lượt.

## Tự động di chuyển dò tìm quái khi không có quái quanh đây — USER 2026-12-03

- **Bối cảnh:** Server đồng bộ thực thể theo bán kính AOI (`AOI_ACTOR_ENTER = 1850`, `AOI_ACTOR_LEAVE = 2150`), nên khi không có quái trong vùng nhìn thấy, `AutoPlay.pickTarget()` trả về rỗng.
- **Cơ chế tuần tra có hướng (`AutoPlay.roamForTargets`):**
  - Có thể bật/tắt bằng tùy chọn **Tự động dò đường khi không có quái** (`autoRoam`, mặc định `true`) trong tab **Bãi luyện** (`AutoWindow`) và `BotPanel`.
  - Kích hoạt khi `autoRoam !== false`, không đang đi theo đội trưởng (`autoFollowLeader`), `(opts.autoSeek || daTau.activeQuest || inVuotAiCombat)` và `(opts.autoMonster !== false || !!opts.autoPk)` mà không có mục tiêu hợp lệ trong tầm nhìn.
  - Chọn một hướng đi (`roamHeading`) và gửi lệnh di chuyển tới điểm cách nhân vật `AUTO_ROAM_STEP = 1100` iso px (tự lên ngựa nếu `> AUTO_MOUNT_TRAVEL_DIST = 450`), cập nhật `this.anchor` theo vị trí di chuyển để tiếp tục dò nhặt đồ.
  - Khi gần tới điểm đích (`<= AUTO_ROAM_ARRIVE_DIST = 140`) hoặc hết thời gian chặng (`AUTO_ROAM_LEG_MAX_MS = 6500`), giữ hướng tiến tới với độ lệch nhẹ (`±30°`). Nếu đứng kẹt quá `AUTO_ROAM_STALL_MS = 1800` ms, tự đổi hướng gắt (`108°–171°`, luân phiên trái/phải) để tránh tường/vật cản.
  - Nếu có `host.mapId?.()`, tự giới hạn điểm đến trong lề bản đồ `MAPS[mapId].raw.size` và bẻ hướng về phía trung tâm bản đồ khi chạm biên.
  - Giãn nhịp gửi lệnh di chuyển tối thiểu `AUTO_ROAM_MOVE_GAP_MS = 1000` ms (`<= 1 gói/giây`, an toàn tuyệt đối dưới ngưỡng `30 msg/s`). Ngay khi phát hiện mục tiêu hoặc nhặt đồ ưu tiên, trạng thái `roam` tự hủy để đánh/nhặt ngay lập tức.

## Luôn đi theo đội trưởng (`autoFollowLeader`) — USER 2026-12-03

- **Tùy chọn cài đặt (`AutoSettings`, tab Bãi luyện):**
  - **Tự mời tổ đội (`autoInviteTeam`, mặc định tắt):** Khi bật, ở ngoài vùng an toàn (không trong Tống Kim và không đang bày sạp), Auto tự mời người chơi sống chưa có đội gần nhất cùng bản đồ nếu bản thân chưa có đội hoặc đang là đội trưởng còn chỗ (`< MAX_TEAM`), giãn nhịp `5s`/lần và `60s`/tên (`< 30 msg/s`).
  - **Luôn đi theo đội trưởng (`autoFollowLeader`, mặc định tắt)** và thanh trượt **Phạm vi quanh đội trưởng (`autoFollowLeaderRadius`, `150..1200`, mặc định `500` iso px)**.
  - **Tìm bãi vắng (`autoFindQuietSpot`, mặc định tắt):** Khi bật (và không bật `autoFollowLeader`), Auto kiểm tra trong bán kính `750` iso px quanh nhân vật: chỉ khi không đang dở đánh mục tiêu (`!engaged`), có từ `3` người chơi/bot trở lên không cùng tổ đội, số người lạ nhiều hơn đồng đội (`outsiders >= 3 && outsiders > allies`) **và** lượng quái sống xung quanh ít hơn sức chứa (`mobs < outsiders + 2`), Auto mới tạm dừng đánh và dò đường chạy ngược hướng đám đông để tìm bãi vắng khác (kèm cooldown `25s` sau mỗi lần né để tránh hai bên lắc qua lại, giãn nhịp qua `roamForTargets`, `< 30 msg/s`). Nếu quái vẫn dồi dào hoặc đa phần là đồng đội cùng tổ đội thì vẫn đứng đánh bình thường.
- **Cách hoạt động (`AutoPlay` + `WorldScene` / `BotClient`):**
  - Chỉ áp dụng cho thành viên trong tổ đội (tự bỏ qua nếu không có đội hoặc chính mình là đội trưởng `teamLeader`). Xác định tọa độ đội trưởng cùng map từ danh sách thực thể trong AOI hoặc fallback qua `mapMarkers` (`host.teamLeaderPos()`).
  - Trong phạm vi cho phép quanh đội trưởng, nhân vật đánh quái/nhặt đồ bình thường nhưng giữ `anchor` và bán kính tìm mục tiêu trong `autoFollowLeaderRadius` (tắt `roam` để không đi lạc), đồng thời bỏ qua nhiệm vụ riêng (`autoVuotAi`, `autoSatThu`, `autoDaTau`), bỏ qua tự chuyển map khi lên cấp (`autoMap`) và không tự về thành mở sạp hàng (`BotStallMarket`) khi đang theo đội trưởng. Kịch bản bot mặc định bật `autoFollowLeader: true` với bán kính `300` iso px (nằm trong khoảng `200–400` px).
  - Khi đội trưởng di chuyển khiến khoảng cách tiến sát biên (`>= max(50, round(autoFollowLeaderRadius * 0.85))`), Auto tạm ngưng đánh quái/dò đường, tự lên ngựa nếu xa (`> 450`) và di chuyển về phía đội trưởng (giãn nhịp `AUTO_FOLLOW_LEADER_MOVE_GAP_MS = 350 ms`, xa dưới `30 msg/s`) cho tới khi vào trong phạm vi `<= AUTO_FOLLOW_LEADER_ARRIVE_DIST = 30` iso px, sau đó lập tức tiếp tục đánh quái.

## Tự hủy & đổi nhiệm vụ Dã Tẩu khi quá khó hoặc bị kẹt

- **Trọng thương `3` lần (`AUTO_DATAU_MAX_DEATHS = 3`):** Nếu bật `autoDaTau` và nhân vật bị quái đánh trọng thương `3` lần trong lúc làm cùng một nhiệm vụ Dã Tẩu trên bản đồ nhiệm vụ (không mất bộ đếm khi hồi sinh/đổi map), `AutoPlay` tự động hủy nhiệm vụ hiện tại (dùng `datauCancelShxt` nếu có đủ `100` Mảnh Sơn Hà Xã Tắc để giữ chuỗi, ngược lại dùng `datauCancel`) và quay về gặp Dã Tẩu nhận nhiệm vụ mới.
- **Không tìm mua được vật phẩm (Phương án A):** Với nhiệm vụ `item`, khi Thợ Rèn không bán / không đủ ngân lượng và đã kiểm tra hết sạp hàng ở cả 3 thành (`78` Tương Dương, `37` Biện Kinh, `1` Phượng Tường) vẫn không mua được, `AutoPlay` tự hủy ngay nhiệm vụ thay vì lặp vòng về thành ↔ ra bãi.
- **Quá hạn không tăng tiến độ (`AUTO_DATAU_STALL_TIMEOUT_MS`):** Nếu tiến độ nhiệm vụ đứng yên liên tục quá `5 phút` (`kill`, `exp`, `money`, `item`) hoặc `10 phút` (`map_find`), `AutoPlay` tự động hủy để đổi nhiệm vụ khác.
- Server (`ActivityManager`) ghi nhớ `mapId` vừa hủy của nhân vật và truyền `avoidMapId` vào `rollDaTauQuest()` để tránh giao lại đúng bản đồ quá khó đó ở lượt kế tiếp.

## Tài liệu liên quan

- [Rao bán, kênh Mua bán và Kim nguyên bảo](rao-ban.md): tin gắn vật phẩm, tiêu chí bot rao và thanh toán.
- [Hướng dẫn bot](bots-guide.md), [thiết kế bot](bots.md): roster, template và kịch bản chạy.
