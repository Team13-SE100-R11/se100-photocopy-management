# Sơ đồ triển khai (#149)

```mermaid
flowchart TB
  subgraph Dev["Máy lập trình viên"]
    N["npm run dev\n:3000"]
    L["Supabase local (Docker)\nnpm run db:start"]
  end
  subgraph GH["GitHub"]
    PR["Pull request"]
    CI["Actions: lint, typecheck, test,\nbuild, migration + seed"]
    MAIN["Nhánh main"]
  end
  subgraph V["Vercel"]
    PV["Preview\n(mỗi PR)"]
    PROD["Production\n(link chấm bài)"]
  end
  subgraph SB["Supabase Cloud"]
    SDEV[("Dự án dev")]
    SDEMO[("Dự án demo")]
  end
  N --> L
  N -. "tùy chọn" .-> SDEV
  PR --> CI
  PR --> PV
  PV --> SDEV
  MAIN --> PROD
  PROD --> SDEMO
```

## Môi trường

| Môi trường | Ứng dụng | CSDL | Dữ liệu | Ghi chú |
| --- | --- | --- | --- | --- |
| Local | `npm run dev` | Supabase local (Docker) | `seed.sql` sau `db:reset` | Mặc định dữ liệu mẫu (`NEXT_PUBLIC_USE_MOCK=true`) nếu chưa bật phân hệ live |
| CI | Runner GitHub | Postgres local trong job `database` | `seed.sql` | Chỉ kiểm migration và seed |
| Preview | Vercel, mỗi PR | Dự án Supabase **dev** | Dữ liệu dev | Link xem thử cho người review |
| Production (demo) | Vercel, nhánh `main` | Dự án Supabase **demo** | Dữ liệu demo | Link chấm bài; mở lại dự án demo trước khi chấm (gói miễn phí tạm dừng sau 7 ngày không dùng, xem ADR-001) |

Hàm chạy trên Vercel đặt ở Singapore (`sin1`, khai báo trong `frontend/vercel.json`) để gần Supabase (`ap-southeast-1`). Mỗi trang gọi CSDL nhiều lượt nối tiếp nên để hàm ở vùng mặc định `iad1` (Mỹ) sẽ chậm rõ rệt.

## Biến môi trường

| Biến | Local | Preview | Production | Ghi chú |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Output `db:start` | Dự án dev | Dự án demo | Công khai được |
| `SUPABASE_SECRET_KEY` | Output `db:start` | Dự án dev | Dự án demo | **Chỉ server**; đặt ở Vercel, không commit |
| `AUTH_ENABLED`, `AUTH_SECRET` | Tùy chọn | `true` | `true` | `AUTH_SECRET` ≥ 32 ký tự, mỗi môi trường một khóa |
| `NEXT_PUBLIC_USE_MOCK`, `NEXT_PUBLIC_LIVE_MODULES` | Tùy chọn | Theo phân hệ đã sẵn sàng | Theo phân hệ đã sẵn sàng | Bật phân hệ sau khi migration đã áp dụng |
| `AI_FORMAT_ENABLED`, `AI_API_KEY`, `AI_MODEL` | Tùy chọn | Tùy chọn | Cần để bật AI | **Chỉ server**. Cần migration `20261229000000_format_ai_usage.sql` để đếm lượt |
| `CRON_SECRET` | Tùy chọn | Không cần | Bắt buộc | Bearer cho `/api/cron/*` |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | URL preview | URL production | Dùng cho callback Auth |

## Quy trình đưa thay đổi lên

1. Nhánh → PR → CI xanh → có link preview Vercel để review.
2. Merge vào `main` → Vercel tự deploy Production.
3. **Migration không tự chạy lên Supabase Cloud.** Áp tay bằng `supabase db push --workdir ..` cho dự án dev trước, kiểm tra preview, rồi cho dự án demo. Thứ tự: áp migration → mới merge/bật `NEXT_PUBLIC_LIVE_MODULES` tương ứng.
4. `seed.sql` chỉ chạy ở local và CI; không chạy lên dự án demo (nhập dữ liệu demo riêng).

## Tác vụ định kỳ (cần cấu hình, chưa có trong repo)

| Tác vụ | Tần suất | Gọi |
| --- | --- | --- |
| Nhắc nhận hàng, xử lý outbox | Mỗi giờ | `POST /api/cron/delivery` |
| Tự chuyển trạng thái bảo trì | Mỗi phút | `pg_cron` trong database → `apply_due_maintenance()` |
| Áp dụng bảng giá đến ngày | Mỗi phút | `pg_cron` trong database → `apply_due_price_versions()` |
| Hủy đơn quá hạn 24 giờ | Mỗi giờ | `POST /api/cron/auto-cancel-orders` |

Gói Vercel miễn phí giới hạn tần suất cron; nếu không đủ, dùng bộ lập lịch bên ngoài gọi cùng endpoint với `CRON_SECRET`.
