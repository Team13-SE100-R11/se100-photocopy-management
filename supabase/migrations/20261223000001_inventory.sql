-- =============================================================================
-- #106–#110 – Phân hệ Inventory: nhà cung cấp, danh mục vật tư, phiếu nhập kho,
-- biến động tồn kho, cảnh báo tồn thấp và RPC nguyên tử (docs/data/inventory.md).
-- Phụ thuộc: 20261117000000_shared_tables.sql,
--            20261221000000_assigned_accounts_delivery_production.sql,
--            20261223000000_orders.sql.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Bảng suppliers (#107)
-- -----------------------------------------------------------------------------
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  supplier_code varchar(30) not null unique,
  name varchar(150) not null check (length(btrim(name)) > 0),
  contact_name varchar(120) null,
  phone varchar(20) not null check (phone ~ '^(0|\+84)[0-9]{8,10}$'),
  email varchar(255) null,
  address text null,
  tax_code varchar(30) null,
  note text null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_suppliers_updated_at
  before update on public.suppliers
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. Bảng supplies (#107, mở rộng cột quy đổi/hiển thị khớp UI #111)
-- -----------------------------------------------------------------------------
create table public.supplies (
  id uuid primary key default gen_random_uuid(),
  supply_code varchar(30) not null unique,
  name varchar(150) not null check (length(btrim(name)) > 0),
  category varchar(30) not null check (category in ('paper', 'toner', 'binding', 'cover', 'other')),
  paper_size varchar(20) null check (
    paper_size is null or paper_size in ('A5', 'A4', 'A3', 'A2', 'A1', 'A0', 'custom')
  ),
  spec varchar(150) null,
  unit varchar(20) not null check (unit in ('ream', 'sheet', 'cartridge', 'box', 'roll', 'piece')),
  conversion_pages_per_unit integer null check (
    conversion_pages_per_unit is null or conversion_pages_per_unit > 0
  ),
  receive_unit_label varchar(60) not null default 'Đơn vị',
  receive_factor numeric(12, 2) not null default 1 check (receive_factor > 0),
  current_qty numeric(12, 2) not null default 0 check (current_qty >= 0),
  min_threshold numeric(12, 2) not null default 0 check (min_threshold >= 0),
  max_threshold numeric(12, 2) not null default 0 check (max_threshold >= 0),
  alert_enabled boolean not null default true,
  default_supplier_id uuid null references public.suppliers(id) on delete restrict,
  unit_cost numeric(12, 0) not null default 0 check (unit_cost >= 0),
  is_active boolean not null default true,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_supplies_paper_size_required check (
    category <> 'paper' or paper_size is not null
  )
);

create index idx_supplies_category_active on public.supplies (category, is_active);
create index idx_supplies_low_stock on public.supplies (is_active, current_qty, min_threshold);

create trigger trg_supplies_updated_at
  before update on public.supplies
  for each row execute function public.set_updated_at();

create or replace function public.bump_supply_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.version = old.version then
    new.version := old.version + 1;
  end if;
  return new;
end;
$$;

create trigger trg_supplies_bump_version
  before update on public.supplies
  for each row execute function public.bump_supply_version();

-- -----------------------------------------------------------------------------
-- 3. Bảng stock_receipts & stock_receipt_items (#108)
-- -----------------------------------------------------------------------------
create table public.stock_receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_code varchar(30) not null unique,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  received_by uuid not null references public.accounts(id) on delete restrict,
  received_at timestamptz not null default now(),
  status varchar(20) not null default 'draft' check (status in ('draft', 'confirmed', 'cancelled')),
  total_amount numeric(14, 0) not null default 0 check (total_amount >= 0),
  invoice_number varchar(60) null,
  note text null,
  confirmed_by uuid null references public.accounts(id) on delete restrict,
  confirmed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_stock_receipts_confirmed_fields check (
    status <> 'confirmed' or (confirmed_by is not null and confirmed_at is not null)
  ),
  constraint chk_stock_receipts_confirmed_after_received check (
    confirmed_at is null or confirmed_at >= received_at
  )
);

create index idx_stock_receipts_supplier_date on public.stock_receipts (supplier_id, received_at desc);
create index idx_stock_receipts_status on public.stock_receipts (status, received_at desc);

create trigger trg_stock_receipts_updated_at
  before update on public.stock_receipts
  for each row execute function public.set_updated_at();

create table public.stock_receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.stock_receipts(id) on delete restrict,
  supply_id uuid not null references public.supplies(id) on delete restrict,
  quantity numeric(12, 2) not null check (quantity > 0),
  unit_cost numeric(12, 0) not null check (unit_cost >= 0),
  line_total numeric(14, 0) not null check (line_total >= 0),
  note text null,
  created_at timestamptz not null default now(),
  constraint uq_stock_receipt_items_receipt_supply unique (receipt_id, supply_id)
);

create index idx_stock_receipt_items_supply_id on public.stock_receipt_items (supply_id);

-- -----------------------------------------------------------------------------
-- 4. Bảng stock_movements (#108, #109) – nối trực tiếp FK tới print_progresses & print_incidents
-- -----------------------------------------------------------------------------
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  movement_code varchar(30) not null unique,
  supply_id uuid not null references public.supplies(id) on delete restrict,
  movement_type varchar(30) not null check (
    movement_type in ('receipt_in', 'print_out', 'waste_out', 'incident_out', 'manual_adjust')
  ),
  quantity_delta numeric(12, 2) not null check (quantity_delta <> 0),
  qty_before numeric(12, 2) not null check (qty_before >= 0),
  qty_after numeric(12, 2) not null check (qty_after >= 0),
  receipt_id uuid null references public.stock_receipts(id) on delete restrict,
  order_id uuid null references public.print_orders(id) on delete restrict,
  progress_id uuid null references public.print_progresses(id) on delete restrict,
  incident_id uuid null references public.print_incidents(id) on delete restrict,
  printer_id uuid null references public.printers(id) on delete restrict,
  actor_id uuid null references public.accounts(id) on delete restrict,
  idempotency_key varchar(150) null unique,
  note text null,
  created_at timestamptz not null default now(),
  constraint chk_stock_movements_balance check (qty_after = qty_before + quantity_delta),
  constraint chk_stock_movements_receipt_in check (
    movement_type <> 'receipt_in' or (receipt_id is not null and quantity_delta > 0)
  ),
  constraint chk_stock_movements_outbound_negative check (
    movement_type not in ('print_out', 'waste_out', 'incident_out') or quantity_delta < 0
  ),
  constraint chk_stock_movements_incident_required check (
    movement_type <> 'incident_out' or incident_id is not null
  )
);

create index idx_stock_movements_supply_created on public.stock_movements (supply_id, created_at desc);
create index idx_stock_movements_progress_id on public.stock_movements (progress_id) where progress_id is not null;
create index idx_stock_movements_incident_id on public.stock_movements (incident_id) where incident_id is not null;

-- -----------------------------------------------------------------------------
-- 5. Bảng stock_alerts (#110)
-- -----------------------------------------------------------------------------
create table public.stock_alerts (
  id uuid primary key default gen_random_uuid(),
  supply_id uuid not null references public.supplies(id) on delete restrict,
  alert_level varchar(20) not null check (alert_level in ('low', 'critical', 'out_of_stock')),
  qty_at_alert numeric(12, 2) not null check (qty_at_alert >= 0),
  threshold_at_alert numeric(12, 2) not null check (threshold_at_alert >= 0),
  status varchar(20) not null default 'open' check (status in ('open', 'acknowledged', 'resolved')),
  acknowledged_by uuid null references public.accounts(id) on delete restrict,
  acknowledged_at timestamptz null,
  resolved_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_stock_alerts_ack_fields check (
    status <> 'acknowledged' or (acknowledged_by is not null and acknowledged_at is not null)
  ),
  constraint chk_stock_alerts_resolved_fields check (
    status <> 'resolved' or resolved_at is not null
  )
);

create unique index uq_stock_alerts_active_supply
  on public.stock_alerts (supply_id)
  where status in ('open', 'acknowledged');
create index idx_stock_alerts_status_created on public.stock_alerts (status, created_at desc);

create trigger trg_stock_alerts_updated_at
  before update on public.stock_alerts
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. Row Level Security – chỉ nhân viên và admin được truy cập phân hệ kho
-- -----------------------------------------------------------------------------
alter table public.suppliers           enable row level security;
alter table public.supplies            enable row level security;
alter table public.stock_receipts      enable row level security;
alter table public.stock_receipt_items enable row level security;
alter table public.stock_movements     enable row level security;
alter table public.stock_alerts        enable row level security;

create policy suppliers_staff_all on public.suppliers
  for all to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());

create policy supplies_staff_all on public.supplies
  for all to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());

