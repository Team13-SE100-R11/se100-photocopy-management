-- =============================================================================
-- #79, #81–#83, #175 – RPC nguyên tử cho Thanh toán, Hoàn tiền & Hóa đơn.
-- PHỤ THUỘC:
--   - 20261222000000_pricing.sql (từ PR #185: feat/14-pricing-data)
--   - 20261223000000_orders.sql
-- Lưu ý: invoices.total_amount trong PR #185 có CHECK (total_amount >= 0),
-- nên hóa đơn điều chỉnh giảm (status = 'adjusted') lưu số dương và đổi dấu
-- âm tại tầng TypeScript mapper (refund-rules.ts).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Mở rộng bảng của PR #185 cho ghi chú hóa đơn, mã GD hoàn & lọc DB (#175)
-- -----------------------------------------------------------------------------
alter table public.invoices
  add column if not exists note text null;

alter table public.refund_requests
  add column if not exists refund_txn_id varchar(100) null,
  add column if not exists decision_note text null;

create unique index if not exists uq_refund_requests_txn_id
  on public.refund_requests (refund_txn_id)
  where refund_txn_id is not null;

create index if not exists idx_invoices_status_issued
  on public.invoices (status, issued_at desc);

-- -----------------------------------------------------------------------------
-- 2. RPC 1: Ghi nhận thanh toán / đặt cọc / tất toán (#81)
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
  if p_kind = 'deposit' or (v_paid + v_amount) >= v_order.deposit_required then
    update public.print_orders
       set deposit_state = case when deposit_required > 0 then 'confirmed' else deposit_state end,
           deposit_txn_id = coalesce(v_txn, deposit_txn_id),
           status = case when status in ('pending', 'quoted') then 'queued' else status end,
           confirmed_at = case when status in ('pending', 'quoted') then coalesce(confirmed_at, v_now) else confirmed_at end,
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

revoke all on function public.record_order_payment(uuid, text, text, numeric, text, text, uuid) from public, anon;
grant execute on function public.record_order_payment(uuid, text, text, numeric, text, text, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. RPC 2: Duyệt hoàn tiền có khóa ngưỡng 50.000đ & sinh hóa đơn điều chỉnh (#82)
-- -----------------------------------------------------------------------------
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

  if v_refund.amount > 50000 and v_role_code <> 'admin' then
    raise exception 'Khoản hoàn trên 50.000đ cần Admin duyệt';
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

revoke all on function public.approve_refund_request(uuid, text, uuid) from public, anon;
grant execute on function public.approve_refund_request(uuid, text, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 4. RPC 3: Từ chối yêu cầu hoàn tiền (#82)
-- -----------------------------------------------------------------------------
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

revoke all on function public.reject_refund_request(uuid, text, uuid) from public, anon;
grant execute on function public.reject_refund_request(uuid, text, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. RPC 4: Phát hành hóa đơn cho đơn đã thu đủ tiền (#83)
-- -----------------------------------------------------------------------------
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

revoke all on function public.issue_order_invoice(uuid, text, text, text, uuid) from public, anon;
grant execute on function public.issue_order_invoice(uuid, text, text, text, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6. RPC 5: Hủy và thay thế hóa đơn (không xóa hóa đơn cũ) (#83)
-- -----------------------------------------------------------------------------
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

revoke all on function public.replace_order_invoice(uuid, text, uuid) from public, anon;
grant execute on function public.replace_order_invoice(uuid, text, uuid) to authenticated, service_role;
