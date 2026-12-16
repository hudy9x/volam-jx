# Hệ thống Bang hội tối giản (Nền tảng Công Thành Chiến)

> Tài liệu thiết kế và đặc tả kỹ thuật cho tính năng Bang hội trong `jx-system-online`. Phạm vi tập trung vào **3 khối lõi** để vận hành Bang hội và làm nền triển khai trực tiếp **Công Thành Chiến**, đồng thời đặt các ngưỡng ở mức cơ bản/thấp nhất để bang mới lập đạt `>= 20` thành viên có thể tham gia hoạt động ngay.

## 1. Phạm vi triển khai & Phần lược bỏ có chủ đích

### 3 khối lõi được triển khai
1. **Lõi Bang hội (`shared` + `server` + `SQLite`):**
   - Tạo & giải tán bang hội; chọn Trận doanh (`Chính phái` / `Trung lập` / `Tà phái`).
   - 3 cấp chức vụ: **Bang chủ** (`leader`), **Trưởng lão** (`elder`), **Thành viên** (`member`).
   - Tuyển & quản lý thành viên: mời theo tên, xin gia nhập, duyệt/từ chối đơn, phong/hạ Trưởng lão, nhường Bang chủ, đuổi thành viên, tự rời bang.
   - **Ngân quỹ Bang** duy nhất (nạp từ hành trang, rút về hành trang Bang chủ, đóng phí Công Thành, nhận thuế thành thị).
   - Lưu trữ bền vững trên SQLite (`tongs`, `tong_members`, `tongId` trên `characters`).
2. **Nhận diện & Giao tiếp (`client` + `server`):**
   - Kênh chat **Bang hội** (`ch: 'tong'`) phát cross-room riêng cho thành viên cùng bang.
   - Hiển thị `<Tên Bang> - <Chức vụ>` trên đầu nhân vật (`ActorView`) và đổi màu tên nhân vật theo Trận doanh của bang.
   - Hiển thị `Tên bang · Chức vụ` tại ô **Xưng hiệu** trong cửa sổ Nhân vật (`F3`) và thêm dòng **Bang hội** trong cửa sổ **Xem nhân vật**.
   - Cửa sổ **Bang hội** 2 tab: **Thông tin & Quỹ** và **Thành viên** (kèm form Tạo bang / Danh sách bang khi chưa có bang).
3. **Đầu nối Công Thành Chiến (`combat` + `city-tax`):**
   - Quy tắc chiến đấu nhận `tongId` (`cityWarMode`: cùng bang = đồng minh, khác bang = địch; chế độ `Chiến đấu` mặc định không đánh người cùng bang).
   - Quyền đăng ký Công Thành Chiến (Bang chủ / Trưởng lão, kiểm tra sĩ số `>= 20` thành viên, trừ phí từ Ngân quỹ Bang).
   - Chủ thành (`cityId -> ownerTongId`) đồng bộ với `city_treasuries` (`governorTongId`, `governorGuild`, `governorCharId`, `governorName`) và cho phép Bang chủ thu toàn bộ kho thuế thành đang chiếm về Ngân quỹ Bang.

### Phần lược bỏ có chủ đích (để mở rộng ở pha sau)
- Khảo nghiệm bang 72 giờ / tối thiểu 16 thành viên để tồn tại.
- Tín vật Nhạc Vương Kiếm, điểm Thống soái, điều kiện xuất sư.
- 7 Tác phường, 6 Đặc kỹ bang, điểm cống hiến cá nhân, mục tiêu tuần, quỹ kiến thiết / quỹ chiến bị tách riêng.
- Bản đồ lãnh địa riêng (`586–597`) và hệ thống NPC tổng quản tác phường.

---

## 2. Hằng số cấu hình (`TONG_CONFIG`)

Tất cả ngưỡng đặt ở mức cơ bản/thấp nhất để bang mới lập có `>= 20` thành viên tham gia hoạt động & Công Thành Chiến thuận lợi:

| Hằng số | Giá trị | Ý nghĩa |
|---|---:|---|
| `minCreateLevel` | `20` | Cấp tối thiểu để tạo bang |
| `createFee` | `100_000` | Phí lập bang (10 vạn lượng) |
| `requireFaction` | `true` | Phải gia nhập môn phái trước khi lập bang |
| `nameMinLen` / `nameMaxLen` | `2` / `16` | Độ dài tên bang hợp lệ |
| `noticeMaxLen` | `120` | Độ dài thông báo bang |
| `maxMembers` | `200` | Sĩ số tối đa của một bang |
| `maxElders` | `5` | Số Trưởng lão tối đa |
| `minActivityMembers` | `20` | **Mốc thành viên tối thiểu** để bang tham gia hoạt động bang & Công Thành Chiến |
| `cityWarSignUpFee` | `100_000` | Phí đăng ký Công Thành Chiến (10 vạn lượng, trừ từ Ngân quỹ Bang) |
| `minFundTransfer` | `10_000` | Mức nạp/rút quỹ tối thiểu (1 vạn lượng) |
| `cityTaxShareRate` | `1.0` | Tỷ lệ thu thuế thành thị về Ngân quỹ Bang chủ thành (100%) |

