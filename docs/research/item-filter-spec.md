# Bộ lọc trang bị nâng cao (Item Filter) — đặc tả thiết kế

> **Trạng thái: đề xuất, chưa triển khai.** Tài liệu này là bản đặc tả để người dùng duyệt trước khi viết mã.
> Phần "đã xác minh" là điều đọc được từ mã hiện tại; phần "đề xuất" là thiết kế mới (CHỌN).
> Liên quan: [docs/auto.md](../auto.md), [docs/rao-ban.md](../rao-ban.md), [market-pricing-plan.md](market-pricing-plan.md).

## 1. Mục tiêu

Một **module thuần dữ liệu** trả lời câu hỏi: *"món trang bị này có khớp tiêu chí nào của tôi không, và khớp ở mức nào?"*

Module phải dùng lại được cho nhiều mục đích mà **không biết** mục đích đó là gì:

| Nơi dùng | Câu hỏi nó đặt ra | Dùng kết quả để |
|---|---|---|
| Auto — nhặt đồ | Món dưới đất có đáng nhặt không? | nhặt hoặc bỏ qua |
| Auto — dọn túi / bán NPC | Món trong túi nên giữ hay bán? | giữ / bán NPC |
| Bot — tìm đồ | Món này tốt hơn món đang mặc không? | quyết định mặc / giữ |
| Bot — rao bán, định giá | Món này thuộc nhóm nào, hệ số giá bao nhiêu? | đầu vào công thức giá |
| Người chơi thật | Đánh dấu / ẩn món theo tiêu chí tự đặt | tự giữ, tự bán, tự định giá |
| Công cụ dev (sau này) | Thống kê tỉ lệ món "xịn" rơi ra | báo cáo |

Nguyên tắc: **bộ lọc chỉ đánh giá, không hành động.** Hành động (nhặt, bán, rao) do nơi gọi quyết định từ kết quả.

## 2. Hiện trạng đã xác minh

- Món đồ có `magic: MagicLine[]` với `MagicLine = [attr, value, hidden?]`; dòng ẩn (`hidden = 1`) là dòng 2, 4, 6 (`packages/shared/src/items/items.ts`, `magic.ts`).
- Dòng ẩn chỉ có tác dụng khi ngũ hành kích hoạt: `activeHidden(equip, slot, charSeries)` và `activeLines(item, active)` trong `magic.ts` (🟡 luật suy luận, chưa xác minh với engine gốc).
- Khoảng giá trị hợp lệ của từng thuộc tính: `magicRange(attr, prefix)` trong `magic.ts`, nguồn `magicattrib.gen.ts`. Đồ hoàng kim có dòng cố định ở `def.gold.lines`.
- Tên hiển thị thuộc tính: `attrText(attr, value)` trong `items/describe.ts`.
- Auto đang có đúng **một luật cứng** để giữ đồ xanh: `botTradeReasons(item)` trong `packages/shared/src/bots/social.ts` (hơn 5 dòng, hoặc dòng ẩn hiếm/gần max). Dùng trong `AutoPlay.sellJunk` qua `autoKeepValuable`.
- Hai lựa chọn `autoSellAllBlue` và `autoKeepValuable` loại trừ nhau (`auto/settings.ts`).
- Auto quyết định nhặt ở `AutoPlay.wanted()` chỉ dựa vào `def` và `q` (chất lượng).
- **Điểm vướng quan trọng:** món nằm dưới đất chỉ có `def`, `q`, `x`, `y`… — schema `Ground` **không** mang dòng thuộc tính; "món thật vẫn ở server" (`apps/server/src/net/schema.ts`). Xem mục 8.

Giới hạn khoảng giá trị thật (đã kiểm với `MAGIC_ATTRIBS`), để giao diện chặn nhập vượt max:

