-- #94: reject stale submissions even after a transfer resets the session version.
drop function public.record_queue_output(uuid, integer, integer);
create or replace function public.record_queue_output(p_entry_id uuid, p_completed integer, p_wasted integer, p_progress_id uuid, p_expected_version integer)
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
  if g.id is distinct from p_progress_id or g.version is distinct from p_expected_version then
    raise exception 'Phiên in đã thay đổi. Hãy tải lại hàng đợi.' using errcode = '40001';
  end if;
  if not exists (select 1 from public.printers where id = g.printer_id and status in ('ready', 'busy')) then
    raise exception 'Máy đang tạm dừng. Hãy mở lại máy rồi ghi số bản.' using errcode = 'P0001';
  end if;
  if g.completed_qty + p_completed > g.planned_qty then
    raise exception 'Số bản đạt vượt quá số còn phải in (% bản).', g.planned_qty - g.completed_qty using errcode = 'P0001';
  end if;
  perform public.update_print_progress(g.id, g.version, g.completed_qty + p_completed, g.wasted_qty + p_wasted, false, 'printing', null, v_actor);
end;
$$;

revoke all on function public.record_queue_output(uuid, integer, integer, uuid, integer) from public, anon;
grant execute on function public.record_queue_output(uuid, integer, integer, uuid, integer) to authenticated;
