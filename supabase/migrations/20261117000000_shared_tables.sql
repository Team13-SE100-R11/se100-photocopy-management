-- =============================================================================
-- #5 – Bảng dùng chung: roles, accounts, customers, printers, print_orders
-- Cột/ràng buộc roles, accounts, customers theo docs/data/accounts.md (#12).
-- printers, print_orders là phần lõi; #13 (orders) và #15 (printers) bổ sung
-- cột nghiệp vụ bằng migration riêng (ALTER TABLE ... ADD COLUMN).
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Hàm dùng chung
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. roles
-- -----------------------------------------------------------------------------
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  code varchar(30) not null unique check (code in ('admin', 'staff', 'customer')),
  name varchar(100) not null unique,
  description text null,
  is_system boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_roles_updated_at
  before update on public.roles
  for each row execute function public.set_updated_at();

-- Vai trò là dữ liệu hệ thống, cần có ở mọi môi trường (không để trong seed.sql).
insert into public.roles (code, name, description) values
  ('admin',    'Admin',      'Chủ cửa hàng / quản trị hệ thống'),
  ('staff',    'Nhân viên',  'Nhân viên quầy, vận hành máy in, giao nhận'),
  ('customer', 'Khách hàng', 'Khách hàng có tài khoản');

-- -----------------------------------------------------------------------------
-- 2. accounts
-- -----------------------------------------------------------------------------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid null unique references auth.users(id) on delete restrict,
  username varchar(100) not null unique check (length(btrim(username)) >= 3),
  email varchar(255) null,
  role_id uuid not null references public.roles(id) on delete restrict,
  is_active boolean not null default true,
  locked_at timestamptz null,
  locked_by uuid null references public.accounts(id) on delete restrict,
  lock_reason text null,
  last_login_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_accounts_email_not_blank check (email is null or length(btrim(email)) > 0),
  constraint chk_accounts_locked_at check (is_active = true or locked_at is not null),
  constraint chk_accounts_not_self_locked check (locked_by is null or locked_by <> id)
);

create unique index uq_accounts_username_lower on public.accounts (lower(username));
create unique index uq_accounts_email_lower on public.accounts (lower(email)) where email is not null;
create index idx_accounts_role_id on public.accounts (role_id);

create trigger trg_accounts_updated_at
  before update on public.accounts
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. customers (gộp Customer / RemoteCustomer / WalkInCustomer)
-- -----------------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  customer_code varchar(30) not null unique,
  account_id uuid null unique references public.accounts(id) on delete restrict,
  customer_name varchar(150) not null check (length(btrim(customer_name)) > 0),
  phone varchar(20) not null unique check (phone ~ '^(0|\+84)[0-9]{9,10}$'),
  email varchar(255) null,
  is_guest boolean not null default true,
  no_show_count integer not null default 0 check (no_show_count >= 0),
  is_prepay_required boolean not null default false,
  is_active boolean not null default true,
  note text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_customers_guest_account_sync check (is_guest = (account_id is null)),
  constraint chk_customers_prepay_threshold check (no_show_count < 2 or is_prepay_required = true)
);

create index idx_customers_name on public.customers (customer_name);

