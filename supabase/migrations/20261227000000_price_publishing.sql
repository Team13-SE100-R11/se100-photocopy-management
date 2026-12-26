-- =============================================================================
-- #74 – Lập, hủy và tự áp dụng phiên bản bảng giá; cho khách (kể cả vãng lai) đọc giá hiện hành
-- Phụ thuộc: 20261222000000_pricing.sql
-- =============================================================================

create extension if not exists pg_cron;

-- Ngày theo giờ Việt Nam: database chạy UTC nên current_date đổi ngày lúc 7 giờ sáng
create or replace function public.vn_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Ho_Chi_Minh')::date $$;

-- -----------------------------------------------------------------------------
-- 1. Không xóa phiên bản đã áp dụng (trigger khóa price_rules không chặn được xóa dây chuyền)
-- -----------------------------------------------------------------------------
create or replace function public.guard_price_version_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('active', 'retired') then
    raise exception 'Phiên bản bảng giá đã áp dụng, không được xóa.' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

create trigger trg_price_versions_guard_delete
  before delete on public.price_versions
  for each row execute function public.guard_price_version_delete();

-- -----------------------------------------------------------------------------
-- 2. Giá hiện hành: phiên bản có ngày hiệu lực gần nhất đã đến. Không phụ thuộc cron,
--    nên giá đổi đúng 0 giờ kể cả khi cron chạy trễ.
--    Giá là thông tin công khai: anon được gọi, chỉ trả về quy tắc giá.
-- -----------------------------------------------------------------------------
create or replace function public.current_price_rules()
returns table (rule_type text, rule_key text, value numeric, qty_min integer, qty_max integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.rule_type::text, r.rule_key::text, r.value, r.qty_min, r.qty_max
  from public.price_rules r
  where r.price_version_id = (
    select v.id from public.price_versions v
    where v.status in ('active', 'scheduled') and v.effective_from <= public.vn_today()
    order by v.effective_from desc, v.version_no desc
    limit 1
  )
$$;

revoke all on function public.current_price_rules() from public;
grant execute on function public.current_price_rules() to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Đổi trạng thái khi đến ngày hiệu lực; pg_cron gọi mỗi phút
-- -----------------------------------------------------------------------------
create or replace function public.apply_due_price_versions()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next uuid;
begin
  select v.id into v_next from public.price_versions v
   where v.status in ('active', 'scheduled') and v.effective_from <= public.vn_today()
   order by v.effective_from desc, v.version_no desc
   limit 1;
  if v_next is null or exists (select 1 from public.price_versions where id = v_next and status = 'active') then
    return;
  end if;
  update public.price_versions set status = 'retired'
   where id <> v_next and status in ('active', 'scheduled') and effective_from <= public.vn_today();
  update public.price_versions set status = 'active' where id = v_next;
end;
$$;

revoke all on function public.apply_due_price_versions() from public, anon, authenticated;

select cron.schedule('apply-due-price-versions', '* * * * *', 'select public.apply_due_price_versions()');

-- -----------------------------------------------------------------------------
-- 4. Lập phiên bản mới (chỉ Admin): tạo phiên bản và quy tắc trong một giao dịch
--    p_rules: [{"type","key","value","unit","min","max"}]
--    p_replace: phiên bản chờ hiệu lực cùng ngày cần thay thế
-- -----------------------------------------------------------------------------
create or replace function public.create_price_version(p_effective_from date, p_rules jsonb, p_replace uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_missing text;
begin
  if public.current_role_code() is distinct from 'admin' then
    raise exception 'Chỉ Admin được thiết lập bảng giá.' using errcode = '42501';
  end if;
  if p_effective_from is null or p_effective_from <= public.vn_today() then
    raise exception 'Ngày hiệu lực phải sau ngày hôm nay.' using errcode = 'P0001';
  end if;
  if p_rules is null or jsonb_typeof(p_rules) <> 'array' then
    raise exception 'Bảng giá không hợp lệ.' using errcode = 'P0001';
  end if;
  -- Khớp rulesToConfig (price-rules.ts): thiếu một quy tắc thì trang đặt in không đọc được bảng giá
  select string_agg(k, ', ' order by k) into v_missing
    from unnest(array[
      'base/A4:color', 'base/A4:bw', 'base/A3:color', 'base/A3:bw',
      'paper/ford80', 'paper/couche150', 'paper/couche300',
      'finishing/spiral', 'finishing/glue', 'finishing/plastic', 'finishing/trim',
      'surcharge/urgent_pct', 'surcharge/file_edit_fee',
      'setting/rounding_unit', 'setting/quote_hold_minutes'
    ]) k
   where not exists (select 1 from jsonb_array_elements(p_rules) r where (r ->> 'type') || '/' || (r ->> 'key') = k);
  if v_missing is not null then
    raise exception 'Bảng giá thiếu quy tắc: %.', v_missing using errcode = 'P0001';
  end if;
  if not exists (select 1 from jsonb_array_elements(p_rules) r where r ->> 'type' = 'qty_tier') then
    raise exception 'Bảng giá thiếu bậc số lượng.' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('price_versions'));

  if p_replace is not null then
    delete from public.price_versions
     where id = p_replace and status = 'scheduled' and effective_from = p_effective_from;
  end if;
  if exists (select 1 from public.price_versions
              where effective_from = p_effective_from and status in ('scheduled', 'active')) then
    raise exception 'Đã có phiên bản áp dụng từ ngày này.' using errcode = 'P0001';
  end if;

  insert into public.price_versions (version_no, status, effective_from, created_by)
  select coalesce(max(version_no), 0) + 1, 'scheduled', p_effective_from, public.current_account_id()
    from public.price_versions
  returning id into v_id;

  insert into public.price_rules (price_version_id, rule_type, rule_key, value, unit, qty_min, qty_max)
  select v_id, r.type, r.key, r.value, r.unit, r.min, r.max
    from jsonb_to_recordset(p_rules) as r(type text, key text, value numeric, unit text, min integer, max integer);
  return v_id;
end;
$$;

revoke all on function public.create_price_version(date, jsonb, uuid) from public, anon;
grant execute on function public.create_price_version(date, jsonb, uuid) to authenticated;
