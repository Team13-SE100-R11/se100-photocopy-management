-- =============================================================================
-- #90 – Lịch bảo trì: lặp định kỳ, ghi kết quả, tự chuyển trạng thái máy mỗi phút bằng pg_cron
-- Phụ thuộc: 20261222010000_printers_queue.sql, 20261227000000 (pg_cron), 20261227010000 (app.printer_reason)
-- =============================================================================

alter table public.maintenance_schedules
  add column repeat_days integer not null default 0 check (repeat_days between 0 and 365),
  add column result text null,
  -- Giờ bắt đầu theo lịch, chỉ có khi Admin bắt đầu sớm; kỳ lặp sau tính từ giờ này
  add column planned_starts_at timestamptz null;

alter table public.maintenance_schedules drop constraint maintenance_schedules_kind_check;
alter table public.maintenance_schedules add constraint maintenance_schedules_kind_check
  check (kind in ('routine', 'cleaning', 'repair', 'calibration', 'cartridge', 'other'));

-- Chỉ Admin lập lịch; nhân viên xem
drop policy maintenance_staff_all on public.maintenance_schedules;
create policy maintenance_staff_select on public.maintenance_schedules
  for select to authenticated using (public.is_staff_or_admin());
create policy maintenance_admin_write on public.maintenance_schedules
  for all to authenticated
  using (public.current_role_code() = 'admin') with check (public.current_role_code() = 'admin');