| Thuộc tính | Dòng | Khoảng | Loại đồ |
|---|---|---|---|
| `stealmanaenhance_p` (hút nội lực) | prefix | 1–10 | melee, range |
| `steallifeenhance_p` (hút sinh lực) | prefix | 1–10 | melee, range |
| `attackspeed_v` (tốc đánh) | prefix | 10–30 | melee, range |
| `fasthitrecover_v` (phục hồi) | prefix | 20–40 | armor |
| `fastwalkrun_p` (tốc chạy) | prefix | 10–40 | boot |
| `addcolddamage_v` (băng sát ngoại) | suffix | 1–100 | melee, range |
| `addcoldmagic_v` (băng sát nội) | suffix | 1–200 | melee, range |
| `stuntimereduce_p` / `poisontimereduce_p` / `freezetimereduce_p` | suffix | 20–40 | mọi loại |
| `allres_p` (kháng tất cả) | prefix | 1–20 | amulet |
| `addphysicsdamage_p` | prefix | 5–100 | melee, range |

Các số này **không** được chép vào bộ lọc: module luôn đọc từ `magicRange` để không lệch khi bảng thay đổi.

## 3. Mô hình dữ liệu

Cấu trúc cây, thuần JSON, tuần tự hóa được (lưu DB, file kịch bản bot, preset xuất/nhập).

```
ItemFilter
 ├─ version: 1
 ├─ name?: string
 └─ slots: { [loại ô]: FilterGroup[] }       // loại ô: weapon | armor | helm | boot | belt | cuff | amulet | ring | pendant ...

FilterGroup                                    // các group trong cùng ô nối bằng OR
 ├─ id: string
 ├─ label?: string                             // "Vũ khí hút sinh lực", chỉ để hiển thị
 ├─ tier?: number                              // mức: 1 Tốt · 2 Rất tốt · 3 Cực phẩm (xem mục 6)
 ├─ tags?: string[]                            // nhãn tự do cho nơi gọi lọc/phân loại, ví dụ ["keep","sell"]
 ├─ match?: { series?: number[]; level?: [min?, max?]; quality?: 'blue'|'gold'|'any' }   // điều kiện chung
 └─ conditions: Condition[]                    // nối bằng AND

Condition
 ├─ attr: string                               // tên thuộc tính trong magic ('attackspeed_v'...)
 ├─ op: '>=' | '>' | '=' | '<=' | '<'
 ├─ value: number
 ├─ line?: 'any' | 'visible' | 'hidden'        // dòng hiện (1,3,5) hay dòng ẩn (2,4,6); mặc định any
 └─ onlyWhenActive?: boolean                   // dòng ẩn chỉ tính khi đang sáng (xem mục 5)
```

Vài quy ước:
- **Chọn nhiều thuộc tính cùng tên** (một món có hai dòng cùng `attr`): điều kiện khớp nếu **có ít nhất một dòng** thỏa; không cộng gộp giá trị các dòng.
- `op` mặc định `>=` ở giao diện, vì "tối thiểu bao nhiêu" là cách nghĩ thông thường.
- Group rỗng `conditions` bị từ chối khi lưu (sẽ khớp mọi món — nguy hiểm).
- Không lồng group trong group. Chỉ có hai tầng "AND trong group, OR giữa group" như đã thống nhất; đủ cho nhu cầu và dễ giải thích cho người dùng.

## 4. API của module

Đặt ở `packages/shared/src/items/filter/` (TS thuần, không Phaser/Colyseus/DOM — đúng quy ước `shared`). Chia thành các file nhỏ, mỗi file một việc.

```
filter/
 ├─ types.ts        ItemFilter, FilterGroup, Condition, FilterResult
 ├─ validate.ts     kiểm hợp lệ + chuẩn hóa (chặn vượt max, thuộc tính không tồn tại, group rỗng)
 ├─ evaluate.ts     evaluateItem(item, filter, ctx) → FilterResult
 ├─ presets.ts      các bộ lọc mẫu (vũ khí hút sinh lực, giày 40%, ...) dùng làm khởi đầu
 ├─ describe.ts     chuyển group thành câu tiếng Việt để hiện trong UI / log
 └─ index.ts
```

