-- Quy tắc tiền, trạng thái đơn, quyền và kho sửa theo báo cáo kiểm thử 28/12/2026.
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

create temp table t (k text primary key, v uuid);
grant all on t to authenticated, service_role;

create function pg_temp.id(p_key text) returns uuid language sql as $$ select v from t where k = p_key $$;
-- Đổi phiên: 'service' là server, còn lại là tài khoản đăng nhập
create function pg_temp.login(p_who text) returns void language plpgsql as $$
begin
  if p_who = 'service' then
    perform set_config('request.jwt.claim.role', 'service_role', true),
            set_config('request.jwt.claim.sub', '', true),
            set_config('request.jwt.claims', '{"role":"service_role"}', true);
  else
    perform set_config('request.jwt.claim.role', 'authenticated', true),
            set_config('request.jwt.claim.sub', pg_temp.id(p_who || '_uid')::text, true),
            set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', pg_temp.id(p_who || '_uid'))::text, true);
  end if;
end;
$$;
create function pg_temp.make_order(p_key text, p_total int, p_deposit int) returns void language plpgsql as $$
declare
  v uuid;
begin
  insert into public.print_orders(order_code, channel, customer_id, status, total_amount, deposit_required, deposit_state, auto_cancel_at)
    values ('DH-991229-' || lpad((select count(*) from t)::text, 3, '0'), 'online', pg_temp.id('customer'), 'pending', p_total, p_deposit,
            'none', now() + interval '24 hours')
    returning id into v;
  insert into t values (p_key, v);
end;
$$;
create function pg_temp.act(p_key text, p_action text, p_reason text default null) returns jsonb language sql as $$
  select public.transition_print_order((select order_code from public.print_orders where id = pg_temp.id(p_key)), p_action, null, p_reason, pg_temp.id('admin'), 'admin', null);
$$;

do $$
declare
  who text;
  uid uuid;
  acc uuid;
begin
  foreach who in array array['admin', 'staff'] loop
    uid := gen_random_uuid();
    insert into auth.users(id, email) values (uid, who || '-rules@example.test');
    insert into public.accounts(username, role_id, auth_user_id) select 'rules-' || who, r.id, uid from public.roles r where r.code = who returning id into acc;
    insert into t values (who || '_uid', uid), (who, acc);
  end loop;
  insert into public.customers(customer_code, customer_name, phone) values ('RULES1', 'Khách thử', '0900000991') returning id into acc;
  insert into t values ('customer', acc);
end;
$$;

select pg_temp.login('service');
select pg_temp.make_order('dep', 500000, 250000);
select pg_temp.make_order('free', 100000, 0);
select pg_temp.make_order('late', 300000, 150000);
select pg_temp.make_order('late2', 300000, 150000);
select pg_temp.make_order('part', 300000, 150000);
select pg_temp.make_order('review', 300000, 150000);

-- Cọc
select throws_like($$ select pg_temp.act('dep', 'confirm') $$, 'Đơn chưa nhận đủ tiền đặt cọc%', 'chưa cọc thì không xác nhận được');
select public.record_order_payment(pg_temp.id('dep'), 'deposit', 'cash', 1000, null, null, pg_temp.id('admin'));
select is((select deposit_state::text from public.print_orders where id = pg_temp.id('dep')), 'none', 'trả 1.000đ chưa phải đủ cọc');
select pg_temp.act('dep', 'pause', 'Chờ khách trả lời');
select public.record_order_payment(pg_temp.id('dep'), 'deposit', 'cash', 249000, null, null, pg_temp.id('admin'));
select is((select deposit_state::text from public.print_orders where id = pg_temp.id('dep')), 'confirmed', 'trả đủ mức cọc thì xác nhận cọc');

select is((select status::text from public.print_orders where id = pg_temp.id('dep')), 'pending', 'thu đủ cọc không tự đưa đơn đang tạm dừng vào hàng đợi');
with f as (
  insert into public.print_files(file_code, order_id, source_type, original_name, file_format, external_url)
    values ('RULES1', pg_temp.id('review'), 'external_link', 'sach.pdf', 'pdf', 'https://drive.google.com/x') returning id
)
insert into public.copyright_reviews(order_id, file_id, requested_pages) select pg_temp.id('review'), id, 10 from f;
select public.record_order_payment(pg_temp.id('review'), 'deposit', 'cash', 150000, null, null, pg_temp.id('admin'));
select throws_like($$ select pg_temp.act('review', 'confirm') $$, 'Tài liệu đang chờ duyệt bản quyền%', 'đơn chờ duyệt bản quyền không vào hàng đợi dù đã cọc');

-- Trạng thái đơn
select throws_like($$ select pg_temp.act('dep', 'confirm') $$, 'Đơn đang tạm dừng%', 'đơn tạm dừng không xác nhận được');
select pg_temp.act('dep', 'resume');
select throws_like($$ select pg_temp.act('dep', 'advance_status') $$, 'Thao tác không hợp lệ%', 'không nhảy trạng thái trực tiếp');
select throws_like($$ select pg_temp.act('dep', 'confirm_deposit') $$, 'Thao tác không hợp lệ%', 'không xác nhận cọc khi không có khoản thu');
select lives_ok($$ select pg_temp.act('dep', 'confirm') $$, 'đủ cọc thì xác nhận được');
select throws_like($$ select pg_temp.act('free', 'report_deposit') $$, '%không yêu cầu đặt cọc%', 'đơn không cọc thì không báo cọc');

-- Hoàn tiền
select throws_like(
  $$ insert into public.refund_requests(refund_code, order_id, amount, reason) values ('HTRULES1', pg_temp.id('dep'), 250001, 'Thử') $$,
  'Số tiền hoàn vượt quá%', 'không hoàn nhiều hơn số đã thu');