---

## 3. Sơ đồ SQLite & Giao thức

### SQLite (`apps/server/src/account/db.ts`)
- Bảng `tongs (id TEXT PRIMARY KEY, name TEXT NOT NULL, data TEXT NOT NULL)`: lưu `TongRecord` (tên, trận doanh, Bang chủ, quỹ, thông báo, danh sách thành viên, đơn xin gia nhập, danh sách thành đang chiếm `occupyCityIds`, danh sách thành đã đăng ký Công Thành `cityWarRegisteredCities`).
- Bảng `tong_members (char_id TEXT PRIMARY KEY, tong_id TEXT NOT NULL, role TEXT NOT NULL, joined_at INTEGER NOT NULL)` kèm index `idx_tong_members_tong(tong_id)` để tra cứu nhanh theo nhân vật và bang.
- `CharacterRecord.tongId?: string` đồng bộ hai chiều khi tạo/gia nhập/rời/giải tán bang.

### Giao thức (`packages/shared/src/protocol.ts`)
- `C2S.tong` (`TongActionMsg`): `create`, `list`, `apply`, `approve`, `invite`, `acceptInvite`, `leave`, `kick`, `setRole`, `transferLeader`, `disband`, `deposit`, `withdraw`, `setNotice`, `registerCityWar`, `claimCityTax`.
- `S2C.tong` (`TongSnapshotMsg | null`), `S2C.tongList` (`TongSummary[]`), `S2C.tongInvite` (`TongInviteMsg`), `S2C.tongResult` (`TongResultMsg`).
- `Actor` schema (`apps/server/src/net/schema.ts`): thêm `tongId`, `tongName`, `tongRole`.
- `ChatChannel`: mở rộng thêm `'tong'` (`ChatLine.tongId`).

---

## 4. Quy tắc Combat & Chủ thành

- **Combat (`packages/shared/src/combat/rules.ts`):**
  - `CombatantInfo` có thêm `tongId?: string` và `cityWarMode?: boolean`.
  - Khi `cityWarMode` bật: hai người cùng `tongId` không thể đánh nhau (`false`); khác `tongId` (hoặc một bên chưa có bang) có thể đánh nhau (`true`).
  - Ngoài chiến trường (`pvpAllowed`): ở chế độ `Chiến đấu` (`pk === 1`), hai người cùng `tongId` không đánh nhau; chế độ `Đồ sát` (`pk === 2`) vẫn đánh được nếu không cùng tổ đội.
  - Khi nhân vật thuộc bang hội, màu tên (`camp`) được đồng bộ theo Trận doanh của bang (trừ khi đang trong tổ đội theo màu đội trưởng hoặc trong Tống Kim).
- **Chủ thành & Thuế (`packages/shared/src/maps/city-tax.ts`):**
  - Tiền thuế sạp hàng tại 7 thành thị & các thôn trực thuộc tiếp tục ghi nhận vào `city_treasuries`.
  - Khi gán chủ thành (`setCityOwner`), `city_treasuries` cập nhật `governorTongId`, `governorGuild`, `governorCharId`, `governorName` và `TongRecord.occupyCityIds` được đồng bộ.
  - Bang chủ của bang chiếm thành có thể bấm **Thu thuế thành** (`claimCityTax`) để chuyển toàn bộ `taxMoney` tích lũy vào `TongRecord.fund`.

---

## 5. Tạo nhanh & Phân bổ Bang hội trong Bot UI (`npm run bots:ui`)

Trong giao diện Quản lý Bot (`http://localhost:4568`), nút **Quản lý Bang hội** ở thanh tiêu đề mở bảng điều khiển Bang hội (API nội bộ `DEV_TOOLS` tại `/api/dev/tongs*`):
1. **Danh sách Bang hội:** xem tên bang, trận doanh, Bang chủ, sĩ số (`X / 20+`), trạng thái đủ điều kiện Công Thành (`>= 20` người), Ngân quỹ, thành đang chiếm; có thể chọn để quản lý thành viên hoặc giải tán bang.
2. **Tạo nhanh Bang hội:** nhập tên bang, chọn trận doanh, ngân quỹ khởi điểm, chọn **1 bot làm Bang chủ**, và chọn danh sách bot thành viên ban đầu (có nút **Chọn đủ 20 người (1 Bang chủ + 19 thành viên)** hoặc lấy theo các bot đang tick ở bảng chính).
3. **Phân bổ thành viên:** thêm hoặc gỡ bot khỏi bang đang chọn, hỗ trợ chọn nhanh từ bảng chính hoặc bổ sung cho đủ mốc `20` người; đồng bộ ngay lên nhân vật nếu bot đang online.