-- Lập kỳ kế tiếp của lịch lặp; trùng lịch khác của máy thì lùi sang kỳ sau nữa
create or replace function public.schedule_next_maintenance(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.maintenance_schedules%rowtype;
  v_step interval;
  v_start timestamptz;
begin
  select * into m from public.maintenance_schedules where id = p_id;
  if m.repeat_days = 0 then return; end if;
  v_step := make_interval(days => m.repeat_days);
  v_start := coalesce(m.planned_starts_at, m.starts_at);
  loop
    v_start := v_start + v_step;
    continue when v_start <= now();
    begin
      insert into public.maintenance_schedules (printer_id, assignee_id, kind, starts_at, ends_at, note, repeat_days, created_by)
      values (m.printer_id, m.assignee_id, m.kind, v_start, v_start + (m.ends_at - m.starts_at), m.note, m.repeat_days, m.created_by);
      return;
    exception when exclusion_violation then
      null;
    end;
  end loop;
end;
$$;
revoke all on function public.schedule_next_maintenance(uuid) from public, anon, authenticated;

-- Thay bản ở 20261222010000: thêm lý do vào nhật ký, kỳ lặp và lịch bị lỡ vì máy bận suốt khung giờ
create or replace function public.apply_due_maintenance()
returns table (printer_id uuid, new_status text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  m record;
  v_status text;
begin
  -- Khóa máy rồi mới đọc trạng thái, để không ghi đè thao tác bắt đầu in đang chạy cùng lúc.
  -- Máy đang bị giao dịch khác khóa thì bỏ qua, phút sau thử lại.

  -- Hết giờ trước, để lịch nối tiếp của cùng một máy bắt đầu được ngay
  for m in
    select s.id, s.printer_id from public.maintenance_schedules s
     where s.status = 'in_progress' and s.ends_at <= now()
     order by s.ends_at for update skip locked
  loop
    perform 1 from public.printers p where p.id = m.printer_id for update skip locked;
    continue when not found;
    update public.maintenance_schedules set status = 'done', result = coalesce(result, 'Tự kết thúc khi hết giờ') where id = m.id;
    perform set_config('app.printer_reason', 'Hết giờ bảo trì', true);
    -- Còn phiếu sự cố thì giữ Bảo trì, Admin bấm Dùng lại sau khi đóng phiếu
    update public.printers set status = 'ready' where id = m.printer_id and status = 'maintenance' and not public.has_open_incident(m.printer_id);
    if found then
      printer_id := m.printer_id; new_status := 'ready'; return next;
    end if;
    perform public.schedule_next_maintenance(m.id);
  end loop;

  -- Lỡ lịch: máy không rảnh suốt khung giờ
  for m in
    select s.id from public.maintenance_schedules s
     where s.status = 'scheduled' and s.ends_at <= now()
     for update skip locked
  loop
    update public.maintenance_schedules set status = 'cancelled', result = 'Lỡ lịch: máy không rảnh trong khung giờ bảo trì' where id = m.id;
    perform public.schedule_next_maintenance(m.id);
  end loop;

  -- Đến giờ: máy đang in thì chờ in xong, lần gọi sau sẽ chuyển
  for m in
    select s.id, s.printer_id from public.maintenance_schedules s
     where s.status = 'scheduled' and s.starts_at <= now() and s.ends_at > now()
     order by s.starts_at for update skip locked
  loop
    select p.status into v_status from public.printers p where p.id = m.printer_id for update skip locked;
    continue when not found or v_status not in ('ready', 'paused', 'maintenance')
      or exists (select 1 from public.queue_entries q where q.printer_id = m.printer_id and q.status = 'printing')
      or exists (select 1 from public.print_progresses g where g.printer_id = m.printer_id and g.status in ('pending', 'printing'));
    update public.maintenance_schedules set status = 'in_progress' where id = m.id;
    perform set_config('app.printer_reason', 'Đến giờ bảo trì', true);
    update public.printers set status = 'maintenance' where id = m.printer_id and status <> 'maintenance';
    if found then
      printer_id := m.printer_id; new_status := 'maintenance'; return next;
    end if;
  end loop;
  perform set_config('app.printer_reason', '', true);
end;
$$;
revoke all on function public.apply_due_maintenance() from public, anon, authenticated;

select cron.schedule('apply-due-maintenance', '* * * * *', 'select public.apply_due_maintenance()');

-- Bắt đầu sớm hoặc kết thúc bằng tay (chỉ Admin)
create or replace function public.start_maintenance(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.maintenance_schedules%rowtype;
begin
  if public.current_role_code() is distinct from 'admin' then
    raise exception 'Chỉ Admin được bắt đầu bảo trì.' using errcode = '42501';
  end if;
  select * into m from public.maintenance_schedules where id = p_id for update;
  if not found or m.status <> 'scheduled' then
    raise exception 'Lịch này không còn ở trạng thái chờ.' using errcode = 'P0001';
  end if;
  -- Để nguyên 'scheduled': lần quét sau ghi lỡ lịch và lập kỳ kế tiếp
  if m.ends_at <= clock_timestamp() then
    raise exception 'Lịch bảo trì này đã hết giờ nên không bắt đầu được.' using errcode = 'P0001';
  end if;
  -- Hàm này kiểm tra máy còn lệnh đang in, đang sự cố hoặc đang trong lịch khác
  perform public.change_printer_status(m.printer_id, 'maintenance', 'Bắt đầu bảo trì');
  update public.maintenance_schedules
     set status = 'in_progress',
         planned_starts_at = case when starts_at > now() then starts_at end,
         starts_at = least(starts_at, now()),
         ends_at = case when starts_at > now() then now() + (ends_at - starts_at) else ends_at end
   where id = p_id;
exception when exclusion_violation then
  raise exception 'Trùng với lịch bảo trì khác của máy này.' using errcode = 'P0001';
end;
$$;

create or replace function public.finish_maintenance(p_id uuid, p_result text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.maintenance_schedules%rowtype;
begin
  if public.current_role_code() is distinct from 'admin' then
    raise exception 'Chỉ Admin được ghi kết quả bảo trì.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_result, ''))) < 5 then
    raise exception 'Kết quả bảo trì cần tối thiểu 5 ký tự.' using errcode = 'P0001';
  end if;
  select * into m from public.maintenance_schedules where id = p_id for update;
  if not found or m.status <> 'in_progress' then
    raise exception 'Lịch này không ở trạng thái đang bảo trì.' using errcode = 'P0001';
  end if;
  perform 1 from public.printers where id = m.printer_id for update;
  if public.has_open_incident(m.printer_id) then
    raise exception 'Máy đang có sự cố. Hãy đóng phiếu sự cố trước.' using errcode = 'P0001';
  end if;
  -- Lập kỳ sau theo khung giờ gốc trước khi rút ngắn giờ kết thúc
  perform public.schedule_next_maintenance(p_id);
  update public.maintenance_schedules
     set status = 'done', result = btrim(p_result), ends_at = greatest(least(ends_at, now()), starts_at + interval '1 second')
   where id = p_id;
  perform set_config('app.printer_reason', 'Hoàn tất bảo trì: ' || btrim(p_result), true);
  update public.printers set status = 'ready' where id = m.printer_id and status = 'maintenance';
  perform set_config('app.printer_reason', '', true);
end;
$$;

revoke all on function public.start_maintenance(uuid) from public, anon;
revoke all on function public.finish_maintenance(uuid, text) from public, anon;
grant execute on function public.start_maintenance(uuid) to authenticated;
grant execute on function public.finish_maintenance(uuid, text) to authenticated;
