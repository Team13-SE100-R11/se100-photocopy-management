"use client";

import { useState } from "react";
import { AddressInput, emptyAddress, formatAddress, type AddressValue } from "@/components/address/address-input";
import { ResponsiveDialog } from "@/components/responsive/responsive-dialog";
import { btnPrimary, btnSoft } from "@/components/ui-kit";
import type { NewCustomerInput } from "../dto";

const field =
  "h-10 w-full rounded-lg bg-muted px-3 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Form({ live, onSubmit }: { live: boolean; onSubmit: (v: NewCustomerInput) => void }) {
  const [v, setV] = useState<Omit<NewCustomerInput, "address">>({ name: "", phone: "", email: "", taxCode: "" });
  const [addr, setAddr] = useState<AddressValue>(emptyAddress);
  const set = (p: Partial<typeof v>) => setV((s) => ({ ...s, ...p }));
  const valid = v.name.trim() && /^[0-9 +]{9,14}$/.test(v.phone.trim());

  return (
    <form
      id="customer-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSubmit({ ...v, name: v.name.trim(), phone: v.phone.trim(), address: formatAddress(addr) });
      }}
      className="space-y-4"
    >
      <div>
        <label htmlFor="cf-name" className="mb-1.5 block text-sm font-medium">Tên khách hàng / Công ty *</label>
        <input id="cf-name" required value={v.name} onChange={(e) => set({ name: e.target.value })} className={field} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cf-phone" className="mb-1.5 block text-sm font-medium">Số điện thoại *</label>
          <input id="cf-phone" required inputMode="tel" value={v.phone} onChange={(e) => set({ phone: e.target.value })} className={field} />
        </div>
        <div>
          <label htmlFor="cf-email" className="mb-1.5 block text-sm font-medium">Email</label>
          <input id="cf-email" type="email" value={v.email} onChange={(e) => set({ email: e.target.value })} className={field} />
        </div>
        {!live && <div>
          <label htmlFor="cf-tax" className="mb-1.5 block text-sm font-medium">Mã số thuế (nếu xuất HĐ)</label>
          <input id="cf-tax" value={v.taxCode} onChange={(e) => set({ taxCode: e.target.value })} className={field} />
        </div>}
      </div>
      {/* Bảng customers chưa có cột mã số thuế và địa chỉ nên chỉ hiện ở chế độ mẫu */}
      {!live && <AddressInput label="Địa chỉ" value={addr} onChange={setAddr} />}
    </form>
  );
}

export function CustomerFormDialog({
  live,
  open,
  onClose,
  onSubmit,
}: {
  live: boolean;
  open: boolean;
  onClose: () => void;
  onSubmit: (v: NewCustomerInput) => void;
}) {
  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      title="Thêm khách hàng mới"
      description="Số điện thoại dùng để tra cứu khi lập đơn."
      footer={
        <>
          <button type="button" onClick={onClose} className={btnSoft}>Hủy</button>
          <button type="submit" form="customer-form" className={btnPrimary}>Lưu khách hàng</button>
        </>
      }
    >
      {open && <Form live={live} onSubmit={onSubmit} />}
    </ResponsiveDialog>
  );
}
