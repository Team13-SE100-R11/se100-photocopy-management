-- =============================================================================
-- #14 – Phân hệ bảng giá, báo giá, thanh toán, hoàn tiền (docs/data/pricing.md)
-- Phụ thuộc: 20261117000000_shared_tables.sql, 20261215000000_reports.sql
-- print_configs thuộc #13 chưa có migration: quote_lines.config_id giữ uuid,
-- FK nối sau ở migration *_cross_module_fks.sql (#20).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. price_versions: mỗi lần đổi bảng giá là một phiên bản mới, không sửa phiên bản đã dùng
-- -----------------------------------------------------------------------------
create table public.price_versions (
  id uuid primary key default gen_random_uuid(),
  version_no integer not null unique check (version_no > 0),
  status varchar(20) not null default 'draft' check (status in ('draft', 'scheduled', 'active', 'retired')),
  effective_from date not null,
  note text null,
  created_by uuid null references public.accounts(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Tại một thời điểm chỉ có một phiên bản hiện hành
create unique index uq_price_versions_one_active on public.price_versions ((true)) where status = 'active';

create trigger trg_price_versions_updated_at
  before update on public.price_versions
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. price_rules: các thành phần của một phiên bản (đơn giá, hệ số, phí)
--    rule_type  | rule_key ví dụ        | value
--    base       | A4:color, A3:bw       | đơn giá một trang giấy thường (đ)
--    paper      | ford80, couche150     | hệ số theo loại giấy
--    finishing  | binding, laminate     | đơn giá gia công (đ)
--    qty_tier   | tier1, tier2          | hệ số theo số lượng; qty_min..qty_max
--    surcharge  | urgent_pct            | % phụ phí đơn gấp
--    surcharge  | file_edit_fee         | phí chỉnh tệp (đ/tệp)
--    setting    | rounding_unit         | đơn vị làm tròn (đ)
--    setting    | quote_hold_minutes    | thời hạn hiệu lực báo giá (phút)
-- -----------------------------------------------------------------------------
create table public.price_rules (
  id uuid primary key default gen_random_uuid(),
  price_version_id uuid not null references public.price_versions(id) on delete cascade,
  rule_type varchar(20) not null check (rule_type in ('base', 'paper', 'finishing', 'qty_tier', 'surcharge', 'setting')),
  rule_key varchar(60) not null,
  value numeric(14, 4) not null check (value >= 0),
  unit varchar(20) null,
  qty_min integer null check (qty_min is null or qty_min >= 1),
  qty_max integer null,
  description text null,
  unique (price_version_id, rule_type, rule_key),
  constraint chk_price_rules_qty_range check (qty_max is null or qty_min is null or qty_max >= qty_min),
  constraint chk_price_rules_tier_has_min check (rule_type <> 'qty_tier' or qty_min is not null),
  constraint chk_price_rules_tier_factor check (rule_type <> 'qty_tier' or value > 0)
);

create index idx_price_rules_version on public.price_rules (price_version_id);

-- Phiên bản đã active/retired không được sửa quy tắc (đơn cũ vẫn tra cứu đúng giá)
create or replace function public.guard_price_rules_frozen()
returns trigger
language plpgsql
as $$
declare
  v_version uuid;
  v_status text;
begin
  v_version := case when tg_op = 'DELETE' then old.price_version_id else new.price_version_id end;
  select status into v_status from public.price_versions where id = v_version;
  if v_status in ('active', 'retired') then
    raise exception 'Phiên bản bảng giá đã áp dụng, không được sửa quy tắc (price_version_id=%)', v_version;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger trg_price_rules_frozen
  before insert or update or delete on public.price_rules
  for each row execute function public.guard_price_rules_frozen();

-- -----------------------------------------------------------------------------
-- 3. quotes: báo giá của đơn, có hiệu lực 30 phút (#76)
-- -----------------------------------------------------------------------------
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  quote_code varchar(30) not null unique,
  order_id uuid not null references public.print_orders(id) on delete restrict,
  price_version_id uuid not null references public.price_versions(id) on delete restrict,
  status varchar(20) not null default 'sent' check (status in ('draft', 'sent', 'accepted', 'expired', 'superseded')),
  subtotal numeric(12, 0) not null default 0 check (subtotal >= 0),
  urgent_fee numeric(12, 0) not null default 0 check (urgent_fee >= 0),
  discount_amount numeric(12, 0) not null default 0 check (discount_amount >= 0),
  total_amount numeric(12, 0) not null default 0 check (total_amount >= 0),
  deposit_required numeric(12, 0) not null default 0 check (deposit_required >= 0 and deposit_required <= total_amount),
  valid_until timestamptz not null,
  accepted_at timestamptz null,
  created_by uuid null references public.accounts(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_quotes_valid_after_created check (valid_until > created_at),
  constraint chk_quotes_accepted_at check (status <> 'accepted' or accepted_at is not null)
);

create index idx_quotes_order on public.quotes (order_id);
-- Mỗi đơn chỉ có một báo giá đang có hiệu lực
create unique index uq_quotes_one_open_per_order on public.quotes (order_id) where status in ('draft', 'sent');

create trigger trg_quotes_updated_at
  before update on public.quotes
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. quote_lines: dòng báo giá, ghi lại đơn giá tại thời điểm báo
-- -----------------------------------------------------------------------------
create table public.quote_lines (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  config_id uuid null, -- print_configs(id), nối ở #20
  rule_id uuid null references public.price_rules(id) on delete restrict,
  line_type varchar(20) not null check (line_type in ('print', 'finishing', 'urgent_fee', 'file_edit', 'discount')),
  description varchar(255) not null,
  quantity numeric(12, 2) not null check (quantity > 0),
  unit_price numeric(12, 0) not null check (unit_price >= 0),
  amount numeric(12, 0) not null check (amount >= 0),
  sort_order integer not null default 0
);

create index idx_quote_lines_quote on public.quote_lines (quote_id, sort_order);

-- -----------------------------------------------------------------------------
-- 5. invoices (khai báo trước payments vì payments.invoice_id trỏ tới)
-- -----------------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_code varchar(30) not null unique,
  order_id uuid not null references public.print_orders(id) on delete restrict,
  adjusts_invoice_id uuid null references public.invoices(id) on delete restrict,
  status varchar(20) not null default 'issued' check (status in ('issued', 'adjusted', 'voided')),
  buyer_name varchar(150) null,
  tax_code varchar(20) null,
  total_amount numeric(12, 0) not null check (total_amount >= 0),
  issued_by uuid null references public.accounts(id) on delete restrict,
  issued_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint chk_invoices_not_self_adjust check (adjusts_invoice_id is null or adjusts_invoice_id <> id)
);

create index idx_invoices_order on public.invoices (order_id);

-- -----------------------------------------------------------------------------
-- 6. payments: cửa hàng chỉ nhận tiền mặt hoặc chuyển khoản (không có cổng thanh toán)
-- -----------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  payment_code varchar(30) not null unique,
  order_id uuid not null references public.print_orders(id) on delete restrict,
  quote_id uuid null references public.quotes(id) on delete restrict,
  invoice_id uuid null references public.invoices(id) on delete restrict,
  kind varchar(20) not null check (kind in ('deposit', 'balance', 'full')),
  method varchar(20) not null check (method in ('cash', 'bank_transfer')),
  amount numeric(12, 0) not null check (amount > 0),
  -- Mã giao dịch ngân hàng do nhân viên nhập
  external_txn_id varchar(100) null,
  status varchar(20) not null default 'confirmed' check (status in ('pending', 'confirmed', 'rejected')),
  received_by uuid null references public.accounts(id) on delete restrict,
  received_at timestamptz not null default now(),
  note text null,
  created_at timestamptz not null default now(),
  constraint chk_payments_transfer_has_txn check (method <> 'bank_transfer' or external_txn_id is not null)
);

create unique index uq_payments_external_txn on public.payments (external_txn_id) where external_txn_id is not null;
create index idx_payments_order on public.payments (order_id);

-- -----------------------------------------------------------------------------
-- 7. refund_requests: nhân viên duyệt đến 50.000đ, trên mức đó cần Admin (quyền payments.refund)
-- -----------------------------------------------------------------------------
create table public.refund_requests (
  id uuid primary key default gen_random_uuid(),
  refund_code varchar(30) not null unique,
  order_id uuid not null references public.print_orders(id) on delete restrict,
  payment_id uuid null references public.payments(id) on delete restrict,
  policy_application_id uuid null references public.policy_applications(id) on delete restrict,
  amount numeric(12, 0) not null check (amount > 0),
  reason text not null check (length(btrim(reason)) > 0),
  status varchar(20) not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'paid')),
  requested_by uuid null references public.accounts(id) on delete restrict,
  approved_by uuid null references public.accounts(id) on delete restrict,
  decided_at timestamptz null,
  paid_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_refund_decided check (status = 'pending' or (approved_by is not null and decided_at is not null)),
  constraint chk_refund_paid check (status <> 'paid' or paid_at is not null)
);

