"use client";

import { useEffect, useRef, useState } from "react";
import { inputCls } from "@/components/ui-kit";
import { formatVnd, roundCash } from "@/lib/format";
import type { SettlementRow } from "@/modules/pricing/dto";
import { loadCounterSummary, submitCounterDelivery, type CounterSummary } from "../actions";
import { unwrap } from "@/lib/action-result";

export function CounterDelivery({ row, orderId, onClose, onDone }: {
  row: SettlementRow;
  orderId: string;
  onClose: () => void;
  onDone: (receipt: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [summary, setSummary] = useState<CounterSummary>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [request] = useState(() => crypto.randomUUID());

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    let active = true;
    unwrap(loadCounterSummary(orderId)).then((data) => {
      if (!active) return;
      if (data && data.items.length === 0) {
        setError("Đơn chưa có tài liệu in để bàn giao.");
      } else if (!data?.items.some((i) => i.remaining > 0)) {
        setError("Đơn chưa đủ sản lượng hoặc không còn bản chờ giao.");
      } else setSummary(data);
    }).catch(() => { if (active) setError("Không tải được dữ liệu giao nhận."); });
    return () => { active = false; modal.close(); };
  }, [orderId]);

  return (
    <dialog ref={dialog} aria-labelledby="pickup-title" onCancel={(event) => {
      event.preventDefault();
      if (!busy) onClose();
    }} className="m-auto max-h-[90dvh] w-[min(94vw,32rem)] rounded-2xl bg-card p-5 text-foreground shadow-xl backdrop:bg-black/40">
      <h2 id="pickup-title" className="text-lg font-semibold">Bàn giao tại quầy · {row.code}</h2>
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      {!summary && !error && <p role="status">Đang kiểm tra số dư và sản lượng…</p>}
      <form onSubmit={async (event) => {
        event.preventDefault();
        if (!summary || busy) return;
        const form = new FormData(event.currentTarget);
        const quantities = Object.fromEntries(summary.items.map((i) => [i.id, Number(form.get(i.id))]));
        if (!Object.values(quantities).some((q) => q > 0)) {
          setError("Chọn ít nhất một bản để giao.");
          return;
        }
        setBusy(true);
        setError("");
        try {
          const result = await unwrap(submitCounterDelivery({
            orderId, request, expected: summary, quantities,
            receiver: String(form.get("receiver")), phone: String(form.get("phone")),
            cash: form.has("cash") ? summary.due : 0,
          }));
          if (result.receipt) onDone(result.receipt);
          else setError(result.error ?? "Không ghi được phiếu.");
        } catch {
          setError("Chưa nhận được phản hồi. Thử lại cùng phiếu này, không thu tiền thêm.");
        } finally {
          setBusy(false);
        }
      }}>
        {summary && <fieldset disabled={busy} className="mt-4 space-y-4 text-sm">
          <label className="block">Người nhận<input required pattern=".*\S.*" maxLength={150} name="receiver" defaultValue={row.customer} className={inputCls} /></label>
          <label className="block">Số điện thoại (nếu có)<input type="tel" name="phone" defaultValue={row.detail?.contact} className={inputCls} /></label>
          <p className="font-semibold">Số bản giao đợt này</p>
          {summary.items.filter((i) => i.remaining > 0).map((i) => (
            <label key={i.id} className="flex items-center justify-between gap-3">
              <span className="min-w-0 break-words">{i.label} · còn {i.remaining} bản</span>
              <input className={inputCls + " max-w-24"} type="number" required name={i.id} min={0} max={i.remaining} defaultValue={i.remaining} />
            </label>
          ))}
          {summary.due > 0 ? (
            <label className="block rounded-lg bg-muted p-3">
              <input type="checkbox" name="cash" required /> Đã thu đủ {formatVnd(roundCash(summary.due))} tiền mặt còn lại của cả đơn
              <span className="mt-1 block text-xs">Nếu khách chuyển khoản, hãy đóng phiếu và xác nhận qua Thu tiền trước khi bàn giao.</span>
            </label>
          ) : <p className="font-medium">Đã thanh toán đủ</p>}
        </fieldset>}
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" disabled={busy} onClick={onClose} className="px-3">Đóng</button>
          {summary && <button disabled={busy} className="rounded-lg bg-primary px-4 py-2 text-primary-foreground">{busy ? "Đang lưu…" : "Xác nhận bàn giao"}</button>}
        </div>
      </form>
    </dialog>
  );
}
