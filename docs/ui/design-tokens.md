# Design token

Áp dụng cho issue #22. Nguồn duy nhất: `frontend/src/app/globals.css` (biến CSS) và `frontend/src/app/layout.tsx` (font).

## Font

| Vai trò | Font | Ghi chú |
|---|---|---|
| Chữ chính, tiêu đề | Be Vietnam Pro (400, 500, 600, 700, 800) | Có bộ ký tự tiếng Việt; biến `--font-be-vietnam` |
| Chữ đơn cách (mã đơn, mã giao dịch) | Geist Mono | Biến `--font-geist-mono` |

Tiêu đề (`h1`–`h4`) dùng `letter-spacing: -0.015em`.

## Màu (chế độ sáng)

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--background` | `oklch(0.975 0.008 260)` | Nền trang (kèm hai vệt gradient xanh/tím mờ) |
| `--foreground` | `oklch(0.22 0.03 262)` | Chữ chính |
| `--card` | `oklch(1 0 0)` | Nền thẻ |
| `--primary` | `oklch(0.52 0.22 264)` | Màu thương hiệu: nút, liên kết, mục đang chọn |
| `--secondary`, `--accent` | xanh nhạt `oklch(0.955…0.94 …)` | Nền phụ, trạng thái hover |
| `--muted`, `--muted-foreground` | xám xanh | Nền ô nhập, chữ phụ |
| `--border`, `--input` | `oklch(0.92 0.015 262)` | Viền |
| `--ring` | `oklch(0.6 0.18 264)` | Vòng focus |
| `--destructive` | `oklch(0.577 0.245 27.325)` | Lỗi, thao tác nguy hiểm |

Màu trạng thái dùng bảng Tailwind sẵn có: xanh lá (thành công, đã xong), vàng/cam (chờ, cảnh báo), đỏ (lỗi, trễ), xanh trời (thông tin, chờ duyệt).

Gradient thương hiệu: `from-primary to-violet-600` (nút chính, mục đang chọn, biểu tượng nhấn).

## Khoảng cách, bo góc, bóng

| Token | Giá trị |
|---|---|
| `--radius` | `0.75rem` (ô nhập, nút nhỏ: `rounded-lg`/`rounded-xl`; thẻ: `rounded-2xl`; tờ trượt mobile: `rounded-t-3xl`) |
| Thẻ | `bg-card shadow-sm ring-1 ring-foreground/8` |
| Thẻ nhấn mạnh | thêm `shadow-lg shadow-primary/10` |
| Khoảng cách giữa khối | `space-y-5` (khối lớn), `gap-4` (lưới thẻ), `gap-3` (nhóm ô nhập) |

## Chuyển động

- Thẻ, vùng chính xuất hiện bằng `fade-up` 0.45s; hover thẻ nâng nhẹ và đổ bóng màu chính.
- Mọi chuyển động tắt khi người dùng bật "giảm chuyển động" (`prefers-reduced-motion`).

## Thành phần dùng chung

`components/ui-kit.tsx` (Panel, Tabs, Pill, Notice, Field, Table, nút và ô nhập), `components/layout/page-hero.tsx` (banner đầu trang), `components/feedback/*` (toast, trạng thái trống/đang tải/lỗi, hộp thoại xác nhận), `components/responsive/*` (xem `responsive.md`).
