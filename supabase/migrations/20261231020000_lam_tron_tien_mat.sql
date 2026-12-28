-- Tổng đơn không còn làm tròn; chỉ khoản thu tiền mặt được làm tròn lên 1.000đ.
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
  -- Tiền mặt làm tròn lên 1.000đ; chuyển khoản/QR giữ nguyên số tiền
  if p_method = 'cash' and v_amount > 0 then
    v_amount := ceil(v_amount / 1000) * 1000;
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

  -- Được thu dư đúng phần làm tròn của khoản tiền mặt cuối
  if v_amount > (case when p_method = 'cash'
                      then ceil((v_order.total_amount - v_paid) / 1000) * 1000
                      else v_order.total_amount - v_paid end) then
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
