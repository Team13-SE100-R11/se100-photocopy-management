"use client";

import { Banknote, CheckCircle2, Package, Wallet } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { useState, useSyncExternalStore } from "react";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { orderRepository } from "@/modules/orders/repositories";
import {
  ReceiveDialog,
  StockAlerts,
  StockOverview,
  StockTable,
} from "@/modules/inventory/components";
import { stockRepository } from "@/modules/inventory/repositories";
import { nextReceiptCode, stockLevel } from "@/modules/inventory/services";
import { PaymentDialog, SettlementTable } from "@/modules/pricing/components";
import { settlementRepository } from "@/modules/pricing/repositories";

type Tab = "stock" | "settlement";

/** view "payments": nhân viên chỉ thấy thanh toán & giao nhận, không có kho vật tư */
export function InventoryWorkspace({ view = "full" }: { view?: "full" | "payments" }) {
  const paymentsOnly = view === "payments";
  const [tabState, setTab] = useState<Tab>("stock");
  const tab: Tab = paymentsOnly ? "settlement" : tabState;
  const [stock, setStock] = useState(() => stockRepository.list());
  const [settlements, setSettlements] = useState(() => settlementRepository.list());
  const [dialog, setDialog] = useState<{ open: boolean; codes: string[]; n: number }>({
    open: false,
    codes: [stockRepository.list()[0].code],
    n: 0,
  });
  const [receiptSeq, setReceiptSeq] = useState(7);
  const [message, setMessage] = useState<string | null>(null);
  const [pay, setPay] = useState<{ code: string | null; n: number }>({ code: null, n: 0 });

  const pending = settlements.filter((s) => s.handover !== "done").length;
  // Nút chung: gợi ý nhập các vật tư đang thấp; nút theo dòng: chỉ vật tư đó
  const openReceive = (code?: string) => {
    const low = stock.filter((i) => stockLevel(i) !== "ok").map((i) => i.code);
    const codes = code ? [code] : low.length ? low : [stock[0].code];
    setDialog((d) => ({ open: true, codes, n: d.n + 1 }));
  };

  const tabCls = (active: boolean) =>
    cn(
      "flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:flex-initial sm:px-4",
      active ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground/80 hover:bg-card",
    );

  return (
    <>
      <PageHero
        icon={paymentsOnly ? Wallet : Package}
        eyebrow="Vận hành chi nhánh"
        title={paymentsOnly ? "Thanh toán & Giao nhận" : "Kho vật tư & Thanh toán, Giao nhận"}
      >
      </PageHero>
      {!paymentsOnly && (
        <div role="tablist" aria-label="Phân hệ" className="flex flex-wrap gap-1 rounded-xl bg-primary/5 p-1.5">
          <button
            role="tab"
            type="button"
            aria-selected={tab === "stock"}
            onClick={() => setTab("stock")}
            className={tabCls(tab === "stock")}
          >
            <Package className="size-4 shrink-0" />
            Kho vật tư tiêu hao
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={tab === "settlement"}
            onClick={() => setTab("settlement")}
            className={tabCls(tab === "settlement")}
          >
            <Banknote className="size-4 shrink-0" />
            Thanh toán & Giao nhận
            {pending > 0 && (
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-red-600 text-xs font-bold text-white">
                {pending}
              </span>
            )}
          </button>
        </div>
      )}

      {message && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg bg-emerald-100 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          <CheckCircle2 className="size-5 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {tab === "stock" ? (
        <>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <StockAlerts items={stock} onReceive={openReceive} />
            <div className="xl:pt-10">
              <StockOverview items={stock} onReceive={() => openReceive()} />
            </div>
          </div>
          <StockTable items={stock} onReceive={openReceive} />
        </>
      ) : (
        <>
          <DepositQueue onDone={setMessage} />
          <SettlementTable
            rows={settlements}
            onCollect={(code) => setPay((p) => ({ code, n: p.n + 1 }))}
            onHandover={(code) => {
              setSettlements((rs) => rs.map((r) => (r.code === code ? { ...r, handover: "done" } : r)));
              setMessage(`${code}: khách đã xác nhận nhận đủ tài liệu.`);
            }}
          />
        </>
      )}

      <PaymentDialog
        key={`pay-${pay.n}`}
        row={settlements.find((r) => r.code === pay.code) ?? null}
        onClose={() => setPay((p) => ({ ...p, code: null }))}
        onConfirm={({ code, method, invoice }) => {
          setSettlements((rs) =>
            rs.map((r) => (r.code === code ? { ...r, paid: r.total } : r)),
          );
          setPay((p) => ({ ...p, code: null }));
          setMessage(
            `${code}: đã ghi nhận thu đủ tiền (${method === "cash" ? "tiền mặt" : "chuyển khoản"})${invoice ? ", đã yêu cầu xuất hóa đơn VAT" : ""}.`,
          );
        }}
      />

      <ReceiveDialog
        key={dialog.n}
        open={dialog.open}
        items={stock}
        initialCodes={dialog.codes}
        receiptCode={nextReceiptCode(receiptSeq)}
        onClose={() => setDialog((d) => ({ ...d, open: false }))}
        onSubmit={(r) => {
          setStock((st) =>
            st.map((i) => {
              const line = r.lines.filter((l) => l.code === i.code);
              const add = line.reduce((n, l) => n + l.quantity * i.receiveUnit.factor, 0);
              const cfg = r.settings[i.code];
              return {
                ...i,
                received: i.received + add,
                ...(line.length ? { unitCost: line[line.length - 1].unitCost } : {}),
                ...(cfg ?? {}),
              };
            }),
          );
          setReceiptSeq((n) => n + 1);
          setDialog((d) => ({ ...d, open: false }));
          setMessage(
            `Đã lập phiếu ${r.receiptCode}: nhập ${r.lines.length} hạng mục từ ${r.supplier}.`,
          );
        }}
      />
    </>
  );
}