create index idx_refund_requests_order on public.refund_requests (order_id);

create trigger trg_refund_requests_updated_at
  before update on public.refund_requests
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. Row Level Security
--    price_*: mọi tài khoản đăng nhập được đọc; chỉ admin sửa.
--    quotes/payments/invoices/refund: nhân viên/admin toàn quyền; khách chỉ đọc của mình.
-- -----------------------------------------------------------------------------
alter table public.price_versions  enable row level security;
alter table public.price_rules     enable row level security;
alter table public.quotes          enable row level security;
alter table public.quote_lines     enable row level security;
alter table public.invoices        enable row level security;
alter table public.payments        enable row level security;
alter table public.refund_requests enable row level security;

create policy price_versions_select on public.price_versions
  for select to authenticated using (true);
create policy price_versions_admin_all on public.price_versions
  for all to authenticated
  using (public.current_role_code() = 'admin')
  with check (public.current_role_code() = 'admin');

create policy price_rules_select on public.price_rules
  for select to authenticated using (true);
create policy price_rules_admin_all on public.price_rules
  for all to authenticated
  using (public.current_role_code() = 'admin')
  with check (public.current_role_code() = 'admin');

-- Đơn của khách đang đăng nhập
create or replace function public.is_own_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.print_orders o
    join public.customers c on c.id = o.customer_id
    where o.id = p_order_id and c.account_id = public.current_account_id()
  )
$$;

create policy quotes_staff_all on public.quotes
  for all to authenticated
  using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());
create policy quotes_select_own on public.quotes
  for select to authenticated using (public.is_own_order(order_id));

create policy quote_lines_staff_all on public.quote_lines
  for all to authenticated
  using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());
create policy quote_lines_select_own on public.quote_lines
  for select to authenticated
  using (exists (select 1 from public.quotes q where q.id = quote_id and public.is_own_order(q.order_id)));

create policy invoices_staff_all on public.invoices
  for all to authenticated
  using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());
create policy invoices_select_own on public.invoices
  for select to authenticated using (public.is_own_order(order_id));

create policy payments_staff_all on public.payments
  for all to authenticated
  using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());
create policy payments_select_own on public.payments
  for select to authenticated using (public.is_own_order(order_id));

create policy refund_requests_staff_all on public.refund_requests
  for all to authenticated
  using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());
create policy refund_requests_select_own on public.refund_requests
  for select to authenticated using (public.is_own_order(order_id));
