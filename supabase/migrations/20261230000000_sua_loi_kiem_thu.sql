-- =============================================================================
-- Sửa các lỗi trong docs/kiem-thu/bao-cao-kiem-thu-2026-12-28.md ở tầng database.
-- Các hàm dưới đây thay bản cũ, giữ nguyên tham số để ứng dụng đang chạy không lỗi.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Quyền theo bảng role_permissions (BUG-13)
-- -----------------------------------------------------------------------------

create or replace function public.account_has_permission(p_account_id uuid, p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.accounts a
      join public.role_permissions rp on rp.role_id = a.role_id
      join public.permissions p on p.id = rp.permission_id
     where a.id = p_account_id and a.is_active and p.code = p_code
  );
$$;
revoke all on function public.account_has_permission(uuid, text) from public, anon, authenticated;
grant execute on function public.account_has_permission(uuid, text) to service_role;

create or replace function public.has_permission(p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.account_has_permission(public.current_account_id(), p_code);
$$;
revoke all on function public.has_permission(text) from public, anon;
grant execute on function public.has_permission(text) to authenticated, service_role;

create or replace function public.my_permissions()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(p.code::text order by p.code), '{}')
    from public.accounts a
    join public.role_permissions rp on rp.role_id = a.role_id
    join public.permissions p on p.id = rp.permission_id
   where a.id = public.current_account_id() and a.is_active;
$$;
revoke all on function public.my_permissions() from public, anon;
grant execute on function public.my_permissions() to authenticated, service_role;

-- Giá trị một quy tắc trong chính sách đang hiệu lực (BUG-21)
create or replace function public.policy_value(p_key text, p_default numeric)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce((
    select r.value from public.business_policies b join public.policy_rules r on r.policy_id = b.id
     where b.status = 'active' and r.rule_key = p_key limit 1), p_default);
$$;
revoke all on function public.policy_value(text, numeric) from public, anon, authenticated;
grant execute on function public.policy_value(text, numeric) to service_role;

-- -----------------------------------------------------------------------------
-- 2. Đơn hàng, tiền và lịch sử chỉ được ghi qua RPC (BUG-04, BUG-06)
-- -----------------------------------------------------------------------------

do $do$
declare
  t text;
begin
  foreach t in array array['payments', 'invoices', 'refund_requests', 'order_status_history', 'print_orders', 'print_files', 'print_configs'] loop
    execute format('drop policy if exists %I on public.%I', t || '_staff_all', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_staff_or_admin())', t || '_staff_select', t);
    execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
  end loop;

  -- Kho: ai cũng xem được trong nội bộ, chỉ người có quyền kho mới sửa
  foreach t in array array['suppliers', 'supplies', 'stock_receipts', 'stock_receipt_items', 'stock_alerts'] loop
    execute format('drop policy if exists %I on public.%I', t || '_staff_all', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_staff_or_admin())', t || '_staff_select', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.has_permission(''inventory.manage'')) with check (public.has_permission(''inventory.manage''))', t || '_inventory_write', t);
  end loop;
end;
$do$;

-- -----------------------------------------------------------------------------
-- 3. Hoàn tiền không vượt số đã thu (BUG-12) và lập yêu cầu hoàn qua RPC
-- -----------------------------------------------------------------------------

create or replace function public.check_refund_within_paid()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_paid numeric;
  v_refunded numeric;
begin
  if new.status = 'rejected' then
    return new;
  end if;
  perform 1 from public.print_orders where id = new.order_id for update;
  select coalesce(sum(amount), 0) into v_paid
    from public.payments where order_id = new.order_id and status = 'confirmed';
  select coalesce(sum(amount), 0) into v_refunded
    from public.refund_requests where order_id = new.order_id and status <> 'rejected' and id <> new.id;
  if v_refunded + new.amount > v_paid then
    raise exception 'Số tiền hoàn vượt quá số khách đã trả (còn hoàn được tối đa %đ)', greatest(0, v_paid - v_refunded);
  end if;
  return new;