Hàm chính:

```ts
interface FilterContext {
  charSeries?: number;          // hệ bản mệnh (để xét dòng ẩn sáng); -1 / bỏ trống = không biết
  equip?: Equipment;            // trang bị đang mặc, để mô phỏng "nếu mặc món này thì dòng ẩn có sáng không"
  slot?: EquipSlot;             // ô mà món này sẽ vào (nếu đã biết)
}

interface FilterResult {
  matched: boolean;
  groups: { id: string; label?: string; tier?: number; tags?: string[] }[];  // mọi group khớp
  best?: { id: string; tier?: number };                                     // group mức cao nhất
  reasons: string[];            // ["Tốc độ đánh 30", "Hút sinh lực 7%"] để log / chat
}

evaluateItem(item: Item, filter: ItemFilter, ctx?: FilterContext): FilterResult
validateFilter(filter: unknown): { ok: true; filter: ItemFilter } | { ok: false; errors: string[] }
```

Đặc điểm cần giữ:
- **Hàm thuần**, không đọc trạng thái toàn cục, không ghi gì. Cùng đầu vào cho cùng đầu ra → test dễ.
- Trả về **danh sách group khớp và `tags`**, không trả "hãy nhặt / hãy bán". Nơi gọi tự đọc `tags` hoặc `tier`.
- Không phụ thuộc Auto. `AutoPlay` chỉ là một người gọi.
- Đồ không có `magic` (đồ trắng) → `matched: false`, không lỗi.

## 5. Dòng ẩn và ngũ hành

Đây là chỗ dễ sai nhất. Băng sát, giảm choáng, giảm độc đều là **dòng ẩn**; một dòng ẩn chưa sáng thì không có tác dụng thật.

- `onlyWhenActive: true` (mặc định bật cho điều kiện thuộc dòng ẩn): điều kiện chỉ tính khi dòng đó nằm trong `activeLines(item, activeHidden(equip, slot, charSeries))`.
- Cần `ctx.equip`, `ctx.slot`, `ctx.charSeries`. Nếu thiếu → không đủ thông tin, module trả `matched` theo chế độ chọn được:
  - `unknownActive: 'assume-lit'` — coi như sáng (dùng khi nhặt đồ, chưa biết sẽ mặc ở đâu);
  - `unknownActive: 'assume-dark'` — coi như tối (dùng khi đánh giá để mặc chắc chắn).
- Với món dưới đất hoặc món trong túi (chưa mặc), nơi gọi truyền `equip` hiện tại và `slot` dự kiến để mô phỏng "mặc thử".
- Lưu ý: luật sáng dòng ẩn hiện là suy luận (🟡). Bộ lọc kế thừa độ tin cậy của `activeHidden`; nếu luật đổi thì bộ lọc tự đúng theo.

## 6. Mức (tier) và nhãn (tags)

Hai trường tùy chọn này là điểm nối với các tính năng sau, nhưng module **không diễn giải** chúng:

- `tier`: số nguyên do người cấu hình đặt (ví dụ 1 Tốt / 2 Rất tốt / 3 Cực phẩm). Định giá sau này đọc `best.tier` để chọn hệ số; nhặt đồ có thể chỉ cần `matched`.
- `tags`: chuỗi tự do. Ví dụ `keep` (giữ để dùng), `sell` (đáng rao bán), `junk`. Nơi gọi quy ước cho riêng mình.
- Nếu không đặt `tier` / `tags`, bộ lọc vẫn hoạt động như phép "có khớp hay không".

Nhờ đó cùng một cấu hình phục vụ ba việc: Auto chỉ hỏi `matched`; bot hỏi `tags` để chọn giữ/bán; định giá hỏi `tier`.

