-- #57, #93, #99, #112: supporting schema for assigned account, production,
-- delivery, notification, customer-care and quality-claim workflows.
-- Depends on 20261117000000_shared_tables.sql and 20261215000000_reports.sql.
-- print_configs and queue_entries belong to unmerged #13/#15 migrations. Their
-- UUID columns are kept here without foreign keys until those migrations land.
-- Atomic #97 reprint-order creation is deferred until #13 print_files/print_configs
-- and #15 queue_entries are present: those schemas are required to duplicate a
-- configuration without reusing a file row across orders and to prioritize work.

-- -----------------------------------------------------------------------------
-- Accounts, employees, customer care and quality claims (#58-62, #113-115)
-- -----------------------------------------------------------------------------
create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  code varchar(100) not null unique,
  name varchar(150) not null,
  module varchar(50) not null check (
    module in ('accounts', 'orders', 'pricing', 'payments', 'printers', 'production', 'delivery', 'inventory', 'reports', 'policies')
  ),
  description text,
  created_at timestamptz not null default now()
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete restrict,
  permission_id uuid not null references public.permissions(id) on delete restrict,
  granted_by uuid references public.accounts(id) on delete restrict,
  granted_at timestamptz not null default now(),
  primary key (role_id, permission_id)
);

insert into public.permissions (code, name, module, description) values
  ('roles.assign', 'Phân quyền', 'accounts', 'Quản lý quyền theo vai trò'),
  ('accounts.manage', 'Quản lý tài khoản nhân viên', 'accounts', 'Tạo, khóa và mở khóa tài khoản nhân viên'),
  ('pricing.view', 'Xem bảng giá', 'pricing', 'Xem bảng giá hiện hành'),
  ('pricing.manage', 'Thiết lập bảng giá', 'pricing', 'Tạo và quản lý bảng giá'),
  ('orders.create', 'Tạo đơn tại quầy', 'orders', 'Tạo đơn in theo yêu cầu khách hàng'),
  ('orders.confirm', 'Kiểm tra và xác nhận đơn', 'orders', 'Kiểm tra cấu hình và xác nhận đơn in'),
  ('payments.collect', 'Thu tiền và xuất hóa đơn', 'payments', 'Ghi nhận khoản thu và lập hóa đơn'),
  ('payments.refund', 'Duyệt hoàn tiền trên 50.000đ', 'payments', 'Duyệt hồ sơ hoàn tiền vượt thẩm quyền nhân viên'),
  ('printers.manage', 'Quản lý hàng đợi và máy in', 'printers', 'Điều phối hàng đợi và cấu hình máy in'),
  ('inventory.manage', 'Quản lý kho vật tư', 'inventory', 'Nhập, xuất và kiểm kê vật tư'),
  ('reports.view', 'Xem báo cáo và chốt kỳ', 'reports', 'Xem số liệu và chốt kỳ báo cáo'),
  ('policies.manage', 'Thiết lập chính sách', 'policies', 'Quản lý chính sách hủy, đổi và hoàn tiền'),
  ('customers.read', 'Xem hồ sơ khách hàng', 'accounts', 'Xem hồ sơ và lịch sử khách hàng'),
  ('customers.manage', 'Cập nhật hồ sơ khách hàng', 'accounts', 'Tạo và cập nhật hồ sơ tại quầy'),
  ('orders.manage', 'Quản lý đơn in', 'orders', 'Tiếp nhận và cập nhật đơn in'),
  ('production.manage', 'Quản lý tiến trình in', 'production', 'Cập nhật tiến độ, sự cố và điều phối máy'),
  ('delivery.manage', 'Quản lý giao nhận', 'delivery', 'Lập phiếu giao, thu tiền còn lại và liên hệ khách'),
  ('delivery.confirm_abandoned', 'Xác nhận đơn bỏ', 'delivery', 'Admin xác nhận bỏ nhận và cập nhật số lần bỏ'),
  ('claims.submit', 'Gửi khiếu nại', 'accounts', 'Gửi khiếu nại chất lượng đơn đã giao'),
  ('claims.assess', 'Đối chiếu khiếu nại', 'accounts', 'Đánh giá nguyên nhân và kết luận trong thẩm quyền'),
  ('care.manage', 'Xử lý hỗ trợ khách hàng', 'accounts', 'Tiếp nhận, phản hồi và đóng yêu cầu hỗ trợ')
on conflict (code) do nothing;

-- Stable lifecycle timestamps back reminder and delivery windows. The base
-- #5 table has no completed/delivered/no-show timestamps.
alter table public.print_orders
  add column completed_at timestamptz,
  add column delivered_at timestamptz,
  add column abandoned_at timestamptz;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code = 'admin'
on conflict (role_id, permission_id) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'pricing.view', 'orders.create', 'orders.confirm', 'payments.collect',
  'production.manage', 'printers.manage', 'inventory.manage',
  'customers.read', 'customers.manage', 'orders.manage', 'delivery.manage',
  'claims.assess', 'care.manage'
)
where r.code = 'staff'
on conflict (role_id, permission_id) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in ('pricing.view', 'claims.submit')
where r.code = 'customer'
on conflict (role_id, permission_id) do nothing;

create or replace function public.prevent_revoke_admin_rbac()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role_code text;
  v_permission_code text;
begin
  select r.code into v_role_code from public.roles r where r.id = old.role_id;
  select p.code into v_permission_code from public.permissions p where p.id = old.permission_id;
  if v_role_code = 'admin' and v_permission_code = 'roles.assign' then
    raise exception 'Cannot revoke roles.assign from the admin role';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger trg_prevent_revoke_admin_rbac
