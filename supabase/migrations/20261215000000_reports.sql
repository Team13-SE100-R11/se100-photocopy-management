-- =============================================================================
-- #19, #117–#121 – Phân hệ chính sách, bản quyền, báo cáo (docs/data/reports.md)
-- Chỉ gồm phần phụ thuộc bảng dùng chung của #5 (accounts, print_orders).
-- Chờ phân hệ khác rồi bổ sung bằng migration riêng:
--   copyright_reviews        cần print_files      (#13)
--   v_daily_revenue          cần payments         (#14)
--   v_printer_utilization    cần print_progress   (#16)
--   v_material_consumption   cần stock_movements  (#18)
-- =============================================================================

create table public.business_policies (
  id uuid primary key default gen_random_uuid(),
  code varchar(30) not null unique,
  status varchar(20) not null default 'draft' check (status in ('draft','active','retired')),
  effective_from timestamptz,
  effective_to timestamptz,
  reason text,
  based_on_id uuid references public.business_policies(id) on delete restrict,
  issued_by uuid references public.accounts(id) on delete restrict,
  issued_at timestamptz,
  created_at timestamptz not null default now(),
  check (effective_to is null or effective_to > effective_from),
  check (status = 'draft' or (effective_from is not null and issued_by is not null and issued_at is not null))
);
create unique index business_policies_one_active on public.business_policies ((true)) where status = 'active';

create table public.policy_rules (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null references public.business_policies(id) on delete cascade,
  rule_key varchar(60) not null,
  value_type varchar(10) not null check (value_type in ('money','percent','int','hours','days','minutes','bool')),
  value numeric(14,2) not null check (value >= 0),
  unit varchar(20),
  description text,
  unique (policy_id, rule_key),
  check (value_type <> 'percent' or value <= 100),
  check (value_type <> 'bool' or value in (0,1))
);

create table public.policy_applications (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.print_orders(id) on delete restrict,
  policy_id uuid not null references public.business_policies(id) on delete restrict,
  case_type varchar(20) not null check (case_type in ('deposit','cancel','change','no_show','claim')),
  event_key varchar(100) not null unique,
  printed_qty integer not null default 0 check (printed_qty >= 0),
  base_amount numeric(12,0) not null check (base_amount >= 0),
  fee_amount numeric(12,0) not null default 0 check (fee_amount >= 0),
  refund_amount numeric(12,0) not null default 0 check (refund_amount >= 0),
  due_amount numeric(12,0) not null default 0 check (due_amount >= 0),
  is_exception boolean not null default false,
  exception_reason text,
  status varchar(20) not null default 'calculated' check (status in ('calculated','pending_approval','confirmed','rejected')),
  confirmed_by uuid references public.accounts(id) on delete restrict,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  check (not is_exception or length(btrim(exception_reason)) > 0),
  check (refund_amount = 0 or due_amount = 0),
  check (status not in ('confirmed','rejected') or (confirmed_by is not null and confirmed_at is not null))
);
create index policy_applications_order_idx on public.policy_applications (order_id);

create table public.restricted_materials (
  id uuid primary key default gen_random_uuid(),
  title varchar(255) not null,
  keywords text[] not null default '{}',
  restriction varchar(20) not null check (restriction in ('forbidden','need_license','limited_ratio')),
  max_ratio numeric(5,2) check (max_ratio is null or max_ratio between 0 and 100),
  note text,
  is_active boolean not null default true,
  created_by uuid not null references public.accounts(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.report_snapshots (
  id uuid primary key default gen_random_uuid(),
  report_type varchar(20) not null check (report_type in ('revenue','orders','printers','materials')),
  period_from date not null,
  period_to date not null check (period_to >= period_from),
  filters jsonb not null default '{}',
  status varchar(20) not null default 'closed' check (status in ('closed','adjusted')),
  adjusts_snapshot_id uuid references public.report_snapshots(id) on delete restrict,
  closed_by uuid not null references public.accounts(id) on delete restrict,
  closed_at timestamptz not null default now()
);
create unique index report_snapshots_period on public.report_snapshots (report_type, period_from, period_to)
  where adjusts_snapshot_id is null;

create table public.report_items (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references public.report_snapshots(id) on delete cascade,
  metric_code varchar(50) not null,
  dimension varchar(100) not null default 'total',
  value numeric(14,2) not null,
  unit varchar(20) not null,
  note text,
  unique (snapshot_id, metric_code, dimension)
);

create index policy_rules_policy_idx on public.policy_rules (policy_id);
create index restricted_materials_active_idx on public.restricted_materials (is_active);

-- -----------------------------------------------------------------------------
-- View báo cáo: theo giờ Việt Nam, bỏ đơn đã hủy.
-- security_invoker: view tuân theo RLS của người đọc, không lộ đơn của khách khác.
-- -----------------------------------------------------------------------------
create view public.v_daily_orders with (security_invoker = true) as
select (o.created_at at time zone 'Asia/Ho_Chi_Minh')::date as day,
       o.channel,
       count(*)::integer as order_count,
       sum(o.total_amount) as order_amount
from public.print_orders o
where o.status <> 'cancelled'
group by 1, 2;

create view public.v_hourly_orders with (security_invoker = true) as
select (o.created_at at time zone 'Asia/Ho_Chi_Minh')::date as day,
       extract(hour from o.created_at at time zone 'Asia/Ho_Chi_Minh')::integer as hour,
       count(*)::integer as order_count
from public.print_orders o
where o.status <> 'cancelled'
group by 1, 2;

-- -----------------------------------------------------------------------------
-- Row Level Security (docs/data/reports.md mục 5)
-- -----------------------------------------------------------------------------
alter table public.business_policies    enable row level security;
alter table public.policy_rules         enable row level security;
alter table public.policy_applications  enable row level security;
alter table public.restricted_materials enable row level security;
alter table public.report_snapshots     enable row level security;
alter table public.report_items         enable row level security;

-- Chính sách: ai đăng nhập cũng đọc được bản đang hiệu lực; chỉ Admin ghi
create policy business_policies_select_active on public.business_policies
  for select to authenticated using (status = 'active');
create policy business_policies_admin_all on public.business_policies
  for all to authenticated
  using (public.current_role_code() = 'admin') with check (public.current_role_code() = 'admin');
create policy policy_rules_select_active on public.policy_rules
  for select to authenticated
  using (exists (select 1 from public.business_policies p where p.id = policy_id and p.status = 'active'));
create policy policy_rules_admin_all on public.policy_rules
  for all to authenticated
  using (public.current_role_code() = 'admin') with check (public.current_role_code() = 'admin');

-- Áp dụng chính sách: nhân viên đọc và tạo bản chưa xác nhận; xác nhận đi qua server để kiểm tra ngưỡng
create policy policy_applications_staff_select on public.policy_applications
  for select to authenticated using (public.is_staff_or_admin());
create policy policy_applications_staff_insert on public.policy_applications
  for insert to authenticated
  with check (public.is_staff_or_admin() and status in ('calculated', 'pending_approval'));
create policy policy_applications_admin_update on public.policy_applications
  for update to authenticated
  using (public.current_role_code() = 'admin') with check (public.current_role_code() = 'admin');
create policy policy_applications_select_own on public.policy_applications
  for select to authenticated
  using (order_id in (
    select o.id from public.print_orders o
    join public.customers c on c.id = o.customer_id
    where c.account_id = public.current_account_id()));

-- Danh mục hạn chế: nhân viên đọc, Admin ghi
create policy restricted_materials_staff_select on public.restricted_materials
  for select to authenticated using (public.is_staff_or_admin());
create policy restricted_materials_admin_all on public.restricted_materials
  for all to authenticated
  using (public.current_role_code() = 'admin') with check (public.current_role_code() = 'admin');

-- Kỳ báo cáo: chỉ Admin
create policy report_snapshots_admin_all on public.report_snapshots
  for all to authenticated
  using (public.current_role_code() = 'admin') with check (public.current_role_code() = 'admin');
create policy report_items_admin_all on public.report_items
  for all to authenticated
  using (public.current_role_code() = 'admin') with check (public.current_role_code() = 'admin');