-- Tự bật trả trước 100% khi bỏ đơn >= 2 lần (UC 4.4.4, #77, #104)
create or replace function public.sync_customer_prepay_flag()
returns trigger
language plpgsql
as $$
begin
  if new.no_show_count >= 2 then
    new.is_prepay_required := true;
  end if;
  return new;
end;
$$;

create trigger trg_customers_sync_prepay
  before insert or update of no_show_count on public.customers
  for each row execute function public.sync_customer_prepay_flag();

create trigger trg_customers_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. printers (lõi; #15 bổ sung cột chi tiết)
-- -----------------------------------------------------------------------------
create table public.printers (
  id uuid primary key default gen_random_uuid(),
  code varchar(30) not null unique,
  name varchar(150) not null check (length(btrim(name)) > 0),
  printer_type varchar(30) not null check (printer_type in ('mono_laser', 'color_laser', 'inkjet', 'large_format', 'photocopier')),
  status varchar(20) not null default 'ready'
    check (status in ('ready', 'busy', 'incident', 'maintenance', 'offline')),
  location varchar(100) null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_printers_status on public.printers (status) where is_active;

create trigger trg_printers_updated_at
  before update on public.printers
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. print_orders (lõi; #13 bổ sung cột chi tiết)
-- -----------------------------------------------------------------------------
create table public.print_orders (
  id uuid primary key default gen_random_uuid(),
  order_code varchar(30) not null unique,
  customer_id uuid not null references public.customers(id) on delete restrict,
  created_by uuid null references public.accounts(id) on delete restrict,
  channel varchar(20) not null check (channel in ('online', 'counter')),
  status varchar(20) not null default 'pending'
    check (status in ('pending', 'quoted', 'confirmed', 'queued', 'printing', 'completed', 'delivered', 'cancelled')),
  is_priority boolean not null default false,
  total_amount numeric(12, 0) not null default 0 check (total_amount >= 0),
  due_at timestamptz null,
  note text null,
  cancelled_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_print_orders_due_after_created check (due_at is null or due_at >= created_at),
  constraint chk_print_orders_cancelled_at check (status <> 'cancelled' or cancelled_at is not null)
);

create index idx_print_orders_customer_id on public.print_orders (customer_id);
create index idx_print_orders_status_created on public.print_orders (status, created_at);

create trigger trg_print_orders_updated_at
  before update on public.print_orders
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. Hàm trợ giúp RLS (docs/data/accounts.md mục 5); chi tiết phân quyền ở #147
-- -----------------------------------------------------------------------------
create or replace function public.current_account_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.id
  from public.accounts a
  where a.auth_user_id = auth.uid() and a.is_active
$$;

create or replace function public.current_role_code()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select r.code
  from public.accounts a
  join public.roles r on r.id = a.role_id
  where a.auth_user_id = auth.uid() and a.is_active
$$;

create or replace function public.is_staff_or_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_role_code() in ('admin', 'staff'), false)
$$;

-- -----------------------------------------------------------------------------
-- 7. Row Level Security – mức nền. Khách vãng lai (anon) không truy cập trực tiếp,
--    mọi thao tác của họ đi qua Route Handler phía server.
-- -----------------------------------------------------------------------------
alter table public.roles        enable row level security;
alter table public.accounts     enable row level security;
alter table public.customers    enable row level security;
alter table public.printers     enable row level security;
alter table public.print_orders enable row level security;

-- roles: mọi tài khoản đăng nhập được đọc; chỉ admin sửa
create policy roles_select on public.roles
  for select to authenticated using (true);
create policy roles_admin_all on public.roles
  for all to authenticated
  using (public.current_role_code() = 'admin')
  with check (public.current_role_code() = 'admin');

-- accounts: tự đọc dòng của mình; admin toàn quyền
create policy accounts_select_self on public.accounts
  for select to authenticated using (auth_user_id = auth.uid());
create policy accounts_admin_all on public.accounts
  for all to authenticated
  using (public.current_role_code() = 'admin')
  with check (public.current_role_code() = 'admin');

-- customers: nhân viên/admin toàn quyền; khách chỉ đọc hồ sơ của mình.
-- Khách sửa thông tin liên hệ đi qua API server (#147) để không tự đổi
-- được no_show_count / is_prepay_required.
create policy customers_staff_all on public.customers
  for all to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());
create policy customers_select_self on public.customers
  for select to authenticated using (account_id = public.current_account_id());

-- printers: mọi tài khoản đọc; nhân viên/admin sửa
create policy printers_select on public.printers
  for select to authenticated using (true);
create policy printers_staff_write on public.printers
  for all to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());

-- print_orders: nhân viên/admin toàn quyền; khách đọc & tạo đơn của mình
create policy print_orders_staff_all on public.print_orders
  for all to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());
create policy print_orders_select_own on public.print_orders
  for select to authenticated
  using (customer_id in (select c.id from public.customers c where c.account_id = public.current_account_id()));
create policy print_orders_insert_own on public.print_orders
  for insert to authenticated
  with check (
    channel = 'online'
    and status = 'pending'
    and customer_id in (select c.id from public.customers c where c.account_id = public.current_account_id())
  );