create policy stock_receipts_staff_all on public.stock_receipts
  for all to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());

create policy stock_receipt_items_staff_all on public.stock_receipt_items
  for all to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());

-- Lịch sử biến động chỉ đọc trực tiếp; ghi bắt buộc đi qua RPC nguyên tử
create policy stock_movements_staff_select on public.stock_movements
  for select to authenticated
  using (public.is_staff_or_admin());

create policy stock_alerts_staff_all on public.stock_alerts
  for all to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());

-- -----------------------------------------------------------------------------
-- 7. RPC 1: Đồng bộ cảnh báo tồn thấp (#110)
-- -----------------------------------------------------------------------------
create or replace function public.sync_supply_alert(p_supply_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_supply public.supplies%rowtype;
  v_level text;
begin
  select * into v_supply
    from public.supplies
   where id = p_supply_id;
  if not found then return; end if;

  if not v_supply.is_active or not v_supply.alert_enabled or v_supply.current_qty > v_supply.min_threshold then
    update public.stock_alerts
       set status = 'resolved',
           resolved_at = coalesce(resolved_at, now())
     where supply_id = p_supply_id
       and status in ('open', 'acknowledged');
    return;
  end if;

  if v_supply.current_qty <= 0 then
    v_level := 'out_of_stock';
  elsif v_supply.min_threshold > 0 and (v_supply.current_qty / v_supply.min_threshold) <= 0.4 then
    v_level := 'critical';
  else
    v_level := 'low';
  end if;

  insert into public.stock_alerts (
    supply_id, alert_level, qty_at_alert, threshold_at_alert, status
  ) values (
    p_supply_id, v_level, v_supply.current_qty, v_supply.min_threshold, 'open'
  )
  on conflict (supply_id) where status in ('open', 'acknowledged')
  do update set
    alert_level = excluded.alert_level,
    qty_at_alert = excluded.qty_at_alert,
    threshold_at_alert = excluded.threshold_at_alert,
    updated_at = now();
end;
$$;

revoke all on function public.sync_supply_alert(uuid) from public, anon;
grant execute on function public.sync_supply_alert(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 8. RPC 2: Xác nhận phiếu nhập kho nguyên tử (#108)
-- -----------------------------------------------------------------------------
create or replace function public.confirm_stock_receipt(
  p_receipt_code text,
  p_supplier_id uuid,
  p_invoice_number text default null,
  p_received_at timestamptz default now(),
  p_note text default null,
  p_items jsonb default '[]'::jsonb,
  p_settings jsonb default '{}'::jsonb,
  p_actor_id uuid default null
)
returns public.stock_receipts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_received_at timestamptz := least(coalesce(p_received_at, v_now), v_now);
  v_actor uuid := p_actor_id;
  v_role_code text;
  v_receipt public.stock_receipts%rowtype;
  v_item jsonb;
  v_supply public.supplies%rowtype;
  v_qty numeric(12, 2);
  v_unit_cost numeric(12, 0);
  v_line_total numeric(14, 0);
  v_total numeric(14, 0) := 0;
  v_factor numeric(12, 2);
  v_delta numeric(12, 2);
  v_after numeric(12, 2);
  v_cfg jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    v_actor := public.current_account_id();
  end if;

  select r.code into v_role_code
    from public.accounts a
    join public.roles r on r.id = a.role_id
   where a.id = v_actor and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'Chỉ nhân viên hoặc admin đang hoạt động mới được lập phiếu nhập kho';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 then
    raise exception 'Phiếu nhập kho cần ít nhất 1 vật tư';
  end if;

  if not exists (select 1 from public.suppliers where id = p_supplier_id and is_active) then
    raise exception 'Nhà cung cấp không tồn tại hoặc đã ngừng hoạt động';
  end if;

  insert into public.stock_receipts (
    receipt_code, supplier_id, received_by, received_at, status,
    total_amount, invoice_number, note, confirmed_by, confirmed_at
  ) values (
    btrim(p_receipt_code),
    p_supplier_id,
    v_actor,
    v_received_at,
    'confirmed',
    0,
    nullif(btrim(coalesce(p_invoice_number, '')), ''),
    nullif(btrim(coalesce(p_note, '')), ''),
    v_actor,
    v_now
  )
  returning * into v_receipt;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    select * into v_supply
      from public.supplies
     where id = (v_item->>'supply_id')::uuid
     for update;
    if not found then
      raise exception 'Không tìm thấy vật tư %', v_item->>'supply_id';
    end if;

    v_qty := round((v_item->>'quantity')::numeric, 2);
    v_unit_cost := round((v_item->>'unit_cost')::numeric, 0);
    if v_qty is null or v_qty <= 0 then
      raise exception 'Số lượng nhập của % phải lớn hơn 0', v_supply.supply_code;
    end if;
    if v_unit_cost is null or v_unit_cost < 0 then
      raise exception 'Đơn giá nhập của % không hợp lệ', v_supply.supply_code;
    end if;

    v_factor := coalesce(nullif((v_item->>'receive_factor')::numeric, 0), v_supply.receive_factor);
    v_delta := round(v_qty * v_factor, 2);
    v_line_total := round(v_qty * v_unit_cost, 0);
    v_total := v_total + v_line_total;
    v_after := v_supply.current_qty + v_delta;

    insert into public.stock_receipt_items (
      receipt_id, supply_id, quantity, unit_cost, line_total, note
    ) values (
      v_receipt.id, v_supply.id, v_qty, v_unit_cost, v_line_total,
      nullif(btrim(coalesce(v_item->>'note', '')), '')
    );

    v_cfg := coalesce(p_settings->(v_supply.supply_code), '{}'::jsonb);

    update public.supplies
       set current_qty = v_after,
           unit_cost = v_unit_cost,
           min_threshold = coalesce((v_cfg->>'min_threshold')::numeric, min_threshold),
           max_threshold = coalesce((v_cfg->>'max_threshold')::numeric, max_threshold),
           alert_enabled = coalesce((v_cfg->>'alert_enabled')::boolean, alert_enabled)
     where id = v_supply.id;

    insert into public.stock_movements (
      movement_code, supply_id, movement_type, quantity_delta,
      qty_before, qty_after, receipt_id, actor_id, note
    ) values (
      'NK-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
      v_supply.id,
      'receipt_in',
      v_delta,
      v_supply.current_qty,
      v_after,
      v_receipt.id,
      v_actor,
      'Nhập kho theo phiếu ' || v_receipt.receipt_code
    );

    perform public.sync_supply_alert(v_supply.id);
  end loop;

  update public.stock_receipts
     set total_amount = v_total
   where id = v_receipt.id
   returning * into v_receipt;

  return v_receipt;
end;
$$;

revoke all on function public.confirm_stock_receipt(text, uuid, text, timestamptz, text, jsonb, jsonb, uuid) from public, anon;
grant execute on function public.confirm_stock_receipt(text, uuid, text, timestamptz, text, jsonb, jsonb, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 9. RPC 3: Trừ vật tư theo tiến trình in / hao hụt / sự cố có idempotency (#109)
-- -----------------------------------------------------------------------------
create or replace function public.deduct_supply_for_print(
  p_supply_id uuid,
  p_quantity numeric,
  p_movement_type text,
  p_idempotency_key text,
  p_order_id uuid default null,
  p_progress_id uuid default null,
  p_incident_id uuid default null,
  p_printer_id uuid default null,
  p_actor_id uuid default null,
  p_note text default null
)
returns public.stock_movements
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := p_actor_id;
  v_role_code text;
  v_key text := nullif(btrim(coalesce(p_idempotency_key, '')), '');
  v_qty numeric(12, 2) := round(p_quantity, 2);
  v_existing public.stock_movements%rowtype;
  v_supply public.supplies%rowtype;
  v_after numeric(12, 2);
  v_mv public.stock_movements%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    v_actor := public.current_account_id();
    select r.code into v_role_code
      from public.accounts a
      join public.roles r on r.id = a.role_id
     where a.id = v_actor and a.is_active;
    if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
      raise exception 'Chỉ nhân viên hoặc admin mới được xuất kho vật tư';
    end if;
  end if;

  if p_movement_type not in ('print_out', 'waste_out', 'incident_out') then
    raise exception 'Loại biến động xuất kho không hợp lệ';
  end if;
  if p_movement_type = 'incident_out' and p_incident_id is null then
    raise exception 'Xuất kho do sự cố bắt buộc có incident_id';
  end if;
  if v_qty is null or v_qty <= 0 then
    raise exception 'Số lượng xuất kho phải lớn hơn 0';
  end if;
  if v_key is null then
    raise exception 'Bắt buộc cung cấp idempotency_key để chống trừ kép';
  end if;

  -- Chống race condition khi hai yêu cầu dùng chung idempotency_key
  perform pg_advisory_xact_lock(hashtext(v_key));

  select * into v_existing
    from public.stock_movements
   where idempotency_key = v_key;
  if found then
    return v_existing;
  end if;

  select * into v_supply
    from public.supplies
   where id = p_supply_id
   for update;
  if not found then
    raise exception 'Không tìm thấy vật tư để trừ kho';
  end if;

  if v_supply.current_qty < v_qty then
    raise exception 'Tồn kho vật tư "%" không đủ (còn %, cần %)', v_supply.name, v_supply.current_qty, v_qty;
  end if;

  v_after := round(v_supply.current_qty - v_qty, 2);

  update public.supplies
     set current_qty = v_after
   where id = v_supply.id;

  insert into public.stock_movements (
    movement_code, supply_id, movement_type, quantity_delta,
    qty_before, qty_after, order_id, progress_id, incident_id,
    printer_id, actor_id, idempotency_key, note
  ) values (
    'XK-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
    v_supply.id,
    p_movement_type,
    -v_qty,
    v_supply.current_qty,
    v_after,
    p_order_id,
    p_progress_id,
    p_incident_id,
    p_printer_id,
    v_actor,
    v_key,
    nullif(btrim(coalesce(p_note, '')), '')
  )
  returning * into v_mv;

  perform public.sync_supply_alert(v_supply.id);

  return v_mv;
end;
$$;

revoke all on function public.deduct_supply_for_print(uuid, numeric, text, text, uuid, uuid, uuid, uuid, uuid, text) from public, anon;
grant execute on function public.deduct_supply_for_print(uuid, numeric, text, text, uuid, uuid, uuid, uuid, uuid, text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 10. RPC 4: Xác nhận tiếp nhận cảnh báo tồn thấp (#110)
-- -----------------------------------------------------------------------------
create or replace function public.acknowledge_stock_alert(
  p_alert_id uuid,
  p_actor_id uuid default null
)
returns public.stock_alerts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := p_actor_id;
  v_role_code text;
  v_alert public.stock_alerts%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    v_actor := public.current_account_id();
  end if;

  select r.code into v_role_code
    from public.accounts a
    join public.roles r on r.id = a.role_id
   where a.id = v_actor and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'Chỉ nhân viên hoặc admin mới tiếp nhận cảnh báo kho';
  end if;

  update public.stock_alerts
     set status = 'acknowledged',
         acknowledged_by = v_actor,
         acknowledged_at = now()
   where id = p_alert_id
     and status = 'open'
   returning * into v_alert;

  if not found then
    raise exception 'Cảnh báo không tồn tại hoặc đã được xử lý';
  end if;

  return v_alert;
end;
$$;

revoke all on function public.acknowledge_stock_alert(uuid, uuid) from public, anon;
grant execute on function public.acknowledge_stock_alert(uuid, uuid) to authenticated, service_role;