end;
$$;
drop trigger if exists trg_refund_requests_within_paid on public.refund_requests;
create trigger trg_refund_requests_within_paid
  before insert or update of amount, status, order_id on public.refund_requests
  for each row execute function public.check_refund_within_paid();

create or replace function public.create_refund_request(p_order_id uuid, p_amount numeric, p_reason text)
returns public.refund_requests language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := public.current_account_id();
  v_row public.refund_requests%rowtype;
begin
  if not public.is_staff_or_admin() then
    raise exception 'Chỉ nhân viên hoặc admin mới được lập yêu cầu hoàn tiền' using errcode = '42501';
  end if;
  if not public.account_has_permission(v_actor, 'payments.collect') then
    raise exception 'Tài khoản của bạn chưa được cấp quyền thực hiện thao tác này' using errcode = '42501';
  end if;
  if round(coalesce(p_amount, 0)) <= 0 then
    raise exception 'Số tiền hoàn phải lớn hơn 0';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Vui lòng nhập lý do hoàn tiền';
  end if;
  insert into public.refund_requests (refund_code, order_id, amount, reason, requested_by)
  values (
    'HT-' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    p_order_id, round(p_amount), btrim(p_reason), v_actor
  )
  returning * into v_row;
  return v_row;
end;
$$;
revoke all on function public.create_refund_request(uuid, numeric, text) from public, anon;
grant execute on function public.create_refund_request(uuid, numeric, text) to authenticated, service_role;

-- Số tiền cần hoàn khi hủy đơn: đã thu trừ phần đã hoàn, trừ phí hủy (chưa in) hoặc trừ giá trị số bản đã in (BUG-10)
create or replace function public.cancel_refund_amount(p_order_id uuid, p_status text)
returns numeric language sql stable security definer set search_path = '' as $$
  with balance as (
    select coalesce((select sum(amount) from public.payments where order_id = p_order_id and status = 'confirmed'), 0)
         - coalesce((select sum(amount) from public.refund_requests where order_id = p_order_id and status <> 'rejected'), 0) as paid
  ), printed as (
    select coalesce(sum(c.line_total * least(1, coalesce(d.done, 0) / c.copies::numeric)), 0) as value
      from public.print_configs c
      left join (
        select config_id, sum(completed_qty)::numeric as done
          from public.print_progresses where order_id = p_order_id group by config_id
      ) d on d.config_id = c.id
     where c.order_id = p_order_id
  ), fee as (
    select public.policy_value('unprintedCancelFee', 0) as value
  )
  select greatest(0, round(balance.paid - case when p_status = 'printing' then printed.value else fee.value end))
    from balance, printed, fee;
$$;
revoke all on function public.cancel_refund_amount(uuid, text) from public, anon, authenticated;
grant execute on function public.cancel_refund_amount(uuid, text) to service_role;

-- -----------------------------------------------------------------------------
-- 4. Thu tiền, hoàn tiền, hóa đơn: kiểm tra quyền và đủ cọc (BUG-08, BUG-13)
-- -----------------------------------------------------------------------------