before update or delete on public.role_permissions
for each row execute function public.prevent_revoke_admin_rbac();

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  employee_code varchar(30) not null unique,
  account_id uuid not null unique references public.accounts(id) on delete restrict,
  full_name varchar(150) not null check (length(btrim(full_name)) > 0),
  phone varchar(20) not null unique check (phone ~ '^(0|\+84)[0-9]{9,10}$'),
  position varchar(100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_employees_updated_at
before update on public.employees
for each row execute function public.set_updated_at();

create or replace function public.sync_employee_active_from_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_active is distinct from old.is_active then
    update public.employees
       set is_active = new.is_active
     where account_id = new.id and is_active is distinct from new.is_active;
  end if;
  return new;
end;
$$;

create trigger trg_accounts_sync_employee_active
after update of is_active on public.accounts
for each row execute function public.sync_employee_active_from_account();

create or replace function public.normalize_vn_phone(p_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_digits text;
begin
  v_digits := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  if left(v_digits, 2) = '84' then
    v_digits := '0' || substr(v_digits, 3);
  end if;
  if length(v_digits) = 9 then
    v_digits := '0' || v_digits;
  end if;
  if v_digits !~ '^0[0-9]{9}$' then
    return null;
  end if;
  return v_digits;
end;
$$;

create table public.phone_otp_verifications (
  id uuid primary key default gen_random_uuid(),
  phone varchar(20) not null check (phone ~ '^(0|\+84)[0-9]{9,10}$'),
  otp_hash varchar(255) not null,
  purpose varchar(30) not null default 'register'
    check (purpose in ('register', 'reset_password', 'verify_phone')),
  attempt_count smallint not null default 0 check (attempt_count >= 0),
  max_attempts smallint not null default 5 check (max_attempts > 0),
  expires_at timestamptz not null,
  verified_at timestamptz,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at),
  check (verified_at is null or verified_at <= expires_at),
  check (consumed_at is null or (verified_at is not null and consumed_at >= verified_at)),
  check (attempt_count <= max_attempts)
);

create index idx_phone_otp_phone_purpose_created
  on public.phone_otp_verifications (phone, purpose, created_at desc);

create or replace function public.verify_phone_otp(
  p_phone text,
  p_otp_hash text,
  p_purpose text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := public.normalize_vn_phone(p_phone);
  v_otp public.phone_otp_verifications%rowtype;
  v_updated integer;
begin
  if v_phone is null or nullif(p_otp_hash, '') is null
     or p_purpose not in ('register', 'reset_password', 'verify_phone') then
    return false;
  end if;

  select ov.* into v_otp
    from public.phone_otp_verifications ov
   where ov.phone = v_phone and ov.purpose = p_purpose
     and ov.verified_at is null and ov.consumed_at is null
     and ov.expires_at > clock_timestamp() and ov.attempt_count < ov.max_attempts
   order by ov.created_at desc
   limit 1 for update;
  if not found then return false; end if;

  if v_otp.otp_hash = p_otp_hash then
    update public.phone_otp_verifications
       set verified_at = clock_timestamp()
     where id = v_otp.id and verified_at is null and consumed_at is null
       and expires_at > clock_timestamp() and attempt_count < max_attempts;
    get diagnostics v_updated = row_count;
    return v_updated = 1;
  end if;

  update public.phone_otp_verifications
     set attempt_count = attempt_count + 1
   where id = v_otp.id and verified_at is null and consumed_at is null
     and attempt_count < max_attempts;
  return false;
end;
$$;

create table public.customer_care_requests (
  id uuid primary key default gen_random_uuid(),
  care_code varchar(30) not null unique,
  customer_id uuid not null references public.customers(id) on delete restrict,
  order_id uuid references public.print_orders(id) on delete restrict,
  channel varchar(20) not null check (channel in ('web', 'counter', 'phone', 'other')),
  content text not null check (length(btrim(content)) > 0),
  status varchar(20) not null default 'open'
    check (status in ('open', 'in_progress', 'resolved', 'closed')),
  assigned_to uuid references public.accounts(id) on delete restrict,
  created_by uuid references public.accounts(id) on delete restrict,
  resolution text,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  updated_at timestamptz not null default now(),
  check (status <> 'closed' or (length(btrim(coalesce(resolution, ''))) > 0 and closed_at is not null)),
  check (closed_at is null or closed_at >= created_at)
);

create index idx_customer_care_requests_customer_created
  on public.customer_care_requests (customer_id, created_at desc);
create index idx_customer_care_requests_status_created
  on public.customer_care_requests (status, created_at desc);

create trigger trg_customer_care_requests_updated_at
before update on public.customer_care_requests
for each row execute function public.set_updated_at();

create table public.customer_care_interactions (
  id uuid primary key default gen_random_uuid(),
  care_id uuid not null references public.customer_care_requests(id) on delete restrict,
  actor_id uuid references public.accounts(id) on delete restrict,
  direction varchar(20) not null check (direction in ('inbound', 'outbound', 'internal_note')),
  channel varchar(20) not null check (channel in ('web', 'counter', 'phone', 'other')),
  content text not null check (length(btrim(content)) > 0),
  created_at timestamptz not null default now()
);

create index idx_customer_care_interactions_care_created
  on public.customer_care_interactions (care_id, created_at);

create table public.quality_claims (
  id uuid primary key default gen_random_uuid(),
  claim_code varchar(30) not null unique,
  order_id uuid not null references public.print_orders(id) on delete restrict,
  -- print_configs is owned by #13 and is not in the current migration chain.
  config_id uuid,
  customer_id uuid not null references public.customers(id) on delete restrict,
  care_id uuid references public.customer_care_requests(id) on delete restrict,
  description text not null check (length(btrim(description)) > 0),
  defect_qty integer not null check (defect_qty > 0),
  cause varchar(30) check (cause in ('shop_error', 'customer_file_error', 'no_error')),
  resolution_type varchar(30)
    check (resolution_type in ('free_reprint', 'refund', 'paid_reprint', 'rejected')),
  resolution text,
  reprint_order_id uuid references public.print_orders(id) on delete restrict,
  refund_application_id uuid references public.policy_applications(id) on delete restrict,
  is_overdue_submission boolean not null default false,
  status varchar(20) not null default 'open'
    check (status in ('open', 'assessing', 'pending_admin', 'decided', 'closed')),
  response_due_at timestamptz,
  created_at timestamptz not null default now(),
  decided_by uuid references public.accounts(id) on delete restrict,
  decided_at timestamptz,
  closed_at timestamptz,
  updated_at timestamptz not null default now(),
  check (reprint_order_id is null or reprint_order_id <> order_id),
  check (status not in ('decided', 'closed') or (
    cause is not null and resolution_type is not null and
    length(btrim(coalesce(resolution, ''))) > 0 and decided_by is not null
  )),
  check (status <> 'closed' or closed_at is not null),
  check (closed_at is null or closed_at >= created_at)
);

create index idx_quality_claims_customer_created on public.quality_claims (customer_id, created_at desc);
create index idx_quality_claims_status_created on public.quality_claims (status, created_at desc);

create trigger trg_quality_claims_updated_at
before update on public.quality_claims
for each row execute function public.set_updated_at();

-- Customer contact details are self-service. Staff and service-role workflows
-- cannot change the customer's no-show risk counters directly.
create or replace function public.guard_customer_no_show_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role'
     and (new.no_show_count is distinct from old.no_show_count
          or new.is_prepay_required is distinct from old.is_prepay_required) then
    raise exception 'Only the service-side admin no-show workflow may update customer no-show fields';
  end if;
  return new;
end;
$$;

create trigger trg_customers_guard_no_show_fields
before update of no_show_count, is_prepay_required on public.customers
for each row execute function public.guard_customer_no_show_fields();

create or replace function public.upsert_guest_customer(
  p_customer_name text,
  p_phone text,
  p_email text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := public.normalize_vn_phone(p_phone);
  v_customer_id uuid;
  v_name text := btrim(coalesce(p_customer_name, ''));
begin
  if v_phone is null then raise exception 'Invalid Vietnamese phone number'; end if;
  if length(v_name) < 2 then raise exception 'Customer name is required'; end if;

  -- Serialize guest creation with account registration for the same phone.
  perform pg_advisory_xact_lock(hashtext(v_phone));

  insert into public.customers (customer_code, customer_name, phone, email, is_guest)
  values (
    'KH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
    v_name,
    v_phone,
    nullif(btrim(coalesce(p_email, '')), ''),
    true
  )
  on conflict (phone) do nothing;

  select c.id into v_customer_id
    from public.customers c
   where c.phone = v_phone and c.is_active;
  if v_customer_id is null then raise exception 'Customer profile is inactive'; end if;
  return v_customer_id;
end;
$$;

create or replace function public.claim_guest_customer(
  p_phone text,
  p_account_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := public.normalize_vn_phone(p_phone);
  v_customer public.customers%rowtype;
begin
  if v_phone is null then raise exception 'Invalid Vietnamese phone number'; end if;
  if not exists (
    select 1 from public.accounts a
    join public.roles r on r.id = a.role_id
    where a.id = p_account_id and a.is_active and r.code = 'customer'
  ) then
    raise exception 'Active customer account required';
  end if;

  select c.* into v_customer
    from public.customers c
   where c.phone = v_phone
   for update;
  if not found then raise exception 'Customer profile not found'; end if;
  if v_customer.account_id is not null and v_customer.account_id <> p_account_id then
    raise exception 'Phone number is already linked to another account';
  end if;

  update public.customers
     set account_id = p_account_id,
         is_guest = false
   where id = v_customer.id and account_id is null;
  return v_customer.id;
end;
$$;

-- Call only after the server has verified the customer's OTP and created the
-- Supabase Auth user. The profile and phone-claim update share one DB transaction.
create or replace function public.create_customer_account_profile(
  p_auth_user_id uuid,
  p_username text,
  p_email text,
  p_customer_name text,
  p_phone text
)
returns table (account_id uuid, customer_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account_id uuid;
  v_customer_id uuid;
  v_existing_customer public.customers%rowtype;
  v_otp_id uuid;
  v_phone text := public.normalize_vn_phone(p_phone);
  v_role_id uuid;
begin
  if p_auth_user_id is null or v_phone is null then raise exception 'Auth user and valid phone are required'; end if;
  if length(btrim(coalesce(p_username, ''))) < 3 then raise exception 'Username must contain at least 3 characters'; end if;
  if length(btrim(coalesce(p_email, ''))) = 0 then raise exception 'Email is required'; end if;
  if length(btrim(coalesce(p_customer_name, ''))) < 2 then raise exception 'Customer name is required'; end if;

  -- Match a concurrently created walk-in profile before creating a new one.
  -- The same transaction-scoped lock is used by upsert_guest_customer().
  perform pg_advisory_xact_lock(hashtext(v_phone));

  select ov.id into v_otp_id
    from public.phone_otp_verifications ov
   where ov.phone = v_phone and ov.purpose = 'register'
     and ov.verified_at is not null and ov.consumed_at is null
     and ov.verified_at <= ov.expires_at
   order by ov.created_at desc
   limit 1 for update;
  if v_otp_id is null then raise exception 'A verified, unused registration OTP is required'; end if;
  update public.phone_otp_verifications set consumed_at = clock_timestamp() where id = v_otp_id;

  select r.id into v_role_id from public.roles r where r.code = 'customer';
  if v_role_id is null then raise exception 'Customer role is not configured'; end if;

  insert into public.accounts (auth_user_id, username, email, role_id)
  values (p_auth_user_id, lower(btrim(p_username)), lower(btrim(p_email)), v_role_id)
  returning id into v_account_id;

  -- A new registrant may have an existing walk-in profile, or may be a new
  -- customer. Lock an existing phone record before linking it so two signup
  -- attempts cannot both claim the same guest profile. claim_guest_customer()
  -- intentionally raises when no profile exists, so only call it when found.
  select c.* into v_existing_customer
    from public.customers c
   where c.phone = v_phone
   for update;

  if found then
    if v_existing_customer.account_id is not null
       and v_existing_customer.account_id <> v_account_id then
      raise exception 'Phone number is already linked to another account';
    end if;

    v_customer_id := public.claim_guest_customer(v_phone, v_account_id);
    update public.customers
       set customer_name = btrim(p_customer_name),
           email = lower(btrim(p_email))
     where id = v_customer_id;
  else
    insert into public.customers (
      customer_code, account_id, customer_name, phone, email, is_guest
    ) values (
      'KH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
      v_account_id, btrim(p_customer_name), v_phone, lower(btrim(p_email)), false
    ) returning id into v_customer_id;
  end if;

  return query select v_account_id, v_customer_id;
end;
$$;

create or replace function public.create_employee_account_profile(
  p_auth_user_id uuid,
  p_username text,
  p_email text,
  p_full_name text,
  p_phone text,
  p_employee_code text,
  p_position text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account_id uuid;
  v_role_id uuid;
  v_phone text := public.normalize_vn_phone(p_phone);
begin
  if p_auth_user_id is null or v_phone is null then raise exception 'Auth user and valid phone are required'; end if;
  if length(btrim(coalesce(p_username, ''))) < 3 then raise exception 'Username must contain at least 3 characters'; end if;
  if length(btrim(coalesce(p_full_name, ''))) < 2 then raise exception 'Employee name is required'; end if;
  if length(btrim(coalesce(p_employee_code, ''))) = 0 then raise exception 'Employee code is required'; end if;

  select r.id into v_role_id from public.roles r where r.code = 'staff';
  if v_role_id is null then raise exception 'Staff role is not configured'; end if;

  insert into public.accounts (auth_user_id, username, email, role_id)
  values (
    p_auth_user_id,
    lower(btrim(p_username)),
    nullif(lower(btrim(coalesce(p_email, ''))), ''),
    v_role_id
  ) returning id into v_account_id;

  insert into public.employees (employee_code, account_id, full_name, phone, position)
  values (btrim(p_employee_code), v_account_id, btrim(p_full_name), v_phone, nullif(btrim(coalesce(p_position, '')), ''));
  return v_account_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Delivery, notifications and event outbox (#100-104)
-- -----------------------------------------------------------------------------
create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  delivery_code varchar(30) not null unique,
  order_id uuid not null references public.print_orders(id) on delete restrict,
  handover_at timestamptz not null default now(),
  delivered_by uuid not null references public.accounts(id) on delete restrict,
  receiver_name varchar(150) not null check (length(btrim(receiver_name)) > 0),
  receiver_phone varchar(20) check (receiver_phone is null or receiver_phone ~ '^(0|\+84)[0-9]{9,10}$'),
  status varchar(30) not null default 'pending_confirmation'
    check (status in ('pending_confirmation', 'issue_reported', 'delivered', 'cancelled')),
  confirmation_key varchar(100) unique,
  confirmation_method varchar(30)
    check (confirmation_method in ('counter_sign', 'otp', 'qr_scan', 'staff_verified')),
  confirmed_at timestamptz,
  issue_note text,
  note text,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'delivered' or (confirmed_at is not null and confirmation_method is not null)),
  check (status <> 'issue_reported' or length(btrim(coalesce(issue_note, ''))) > 0),
  check (confirmed_at is null or confirmed_at >= handover_at)
);

create index idx_deliveries_order_handover on public.deliveries (order_id, handover_at desc);
create index idx_deliveries_status_handover on public.deliveries (status, handover_at);

create trigger trg_deliveries_updated_at
before update on public.deliveries
for each row execute function public.set_updated_at();

create or replace function public.validate_delivery_handover_time()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_order_created_at timestamptz;
begin
  select o.created_at into v_order_created_at
    from public.print_orders o where o.id = new.order_id;
  if v_order_created_at is null then raise exception 'Print order not found'; end if;
  if new.handover_at < v_order_created_at then
    raise exception 'Delivery cannot precede order creation';
  end if;
  return new;
end;
$$;

create trigger trg_deliveries_validate_handover
before insert or update of order_id, handover_at on public.deliveries
for each row execute function public.validate_delivery_handover_time();

create table public.delivery_items (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.deliveries(id) on delete restrict,
  -- print_configs is owned by #13 and is not in the current migration chain.
  config_id uuid not null,
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now(),
  unique (delivery_id, config_id)
);

create index idx_delivery_items_delivery on public.delivery_items (delivery_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id) on delete restrict,
  recipient_account_id uuid references public.accounts(id) on delete restrict,
  order_id uuid references public.print_orders(id) on delete restrict,
  notification_type varchar(30) not null default 'order_status'
    check (notification_type in ('order_status', 'pickup_reminder', 'incident_delay', 'claim_update', 'care_reply', 'system')),
  title varchar(200) not null check (length(btrim(title)) > 0),
  event_key varchar(150) not null unique,
  content text not null check (length(btrim(content)) > 0),
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check ((customer_id is not null) <> (recipient_account_id is not null)),
  check (is_read = false or read_at is not null),
  check (read_at is null or read_at >= created_at)
);

create index idx_notifications_customer_created
  on public.notifications (customer_id, created_at desc);
create index idx_notifications_account_created
  on public.notifications (recipient_account_id, created_at desc);
create index idx_notifications_unread_customer
  on public.notifications (customer_id, created_at desc) where not is_read;

create table public.delivery_contact_logs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.print_orders(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  overdue_kind varchar(30) not null check (overdue_kind in ('print_overdue', 'pickup_overdue')),
  action_type varchar(30) not null check (
    action_type in ('reminder_day_1', 'reminder_day_3', 'staff_contact', 'mark_overdue_7d', 'confirm_abandoned')
  ),
  attempt_no smallint not null default 1 check (attempt_no >= 1),
  contact_result varchar(30) check (
    contact_result in ('reached', 'no_answer', 'rescheduled', 'confirmed_pickup', 'abandoned')
  ),
  rescheduled_pickup_at timestamptz,
  note text,
  acted_by uuid references public.accounts(id) on delete restrict,
  event_key varchar(150) unique,
  created_at timestamptz not null default now(),
  check (action_type <> 'confirm_abandoned' or acted_by is not null),
  check (contact_result <> 'rescheduled' or rescheduled_pickup_at is not null)
);

create index idx_delivery_contact_logs_order_created
  on public.delivery_contact_logs (order_id, created_at desc);
create index idx_delivery_contact_logs_customer_created
  on public.delivery_contact_logs (customer_id, created_at desc);

create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  event_key varchar(150) not null unique,
  event_type varchar(60) not null,
  order_id uuid references public.print_orders(id) on delete restrict,
  customer_id uuid references public.customers(id) on delete restrict,
  recipient_account_id uuid references public.accounts(id) on delete restrict,
  payload jsonb not null default '{}'::jsonb,
  status varchar(20) not null default 'PENDING' check (status in ('PENDING', 'SENT', 'FAILED')),
  retry_count smallint not null default 0 check (retry_count >= 0),
  last_error text,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  check ((customer_id is not null) <> (recipient_account_id is not null))
);

create index idx_notification_outbox_pending on public.notification_outbox (created_at)
  where status in ('PENDING', 'FAILED');

-- -----------------------------------------------------------------------------
-- Print progress, machine incidents and affected print sessions (#94-97)
-- -----------------------------------------------------------------------------
create table public.print_progresses (
  id uuid primary key default gen_random_uuid(),
  progress_code varchar(30) not null unique,
  order_id uuid not null references public.print_orders(id) on delete restrict,
  -- print_configs and queue_entries are owned by #13/#15 and are not yet migrated.
  config_id uuid not null,
  queue_entry_id uuid,
  printer_id uuid not null references public.printers(id) on delete restrict,
  transferred_from_progress_id uuid references public.print_progresses(id) on delete restrict,
  operator_id uuid references public.accounts(id) on delete restrict,
  planned_qty integer not null check (planned_qty > 0),
  completed_qty integer not null default 0 check (completed_qty >= 0 and completed_qty <= planned_qty),
  wasted_qty integer not null default 0 check (wasted_qty >= 0),
  finishing_completed boolean not null default false,
  status varchar(20) not null default 'pending'
    check (status in ('pending', 'printing', 'interrupted', 'transferred', 'completed', 'cancelled')),
  note text,
  started_at timestamptz,
  finished_at timestamptz,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (transferred_from_progress_id is null or transferred_from_progress_id <> id),
  check (status <> 'printing' or started_at is not null),
  check (finished_at is null or started_at is null or finished_at >= started_at),
  check (status <> 'completed' or (completed_qty = planned_qty and finishing_completed and finished_at is not null))
);

create index idx_print_progresses_order on public.print_progresses (order_id, created_at);
create index idx_print_progresses_printer_status on public.print_progresses (printer_id, status);
create index idx_print_progresses_transfer on public.print_progresses (transferred_from_progress_id)
  where transferred_from_progress_id is not null;
create unique index uq_print_progresses_one_active_config
  on public.print_progresses (order_id, config_id)
  where status in ('pending', 'printing', 'interrupted');

-- Backfill existing order lifecycle times where possible before making them
-- required by status. Use the last completed session, falling back to the
-- baseline order timestamp for legacy rows without progress history.
update public.print_orders o
   set completed_at = coalesce((
     select max(p.finished_at) from public.print_progresses p
      where p.order_id = o.id and p.status = 'completed'
   ), o.updated_at)
 where o.status in ('completed', 'delivered') and o.completed_at is null;
update public.print_orders o
   set delivered_at = coalesce(o.completed_at, o.updated_at)
 where o.status = 'delivered' and o.delivered_at is null;

alter table public.print_orders
  add constraint chk_print_orders_completed_at
    check (status not in ('completed', 'delivered') or completed_at is not null),
  add constraint chk_print_orders_delivered_at
    check (status <> 'delivered' or delivered_at is not null),
  add constraint chk_print_orders_lifecycle_times
    check (
      (delivered_at is null or (completed_at is not null and delivered_at >= completed_at))
      and (abandoned_at is null or (completed_at is not null and abandoned_at >= completed_at))
    );
create index idx_print_orders_pickup_reminders
  on public.print_orders (completed_at, id)
  where status = 'completed' and abandoned_at is null;

create or replace function public.set_print_order_lifecycle_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  if tg_op = 'INSERT' then
    if new.status in ('completed', 'delivered') then
      new.completed_at := coalesce(new.completed_at, v_now);
    end if;
    if new.status = 'delivered' then
      new.delivered_at := coalesce(new.delivered_at, v_now);
    end if;
  else
    if old.completed_at is not null then
      new.completed_at := old.completed_at;
    elsif new.status in ('completed', 'delivered') then
      new.completed_at := coalesce(new.completed_at, v_now);
    end if;
    if old.delivered_at is not null then
      new.delivered_at := old.delivered_at;
    elsif new.status = 'delivered' then
      new.delivered_at := coalesce(new.delivered_at, v_now);
    end if;
    if old.abandoned_at is not null then
      new.abandoned_at := old.abandoned_at;
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_print_orders_lifecycle_timestamps
before insert or update on public.print_orders
for each row execute function public.set_print_order_lifecycle_timestamps();

create trigger trg_print_progresses_updated_at
before update on public.print_progresses
for each row execute function public.set_updated_at();

create or replace function public.bump_print_progress_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.version := old.version + 1;
  return new;
end;
$$;

create trigger trg_print_progresses_version
before update on public.print_progresses
for each row execute function public.bump_print_progress_version();

create table public.print_incidents (
  id uuid primary key default gen_random_uuid(),
  incident_code varchar(30) not null unique,
  printer_id uuid not null references public.printers(id) on delete restrict,
  printer_status_before_incident varchar(20) not null
    check (printer_status_before_incident in ('ready', 'busy', 'maintenance', 'offline')),
  severity varchar(20) not null default 'medium'
    check (severity in ('low', 'medium', 'high', 'critical')),
  description text not null check (length(btrim(description)) > 0),
  occurred_at timestamptz not null default now(),
  status varchar(20) not null default 'open' check (status in ('open', 'handling', 'resolved')),
  reported_by uuid not null references public.accounts(id) on delete restrict,
  handler_id uuid references public.accounts(id) on delete restrict,
  handling_plan text,
  resolution text,
  resolved_at timestamptz,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'resolved' or (length(btrim(coalesce(resolution, ''))) > 0 and handler_id is not null and resolved_at is not null)),
  check (resolved_at is null or resolved_at >= occurred_at)
);

create index idx_print_incidents_printer_status on public.print_incidents (printer_id, status);
create index idx_print_incidents_occurred on public.print_incidents (occurred_at desc);
create unique index uq_print_incidents_one_open_per_printer
  on public.print_incidents (printer_id)
  where status in ('open', 'handling');

create trigger trg_print_incidents_updated_at
before update on public.print_incidents
for each row execute function public.set_updated_at();

create or replace function public.bump_print_incident_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.version := old.version + 1;
  return new;
end;
$$;

create trigger trg_print_incidents_version
before update on public.print_incidents
for each row execute function public.bump_print_incident_version();

create table public.incident_impacts (
  incident_id uuid not null references public.print_incidents(id) on delete restrict,
  progress_id uuid not null references public.print_progresses(id) on delete restrict,
  interrupted_at timestamptz not null default now(),
  resumed_at timestamptz,
  completed_qty_at_interruption integer not null default 0 check (completed_qty_at_interruption >= 0),
  impact_action varchar(30) not null default 'interrupted'
    check (impact_action in ('interrupted', 'resumed_same_printer', 'transferred_to_other')),
  note text,
  primary key (incident_id, progress_id),
  check (resumed_at is null or resumed_at >= interrupted_at)
);

create index idx_incident_impacts_progress on public.incident_impacts (progress_id, interrupted_at desc);

-- -----------------------------------------------------------------------------
-- Atomic helpers. These functions are server-only and require the service role.
-- -----------------------------------------------------------------------------
create or replace function public.create_guest_customer(
  p_customer_name text,
  p_phone text,
  p_email text default null
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select public.upsert_guest_customer(p_customer_name, p_phone, p_email)
$$;

-- -----------------------------------------------------------------------------
-- RLS policies for the new tables
-- -----------------------------------------------------------------------------
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.employees enable row level security;
alter table public.phone_otp_verifications enable row level security;
alter table public.customer_care_requests enable row level security;
alter table public.customer_care_interactions enable row level security;
alter table public.quality_claims enable row level security;
alter table public.deliveries enable row level security;
alter table public.delivery_items enable row level security;
alter table public.notifications enable row level security;
alter table public.delivery_contact_logs enable row level security;
alter table public.notification_outbox enable row level security;
alter table public.print_progresses enable row level security;
alter table public.print_incidents enable row level security;
alter table public.incident_impacts enable row level security;

create policy permissions_authenticated_read on public.permissions
for select to authenticated using (true);
create policy permissions_admin_all on public.permissions
for all to authenticated using (public.current_role_code() = 'admin')
with check (public.current_role_code() = 'admin');

create policy role_permissions_authenticated_read on public.role_permissions
for select to authenticated using (true);
create policy role_permissions_admin_all on public.role_permissions
for all to authenticated using (public.current_role_code() = 'admin')
with check (public.current_role_code() = 'admin');

create policy employees_staff_read on public.employees
for select to authenticated using (public.is_staff_or_admin());
create policy employees_admin_write on public.employees
for all to authenticated using (public.current_role_code() = 'admin')
with check (public.current_role_code() = 'admin');

-- OTP hashes are accessible only through server-side service-role functions.
revoke all on public.phone_otp_verifications from anon, authenticated;
revoke all on public.notification_outbox from anon, authenticated;
revoke insert, update, delete on public.delivery_contact_logs from anon, authenticated;
grant all on public.phone_otp_verifications to service_role;
grant all on public.notification_outbox to service_role;
grant all on public.delivery_contact_logs to service_role;

create policy care_requests_staff_all on public.customer_care_requests
for all to authenticated using (public.is_staff_or_admin())
with check (public.is_staff_or_admin());
create policy care_requests_customer_read on public.customer_care_requests
for select to authenticated using (
  customer_id in (select c.id from public.customers c where c.account_id = public.current_account_id())
);
create policy care_requests_customer_create on public.customer_care_requests
for insert to authenticated with check (
  status = 'open'
  and created_by = public.current_account_id()
  and customer_id in (select c.id from public.customers c where c.account_id = public.current_account_id())
);

create policy care_interactions_staff_all on public.customer_care_interactions
for all to authenticated using (public.is_staff_or_admin())
with check (public.is_staff_or_admin());
create policy care_interactions_customer_read on public.customer_care_interactions
for select to authenticated using (
  direction <> 'internal_note'
  and exists (
    select 1 from public.customer_care_requests r
    join public.customers c on c.id = r.customer_id
    where r.id = care_id and c.account_id = public.current_account_id()
  )
);
create policy care_interactions_customer_inbound on public.customer_care_interactions
for insert to authenticated with check (
  direction = 'inbound'
  and actor_id = public.current_account_id()
  and exists (
    select 1 from public.customer_care_requests r
    join public.customers c on c.id = r.customer_id
    where r.id = care_id and c.account_id = public.current_account_id()
  )
);

create policy claims_staff_read on public.quality_claims
for select to authenticated using (public.is_staff_or_admin());
create policy claims_admin_all on public.quality_claims
for all to authenticated using (public.current_role_code() = 'admin')
with check (public.current_role_code() = 'admin');
create policy claims_staff_insert on public.quality_claims
for insert to authenticated with check (
  public.current_role_code() = 'staff'
  and is_overdue_submission = false
  and status in ('open', 'assessing')
);
create policy claims_staff_update_in_scope on public.quality_claims
for update to authenticated
using (public.current_role_code() = 'staff' and is_overdue_submission = false)
with check (
  public.current_role_code() = 'staff'
  and is_overdue_submission = false
  and status <> 'pending_admin'
  and (
    status not in ('decided', 'closed')
    or resolution_type <> 'refund'
    or (
      refund_application_id is not null
      and exists (
        select 1 from public.policy_applications pa
        where pa.id = refund_application_id and pa.refund_amount <= 50000
      )
    )
  )
);
create policy claims_customer_read on public.quality_claims
for select to authenticated using (
  customer_id in (select c.id from public.customers c where c.account_id = public.current_account_id())
);
create policy claims_customer_create on public.quality_claims
for insert to authenticated with check (
  customer_id in (select c.id from public.customers c where c.account_id = public.current_account_id())
  and status = 'open' and is_overdue_submission = false
  and decided_by is null and reprint_order_id is null
);

create policy deliveries_staff_select on public.deliveries
for select to authenticated using (public.is_staff_or_admin());
create policy deliveries_customer_read on public.deliveries
for select to authenticated using (
  order_id in (
    select o.id from public.print_orders o
    join public.customers c on c.id = o.customer_id
    where c.account_id = public.current_account_id()
  )
);
create policy delivery_items_staff_select on public.delivery_items
for select to authenticated using (public.is_staff_or_admin());
create policy delivery_items_customer_read on public.delivery_items
for select to authenticated using (
  delivery_id in (
    select d.id from public.deliveries d
    join public.print_orders o on o.id = d.order_id
    join public.customers c on c.id = o.customer_id
    where c.account_id = public.current_account_id()
  )
);

create policy notifications_staff_select on public.notifications
for select to authenticated using (
  public.is_staff_or_admin() and recipient_account_id = public.current_account_id()
);
create policy notifications_customer_read on public.notifications
for select to authenticated using (
  customer_id in (select c.id from public.customers c where c.account_id = public.current_account_id())
);
create policy notifications_recipient_update_read on public.notifications
for update to authenticated
using (
  customer_id in (select c.id from public.customers c where c.account_id = public.current_account_id())
  or (public.is_staff_or_admin() and recipient_account_id = public.current_account_id())
)
with check (
  customer_id in (select c.id from public.customers c where c.account_id = public.current_account_id())
  or (public.is_staff_or_admin() and recipient_account_id = public.current_account_id())
);
revoke insert, update, delete on public.notifications from anon, authenticated;
grant update (is_read, read_at) on public.notifications to authenticated;
grant all on public.notifications to service_role;

-- Race-sensitive production and delivery mutations go through the RPCs below.
-- Authenticated users retain read access under RLS, while server functions use
-- the service role after checking the acting account and business preconditions.
revoke insert, update, delete on public.deliveries, public.delivery_items,
  public.print_progresses, public.print_incidents, public.incident_impacts
  from anon, authenticated;
grant all on public.deliveries, public.delivery_items, public.print_progresses,
  public.print_incidents, public.incident_impacts to service_role;

create policy delivery_logs_admin_read on public.delivery_contact_logs
for select to authenticated using (public.current_role_code() = 'admin');
create policy delivery_logs_staff_read on public.delivery_contact_logs
for select to authenticated using (public.current_role_code() = 'staff');

create policy print_progresses_staff_select on public.print_progresses
for select to authenticated using (public.is_staff_or_admin());
create policy print_progresses_customer_read on public.print_progresses
for select to authenticated using (
  order_id in (
    select o.id from public.print_orders o
    join public.customers c on c.id = o.customer_id
    where c.account_id = public.current_account_id()
  )
);

create policy print_incidents_staff_select on public.print_incidents
for select to authenticated using (public.is_staff_or_admin());
create policy incident_impacts_staff_select on public.incident_impacts
for select to authenticated using (public.is_staff_or_admin());

-- Realtime notifications are filtered by the notifications RLS policies above.
alter table public.notifications replica identity full;
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
     ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

-- Atomically enqueue customer-facing events. The unique event_key makes caller
-- retries safe; the notification worker below is the only publisher to Realtime.
create or replace function public.enqueue_notification_outbox(
  p_event_key text,
  p_event_type text,
  p_order_id uuid,
  p_customer_id uuid,
  p_payload jsonb default '{}'::jsonb,
  p_recipient_account_id uuid default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted integer;
begin
  if nullif(btrim(coalesce(p_event_key, '')), '') is null
     or nullif(btrim(coalesce(p_event_type, '')), '') is null
     or ((p_customer_id is not null) = (p_recipient_account_id is not null)) then
    raise exception 'Event key, event type and exactly one recipient are required';
  end if;

  insert into public.notification_outbox (
    event_key, event_type, order_id, customer_id, recipient_account_id, payload
  ) values (
    p_event_key, p_event_type, p_order_id, p_customer_id, p_recipient_account_id,
    coalesce(p_payload, '{}'::jsonb)
  )
  on conflict (event_key) do nothing;
  get diagnostics v_inserted = row_count;
  return v_inserted = 1;
end;
$$;

create or replace function public.enqueue_print_order_status_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    perform public.enqueue_notification_outbox(
      'order:' || new.id::text || ':status:' || old.status || ':' || new.status || ':' ||
        (extract(epoch from new.updated_at)::numeric(20, 6))::text,
      'order.status_changed', new.id, new.customer_id,
      jsonb_build_object(
        'notification_type', 'order_status',
        'title', case new.status
          when 'confirmed' then 'Đơn in đã được xác nhận'
          when 'queued' then 'Đơn in đang chờ sản xuất'
          when 'printing' then 'Đơn in đang được thực hiện'
          when 'completed' then 'Đơn in đã hoàn thành'
          when 'delivered' then 'Đơn in đã được giao'
          when 'cancelled' then 'Đơn in đã bị hủy'
          else 'Trạng thái đơn in đã cập nhật'
        end,
        'content', 'Trạng thái đơn ' || new.order_code || ' đã chuyển từ ' || old.status || ' sang ' || new.status || '.'
      )
    );
  end if;
  return new;
end;
$$;

-- Runs after the shared updated_at trigger (alphabetical trigger order), so the
-- event key includes the timestamp of this status transition.
create trigger trg_print_orders_z_status_notification
after update of status on public.print_orders
for each row execute function public.enqueue_print_order_status_notification();

create or replace function public.enqueue_care_reply_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_order_id uuid;
begin
  if new.direction <> 'outbound' then return new; end if;
  select r.customer_id, r.order_id into v_customer_id, v_order_id
    from public.customer_care_requests r where r.id = new.care_id;
  if v_customer_id is null then return new; end if;

  perform public.enqueue_notification_outbox(
    'care:reply:' || new.id::text,
    'care.reply', v_order_id, v_customer_id,
    jsonb_build_object(
      'notification_type', 'care_reply',
      'title', 'Cửa hàng đã phản hồi yêu cầu hỗ trợ',
      'content', new.content
    )
  );
  return new;
end;
$$;

create trigger trg_customer_care_interactions_outbound_notification
after insert on public.customer_care_interactions
for each row execute function public.enqueue_care_reply_notification();

create or replace function public.enqueue_quality_claim_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     or new.resolution_type is distinct from old.resolution_type
     or new.resolution is distinct from old.resolution then
    perform public.enqueue_notification_outbox(
      'claim:' || new.id::text || ':update:' || old.status || ':' || new.status || ':' ||
        (extract(epoch from new.updated_at)::numeric(20, 6))::text || ':' ||
        md5(coalesce(new.resolution_type, '') || ':' || coalesce(new.resolution, '')),
      'claim.status_changed', new.order_id, new.customer_id,
      jsonb_build_object(
        'notification_type', 'claim_update',
        'title', case
          when new.status in ('decided', 'closed') then 'Đã có kết quả khiếu nại'
          when new.status = 'pending_admin' then 'Khiếu nại đang được quản lý xem xét'
          else 'Khiếu nại đã được cập nhật'
        end,
        'content', coalesce(nullif(btrim(coalesce(new.resolution, '')), ''),
          case when new.status = 'pending_admin'
            then 'Yêu cầu đã được chuyển đến quản lý để xem xét.'
            else 'Cửa hàng đang xử lý yêu cầu của bạn.' end)
      )
    );
  end if;
  return new;
end;
$$;

create trigger trg_quality_claims_z_notification
after update on public.quality_claims
for each row execute function public.enqueue_quality_claim_notification();

-- Process outbox rows under row locks. The insert and SENT update commit together;
-- retries after a worker crash are safe because notifications.event_key is unique.
create or replace function public.process_notification_outbox(p_limit integer default 50)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.notification_outbox%rowtype;
  v_notification_type text;
  v_title text;
  v_content text;
  v_error text;
  v_processed integer := 0;
begin
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception 'Outbox batch size must be between 1 and 500';
  end if;

  for v_event in
    select e.* from public.notification_outbox e
     where e.status in ('PENDING', 'FAILED') and e.retry_count < 10
     order by e.created_at, e.id
     limit p_limit
     for update skip locked
  loop
    begin
      v_notification_type := v_event.payload ->> 'notification_type';
      if v_notification_type is null or v_notification_type not in (
        'order_status', 'pickup_reminder', 'incident_delay', 'claim_update', 'care_reply', 'system'
      ) then
        v_notification_type := 'system';
      end if;
      v_title := left(coalesce(nullif(btrim(v_event.payload ->> 'title'), ''), v_event.event_type), 200);
      v_content := coalesce(nullif(btrim(v_event.payload ->> 'content'), ''), v_event.event_type);

      insert into public.notifications (
        customer_id, recipient_account_id, order_id, notification_type, title, event_key, content
      ) values (
        v_event.customer_id, v_event.recipient_account_id, v_event.order_id,
        v_notification_type, v_title, v_event.event_key, v_content
      ) on conflict (event_key) do nothing;

      update public.notification_outbox
         set status = 'SENT', retry_count = retry_count + 1,
             last_error = null, processed_at = clock_timestamp()
       where id = v_event.id;
      v_processed := v_processed + 1;
    exception when others then
      get stacked diagnostics v_error = message_text;
      update public.notification_outbox
         set status = 'FAILED', retry_count = retry_count + 1,
             last_error = left(v_error, 2000), processed_at = null
       where id = v_event.id;
    end;
  end loop;
  return v_processed;
end;
$$;

-- Compare-and-update progress in one transaction. The row lock plus expected
-- version prevents two operators from overwriting a newer count.
create or replace function public.update_print_progress(
  p_progress_id uuid,
  p_expected_version integer,
  p_completed_qty integer,
  p_wasted_qty integer,
  p_finishing_completed boolean,
  p_status text,
  p_note text,
  p_actor_id uuid
)
returns public.print_progresses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_progress public.print_progresses%rowtype;
  v_role_code text;
  v_printer_id uuid;
  v_printer_status text;
  v_old_status text;
  v_now timestamptz := clock_timestamp();
begin
  select r.code into v_role_code
    from public.accounts a join public.roles r on r.id = a.role_id
   where a.id = p_actor_id and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'An active staff or admin account is required';
  end if;

  select p.printer_id into v_printer_id
    from public.print_progresses p where p.id = p_progress_id;
  if not found then raise exception 'Print progress not found'; end if;
  select p.status into v_printer_status
    from public.printers p where p.id = v_printer_id for update;
  select p.* into v_progress
    from public.print_progresses p where p.id = p_progress_id for update;
  if not found then raise exception 'Print progress not found'; end if;
  if v_progress.printer_id <> v_printer_id then
    raise exception 'Printer assignment changed; retry the update' using errcode = '40001';
  end if;
  if v_progress.version is distinct from p_expected_version then
    raise exception 'Print progress was changed by another operator' using errcode = '40001';
  end if;
  v_old_status := v_progress.status;
  if p_completed_qty is null or p_completed_qty < v_progress.completed_qty
     or p_completed_qty > v_progress.planned_qty then
    raise exception 'Completed quantity must be between the saved and planned quantity';
  end if;
  if p_wasted_qty is null or p_wasted_qty < v_progress.wasted_qty then
    raise exception 'Wasted quantity cannot be negative or reduced';
  end if;
  if p_finishing_completed is null or p_status is null
     or p_status not in ('pending', 'printing', 'interrupted', 'completed', 'cancelled') then
    raise exception 'Invalid print progress update';
  end if;
  if v_progress.status in ('completed', 'transferred', 'cancelled') then
    raise exception 'A terminal print progress cannot be changed';
  end if;
  if (p_status = 'pending' and v_progress.status <> 'pending')
     or (p_status = 'printing' and v_progress.status not in ('pending', 'printing', 'interrupted'))
     or (p_status = 'interrupted' and v_progress.status not in ('pending', 'printing', 'interrupted'))
     or (p_status = 'completed' and v_progress.status not in ('printing', 'interrupted'))
     or (p_status = 'cancelled' and v_progress.status not in ('pending', 'printing', 'interrupted')) then
    raise exception 'Invalid print progress state transition';
  end if;
  if p_status = 'completed'
     and (p_completed_qty <> v_progress.planned_qty or not p_finishing_completed) then
    raise exception 'Progress can complete only after all copies and finishing are done';
  end if;
  if p_status = 'printing'
     and v_printer_status is distinct from 'ready'
     and v_printer_status is distinct from 'busy' then
    raise exception 'Printer is not available for production';
  end if;

  update public.print_progresses p
     set completed_qty = p_completed_qty,
         wasted_qty = p_wasted_qty,
         finishing_completed = p_finishing_completed,
         status = p_status,
         operator_id = p_actor_id,
         note = case when p_note is null then p.note else nullif(btrim(p_note), '') end,
         started_at = case
           when p_status in ('printing', 'completed') then coalesce(p.started_at, v_now)
           else p.started_at
         end,
         finished_at = case
           when p_status in ('completed', 'cancelled') then coalesce(p.finished_at, v_now)
           else null
         end
   where p.id = p_progress_id
   returning p.* into v_progress;

  if p_status = 'printing' and v_printer_status = 'ready' then
    update public.printers set status = 'busy' where id = v_printer_id and status = 'ready';
  elsif p_status in ('completed', 'cancelled') and v_printer_status = 'busy'
     and not exists (
       select 1 from public.print_progresses p
        where p.printer_id = v_printer_id and p.status in ('pending', 'printing')
     ) then
    update public.printers set status = 'ready' where id = v_printer_id and status = 'busy';
  end if;

  if v_progress.status is distinct from v_old_status
     and v_progress.status in ('completed', 'interrupted', 'cancelled') then
    perform public.enqueue_notification_outbox(
      'progress:' || v_progress.id::text || ':v:' || v_progress.version::text,
      'production.progress',
      v_progress.order_id,
      (select o.customer_id from public.print_orders o where o.id = v_progress.order_id),
      jsonb_build_object(
        'notification_type', case when v_progress.status = 'interrupted' then 'incident_delay' else 'order_status' end,
        'title', case when v_progress.status = 'completed' then 'Tiến độ in đã cập nhật'
                      when v_progress.status = 'interrupted' then 'Đơn in đang gặp sự cố'
                      else 'Tiến độ đơn in đã thay đổi' end,
        'content', case when v_progress.status = 'completed' then 'Một hạng mục in đã hoàn thành.'
                        when v_progress.status = 'interrupted' then 'Cửa hàng đang xử lý sự cố ảnh hưởng đến đơn in.'
                        else 'Tiến độ đơn in đã thay đổi.' end
      )
    );
  end if;

  return v_progress;
end;
$$;

-- Start one active production session for a configured order item. #13/#15
-- tables are checked dynamically because their migrations are not in this chain.
create or replace function public.start_print_progress(
  p_progress_code text,
  p_order_id uuid,
  p_config_id uuid,
  p_queue_entry_id uuid,
  p_printer_id uuid,
  p_actor_id uuid
)
returns public.print_progresses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_code text;
  v_order_status text;
  v_order_is_paused boolean;
  v_config_order_id uuid;
  v_planned_qty integer;
  v_queue_matches integer;
  v_printer_status text;
  v_progress public.print_progresses%rowtype;
begin
  select r.code into v_role_code
    from public.accounts a join public.roles r on r.id = a.role_id
   where a.id = p_actor_id and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'An active staff or admin account is required';
  end if;
  if nullif(btrim(coalesce(p_progress_code, '')), '') is null
     or p_order_id is null or p_config_id is null or p_printer_id is null then
    raise exception 'Progress code, order, config and printer are required';
  end if;

  select o.status, coalesce((to_jsonb(o) ->> 'is_paused')::boolean, false)
    into v_order_status, v_order_is_paused
    from public.print_orders o where o.id = p_order_id for update;
  if not found then raise exception 'Print order not found'; end if;
  if v_order_status not in ('confirmed', 'queued', 'printing') then
    raise exception 'Only a confirmed or queued order can start production';
  end if;
  if v_order_is_paused then raise exception 'A paused order cannot start production'; end if;
  if to_regclass('public.print_configs') is null then
    raise exception 'Issue #13 print_configs migration is required before production can start';
  end if;
  execute 'select c.order_id, c.copies from public.print_configs c where c.id = $1 for update'
    into v_config_order_id, v_planned_qty using p_config_id;
  if v_config_order_id is null then raise exception 'Print configuration not found'; end if;
  if v_config_order_id <> p_order_id then
    raise exception 'Print configuration does not belong to this order';
  end if;
  if v_planned_qty is null or v_planned_qty < 1 then
    raise exception 'Print configuration has an invalid copy count';
  end if;

  if p_queue_entry_id is not null then
    if to_regclass('public.queue_entries') is null then
      raise exception 'Issue #15 queue_entries migration is required for queue-assigned production';
    end if;
    execute 'select count(*) from public.queue_entries q where q.id = $1 and q.order_id = $2 and q.config_id = $3 and q.printer_id = $4'
      into v_queue_matches using p_queue_entry_id, p_order_id, p_config_id, p_printer_id;
    if v_queue_matches <> 1 then raise exception 'Queue entry does not match order, config and printer'; end if;
  end if;

  select p.* into v_progress
    from public.print_progresses p
   where p.order_id = p_order_id and p.config_id = p_config_id
     and p.status in ('pending', 'printing', 'interrupted')
   order by p.created_at desc limit 1;
  if found then return v_progress; end if;

  select p.status into v_printer_status
    from public.printers p where p.id = p_printer_id for update;
  if not found then raise exception 'Printer not found'; end if;
  if v_printer_status <> 'ready' then raise exception 'Printer is not ready'; end if;

  insert into public.print_progresses (
    progress_code, order_id, config_id, queue_entry_id, printer_id, operator_id,
    planned_qty, status, started_at
  ) values (
    btrim(p_progress_code), p_order_id, p_config_id, p_queue_entry_id, p_printer_id,
    p_actor_id, v_planned_qty, 'printing', clock_timestamp()
  ) returning * into v_progress;
  update public.printers set status = 'busy' where id = p_printer_id and status = 'ready';
  if v_order_status <> 'printing' then
    update public.print_orders set status = 'printing' where id = p_order_id;
  end if;
  return v_progress;
end;
$$;

create or replace function public.create_print_incident(
  p_incident_code text,
  p_printer_id uuid,
  p_description text,
  p_reported_by uuid,
  p_severity text default 'medium',
  p_handling_plan text default null
)
returns public.print_incidents
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_code text;
  v_printer_status text;
  v_incident public.print_incidents%rowtype;
  v_progress public.print_progresses%rowtype;
  v_order record;
begin
  select r.code into v_role_code
    from public.accounts a join public.roles r on r.id = a.role_id
   where a.id = p_reported_by and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'An active staff or admin account is required';
  end if;
  if nullif(btrim(coalesce(p_description, '')), '') is null
     or p_severity is null or p_severity not in ('low', 'medium', 'high', 'critical') then
    raise exception 'Incident description and valid severity are required';
  end if;

  select p.status into v_printer_status
    from public.printers p where p.id = p_printer_id for update;
  if not found then raise exception 'Printer not found'; end if;
  if v_printer_status = 'incident' then
    raise exception 'Printer is already marked as incident';
  end if;
  if exists (
    select 1 from public.print_incidents i
     where i.printer_id = p_printer_id and i.status in ('open', 'handling')
  ) then
    raise exception 'The printer already has an unresolved incident';
  end if;

  insert into public.print_incidents (
    incident_code, printer_id, printer_status_before_incident, severity,
    description, reported_by, handling_plan
  ) values (
    p_incident_code, p_printer_id, v_printer_status, p_severity, btrim(p_description), p_reported_by,
    nullif(btrim(coalesce(p_handling_plan, '')), '')
  ) returning * into v_incident;

  if v_printer_status in ('ready', 'busy') then
    update public.printers set status = 'incident' where id = p_printer_id;
  end if;

  for v_progress in
    select p.* from public.print_progresses p
     where p.printer_id = p_printer_id and p.status in ('pending', 'printing')
     order by p.id for update
  loop
    insert into public.incident_impacts (
      incident_id, progress_id, completed_qty_at_interruption, impact_action
    ) values (v_incident.id, v_progress.id, v_progress.completed_qty, 'interrupted');

    update public.print_progresses
       set status = 'interrupted'
     where id = v_progress.id;
  end loop;

  for v_order in
    select distinct p.order_id, o.customer_id
      from public.print_progresses p
      join public.print_orders o on o.id = p.order_id
      join public.incident_impacts ii on ii.progress_id = p.id
     where ii.incident_id = v_incident.id
  loop
    perform public.enqueue_notification_outbox(
      'incident:' || v_incident.id::text || ':order:' || v_order.order_id::text,
      'production.incident',
      v_order.order_id,
      v_order.customer_id,
      jsonb_build_object(
        'notification_type', 'incident_delay',
        'title', 'Sự cố máy in ảnh hưởng đến đơn hàng',
        'content', 'Cửa hàng đang xử lý sự cố và sẽ cập nhật tiến độ đơn in.'
      )
    );
  end loop;

  return v_incident;
end;
$$;

create or replace function public.resolve_print_incident(
  p_incident_id uuid,
  p_expected_version integer,
  p_actor_id uuid,
  p_handling_plan text,
  p_resolution text
)
returns public.print_incidents
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_code text;
  v_printer_id uuid;
  v_incident public.print_incidents%rowtype;
  v_order record;
begin
  select r.code into v_role_code
    from public.accounts a join public.roles r on r.id = a.role_id
   where a.id = p_actor_id and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'An active staff or admin account is required';
  end if;
  if nullif(btrim(coalesce(p_resolution, '')), '') is null then
    raise exception 'Incident resolution is required';
  end if;

  select i.printer_id into v_printer_id
    from public.print_incidents i where i.id = p_incident_id;
  if not found then raise exception 'Incident not found'; end if;
  perform 1 from public.printers p where p.id = v_printer_id for update;
  select i.* into v_incident
    from public.print_incidents i where i.id = p_incident_id for update;

  if v_incident.status = 'resolved' then
    if v_incident.resolution = btrim(p_resolution) then return v_incident; end if;
    raise exception 'Incident has already been resolved';
  end if;
  if v_incident.version is distinct from p_expected_version then
    raise exception 'Incident was changed by another operator' using errcode = '40001';
  end if;

  update public.print_incidents
     set status = 'resolved', handler_id = p_actor_id,
         handling_plan = coalesce(nullif(btrim(coalesce(p_handling_plan, '')), ''), handling_plan),
         resolution = btrim(p_resolution), resolved_at = clock_timestamp()
   where id = p_incident_id
   returning * into v_incident;

  update public.printers p
     set status = case
       when v_incident.printer_status_before_incident in ('maintenance', 'offline')
         then v_incident.printer_status_before_incident
       else 'ready'
     end
   where p.id = v_printer_id and p.status = 'incident'
     and not exists (
       select 1 from public.print_incidents i
        where i.printer_id = v_printer_id and i.status in ('open', 'handling')
     );

  for v_order in
    select distinct po.id as order_id, po.customer_id
      from public.incident_impacts ii
      join public.print_progresses pp on pp.id = ii.progress_id
      join public.print_orders po on po.id = pp.order_id
     where ii.incident_id = p_incident_id
  loop
    perform public.enqueue_notification_outbox(
      'incident:' || p_incident_id::text || ':resolved:order:' || v_order.order_id::text,
      'production.incident_resolved', v_order.order_id, v_order.customer_id,
      jsonb_build_object(
        'notification_type', 'order_status',
        'title', 'Sự cố máy in đã được xử lý',
        'content', 'Cửa hàng đã xử lý sự cố và sẽ tiếp tục điều phối phần in còn lại.'
      )
    );
  end loop;

  return v_incident;
end;
$$;

-- Transfer only the unprinted balance. Printers are locked in UUID order before
-- the source session, matching the incident workflow's lock order.
create or replace function public.transfer_print_progress(
  p_progress_id uuid,
  p_expected_version integer,
  p_target_printer_id uuid,
  p_progress_code text,
  p_actor_id uuid,
  p_note text default null
)
returns public.print_progresses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_code text;
  v_source_printer_id uuid;
  v_target_status text;
  v_source_printer_status text;
  v_source public.print_progresses%rowtype;
  v_continuation public.print_progresses%rowtype;
  v_remaining integer;
begin
  select r.code into v_role_code
    from public.accounts a join public.roles r on r.id = a.role_id
   where a.id = p_actor_id and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'An active staff or admin account is required';
  end if;
  if p_target_printer_id is null or p_progress_id is null
     or nullif(btrim(coalesce(p_progress_code, '')), '') is null then
    raise exception 'Source, target printer and continuation code are required';
  end if;

  select p.printer_id into v_source_printer_id
    from public.print_progresses p where p.id = p_progress_id;
  if not found then raise exception 'Print progress not found'; end if;
  perform p.id from public.printers p
   where p.id in (v_source_printer_id, p_target_printer_id)
   order by p.id for update;
  select p.status into v_target_status
    from public.printers p where p.id = p_target_printer_id;
  if v_target_status is null then raise exception 'Target printer not found'; end if;
  if p_target_printer_id = v_source_printer_id then raise exception 'Choose a different printer'; end if;
  if v_target_status <> 'ready' then raise exception 'Target printer is not ready'; end if;

  select p.* into v_source
    from public.print_progresses p where p.id = p_progress_id for update;
  if v_source.printer_id <> v_source_printer_id then
    raise exception 'Source printer assignment changed; retry the transfer' using errcode = '40001';
  end if;
  if v_source.version is distinct from p_expected_version then
    raise exception 'Print progress was changed by another operator' using errcode = '40001';
  end if;
  if v_source.status not in ('pending', 'printing', 'interrupted') then
    raise exception 'Only an active or interrupted print session can be transferred';
  end if;
  v_remaining := v_source.planned_qty - v_source.completed_qty;
  if v_remaining <= 0 then raise exception 'No copies remain to transfer'; end if;

  select p.status into v_source_printer_status
    from public.printers p where p.id = v_source_printer_id;
  update public.print_progresses
     set status = 'transferred', finished_at = clock_timestamp(),
         note = coalesce(nullif(btrim(coalesce(p_note, '')), ''), note)
   where id = p_progress_id
   returning * into v_source;

  update public.incident_impacts
     set impact_action = 'transferred_to_other', resumed_at = clock_timestamp()
   where progress_id = p_progress_id and resumed_at is null;

  insert into public.print_progresses (
    progress_code, order_id, config_id, queue_entry_id, printer_id,
    transferred_from_progress_id, operator_id, planned_qty, status, note
  ) values (
    btrim(p_progress_code), v_source.order_id, v_source.config_id, v_source.queue_entry_id,
    p_target_printer_id, v_source.id, p_actor_id, v_remaining, 'pending',
    nullif(btrim(coalesce(p_note, '')), '')
  ) returning * into v_continuation;

  update public.printers set status = 'busy' where id = p_target_printer_id and status = 'ready';
  if v_source_printer_status = 'busy' and not exists (
    select 1 from public.print_progresses p
     where p.printer_id = v_source_printer_id and p.status in ('pending', 'printing')
  ) then
    update public.printers set status = 'ready' where id = v_source_printer_id and status = 'busy';
  end if;

  perform public.enqueue_notification_outbox(
    'progress:' || v_source.id::text || ':transferred:v:' || v_source.version::text,
    'production.progress_transferred', v_source.order_id,
    (select o.customer_id from public.print_orders o where o.id = v_source.order_id),
    jsonb_build_object(
      'notification_type', 'incident_delay',
      'title', 'Đơn in đang được chuyển máy',
      'content', 'Cửa hàng đang tiếp tục in phần còn lại trên máy khác.'
    )
  );
  return v_continuation;
end;
$$;

-- Create a pending handover and reserve only quantities that have actually
-- printed. The parent order row serializes concurrent delivery attempts.
create or replace function public.create_delivery_with_items(
  p_order_id uuid,
  p_delivery_code text,
  p_delivered_by uuid,
  p_receiver_name text,
  p_receiver_phone text,
  p_config_ids uuid[],
  p_quantities integer[],
  p_confirmation_key text,
  p_note text default null
)
returns public.deliveries
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_code text;
  v_order public.print_orders%rowtype;
  v_delivery public.deliveries%rowtype;
  v_config_id uuid;
  v_quantity integer;
  v_completed_qty bigint;
  v_reserved_qty bigint;
  v_index integer;
  v_has_duplicate boolean;
  v_existing_item_count integer;
begin
  select r.code into v_role_code
    from public.accounts a join public.roles r on r.id = a.role_id
   where a.id = p_delivered_by and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'An active staff or admin account is required';
  end if;
  if p_config_ids is null or p_quantities is null or cardinality(p_config_ids) = 0
     or cardinality(p_config_ids) <> cardinality(p_quantities)
     or array_position(p_config_ids, null) is not null or array_position(p_quantities, null) is not null then
    raise exception 'Delivery items must contain matching configuration and quantity arrays';
  end if;
  select count(*) <> count(distinct config_id) into v_has_duplicate
    from unnest(p_config_ids) as items(config_id);
  if v_has_duplicate then raise exception 'Each print configuration may appear only once per delivery'; end if;
  if exists (select 1 from unnest(p_quantities) as quantities(quantity) where quantity <= 0) then
    raise exception 'Delivery quantity must be positive';
  end if;
  if nullif(btrim(coalesce(p_receiver_name, '')), '') is null
     or nullif(btrim(coalesce(p_delivery_code, '')), '') is null
     or nullif(btrim(coalesce(p_confirmation_key, '')), '') is null then
    raise exception 'Delivery code, receiver and idempotency key are required';
  end if;
  if p_receiver_phone is not null and public.normalize_vn_phone(p_receiver_phone) is null then
    raise exception 'Invalid receiver phone number';
  end if;

  select o.* into v_order from public.print_orders o where o.id = p_order_id for update;
  if not found then raise exception 'Print order not found'; end if;
  select d.* into v_delivery
    from public.deliveries d where d.confirmation_key = btrim(p_confirmation_key) for update;
  if found then
    if v_delivery.order_id <> p_order_id then
      raise exception 'Idempotency key is already used for another order';
    end if;
    select count(*) into v_existing_item_count
      from public.delivery_items di where di.delivery_id = v_delivery.id;
    if v_existing_item_count <> cardinality(p_config_ids)
       or exists (
         select 1 from generate_subscripts(p_config_ids, 1) as indexes(i)
         left join public.delivery_items di
           on di.delivery_id = v_delivery.id and di.config_id = p_config_ids[indexes.i]
         where di.id is null or di.quantity <> p_quantities[indexes.i]
       ) then
      raise exception 'Idempotency key was retried with different delivery items';
    end if;
    return v_delivery;
  end if;
  if v_order.status <> 'completed' then raise exception 'Only completed orders can be handed over'; end if;

  perform p.id from public.print_progresses p
   where p.order_id = p_order_id and p.config_id = any(p_config_ids)
   order by p.id for update;

  for v_index in 1..cardinality(p_config_ids) loop
    v_config_id := p_config_ids[v_index];
    v_quantity := p_quantities[v_index];
    select coalesce(sum(p.completed_qty), 0) into v_completed_qty
      from public.print_progresses p
     where p.order_id = p_order_id and p.config_id = v_config_id;
    if v_completed_qty = 0 then raise exception 'Print configuration % has no completed copies', v_config_id; end if;
    select coalesce(sum(di.quantity), 0) into v_reserved_qty
      from public.delivery_items di
      join public.deliveries d on d.id = di.delivery_id
     where d.order_id = p_order_id and di.config_id = v_config_id
       and d.status in ('pending_confirmation', 'issue_reported', 'delivered');
    if v_reserved_qty + v_quantity > v_completed_qty then
      raise exception 'Delivery quantity exceeds completed copies for configuration %', v_config_id;
    end if;
  end loop;

  insert into public.deliveries (
    delivery_code, order_id, delivered_by, receiver_name, receiver_phone,
    confirmation_key, note
  ) values (
    btrim(p_delivery_code), p_order_id, p_delivered_by, btrim(p_receiver_name),
    case when p_receiver_phone is null then null else public.normalize_vn_phone(p_receiver_phone) end,
    btrim(p_confirmation_key), nullif(btrim(coalesce(p_note, '')), '')
  ) returning * into v_delivery;

  for v_index in 1..cardinality(p_config_ids) loop
    insert into public.delivery_items (delivery_id, config_id, quantity)
    values (v_delivery.id, p_config_ids[v_index], p_quantities[v_index]);
  end loop;
  return v_delivery;
end;
$$;

-- Confirm delivery after the server has checked/recorded any remaining payment
-- through PaymentService. The payment flag is accepted only from trusted server code.
create or replace function public.confirm_delivery(
  p_delivery_id uuid,
  p_expected_version integer,
  p_confirmation_key text,
  p_confirmation_method text,
  p_actor_id uuid,
  p_payment_confirmed boolean
)
returns public.deliveries
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_code text;
  v_order_id uuid;
  v_delivery public.deliveries%rowtype;
  v_has_undelivered boolean;
  v_has_progress boolean;
begin
  select r.code into v_role_code
    from public.accounts a join public.roles r on r.id = a.role_id
   where a.id = p_actor_id and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'An active staff or admin account is required';
  end if;
  if nullif(btrim(coalesce(p_confirmation_key, '')), '') is null
     or p_confirmation_method is null
     or p_confirmation_method not in ('counter_sign', 'otp', 'qr_scan', 'staff_verified') then
    raise exception 'Confirmation key and valid method are required';
  end if;

  select d.order_id into v_order_id from public.deliveries d where d.id = p_delivery_id;
  if not found then raise exception 'Delivery record not found'; end if;
  perform 1 from public.print_orders o where o.id = v_order_id for update;
  select d.* into v_delivery from public.deliveries d where d.id = p_delivery_id for update;

  if v_delivery.status = 'delivered' then
    if v_delivery.confirmation_key = p_confirmation_key then return v_delivery; end if;
    raise exception 'Delivery has already been confirmed with another key';
  end if;
  if v_delivery.version is distinct from p_expected_version then
    raise exception 'Delivery was changed by another operator' using errcode = '40001';
  end if;
  if v_delivery.status <> 'pending_confirmation' then
    raise exception 'Only a pending delivery can be confirmed';
  end if;
  if v_delivery.confirmation_key is not null and v_delivery.confirmation_key <> p_confirmation_key then
    raise exception 'Confirmation key does not match this delivery';
  end if;
  if p_payment_confirmed is distinct from true then
    raise exception 'Outstanding payment must be confirmed before delivery';
  end if;

  update public.deliveries
     set status = 'delivered', confirmation_key = p_confirmation_key,
         confirmation_method = p_confirmation_method, confirmed_at = clock_timestamp()
   where id = p_delivery_id
   returning * into v_delivery;

  select exists (select 1 from public.print_progresses p where p.order_id = v_order_id)
    into v_has_progress;
  select exists (
    select 1
      from (
        select p.config_id, sum(p.completed_qty)::bigint as completed_qty
          from public.print_progresses p where p.order_id = v_order_id group by p.config_id
      ) progress_by_config
     where progress_by_config.completed_qty > coalesce((
       select sum(di.quantity)::bigint
         from public.delivery_items di
         join public.deliveries d on d.id = di.delivery_id
        where d.order_id = v_order_id and di.config_id = progress_by_config.config_id
          and d.status = 'delivered'
     ), 0)
  ) into v_has_undelivered;
  if v_has_progress and not v_has_undelivered then
    update public.print_orders set status = 'delivered' where id = v_order_id and status = 'completed';
  elsif v_has_progress then
    perform public.enqueue_notification_outbox(
      'delivery:' || p_delivery_id::text || ':confirmed', 'delivery.confirmed',
      v_order_id,
      (select o.customer_id from public.print_orders o where o.id = v_order_id),
      jsonb_build_object(
        'notification_type', 'order_status',
        'title', 'Đợt giao hàng đã được xác nhận',
        'content', 'Một phần đơn in đã được giao; các hạng mục còn lại vẫn đang chờ nhận.'
      )
    );
  end if;
  return v_delivery;
end;
$$;

-- Admin-only, idempotent no-show confirmation. The stable order event key and
-- order lock ensure repeat clicks increment the customer's count exactly once.
create or replace function public.confirm_abandoned_order(
  p_order_id uuid,
  p_actor_id uuid,
  p_reason text
)
returns public.delivery_contact_logs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_code text;
  v_order public.print_orders%rowtype;
  v_existing public.delivery_contact_logs%rowtype;
  v_log public.delivery_contact_logs%rowtype;
  v_completed_at timestamptz;
  v_no_show_count integer;
  v_event_key text := 'order:' || p_order_id::text || ':confirm_abandoned';
begin
  select r.code into v_role_code
    from public.accounts a join public.roles r on r.id = a.role_id
   where a.id = p_actor_id and a.is_active;
  if v_role_code is distinct from 'admin' then
    raise exception 'An active admin account is required to confirm an abandoned order';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'A reason is required to confirm an abandoned order';
  end if;

  select o.* into v_order from public.print_orders o where o.id = p_order_id for update;
  if not found then raise exception 'Print order not found'; end if;
  select l.* into v_existing from public.delivery_contact_logs l where l.event_key = v_event_key;
  if found then return v_existing; end if;
  if v_order.status <> 'completed' then
    raise exception 'Only a completed order still waiting for pickup may be abandoned';
  end if;

  perform p.id from public.print_progresses p where p.order_id = p_order_id order by p.id for update;
  if not exists (
    select 1 from public.print_progresses p
     where p.order_id = p_order_id and p.status = 'completed'
  ) then
    raise exception 'At least one completed print session is required';
  end if;
  if exists (
    select 1 from public.print_progresses p
     where p.order_id = p_order_id and p.status not in ('completed', 'transferred', 'cancelled')
  ) then
    raise exception 'All print sessions must be finished before confirming no-show';
  end if;
  v_completed_at := v_order.completed_at;
  if v_completed_at is null then raise exception 'Completed print timestamp is missing'; end if;
  if v_completed_at >= clock_timestamp() - interval '168 hours' then
    raise exception 'The order has not been waiting for pickup for 168 hours';
  end if;
  if exists (
    select 1 from public.deliveries d
     where d.order_id = p_order_id and d.status = 'delivered'
  ) and not exists (
    select 1
      from (
        select p.config_id, sum(p.completed_qty)::bigint as completed_qty
          from public.print_progresses p where p.order_id = p_order_id group by p.config_id
      ) progress_by_config
     where progress_by_config.completed_qty > coalesce((
       select sum(di.quantity)::bigint from public.delivery_items di
       join public.deliveries d on d.id = di.delivery_id
       where d.order_id = p_order_id and di.config_id = progress_by_config.config_id
         and d.status = 'delivered'
     ), 0)
  ) then
    raise exception 'All printed copies have already been delivered';
  end if;

  update public.print_orders
     set abandoned_at = coalesce(abandoned_at, clock_timestamp())
   where id = p_order_id;
  update public.customers c
     set no_show_count = c.no_show_count + 1
   where c.id = v_order.customer_id
   returning c.no_show_count into v_no_show_count;

  insert into public.delivery_contact_logs (
    order_id, customer_id, overdue_kind, action_type, attempt_no,
    contact_result, note, acted_by, event_key
  ) values (
    p_order_id, v_order.customer_id, 'pickup_overdue', 'confirm_abandoned',
    v_no_show_count, 'abandoned', btrim(p_reason), p_actor_id, v_event_key
  ) returning * into v_log;

  perform public.enqueue_notification_outbox(
    v_event_key, 'delivery.order_abandoned', p_order_id, v_order.customer_id,
    jsonb_build_object(
      'notification_type', 'system',
      'title', 'Đơn in đã được ghi nhận bỏ nhận',
      'content', 'Cửa hàng đã cập nhật trạng thái quá hạn nhận của đơn hàng.'
    )
  );
  return v_log;
end;
$$;

-- Cron/Route Handler entry point for pickup reminders. The stored completed_at
-- timestamp provides exact 24h, 72h and >168h boundaries without page activity.
create or replace function public.run_pickup_reminders(
  p_now timestamptz default clock_timestamp(),
  p_limit integer default 100
)
returns table (reminders_created integer, orders_marked_overdue integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.print_orders%rowtype;
  v_event_key text;
  v_rows integer;
  v_reminders integer := 0;
  v_overdue integer := 0;
begin
  if p_now is null or p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'A scan time and batch size from 1 to 1000 are required';
  end if;

  for v_order in
    select o.* from public.print_orders o
     where o.status = 'completed' and o.completed_at is not null and o.abandoned_at is null
       and (
         (o.completed_at <= p_now - interval '24 hours' and not exists (
           select 1 from public.delivery_contact_logs l
            where l.event_key = 'order:' || o.id::text || ':reminder_day_1'
         ))
         or (o.completed_at <= p_now - interval '72 hours' and not exists (
           select 1 from public.delivery_contact_logs l
            where l.event_key = 'order:' || o.id::text || ':reminder_day_3'
         ))
         or (o.completed_at < p_now - interval '168 hours' and not exists (
           select 1 from public.delivery_contact_logs l
            where l.event_key = 'order:' || o.id::text || ':mark_overdue_7d'
         ))
       )
     order by o.completed_at, o.id
     limit p_limit
     for update skip locked
  loop
    if v_order.completed_at <= p_now - interval '24 hours' then
      v_event_key := 'order:' || v_order.id::text || ':reminder_day_1';
      insert into public.delivery_contact_logs (
        order_id, customer_id, overdue_kind, action_type, attempt_no, event_key
      ) values (
        v_order.id, v_order.customer_id, 'pickup_overdue', 'reminder_day_1', 1, v_event_key
      ) on conflict (event_key) do nothing;
      get diagnostics v_rows = row_count;
      if v_rows = 1 then
        v_reminders := v_reminders + 1;
        perform public.enqueue_notification_outbox(
          v_event_key, 'pickup.reminder_1d', v_order.id, v_order.customer_id,
          jsonb_build_object(
            'notification_type', 'pickup_reminder',
            'title', 'Đơn in đã sẵn sàng nhận',
            'content', 'Đơn in của bạn đã hoàn thành được 24 giờ và đang chờ nhận tại cửa hàng.'
          )
        );
      end if;
    end if;

    if v_order.completed_at <= p_now - interval '72 hours' then
      v_event_key := 'order:' || v_order.id::text || ':reminder_day_3';
      insert into public.delivery_contact_logs (
        order_id, customer_id, overdue_kind, action_type, attempt_no, event_key
      ) values (
        v_order.id, v_order.customer_id, 'pickup_overdue', 'reminder_day_3', 2, v_event_key
      ) on conflict (event_key) do nothing;
      get diagnostics v_rows = row_count;
      if v_rows = 1 then
        v_reminders := v_reminders + 1;
        perform public.enqueue_notification_outbox(
          v_event_key, 'pickup.reminder_3d', v_order.id, v_order.customer_id,
          jsonb_build_object(
            'notification_type', 'pickup_reminder',
            'title', 'Nhắc nhận đơn in lần hai',
            'content', 'Đơn in của bạn đã hoàn thành được 72 giờ và vẫn đang chờ nhận.'
          )
        );
      end if;
    end if;

    if v_order.completed_at < p_now - interval '168 hours' then
      v_event_key := 'order:' || v_order.id::text || ':mark_overdue_7d';
      insert into public.delivery_contact_logs (
        order_id, customer_id, overdue_kind, action_type, attempt_no, event_key
      ) values (
        v_order.id, v_order.customer_id, 'pickup_overdue', 'mark_overdue_7d', 3, v_event_key
      ) on conflict (event_key) do nothing;
      get diagnostics v_rows = row_count;
      if v_rows = 1 then
        v_overdue := v_overdue + 1;
        perform public.enqueue_notification_outbox(
          v_event_key, 'pickup.overdue_7d', v_order.id, v_order.customer_id,
          jsonb_build_object(
            'notification_type', 'pickup_reminder',
            'title', 'Đơn in đã quá hạn nhận',
            'content', 'Đơn in đã chờ nhận quá 7 ngày; cửa hàng sẽ liên hệ để xử lý.'
          )
        );
      end if;
    end if;
  end loop;

  return query select v_reminders, v_overdue;
end;
$$;

create or replace function public.record_pickup_contact(
  p_order_id uuid,
  p_actor_id uuid,
  p_contact_result text,
  p_note text,
  p_rescheduled_at timestamptz default null,
  p_idempotency_key text default null
)
returns public.delivery_contact_logs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_code text;
  v_order public.print_orders%rowtype;
  v_existing public.delivery_contact_logs%rowtype;
  v_log public.delivery_contact_logs%rowtype;
  v_attempt integer;
  v_event_key text;
begin
  select r.code into v_role_code
    from public.accounts a join public.roles r on r.id = a.role_id
   where a.id = p_actor_id and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'An active staff or admin account is required';
  end if;
  if p_contact_result is null
     or p_contact_result not in ('reached', 'no_answer', 'rescheduled', 'confirmed_pickup') then
    raise exception 'Invalid pickup contact result';
  end if;
  if nullif(btrim(coalesce(p_note, '')), '') is null then
    raise exception 'A contact note is required';
  end if;
  if (p_contact_result = 'rescheduled' and (p_rescheduled_at is null or p_rescheduled_at <= clock_timestamp()))
     or (p_contact_result <> 'rescheduled' and p_rescheduled_at is not null) then
    raise exception 'A future pickup time is required only for a rescheduled contact';
  end if;
  if p_idempotency_key is not null and (length(btrim(p_idempotency_key)) < 8 or length(p_idempotency_key) > 100) then
    raise exception 'Contact idempotency key must contain 8 to 100 characters';
  end if;

  select o.* into v_order from public.print_orders o where o.id = p_order_id for update;
  if not found then raise exception 'Print order not found'; end if;
  if v_order.status <> 'completed' or v_order.abandoned_at is not null then
    raise exception 'Pickup contact requires an active completed order';
  end if;

  if p_idempotency_key is not null then
    v_event_key := 'staff_contact:' || btrim(p_idempotency_key);
    select l.* into v_existing from public.delivery_contact_logs l where l.event_key = v_event_key;
    if found then
      if v_existing.order_id <> p_order_id or v_existing.acted_by <> p_actor_id
         or v_existing.contact_result <> p_contact_result
         or v_existing.note is distinct from btrim(p_note)
         or v_existing.rescheduled_pickup_at is distinct from p_rescheduled_at then
        raise exception 'Contact idempotency key was reused with different data';
      end if;
      return v_existing;
    end if;
  end if;

  select coalesce(max(l.attempt_no), 0) + 1 into v_attempt
    from public.delivery_contact_logs l
   where l.order_id = p_order_id and l.action_type = 'staff_contact';
  if v_event_key is null then
    v_event_key := 'staff_contact:' || p_order_id::text || ':' || p_actor_id::text || ':' || v_attempt::text;
  end if;

  insert into public.delivery_contact_logs (
    order_id, customer_id, overdue_kind, action_type, attempt_no,
    contact_result, rescheduled_pickup_at, note, acted_by, event_key
  ) values (
    p_order_id, v_order.customer_id, 'pickup_overdue', 'staff_contact', v_attempt,
    p_contact_result, p_rescheduled_at, btrim(p_note), p_actor_id, v_event_key
  ) returning * into v_log;
  return v_log;
end;
$$;

-- Only the trusted server can invoke these functions. Authenticated users never
-- receive a table-wide bypass for customers or employee creation.
revoke all on function public.normalize_vn_phone(text) from public, anon, authenticated;
revoke all on function public.upsert_guest_customer(text, text, text) from public, anon, authenticated;
revoke all on function public.create_guest_customer(text, text, text) from public, anon, authenticated;
revoke all on function public.claim_guest_customer(text, uuid) from public, anon, authenticated;
revoke all on function public.create_customer_account_profile(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.create_employee_account_profile(uuid, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.verify_phone_otp(text, text, text) from public, anon, authenticated;
revoke all on function public.enqueue_notification_outbox(text, text, uuid, uuid, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.process_notification_outbox(integer) from public, anon, authenticated;
revoke all on function public.update_print_progress(uuid, integer, integer, integer, boolean, text, text, uuid) from public, anon, authenticated;
revoke all on function public.start_print_progress(text, uuid, uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.create_print_incident(text, uuid, text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.resolve_print_incident(uuid, integer, uuid, text, text) from public, anon, authenticated;
revoke all on function public.transfer_print_progress(uuid, integer, uuid, text, uuid, text) from public, anon, authenticated;
revoke all on function public.create_delivery_with_items(uuid, text, uuid, text, text, uuid[], integer[], text, text) from public, anon, authenticated;
revoke all on function public.confirm_delivery(uuid, integer, text, text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.confirm_abandoned_order(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.run_pickup_reminders(timestamptz, integer) from public, anon, authenticated;
revoke all on function public.record_pickup_contact(uuid, uuid, text, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.normalize_vn_phone(text) to service_role;
grant execute on function public.upsert_guest_customer(text, text, text) to service_role;
grant execute on function public.create_guest_customer(text, text, text) to service_role;
grant execute on function public.claim_guest_customer(text, uuid) to service_role;
grant execute on function public.create_customer_account_profile(uuid, text, text, text, text) to service_role;
grant execute on function public.create_employee_account_profile(uuid, text, text, text, text, text, text) to service_role;
grant execute on function public.verify_phone_otp(text, text, text) to service_role;
grant execute on function public.enqueue_notification_outbox(text, text, uuid, uuid, jsonb, uuid) to service_role;
grant execute on function public.process_notification_outbox(integer) to service_role;
grant execute on function public.update_print_progress(uuid, integer, integer, integer, boolean, text, text, uuid) to service_role;
grant execute on function public.start_print_progress(text, uuid, uuid, uuid, uuid, uuid) to service_role;
grant execute on function public.create_print_incident(text, uuid, text, uuid, text, text) to service_role;
grant execute on function public.resolve_print_incident(uuid, integer, uuid, text, text) to service_role;
grant execute on function public.transfer_print_progress(uuid, integer, uuid, text, uuid, text) to service_role;
grant execute on function public.create_delivery_with_items(uuid, text, uuid, text, text, uuid[], integer[], text, text) to service_role;
grant execute on function public.confirm_delivery(uuid, integer, text, text, uuid, boolean) to service_role;
grant execute on function public.confirm_abandoned_order(uuid, uuid, text) to service_role;
grant execute on function public.run_pickup_reminders(timestamptz, integer) to service_role;
grant execute on function public.record_pickup_contact(uuid, uuid, text, text, timestamptz, text) to service_role;

comment on column public.quality_claims.config_id is 'FK to print_configs is deferred until issue #13 migration is merged.';
comment on column public.delivery_items.config_id is 'FK to print_configs is deferred until issue #13 migration is merged.';
comment on column public.print_progresses.config_id is 'FK to print_configs is deferred until issue #13 migration is merged.';
comment on column public.print_progresses.queue_entry_id is 'FK to queue_entries is deferred until issue #15 migration is merged.';