/** Tiền cọc khách báo đã chuyển: nhân viên đối chiếu tài khoản ngân hàng, nhập mã giao dịch rồi xác nhận để đơn vào hàng đợi in */
function DepositQueue({ onDone }: { onDone: (m: string) => void }) {
  const saved = useSyncExternalStore(
    orderRepository.subscribe,
    orderRepository.getSavedSnapshot,
    orderRepository.getServerSavedSnapshot,
  );
  const rows = saved.filter((o) => o.deposit && o.depositState !== "confirmed" && o.copyright !== "rejected");
  const [txn, setTxn] = useState<Record<string, string>>({});
  if (!rows.length) return null;
  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <h2 className="text-lg font-semibold">Tiền cọc chờ xác nhận ({rows.length})</h2>
      <ul className="mt-3 divide-y divide-border">
        {rows.map((o) => {
          const v = txn[o.code] ?? "";
          return (
            <li key={o.code} className="flex flex-col items-stretch gap-3 py-3 text-sm sm:flex-row sm:flex-wrap sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-mono font-semibold text-primary">{o.code}</p>
                <p className="text-muted-foreground">{o.customer} • {o.phone}</p>
              </div>
              <div className="flex items-center justify-between sm:block sm:text-right">
                <p className="font-bold tabular-nums">{formatVnd(o.deposit ?? 0)}</p>
                <p className={o.depositState === "reported" ? "text-xs font-medium text-amber-700" : "text-xs text-muted-foreground"}>
                  {o.depositState === "reported" ? `Khách báo đã chuyển ${o.depositAt ?? ""}` : "Khách chưa chuyển"}
                </p>
              </div>
              <input
                aria-label={`Mã giao dịch cọc ${o.code}`}
                value={v}
                onChange={(e) => setTxn((t) => ({ ...t, [o.code]: e.target.value.toUpperCase() }))}
                placeholder="Mã giao dịch"
                className="h-10 w-full rounded-lg bg-muted px-3 font-mono text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-44"
              />
              <button
                type="button"
                disabled={v.trim().length < 6}
                onClick={() => {
                  orderRepository.updateDepositState(o.code, "confirmed", v.trim());
                  onDone(`${o.code}: đã xác nhận nhận cọc ${formatVnd(o.deposit ?? 0)}, đơn đã vào hàng đợi in.`);
                }}
                className="min-h-10 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50 sm:w-auto"
              >
                Xác nhận đã nhận cọc
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
