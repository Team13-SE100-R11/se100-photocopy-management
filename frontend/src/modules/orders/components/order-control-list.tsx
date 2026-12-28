"use client";

import { Ban, PauseCircle, PlayCircle } from "lucide-react";
import { useState } from "react";
import { formatVnd } from "@/lib/format";
import { canCancelOrder, canPauseOrder, type TrackedOrder } from "../services";
import type { OrderControl } from "./use-order-controls";

/** Số đơn hiện thêm mỗi lần */
const PAGE = 15;

const digits = (s: string) => s.replace(/\D/g, "");

/** Tạm dừng, tiếp tục hoặc hủy đơn thật; dùng chung cho màn hình hàng đợi */
export function OrderControlList({ orders, busy, onSubmit }: { orders: TrackedOrder[]; busy: boolean; onSubmit: (code: string, action: OrderControl, reason?: string) => Promise<boolean> }) {
  const [pending, setPending] = useState<{ code: string; type: "pause" | "cancel" } | null>(null);
  const [reason, setReason] = useState("");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const active = orders.filter((o) => o.dbStatus !== "cancelled" && o.dbStatus !== "delivered");
  const q = query.trim().toLowerCase();
  const found = active.filter(
    (o) => !q || o.code.toLowerCase().includes(q.replace(/^#/, "")) || (o.customer ?? "").toLowerCase().includes(q) || (digits(q).length >= 3 && digits(o.phone ?? "").includes(digits(q))),
  );
  const pendingPaid = pending?.type === "cancel" ? orders.find((o) => o.code === pending.code)?.amountPaid ?? 0 : 0;
  const confirmAction = async () => {
    if (!pending || !(await onSubmit(pending.code, pending.type, reason))) return;
    setPending(null);
    setReason("");
  };
  if (!active.length) return null;
  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <h2 className="text-lg font-semibold">Điều phối đơn trực tuyến & tại quầy ({active.length})</h2>
      {active.length > PAGE && (
        <input
          type="search"
          aria-label="Tìm đơn cần điều phối"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }}
          placeholder="Tìm theo mã đơn, tên hoặc số điện thoại"
          className="mt-3 h-10 w-full rounded-lg bg-muted px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-sm"
        />
      )}
      <ul className="mt-3 divide-y divide-border text-sm">
        {found.slice(0, shown).map((o) => (
          <li key={o.code} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="font-mono font-semibold text-primary">
                {o.code}
                {o.isPaused && (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 font-sans text-xs text-amber-800">
                    Tạm dừng
                  </span>
                )}
              </p>
              <p className="text-muted-foreground">{o.customer} • {o.title}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {o.dbStatus && canPauseOrder(o.dbStatus, !!o.isPaused) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => { setPending({ code: o.code, type: "pause" }); setReason(""); }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-amber-50 px-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                >
                  <PauseCircle className="size-3.5" />
                  Tạm dừng
                </button>
              )}
              {o.isPaused && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onSubmit(o.code, "resume")}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <PlayCircle className="size-3.5" />
                  Tiếp tục
                </button>
              )}
              {o.dbStatus && canCancelOrder(o.dbStatus, "staff") && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => { setPending({ code: o.code, type: "cancel" }); setReason(""); }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-red-50 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  <Ban className="size-3.5" />
                  Hủy đơn
                </button>
              )}
            </div>
          </li>
        ))}
        {found.length === 0 && <li className="py-3 text-muted-foreground">Không tìm thấy đơn phù hợp.</li>}
      </ul>
      {found.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + PAGE)} className="mt-3 h-9 rounded-lg bg-primary/10 px-3.5 text-sm font-medium text-primary hover:bg-primary/15">
          Xem thêm ({found.length - shown} đơn)
        </button>
      )}
      {pending && (
        <div className="mt-3 space-y-2 rounded-xl bg-muted/60 p-3 text-sm">
          <p className="font-medium">
            {pending.type === "pause" ? `Tạm dừng đơn ${pending.code}` : `Hủy đơn ${pending.code}`}
          </p>
          {pendingPaid > 0 && (
            <p className="text-amber-800">
              Khách đã trả {formatVnd(pendingPaid)}. Sau khi hủy, hệ thống lập yêu cầu hoàn tiền chờ duyệt (trừ phần đã in, nếu có).
            </p>
          )}
          <input
            aria-label="Lý do thao tác đơn"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Nhập lý do (tối thiểu 3 ký tự)..."
            className="h-9 w-full rounded-md bg-card px-3 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy || reason.trim().length < 3}
              onClick={() => void confirmAction()}
              className="h-9 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              Xác nhận
            </button>
            <button
              type="button"
              onClick={() => { setPending(null); setReason(""); }}
              className="h-9 rounded-lg bg-card px-3.5 text-xs font-medium ring-1 ring-border"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
