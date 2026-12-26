-- Existing tickets all stopped production, including legacy medium-severity reports.
alter table public.print_incidents add column stops_printer boolean not null default true;
drop trigger trg_print_incidents_stop_paused_printer on public.print_incidents;
create trigger trg_print_incidents_stop_paused_printer
  after insert on public.print_incidents for each row
  when (new.stops_printer and new.status in ('open', 'handling'))
  execute function public.stop_paused_printer_on_incident();

create or replace function public.has_open_incident(p_printer_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.print_incidents
    where printer_id = p_printer_id and stops_printer and status in ('open', 'handling'))
$$;

-- #95–96: pick from the sessions actually interrupted, never a stale UI snapshot.
create function public.report_queue_incident(
  p_incident_code text, p_printer_id uuid, p_description text,
  p_severity text, p_handling_plan text, p_failover boolean
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := public.require_operator();
  source public.printers%rowtype;
  ticket public.print_incidents%rowtype;
  job record;
  target record;
  moved text[] := '{}';
  interrupted integer := 0;
begin
  -- Take the same order → printer locks as start_queue_entry and advance_queue_entry.
  perform 1 from public.print_orders o where o.id in (
    select g.order_id from public.print_progresses g
    where g.printer_id = p_printer_id and g.status in ('pending','printing')
  ) order by o.id for update;
  select * into source from public.printers where id = p_printer_id and is_active for update;
  if not found or source.status = 'incident' then
    raise exception 'Máy không khả dụng hoặc đã gặp sự cố.';
  end if;
  if p_severity is null or p_severity not in ('minor','moderate','critical') then
    raise exception 'Mức độ sự cố không hợp lệ.';
  end if;
  if p_severity <> 'critical' then
    if exists (select 1 from public.print_incidents where printer_id = source.id and status in ('open','handling')) then
      raise exception 'Máy này đang có phiếu sự cố chưa đóng.';
    end if;
    insert into public.print_incidents (
      incident_code, printer_id, printer_status_before_incident, severity,
      description, reported_by, handling_plan, stops_printer
    ) values (
      p_incident_code, source.id, source.status, case p_severity when 'minor' then 'low' else 'medium' end,
      btrim(p_description), actor, p_handling_plan, false
    );
    return jsonb_build_object('interrupted', 0, 'moved', moved);
  end if;

  -- Preserve the earlier warning in history when it escalates to a stop.
  update public.print_incidents set status = 'resolved', handler_id = actor, resolved_at = clock_timestamp(),
    resolution = 'Chuyển sang phiếu dừng máy ' || p_incident_code
    where printer_id = source.id and not stops_printer and status in ('open','handling');
  ticket := public.create_print_incident(p_incident_code, source.id, p_description, actor, 'critical', p_handling_plan);
  for job in
    select g.queue_entry_id, g.completed_qty, g.planned_qty, c.color_mode, c.paper_size, o.order_code, o.is_paused
    from public.incident_impacts i
    join public.print_progresses g on g.id = i.progress_id
    join public.print_configs c on c.id = g.config_id
    join public.print_orders o on o.id = g.order_id
    where i.incident_id = ticket.id and g.queue_entry_id is not null
  loop
    interrupted := interrupted + 1;
    continue when p_failover is not true or job.is_paused or job.completed_qty >= job.planned_qty;
    select p.id, p.code into target from public.printers p
    where p.is_active and p.status = 'ready'
      and (job.color_mode <> 'color' or p.supports_color)
      and (job.paper_size in ('A4','A5') or p.supports_a3)
    order by (p.supports_color::int + p.supports_a3::int), p.code
    limit 1 for update skip locked;
    if found then
      begin
        perform public.start_queue_entry(job.queue_entry_id, target.id, 'Máy lỗi ' || source.code || ': ' || p_description);
        moved := array_append(moved, job.order_code || ' → ' || target.code);
      exception when raise_exception or check_violation or serialization_failure then
        -- Keep the incident and leave this entry waiting for manual dispatch.
        continue;
      end;
    end if;
  end loop;
  return jsonb_build_object('interrupted', interrupted, 'moved', moved);
end;
$$;
revoke all on function public.report_queue_incident(text, uuid, text, text, text, boolean) from public, anon;
grant execute on function public.report_queue_incident(text, uuid, text, text, text, boolean) to authenticated;
