-- =============================================================================
-- #64–#71 – Phân hệ Orders: mở rộng print_orders, print_files, print_configs,
-- order_status_history, sinh mã đơn nguyên tử, RPC chuyển trạng thái,
-- tự hủy đơn quá 24h và Storage bucket print-files (docs/data/orders.md).
-- Phụ thuộc: 20261117000000_shared_tables.sql,
--            20261221000000_assigned_accounts_delivery_production.sql.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Mở rộng bảng lõi public.print_orders (#13)
--    Không khai báo lại completed_at, delivered_at, abandoned_at (đã có từ #20261221).
-- -----------------------------------------------------------------------------
alter table public.print_orders
  add column if not exists order_type varchar(20) not null default 'normal'
    check (order_type in ('normal', 'reprint')),
  add column if not exists confirmed_at timestamptz null,
  add column if not exists auto_cancel_at timestamptz null,
  add column if not exists is_paused boolean not null default false,
  add column if not exists paused_at timestamptz null,
  add column if not exists pause_reason text null,
  add column if not exists cancelled_by uuid null references public.accounts(id) on delete restrict,
  add column if not exists cancel_reason text null,
  add column if not exists version integer not null default 1 check (version >= 1),
  add column if not exists deposit_required numeric(12, 0) not null default 0 check (deposit_required >= 0),
  add column if not exists deposit_state varchar(20) not null default 'none'
    check (deposit_state in ('none', 'unpaid', 'reported', 'confirmed')),
  add column if not exists deposit_reported_at timestamptz null,
  add column if not exists deposit_txn_id varchar(100) null;

update public.print_orders
   set cancel_reason = 'Đã hủy'
 where status = 'cancelled'
   and (cancel_reason is null or length(btrim(cancel_reason)) = 0);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'chk_print_orders_code_format'
  ) then
    alter table public.print_orders
      add constraint chk_print_orders_code_format
        check (order_code ~ '^DH-[0-9]{6}-[0-9]{3,}$');
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'chk_print_orders_cancel_reason_required'
  ) then
    alter table public.print_orders
      add constraint chk_print_orders_cancel_reason_required
        check (status <> 'cancelled' or (cancel_reason is not null and length(btrim(cancel_reason)) > 0));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'chk_print_orders_pause_fields'
  ) then
    alter table public.print_orders
      add constraint chk_print_orders_pause_fields
        check (is_paused = false or (paused_at is not null and pause_reason is not null and length(btrim(pause_reason)) > 0));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'chk_print_orders_confirmed_after_created'
  ) then
    alter table public.print_orders
      add constraint chk_print_orders_confirmed_after_created
        check (confirmed_at is null or confirmed_at >= created_at);
  end if;
end $$;

create index if not exists idx_print_orders_auto_cancel
  on public.print_orders (auto_cancel_at)
  where status in ('pending', 'quoted') and auto_cancel_at is not null;

create or replace function public.bump_print_order_version()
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

drop trigger if exists trg_print_orders_bump_version on public.print_orders;
create trigger trg_print_orders_bump_version
  before update on public.print_orders
  for each row execute function public.bump_print_order_version();

