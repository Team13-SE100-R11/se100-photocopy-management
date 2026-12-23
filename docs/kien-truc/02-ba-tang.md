# Kiến trúc 3 tầng GUI / BUS / DAO / DTO (#144)

```mermaid
flowchart TB
  GUI["GUI – app/ và modules/&lt;pm&gt;/components\nRender, bắt sự kiện, không chứa quy tắc nghiệp vụ"]
  BUS["BUS – modules/&lt;pm&gt;/services\nQuy tắc nghiệp vụ, kiểm quyền, giao dịch"]
  DAO["DAO – modules/&lt;pm&gt;/repositories\nTruy vấn Supabase"]
  DTO["DTO – modules/&lt;pm&gt;/dto\nKiểu dữ liệu vào/ra"]
  DB[("Supabase PostgreSQL")]
  GUI --> BUS --> DAO --> DB
  GUI -.-> DTO
  BUS -.-> DTO
  DAO -.-> DTO
```

## Ánh xạ sang thư mục

| Tầng | Thư mục | Được gọi từ | Được gọi tới | Cấm |
| --- | --- | --- | --- | --- |
| GUI | `src/app/**`, `src/modules/<pm>/components` | Trình duyệt | `services` (qua Server Action hoặc Route Handler) | Gọi Supabase, tự tính tiền, tự kiểm quy tắc |
| BUS | `src/modules/<pm>/services` | GUI, phân hệ khác (qua `index.ts`) | `repositories` của chính phân hệ, `services` của phân hệ khác | Import `repositories` của phân hệ khác, import React |
| DAO | `src/modules/<pm>/repositories` | `services` cùng phân hệ | `lib/supabase/*` | Chứa quy tắc nghiệp vụ |
| DTO | `src/modules/<pm>/dto` | Mọi tầng | Không | Chứa logic |

## Quy tắc phụ thuộc

1. Phân hệ khác chỉ import qua `services/index.ts` hoặc `dto/index.ts`; không import thẳng `repositories/`.
2. Ghi dữ liệu của phân hệ khác phải qua service của phân hệ đó, không `insert/update` thẳng vào bảng của họ (xem `docs/data/README.md`).
3. Hàm cần nguyên tử (ví dụ trừ tồn kho, đổi trạng thái máy) dùng hàm PostgreSQL (`rpc`) thay vì nhiều lệnh rời.
4. Dữ liệu mẫu nằm sau cùng giao diện service (`*-mock.ts`); khi nối Supabase chỉ đổi cài đặt bên dưới, GUI không đổi.

## Hiện trạng và việc còn lại

| Phân hệ | `services` | `repositories` | `dto` | Ghi chú |
| --- | --- | --- | --- | --- |
| `accounts`, `orders`, `reports` | Có (một phần là mock) | Một phần | Có | Đã nối Supabase từng phần |
| `delivery`, `production` | Dữ liệu mẫu/store | Chưa có | Có | Schema đã có (migration `20261221…`) |
| `pricing`, `printers` | Dữ liệu mẫu | Chưa có | Có | Schema mới ở #14, #15 |
| `inventory` | Dữ liệu mẫu | Chưa có | Có | Schema thiết kế ở `docs/data/inventory.md` |

Interface service và DTO rỗng cho từng phân hệ thuộc #10.
