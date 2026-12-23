-- =============================================================================
-- Dữ liệu khởi tạo cho dự án Supabase DEMO: bảng giá, máy in, nhà cung cấp, vật tư, tồn đầu kỳ.
--
-- KHÔNG tạo tài khoản, khách hàng hay đơn hàng (khác với seed.sql, chỉ dùng cho local/CI/dev).
-- Điều kiện: đã áp đủ migration và đã có ít nhất một tài khoản Admin đang hoạt động.
-- Chạy lại nhiều lần được: dữ liệu đã có thì giữ nguyên, không ghi đè và không cộng thêm tồn kho.
-- Tên nhà cung cấp, số điện thoại và đơn giá là số liệu mẫu.
-- =============================================================================
begin;

do $$
declare
  v_admin uuid;
  v_version uuid;
  v_supplier uuid;
  v_items jsonb;
begin
  select a.id into v_admin
    from public.accounts a
    join public.roles r on r.id = a.role_id
   where r.code = 'admin' and a.is_active
   order by a.created_at
   limit 1;
  if v_admin is null then
    raise exception 'Chưa có tài khoản Admin đang hoạt động. Hãy tạo Admin trước khi nạp dữ liệu.';
  end if;

  -- 1. Bảng giá phiên bản 1. Quy tắc chỉ thêm được khi còn draft, thêm xong mới chuyển active.
  if not exists (select 1 from public.price_versions) then
    insert into public.price_versions (version_no, status, effective_from, note, created_by)
    values (1, 'draft', current_date, 'Bảng giá khởi tạo', v_admin)
    returning id into v_version;

    insert into public.price_rules (price_version_id, rule_type, rule_key, value, unit, qty_min, qty_max, description)
    values
      (v_version, 'base',      'A4:color',           2000, 'đ/trang', null, null, 'A4 in màu, giấy thường'),
      (v_version, 'base',      'A4:bw',               300, 'đ/trang', null, null, 'A4 trắng đen, giấy thường'),
      (v_version, 'base',      'A3:color',           4000, 'đ/trang', null, null, 'A3 in màu, giấy thường'),
      (v_version, 'base',      'A3:bw',               600, 'đ/trang', null, null, 'A3 trắng đen, giấy thường'),
      (v_version, 'paper',     'ford80',                1, 'hệ số',   null, null, 'Giấy thường 70gsm'),
      (v_version, 'paper',     'couche150',           1.5, 'hệ số',   null, null, 'Giấy dày 100gsm'),
      (v_version, 'paper',     'couche300',           2.5, 'hệ số',   null, null, 'Giấy bìa 160gsm'),
      (v_version, 'finishing', 'spiral',            10000, 'đ/cuốn',  null, null, 'Đóng gáy lò xo'),
      (v_version, 'finishing', 'glue',              15000, 'đ/cuốn',  null, null, 'Đóng gáy keo'),
      (v_version, 'finishing', 'plastic',            4000, 'đ/tờ',    null, null, 'Ép plastic'),
      (v_version, 'finishing', 'trim',                  0, 'đ/bản',   null, null, 'Cắt viền (miễn phí)'),
      (v_version, 'qty_tier',  'tier1',                 1, 'hệ số',   1,    99,   'Dưới 100 trang'),
      (v_version, 'qty_tier',  'tier2',              0.95, 'hệ số',   100,  499,  '100–499 trang'),
      (v_version, 'qty_tier',  'tier3',               0.9, 'hệ số',   500,  null, 'Từ 500 trang'),
      (v_version, 'surcharge', 'urgent_pct',           20, '%',       null, null, 'Phụ phí đơn gấp'),
      (v_version, 'surcharge', 'file_edit_fee',     20000, 'đ/tệp',   null, null, 'Phí chỉnh định dạng tệp'),
      (v_version, 'setting',   'rounding_unit',       100, 'đ',       null, null, 'Làm tròn đơn giá'),
      (v_version, 'setting',   'quote_hold_minutes',   30, 'phút',    null, null, 'Hiệu lực báo giá');

    update public.price_versions set status = 'active' where id = v_version;
  end if;

  -- 2. Máy in, tất cả ở trạng thái sẵn sàng
  insert into public.printers (code, name, printer_type, status, location, asset_code, supports_color, supports_a3)
  values
    ('MAY01', 'Canon iR2625 (đen trắng)',    'mono_laser',   'ready', 'Quầy 1', 'TS-MAY01', false, false),
    ('MAY02', 'Ricoh MP C3004 (màu)',        'color_laser',  'ready', 'Quầy 1', 'TS-MAY02', true,  true),
    ('MAY03', 'Epson L15150 (phun màu A3)',  'inkjet',       'ready', 'Quầy 2', 'TS-MAY03', true,  true),
    ('MAY04', 'HP DesignJet T630 (khổ lớn)', 'large_format', 'ready', 'Kho',    'TS-MAY04', true,  true),
    ('MAY05', 'Brother HL-L2366 (dự phòng)', 'mono_laser',   'ready', 'Quầy 2', 'TS-MAY05', false, false)
  on conflict (code) do nothing;

  -- 3. Nhà cung cấp
  insert into public.suppliers (supplier_code, name, phone, note)
  values
    ('NCC01', 'Nhà cung cấp giấy (mẫu)',            '0900000101', 'Dữ liệu demo'),
    ('NCC02', 'Nhà cung cấp mực và vật tư (mẫu)',   '0900000102', 'Dữ liệu demo')
  on conflict (supplier_code) do nothing;

  -- 4. Vật tư. VT-A4-DA80 và VT-A3-IK70 là hai mã giao diện dùng để tự trừ giấy khi in xong (#109).
  insert into public.supplies
    (supply_code, name, category, paper_size, spec, unit, conversion_pages_per_unit,
     receive_unit_label, receive_factor, min_threshold, max_threshold, default_supplier_id, unit_cost)
  select v.code, v.name, v.category, v.paper_size, v.spec, v.unit, v.pages,
         v.receive_label, v.factor, v.min_t, v.max_t, s.id, v.cost
    from (values
      ('VT-A4-DA80',  'Giấy A4 Double A 70gsm',        'paper',   'A4', '500 tờ/ram',    'ream',      500,       'Thùng (5 ram)',   5, 5, 40, 'NCC01',  345000),
      ('VT-A3-IK70',  'Giấy A3 IK Plus 70gsm',         'paper',   'A3', '500 tờ/ram',    'ream',      500,       'Thùng (5 ram)',   5, 2, 10, 'NCC01',  780000),
      ('VT-BIA-A4',   'Giấy bìa A4 160gsm',            'paper',   'A4', '250 tờ/ram',    'ream',      250,       'Ram (250 tờ)',    1, 1,  6, 'NCC01',  310000),
      ('VT-MK-C6100', 'Hộp mực màu Cyan',              'toner',   null, 'TN-619C',       'cartridge', null::int, 'Ống',             1, 2,  8, 'NCC02', 1950000),
      ('VT-LX-12MM',  'Lò xo gáy xoắn nhựa 12mm',      'binding', null, '100 chiếc/hộp', 'box',       null,      'Hộp',             1, 5, 30, 'NCC02',   95000),
      ('VT-EP-A4',    'Màng ép plastic A4 (80 mic)',   'cover',   null, '100 tờ/xấp',    'piece',     null,      'Xấp',             1, 8, 40, 'NCC02',   65000)
    ) as v(code, name, category, paper_size, spec, unit, pages, receive_label, factor, min_t, max_t, supplier, cost)
    join public.suppliers s on s.supplier_code = v.supplier
  on conflict (supply_code) do nothing;

  -- 5. Tồn đầu kỳ, nhập qua RPC để có phiếu nhập và lịch sử biến động khớp với số tồn.
  --    RPC chỉ nhận p_actor_id khi vai trò là service_role; cài đặt này chỉ có hiệu lực trong giao dịch.
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  if not exists (select 1 from public.stock_receipts where receipt_code = 'PN-DAUKY-01') then
    select id into v_supplier from public.suppliers where supplier_code = 'NCC01';
    select jsonb_agg(jsonb_build_object('supply_id', s.id, 'quantity', q.qty, 'unit_cost', s.unit_cost) order by s.supply_code)
      into v_items
      from public.supplies s
      join (values ('VT-A4-DA80', 5), ('VT-A3-IK70', 1), ('VT-BIA-A4', 4)) as q(code, qty) on q.code = s.supply_code;
    perform public.confirm_stock_receipt('PN-DAUKY-01', v_supplier, null, now(), 'Tồn đầu kỳ', v_items, '{}'::jsonb, v_admin);
  end if;

  if not exists (select 1 from public.stock_receipts where receipt_code = 'PN-DAUKY-02') then
    select id into v_supplier from public.suppliers where supplier_code = 'NCC02';
    select jsonb_agg(jsonb_build_object('supply_id', s.id, 'quantity', q.qty, 'unit_cost', s.unit_cost) order by s.supply_code)
      into v_items
      from public.supplies s
      join (values ('VT-MK-C6100', 4), ('VT-LX-12MM', 14), ('VT-EP-A4', 22)) as q(code, qty) on q.code = s.supply_code;
    perform public.confirm_stock_receipt('PN-DAUKY-02', v_supplier, null, now(), 'Tồn đầu kỳ', v_items, '{}'::jsonb, v_admin);
  end if;
end;
$$;

commit;