## 7. Cấu hình lưu ở đâu

| Đối tượng | Nơi lưu | Ghi chú |
|---|---|---|
| Người chơi thật | theo nhân vật, cùng chỗ `CharacterRecord.auto` | mỗi nhân vật một bộ lọc; đồng bộ như các cài đặt Auto khác |
| Bot | trong file kịch bản (`tools/bots/data/*.json`) hoặc template | `auto.itemFilter` cạnh các cờ Auto hiện có |
| Mẫu dùng chung | `presets.ts` | chỉ là điểm khởi đầu, người dùng sao chép rồi sửa |

Giới hạn để tránh phình dữ liệu: tối đa 12 loại ô × 8 group × 8 điều kiện (kiểm trong `validateFilter`). Số cụ thể là CHỌN, có thể đổi.

## 8. Tích hợp với Auto

Chia hai điểm quyết định, khác nhau ở **thông tin có sẵn**.

### 8.1 Bán / giữ đồ trong túi (làm trước, dễ)

Tại `AutoPlay.sellJunk`: món trong túi có đủ `magic`. Thêm lựa chọn "dùng bộ lọc nâng cao":

- Món xanh **khớp** bộ lọc → giữ (không đẩy vào danh sách bán).
- Món xanh **không khớp** → hành vi cũ (`autoSellBlue`).
- Giữ nguyên quy tắc không bán hoàng kim, thuốc, bí kíp, ngựa, lệnh bài.
- `autoKeepValuable` (luật cứng cũ) giữ làm **preset mặc định** của bộ lọc: chuyển `botTradeReasons` thành một bộ group sẵn, để người dùng cũ không đổi hành vi.

### 8.2 Nhặt đồ dưới đất (khó hơn — cần quyết định)

`AutoDrop` và schema `Ground` **không có dòng thuộc tính**, nên không thể lọc trước khi nhặt nếu giữ nguyên. Ba phương án:

| Phương án | Cách làm | Ưu | Nhược |
|---|---|---|---|
| **A. Nhặt rồi lọc** | Nhặt theo `q` như cũ; lọc trong túi để giữ/bán | Không đổi giao thức, làm ngay | Vẫn nhặt cả đồ rác, tốn ô túi |
| **B. Gửi tóm tắt dòng xuống client** | Server thêm vào `Ground` một trường gọn (ví dụ danh sách `attr:value` đã mã hóa) | Lọc được trước khi nhặt; đúng ý "biết cái nào tốt" | Đổi schema `Ground`, tăng băng thông; mỗi món rơi có thêm dữ liệu cho mọi client trong tầm nhìn |
| **C. Hỏi server** | Client gửi `C2S` yêu cầu xem trước một món dưới đất | Không phình schema | Thêm gói tin; phải giãn nhịp `< 30 msg/s` (AGENTS §3.8) và test |

**Đã chốt (người dùng chọn A):** nhặt rồi lọc; B/C để sau nếu cần. Lý do ban đầu: **làm A ngay** cùng 8.1 (giá trị lớn, rủi ro thấp). **B** cân nhắc sau, chỉ gửi tóm tắt cho **đồ xanh/hoàng kim** (đồ trắng không cần), và giới hạn theo AOI như `Ground` hiện đã dùng `.view()`. Cần người dùng chọn trước khi làm phần nhặt-theo-lọc.

Dù chọn phương án nào, **module lọc không đổi** — chỉ khác nơi gọi và dữ liệu đưa vào. Đó là lý do tách module.

## 9. Giao diện

Theo [docs/tools-ui-ux-guidelines.md](../tools-ui-ux-guidelines.md) cho phần công cụ bot; cửa sổ Auto của người chơi dùng bộ kit UI hiện có.

