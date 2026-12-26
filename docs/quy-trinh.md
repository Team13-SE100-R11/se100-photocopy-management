# Quy trình làm việc nhóm

## 1. Nhánh và commit

- Không commit thẳng vào `main`. Mỗi issue một nhánh, tạo từ `main` mới nhất.
- Tên nhánh: `feat/<số issue>-<mô tả ngắn>`, `fix/<mô tả>`, `docs/<số issue>-<mô tả>`.
- Commit viết tiếng Việt, dạng `feat(db): ... (#6)`; tiền tố `feat`, `fix`, `docs`, `ci`, `refactor`, `test`.
- Một PR giải quyết một issue và ghi `Closes #N` trong mô tả.

## 2. Pull request

1. Chạy đủ bốn lệnh trong `frontend/`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
2. Mở PR theo mẫu `.github/pull_request_template.md`.
3. CI (`.github/workflows/ci.yml`) phải xanh: job `frontend` và job `database`.
4. Cần ít nhất 1 người review (theo `CODEOWNERS`) duyệt rồi mới merge. Mỗi thư mục có hai người vì GitHub không cho tác giả tự duyệt PR của mình.
5. Merge bằng "Squash and merge" hoặc "Merge commit" như các PR trước; xóa nhánh sau khi merge.

## 3. Cơ sở dữ liệu

- Migration nằm ở `supabase/migrations/`, đặt tên `YYYYMMDDHHMMSS_<mô tả>.sql`. **Không sửa migration đã merge**; thay đổi mới là file migration mới.
- Dữ liệu mẫu dev/demo ở `supabase/seed.sql`. Vai trò, quyền, hàng đợi mặc định là dữ liệu hệ thống, nằm trong migration, không nằm trong seed.
- Chạy local (cần Docker): `npm run db:start`, `npm run db:reset`; sinh kiểu TypeScript: `npm run db:types`.
- Bảng mới phải bật RLS và có policy; ghi tài liệu ở `docs/data/<phân-hệ>.md`.
- Phân hệ chỉ đọc dữ liệu của phân hệ khác qua service (`src/modules/<phân-hệ>/services`), không ghi thẳng vào bảng của phân hệ khác.

## 4. Bảo vệ nhánh `main` (cài trên GitHub, cần quyền admin)

Cài một lần ở Settings → Branches → Add branch ruleset, hoặc chạy lệnh dưới trong Git Bash bằng tài khoản admin repo:

```bash
gh api -X PUT repos/Team13-SE100-R11/se100-photocopy-management/branches/main/protection --input - <<'JSON'
{
  "required_status_checks": { "strict": true, "contexts": ["Lint, kiểm tra kiểu, test, build", "Migration và seed"] },
  "enforce_admins": false,
  "required_pull_request_reviews": { "required_approving_review_count": 1, "require_code_owner_reviews": true },
  "restrictions": null,
  "required_linear_history": false,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
```

Tên trong `contexts` là tên hai job của CI; chỉ thêm vào sau khi CI đã chạy ít nhất một lần.
