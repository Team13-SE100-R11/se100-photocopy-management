-- =============================================================================
-- #223 – Số liệu Tổng quan và Chốt ca
-- Phụ thuộc: 20261226000000_pledge_dashboard_shifts.sql
-- Quyền gọi hàm giữ nguyên vì chỉ thay nội dung hàm.
-- =============================================================================

-- 1. Tổng quan: đếm đơn quá giờ hẹn lấy mà chưa thu đủ, thay cho đơn đã trả một phần
create or replace function public.dashboard_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_result jsonb;
begin
  if public.current_role_code() is distinct from 'admin' then
    raise exception 'Chỉ Admin xem được trang Tổng quan' using errcode = 'insufficient_privilege';
  end if;

  with paid as (
    select p.order_id, sum(p.amount) as amount
    from public.payments p where p.status = 'confirmed' group by p.order_id
  ), debt as (
    select o.customer_id, o.total_amount - coalesce(p.amount, 0) as amount, coalesce(o.due_at < now(), false) as overdue
    from public.print_orders o left join paid p on p.order_id = o.id
    where o.status in ('confirmed', 'queued', 'printing', 'completed', 'delivered')
      and o.total_amount > coalesce(p.amount, 0)
  ), today_orders as (
    select o.status from public.print_orders o
    where o.status <> 'cancelled' and (o.created_at at time zone 'Asia/Ho_Chi_Minh')::date = v_today
  )
  select jsonb_build_object(
    'today', to_char(v_today, 'DD/MM/YYYY'),
    'kpi', jsonb_build_object(
      'revenueToday', coalesce((select r.net_revenue from public.v_daily_revenue r where r.day = v_today), 0),
      'revenueYesterday', coalesce((select r.net_revenue from public.v_daily_revenue r where r.day = v_today - 1), 0),
      'ordersTotal', (select count(*) from today_orders),
      'ordersDone', (select count(*) from today_orders where status in ('completed', 'delivered')),
      'ordersInProgress', (select count(*) from public.print_orders o where o.status in ('confirmed', 'queued', 'printing')),
      'printersActive', (select count(*) from public.printers m where m.status in ('ready', 'busy')),
      'printersTotal', (select count(*) from public.printers),
      'printerAlerts', (select count(*) from public.printers m where m.status = 'incident'),
      'printerAlertText', coalesce((select string_agg(m.name, ', ' order by m.code) from public.printers m where m.status = 'incident'), ''),
      'debtPending', (select coalesce(sum(d.amount), 0) from debt d),
      'debtCustomers', (select count(distinct d.customer_id) from debt d),
      'debtOverdueOrders', (select count(*) from debt d where d.overdue)
    ),
    'days', (
      select jsonb_agg(jsonb_build_object(
        'label', to_char(g.day, 'DD/MM'),
        'counter', coalesce((select v.order_count from public.v_daily_orders v where v.day = g.day and v.channel = 'counter'), 0),
        'remote', coalesce((select v.order_count from public.v_daily_orders v where v.day = g.day and v.channel = 'online'), 0),
        'revenueMillion', round(coalesce((select r.net_revenue from public.v_daily_revenue r where r.day = g.day), 0) / 1000000.0, 3)
      ) order by g.day)
      from (select v_today - i as day from generate_series(0, 6) i) g
    ),
    'printers', (
      select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'status', m.status) order by m.code), '[]')
      from public.printers m
    ),
    'recent', (
      select coalesce(jsonb_agg(t.item order by t.created_at desc), '[]')
      from (
        select o.created_at, jsonb_build_object(
          'code', o.order_code,
          'customer', c.customer_name,
          'source', case when o.channel = 'counter' then 'counter' else 'remote' end,
          'document', coalesce((select string_agg(f.original_name, ', ' order by f.created_at, f.id) from public.print_files f where f.order_id = o.id), 'Chưa có tệp'),
          'status', o.status,
          'paid', coalesce(p.amount, 0),
          'total', o.total_amount
        ) as item
        from public.print_orders o
        join public.customers c on c.id = o.customer_id
        left join paid p on p.order_id = o.id
        where o.status <> 'cancelled'
        order by o.created_at desc
        limit 8
      ) t
    )
  ) into v_result;
  return v_result;
end;
$$;

-- 2. Chốt ca: chuyển khoản trừ khoản đã hoàn, khớp số dư ngân hàng; ca chỉ có hoàn tiền thì ra số âm
alter table public.shift_closings drop constraint shift_closings_transfer_total_check;
comment on column public.shift_closings.transfer_total is 'Chuyển khoản trong ca: thu trừ hoàn, có thể âm';