- Chọn loại ô (tab hoặc danh sách) → danh sách group → mỗi group là một khối có nhiều dòng điều kiện.
- Mỗi điều kiện: ô chọn thuộc tính (chỉ thuộc tính hợp lệ cho loại ô đó), toán tử, ô nhập số.
- **Ô nhập số hiện khoảng `min–max` thật** cạnh ô, lấy từ `magicRange`; nhập vượt max → báo lỗi tại chỗ và **không cho lưu** (yêu cầu đã chốt).
- Nút "Thêm group" (OR) và "Thêm điều kiện" (AND). Có nhãn rõ "Tất cả điều kiện phải đúng" / "Chỉ cần một nhóm đúng".
- Hiện câu mô tả tiếng Việt sinh từ `describe.ts` để người dùng kiểm tra bằng mắt.
- Nút "Chọn mẫu" nạp preset; nút xuất/nhập JSON để chia sẻ.
- Dùng được trên Web / Desktop / Mobile: vùng bấm ≥ 44 px, không phụ thuộc hover.
- Không gửi gì lên server khi người dùng đang gõ; chỉ gửi khi lưu (một gói duy nhất, tránh vượt giới hạn tin nhắn).

## 10. Kiểm thử

Test thuần trong `tests/item-filter.test.ts`:

1. `validateFilter` từ chối: giá trị vượt `magicRange`, thuộc tính không có ở loại ô đó, group rỗng, vượt giới hạn kích thước.
2. `evaluateItem` — AND trong group, OR giữa group, nhiều dòng cùng `attr`.
3. Dòng ẩn: sáng / không sáng theo `activeHidden` với vài tổ hợp ngũ hành; hai chế độ `unknownActive`.
4. Đồ trắng, đồ không có `magic`, hoàng kim (`def.gold.lines`).
5. Preset "luật cứng cũ" cho cùng kết quả với `botTradeReasons` trên một tập mẫu đủ đa dạng (đảm bảo không đổi hành vi người dùng cũ).
6. Round-trip JSON: tuần tự hóa rồi nạp lại bằng nhau.
7. Tích hợp `AutoPlay.sellJunk`: món khớp được giữ, không khớp bị bán, số lệnh bán gộp một gói (`sellBatch`), không vượt `< 30 msg/s`.

## 11. Thứ tự triển khai đề xuất

1. `types.ts`, `validate.ts`, `evaluate.ts`, `describe.ts` + test thuần (chưa đụng Auto).
2. `presets.ts` gồm preset tương đương `botTradeReasons`.
3. Nối vào `AutoPlay.sellJunk` (8.1) + cài đặt lưu theo nhân vật + giao diện cửa sổ Auto.
4. Nối vào bot (kịch bản JSON + `BotPanel`).
5. Quyết định phương án nhặt-theo-lọc (8.2) rồi làm B hoặc C nếu được duyệt.
6. Dùng `tier`/`tags` cho định giá (việc riêng, sau khi có số đo — xem `market-pricing-plan.md`).

Mỗi bước tự đứng được và có thể dừng ở đó.

## 12. Câu hỏi còn mở

1. ~~Phương án nhặt đồ ở 8.2~~ — **đã chốt A** (nhặt rồi lọc).
2. `unknownActive` mặc định khi nhặt đồ: coi dòng ẩn là sáng hay tối?
3. Giới hạn kích thước bộ lọc (12 ô × 8 group × 8 điều kiện) có đủ không?
4. Có cho người chơi thật xuất/nhập JSON bộ lọc ngay từ đầu không, hay chỉ bot?
5. `autoKeepValuable` cũ: giữ song song với bộ lọc mới, hay thay hẳn bằng preset?

## 13. Ngoài phạm vi

- Công thức định giá, mốc thu nhập lưu DB, bảng thưởng Tống Kim: việc riêng, cần số đo trước (xem `market-pricing-plan.md`).
- Tự chế tạo / sắp xếp trang bị theo bộ lọc.
- Học giá thị trường từ lịch sử giao dịch (chưa triển khai, theo `market-pricing-plan.md`).
