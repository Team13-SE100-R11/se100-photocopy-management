-- Đăng ký chỉ cần điền đủ thông tin, không còn mã OTP.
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

  select r.id into v_role_id from public.roles r where r.code = 'customer';
  if v_role_id is null then raise exception 'Customer role is not configured'; end if;

  insert into public.accounts (auth_user_id, username, email, role_id)
  values (p_auth_user_id, lower(btrim(p_username)), lower(btrim(p_email)), v_role_id)
  returning id into v_account_id;

  insert into public.customers (
    customer_code, account_id, customer_name, phone, email, is_guest
  ) values (
    'KH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
    v_account_id, btrim(p_customer_name), v_phone, lower(btrim(p_email)), false
  ) returning id into v_customer_id;

  return query select v_account_id, v_customer_id;
end;
$$;
