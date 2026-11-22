"use client";

import {
  Building2,
  Mail,
  MessageSquare,
  Phone,
  ReceiptText,
  Store,
  UserPlus,
  UserSearch,
  Award,
  X,
} from "lucide-react";
import { useState } from "react";
import type { Customer, IntakeSource } from "../dto";
import { customers } from "../services";
import { IntakeSection, Segment } from "./intake-section";

export function CustomerSection({
  source,
  onSourceChange,
  customer,
  onCustomerChange,
}: {
  source: IntakeSource;
  onSourceChange: (s: IntakeSource) => void;
  customer: Customer | null;
  onCustomerChange: (c: Customer | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: "", phone: "" });

  const q = query.trim().toLowerCase();
  const matches = customers.filter(
    (c) =>
      !q ||
      c.phone.replace(/\s/g, "").includes(q.replace(/\s/g, "")) ||
      c.name.toLowerCase().includes(q),
  );

  const createCustomer = () => {
    if (!draft.name.trim() || !draft.phone.trim()) return;
    onCustomerChange({
      id: `new-${Date.now()}`,
      name: draft.name.trim(),
      phone: draft.phone.trim(),
      email: "",
      invoice: false,
      points: 0,
      noShowCount: 0,
    });
    setCreating(false);
    setDraft({ name: "", phone: "" });
  };

  return (
    <IntakeSection
      step="01"
      title="Thông tin khách hàng (BM7)"
      subtitle="Xác định nguồn tiếp nhận & áp dụng chính sách khách quen"
    >
      <div className="max-w-md">
        <Segment
          label="Nguồn tiếp nhận"
          value={source}
          onChange={onSourceChange}
          options={[
            { value: "counter", label: "Khách trực tiếp tại quầy", icon: <Store className="size-4" /> },
            { value: "remote", label: "Khách đặt từ xa (Zalo/Web)", icon: <MessageSquare className="size-4" /> },
          ]}
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <div className="relative min-w-60 flex-1">
          <UserSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            aria-label="Tìm khách hàng theo SĐT hoặc tên"
            placeholder="Nhập SĐT hoặc tên khách hàng..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 120)}
            className="h-11 w-full rounded-lg bg-primary/5 pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {open && (
            <ul className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-lg bg-popover p-1 shadow-lg ring-1 ring-foreground/10">
              {matches.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onCustomerChange(c);
                      setCreating(false);
                      setQuery("");
                      setOpen(false);
                    }}
                    className="flex w-full flex-col rounded-md px-3 py-2 text-left text-sm hover:bg-primary/5"
                  >
                    <span className="font-medium">{c.name}</span>
                    <span className="text-xs text-muted-foreground">{c.phone}</span>
                  </button>
                </li>
              ))}
              {matches.length === 0 && (
                <li className="px-3 py-2 text-sm text-muted-foreground">
                  Không tìm thấy – bấm &quot;Khách mới&quot; để tạo.
                </li>
              )}
            </ul>
          )}
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary/10 px-5 text-sm font-medium text-primary hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <UserPlus className="size-4" />
          Khách mới
        </button>
      </div>

      {creating && (
        <div className="mt-3 grid gap-3 rounded-lg bg-primary/5 p-4 sm:grid-cols-[1fr_1fr_auto]">
          <input
            aria-label="Tên khách hàng"
            placeholder="Tên khách hàng"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            className="h-10 rounded-lg bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <input
            aria-label="Số điện thoại"
            placeholder="Số điện thoại"
            inputMode="tel"
            value={draft.phone}
            onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
            className="h-10 rounded-lg bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <button
            type="button"
            onClick={createCustomer}
            disabled={!draft.name.trim() || !draft.phone.trim()}
            className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            Lưu
          </button>
        </div>
      )}

      {customer ? (
        <div className="mt-4 flex flex-wrap items-center gap-4 rounded-lg bg-primary/5 p-4">
          <span className="grid size-12 place-items-center rounded-lg bg-primary/10 text-primary">
            <Building2 className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{customer.name}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                <Award className="size-3" />
                {customer.points.toLocaleString("vi-VN")} điểm
              </span>
              {customer.noShowCount >= 2 && (
                <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">Bỏ đơn {customer.noShowCount} lần</span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="size-3.5" />
                {customer.phone}
              </span>
              {customer.email && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="size-3.5" />
                  {customer.email}
                </span>
              )}
              {customer.invoice && (
                <span className="inline-flex items-center gap-1.5">
                  <ReceiptText className="size-3.5" />
                  Xuất HĐ VAT
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Bỏ chọn khách hàng"
            onClick={() => onCustomerChange(null)}
            className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-primary/10"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <p className="mt-4 rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          Chưa chọn khách hàng. Tìm theo SĐT hoặc tạo khách mới.
        </p>
      )}
    </IntakeSection>
  );
}
