-- =============================================================================
-- #212 – Bảo vệ giá đơn phía server:
--   1. Thu hồi quyền ghi trực tiếp print_orders / print_files / print_configs của khách (RLS).
--      Toàn bộ luồng tạo và sửa đơn đều đi qua API server + RPC SECURITY DEFINER.
--   2. Cập nhật transition_print_order:
--      - Kiểm tra quyền sở hữu khi service_role truyền v_source = 'customer' và v_actor khác null.
--      - Nhánh update_config: bỏ qua mọi trường tiền (total_amount, deposit_required,
--        deposit_state, unit_price, line_total) khi người gọi là khách (không phải
--        service_role, staff hay admin).
--      - Chặn khách gọi trực tiếp RPC để đổi thông số ảnh hưởng giá (phải đi qua
--        API server để hệ thống tính lại giá).
--      - Trả thêm total_amount trong jsonb kết quả để API/test đối chiếu.
-- =============================================================================

drop policy if exists print_orders_insert_own on public.print_orders;
drop policy if exists print_files_write_own_open on public.print_files;
drop policy if exists print_files_delete_own_open on public.print_files;
drop policy if exists print_configs_write_own_open on public.print_configs;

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
  v_allow_price_override boolean;
  v_new_total numeric(12, 0);
  v_new_deposit numeric(12, 0);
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

revoke all on function public.transition_print_order(text, text, integer, text, uuid, text, jsonb) from public, anon;
grant execute on function public.transition_print_order(text, text, integer, text, uuid, text, jsonb) to authenticated, service_role;
