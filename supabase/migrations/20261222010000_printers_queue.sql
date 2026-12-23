-- =============================================================================
-- #15 – Phân hệ hàng đợi, máy in, bảo trì (docs/data/printers.md)
-- Phụ thuộc: 20261117000000_shared_tables.sql, 20261221000000_* (employees, print_incidents)
-- print_configs (#13) và supplies (#18) chưa có migration: config_id, supply_id
-- giữ uuid, FK nối sau ở migration *_cross_module_fks.sql (#20).
-- =============================================================================

create extension if not exists btree_gist;

-- -----------------------------------------------------------------------------
-- 1. Mở rộng printers (bảng dùng chung #5): 6 trạng thái máy theo QĐ5
--    ready (Sẵn sàng) | busy (Đang in) | paused (Tạm dừng) | incident (Sự cố)
--    | maintenance (Bảo trì) | offline (Ngừng dùng)
--    'paused' là trạng thái mới; 5 trạng thái cũ giữ nguyên để không vỡ hàm của #16.
-- -----------------------------------------------------------------------------
alter table public.printers drop constraint printers_status_check;
alter table public.printers
  add constraint printers_status_check
    check (status in ('ready', 'busy', 'paused', 'incident', 'maintenance', 'offline'));

alter table public.printers
  add column asset_code varchar(30) null unique,
  add column supports_color boolean not null default false,
  add column supports_a3 boolean not null default false,
  add column status_changed_at timestamptz not null default now();

-- Gợi ý máy (#87) lọc theo khả năng máy: chỉ mục theo trạng thái đã có (idx_printers_status)

-- -----------------------------------------------------------------------------
-- 2. printer_status_history: nhật ký đổi trạng thái, tự ghi bằng trigger
-- -----------------------------------------------------------------------------
create table public.printer_status_history (
  id uuid primary key default gen_random_uuid(),
  printer_id uuid not null references public.printers(id) on delete restrict,
  from_status varchar(20) null,
  to_status varchar(20) not null,
  reason text null,
  changed_by uuid null references public.accounts(id) on delete restrict,
  changed_at timestamptz not null default now()
);

create index idx_printer_status_history_printer on public.printer_status_history (printer_id, changed_at desc);

create or replace function public.log_printer_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at := now();
    insert into public.printer_status_history (printer_id, from_status, to_status, changed_by)
    values (new.id, old.status, new.status, public.current_account_id());
  end if;
  return new;
end;
$$;

create trigger trg_printers_log_status
  before update of status on public.printers
  for each row execute function public.log_printer_status_change();

-- -----------------------------------------------------------------------------
-- 3. print_queues, queue_entries
-- -----------------------------------------------------------------------------
create table public.print_queues (
  id uuid primary key default gen_random_uuid(),
  code varchar(30) not null unique,
  name varchar(100) not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index uq_print_queues_one_default on public.print_queues ((true)) where is_default;

-- Hàng đợi mặc định của cửa hàng (dữ liệu hệ thống, có ở mọi môi trường)
insert into public.print_queues (code, name, is_default) values ('MAIN', 'Hàng đợi chính', true);

-- Thứ tự (#86): đơn in lại lên đầu → hạn giao sớm trước → tạo sớm trước → mã đơn.
-- Sắp xếp ở tầng service/view, không lưu cột vị trí để khỏi phải đánh số lại.
create table public.queue_entries (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid not null references public.print_queues(id) on delete restrict,
  order_id uuid not null references public.print_orders(id) on delete restrict,
  config_id uuid null, -- print_configs(id), nối ở #20
  printer_id uuid null references public.printers(id) on delete restrict,
  status varchar(20) not null default 'waiting'
    check (status in ('waiting', 'assigned', 'printing', 'finishing', 'done', 'cancelled')),
  is_reprint boolean not null default false,
  is_urgent boolean not null default false,
  awaiting_printer boolean not null default false,
  due_at timestamptz null,
  estimated_minutes integer null check (estimated_minutes is null or estimated_minutes >= 0),
  enqueued_at timestamptz not null default now(),
  started_at timestamptz null,
  finished_at timestamptz null,
  updated_at timestamptz not null default now(),
  constraint chk_queue_entries_assigned_has_printer
    check (status not in ('assigned', 'printing', 'finishing') or printer_id is not null or awaiting_printer),
  constraint chk_queue_entries_finished check (status not in ('done') or finished_at is not null),
  constraint chk_queue_entries_time_order check (finished_at is null or started_at is null or finished_at >= started_at)
);

create index idx_queue_entries_order on public.queue_entries (order_id);
create index idx_queue_entries_printer on public.queue_entries (printer_id) where printer_id is not null;
create index idx_queue_entries_active_sort
  on public.queue_entries (is_reprint desc, due_at, enqueued_at)
  where status in ('waiting', 'assigned');

create trigger trg_queue_entries_updated_at
  before update on public.queue_entries
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. dispatch_logs: nhật ký điều phối khi máy lỗi, chỉ thêm không sửa
-- -----------------------------------------------------------------------------
create table public.dispatch_logs (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.queue_entries(id) on delete restrict,
  action varchar(20) not null check (action in ('assign', 'reassign', 'wait', 'resume')),
  from_printer_id uuid null references public.printers(id) on delete restrict,
  to_printer_id uuid null references public.printers(id) on delete restrict,
  incident_id uuid null references public.print_incidents(id) on delete restrict,
  remaining_qty integer null check (remaining_qty is null or remaining_qty >= 0),
  reason text not null check (length(btrim(reason)) > 0),
  actor_id uuid null references public.accounts(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint chk_dispatch_reassign_has_target check (action <> 'reassign' or to_printer_id is not null),
  constraint chk_dispatch_reassign_differs check (from_printer_id is null or to_printer_id is null or from_printer_id <> to_printer_id)
);

create index idx_dispatch_logs_entry on public.dispatch_logs (entry_id, created_at);

create or replace function public.prevent_dispatch_log_change()
returns trigger
language plpgsql
as $$
begin
  raise exception 'dispatch_logs chỉ thêm, không sửa hoặc xóa';
end;
$$;

create trigger trg_dispatch_logs_immutable
  before update or delete on public.dispatch_logs
  for each row execute function public.prevent_dispatch_log_change();

-- -----------------------------------------------------------------------------
-- 5. maintenance_schedules: lịch bảo trì, tự chuyển trạng thái khi đến giờ (#90)
-- -----------------------------------------------------------------------------
create table public.maintenance_schedules (
  id uuid primary key default gen_random_uuid(),
  printer_id uuid not null references public.printers(id) on delete restrict,
  assignee_id uuid null references public.employees(id) on delete restrict,
  kind varchar(20) not null default 'routine' check (kind in ('routine', 'repair', 'cartridge', 'other')),
  status varchar(20) not null default 'scheduled' check (status in ('scheduled', 'in_progress', 'done', 'cancelled')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  note text null,
  created_by uuid null references public.accounts(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_maintenance_range check (ends_at > starts_at)
);

create index idx_maintenance_printer on public.maintenance_schedules (printer_id, starts_at);

-- Không cho hai lịch chưa kết thúc của cùng một máy chồng thời gian
alter table public.maintenance_schedules
  add constraint excl_maintenance_no_overlap
  exclude using gist (
    printer_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status in ('scheduled', 'in_progress'));

create trigger trg_maintenance_updated_at
  before update on public.maintenance_schedules
  for each row execute function public.set_updated_at();

-- Gọi định kỳ (cron, mỗi phút) – chuyển máy sang bảo trì khi đến giờ và trả về
-- Sẵn sàng khi hết giờ. Chỉ chuyển máy đang Sẵn sàng/Tạm dừng; máy Đang in thì
-- chờ in xong (lần gọi sau sẽ chuyển).
create or replace function public.apply_due_maintenance()
returns table (printer_id uuid, new_status text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Đến giờ bắt đầu
  return query
  with due as (
    update public.maintenance_schedules m
       set status = 'in_progress'
     where m.status = 'scheduled' and m.starts_at <= now() and m.ends_at > now()
       and exists (select 1 from public.printers p where p.id = m.printer_id and p.status in ('ready', 'paused'))
    returning m.printer_id
  ), moved as (
    update public.printers p set status = 'maintenance'
     where p.id in (select d.printer_id from due d)
    returning p.id, p.status::text
  )
  select moved.id, moved.status from moved;

  -- Hết giờ
  return query
  with finished as (
    update public.maintenance_schedules m
       set status = 'done'
     where m.status = 'in_progress' and m.ends_at <= now()
    returning m.printer_id
  ), moved as (
    update public.printers p set status = 'ready'
     where p.id in (select f.printer_id from finished f) and p.status = 'maintenance'
    returning p.id, p.status::text
  )
  select moved.id, moved.status from moved;
end;
$$;

revoke all on function public.apply_due_maintenance() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 6. cartridge_installs: lịch sử lắp hộp mực
-- -----------------------------------------------------------------------------
create table public.cartridge_installs (
  id uuid primary key default gen_random_uuid(),
  printer_id uuid not null references public.printers(id) on delete restrict,
  supply_id uuid null, -- supplies(id), nối ở #20
  installed_by uuid null references public.accounts(id) on delete restrict,
  installed_at timestamptz not null default now(),
  removed_at timestamptz null,
  page_count_at_install integer null check (page_count_at_install is null or page_count_at_install >= 0),
  note text null,
  constraint chk_cartridge_removed_after check (removed_at is null or removed_at >= installed_at)
);

create index idx_cartridge_installs_printer on public.cartridge_installs (printer_id, installed_at desc);
-- Mỗi máy chỉ có một hộp mực đang lắp
create unique index uq_cartridge_installed on public.cartridge_installs (printer_id) where removed_at is null;

-- -----------------------------------------------------------------------------
-- 7. shifts, operator_assignments: ca làm việc và phân công người vận hành máy
-- -----------------------------------------------------------------------------
create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  shift_date date not null,
  name varchar(50) not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (shift_date, name),
  constraint chk_shifts_range check (ends_at > starts_at)
);

create table public.operator_assignments (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts(id) on delete restrict,
  employee_id uuid not null references public.employees(id) on delete restrict,
  printer_id uuid not null references public.printers(id) on delete restrict,
  assigned_by uuid null references public.accounts(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (shift_id, printer_id, employee_id)
);

create index idx_operator_assignments_employee on public.operator_assignments (employee_id);

-- -----------------------------------------------------------------------------
-- 8. Row Level Security: nhân viên/admin toàn quyền; khách không truy cập trực tiếp
--    (khách xem thời gian chờ qua API server, #88)
-- -----------------------------------------------------------------------------
alter table public.printer_status_history enable row level security;
alter table public.print_queues           enable row level security;
alter table public.queue_entries          enable row level security;
alter table public.dispatch_logs          enable row level security;
alter table public.maintenance_schedules  enable row level security;
alter table public.cartridge_installs     enable row level security;
alter table public.shifts                 enable row level security;
alter table public.operator_assignments   enable row level security;

create policy printer_status_history_staff_select on public.printer_status_history
  for select to authenticated using (public.is_staff_or_admin());
create policy print_queues_staff_all on public.print_queues
  for all to authenticated using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());
create policy queue_entries_staff_all on public.queue_entries
  for all to authenticated using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());
create policy dispatch_logs_staff_select on public.dispatch_logs
  for select to authenticated using (public.is_staff_or_admin());
create policy dispatch_logs_staff_insert on public.dispatch_logs
  for insert to authenticated with check (public.is_staff_or_admin());
create policy maintenance_staff_all on public.maintenance_schedules
  for all to authenticated using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());
create policy cartridge_installs_staff_all on public.cartridge_installs
  for all to authenticated using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());
create policy shifts_staff_select on public.shifts
  for select to authenticated using (public.is_staff_or_admin());
create policy shifts_admin_write on public.shifts
  for all to authenticated
  using (public.current_role_code() = 'admin') with check (public.current_role_code() = 'admin');
create policy operator_assignments_staff_select on public.operator_assignments
  for select to authenticated using (public.is_staff_or_admin());
create policy operator_assignments_admin_write on public.operator_assignments
  for all to authenticated
  using (public.current_role_code() = 'admin') with check (public.current_role_code() = 'admin');