-- -----------------------------------------------------------------------------
-- 2. Bộ đếm mã đơn nguyên tử DH-YYMMDD-NNN (#65)
-- -----------------------------------------------------------------------------
create table public.order_code_counters (
  day_key char(6) primary key check (day_key ~ '^[0-9]{6}$'),
  last_seq integer not null default 0 check (last_seq >= 0)
);

alter table public.order_code_counters enable row level security;

create or replace function public.next_order_code(p_at timestamptz default now())
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day char(6);
  v_seq integer;
begin
  v_day := to_char(coalesce(p_at, now()) at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD');

  insert into public.order_code_counters (day_key, last_seq)
  values (v_day, 1)
  on conflict (day_key)
  do update set last_seq = public.order_code_counters.last_seq + 1
  returning last_seq into v_seq;

  return 'DH-' || v_day || '-' || lpad(v_seq::text, 3, '0');
end;
$$;

revoke all on function public.next_order_code(timestamptz) from public, anon;
grant execute on function public.next_order_code(timestamptz) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Bảng print_files (#66, #67)
-- -----------------------------------------------------------------------------
create table public.print_files (
  id uuid primary key default gen_random_uuid(),
  file_code varchar(30) not null unique,
  order_id uuid not null references public.print_orders(id) on delete restrict,
  source_type varchar(20) not null check (source_type in ('storage', 'external_link')),
  original_name varchar(255) not null check (length(btrim(original_name)) > 0),
  file_format varchar(20) not null check (file_format in ('pdf', 'docx', 'pptx', 'image', 'other')),
  mime_type varchar(150) null,
  file_size_bytes bigint null check (
    file_size_bytes is null or (file_size_bytes > 0 and file_size_bytes <= 52428800)
  ),
  storage_bucket varchar(100) null,
  storage_path text null,
  external_url text null,
  page_count integer null check (page_count is null or page_count > 0),
  page_count_source varchar(20) not null default 'auto' check (
    page_count_source in ('auto', 'manual_staff', 'customer_declared')
  ),
  checksum_sha256 char(64) null,
  uploaded_by uuid null references public.accounts(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_print_files_storage_required check (
    source_type <> 'storage'
    or (storage_bucket is not null and storage_path is not null and file_size_bytes is not null)
  ),
  constraint chk_print_files_external_url_required check (
    source_type <> 'external_link'
    or (external_url is not null and external_url ~* '^https?://')
  )
);

create unique index uq_print_files_storage_path
  on public.print_files (storage_bucket, storage_path)
  where storage_path is not null;
create index idx_print_files_order_id on public.print_files (order_id);

create trigger trg_print_files_updated_at
  before update on public.print_files
  for each row execute function public.set_updated_at();

create or replace function public.enforce_max_files_per_order()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform pg_advisory_xact_lock(hashtext(new.order_id::text));

  select count(*) into v_count
    from public.print_files
   where order_id = new.order_id;

  if v_count >= 10 then
    raise exception 'Mỗi đơn in chỉ được đính kèm tối đa 10 tệp (#66)';
  end if;

  return new;
end;
$$;

create trigger trg_print_files_max_per_order
  before insert on public.print_files
  for each row execute function public.enforce_max_files_per_order();

-- -----------------------------------------------------------------------------
-- 4. Bảng print_configs (#68, #173)
-- -----------------------------------------------------------------------------
create table public.print_configs (
  id uuid primary key default gen_random_uuid(),
  config_code varchar(30) not null unique,
  order_id uuid not null references public.print_orders(id) on delete restrict,
  file_id uuid not null references public.print_files(id) on delete restrict,
  paper_size varchar(20) not null default 'A4' check (
    paper_size in ('A5', 'A4', 'A3', 'A2', 'A1', 'A0', 'custom')
  ),
  print_side varchar(20) not null default 'double' check (print_side in ('single', 'double')),
  color_mode varchar(20) not null default 'bw' check (color_mode in ('bw', 'color')),
  paper_type varchar(30) not null default 'normal' check (
    paper_type in ('normal', 'thick', 'glossy', 'decal', 'cardstock')
  ),
  paper_gsm smallint not null default 70 check (paper_gsm > 0),
  page_range varchar(100) not null default 'all' check (length(btrim(page_range)) > 0),
  pages_per_sheet smallint not null default 1 check (pages_per_sheet in (1, 2, 4, 6, 8)),
  selected_page_count integer not null check (selected_page_count > 0),
  copies integer not null default 1 check (copies > 0),
  binding_type varchar(30) not null default 'none' check (
    binding_type in ('none', 'staple', 'spiral', 'thermal', 'hardcover', 'booklet')
  ),
  cover_type varchar(30) not null default 'none' check (
    cover_type in ('none', 'clear_plastic', 'colored_paper', 'laminated')
  ),
  finishing_options jsonb not null default '{}'::jsonb,
  unit_price numeric(12, 0) not null default 0 check (unit_price >= 0),
  line_total numeric(12, 0) not null default 0 check (line_total >= 0),
  note text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_print_configs_order_id on public.print_configs (order_id);
create index idx_print_configs_file_id on public.print_configs (file_id);

create trigger trg_print_configs_updated_at
  before update on public.print_configs
  for each row execute function public.set_updated_at();

create or replace function public.validate_print_config_same_order()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_file_order_id uuid;
begin
  select order_id into v_file_order_id
    from public.print_files
   where id = new.file_id;

  if v_file_order_id is distinct from new.order_id then
    raise exception 'Tệp in (%) không thuộc đơn in (%)', new.file_id, new.order_id;
  end if;

  return new;
end;
$$;

create trigger trg_print_configs_same_order
  before insert or update of order_id, file_id on public.print_configs
  for each row execute function public.validate_print_config_same_order();

-- -----------------------------------------------------------------------------
-- 5. Bảng order_status_history (#69, #70, #71)
-- -----------------------------------------------------------------------------
create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.print_orders(id) on delete restrict,
  from_status varchar(20) null,
  to_status varchar(20) not null check (
    to_status in (
      'pending', 'quoted', 'confirmed', 'queued',
      'printing', 'completed', 'delivered', 'cancelled',
      'paused', 'resumed'
    )
  ),
  changed_by uuid null references public.accounts(id) on delete restrict,
  change_source varchar(20) not null check (change_source in ('customer', 'staff', 'admin', 'system')),
  reason text null,
  created_at timestamptz not null default now()
);

create index idx_order_status_history_order_created
  on public.order_status_history (order_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 6. Nối các FK chờ sẵn từ 20261221000000 (an toàn idempotent)
-- -----------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.quality_claims') is not null
     and not exists (select 1 from pg_constraint where conname = 'fk_quality_claims_config_id') then
    alter table public.quality_claims
      add constraint fk_quality_claims_config_id
      foreign key (config_id) references public.print_configs(id) on delete restrict;
  end if;

  if to_regclass('public.delivery_items') is not null
     and not exists (select 1 from pg_constraint where conname = 'fk_delivery_items_config_id') then
    alter table public.delivery_items
      add constraint fk_delivery_items_config_id
      foreign key (config_id) references public.print_configs(id) on delete restrict;
  end if;

  if to_regclass('public.print_progresses') is not null
     and not exists (select 1 from pg_constraint where conname = 'fk_print_progresses_config_id') then
    alter table public.print_progresses
      add constraint fk_print_progresses_config_id
      foreign key (config_id) references public.print_configs(id) on delete restrict;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 7. Hàm trợ giúp RLS is_own_order (khớp chữ ký PR #185) & RLS policies
-- -----------------------------------------------------------------------------
create or replace function public.is_own_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.print_orders o
      join public.customers c on c.id = o.customer_id
     where o.id = p_order_id
       and c.account_id = public.current_account_id()
  )
$$;

alter table public.print_files          enable row level security;
alter table public.print_configs        enable row level security;
alter table public.order_status_history enable row level security;

create policy print_files_staff_all on public.print_files
  for all to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());
create policy print_files_select_own on public.print_files
  for select to authenticated
  using (public.is_own_order(order_id));
create policy print_files_write_own_open on public.print_files
  for insert to authenticated
  with check (
    exists (
      select 1 from public.print_orders o
       where o.id = order_id
         and o.status in ('pending', 'quoted')
         and public.is_own_order(o.id)
    )
  );
create policy print_files_delete_own_open on public.print_files
  for delete to authenticated
  using (
    exists (
      select 1 from public.print_orders o
       where o.id = order_id
         and o.status in ('pending', 'quoted')
         and public.is_own_order(o.id)
    )
  );

create policy print_configs_staff_all on public.print_configs
  for all to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());
create policy print_configs_select_own on public.print_configs
  for select to authenticated
  using (public.is_own_order(order_id));
create policy print_configs_write_own_open on public.print_configs
  for all to authenticated
  using (
    exists (
      select 1 from public.print_orders o
       where o.id = order_id
         and o.status in ('pending', 'quoted')
         and public.is_own_order(o.id)
    )
  )
  with check (
    exists (
      select 1 from public.print_orders o
       where o.id = order_id
         and o.status in ('pending', 'quoted')
         and public.is_own_order(o.id)
    )
  );

create policy order_status_history_staff_all on public.order_status_history
  for all to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());
create policy order_status_history_select_own on public.order_status_history
  for select to authenticated
  using (public.is_own_order(order_id));

-- -----------------------------------------------------------------------------
-- 8. RPC nguyên tử tạo đơn in kèm tệp, cấu hình & lịch sử (#65, #66, #68, #173)
-- -----------------------------------------------------------------------------
create or replace function public.create_print_order_atomic(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_channel text := coalesce(p_payload->>'channel', 'online');
  v_order_type text := coalesce(p_payload->>'order_type', 'normal');
  v_customer_id uuid := nullif(p_payload->>'customer_id', '')::uuid;
  v_created_by uuid := nullif(p_payload->>'created_by', '')::uuid;
  v_customer_name text := btrim(coalesce(p_payload->>'customer_name', ''));
  v_phone text := btrim(coalesce(p_payload->>'phone', ''));
  v_email text := nullif(btrim(coalesce(p_payload->>'email', '')), '');
  v_note text := nullif(btrim(coalesce(p_payload->>'note', '')), '');
  v_due_at timestamptz := nullif(p_payload->>'due_at', '')::timestamptz;
  v_is_priority boolean := coalesce((p_payload->>'is_priority')::boolean, false);
  v_total_amount numeric(12, 0) := greatest(0, coalesce((p_payload->>'total_amount')::numeric, 0));
  v_deposit_required numeric(12, 0) := greatest(0, coalesce((p_payload->>'deposit_required')::numeric, 0));
  v_deposit_state text := coalesce(p_payload->>'deposit_state', 'none');
  v_deposit_txn_id text := nullif(btrim(coalesce(p_payload->>'deposit_txn_id', '')), '');
  v_change_source text := coalesce(p_payload->>'change_source', case when v_channel = 'counter' then 'staff' else 'customer' end);
  v_files jsonb := coalesce(p_payload->'files', '[]'::jsonb);
  v_file jsonb;
  v_cfg jsonb;
  v_file_count integer;
  v_order_code text;
  v_status text;
  v_confirmed_at timestamptz := null;
  v_auto_cancel_at timestamptz := null;
  v_order public.print_orders%rowtype;
  v_file_id uuid;
  v_source_type text;
  v_size_bytes bigint;
  v_page_count integer;
  v_selected_pages integer;
begin
  if auth.role() is distinct from 'service_role' then
    if public.current_account_id() is null then
      raise exception 'Cần đăng nhập hoặc đi qua API server';
    end if;
    if v_channel = 'counter' and not public.is_staff_or_admin() then
      raise exception 'Chỉ nhân viên/admin mới tạo được đơn tại quầy';
    end if;
    v_created_by := public.current_account_id();
    v_change_source := case when public.current_role_code() = 'admin' then 'admin' when public.current_role_code() = 'staff' then 'staff' else 'customer' end;
  end if;

  if v_channel not in ('online', 'counter') then
    raise exception 'Kênh tạo đơn không hợp lệ';
  end if;
  if v_order_type not in ('normal', 'reprint') then
    raise exception 'Loại đơn không hợp lệ';
  end if;
  if jsonb_typeof(v_files) <> 'array' then
    raise exception 'Danh sách tệp không hợp lệ';
  end if;

  v_file_count := jsonb_array_length(v_files);
  if v_file_count < 1 or v_file_count > 10 then
    raise exception 'Đơn in cần từ 1 đến 10 tệp';
  end if;

  if v_deposit_required > v_total_amount then
    v_deposit_required := v_total_amount;
  end if;

  if v_deposit_state not in ('none', 'unpaid', 'reported', 'confirmed') then
    raise exception 'Trạng thái đặt cọc không hợp lệ';
  end if;

  if v_deposit_required = 0 then
    v_deposit_state := 'none';
  elsif v_deposit_state = 'none' then
    v_deposit_state := case when v_channel = 'counter' then 'confirmed' else 'unpaid' end;
  end if;

  if v_customer_id is null then
    v_customer_id := public.upsert_guest_customer(v_customer_name, v_phone, v_email);
  end if;

  if v_due_at is not null and v_due_at < v_now then
    v_due_at := v_now + interval '1 hour';
  end if;

  v_order_code := public.next_order_code(v_now);

  if v_channel = 'counter' then
    v_status := 'queued';
    v_confirmed_at := v_now;
    v_auto_cancel_at := null;
  else
    v_status := case when v_deposit_required > 0 then 'quoted' else 'pending' end;
    v_auto_cancel_at := v_now + interval '24 hours';
  end if;

  insert into public.print_orders (
    order_code, customer_id, created_by, channel, order_type, status,
    is_priority, total_amount, due_at, note, confirmed_at, auto_cancel_at,
    deposit_required, deposit_state, deposit_reported_at, deposit_txn_id,
    created_at, updated_at
  ) values (
    v_order_code, v_customer_id, v_created_by, v_channel, v_order_type, v_status,
    v_is_priority, v_total_amount, v_due_at, v_note, v_confirmed_at, v_auto_cancel_at,
    v_deposit_required, v_deposit_state,
    case when v_deposit_state in ('reported', 'confirmed') then v_now else null end,
    v_deposit_txn_id,
    v_now, v_now
  )
  returning * into v_order;

  for v_file in select value from jsonb_array_elements(v_files)
  loop
    v_source_type := coalesce(v_file->>'source_type', 'storage');
    v_size_bytes := nullif(v_file->>'file_size_bytes', '')::bigint;
    if v_size_bytes is not null and (v_size_bytes <= 0 or v_size_bytes > 52428800) then
      raise exception 'Tệp "%" vượt giới hạn 50 MB', coalesce(v_file->>'original_name', 'không tên');
    end if;

    v_page_count := greatest(1, coalesce((v_file->>'page_count')::integer, 1));

    insert into public.print_files (
      file_code, order_id, source_type, original_name, file_format,
      mime_type, file_size_bytes, storage_bucket, storage_path, external_url,
      page_count, page_count_source, checksum_sha256, uploaded_by
    ) values (
      'FL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
      v_order.id,
      v_source_type,
      btrim(v_file->>'original_name'),
      coalesce(v_file->>'file_format', 'other'),
      nullif(btrim(coalesce(v_file->>'mime_type', '')), ''),
      v_size_bytes,
      case when v_source_type = 'storage' then coalesce(nullif(v_file->>'storage_bucket', ''), 'print-files') else null end,
      case when v_source_type = 'storage' then nullif(v_file->>'storage_path', '') else null end,
      case when v_source_type = 'external_link' then nullif(v_file->>'external_url', '') else null end,
      v_page_count,
      coalesce(nullif(v_file->>'page_count_source', ''), 'auto'),
      nullif(v_file->>'checksum_sha256', ''),
      v_created_by
    )
    returning id into v_file_id;

    v_cfg := coalesce(v_file->'config', '{}'::jsonb);
    v_selected_pages := greatest(1, coalesce((v_cfg->>'selected_page_count')::integer, v_page_count));

    insert into public.print_configs (
      config_code, order_id, file_id, paper_size, print_side, color_mode,
      paper_type, paper_gsm, page_range, pages_per_sheet, selected_page_count,
      copies, binding_type, cover_type, finishing_options, unit_price, line_total, note
    ) values (
      'CF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
      v_order.id,
      v_file_id,
      coalesce(v_cfg->>'paper_size', 'A4'),
      coalesce(v_cfg->>'print_side', 'double'),
      coalesce(v_cfg->>'color_mode', 'bw'),
      coalesce(v_cfg->>'paper_type', 'normal'),
      greatest(1, coalesce((v_cfg->>'paper_gsm')::smallint, 70)),
      coalesce(nullif(btrim(coalesce(v_cfg->>'page_range', '')), ''), 'all'),
      coalesce((v_cfg->>'pages_per_sheet')::smallint, 1),
      v_selected_pages,
      greatest(1, coalesce((v_cfg->>'copies')::integer, 1)),
      coalesce(v_cfg->>'binding_type', 'none'),
      coalesce(v_cfg->>'cover_type', 'none'),
      coalesce(v_cfg->'finishing_options', '{}'::jsonb),
      greatest(0, coalesce((v_cfg->>'unit_price')::numeric, 0)),
      greatest(0, coalesce((v_cfg->>'line_total')::numeric, 0)),
      nullif(btrim(coalesce(v_cfg->>'note', '')), '')
    );
  end loop;

  insert into public.order_status_history (
    order_id, from_status, to_status, changed_by, change_source, reason
  ) values (
    v_order.id,
    null,
    v_order.status,
    v_created_by,
    v_change_source,
    case when v_channel = 'counter' then 'Tiếp nhận tại quầy' else 'Khách gửi đơn trực tuyến' end
  );

  return jsonb_build_object(
    'id', v_order.id,
    'order_code', v_order.order_code,
    'customer_id', v_order.customer_id,
    'status', v_order.status,
    'version', v_order.version,
    'total_amount', v_order.total_amount,
    'deposit_required', v_order.deposit_required,
    'deposit_state', v_order.deposit_state,
    'due_at', v_order.due_at,
    'auto_cancel_at', v_order.auto_cancel_at,
    'created_at', v_order.created_at
  );
end;
$$;

revoke all on function public.create_print_order_atomic(jsonb) from public, anon;
grant execute on function public.create_print_order_atomic(jsonb) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 9. RPC chuyển trạng thái đơn hàng có khóa lạc quan version (#69)
-- -----------------------------------------------------------------------------
create or replace function public.transition_print_order(
  p_order_code text,
  p_action text,
  p_expected_version integer default null,
  p_reason text default null,
  p_actor_id uuid default null,
  p_change_source text default 'staff',
  p_patch jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_order public.print_orders%rowtype;
  v_old_status text;
  v_clean_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_txn_id text;
  v_cfg jsonb;
  v_config_id uuid;
  v_actor uuid := p_actor_id;
  v_source text := p_change_source;
begin
  if auth.role() is distinct from 'service_role' then
    v_actor := public.current_account_id();
    if v_actor is null then
      raise exception 'Phiên đăng nhập không hợp lệ';
    end if;
    v_source := coalesce(public.current_role_code(), 'customer');
  end if;

  if v_source not in ('customer', 'staff', 'admin', 'system') then
    raise exception 'Nguồn thay đổi không hợp lệ';
  end if;

  select * into v_order
    from public.print_orders
   where order_code = upper(btrim(coalesce(p_order_code, '')))
   for update;

  if not found then
    raise exception 'Không tìm thấy đơn hàng %', p_order_code;
  end if;

  if v_source = 'customer' and auth.role() is distinct from 'service_role'
     and not public.is_own_order(v_order.id) then
    raise exception 'Bạn không có quyền thao tác trên đơn hàng này';
  end if;

  if p_expected_version is not null and v_order.version <> p_expected_version then
    raise exception 'Đơn hàng đã được cập nhật bởi người khác, vui lòng tải lại.' using errcode = '40001';
  end if;

  v_old_status := v_order.status;

  if p_action = 'update_config' then
    if v_order.status not in ('pending', 'quoted') then
      raise exception 'Chỉ được sửa cấu hình khi đơn ở trạng thái chờ kiểm tra hoặc đã báo giá';
    end if;

    if p_patch is not null then
      update public.print_orders
         set due_at = coalesce(nullif(p_patch->>'due_at', '')::timestamptz, due_at),
             note = case when p_patch ? 'note' then nullif(btrim(coalesce(p_patch->>'note', '')), '') else note end,
             total_amount = case when p_patch ? 'total_amount' then greatest(0, (p_patch->>'total_amount')::numeric) else total_amount end
       where id = v_order.id
       returning * into v_order;

      if p_patch ? 'configs' and jsonb_typeof(p_patch->'configs') = 'array' then
        for v_cfg in select value from jsonb_array_elements(p_patch->'configs')
        loop
          v_config_id := nullif(v_cfg->>'config_id', '')::uuid;
          if v_config_id is null then continue; end if;
          update public.print_configs
             set page_range = coalesce(nullif(btrim(coalesce(v_cfg->>'page_range', '')), ''), page_range),
                 selected_page_count = coalesce((v_cfg->>'selected_page_count')::integer, selected_page_count),
                 copies = coalesce((v_cfg->>'copies')::integer, copies),
                 paper_size = coalesce(v_cfg->>'paper_size', paper_size),
                 print_side = coalesce(v_cfg->>'print_side', print_side),
                 color_mode = coalesce(v_cfg->>'color_mode', color_mode),
                 paper_type = coalesce(v_cfg->>'paper_type', paper_type),
                 paper_gsm = coalesce((v_cfg->>'paper_gsm')::smallint, paper_gsm),
                 binding_type = coalesce(v_cfg->>'binding_type', binding_type),
                 cover_type = coalesce(v_cfg->>'cover_type', cover_type),
                 finishing_options = coalesce(v_cfg->'finishing_options', finishing_options),
                 unit_price = coalesce((v_cfg->>'unit_price')::numeric, unit_price),
                 line_total = coalesce((v_cfg->>'line_total')::numeric, line_total)
           where id = v_config_id and order_id = v_order.id;
        end loop;
      end if;
    end if;

    insert into public.order_status_history (order_id, from_status, to_status, changed_by, change_source, reason)
    values (v_order.id, v_old_status, v_order.status, v_actor, v_source, coalesce(v_clean_reason, 'Cập nhật cấu hình đơn'));

  elsif p_action = 'pause' then
    if v_source not in ('staff', 'admin') then
      raise exception 'Chỉ nhân viên hoặc admin mới tạm dừng đơn hàng';
    end if;
    if v_order.status not in ('pending', 'quoted', 'confirmed', 'queued') or v_order.is_paused then
      raise exception 'Không thể tạm dừng đơn ở trạng thái hiện tại';
    end if;
    if v_clean_reason is null or length(v_clean_reason) < 3 then
      raise exception 'Vui lòng nhập lý do tạm dừng (tối thiểu 3 ký tự)';
    end if;

    update public.print_orders
       set is_paused = true,
           paused_at = v_now,
           pause_reason = v_clean_reason
     where id = v_order.id
     returning * into v_order;

    insert into public.order_status_history (order_id, from_status, to_status, changed_by, change_source, reason)
    values (v_order.id, v_old_status, 'paused', v_actor, v_source, v_clean_reason);

  elsif p_action = 'resume' then
    if v_source not in ('staff', 'admin') then
      raise exception 'Chỉ nhân viên hoặc admin mới tiếp tục đơn hàng';
    end if;
    if not v_order.is_paused then
      raise exception 'Đơn hàng không ở trạng thái tạm dừng';
    end if;

    update public.print_orders
       set is_paused = false,
           paused_at = null,
           pause_reason = null
     where id = v_order.id
     returning * into v_order;

    insert into public.order_status_history (order_id, from_status, to_status, changed_by, change_source, reason)
    values (v_order.id, v_old_status, 'resumed', v_actor, v_source, coalesce(v_clean_reason, 'Tiếp tục xử lý đơn'));

  elsif p_action = 'cancel' then
    if v_order.status in ('completed', 'delivered', 'cancelled') then
      raise exception 'Không thể hủy đơn đã hoàn thành, đã giao hoặc đã hủy';
    end if;
    if v_source = 'customer' and v_order.status not in ('pending', 'quoted') then
      raise exception 'Khách hàng chỉ được hủy đơn khi chưa đưa vào sản xuất';
    end if;
    if v_clean_reason is null or length(v_clean_reason) < 3 then
      raise exception 'Vui lòng nhập lý do hủy đơn (tối thiểu 3 ký tự)';
    end if;

    update public.print_orders
       set status = 'cancelled',
           cancelled_at = v_now,
           cancelled_by = v_actor,
           cancel_reason = v_clean_reason,
           is_paused = false,
           paused_at = null,
           pause_reason = null,
           auto_cancel_at = null
     where id = v_order.id
     returning * into v_order;

    insert into public.order_status_history (order_id, from_status, to_status, changed_by, change_source, reason)
    values (v_order.id, v_old_status, 'cancelled', v_actor, v_source, v_clean_reason);

  elsif p_action = 'confirm' then
    if v_source not in ('staff', 'admin') then
      raise exception 'Chỉ nhân viên hoặc admin mới xác nhận đơn hàng';
    end if;
    if v_order.status not in ('pending', 'quoted') then
      raise exception 'Chỉ xác nhận được đơn đang chờ kiểm tra hoặc đã báo giá';
    end if;

    update public.print_orders
       set status = 'queued',
           confirmed_at = coalesce(confirmed_at, v_now),
           auto_cancel_at = null
     where id = v_order.id
     returning * into v_order;

    insert into public.order_status_history (order_id, from_status, to_status, changed_by, change_source, reason)
    values (v_order.id, v_old_status, 'queued', v_actor, v_source, coalesce(v_clean_reason, 'Xác nhận đơn vào hàng đợi in'));

  elsif p_action = 'report_deposit' then
    if v_order.deposit_required <= 0 then
      raise exception 'Đơn hàng này không yêu cầu đặt cọc';
    end if;
    if v_order.deposit_state = 'confirmed' then
      raise exception 'Tiền cọc của đơn hàng đã được xác nhận';
    end if;

    update public.print_orders
       set deposit_state = 'reported',
           deposit_reported_at = v_now
     where id = v_order.id
     returning * into v_order;

  elsif p_action = 'confirm_deposit' then
    if v_source not in ('staff', 'admin') then
      raise exception 'Chỉ nhân viên hoặc admin mới xác nhận đã nhận cọc';
    end if;
    v_txn_id := btrim(coalesce(p_patch->>'txn_id', ''));
    if length(v_txn_id) < 5 then
      raise exception 'Mã giao dịch ngân hàng cần tối thiểu 5 ký tự';
    end if;

    update public.print_orders
       set deposit_state = 'confirmed',
           deposit_txn_id = v_txn_id,
           status = case when status in ('pending', 'quoted') then 'queued' else status end,
           confirmed_at = case when status in ('pending', 'quoted') then coalesce(confirmed_at, v_now) else confirmed_at end,
           auto_cancel_at = case when status in ('pending', 'quoted') then null else auto_cancel_at end
     where id = v_order.id
     returning * into v_order;

    if v_order.status is distinct from v_old_status then
      insert into public.order_status_history (order_id, from_status, to_status, changed_by, change_source, reason)
      values (v_order.id, v_old_status, v_order.status, v_actor, v_source, coalesce(v_clean_reason, 'Đã xác nhận nhận cọc ' || v_txn_id));
    end if;

  elsif p_action = 'advance_status' then
    if v_source not in ('staff', 'admin') then
      raise exception 'Chỉ nhân viên hoặc admin mới cập nhật tiến độ in';
    end if;
    if p_patch->>'status' is null or p_patch->>'status' not in ('queued', 'printing', 'completed', 'delivered') then
      raise exception 'Trạng thái tiếp theo không hợp lệ';
    end if;

    update public.print_orders
       set status = p_patch->>'status'
     where id = v_order.id
     returning * into v_order;

    if v_order.status is distinct from v_old_status then
      insert into public.order_status_history (order_id, from_status, to_status, changed_by, change_source, reason)
      values (v_order.id, v_old_status, v_order.status, v_actor, v_source, coalesce(v_clean_reason, 'Cập nhật tiến độ sản xuất'));
    end if;

  else
    raise exception 'Thao tác không hợp lệ: %', p_action;
  end if;

  return jsonb_build_object(
    'id', v_order.id,
    'order_code', v_order.order_code,
    'status', v_order.status,
    'version', v_order.version,
    'is_paused', v_order.is_paused,
    'paused_at', v_order.paused_at,
    'pause_reason', v_order.pause_reason,
    'cancel_reason', v_order.cancel_reason,
    'deposit_required', v_order.deposit_required,
    'deposit_state', v_order.deposit_state,
    'deposit_txn_id', v_order.deposit_txn_id,
    'updated_at', v_order.updated_at
  );
end;
$$;

revoke all on function public.transition_print_order(text, text, integer, text, uuid, text, jsonb) from public, anon;
grant execute on function public.transition_print_order(text, text, integer, text, uuid, text, jsonb) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 10. RPC tự động hủy đơn quá hạn 24h chưa xác nhận (#71)
-- -----------------------------------------------------------------------------
create or replace function public.auto_cancel_unconfirmed_orders(p_now timestamptz default now())
returns table (order_id uuid, order_code varchar)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := coalesce(p_now, now());
  v_row record;
begin
  for v_row in
    select o.id, o.order_code, o.status
      from public.print_orders o
     where o.status in ('pending', 'quoted')
       and o.auto_cancel_at is not null
       and o.auto_cancel_at <= v_now
     for update skip locked
  loop
    update public.print_orders
       set status = 'cancelled',
           cancelled_at = v_now,
           cancel_reason = 'Tự động hủy do quá 24 giờ chưa xác nhận',
           is_paused = false,
           paused_at = null,
           pause_reason = null,
           auto_cancel_at = null
     where id = v_row.id;

    insert into public.order_status_history (
      order_id, from_status, to_status, changed_by, change_source, reason
    ) values (
      v_row.id,
      v_row.status,
      'cancelled',
      null,
      'system',
      'Tự động hủy do quá 24 giờ chưa xác nhận'
    );

    order_id := v_row.id;
    order_code := v_row.order_code;
    return next;
  end loop;
end;
$$;

revoke all on function public.auto_cancel_unconfirmed_orders(timestamptz) from public, anon, authenticated;
grant execute on function public.auto_cancel_unconfirmed_orders(timestamptz) to service_role;

-- -----------------------------------------------------------------------------
-- 11. Storage bucket print-files (50 MB, private) & RLS (#66)
-- -----------------------------------------------------------------------------
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'print-files',
      'print-files',
      false,
      52428800,
      array[
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'image/jpeg',
        'image/png'
      ]
    )
    on conflict (id) do update set
      public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

    if not exists (
      select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'print_files_storage_staff_all'
    ) then
      create policy print_files_storage_staff_all on storage.objects
        for all to authenticated
        using (bucket_id = 'print-files' and public.is_staff_or_admin())
        with check (bucket_id = 'print-files' and public.is_staff_or_admin());
    end if;

    if not exists (
      select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'print_files_storage_customer_own'
    ) then
      create policy print_files_storage_customer_own on storage.objects
        for all to authenticated
        using (
          bucket_id = 'print-files'
          and (storage.foldername(name))[1] = 'customers'
          and (storage.foldername(name))[2] = public.current_account_id()::text
        )
        with check (
          bucket_id = 'print-files'
          and (storage.foldername(name))[1] = 'customers'
          and (storage.foldername(name))[2] = public.current_account_id()::text
        );
    end if;
  end if;
end $$;