create or replace function public.record_order_payment(
  p_order_id uuid,
  p_kind text,
  p_method text,
  p_amount numeric,
  p_external_txn_id text default null,
  p_note text default null,
  p_actor_id uuid default null
)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_actor uuid := p_actor_id;
  v_role_code text;
  v_order public.print_orders%rowtype;
  v_paid numeric(12, 0);
  v_amount numeric(12, 0) := round(coalesce(p_amount, 0), 0);
  v_txn text := nullif(btrim(coalesce(p_external_txn_id, '')), '');
  v_payment public.payments%rowtype;
  v_old_status text;
  v_to_queue boolean;
  v_day text := to_char(v_now at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD');
begin
  if auth.role() is distinct from 'service_role' then
    v_actor := public.current_account_id();
  end if;

  select r.code into v_role_code
    from public.accounts a
    join public.roles r on r.id = a.role_id
   where a.id = v_actor and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'Chỉ nhân viên hoặc admin mới được ghi nhận thanh toán';
  end if;
  if not public.account_has_permission(v_actor, 'payments.collect') then
    raise exception 'Tài khoản của bạn chưa được cấp quyền thực hiện thao tác này' using errcode = '42501';
  end if;

  if p_kind not in ('deposit', 'balance', 'full') then
    raise exception 'Loại thanh toán không hợp lệ';
  end if;
  if p_method not in ('cash', 'bank_transfer') then
    raise exception 'Phương thức thanh toán không hợp lệ';
  end if;
  if v_amount <= 0 then
    raise exception 'Số tiền thu phải lớn hơn 0';
  end if;
  if p_method = 'bank_transfer' and (v_txn is null or length(v_txn) < 5) then
    raise exception 'Chuyển khoản bắt buộc có mã giao dịch ngân hàng (tối thiểu 5 ký tự)';
  end if;

  select * into v_order
    from public.print_orders
   where id = p_order_id
   for update;
  if not found then
    raise exception 'Không tìm thấy đơn hàng để thu tiền';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'Không thể thu tiền cho đơn hàng đã hủy';
  end if;

  select coalesce(sum(amount), 0) into v_paid
    from public.payments
   where order_id = p_order_id and status = 'confirmed';

  if v_paid + v_amount > v_order.total_amount then
    raise exception 'Số tiền thu (%) vượt quá phần còn lại của đơn (%)',
      v_amount, greatest(0, v_order.total_amount - v_paid);
  end if;

  insert into public.payments (
    payment_code, order_id, kind, method, amount, external_txn_id,
    status, received_by, received_at, note
  ) values (
    'TT-' || v_day || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    p_order_id,
    p_kind,
    p_method,
    v_amount,
    v_txn,
    'confirmed',
    v_actor,
    v_now,
    nullif(btrim(coalesce(p_note, '')), '')
  )
  returning * into v_payment;

  v_old_status := v_order.status;
  -- Chỉ coi là đã cọc khi tổng đã thu đủ mức yêu cầu; thu thiếu vẫn được ghi nhận
  if (v_paid + v_amount) >= v_order.deposit_required then
    -- Đơn tạm dừng hoặc chưa qua duyệt bản quyền thì ở lại bước chờ, nhân viên xác nhận sau
    v_to_queue := v_order.status in ('pending', 'quoted') and not v_order.is_paused
      and not exists (select 1 from public.copyright_reviews r where r.order_id = p_order_id and r.result <> 'allowed');
    update public.print_orders
       set deposit_state = case when deposit_required > 0 then 'confirmed' else deposit_state end,
           deposit_txn_id = coalesce(v_txn, deposit_txn_id),
           status = case when v_to_queue then 'queued' else status end,
           confirmed_at = case when v_to_queue then coalesce(confirmed_at, v_now) else confirmed_at end,
           auto_cancel_at = case when status in ('pending', 'quoted') then null else auto_cancel_at end
     where id = p_order_id
     returning * into v_order;

    if v_order.status is distinct from v_old_status then
      insert into public.order_status_history (
        order_id, from_status, to_status, changed_by, change_source, reason
      ) values (
        p_order_id,
        v_old_status,
        v_order.status,
        v_actor,
        v_role_code,
        'Xác nhận thanh toán ' || v_payment.payment_code
      );
    end if;
  end if;

  return v_payment;
end;
$$;

create or replace function public.approve_refund_request(
  p_refund_id uuid,
  p_refund_txn_id text,
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_actor uuid := p_actor_id;
  v_role_code text;
  v_refund public.refund_requests%rowtype;
  v_txn text := btrim(coalesce(p_refund_txn_id, ''));
  v_buyer_name text;
  v_base_invoice_id uuid;
  v_adj_invoice public.invoices%rowtype;
  v_day text := to_char(v_now at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD');
begin
  if auth.role() is distinct from 'service_role' then
    v_actor := public.current_account_id();
  end if;

  select r.code into v_role_code
    from public.accounts a
    join public.roles r on r.id = a.role_id
   where a.id = v_actor and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'Chỉ nhân viên hoặc admin mới được duyệt hoàn tiền';
  end if;
  if not public.account_has_permission(v_actor, 'payments.collect') then
    raise exception 'Tài khoản của bạn chưa được cấp quyền thực hiện thao tác này' using errcode = '42501';
  end if;

  if length(v_txn) < 5 then
    raise exception 'Mã giao dịch hoàn tiền cần tối thiểu 5 ký tự';
  end if;

  select * into v_refund
    from public.refund_requests
   where id = p_refund_id
   for update;
  if not found then
    raise exception 'Không tìm thấy yêu cầu hoàn tiền';
  end if;
  if v_refund.status <> 'pending' then
    raise exception 'Yêu cầu hoàn tiền đã được xử lý trước đó';
  end if;

  if v_refund.amount > public.policy_value('staffRefundLimit', 50000) and not public.account_has_permission(v_actor, 'payments.refund') then
    raise exception 'Khoản hoàn vượt mức nhân viên được duyệt, cần Admin duyệt';
  end if;

  update public.refund_requests
     set status = 'paid',
         approved_by = v_actor,
         decided_at = v_now,
         paid_at = v_now,
         refund_txn_id = v_txn
   where id = p_refund_id
   returning * into v_refund;

  select c.customer_name into v_buyer_name
    from public.print_orders o
    join public.customers c on c.id = o.customer_id
   where o.id = v_refund.order_id;

  select i.id into v_base_invoice_id
    from public.invoices i
   where i.order_id = v_refund.order_id
     and i.status = 'issued'
   order by i.issued_at desc
   limit 1;

  -- total_amount lưu số dương theo CHECK (total_amount >= 0) của PR #185
  insert into public.invoices (
    invoice_code, order_id, adjusts_invoice_id, status,
    buyer_name, total_amount, issued_by, issued_at, note
  ) values (
    'HD-' || v_day || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    v_refund.order_id,
    v_base_invoice_id,
    'adjusted',
    coalesce(v_buyer_name, 'Khách hàng'),
    v_refund.amount,
    v_actor,
    v_now,
    'Điều chỉnh giảm theo yêu cầu hoàn tiền ' || v_refund.refund_code
  )
  returning * into v_adj_invoice;

  return jsonb_build_object(
    'refund', to_jsonb(v_refund),
    'adjustment_invoice', to_jsonb(v_adj_invoice)
  );
end;
$$;

create or replace function public.reject_refund_request(
  p_refund_id uuid,
  p_reason text,
  p_actor_id uuid default null
)
returns public.refund_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := p_actor_id;
  v_role_code text;
  v_clean_reason text := btrim(coalesce(p_reason, ''));
  v_refund public.refund_requests%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    v_actor := public.current_account_id();
  end if;

  select r.code into v_role_code
    from public.accounts a
    join public.roles r on r.id = a.role_id
   where a.id = v_actor and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'Chỉ nhân viên hoặc admin mới được từ chối yêu cầu hoàn tiền';
  end if;
  if not public.account_has_permission(v_actor, 'payments.collect') then
    raise exception 'Tài khoản của bạn chưa được cấp quyền thực hiện thao tác này' using errcode = '42501';
  end if;

  if length(v_clean_reason) < 5 then
    raise exception 'Vui lòng nhập lý do từ chối (tối thiểu 5 ký tự)';
  end if;

  select * into v_refund
    from public.refund_requests
   where id = p_refund_id
   for update;
  if not found then
    raise exception 'Không tìm thấy yêu cầu hoàn tiền';
  end if;
  if v_refund.status <> 'pending' then
    raise exception 'Yêu cầu hoàn tiền đã được xử lý trước đó';
  end if;

  update public.refund_requests
     set status = 'rejected',
         approved_by = v_actor,
         decided_at = now(),
         decision_note = v_clean_reason
   where id = p_refund_id
   returning * into v_refund;

  return v_refund;
end;
$$;

create or replace function public.issue_order_invoice(
  p_order_id uuid,
  p_buyer_name text,
  p_tax_code text default null,
  p_note text default null,
  p_actor_id uuid default null
)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_actor uuid := p_actor_id;
  v_role_code text;
  v_order public.print_orders%rowtype;
  v_paid numeric(12, 0);
  v_tax text := nullif(regexp_replace(coalesce(p_tax_code, ''), '[\s-]', '', 'g'), '');
  v_buyer text := btrim(coalesce(p_buyer_name, ''));
  v_invoice public.invoices%rowtype;
  v_day text := to_char(v_now at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD');
begin
  if auth.role() is distinct from 'service_role' then
    v_actor := public.current_account_id();
  end if;

  select r.code into v_role_code
    from public.accounts a
    join public.roles r on r.id = a.role_id
   where a.id = v_actor and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'Chỉ nhân viên hoặc admin mới được xuất hóa đơn';
  end if;
  if not public.account_has_permission(v_actor, 'payments.collect') then
    raise exception 'Tài khoản của bạn chưa được cấp quyền thực hiện thao tác này' using errcode = '42501';
  end if;

  if v_buyer = '' then
    raise exception 'Vui lòng nhập tên người mua hoặc công ty';
  end if;
  if v_tax is not null and v_tax !~ '^[0-9]{10}([0-9]{3})?$' then
    raise exception 'Mã số thuế cần gồm 10 hoặc 13 chữ số';
  end if;

  select * into v_order
    from public.print_orders
   where id = p_order_id
   for update;
  if not found then
    raise exception 'Không tìm thấy đơn hàng để xuất hóa đơn';
  end if;

  select coalesce(sum(amount), 0) into v_paid
    from public.payments
   where order_id = p_order_id and status = 'confirmed';

  if v_paid < v_order.total_amount then
    raise exception 'Đơn hàng chưa thu đủ tiền (đã thu %, tổng đơn %)', v_paid, v_order.total_amount;
  end if;

  insert into public.invoices (
    invoice_code, order_id, status, buyer_name, tax_code,
    total_amount, issued_by, issued_at, note
  ) values (
    'HD-' || v_day || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    p_order_id,
    'issued',
    v_buyer,
    v_tax,
    v_order.total_amount,
    v_actor,
    v_now,
    nullif(btrim(coalesce(p_note, '')), '')
  )
  returning * into v_invoice;

  return v_invoice;
end;
$$;

create or replace function public.replace_order_invoice(
  p_invoice_id uuid,
  p_reason text,
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_actor uuid := p_actor_id;
  v_role_code text;
  v_clean_reason text := btrim(coalesce(p_reason, ''));
  v_old public.invoices%rowtype;
  v_new public.invoices%rowtype;
  v_day text := to_char(v_now at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD');
begin
  if auth.role() is distinct from 'service_role' then
    v_actor := public.current_account_id();
  end if;

  select r.code into v_role_code
    from public.accounts a
    join public.roles r on r.id = a.role_id
   where a.id = v_actor and a.is_active;
  if v_role_code is distinct from 'staff' and v_role_code is distinct from 'admin' then
    raise exception 'Chỉ nhân viên hoặc admin mới được hủy và thay thế hóa đơn';
  end if;
  if not public.account_has_permission(v_actor, 'payments.collect') then
    raise exception 'Tài khoản của bạn chưa được cấp quyền thực hiện thao tác này' using errcode = '42501';
  end if;

  if length(v_clean_reason) < 5 then
    raise exception 'Vui lòng nhập lý do hủy hóa đơn (tối thiểu 5 ký tự)';
  end if;

  select * into v_old
    from public.invoices
   where id = p_invoice_id
   for update;
  if not found then
    raise exception 'Không tìm thấy hóa đơn';
  end if;
  if v_old.status <> 'issued' then
    raise exception 'Chỉ có thể thay thế hóa đơn ở trạng thái đã phát hành';
  end if;

  update public.invoices
     set status = 'voided',
         note = 'Đã hủy: ' || v_clean_reason
   where id = p_invoice_id
   returning * into v_old;

  insert into public.invoices (
    invoice_code, order_id, adjusts_invoice_id, status,
    buyer_name, tax_code, total_amount, issued_by, issued_at, note
  ) values (
    'HD-' || v_day || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    v_old.order_id,
    v_old.id,
    'issued',
    v_old.buyer_name,
    v_old.tax_code,
    v_old.total_amount,
    v_actor,
    v_now,
    'Thay thế ' || v_old.invoice_code || ': ' || v_clean_reason
  )
  returning * into v_new;

  return jsonb_build_object(
    'voided_invoice', to_jsonb(v_old),
    'replacement_invoice', to_jsonb(v_new)
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Chuyển trạng thái đơn (BUG-06, BUG-07, BUG-09, BUG-10, BUG-24)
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
  v_cfg jsonb;
  v_config_id uuid;
  v_actor uuid := p_actor_id;
  v_source text := p_change_source;
  v_allow_price_override boolean;
  v_new_total numeric(12, 0);
  v_new_deposit numeric(12, 0);
  v_refund numeric(12, 0);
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

  if v_source = 'customer' and auth.role() = 'service_role' and v_actor is not null
     and not exists (
       select 1
         from public.customers c
        where c.id = v_order.customer_id
          and c.account_id = v_actor
     ) then
    raise exception 'Bạn không có quyền thao tác trên đơn hàng này';
  end if;

  if p_expected_version is not null and v_order.version <> p_expected_version then
    raise exception 'Đơn hàng đã được cập nhật bởi người khác, vui lòng tải lại.' using errcode = '40001';
  end if;

  v_old_status := v_order.status;

  if p_action in ('update_config', 'pause', 'resume', 'cancel', 'confirm') and v_source in ('staff', 'admin') and v_actor is not null
     and not public.account_has_permission(v_actor, 'orders.confirm') then
    raise exception 'Tài khoản của bạn chưa được cấp quyền thực hiện thao tác này' using errcode = '42501';
  end if;

  if p_action = 'update_config' then
    if v_order.status not in ('pending', 'quoted') then
      raise exception 'Chỉ được sửa cấu hình khi đơn ở trạng thái chờ kiểm tra hoặc đã báo giá';
    end if;

    v_allow_price_override := (auth.role() = 'service_role') or (v_source in ('staff', 'admin'));

    if p_patch is not null then
      if v_allow_price_override then
        v_new_total := case
          when nullif(p_patch->>'total_amount', '') is not null
            then greatest(0, (p_patch->>'total_amount')::numeric)
          else v_order.total_amount
        end;
        v_new_deposit := case
          when nullif(p_patch->>'deposit_required', '') is not null
            then least(v_new_total, greatest(0, (p_patch->>'deposit_required')::numeric))
          when nullif(p_patch->>'total_amount', '') is not null and v_order.deposit_required > v_new_total
            then v_new_total
          else v_order.deposit_required
        end;

        update public.print_orders
           set due_at = coalesce(nullif(p_patch->>'due_at', '')::timestamptz, due_at),
               note = case when p_patch ? 'note' then nullif(btrim(coalesce(p_patch->>'note', '')), '') else note end,
               total_amount = v_new_total,
               deposit_required = v_new_deposit,
               deposit_state = case
                 when v_order.deposit_state <> 'confirmed' and nullif(p_patch->>'deposit_required', '') is not null then
                   case
                     when v_new_deposit = 0 then 'none'
                     when v_order.deposit_state = 'none' then 'unpaid'
                     else v_order.deposit_state
                   end
                 else v_order.deposit_state
               end
         where id = v_order.id
         returning * into v_order;
      else
        -- Khách gọi trực tiếp RPC: chỉ được đổi giờ hẹn và ghi chú, bỏ qua mọi trường tiền
        update public.print_orders
           set due_at = coalesce(nullif(p_patch->>'due_at', '')::timestamptz, due_at),
               note = case when p_patch ? 'note' then nullif(btrim(coalesce(p_patch->>'note', '')), '') else note end
         where id = v_order.id
         returning * into v_order;
      end if;

      if p_patch ? 'configs' and jsonb_typeof(p_patch->'configs') = 'array' then
        for v_cfg in select value from jsonb_array_elements(p_patch->'configs')
        loop
          if not v_allow_price_override then
            if v_cfg ?| array[
              'paper_size', 'print_side', 'color_mode', 'paper_type', 'paper_gsm',
              'page_range', 'selected_page_count', 'copies', 'binding_type',
              'cover_type', 'finishing_options'
            ] then
              raise exception 'Vui lòng cập nhật cấu hình in qua API để hệ thống tính lại giá';
            end if;
            continue;
          end if;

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
                 unit_price = case
                   when nullif(v_cfg->>'unit_price', '') is not null then greatest(0, (v_cfg->>'unit_price')::numeric)
                   else unit_price
                 end,
                 line_total = case
                   when nullif(v_cfg->>'line_total', '') is not null then greatest(0, (v_cfg->>'line_total')::numeric)
                   else line_total
                 end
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

    -- Đơn đã thu tiền thì tự lập yêu cầu hoàn, chờ người có quyền duyệt
    v_refund := public.cancel_refund_amount(v_order.id, v_old_status);
    if v_refund > 0 then
      insert into public.refund_requests (refund_code, order_id, amount, reason, requested_by)
      values (
        'HT-' || to_char(v_now at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
        v_order.id,
        v_refund,
        case when v_old_status = 'printing' then 'Hủy đơn đang in: ' else 'Hủy đơn chưa in: ' end || v_clean_reason,
        v_actor
      );
    end if;

  elsif p_action = 'confirm' then
    if v_source not in ('staff', 'admin') then
      raise exception 'Chỉ nhân viên hoặc admin mới xác nhận đơn hàng';
    end if;
    if v_order.status not in ('pending', 'quoted') then
      raise exception 'Chỉ xác nhận được đơn đang chờ kiểm tra hoặc đã báo giá';
    end if;
    if v_order.is_paused then
      raise exception 'Đơn đang tạm dừng, hãy tiếp tục đơn trước khi xác nhận';
    end if;
    if v_order.deposit_required > 0 and v_order.deposit_state <> 'confirmed' then
      raise exception 'Đơn chưa nhận đủ tiền đặt cọc';
    end if;
    if exists (select 1 from public.copyright_reviews r where r.order_id = v_order.id and r.result = 'rejected') then
      raise exception 'Tài liệu bị từ chối vì bản quyền';
    end if;
    if exists (select 1 from public.copyright_reviews r where r.order_id = v_order.id and r.result not in ('allowed', 'rejected')) then
      raise exception 'Tài liệu đang chờ duyệt bản quyền';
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
    if v_order.status not in ('pending', 'quoted') then
      raise exception 'Đơn hàng này không còn chờ đặt cọc';
    end if;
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

  -- Đã bỏ 'confirm_deposit' (dùng record_order_payment để có dòng thu tiền)
  -- và 'advance_status' (trạng thái in do hàng đợi, trạng thái giao do confirm_delivery quyết định).
  else
    raise exception 'Thao tác không hợp lệ: %', p_action;
  end if;

  return jsonb_build_object(
    'id', v_order.id,
    'order_code', v_order.order_code,
    'status', v_order.status,
    'version', v_order.version,
    'total_amount', v_order.total_amount,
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

-- Trạng thái in của đơn chỉ do hàng đợi đặt: queued → printing → completed
create or replace function public.set_order_print_status(p_order_id uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
begin
  select status into v_old from public.print_orders where id = p_order_id for update;
  if v_old = p_status then
    return;
  end if;
  if not ((p_status = 'printing' and v_old in ('confirmed', 'queued')) or (p_status = 'completed' and v_old = 'printing')) then
    raise exception 'Không thể chuyển đơn từ trạng thái hiện tại sang bước này';
  end if;
  update public.print_orders set status = p_status where id = p_order_id;
  insert into public.order_status_history (order_id, from_status, to_status, changed_by, change_source, reason)
  values (p_order_id, v_old, p_status, public.current_account_id(), coalesce(public.current_role_code(), 'system'), p_reason);
end;
$$;
revoke all on function public.set_order_print_status(uuid, text, text) from public, anon, authenticated;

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
  if not public.has_permission('production.manage') then
    raise exception 'Tài khoản của bạn chưa được cấp quyền điều phối hàng đợi in.' using errcode = '42501';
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
    perform public.set_order_print_status(v_order.id, 'printing', 'Bắt đầu in');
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
    perform public.set_order_print_status(v_order.id, 'completed', 'Đã in và gia công xong');
  end if;
  return v_next;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Không tự hủy đơn khách đã báo chuyển khoản (BUG-11)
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
       -- Khách đã báo chuyển khoản hoặc đã trả tiền thì để nhân viên xử lý, không tự hủy
       and o.deposit_state not in ('reported', 'confirmed')
       and not exists (select 1 from public.payments p where p.order_id = o.id and p.status = 'confirmed')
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

-- -----------------------------------------------------------------------------
-- 7. Cấp mã phiếu nhập kho ở database (BUG-03)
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
  v_month text := to_char(v_now at time zone 'Asia/Ho_Chi_Minh', 'YYMM');
  v_code text;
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
  if not public.account_has_permission(v_actor, 'inventory.manage') then
    raise exception 'Tài khoản của bạn chưa được cấp quyền thực hiện thao tác này' using errcode = '42501';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 then
    raise exception 'Phiếu nhập kho cần ít nhất 1 vật tư';
  end if;

  if not exists (select 1 from public.suppliers where id = p_supplier_id and is_active) then
    raise exception 'Nhà cung cấp không tồn tại hoặc đã ngừng hoạt động';
  end if;

  -- Mã phiếu cấp ở đây theo tháng; p_receipt_code giữ lại cho tương thích và không dùng nữa
  perform pg_advisory_xact_lock(hashtext('stock_receipt_code'));
  select 'PN-' || v_month || '-' || lpad((coalesce(max(split_part(r.receipt_code, '-', 3)::integer), 0) + 1)::text, 3, '0')
    into v_code
    from public.stock_receipts r
   where r.receipt_code ~ ('^PN-' || v_month || '-[0-9]{1,9}$');

  insert into public.stock_receipts (
    receipt_code, supplier_id, received_by, received_at, status,
    total_amount, invoice_number, note, confirmed_by, confirmed_at
  ) values (
    v_code,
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

-- -----------------------------------------------------------------------------
-- 8. Giới hạn tra cứu đơn sai: 10 lần trong 15 phút cho mỗi địa chỉ (BUG-20)
-- -----------------------------------------------------------------------------

create table public.order_lookup_attempts (
  id bigint generated always as identity primary key,
  client_key text not null,
  created_at timestamptz not null default now()
);
create index order_lookup_attempts_key_idx on public.order_lookup_attempts (client_key, created_at);
alter table public.order_lookup_attempts enable row level security;
revoke all on public.order_lookup_attempts from anon, authenticated;

-- Giữ một lượt trước khi tra cứu; tra đúng thì trả lại lượt. Trả null khi đã hết lượt.
create or replace function public.claim_order_lookup(p_client_key text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext('order_lookup:' || p_client_key));
  delete from public.order_lookup_attempts
   where client_key = p_client_key and created_at < now() - interval '15 minutes';
  if (select count(*) from public.order_lookup_attempts where client_key = p_client_key) >= 10 then
    return null;
  end if;
  insert into public.order_lookup_attempts (client_key) values (p_client_key) returning id into v_id;
  return v_id;
end;
$$;
create or replace function public.release_order_lookup(p_id bigint)
returns void language sql security definer set search_path = '' as $$
  delete from public.order_lookup_attempts where id = p_id;
$$;
revoke all on function public.claim_order_lookup(text) from public, anon, authenticated;
revoke all on function public.release_order_lookup(bigint) from public, anon, authenticated;
grant execute on function public.claim_order_lookup(text) to service_role;
grant execute on function public.release_order_lookup(bigint) to service_role;

-- -----------------------------------------------------------------------------
-- 9. Định lượng giấy khớp loại khách chọn: 70, 100, 160gsm (BUG-15)
-- -----------------------------------------------------------------------------

update public.print_configs set paper_gsm = 70 where paper_type = 'normal' and paper_gsm = 80;
update public.print_configs set paper_gsm = 100 where paper_type = 'thick' and paper_gsm in (80, 150);
update public.print_configs set paper_gsm = 160 where paper_type = 'thick' and paper_gsm = 300;
