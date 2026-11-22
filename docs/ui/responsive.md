# Quy ước responsive: mốc màn hình và cặp component PC ↔ mobile

Áp dụng cho issue #157 (và #21, #161, #162). Mã nguồn ở `frontend/src/components/`.

## Mốc màn hình

Dùng mốc mặc định của Tailwind, thiết kế mobile trước rồi mở rộng lên.

| Mốc | Rộng | Dùng cho |
|---|---|---|
| (mặc định) | < 640px | Điện thoại |
| `sm` | ≥ 640px | Điện thoại ngang, máy tính bảng nhỏ |
| `md` | ≥ 768px | **Ranh giới PC ↔ mobile của cổng khách hàng**: từ đây dùng bảng, hộp thoại giữa màn hình, thanh điều hướng trên |
| `lg` | ≥ 1024px | **Ranh giới PC ↔ mobile của nhân viên/quản trị**: từ đây hiện thanh bên thay cho thanh điều hướng dưới |
| `xl` | ≥ 1280px | Bố cục hai cột có cột phụ cố định (báo giá, chi tiết khách hàng) |

Quy tắc: không thêm mốc tùy ý, dùng `md` và `lg` làm ranh giới đổi component.

## Bảng đổi component

| Thành phần | PC | Mobile | Component |
|---|---|---|---|
| Điều hướng nhân viên/admin | Thanh bên trái, có nhóm mục | Thanh dưới 4 mục chính + "Thêm" mở tờ trượt lên chứa toàn bộ mục | `layout/mobile-bottom-nav.tsx` (`StaffBottomNav`) |
| Điều hướng khách hàng | Hàng menu ở header | Thanh dưới 4 mục (Đặt in, Theo dõi, Bảng giá, Hỗ trợ) | `PortalBottomNav` |
| Dữ liệu dạng bảng | Bảng nhiều cột | Danh sách thẻ: cột đầu là tiêu đề thẻ, cột còn lại thành cặp nhãn/giá trị, nút thao tác ở chân thẻ | `responsive/responsive-table.tsx` |
| Bộ lọc | Hàng ô lọc nằm ngang | Nút "Bộ lọc" (có số bộ lọc đang bật) mở bottom sheet, có "Đặt lại" và "Áp dụng" | `responsive/filter-sheet.tsx` |
| Hộp thoại | Hộp thoại giữa màn hình | Trang trượt toàn màn hình có nút quay lại, nút hành động dính chân trang | `responsive/responsive-dialog.tsx` |
| Nhập địa chỉ | Ba ô văn bản có gợi ý: số nhà/đường, phường/xã, tỉnh/thành | Chọn Tỉnh/Thành → Phường/Xã → ô số nhà/đường; địa chỉ ghép hiện bên dưới | `address/address-input.tsx` |
| Thông báo nhanh (toast) | Góc dưới bên phải | Giữa màn hình, nằm trên thanh điều hướng dưới | `feedback/toast.tsx` |

## Cách dùng

```tsx
<FilterSheet activeCount={n} onReset={reset}>{/* các ô lọc */}</FilterSheet>

<ResponsiveTable
  rows={rows}
  rowKey={(r) => r.id}
  columns={[{ key: "name", header: "Khách hàng", primary: true, cell: (r) => r.name }, ...]}
  actions={(r) => <button>Thu tiền</button>}
/>

<ResponsiveDialog open={open} onClose={close} title="Thêm khách hàng" footer={<button>Lưu</button>}>...</ResponsiveDialog>

<AddressInput value={addr} onChange={setAddr} />
```

## Quy tắc khi làm màn hình mới

1. Vùng bấm tối thiểu 36px (nút trong thẻ trên mobile dùng `min-h-9`).
2. Chừa chỗ cho thanh điều hướng dưới: nội dung có `pb-24` dưới mốc ẩn thanh.
3. Dùng `dvh` thay `vh` cho tờ trượt và hộp thoại toàn màn hình, tránh bị thanh địa chỉ của trình duyệt che.
4. Bảng chỉ dùng `<table>` thuần cho dữ liệu ít cột cần cuộn ngang; còn lại dùng `ResponsiveTable`.
5. Cột "Thao tác" của bảng chuyển xuống chân thẻ trên mobile, không đưa vào lưới nhãn/giá trị.

## Đã áp dụng

- `ResponsiveTable`: danh sách khách hàng, bảng Thanh toán & Giao nhận.
- `FilterSheet`: bộ lọc khách hàng, bộ lọc hàng đợi in.
- `ResponsiveDialog`: thêm khách hàng. `feedback/confirm-dialog.tsx` và `feedback/toast.tsx` đã có sẵn nhưng chưa dùng ở màn nào.
- `AddressInput`: form thêm khách hàng.
- Các bảng còn lại (tồn kho, đơn gần đây, chốt ca...) hiện vẫn cuộn ngang trên mobile, chuyển dần sang `ResponsiveTable`.
