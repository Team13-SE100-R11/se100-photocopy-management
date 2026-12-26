-- =============================================================================
-- #86, #87, #88 – Hàng đợi in chạy trên queue_entries: mỗi tài liệu của đơn là một lệnh in
-- Đơn vào trạng thái 'queued' (xác nhận, nhận cọc, lập tại quầy) thì tự có lệnh in.
-- Nhân viên chọn máy → start_queue_entry; các hàm phiên in của #94–#97 giữ số bản đạt/hỏng.
-- Phụ thuộc: 20261222010000 (queue_entries), 20261223000000 (print_configs), 20261227010000
-- =============================================================================

alter table public.queue_entries
  add constraint fk_queue_entries_config foreign key (config_id) references public.print_configs(id) on delete restrict;
create unique index uq_queue_entries_active_config
  on public.queue_entries (config_id) where config_id is not null and status <> 'cancelled';

-- Ghi hàng đợi chỉ qua các hàm bên dưới
drop policy queue_entries_staff_all on public.queue_entries;
create policy queue_entries_staff_select on public.queue_entries
  for select to authenticated using (public.is_staff_or_admin());
drop policy dispatch_logs_staff_insert on public.dispatch_logs;

-- -----------------------------------------------------------------------------
-- 1. Đồng bộ đơn → hàng đợi
-- -----------------------------------------------------------------------------
-- Ước tính: 2 phút chuẩn bị, máy đen trắng 30 trang/phút, máy màu 20 trang/phút
create or replace function public.estimate_print_minutes(p_pages integer, p_copies integer, p_color_mode text)
returns integer
language sql
immutable
set search_path = ''
as $$ select ceil(2 + p_pages::numeric * p_copies / case when p_color_mode = 'color' then 20 else 30 end)::integer $$;