create or replace function public.close_shift(
  p_opened_at timestamptz,
  p_opening_float numeric,
  p_expected_cash numeric,
  p_denominations jsonb,
  p_cash_note text,
  p_stock jsonb,
  p_stock_note text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.current_account_id();
  v_now timestamptz;
  v_from timestamptz;
  v_expected numeric(12, 0);
  v_transfer numeric(12, 0);
  v_counted numeric(12, 0);
  v_stock jsonb;
  v_day text;
  v_row public.shift_closings%rowtype;
  v_cash_note text := nullif(btrim(coalesce(p_cash_note, '')), '');
  v_stock_note text := nullif(btrim(coalesce(p_stock_note, '')), '');
begin
  if v_actor is null or not coalesce(public.is_staff_or_admin(), false) then
    raise exception 'Bạn không có quyền chốt ca' using errcode = 'insufficient_privilege';
  end if;
  perform pg_advisory_xact_lock(hashtext('shift_closings'));
  v_now := clock_timestamp();
  v_from := public.shift_opened_at();
  if p_opened_at is distinct from v_from then
    raise exception 'Ca này vừa được chốt ở máy khác. Hãy tải lại trang' using errcode = 'check_violation';
  end if;
  if p_opening_float is null or p_opening_float < 0 then
    raise exception 'Tiền lẻ đầu ca không hợp lệ' using errcode = 'check_violation';
  end if;

  select p_opening_float + coalesce(sum(case when t.method = 'cash' then case when t.is_refund then -t.amount else t.amount end end), 0),
         coalesce(sum(case when t.is_refund then -t.amount else t.amount end) filter (where t.method <> 'cash'), 0)
    into v_expected, v_transfer
    from public.shift_transactions(v_from, v_now) t;
  if p_expected_cash is distinct from v_expected then
    raise exception 'Vừa có giao dịch mới trong ca. Hãy tải lại trang rồi đếm lại' using errcode = 'check_violation';
  end if;

  if jsonb_typeof(p_denominations) is distinct from 'object' or exists (
    select 1 from jsonb_each_text(p_denominations) d
    where d.key not in ('500000','200000','100000','50000','20000','10000','5000','2000','1000') or d.value !~ '^[0-9]{1,6}$'
  ) then
    raise exception 'Số tờ theo mệnh giá không hợp lệ' using errcode = 'check_violation';
  end if;
  select coalesce(sum(d.key::numeric * d.value::numeric), 0) into v_counted from jsonb_each_text(p_denominations) d;
  if v_counted <> v_expected and length(coalesce(v_cash_note, '')) < 5 then
    raise exception 'Tiền mặt lệch, cần ghi rõ lý do' using errcode = 'check_violation';
  end if;

  if jsonb_typeof(p_stock) is distinct from 'array' or exists (
    select 1 from jsonb_array_elements(p_stock) x where coalesce(x->>'counted', '') !~ '^[0-9]{1,8}(\.[0-9]{1,2})?$'
  ) then
    raise exception 'Số đếm vật tư không hợp lệ' using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from public.supplies s
    where s.is_active and s.category in ('paper', 'toner')
      and not exists (select 1 from jsonb_array_elements(p_stock) x where x->>'code' = s.supply_code)
  ) then
    raise exception 'Chưa nhập số đếm của tất cả vật tư' using errcode = 'check_violation';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'supplyId', s.id, 'code', s.supply_code, 'name', s.name, 'unit', s.unit,
           'system', s.current_qty, 'counted', c.counted) order by s.supply_code), '[]')
    into v_stock
    from public.supplies s
    join (
      select x->>'code' as code, max((x->>'counted')::numeric) as counted
      from jsonb_array_elements(p_stock) x group by 1
    ) c on c.code = s.supply_code
   where s.is_active and s.category in ('paper', 'toner');
  if v_stock_note is null and exists (
    select 1 from jsonb_array_elements(v_stock) x where (x->>'system')::numeric <> (x->>'counted')::numeric
  ) then
    raise exception 'Kho lệch, cần ghi rõ lý do' using errcode = 'check_violation';
  end if;

  v_day := to_char(v_now at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD');
  insert into public.shift_closings (
    closing_code, opened_at, closed_at, closed_by, opening_float, expected_cash, counted_cash,
    transfer_total, denominations, cash_note, stock_counts, stock_note, status
  )
  select 'CA-' || v_day || '-' || lpad((count(*) + 1)::text, 2, '0'),
         v_from, v_now, v_actor, p_opening_float, v_expected, v_counted,
         v_transfer, p_denominations, v_cash_note, v_stock, v_stock_note,
         case when v_counted = v_expected then 'matched' else 'pending' end
    from public.shift_closings s where s.closing_code like 'CA-' || v_day || '-%'
  returning * into v_row;

  return jsonb_build_object('code', v_row.closing_code, 'expectedCash', v_row.expected_cash, 'countedCash', v_row.counted_cash);
end;
$$;
