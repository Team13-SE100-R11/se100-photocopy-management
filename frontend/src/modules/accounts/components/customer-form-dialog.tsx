"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { NewCustomerInput } from "../dto";

const field =
  "h-10 w-full rounded-lg bg-primary/5 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Form({ onClose, onSubmit }: { onClose: () => void; onSubmit: (v: NewCustomerInput) => void }) {
  const [v, setV] = useState<NewCustomerInput>({ name: "", phone: "", email: "", taxCode: "" });
  const set = (p: Partial<NewCustomerInput>) => setV((s) => ({ ...s, ...p }));
  const valid = v.name.trim() && /^[0-9 +]{9,14}$/.test(v.phone.trim());

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSubmit({ ...v, name: v.name.trim(), phone: v.phone.trim() });
      }}
      className="space-y-4 p-5"
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 id="cust-title" className="text-lg font-semibold">Thêm khách hàng mới (BM7)</h2>
          <p className="text-sm text-muted-foreground">Số điện thoại dùng để tra cứu khi lập đơn.</p>
        </div>
        <button type="button" aria-label="Đóng" onClick={onClose} className="grid size-8 place-items-center rounded-md hover:bg-muted">
          <X className="size-4" />
        </button>
      </header>
      <div>
        <label htmlFor="cf-name" className="mb-1.5 block text-sm text-muted-foreground">Tên khách hàng / Công ty *</label>
        <input id="cf-name" required value={v.name} onChange={(e) => set({ name: e.target.value })} className={field} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cf-phone" className="mb-1.5 block text-sm text-muted-foreground">Số điện thoại *</label>
          <input id="cf-phone" required inputMode="tel" value={v.phone} onChange={(e) => set({ phone: e.target.value })} className={field} />
        </div>
        <div>
          <label htmlFor="cf-email" className="mb-1.5 block text-sm text-muted-foreground">Email</label>
          <input id="cf-email" type="email" value={v.email} onChange={(e) => set({ email: e.target.value })} className={field} />
        </div>
        <div>
          <label htmlFor="cf-tax" className="mb-1.5 block text-sm text-muted-foreground">Mã số thuế (nếu xuất HĐ)</label>
          <input id="cf-tax" value={v.taxCode} onChange={(e) => set({ taxCode: e.target.value })} className={field} />
        </div>
      </div>
      <footer className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="h-10 rounded-lg bg-muted px-4 text-sm font-medium hover:bg-muted/70">Hủy</button>
        <button type="submit" disabled={!valid} className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
          Lưu khách hàng
        </button>
      </footer>
    </form>
  );
}

export function CustomerFormDialog({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (v: NewCustomerInput) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="cust-title"
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/40"
    >
      {open && <Form onClose={onClose} onSubmit={onSubmit} />}
    </dialog>
  );
}