select pg_temp.act('dep', 'cancel', 'Khách đổi ý');
select is((select amount::int from public.refund_requests where order_id = pg_temp.id('dep') and status = 'pending'),
  250000 - public.policy_value('unprintedCancelFee', 0)::int, 'hủy đơn đã cọc tự lập yêu cầu hoàn');
select throws_like($$ select pg_temp.act('dep', 'report_deposit') $$, '%không còn chờ đặt cọc%', 'đơn đã hủy không báo cọc được');
select pg_temp.act('free', 'cancel', 'Khách đổi ý');
select is((select count(*)::int from public.refund_requests where order_id = pg_temp.id('free')), 0, 'đơn chưa trả tiền không sinh yêu cầu hoàn');

-- Tự hủy
select pg_temp.act('late', 'report_deposit');
select public.record_order_payment(pg_temp.id('part'), 'deposit', 'cash', 1000, null, null, pg_temp.id('admin'));
select public.auto_cancel_unconfirmed_orders(now() + interval '25 hours');
select is((select status::text from public.print_orders where id = pg_temp.id('late')), 'pending', 'không tự hủy đơn khách đã báo chuyển khoản');
select is((select status::text from public.print_orders where id = pg_temp.id('part')), 'pending', 'không tự hủy đơn đã thu tiền');
select is((select status::text from public.print_orders where id = pg_temp.id('late2')), 'cancelled', 'vẫn tự hủy đơn quá hạn chưa báo cọc');

-- Giới hạn tra cứu
select is((select count(public.claim_order_lookup('rules-ip'))::int from generate_series(1, 12)), 10, 'tối đa 10 lần tra sai trong 15 phút');
select isnt(public.claim_order_lookup('rules-other'), null, 'địa chỉ khác không bị ảnh hưởng');

-- Quyền của nhân viên
delete from public.role_permissions rp using public.roles r, public.permissions p
 where r.id = rp.role_id and p.id = rp.permission_id and r.code = 'staff' and p.code in ('payments.collect', 'inventory.manage', 'production.manage', 'orders.confirm');
insert into public.suppliers(supplier_code, name, phone) values ('NCCRULES', 'NCC thử', '0900000992');
insert into public.supplies(supply_code, name, category, paper_size, unit) values ('VTRULES', 'Giấy A4 70gsm', 'paper', 'A4', 'ream');
insert into t select 'supplier', id from public.suppliers where supplier_code = 'NCCRULES';
insert into t select 'supply', id from public.supplies where supply_code = 'VTRULES';

select pg_temp.login('staff');
set local role authenticated;
select throws_ok($$ insert into public.payments(payment_code, order_id, kind, method, amount, status) values ('X', pg_temp.id('late'), 'deposit', 'cash', 1, 'confirmed') $$, '42501', null, 'nhân viên không ghi thẳng bảng thu tiền');
select throws_ok($$ update public.print_orders set total_amount = 1 where id = pg_temp.id('late') $$, '42501', null, 'nhân viên không sửa thẳng đơn hàng');
select throws_ok($$ delete from public.order_status_history $$, '42501', null, 'nhân viên không xóa được lịch sử');
select is(public.has_permission('payments.collect'), false, 'quyền đã gỡ thì has_permission trả false');
select throws_ok($$ select public.record_order_payment(pg_temp.id('late'), 'deposit', 'cash', 1000) $$, '42501', null, 'gỡ quyền thu tiền thì không thu được');
select throws_ok($$ select public.create_refund_request(pg_temp.id('late'), 1000, 'Thử hoàn') $$, '42501', null, 'gỡ quyền thu tiền thì không lập yêu cầu hoàn');
select throws_ok($$ select public.confirm_stock_receipt(null, pg_temp.id('supplier'), p_items => jsonb_build_array(jsonb_build_object('supply_id', pg_temp.id('supply'), 'quantity', 1, 'unit_cost', 1000))) $$, '42501', null, 'gỡ quyền kho thì không nhập kho');
select throws_ok($$ select public.start_queue_entry(gen_random_uuid(), gen_random_uuid()) $$, '42501', null, 'gỡ quyền sản xuất thì không đẩy máy');
select throws_ok($$ select public.transition_print_order((select order_code from public.print_orders where id = pg_temp.id('late')), 'update_config', p_patch => '{"total_amount": 1, "deposit_required": 0}') $$, '42501', null, 'gỡ quyền xác nhận đơn thì không đổi được giá');
reset role;
select is((select total_amount::int from public.print_orders where id = pg_temp.id('late')), 300000, 'giá đơn giữ nguyên sau khi bị từ chối');

-- Mã phiếu nhập kho
select pg_temp.login('admin');
create temp table receipts as
select (public.confirm_stock_receipt(null, pg_temp.id('supplier'), p_items => jsonb_build_array(jsonb_build_object('supply_id', pg_temp.id('supply'), 'quantity', 1, 'unit_cost', 1000)))).receipt_code
  from generate_series(1, 2);
select is((select count(distinct receipt_code)::int from receipts), 2, 'hai phiếu nhập trong tháng có mã khác nhau');
select matches((select min(receipt_code) from receipts), '^PN-\d{4}-\d{3}$', 'mã phiếu nhập đúng mẫu');
select is((select current_qty::int from public.supplies where supply_code = 'VTRULES'), 2, 'nhập hai phiếu thì tồn tăng hai lần');
select is((select array_length(public.my_permissions(), 1) > 0), true, 'admin có danh sách quyền');

select * from finish();
rollback;
