# Kiến trúc tổng thể (#143)

```mermaid
flowchart LR
  subgraph Client["Trình duyệt (khách, nhân viên, admin)"]
    UI["React 19 / shadcn-ui\n(app/, modules/*/components)"]
    SBJS["supabase-js\n(lib/supabase/client.ts)"]
  end
  subgraph Vercel["Vercel"]
    PROXY["proxy.ts\n(chuyển hướng theo vai trò)"]
    RSC["Server Components\n+ Server Actions"]
    API["Route Handlers\napp/api/*"]
    CRON["Vercel Cron\nPOST /api/cron/*"]
  end
  subgraph Supa["Supabase"]
    AUTH["Auth"]
    PG[("PostgreSQL\n+ RLS")]
    STO["Storage"]
    RT["Realtime"]
  end
  UI --> PROXY --> RSC
  UI --> API
  RSC -->|"lib/supabase/server.ts\n(phiên người dùng, RLS)"| PG
  API -->|"server.ts hoặc admin.ts\n(service role, bỏ RLS)"| PG
  CRON --> API
  SBJS --> AUTH
  SBJS -. "subscribe" .-> RT
  SBJS -. "upload qua signed URL" .-> STO
  RT --- PG
  AUTH --- PG
```

## Thành phần

| Thành phần | Vị trí | Ghi chú |
| --- | --- | --- |
| Giao diện | `frontend/src/app`, `frontend/src/modules/*/components` | Ba khu vực: `/order` (khách), `/staff`, `/admin` |
| Proxy | `frontend/src/proxy.ts` | Làm mới phiên và chuyển hướng theo vai trò; không thay cho kiểm quyền ở server |
| Server Components / Actions | `frontend/src/app`, `modules/*/actions.ts` | Gọi service (BUS); luôn kiểm tài khoản và vai trò |
| Route Handlers | `frontend/src/app/api` | Hiện có `auth/phone-otp`; sẽ thêm `cron/delivery` và API cho khách vãng lai |
| Supabase client | `frontend/src/lib/supabase/{client,server,admin}.ts` | `client`: trình duyệt; `server`: phiên cookie, tuân RLS; `admin`: service role, chỉ dùng ở server |
| CSDL | `supabase/migrations`, `supabase/seed.sql` | Thiết kế ở `docs/data` |
| Chế độ dữ liệu mẫu | `NEXT_PUBLIC_USE_MOCK`, `NEXT_PUBLIC_LIVE_MODULES` | Bật từng phân hệ nối Supabase thật, phân hệ còn lại chạy dữ liệu mẫu |

## Nguyên tắc

1. Khóa `SUPABASE_SECRET_KEY` chỉ có ở server (file `server-only`), không bao giờ vào bundle trình duyệt.
2. Mọi quyết định truy cập dữ liệu cuối cùng do RLS ở PostgreSQL chốt; proxy chỉ để điều hướng nhanh.
3. Khách vãng lai không truy vấn trực tiếp bảng; thao tác đi qua Route Handler xác minh `order_code + phone`.
4. Logic nghiệp vụ ở tầng service (BUS) để giảm phụ thuộc trực tiếp vào Supabase (xem [02-ba-tang.md](02-ba-tang.md)).
