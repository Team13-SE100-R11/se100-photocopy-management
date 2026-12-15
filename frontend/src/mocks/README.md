# Dữ liệu giả (mock)

Backend chưa sẵn sàng nên giao diện chạy bằng dữ liệu giả. Quy ước chung để mọi phân hệ làm giống nhau:

## Cờ bật/tắt

`NEXT_PUBLIC_USE_MOCK` (xem `src/lib/mock-config.ts`):

| Giá trị | Ý nghĩa |
|---|---|
| không đặt, `true` | Dùng dữ liệu giả (mặc định) |
| `false` | Gọi backend thật; nếu repository chưa có hàm thật thì báo lỗi rõ ràng |

Nối từng phân hệ: giữ `NEXT_PUBLIC_USE_MOCK=true` và đặt `NEXT_PUBLIC_LIVE_MODULES=reports` (nhiều phân hệ cách nhau bằng dấu phẩy).

Ví dụ `.env.local`:

```
NEXT_PUBLIC_USE_MOCK=true
```

## Đặt dữ liệu giả ở đâu

Mỗi phân hệ giữ dữ liệu giả cạnh code của mình:

```
src/modules/<phân hệ>/
  dto/            kiểu dữ liệu dùng chung cho giao diện và repository
  services/       logic tính toán thuần + tệp *-mock.ts chứa dữ liệu giả
  repositories/   lớp truy cập dữ liệu: chọn mock hoặc backend thật
  components/     giao diện, chỉ gọi repository, không import *-mock.ts trực tiếp
```

Dữ liệu dùng chung nhiều phân hệ (ví dụ danh sách tỉnh/thành) để trong `src/data/` dạng JSON tĩnh.

## Cách viết một repository

```ts
import { pick } from "@/lib/mock-config";
import { initialStock } from "../services/stock";

export const stockRepository = {
  // Tắt mock mà chưa có hàm thật thì `pick` báo lỗi "chưa nối backend"
  list: () => pick("stockRepository.list", () => initialStock /*, () => fetchStockFromSupabase() */),
};
```

Ví dụ hoàn chỉnh: `src/modules/inventory/repositories/index.ts`, được dùng ở `src/app/_workspaces/inventory-workspace.tsx`.

## Quy tắc

1. Component không import trực tiếp tệp `*-mock.ts`, đi qua repository.
2. Dữ liệu giả phải khớp quy định trong báo cáo (mã đơn `DH-YYMMDD-NNN`, trạng thái đơn, 6 trạng thái máy in...).
3. Dữ liệu giả có hạn dùng thời gian thì ghi rõ "ngày hiện tại của dữ liệu mẫu" (ví dụ `DEMO_NOW`) để kết quả không phụ thuộc giờ máy.
4. Thay đổi trong giao diện chỉ lưu ở trạng thái trang (hoặc `localStorage` cho luồng cần liền mạch như yêu cầu hỗ trợ), không ghi đâu khác.
