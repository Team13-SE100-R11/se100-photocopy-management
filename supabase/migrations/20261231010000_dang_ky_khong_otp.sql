-- Đăng ký chỉ cần điền đủ thông tin, không còn mã OTP.
-- Số điện thoại tự đăng ký chưa được xác minh cho đến khi tiệm xác nhận.
alter table public.customers add column phone_verified boolean not null default true;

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

  -- Số điện thoại không được xác minh: chỉ tạo hồ sơ mới, không nhận hồ sơ/đơn đã có.
  if exists (select 1 from public.customers c where c.phone = v_phone) then
    raise exception 'Phone number already has a customer profile';
  end if;

  -- Đăng nhập bằng số điện thoại ưu tiên tài khoản khách nên không cho trùng số nhân viên.
  if exists (select 1 from public.employees e where public.normalize_vn_phone(e.phone) = v_phone) then
    raise exception 'Phone number belongs to an employee';
  end if;

  select r.id into v_role_id from public.roles r where r.code = 'customer';
  if v_role_id is null then raise exception 'Customer role is not configured'; end if;

  insert into public.accounts (auth_user_id, username, email, role_id)
  values (p_auth_user_id, lower(btrim(p_username)), lower(btrim(p_email)), v_role_id)
  returning id into v_account_id;

  insert into public.customers (
    customer_code, account_id, customer_name, phone, email, is_guest, phone_verified
  ) values (
    'KH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
    v_account_id, btrim(p_customer_name), v_phone, lower(btrim(p_email)), false, false
  ) returning id into v_customer_id;

  return query select v_account_id, v_customer_id;
end;
$$;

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
  v_unverified boolean;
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

  select c.id, c.account_id is not null and not c.phone_verified
    into v_customer_id, v_unverified
    from public.customers c
   where c.phone = v_phone and c.is_active;
  if v_customer_id is null then raise exception 'Customer profile is inactive'; end if;
  -- Không gắn đơn vãng lai/đơn tại quầy vào tài khoản chưa chứng minh được là chủ số.
  if v_unverified then
    raise exception 'Số điện thoại này thuộc tài khoản chưa được tiệm xác minh. Hãy đăng nhập tài khoản đó, hoặc nhờ nhân viên xác minh ở trang Khách hàng.';
  end if;
  return v_customer_id;
end;
$$;
