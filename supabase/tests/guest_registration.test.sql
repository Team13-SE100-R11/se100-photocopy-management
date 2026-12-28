-- Run on a migrated local database with psql -v ON_ERROR_STOP=1.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);
select set_config('request.jwt.claim.role','service_role',true);
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $$
declare
  uid uuid := gen_random_uuid();
  guest uuid;
  profile record;
begin
  insert into auth.users(id) values (uid);
  guest := public.upsert_guest_customer('Walk in', '0906235814');
  begin
    perform public.create_customer_account_profile(uid, '0906235814', 'guest62@example.test', 'Guest test', '+84906235814');
    raise exception 'Claimed an existing customer';
  exception when raise_exception then
    if sqlerrm <> 'Phone number already has a customer profile' then raise; end if;
  end;
  if (select account_id from public.customers where id = guest) is not null then
    raise exception 'Guest history was linked';
  end if;

  insert into public.accounts(username, role_id)
    select 'staff-62', id from public.roles where code = 'staff';
  insert into public.employees(account_id, employee_code, full_name, phone)
    select id, 'NV62', 'Staff', '0906235816' from public.accounts where username = 'staff-62';
  begin
    perform public.create_customer_account_profile(uid, '0906235816', 'emp62@example.test', 'Squatter', '0906235816');
    raise exception 'Took an employee phone';
  exception when raise_exception then
    if sqlerrm <> 'Phone number belongs to an employee' then raise; end if;
  end;

  select * into strict profile from public.create_customer_account_profile(
    uid, '0906235815', 'new62@example.test', 'New customer', '+84906235815');
  if not exists (
    select 1 from public.customers c join public.accounts a on a.id = c.account_id
    where c.id = profile.customer_id and a.auth_user_id = uid and c.phone = '0906235815' and not c.is_guest
  ) then raise exception 'Profile not created'; end if;

  -- Số chưa xác minh: đơn vãng lai/đơn tại quầy không được gắn vào tài khoản này.
  begin
    perform public.upsert_guest_customer('Real owner', '0906235815');
    raise exception 'Attached a walk-in order to an unverified account';
  exception when raise_exception then
    if sqlerrm not like 'Số điện thoại này thuộc tài khoản chưa được tiệm xác minh%' then raise; end if;
  end;
  update public.customers set phone_verified = true where id = profile.customer_id;
  if public.upsert_guest_customer('Owner', '0906235815') <> profile.customer_id then
    raise exception 'Verified profile not reused';
  end if;
end;
$$;
select pass('registration without OTP');
select * from finish();
rollback;
