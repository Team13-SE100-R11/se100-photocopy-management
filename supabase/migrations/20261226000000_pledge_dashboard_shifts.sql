-- =============================================================================
-- #121 – Lưu thời điểm khách cam kết bản quyền
-- #201 – Số liệu trang Tổng quan
-- #202 – Chốt ca, đối chiếu và chốt kỳ báo cáo
-- Các hàm trả jsonb với khóa camelCase khớp DTO ở frontend/src/modules/reports.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Cam kết bản quyền (#121)
-- -----------------------------------------------------------------------------
alter table public.print_orders add column copyright_pledged_at timestamptz;
comment on column public.print_orders.copyright_pledged_at is
  'Thời điểm khách cam kết bản quyền khi gửi đơn online; đơn tại quầy có thể trống';

-- Tạo đơn và ghi cam kết trong cùng một giao dịch
create or replace function public.create_print_order_pledged(p_payload jsonb, p_pledged boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order jsonb;
  v_version integer;
begin
  if coalesce(p_payload->>'channel', 'online') = 'online' and p_pledged is distinct from true then
    raise exception 'Vui lòng cam kết về bản quyền tài liệu trước khi gửi đơn' using errcode = 'check_violation';
  end if;
  v_order := public.create_print_order_atomic(p_payload);
  if p_pledged then
    update public.print_orders set copyright_pledged_at = now()
     where id = (v_order->>'id')::uuid
     returning version into v_version;
    v_order := v_order || jsonb_build_object('version', v_version);
  end if;
  return v_order;
end;
$$;

revoke all on function public.create_print_order_pledged(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.create_print_order_pledged(jsonb, boolean) to service_role;
-- Đơn chỉ được tạo qua API server, nên không ai gọi thẳng hàm cũ để bỏ qua bước cam kết
revoke execute on function public.create_print_order_atomic(jsonb) from authenticated;

-- -----------------------------------------------------------------------------
-- 2. Tổng quan trong ngày (#201), chỉ Admin
-- -----------------------------------------------------------------------------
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
    select o.customer_id, o.total_amount - coalesce(p.amount, 0) as amount, coalesce(p.amount, 0) > 0 as partial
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
      'debtOverdueOrders', (select count(*) from debt d where d.partial)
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

-- -----------------------------------------------------------------------------
-- 3. Phiếu chốt ca (#202). Một két tiền dùng chung: ca mới bắt đầu ngay sau lần chốt trước.
-- -----------------------------------------------------------------------------
create table public.shift_closings (
  id uuid primary key default gen_random_uuid(),
  closing_code varchar(30) not null unique,
  opened_at timestamptz not null,
  closed_at timestamptz not null default now(),
  closed_by uuid not null references public.accounts(id) on delete restrict,
  opening_float numeric(12, 0) not null check (opening_float >= 0),
  expected_cash numeric(12, 0) not null,
  counted_cash numeric(12, 0) not null check (counted_cash >= 0),
  transfer_total numeric(12, 0) not null check (transfer_total >= 0),
  -- {"500000": 2, "1000": 5}: số tờ theo mệnh giá
  denominations jsonb not null,
  cash_note text,
  -- [{supplyId, code, name, unit, system, counted}]: chụp lại tồn theo sổ lúc đếm
  stock_counts jsonb not null default '[]',
  stock_note text,
  status varchar(20) not null check (status in ('matched', 'pending', 'resolved')),
  resolution text,
  resolved_by uuid references public.accounts(id) on delete restrict,
  resolved_at timestamptz,
  check (closed_at > opened_at),
  check ((status = 'matched') = (counted_cash = expected_cash)),
  check (counted_cash = expected_cash or length(btrim(coalesce(cash_note, ''))) >= 5),
  check (status <> 'resolved' or (resolved_by is not null and resolved_at is not null and length(btrim(coalesce(resolution, ''))) >= 5))
);
create index shift_closings_closed_idx on public.shift_closings (closed_at desc);

alter table public.shift_closings enable row level security;
-- Chỉ đọc trực tiếp; ghi qua các hàm bên dưới
create policy shift_closings_admin_select on public.shift_closings
  for select to authenticated using (public.current_role_code() = 'admin');
create policy shift_closings_own_select on public.shift_closings
  for select to authenticated using (closed_by = public.current_account_id());

create or replace function public.shift_opened_at()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select max(s.closed_at) from public.shift_closings s),
    date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'
  )
$$;

-- Tiền thu và hoàn trong khoảng (p_from, p_to]. Khoản hoàn có mã giao dịch là hoàn qua chuyển khoản.
create or replace function public.shift_transactions(p_from timestamptz, p_to timestamptz)
returns table (order_id uuid, method text, amount numeric, is_refund boolean, txn_id text, at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.order_id, p.method::text, p.amount, false, p.external_txn_id::text, p.received_at
  from public.payments p
  where p.status = 'confirmed' and p.received_at > p_from and p.received_at <= p_to
  union all
  select r.order_id,
         case when r.refund_txn_id is null and p.method = 'cash' then 'cash' else 'bank_transfer' end,
         r.amount, true, r.refund_txn_id::text, r.paid_at
  from public.refund_requests r
  left join public.payments p on p.id = r.payment_id
  where r.status = 'paid' and r.paid_at > p_from and r.paid_at <= p_to
$$;

create or replace function public.current_shift_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := public.shift_opened_at();
begin
  if not coalesce(public.is_staff_or_admin(), false) then
    raise exception 'Bạn không có quyền chốt ca' using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object(
    'openedAt', v_from,
    'date', to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY'),
    'window', to_char(v_from at time zone 'Asia/Ho_Chi_Minh',
                case when (v_from at time zone 'Asia/Ho_Chi_Minh')::date = (now() at time zone 'Asia/Ho_Chi_Minh')::date then 'HH24:MI' else 'DD/MM HH24:MI' end)
              || ' – ' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI'),
    'staff', coalesce((select e.full_name from public.employees e where e.account_id = public.current_account_id()), 'Nhân viên'),
    'openingFloat', coalesce((select s.opening_float from public.shift_closings s order by s.closed_at desc limit 1), 500000),
    'payments', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'code', o.order_code, 'customer', c.customer_name,
        'channel', case when o.channel = 'counter' then 'counter' else 'remote' end,
        'method', case when t.method = 'cash' then 'cash' else 'transfer' end,
        'amount', t.amount, 'refund', t.is_refund, 'txnId', t.txn_id,
        'time', to_char(t.at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI')
      ) order by t.at), '[]')
      from public.shift_transactions(v_from, now()) t
      join public.print_orders o on o.id = t.order_id
      join public.customers c on c.id = o.customer_id
    ),
    'stock', (
      select coalesce(jsonb_agg(jsonb_build_object('code', s.supply_code, 'name', s.name, 'unit', s.unit, 'system', s.current_qty) order by s.supply_code), '[]')
      from public.supplies s where s.is_active and s.category in ('paper', 'toner')
    )
  );
end;
$$;

-- Tiền phải có do database tính lại; p_expected_cash chỉ để phát hiện giao dịch mới phát sinh khi đang đếm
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
         coalesce(sum(t.amount) filter (where t.method <> 'cash' and not t.is_refund), 0)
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

create or replace function public.resolve_shift(p_code text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.current_role_code() is distinct from 'admin' then
    raise exception 'Chỉ Admin xử lý được chênh lệch ca' using errcode = 'insufficient_privilege';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Kết luận xử lý cần ít nhất 5 ký tự' using errcode = 'check_violation';
  end if;
  update public.shift_closings
     set status = 'resolved', resolution = btrim(p_reason), resolved_by = public.current_account_id(), resolved_at = now()
   where closing_code = p_code and status = 'pending';
  if not found then
    raise exception 'Ca này không còn chênh lệch cần xử lý' using errcode = 'check_violation';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Đối chiếu kho theo tháng: so với lần đếm gần nhất trong kỳ
-- -----------------------------------------------------------------------------
create or replace function public.stock_reconcile_rows(p_from timestamptz, p_to timestamptz)
returns table (
  supply_id uuid, code text, name text, unit text, unit_cost numeric,
  opening numeric, received numeric, used numeric, waste numeric, adjusted numeric,
  closing_code text, system numeric, counted numeric, reason text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.supply_code::text, s.name::text, s.unit::text, round(s.unit_cost / s.receive_factor),
         s.current_qty - m.since_start,
         m.received, m.used, m.waste, m.adjusted,
         c.closing_code::text, c.system, c.counted,
         (select a.note from public.stock_movements a
           where a.idempotency_key = 'shift-count:' || c.closing_code || ':' || s.id::text)
  from public.supplies s
  left join lateral (
    select k.closing_code, k.closed_at, (x->>'system')::numeric as system, (x->>'counted')::numeric as counted
    from public.shift_closings k, jsonb_array_elements(k.stock_counts) x
    where k.closed_at >= p_from and k.closed_at < p_to and x->>'supplyId' = s.id::text
    order by k.closed_at desc
    limit 1
  ) c on true
  cross join lateral (
    select coalesce(sum(v.quantity_delta), 0) as since_start,
           coalesce(sum(v.quantity_delta) filter (where v.in_scope and v.movement_type = 'receipt_in'), 0) as received,
           coalesce(-sum(v.quantity_delta) filter (where v.in_scope and v.movement_type = 'print_out'), 0) as used,
           coalesce(-sum(v.quantity_delta) filter (where v.in_scope and v.movement_type in ('waste_out', 'incident_out')), 0) as waste,
           coalesce(sum(v.quantity_delta) filter (where v.in_scope and v.movement_type = 'manual_adjust'), 0) as adjusted
    from (
      select q.quantity_delta, q.movement_type, q.created_at < p_to and q.created_at <= coalesce(c.closed_at, 'infinity') as in_scope
      from public.stock_movements q
      where q.supply_id = s.id and q.created_at >= p_from
    ) v
  ) m
  where s.is_active or c.closing_code is not null
$$;

create or replace function public.adjust_counted_stock(p_closing_code text, p_supply_code text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_supply public.supplies%rowtype;
  v_delta numeric(12, 2);
  v_after numeric(12, 2);
  v_key text;
begin
  if public.current_role_code() is distinct from 'admin' then
    raise exception 'Chỉ Admin điều chỉnh được tồn kho' using errcode = 'insufficient_privilege';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Lý do điều chỉnh cần ít nhất 5 ký tự' using errcode = 'check_violation';
  end if;
  select * into v_supply from public.supplies s where s.supply_code = p_supply_code for update;
  select (x->>'counted')::numeric - (x->>'system')::numeric into v_delta
    from public.shift_closings k, jsonb_array_elements(k.stock_counts) x
   where k.closing_code = p_closing_code and x->>'supplyId' = v_supply.id::text;
  if v_delta is null or v_delta = 0 then
    raise exception 'Vật tư này không có chênh lệch cần điều chỉnh' using errcode = 'check_violation';
  end if;
  v_key := 'shift-count:' || p_closing_code || ':' || v_supply.id::text;
  if exists (select 1 from public.stock_movements a where a.idempotency_key = v_key) then
    raise exception 'Vật tư này đã được điều chỉnh' using errcode = 'check_violation';
  end if;
  v_after := v_supply.current_qty + v_delta;
  if v_after < 0 then
    raise exception 'Tồn hiện tại không đủ để điều chỉnh giảm. Hãy đếm lại' using errcode = 'check_violation';
  end if;
  update public.supplies set current_qty = v_after where id = v_supply.id;
  insert into public.stock_movements (
    movement_code, supply_id, movement_type, quantity_delta, qty_before, qty_after, actor_id, idempotency_key, note
  ) values (
    'DC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
    v_supply.id, 'manual_adjust', v_delta, v_supply.current_qty, v_after, public.current_account_id(), v_key, btrim(p_reason)
  );
  perform public.sync_supply_alert(v_supply.id);
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Đối chiếu và chốt kỳ theo tháng, chỉ Admin
-- -----------------------------------------------------------------------------
create or replace function public.reconcile_state(p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_first date := date_trunc('month', p_month)::date;
  v_last date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_from timestamptz := v_first::timestamp at time zone 'Asia/Ho_Chi_Minh';
  v_to timestamptz := (v_last + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh';
  v_snapshot public.report_snapshots%rowtype;
  v_revenue jsonb;
begin
  if public.current_role_code() is distinct from 'admin' then
    raise exception 'Chỉ Admin xem được đối chiếu kỳ' using errcode = 'insufficient_privilege';
  end if;
  if p_month is null then
    raise exception 'Kỳ báo cáo không hợp lệ' using errcode = 'check_violation';
  end if;

  select * into v_snapshot from public.report_snapshots r
   where r.report_type = 'revenue' and r.period_from = v_first and r.period_to = v_last and r.adjusts_snapshot_id is null;
  if found then
    -- Kỳ đã chốt: đọc số liệu đã lưu, không tính lại
    select jsonb_object_agg(i.metric_code, i.value) into v_revenue from public.report_items i where i.snapshot_id = v_snapshot.id;
  else
    select jsonb_build_object(
      'counterRevenue', coalesce(sum(p.amount) filter (where o.channel = 'counter'), 0),
      'remoteRevenue', coalesce(sum(p.amount) filter (where o.channel = 'online'), 0),
      'counterOrders', count(distinct o.id) filter (where o.channel = 'counter'),
      'remoteOrders', count(distinct o.id) filter (where o.channel = 'online'),
      'cash', coalesce(sum(p.amount) filter (where p.method = 'cash'), 0),
      'transfer', coalesce(sum(p.amount) filter (where p.method = 'bank_transfer'), 0),
      'refunds', (select coalesce(sum(r.amount), 0) from public.refund_requests r where r.status = 'paid' and r.paid_at >= v_from and r.paid_at < v_to)
    ) into v_revenue
    from public.payments p join public.print_orders o on o.id = p.order_id
    where p.status = 'confirmed' and p.received_at >= v_from and p.received_at < v_to;
  end if;

  return jsonb_build_object(
    'label', 'Tháng ' || to_char(v_first, 'MM/YYYY'),
    'ended', now() >= v_to,
    'closedAt', case when v_snapshot.id is not null then to_char(v_snapshot.closed_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM/YYYY') end,
    'revenue', v_revenue,
    'shifts', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'code', k.closing_code,
        'date', to_char(k.closed_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY'),
        'window', to_char(k.opened_at at time zone 'Asia/Ho_Chi_Minh',
                    case when (k.opened_at at time zone 'Asia/Ho_Chi_Minh')::date = (k.closed_at at time zone 'Asia/Ho_Chi_Minh')::date then 'HH24:MI' else 'DD/MM HH24:MI' end)
                  || ' – ' || to_char(k.closed_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI'),
        'staff', coalesce(e.full_name, 'Nhân viên'),
        'expectedCash', k.expected_cash, 'countedCash', k.counted_cash, 'transferTotal', k.transfer_total,
        'note', k.cash_note, 'resolution', k.resolution, 'status', k.status
      ) order by k.closed_at desc), '[]')
      from public.shift_closings k left join public.employees e on e.account_id = k.closed_by
      where k.closed_at >= v_from and k.closed_at < v_to
    ),
    'stock', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'code', t.code, 'name', t.name, 'unit', t.unit, 'unitCost', t.unit_cost,
        'opening', t.opening, 'received', t.received, 'used', t.used, 'waste', t.waste, 'adjusted', t.adjusted,
        'theoretical', coalesce(t.system, t.opening + t.received - t.used - t.waste + t.adjusted),
        'counted', t.counted, 'closingCode', t.closing_code, 'reason', t.reason
      ) order by t.code), '[]')
      from public.stock_reconcile_rows(v_from, v_to) t
    )
  );
end;
$$;

create or replace function public.close_report_period(p_month date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state jsonb;
  v_id uuid;
begin
  -- Khóa chung với chốt ca để không có ca mới chen vào lúc chốt kỳ
  perform pg_advisory_xact_lock(hashtext('shift_closings'));
  v_state := public.reconcile_state(p_month);
  if v_state->>'closedAt' is not null then
    raise exception 'Kỳ này đã chốt' using errcode = 'check_violation';
  end if;
  if not (v_state->>'ended')::boolean then
    raise exception 'Chỉ chốt được kỳ khi đã hết tháng' using errcode = 'check_violation';
  end if;
  if exists (select 1 from jsonb_array_elements(v_state->'shifts') s where s->>'status' = 'pending')
     or exists (
       select 1 from jsonb_array_elements(v_state->'stock') s
       where (s->>'counted')::numeric <> (s->>'theoretical')::numeric and s->>'reason' is null
     ) then
    raise exception 'Còn chênh lệch chưa xử lý, chưa chốt kỳ được' using errcode = 'check_violation';
  end if;

  insert into public.report_snapshots (report_type, period_from, period_to, closed_by)
  values ('revenue', date_trunc('month', p_month)::date, (date_trunc('month', p_month) + interval '1 month - 1 day')::date, public.current_account_id())
  returning id into v_id;
  insert into public.report_items (snapshot_id, metric_code, value, unit)
  select v_id, r.key, r.value::numeric, case when r.key like '%Orders' then 'order' else 'vnd' end
  from jsonb_each_text(v_state->'revenue') r;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Quyền gọi hàm: hàm phụ chỉ dùng nội bộ; hàm chính tự kiểm tra vai trò
-- -----------------------------------------------------------------------------
revoke all on function public.shift_opened_at() from public, anon, authenticated;
revoke all on function public.shift_transactions(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.stock_reconcile_rows(timestamptz, timestamptz) from public, anon, authenticated;

revoke all on function public.dashboard_summary() from public, anon;
revoke all on function public.current_shift_state() from public, anon;
revoke all on function public.close_shift(timestamptz, numeric, numeric, jsonb, text, jsonb, text) from public, anon;
revoke all on function public.resolve_shift(text, text) from public, anon;
revoke all on function public.adjust_counted_stock(text, text, text) from public, anon;
revoke all on function public.reconcile_state(date) from public, anon;
revoke all on function public.close_report_period(date) from public, anon;

grant execute on function public.dashboard_summary() to authenticated;
grant execute on function public.current_shift_state() to authenticated;
grant execute on function public.close_shift(timestamptz, numeric, numeric, jsonb, text, jsonb, text) to authenticated;
grant execute on function public.resolve_shift(text, text) to authenticated;
grant execute on function public.adjust_counted_stock(text, text, text) to authenticated;
grant execute on function public.reconcile_state(date) to authenticated;
grant execute on function public.close_report_period(date) to authenticated;
