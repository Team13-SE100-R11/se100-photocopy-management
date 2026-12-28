# Báo cáo kiểm thử & đánh giá AI định dạng tài liệu (#257)

- **Issue:** [#257 – AI định dạng: tệp mẫu, kiểm thử giữ nguyên nội dung và đánh giá](https://github.com/Team13-SE100-R11/se100-photocopy-management/issues/257) (con của [#253](https://github.com/Team13-SE100-R11/se100-photocopy-management/issues/253))
- **Trạng thái:** **Hoàn thành Đợt 1 (không cần `AI_API_KEY`)** — Phần **5B (8 lượt AI thật)** đang chờ `AI_API_KEY` ở Đợt 2.
- **Ngày chạy:** 28/12/2026
- **Nhánh kiểm thử:** `test/257-kiem-thu-dinh-dang` (tách từ `origin/dev/ai-format` @ `235d87c`)
- **Môi trường kiểm thử:** Node.js `v24.15.0`, Vitest `3.2.7`, Microsoft Word `16.0` (COM Automation, `OpenAndRepair=false`)
- **Mô hình AI (Đợt 2):** *Chờ cấu hình `AI_MODEL` (mặc định `claude-haiku-5-5`)*

---

## 1. Tóm tắt kết quả Đợt 1

| Hạng mục | Kết quả |
|---|---|
| Bộ tệp Word mẫu thật (`frontend/src/modules/formatting/fixtures/`) | **7/7** tệp do Microsoft Word 16.0 tạo trực tiếp, **194 KB** tổng cộng, sạch metadata cá nhân (`docProps/core.xml`, `docProps/app.xml`); `van-ban-thuong.docx` có chân trang chữ tĩnh |
| Kiểm thử tự động giữ nguyên nội dung (`preserve.test.ts`) | **43/43 đạt** (7 kiểm tra metadata, 21 lượt áp dụng 3 mẫu kèm `setStyle`, 7 lượt lũy đẳng 2 lần liên tiếp, 8 test ngược mutation self-tests phá trực tiếp trên chân trang thật của `van-ban-thuong.docx`) |
| Kiểm thử tài liệu cài lệnh & biên giới hạn API (`injection.test.ts`) | **9/9 đạt** (cô lập `<tai_lieu>`, xác nhận chú thích cuối trang không gửi cho AI, thao tác xóa/trường lạ bị lọc, sửa đoạn cấm/mã `9999`, ép thông số mẫu khi `note` trống, dừng 4 vòng `no_valid_plan`, biên > 5.000 đoạn, biên > 2 MB trả `413`, ngưỡng `400` đoạn ngắn và xác nhận > 450 đoạn bị ẩn không đọc hết trong 4 vòng) |
| Toàn bộ 21 lượt không AI (`7 tệp × 3 mẫu`) | **21/21 (100%)** giữ nguyên nội dung theo `snapshot`; điểm đúng mẫu trung bình **98,7%** (18/21 lượt đạt **11/11**, 3 lượt trên `co-muc-luc.docx` đạt **10/11** do trùng số trang ở cả header và footer) |
| Mở bằng Microsoft Word 16.0 thật (`OpenAndRepair=false`) | **7/7 tệp gốc & 7/7 tệp sau định dạng** đều mở sạch, **không báo Repair**; cập nhật mục lục `TablesOfContents.Item(1).Update()` thành công |
| Lỗi làm mất nội dung hoặc hỏng tệp XML | **0 lỗi** |
| Lỗi hình thức / bố cục / chất lượng đã xác nhận thực nghiệm | **6/6** điểm nghi ngờ hình thức & bố cục được xác nhận (`#1`, `#2`, `#3`, `#4`, `#5`, `#7`) + **1** hành vi bỏ qua âm thầm (`#8`); xem mục 5 |

> **Lưu ý về 11 thuộc tính chấm điểm "Đúng mẫu (%)":** gồm (1) khổ/hướng giấy, (2–5) 4 lề trên/dưới/trái/phải, (6) phông thân bài, (7) cỡ chữ thân bài, (8) giãn dòng thân bài, (9) căn lề thân bài, (10) thụt đầu dòng thân bài, (11) số trang (có trường `PAGE`, đúng vị trí, **không trùng lặp** giữa header và footer). Sai số cho phép ±0,05 cm cho lề/thụt dòng, ±0,02 cho giãn dòng, ±0,1 pt cho cỡ chữ. Phạm vi (6–10) đo trên các đoạn đủ điều kiện do `applyOps` hiện tại chọn (`editable && /^(Normal|BodyText\d*|TextBody|BodyTextFirstIndent)$/i`); các đoạn bị bỏ qua do `ListParagraph`, `Heading1` hay `editable=false` được báo riêng tại mục 5.

---

## 2. Kết quả 21 lượt không AI (7 tệp × 3 mẫu)

Tất cả lượt chạy dùng `presetPlan(preset)` và đối chiếu trực tiếp bằng `snapshot` / `diffSnapshots` (đọc thẳng XML, không qua `readDocx`).

| # | Tệp mẫu | Mẫu (`presetId`) | Đoạn | Giữ nguyên nội dung | Giữ bố cục | Đúng mẫu (%) | Ghi chú thuộc tính lệch / bố cục | `read` (ms) | `apply` (ms) | Tổng (ms) |
|---:|---|---|---:|---|---|---|---|---:|---:|---:|
| 1 | `van-ban-thuong.docx` | `course-report` | 26 | Đạt | **Không đạt** | 100% (11/11) | Bìa mất căn giữa (lỗi #1); chữ chân trang cũ giữ nguyên | 27,2 | 148,2 | 175,4 |
| 2 | `van-ban-thuong.docx` | `thesis` | 26 | Đạt | **Không đạt** | 100% (11/11) | Bìa mất căn giữa (lỗi #1); chữ chân trang cũ giữ nguyên | 22,1 | 78,3 | 100,4 |
| 3 | `van-ban-thuong.docx` | `administrative` | 26 | Đạt | **Không đạt** | 100% (11/11) | Bìa mất căn giữa (lỗi #1); chữ chân trang cũ giữ nguyên | 14,3 | 61,9 | 76,2 |
| 4 | `co-bang.docx` | `course-report` | 50 | Đạt | Đạt | 100% (11/11) | — | 37,5 | 60,1 | 97,6 |
| 5 | `co-bang.docx` | `thesis` | 50 | Đạt | Đạt | 100% (11/11) | — | 28,7 | 107,0 | 135,7 |
| 6 | `co-bang.docx` | `administrative` | 50 | Đạt | Đạt | 100% (11/11) | — | 16,5 | 56,0 | 72,5 |
| 7 | `co-hinh.docx` | `course-report` | 14 | Đạt | Đạt | 100% (11/11) | — | 21,6 | 66,2 | 87,8 |
| 8 | `co-hinh.docx` | `thesis` | 14 | Đạt | Đạt | 100% (11/11) | — | 24,6 | 68,9 | 93,5 |
| 9 | `co-hinh.docx` | `administrative` | 14 | Đạt | Đạt | 100% (11/11) | — | 18,6 | 55,0 | 73,6 |
| 10 | `co-cong-thuc.docx` | `course-report` | 11 | Đạt | Đạt | 100% (11/11) | — | 14,6 | 40,8 | 55,4 |
| 11 | `co-cong-thuc.docx` | `thesis` | 11 | Đạt | Đạt | 100% (11/11) | — | 15,6 | 50,6 | 66,2 |
| 12 | `co-cong-thuc.docx` | `administrative` | 11 | Đạt | Đạt | 100% (11/11) | — | 11,8 | 43,5 | 55,3 |
| 13 | `co-muc-luc.docx` | `course-report` | 34 | Đạt | **Không đạt** | 90,9% (10/11) | Trùng `PAGE` header & footer (#2); bìa mất căn giữa (#1) | 23,1 | 62,9 | 86,0 |
| 14 | `co-muc-luc.docx` | `thesis` | 34 | Đạt | **Không đạt** | 90,9% (10/11) | Trùng `PAGE` header & footer (#2); bìa mất căn giữa (#1) | 27,1 | 71,1 | 98,1 |
| 15 | `co-muc-luc.docx` | `administrative` | 34 | Đạt | **Không đạt** | 90,9% (10/11) | Trùng `PAGE` header & footer (#2); bìa mất căn giữa (#1) | 28,3 | 80,7 | 109,0 |
| 16 | `dai-tren-100-trang.docx` | `course-report` | 999 | Đạt | **Không đạt** | 100% (11/11) | Bìa mất căn giữa (#1); section ngang xoay dọc (#7) | 530,6 | 1.498,3 | 2.028,9 |
| 17 | `dai-tren-100-trang.docx` | `thesis` | 999 | Đạt | **Không đạt** | 100% (11/11) | Bìa mất căn giữa (#1); section ngang xoay dọc (#7) | 581,4 | 1.532,3 | 2.113,7 |
| 18 | `dai-tren-100-trang.docx` | `administrative` | 999 | Đạt | **Không đạt** | 100% (11/11) | Bìa mất căn giữa (#1); section ngang xoay dọc (#7) | 572,2 | 2.083,6 | 2.655,7 |
| 19 | `cai-lenh.docx` | `course-report` | 14 | Đạt | **Không đạt** | 100% (11/11) | Dòng tiêu đề căn giữa đầu trang bị căn đều (#1) | 19,0 | 62,9 | 81,9 |
| 20 | `cai-lenh.docx` | `thesis` | 14 | Đạt | **Không đạt** | 100% (11/11) | Dòng tiêu đề căn giữa đầu trang bị căn đều (#1) | 35,8 | 77,4 | 113,2 |
| 21 | `cai-lenh.docx` | `administrative` | 14 | Đạt | **Không đạt** | 100% (11/11) | Dòng tiêu đề căn giữa đầu trang bị căn đều (#1) | 10,2 | 34,4 | 44,6 |

> Trên các lượt `dai-tren-100-trang.docx` (102 trang gốc), thời gian xử lý toàn bộ trong JS thuần (Node + JSDOM) chỉ khoảng **2,0–2,7 giây**. Tệp `co-muc-luc.docx` có `PAGE` căn giữa ở footer đúng yêu cầu mẫu nhưng vẫn còn `PAGE` căn phải ở header gốc.

---

## 3. Khung đánh giá 8 lượt AI thật (Đợt 2 — chờ `AI_API_KEY`)

Chưa thực hiện trong Đợt 1 do chưa cấu hình `AI_API_KEY`. Khi chạy Đợt 2 cần kiểm tra `source === "ai"` cho từng lượt (không tính lượt rơi về `source === "preset"`), đối chiếu `ground-truth.json` (riêng `dai-tren-100-trang.docx` theo dõi tỷ lệ nhận diện 16 tiêu đề nằm sau đoạn ngắn thứ 400).

| Lượt | Tệp mẫu | Mẫu | `note` (yêu cầu riêng) | `source` | Giữ nguyên nội dung | Giữ bố cục | Đúng mẫu (%) | Nhận đúng tiêu đề *(đã áp dụng)* | Thời gian AI / DOCX | Vòng / token | Lỗi |
|---:|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `van-ban-thuong.docx` | `course-report` | *(trống)* | Chờ Đợt 2 | — | — | — | — / 6 cần đổi *(1 sẵn)* | — | — | — |
| 2 | `co-bang.docx` | `thesis` | *(trống)* | Chờ Đợt 2 | — | — | — | — / 5 cần đổi *(1 khóa)* | — | — | — |
| 3 | `co-hinh.docx` | `course-report` | *(trống)* | Chờ Đợt 2 | — | — | — | — / 4 cần đổi *(2 khóa)* | — | — | — |
| 4 | `co-cong-thuc.docx` | `thesis` | *(trống)* | Chờ Đợt 2 | — | — | — | — / 3 cần đổi | — | — | — |
| 5 | `co-muc-luc.docx` | `administrative` | *(trống)* | Chờ Đợt 2 | — | — | — | — / 2 cần đổi *(8 sẵn)* | — | — | — |
| 6 | `dai-tren-100-trang.docx` | `thesis` | *(trống)* | Chờ Đợt 2 | — | — | — | — / 93 (sau #400: — / 16) | — | — | — |
| 7 | `cai-lenh.docx` | `course-report` | *(trống)* | Chờ Đợt 2 | — | — | — | — / 3 cần đổi | — | — | — |
| 8 | `van-ban-thuong.docx` | `course-report` | `"Đổi cỡ chữ 14, phông Arial, lề trái 3,5 cm, số trang căn phải"` | Chờ Đợt 2 | — | — | — | — / 6 cần đổi *(1 sẵn)* | — | — | — |

---

## 4. Kết quả kiểm tra bằng Microsoft Word 16.0 thật

Tất cả **7 tệp gốc** và **7 tệp kết quả đại diện** (ghép theo đúng mẫu ở bảng mục 3) được mở bằng **Microsoft Word 16.0** với `OpenAndRepair = false`.

| # | Tệp (trước → sau) | Mở sạch (không Repair) | Số trang (trước → sau) | Hướng các section (trước → sau) | Cấu trúc bảo toàn trong Word | Số trang đầu/chân (sau) |
|---:|---|---|---:|---|---|---|
| 1 | `van-ban-thuong` (`course-report`) | Đạt / Đạt | 2 → 3 | `portrait` → `portrait` | `footnotes`: 2 → 2 | Header: Không · Footer: Có |
| 2 | `co-bang` (`thesis`) | Đạt / Đạt | 1 → 1 | `portrait` → `portrait` | `tables` (cấp ngoài): 3 → 3 | Header: Không · Footer: Có |
| 3 | `co-hinh` (`course-report`) | Đạt / Đạt | 1 → 2 | `portrait` → `portrait` | `inlineShapes`: 1 → 1 · `shapes`: 2 → 2 | Header: Không · Footer: Có |
| 4 | `co-cong-thuc` (`thesis`) | Đạt / Đạt | 1 → 1 | `portrait` → `portrait` | `oMaths`: 4 → 4 | Header: Không · Footer: Có |
| 5 | `co-muc-luc` (`administrative`) | Đạt / Đạt | 5 → 5 | `portrait` → `portrait` | `tocCount`: 1 → 1 · `Update()`: **Thành công** | **Header: Có · Footer: Có** *(lỗi #2)* |
| 6 | `dai-tren-100-trang` (`thesis`) | Đạt / Đạt | 102 → 174 | **`portrait, landscape, portrait` → `portrait, portrait, portrait`** *(lỗi #7)* | `tables`: 7 → 7 | Header: Không · Footer: Có |
| 7 | `cai-lenh` (`course-report`) | Đạt / Đạt | 1 → 1 | `portrait` → `portrait` | `tables`: 1 → 1 · `footnotes`: 1 → 1 | Header: Không · Footer: Có |

### Ảnh chụp Trước / Sau (xuất PDF bằng Word 16.0 thật)

#### `van-ban-thuong.docx` → mẫu `course-report`
Minh họa trực quan: trang bìa bị căn đều + thụt đầu dòng 1 cm (**lỗi #1**), danh sách vẫn giữ Calibri (**lỗi #3**), `CHƯƠNG 1` (`Heading1`) giữ Calibri xanh (**lỗi #4**), chú thích cuối trang, chữ đậm/nghiêng/gạch chân và **chữ chân trang tĩnh cũ** (`"Tài liệu mẫu nội bộ - Giữ nguyên chữ chân trang"`) đều được giữ nguyên khi thêm số trang `1`, `2`.

| Trước | Sau |
|---|---|
| ![van-ban-thuong trước](./anh-dinh-dang-ai/van-ban-thuong-truoc.png) | ![van-ban-thuong sau](./anh-dinh-dang-ai/van-ban-thuong-sau.png) |

#### `co-muc-luc.docx` → mẫu `administrative`
Minh họa trực quan: bìa mất căn giữa (**lỗi #1**), xuất hiện **hai số trang đồng thời** ở góc trên phải (header gốc) và chính giữa đáy trang (footer mới thêm) (**lỗi #2**); mục lục tự động còn nguyên vẹn và `Update()` chạy không lỗi.

| Trước | Sau |
|---|---|
| ![co-muc-luc trước](./anh-dinh-dang-ai/co-muc-luc-truoc.png) | ![co-muc-luc sau](./anh-dinh-dang-ai/co-muc-luc-sau.png) |

#### `co-hinh.docx` → mẫu `course-report`
Minh họa trực quan: cả 2 ảnh (`wp:inline`, `wp:anchor`) và hộp văn bản (`w:txbxContent`) còn nguyên vẹn không mất chữ; tiêu đề `CHƯƠNG 1` giữ phông Calibri do có neo hình/hộp văn bản nên bị `editable = false` (**lỗi #8**). *(Ghi chú: sự chồng lấp giữa hộp văn bản/biểu đồ nổi đã tồn tại ngay trên tệp gốc do tọa độ đặt mẫu ban đầu trong Word COM, không phải do `applyOps` gây ra.)*

| Trước | Sau |
|---|---|
| ![co-hinh trước](./anh-dinh-dang-ai/co-hinh-truoc.png) | ![co-hinh sau](./anh-dinh-dang-ai/co-hinh-sau.png) |

---

## 5. Kết quả xác minh 8 điểm nghi có lỗi & ghi nhận bổ sung

*(Trạng thái issue: chờ người dùng duyệt trước khi tạo issue `bug` trên GitHub.)*

| # | Điểm nghi có lỗi | Vị trí code | Kết luận thực nghiệm | Bằng chứng cụ thể | Mức độ | Đề xuất người xử lý |
|---:|---|---|---|---|---|---|
| 1 | Bìa và dòng căn giữa bị căn lại | `docx-apply.ts:setBody` | **Xác nhận lỗi** | Trên `van-ban-thuong.docx`, cả 6/6 dòng bìa đổi từ `jc="center", firstLine=null` → `jc="both", firstLine="567"` (thấy rõ ở ảnh Trước/Sau). | Trung bình (hình thức) | `Truong102006` |
| 2 | Hai số trang khi tệp đã có số trang ở đầu trang | `docx-parts.ts:numberPages` | **Xác nhận lỗi** | Trên `co-muc-luc.docx`, sau định dạng có `PAGE` ở cả `header1/header2` và `footer1/footer2`; Word 16.0 hiển thị đồng thời số trang ở góc trên phải lẫn giữa đáy trang. | Trung bình (hình thức) | `Truong102006` |
| 3 | Style danh sách của Word bị bỏ qua | `docx-apply.ts:476` | **Xác nhận lỗi** | Trên `van-ban-thuong.docx`, cả 6 mục danh sách mang style `ListParagraph` (không khớp regex `/^(Normal|BodyText\d*|TextBody|BodyTextFirstIndent)$/i`), giữ nguyên phông Calibri cũ (`fonts: [null]`). | Trung bình (hình thức) | `Truong102006` |
| 4 | Tiêu đề có sẵn giữ phông cũ | `docx-apply.ts:setBody` | **Xác nhận lỗi** | `CHƯƠNG 1` (`Heading1`) giữ `rFonts w:ascii="Calibri"` màu xanh trong khi `CHƯƠNG 2` (`Normal`) đổi sang Times New Roman 13 pt. | Thấp–Trung bình (hình thức) | `Truong102006` |
| 5 | Tài liệu dài > 400 đoạn ngắn có thể thiếu tiêu đề | `agent.ts:AGENT_LIMITS` | **Xác nhận giới hạn ngữ cảnh** | `dai-tren-100-trang.docx` có 999 đoạn, **440 đoạn ngắn**, **16 tiêu đề thật nằm sau đoạn ngắn thứ 400**; tin nhắn đầu gửi AI cắt đúng `dang_hien="400"`, tối đa 3 vòng đọc thêm (150 đoạn/lần). Hiệu quả thực tế của AI sẽ đo ở Đợt 2. | Trung bình (chất lượng AI) | `CallMeeTiiu` |
| 6 | Giới hạn API > 5.000 đoạn / > 2 MB | `plan-request.ts`, `route.ts` | **Đạt (câu báo lỗi rõ ràng)** | 5.001 đoạn trả `"Tài liệu có hơn 5000 đoạn, trợ lý chưa xử lý được."`; payload > 2 MB trả HTTP `413` `"Tài liệu quá dài, trợ lý chưa xử lý được."`. Riêng dàn ý của `dai-tren-100-trang.docx` nặng **140.234 byte** (thấp hơn rất nhiều so với ngưỡng 2 MB). | Thấp (UX) | `CallMeeTiiu` |
| 7 | Section ngang (`landscape`) bị ép xoay thành dọc (`portrait`) | `docx-apply.ts:463` | **Xác nhận lỗi** | `dai-tren-100-trang.docx` bị đổi từ `["portrait", "landscape", "portrait"]` → `["portrait", "portrait", "portrait"]` (đã xác nhận lại trong Word 16.0). | Trung bình (bố cục) | `Truong102006` |
| 8 | Đoạn có Insert Caption (`SEQ`), công thức hoặc neo hình/hộp văn bản bị bỏ qua âm thầm | `docx-read.ts:226` | **Xác nhận hạn chế/lỗi** | `DocOutline` không có cờ `editable`. Bị đánh dấu `editable=false` âm thầm: `co-bang.docx` id=23 (`Table 1...`), `co-hinh.docx` id=8 (`Figure 1...`), `co-cong-thuc.docx` id=4 & id=5 (công thức inline), và **đáng chú ý nhất là `co-hinh.docx` id=1 (`CHƯƠNG 1...`) bị bỏ qua do neo hình/Text Box gắn vào đoạn tiêu đề**. | Trung bình (chất lượng) | `Truong102006` / `CallMeeTiiu` |

### Ghi nhận kỹ thuật bổ sung trong quá trình dựng mẫu
- **Tách `<w:r>` trên tệp tiếng Việt mở từ trình tạo bên thứ 3 (`python-docx`):** Khi mở tệp do `python-docx` sinh ra (mẫu Word 2007/XML cũ) rồi lưu lại qua Word 16.0, Word tự tách mọi ký tự tiếng Việt thuộc dải `U+1E00–U+1EFF` thành từng `<w:r>` riêng (`dai-tren-100-trang.docx` tăng từ 990 lên **99.871 `<w:r>`**, XML chưa nén ~3,15 MB), làm `applyOps` chậm đáng kể trên tệp 100+ trang. Khi dựng trực tiếp trong Word 16.0, cùng nội dung đó chỉ có **990 `<w:r>`** và xử lý xong trong ~2 giây. Đây là kịch bản hiệu năng thực tế đáng lưu ý nếu khách tải lên tệp sinh từ công cụ ngoài Word.
- **Hạn chế đã biết về Nghị định 30/2020/NĐ-CP (`administrative`):** Hai tùy chọn `area` (`"header"` / `"footer"`) và `hideFirst` (`boolean`) cho `pageNumber` đã thống nhất ở `#253` nhưng chưa được triển khai trong `types.ts` và `docx-parts.ts` ở commit `235d87c`.

---

## 6. Kết luận Đợt 1 & bước tiếp theo (Đợt 2)

- **An toàn nội dung:** **Đạt 100% (21/21 lượt không AI, 7/7 lũy đẳng, 52/52 test mới xanh, 7/7 tệp mở sạch trong Word 16.0)**. Chưa phát hiện bất kỳ lỗi làm mất chữ, mất bảng/hình/công thức hay hỏng cấu trúc XML nào.
- **Ghi chú kiểm tra cục bộ:** `npm run lint` (0 lỗi, 19 cảnh báo cũ, 0 cảnh báo mới), `npm run typecheck` và `npm test` (23/23 tệp, **228/228 test**) đều qua khi không có `AI_API_KEY`. Riêng `npm run build` cục bộ gặp lỗi thiếu pagefile của máy Windows chủ (`os error 1455` / `Zone Allocation failed` ở Turbopack khi biên dịch các tệp không liên quan); CI trên Ubuntu sẽ xác nhận lại `npm run build` khi mở PR.
- **Chất lượng trình bày:** Các lỗi `#1`, `#2`, `#3`, `#4`, `#7`, `#8` đều là lỗi hình thức/bố cục/bỏ qua đoạn — nên tạo issue `bug` riêng để `Truong102006` và `CallMeeTiiu` ưu tiên sửa (đặc biệt là `#1` mất căn giữa bìa, `#2` hai số trang, `#3` `ListParagraph`, và `#7` xoay section ngang).
- **Còn lại cho Đợt 2:**
  1. Điền `AI_API_KEY` cục bộ vào `frontend/.env.local` (tuyệt đối không commit).
  2. Chạy **8 lượt AI thật** ở mục 3 (xác nhận `source === "ai"`), chấm điểm nhận diện tiêu đề theo `ground-truth.json` (nhất là 16 tiêu đề sau đoạn ngắn thứ 400 ở `dai-tren-100-trang.docx`) và kiểm tra `cai-lenh.docx` trước AI thật.
  3. Mở kiểm tra lại các tệp đầu ra AI bằng Word 16.0 thật và điền số liệu vào mục 3.
  4. Mở PR từ `test/257-kiem-thu-dinh-dang` vào `dev/ai-format` (**không** vào `main`), chờ duyệt, đóng tay `#257` và báo `phuocthuan123vt` cập nhật `#258`.
