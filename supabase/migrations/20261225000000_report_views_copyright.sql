-- =============================================================================
-- #118, #119, #121 – View doanh thu, máy in, vật tư và duyệt bản quyền
-- Chạy sau các migration: pricing (#14), orders (#13), inventory (#18), payments_refunds_rpcs (#81–#83).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Doanh thu theo ngày: tiền đã xác nhận trừ tiền đã hoàn (QĐ12), theo giờ Việt Nam
-- -----------------------------------------------------------------------------
create view public.v_daily_revenue with (security_invoker = true) as
select day,
       sum(cash_amount) as cash_amount,
       sum(transfer_amount) as transfer_amount,
       sum(refund_amount) as refund_amount,
       sum(cash_amount + transfer_amount - refund_amount) as net_revenue
from (
  select (p.received_at at time zone 'Asia/Ho_Chi_Minh')::date as day,
         case when p.method = 'cash' then p.amount else 0 end as cash_amount,
         case when p.method = 'bank_transfer' then p.amount else 0 end as transfer_amount,
         0::numeric as refund_amount
  from public.payments p
  where p.status = 'confirmed'
  union all
  select (r.paid_at at time zone 'Asia/Ho_Chi_Minh')::date, 0, 0, r.amount
  from public.refund_requests r
  where r.status = 'paid'
) t
group by day;

-- -----------------------------------------------------------------------------
-- 2. Công suất máy theo ngày. Phiên in tính vào ngày bắt đầu.
--    printed_pages = số bản đạt × số trang mỗi bản. Phiên đang chạy tính tới hiện tại;
--    phiên dừng giữa chừng tính tới lần cập nhật cuối.
-- -----------------------------------------------------------------------------
create view public.v_printer_utilization with (security_invoker = true) as
select t.day,
       t.printer_id,
       pr.code as printer_code,
       pr.name as printer_name,
       sum(t.pages)::integer as printed_pages,
       round(sum(t.minutes))::integer as busy_minutes,
       sum(t.incidents)::integer as incident_count
from (
  select (g.started_at at time zone 'Asia/Ho_Chi_Minh')::date as day,
         g.printer_id,
         g.completed_qty * coalesce(c.selected_page_count, 1) as pages,
         extract(epoch from
           case when g.status = 'printing' then now() else coalesce(g.finished_at, g.updated_at) end - g.started_at
         ) / 60 as minutes,
         0 as incidents
  from public.print_progresses g
  left join public.print_configs c on c.id = g.config_id
  where g.started_at is not null
  union all
  select (i.occurred_at at time zone 'Asia/Ho_Chi_Minh')::date, i.printer_id, 0, 0, 1
  from public.print_incidents i
) t
join public.printers pr on pr.id = t.printer_id
group by t.day, t.printer_id, pr.code, pr.name;

-- -----------------------------------------------------------------------------
-- 3. Vật tư tiêu hao theo ngày; hỏng gồm hao phí khi in và do sự cố
-- -----------------------------------------------------------------------------
create view public.v_material_consumption with (security_invoker = true) as
select (m.created_at at time zone 'Asia/Ho_Chi_Minh')::date as day,
       m.supply_id,
       s.supply_code,
       s.name as supply_name,
       s.unit,
       coalesce(-sum(m.quantity_delta) filter (where m.movement_type = 'print_out'), 0) as qty_used,
       coalesce(-sum(m.quantity_delta) filter (where m.movement_type in ('waste_out', 'incident_out')), 0) as qty_damaged
from public.stock_movements m
join public.supplies s on s.id = m.supply_id
where m.movement_type in ('print_out', 'waste_out', 'incident_out')
group by 1, m.supply_id, s.supply_code, s.name, s.unit;

-- -----------------------------------------------------------------------------
-- 4. Kiểm tra bản quyền từng tệp (#121)
--    Hệ thống tự tạo dòng pending khi tên tệp trùng danh mục, nên reviewed_by chỉ bắt buộc khi đã có kết quả.
-- -----------------------------------------------------------------------------
create table public.copyright_reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.print_orders(id) on delete restrict,
  file_id uuid not null unique references public.print_files(id) on delete restrict,
  material_id uuid references public.restricted_materials(id) on delete set null,
  source_type varchar(20) not null default 'other' check (source_type in ('own','lecture','book','exam','other')),
  requested_pages integer not null check (requested_pages > 0),
  total_pages integer check (total_pages is null or total_pages >= requested_pages),
  ratio numeric(5,2) generated always as (case when total_pages > 0 then round(requested_pages * 100.0 / total_pages, 2) end) stored,
  license_ref varchar(100),
  result varchar(20) not null default 'pending' check (result in ('pending','allowed','need_approval','rejected')),
  reviewed_by uuid references public.accounts(id) on delete restrict,
  reviewed_at timestamptz,
  approved_by uuid references public.accounts(id) on delete restrict,
  approved_at timestamptz,
  note text,
  created_at timestamptz not null default now(),
  check (result = 'pending' or (reviewed_by is not null and reviewed_at is not null)),
  check (result <> 'rejected' or length(btrim(coalesce(note, ''))) > 0)
);
create index copyright_reviews_order_idx on public.copyright_reviews (order_id);
create index copyright_reviews_open_idx on public.copyright_reviews (created_at) where result in ('pending', 'need_approval');

-- Bỏ dấu, viết thường, đổi ký tự lạ thành khoảng trắng; cùng quy tắc với normalizeName() ở frontend
create or replace function public.normalize_file_name(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select ' ' || btrim(regexp_replace(
    replace(lower(regexp_replace(normalize(coalesce(p, ''), NFD), U&'[\0300-\036F]', '', 'g')), 'đ', 'd'),
    '[^a-z0-9]+', ' ', 'g')) || ' '
$$;

-- Đối chiếu ở database để không phụ thuộc màn hình nào tạo đơn
create or replace function public.check_file_copyright()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_material public.restricted_materials%rowtype;
begin
  -- Đơn in lại do lỗi cửa hàng dùng tệp đã được duyệt
  if exists (select 1 from public.print_orders o where o.id = new.order_id and o.order_type = 'reprint') then
    return new;
  end if;

  select m.* into v_material
  from public.restricted_materials m
  where m.is_active
    and exists (
      select 1 from unnest(m.keywords) k
      where btrim(public.normalize_file_name(k)) <> ''
        and strpos(public.normalize_file_name(new.original_name), public.normalize_file_name(k)) > 0
    )
  order by (m.restriction = 'forbidden') desc, m.created_at
  limit 1;

  if not found then
    return new;
  end if;
  if v_material.restriction = 'forbidden' then
    raise exception 'Tiệm không nhận in "%" vì thuộc danh mục cấm sao chép', new.original_name
      using errcode = 'check_violation';
  end if;

  insert into public.copyright_reviews (order_id, file_id, material_id, requested_pages)
  values (new.order_id, new.id, v_material.id, greatest(1, coalesce(new.page_count, 1)))
  on conflict (file_id) do nothing;
  return new;
end;
$$;

create trigger trg_print_files_copyright
  after insert or update of original_name on public.print_files
  for each row execute function public.check_file_copyright();

-- Số trang thật sự in có thể ít hơn số trang của tệp (chọn khoảng trang)
create or replace function public.sync_review_pages()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.copyright_reviews
     set requested_pages = new.selected_page_count
   where file_id = new.file_id and result = 'pending';
  return new;
end;
$$;

create trigger trg_print_configs_review_pages
  after insert or update of selected_page_count on public.print_configs
  for each row execute function public.sync_review_pages();

-- -----------------------------------------------------------------------------
-- 5. Chặn in khi còn tệp chưa được duyệt. Không chặn 'queued' để khách vẫn thanh toán cọc được.
-- -----------------------------------------------------------------------------
create or replace function public.can_print(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.copyright_reviews r where r.order_id = p_order_id and r.result <> 'allowed'
  )
$$;

create or replace function public.block_uncleared_print()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
begin
  if tg_table_name = 'print_orders' then
    if new.status <> 'printing' or old.status = 'printing' then
      return new;
    end if;
    v_order_id := new.id;
  else
    v_order_id := new.order_id;
  end if;
  if not public.can_print(v_order_id) then
    raise exception 'Đơn còn tài liệu chưa được duyệt bản quyền' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger trg_print_orders_copyright
  before update of status on public.print_orders
  for each row execute function public.block_uncleared_print();
create trigger trg_print_progresses_copyright
  before insert on public.print_progresses
  for each row execute function public.block_uncleared_print();

-- -----------------------------------------------------------------------------
-- 6. Ghi kết quả duyệt. Nhân viên duyệt trong ngưỡng; vượt ngưỡng hoặc đã chuyển Admin thì chỉ Admin quyết.
-- -----------------------------------------------------------------------------
create or replace function public.decide_copyright_review(
  p_review_id uuid,
  p_result text,
  p_source_type text,
  p_total_pages integer default null,
  p_license_ref text default null,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.current_account_id();
  v_role text := public.current_role_code();
  v_row public.copyright_reviews%rowtype;
  v_restriction text;
  v_max numeric;
  v_ratio numeric;
  v_license text := nullif(btrim(coalesce(p_license_ref, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_actor is null or v_role is null or v_role not in ('admin', 'staff') then
    raise exception 'Bạn không có quyền duyệt bản quyền' using errcode = 'insufficient_privilege';
  end if;
  if p_result is null or p_result not in ('allowed', 'need_approval', 'rejected') then
    raise exception 'Kết quả duyệt không hợp lệ' using errcode = 'check_violation';
  end if;

  select * into v_row from public.copyright_reviews where id = p_review_id for update;
  if not found then
    raise exception 'Không tìm thấy tài liệu cần duyệt' using errcode = 'no_data_found';
  end if;
  if v_row.result in ('allowed', 'rejected') then
    raise exception 'Tài liệu này đã có kết quả' using errcode = 'check_violation';
  end if;
  if v_row.result = 'need_approval' and v_role <> 'admin' then
    raise exception 'Tài liệu đang chờ Admin duyệt' using errcode = 'insufficient_privilege';
  end if;
  if p_result = 'rejected' and v_note is null then
    raise exception 'Cần ghi lý do từ chối' using errcode = 'check_violation';
  end if;
  if p_total_pages is not null and p_total_pages < v_row.requested_pages then
    raise exception 'Tổng số trang phải từ % trở lên', v_row.requested_pages using errcode = 'check_violation';
  end if;

  if p_result = 'allowed' and v_role <> 'admin' and v_license is null and p_source_type in ('book', 'exam', 'other') then
    select m.restriction, m.max_ratio into v_restriction, v_max
    from public.restricted_materials m where m.id = v_row.material_id;
    v_ratio := case when p_total_pages > 0 then v_row.requested_pages * 100.0 / p_total_pages end;
    if v_restriction = 'need_license' or v_ratio is null or v_ratio > coalesce(v_max, 10) then
      raise exception 'Vượt ngưỡng nhân viên được duyệt. Hãy nhập giấy phép hoặc chuyển Admin' using errcode = 'insufficient_privilege';
    end if;
  end if;

  update public.copyright_reviews
     set result = p_result,
         source_type = p_source_type,
         total_pages = p_total_pages,
         license_ref = v_license,
         note = v_note,
         reviewed_by = coalesce(reviewed_by, v_actor),
         reviewed_at = coalesce(reviewed_at, now()),
         approved_by = case when v_role = 'admin' and p_result <> 'need_approval' then v_actor end,
         approved_at = case when v_role = 'admin' and p_result <> 'need_approval' then now() end
   where id = p_review_id;
end;
$$;

revoke all on function public.decide_copyright_review(uuid, text, text, integer, text, text) from public, anon;
grant execute on function public.decide_copyright_review(uuid, text, text, integer, text, text) to authenticated;
revoke all on function public.can_print(uuid) from public, anon;
grant execute on function public.can_print(uuid) to authenticated, service_role;

-- Chỉ đọc trực tiếp; mọi thay đổi đi qua hàm ở trên
alter table public.copyright_reviews enable row level security;
create policy copyright_reviews_staff_select on public.copyright_reviews
  for select to authenticated using (public.is_staff_or_admin());
create policy copyright_reviews_select_own on public.copyright_reviews
  for select to authenticated using (public.is_own_order(order_id));

-- Danh sách cho trang duyệt: gộp sẵn mã đơn, tên tệp và tài liệu trùng
create view public.v_copyright_reviews with (security_invoker = true) as
select r.id, o.order_code, f.original_name as file_name,
       m.title as material_title, m.restriction, m.max_ratio,
       r.requested_pages, r.ratio, r.license_ref, r.result, r.note,
       r.result in ('pending', 'need_approval') as is_open, r.created_at
from public.copyright_reviews r
join public.print_orders o on o.id = r.order_id
join public.print_files f on f.id = r.file_id
left join public.restricted_materials m on m.id = r.material_id;