create or replace function public.enqueue_order(p_order_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.queue_entries (queue_id, order_id, config_id, is_reprint, is_urgent, due_at, estimated_minutes)
  select q.id, o.id, c.id, o.order_type = 'reprint', o.is_priority, o.due_at,
         public.estimate_print_minutes(c.selected_page_count, c.copies, c.color_mode)
    from public.print_orders o
    join public.print_configs c on c.order_id = o.id
    join public.print_queues q on q.is_default
   where o.id = p_order_id and o.status = 'queued'
     and not exists (select 1 from public.queue_entries e where e.config_id = c.id and e.status <> 'cancelled')
$$;

-- Trả máy về Sẵn sàng khi không còn lệnh nào đang in trên máy
create or replace function public.release_printer(p_printer_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.printers p set status = 'ready'
   where p.id = p_printer_id and p.status = 'busy'
     and not exists (select 1 from public.queue_entries e where e.printer_id = p.id and e.status = 'printing')
     and not exists (select 1 from public.print_progresses g where g.printer_id = p.id and g.status in ('pending', 'printing'))
$$;

create or replace function public.sync_queue_from_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_printer uuid;
begin
  if tg_table_name = 'print_configs' then
    perform public.enqueue_order(new.order_id);
    return new;
  end if;
  if new.status = old.status then return new; end if;

  if new.status = 'queued' then
    perform public.enqueue_order(new.id);
  elsif new.status in ('cancelled', 'completed', 'delivered') then
    -- Đơn kết thúc ngoài màn hình hàng đợi: đóng các lệnh in còn mở và trả máy
    update public.print_progresses
       set status = 'cancelled', finished_at = greatest(clock_timestamp(), started_at)
     where order_id = new.id and status in ('pending', 'printing', 'interrupted');
    for v_printer in
      update public.queue_entries
         set status = case when new.status = 'cancelled' then 'cancelled' else 'done' end,
             awaiting_printer = false,
             finished_at = greatest(clock_timestamp(), started_at)
       where order_id = new.id and status not in ('done', 'cancelled')
      returning printer_id
    loop
      perform public.release_printer(v_printer);
    end loop;
  end if;
  return new;
end;
$$;

create trigger trg_print_orders_sync_queue
  after update of status on public.print_orders
  for each row execute function public.sync_queue_from_order();
-- Đơn tại quầy được tạo thẳng ở 'queued', tài liệu thêm sau trong cùng giao dịch
create trigger trg_print_configs_enqueue
  after insert on public.print_configs
  for each row execute function public.sync_queue_from_order();

-- Máy gặp sự cố: lệnh đang in quay lại đầu hàng đợi, giữ printer_id để biết máy nào lỗi
create or replace function public.sync_queue_from_progress()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'interrupted' and old.status <> 'interrupted' then
    update public.queue_entries set status = 'waiting', awaiting_printer = true
     where id = new.queue_entry_id and status = 'printing';
  end if;
  return new;
end;
$$;

create trigger trg_print_progresses_sync_queue
  after update of status on public.print_progresses
  for each row execute function public.sync_queue_from_progress();

-- -----------------------------------------------------------------------------
-- 2. Nhân viên chọn máy: bắt đầu in, chuyển máy sau sự cố hoặc in tiếp trên máy cũ
-- -----------------------------------------------------------------------------
create or replace function public.require_operator()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff_or_admin() then
    raise exception 'Bạn không có quyền điều phối hàng đợi in.' using errcode = '42501';
  end if;
  return public.current_account_id();
end;
$$;

create or replace function public.start_queue_entry(p_entry_id uuid, p_printer_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.require_operator();
  v_entry public.queue_entries%rowtype;
  v_order public.print_orders%rowtype;
  v_config public.print_configs%rowtype;
  v_printer public.printers%rowtype;
  v_progress public.print_progresses%rowtype;
  v_from uuid;
  v_code text := 'PI-' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
begin
  select o.* into v_order from public.print_orders o
    join public.queue_entries e on e.order_id = o.id where e.id = p_entry_id for update of o;
  if not found then raise exception 'Không tìm thấy lệnh in.' using errcode = 'P0001'; end if;

  -- Khóa máy trước phiên in, cùng thứ tự với các hàm sự cố
  perform 1 from public.printers p
   where p.id = p_printer_id
      or p.id in (select g.printer_id from public.print_progresses g where g.queue_entry_id = p_entry_id and g.status in ('pending', 'printing', 'interrupted'))
   order by p.id for update;
  select * into v_entry from public.queue_entries where id = p_entry_id for update;
  if v_entry.status not in ('waiting', 'assigned') then
    raise exception 'Lệnh in này đã được người khác xử lý.' using errcode = 'P0001';
  end if;
  if v_order.is_paused then raise exception 'Đơn đang tạm dừng.' using errcode = 'P0001'; end if;
  if v_order.deposit_required > 0 and v_order.deposit_state <> 'confirmed' then
    raise exception 'Đơn chưa được xác nhận tiền cọc.' using errcode = 'P0001';
  end if;
  if not public.can_print(v_order.id) then
    raise exception 'Đơn còn tài liệu chưa được duyệt bản quyền.' using errcode = 'P0001';
  end if;
  select * into v_config from public.print_configs where id = v_entry.config_id;
  if not found then raise exception 'Lệnh in chưa có tài liệu nên không bắt đầu được.' using errcode = 'P0001'; end if;

  select * into v_printer from public.printers where id = p_printer_id;
  if not found or v_printer.status <> 'ready' then
    raise exception 'Máy in không ở trạng thái Sẵn sàng.' using errcode = 'P0001';
  end if;
  if v_config.color_mode = 'color' and not v_printer.supports_color then
    raise exception 'Máy này không in được màu.' using errcode = 'P0001';
  end if;
  if v_config.paper_size not in ('A5', 'A4') and not v_printer.supports_a3 then
    raise exception 'Máy này không in được khổ %.', v_config.paper_size using errcode = 'P0001';
  end if;

  select * into v_progress from public.print_progresses
   where order_id = v_order.id and config_id = v_config.id and status in ('pending', 'printing', 'interrupted');
  v_from := v_progress.printer_id;

  if v_order.status <> 'printing' then
    perform public.transition_print_order(v_order.order_code, 'advance_status', null, 'Bắt đầu in', null, 'staff', '{"status": "printing"}');
  end if;
  update public.queue_entries
     set status = 'printing', printer_id = p_printer_id, awaiting_printer = false, started_at = coalesce(started_at, now())
   where id = p_entry_id;

  if v_from is null then
    perform public.start_print_progress(v_code, v_order.id, v_config.id, p_entry_id, p_printer_id, v_actor);
  else
    if v_from <> p_printer_id then
      v_progress := public.transfer_print_progress(v_progress.id, v_progress.version, p_printer_id, v_code, v_actor, p_reason);
    else
      update public.incident_impacts set impact_action = 'resumed_same_printer', resumed_at = clock_timestamp()
       where progress_id = v_progress.id and resumed_at is null;
    end if;
    perform public.update_print_progress(v_progress.id, v_progress.version, v_progress.completed_qty, v_progress.wasted_qty, false, 'printing', null, v_actor);
  end if;

  insert into public.dispatch_logs (entry_id, action, from_printer_id, to_printer_id, remaining_qty, reason, actor_id)
  values (
    p_entry_id,
    case when v_from is null then 'assign' when v_from = p_printer_id then 'resume' else 'reassign' end,
    v_from,
    case when v_from is distinct from p_printer_id then p_printer_id end,
    case when v_from is null then v_config.copies else v_progress.planned_qty - v_progress.completed_qty end,
    coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Nhân viên chọn máy'),
    v_actor
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Ghi sản lượng và kết thúc từng bước
-- -----------------------------------------------------------------------------
create or replace function public.record_queue_output(p_entry_id uuid, p_completed integer, p_wasted integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.require_operator();
  g public.print_progresses%rowtype;
begin
  if p_completed is null or p_wasted is null or p_completed < 0 or p_wasted < 0 or p_completed + p_wasted = 0 then
    raise exception 'Số bản đạt và bản hỏng không hợp lệ.' using errcode = 'P0001';
  end if;
  select * into g from public.print_progresses where queue_entry_id = p_entry_id and status = 'printing';
  if not found then raise exception 'Lệnh in này không ở trạng thái đang in.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.printers where id = g.printer_id and status in ('ready', 'busy')) then
    raise exception 'Máy đang tạm dừng. Hãy mở lại máy rồi ghi số bản.' using errcode = 'P0001';
  end if;
  if g.completed_qty + p_completed > g.planned_qty then
    raise exception 'Số bản đạt vượt quá số còn phải in (% bản).', g.planned_qty - g.completed_qty using errcode = 'P0001';
  end if;
  perform public.update_print_progress(g.id, g.version, g.completed_qty + p_completed, g.wasted_qty + p_wasted, false, 'printing', null, v_actor);
end;
$$;

-- In xong → gia công (nếu có) → hoàn tất. Đơn hoàn tất khi mọi lệnh in đã xong.
create or replace function public.advance_queue_entry(p_entry_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.require_operator();
  v_order public.print_orders%rowtype;
  v_entry public.queue_entries%rowtype;
  v_config public.print_configs%rowtype;
  g public.print_progresses%rowtype;
  v_next text := 'done';
begin
  -- Khóa đơn để hai lệnh cuối cùng của một đơn xong cùng lúc vẫn chốt đơn đúng một lần
  select o.* into v_order from public.print_orders o
    join public.queue_entries e on e.order_id = o.id where e.id = p_entry_id for update of o;
  if not found then raise exception 'Không tìm thấy lệnh in.' using errcode = 'P0001'; end if;
  select * into v_entry from public.queue_entries where id = p_entry_id;

  if v_entry.status = 'printing' then
    select * into g from public.print_progresses where queue_entry_id = p_entry_id and status = 'printing';
    if not found or g.completed_qty < g.planned_qty then
      raise exception 'Lệnh in chưa đủ số bản.' using errcode = 'P0001';
    end if;
    select * into v_config from public.print_configs where id = v_entry.config_id;
    if v_config.binding_type <> 'none' or v_config.cover_type <> 'none'
       or coalesce(jsonb_array_length(nullif(v_config.finishing_options -> 'ids', 'null'::jsonb)), 0) > 0 then
      v_next := 'finishing';
    end if;
    update public.queue_entries
       set status = v_next, finished_at = case when v_next = 'done' then clock_timestamp() end
     where id = p_entry_id;
    -- Phiên in kết thúc khi in xong để giải phóng máy; bước gia công theo dõi ở queue_entries
    perform public.update_print_progress(g.id, g.version, g.completed_qty, g.wasted_qty, true, 'completed', null, v_actor);
  elsif v_entry.status = 'finishing' then
    update public.queue_entries set status = 'done', finished_at = clock_timestamp() where id = p_entry_id;
  else
    raise exception 'Lệnh in này đã được người khác xử lý.' using errcode = 'P0001';
  end if;

  if v_order.status = 'printing' and not exists (
    select 1 from public.queue_entries where order_id = v_order.id and status not in ('done', 'cancelled')
  ) then
    perform public.transition_print_order(v_order.order_code, 'advance_status', null, 'Đã in và gia công xong', null, 'staff', '{"status": "completed"}');
  end if;
  return v_next;
end;
$$;

revoke all on function public.enqueue_order(uuid) from public, anon, authenticated;
revoke all on function public.release_printer(uuid) from public, anon, authenticated;
revoke all on function public.sync_queue_from_order() from public, anon, authenticated;
revoke all on function public.sync_queue_from_progress() from public, anon, authenticated;
revoke all on function public.require_operator() from public, anon, authenticated;
revoke all on function public.start_queue_entry(uuid, uuid, text) from public, anon;
revoke all on function public.record_queue_output(uuid, integer, integer) from public, anon;
revoke all on function public.advance_queue_entry(uuid) from public, anon;
grant execute on function public.start_queue_entry(uuid, uuid, text) to authenticated;
grant execute on function public.record_queue_output(uuid, integer, integer) to authenticated;
grant execute on function public.advance_queue_entry(uuid) to authenticated;

-- Đơn đang chờ in từ trước khi có migration này
select public.enqueue_order(id) from public.print_orders where status = 'queued';
