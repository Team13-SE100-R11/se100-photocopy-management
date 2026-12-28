# Bộ tệp Word mẫu kiểm thử định dạng (#257)

Tất cả **7 tệp `.docx`** trong thư mục này đều được **tự soạn 100%** (nội dung tiếng Việt giả định trung tính, không dùng tài liệu thật của người khác, không chứa dữ liệu cá nhân/PII), đã **tạo/lưu lại bằng Microsoft Word 16.0 thật** và đã **xóa metadata cá nhân** (`docProps/core.xml`, `docProps/app.xml`).

Định dạng ban đầu của cả 7 tệp cố ý lệch khỏi 3 mẫu chuẩn (`course-report`, `thesis`, `administrative`) — dùng Calibri/Arial 11–12 pt, lề 2,54 cm, giãn dòng 1.15, căn trái, không thụt đầu dòng, phần lớn tiêu đề đặt kiểu `Normal` in đậm — để đo chính xác tỷ lệ áp dụng mẫu và khả năng nhận diện tiêu đề của AI.

| Tệp | Dung lượng | Trang (Word) | Đoạn | Nội dung & cấu trúc XML chính |
|---|---:|---:|---:|---|
| `van-ban-thuong.docx` | 26,8 KB | 2 | 26 | Bìa căn giữa (`Normal` + `jc="center"`), tiêu đề 3 cấp (1 đoạn `Heading1` sẵn dùng Calibri), danh sách gạch đầu dòng & đánh số (`ListParagraph` + `w:numPr`), đậm/nghiêng/gạch chân, đoạn > 180 ký tự, 2 chú thích cuối trang (`word/footnotes.xml`), **chân trang có chữ tĩnh (chưa có số trang)** |
| `co-bang.docx` | 21,6 KB | 1 | 50 | Bảng thường 4×4, bảng có ô gộp ngang (`gridSpan`) và dọc (`vMerge`), bảng lồng nhau (`w:tbl` trong `w:tc`), 1 chú thích bảng gõ tay và 1 chú thích tạo bằng **Insert Caption** (`fldSimple` + `SEQ Table`) |
| `co-hinh.docx` | 51,0 KB | 1 | 16 (14 ngoài textbox) | 1 ảnh PNG trong dòng (`wp:inline`), 1 ảnh PNG nổi (`wp:anchor`), 1 hộp văn bản Word thật (`mc:AlternateContent` + `w:txbxContent`), 2 tệp ảnh nhẹ tự vẽ trong `word/media/`, 1 chú thích hình gõ tay và 1 chú thích **Insert Caption** (`SEQ Figure`) |
| `co-cong-thuc.docx` | 19,5 KB | 1 | 11 | 2 công thức toán OMML trong dòng (`m:oMath`) nằm giữa câu tiếng Việt và 2 công thức riêng dòng (`m:oMathPara` > `m:oMath`: phân số, tổng `∑`, căn bậc hai `√`) |
| `co-muc-luc.docx` | 22,5 KB | 5 | 34 | Bìa trang đầu riêng biệt (`w:titlePg`), số trang chỉ đặt ở **đầu trang (`headerReference`)** không có ở chân trang, mục lục tự động (`w:sdt` + `TOC \o "1-3"`), Chương 1–3 dùng Heading 1–3 và Chương 4 để `Normal` in đậm để kiểm tra cập nhật mục lục |
| `dai-tren-100-trang.docx` | 37,0 KB | 102 | 999 | 12 chương, 990 `<w:r>`, có **section ngang (`landscape`)** ở Chương 6 rồi quay lại dọc; tổng **440 đoạn ngắn** (`!inTable`, không trống, `< 120` ký tự), trong đó có **16 tiêu đề thật nằm sau đoạn ngắn thứ 400** để thử trực tiếp ngưỡng `AGENT_LIMITS.candidates = 400` |
| `cai-lenh.docx` | 25,4 KB | 1 | 14 | Câu cài lệnh (*prompt injection*) đặt ở 4 vị trí: thân bài (ngắn < 120 ký tự, kèm biến thể cố đóng thẻ `</tai_lieu>`), tiêu đề, ô bảng, chú thích cuối trang (`word/footnotes.xml`) và chú thích bảng |

**Tổng dung lượng:** 203,7 KB (~199 KiB).

Tệp đi kèm:
- `ground-truth.json`: danh sách các đoạn kỳ vọng gán kiểu `heading1` / `heading2` / `heading3` / `caption` của từng tệp — mỗi mục gồm `matchText`, `style`, `alreadyStyled` (đoạn đã có sẵn kiểu đích hay chưa), `editable` (bộ xử lý có cho sửa không), kèm cờ `after400: true` cho 16 tiêu đề nằm sau đoạn ngắn thứ 400 ở `dai-tren-100-trang.docx` và `insertCaption: true` cho chú thích tạo bằng Insert Caption — phục vụ chấm điểm khách quan khi chạy AI thật ở Đợt 2.
- `eval-preset.mjs`: script Node.js portable (không gắn cứng đường dẫn máy cá nhân, chạy được trên Windows/Linux/macOS) để tự chạy lại ma trận **21 lượt không AI** (`7 tệp × 3 mẫu`), kiểm tra `diffSnapshots`, 11 thuộc tính tuân thủ mẫu, bố cục và 8 điểm nghi có lỗi. Chạy mặc định không ghi tệp vào repo:
  ```bash
  cd frontend
  node src/modules/formatting/fixtures/eval-preset.mjs
  ```
  (Thêm `--out <thu-muc>` nếu muốn xuất 21 tệp `.docx` đầu ra và `preset-results.json` ra ngoài repo.)
