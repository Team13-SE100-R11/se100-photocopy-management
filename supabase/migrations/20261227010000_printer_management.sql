-- =============================================================================
-- #89 – Quản lý máy in: đổi trạng thái qua một hàm có kiểm tra, nhật ký kèm lý do
-- Phụ thuộc: 20261222010000_printers_queue.sql, 20261221000000_* (print_incidents, print_progresses)
-- =============================================================================

-- Máy đang tạm dừng vẫn có thể gặp sự cố (docs/data/printers.md mục 2)
alter table public.print_incidents drop constraint print_incidents_printer_status_before_incident_check;
alter table public.print_incidents add constraint print_incidents_printer_status_before_incident_check
  check (printer_status_before_incident in ('ready', 'busy', 'paused', 'maintenance', 'offline'));

-- create_print_incident chỉ chuyển máy ready/busy sang 'incident'. Máy tạm dừng cũng phải chuyển,
-- nếu không sẽ mở lại nhận việc được khi phiếu chưa đóng. Đóng phiếu thì máy về 'ready'.
create or replace function public.stop_paused_printer_on_incident()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.printers set status = 'incident' where id = new.printer_id and status = 'paused';
  return new;
end;
$$;
revoke all on function public.stop_paused_printer_on_incident() from public, anon, authenticated;

create trigger trg_print_incidents_stop_paused_printer
  after insert on public.print_incidents
  for each row when (new.status in ('open', 'handling'))
  execute function public.stop_paused_printer_on_incident();

-- Nhân viên không sửa thẳng bảng printers: đổi trạng thái qua change_printer_status, thông tin máy do Admin sửa
drop policy printers_staff_write on public.printers;
create policy printers_admin_write on public.printers
  for all to authenticated
  using (public.current_role_code() = 'admin')
  with check (public.current_role_code() = 'admin');

-- Lý do lấy từ biến phiên app.printer_reason do hàm đổi trạng thái đặt trong cùng giao dịch
create or replace function public.log_printer_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at := now();
    insert into public.printer_status_history (printer_id, from_status, to_status, reason, changed_by)
    values (new.id, old.status, new.status, nullif(current_setting('app.printer_reason', true), ''), public.current_account_id());
  end if;
  return new;
end;
$$;

-- Máy bảo trì hoặc ngừng dùng giữ nguyên trạng thái khi có sự cố, nên phải tra phiếu chứ không chỉ xem trạng thái máy
create or replace function public.has_open_incident(p_printer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select exists (select 1 from public.print_incidents where printer_id = p_printer_id and status in ('open', 'handling')) $$;
revoke all on function public.has_open_incident(uuid) from public, anon, authenticated;

-- Đổi trạng thái bằng tay. 'busy' và 'incident' không chọn trực tiếp: máy bận khi bắt đầu in,
-- sự cố đi qua phiếu sự cố. Mở lại máy còn lệnh đang in thì về 'busy'.
create or replace function public.change_printer_status(p_printer_id uuid, p_to text, p_reason text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := public.current_role_code();
  v_from text;
  v_to text := p_to;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_printing boolean;
begin
  if v_role is null or v_role not in ('staff', 'admin') then
    raise exception 'Bạn không có quyền đổi trạng thái máy in.' using errcode = '42501';
  end if;
  select status into v_from from public.printers where id = p_printer_id for update;
  if not found then
    raise exception 'Không tìm thấy máy in.' using errcode = 'P0001';
  end if;
  if p_to is null or p_to not in ('ready', 'paused', 'maintenance', 'offline') then
    raise exception 'Trạng thái không hợp lệ.' using errcode = 'P0001';
  end if;
  if v_from = 'incident' or (p_to = 'ready' and public.has_open_incident(p_printer_id)) then
    raise exception 'Máy đang có sự cố. Hãy đóng phiếu sự cố trước.' using errcode = 'P0001';
  end if;
  if v_role <> 'admin' and 'offline' in (v_from, p_to) then
    raise exception 'Chỉ Admin được ngừng dùng hoặc dùng lại máy in.' using errcode = 'P0001';
  end if;
  if v_from = 'maintenance' and exists (
    select 1 from public.maintenance_schedules where printer_id = p_printer_id and status = 'in_progress'
  ) then
    raise exception 'Máy đang trong lịch bảo trì. Hãy ghi kết quả bảo trì để kết thúc.' using errcode = 'P0001';
  end if;

  v_printing := exists (select 1 from public.print_progresses where printer_id = p_printer_id and status in ('pending', 'printing'))
    or exists (select 1 from public.queue_entries where printer_id = p_printer_id and status = 'printing');
  if v_printing and p_to in ('maintenance', 'offline') then
    raise exception 'Máy còn lệnh đang in. Hãy in xong hoặc chuyển lệnh sang máy khác.' using errcode = 'P0001';
  end if;
  if p_to = 'ready' and v_printing then
    v_to := 'busy';
  end if;
  if v_to = v_from then
    return v_from;
  end if;
  if p_to <> 'ready' and (v_reason is null or length(v_reason) < 3) then
    raise exception 'Vui lòng nhập lý do (tối thiểu 3 ký tự).' using errcode = 'P0001';
  end if;

  perform set_config('app.printer_reason', coalesce(v_reason, ''), true);
  update public.printers set status = v_to where id = p_printer_id;
  perform set_config('app.printer_reason', '', true);
  return v_to;
end;
$$;

revoke all on function public.change_printer_status(uuid, text, text) from public, anon;
grant execute on function public.change_printer_status(uuid, text, text) to authenticated;
