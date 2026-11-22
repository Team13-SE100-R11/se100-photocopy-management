"use client";

import { Banknote, CheckCircle2, Package, Wallet } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  ReceiveDialog,
  StockAlerts,
  StockOverview,
  StockTable,
} from "@/modules/inventory/components";
import { stockRepository } from "@/modules/inventory/repositories";
import { nextReceiptCode, stockLevel } from "@/modules/inventory/services";
import { PaymentDialog, SettlementTable } from "@/modules/pricing/components";
import { initialSettlements } from "@/modules/pricing/services";

type Tab = "stock" | "settlement";

/** view "payments": nhân viên chỉ thấy thanh toán & giao nhận, không có kho vật tư */
export function InventoryWorkspace({ view = "full" }: { view?: "full" | "payments" }) {
  const paymentsOnly = view === "payments";
  const [tabState, setTab] = useState<Tab>("stock");
  const tab: Tab = paymentsOnly ? "settlement" : tabState;
  const [stock, setStock] = useState(() => stockRepository.list());
  const [settlements, setSettlements] = useState(initialSettlements);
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
      "flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
      active ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground/80 hover:bg-card",
    );

  return (
    <>
      <PageHero
        icon={paymentsOnly ? Wallet : Package}
        eyebrow={paymentsOnly ? "Vận hành chi nhánh • BM8 / BM9" : "Vận hành chi nhánh • BM6 / BM8 / BM9"}
        title={paymentsOnly ? "Thanh toán & Giao nhận" : "Kho vật tư & Thanh toán, Giao nhận"}
        description={paymentsOnly ? "Thu tiền, xuất hóa đơn và bàn giao thành phẩm cho khách." : "Theo dõi xuất nhập tồn vật tư, thanh toán và giao nhận của chi nhánh."}
      >
        {!paymentsOnly && (
        <div role="tablist" aria-label="Phân hệ" className="flex gap-1 rounded-xl bg-primary/5 p-1.5">
          <button
            role="tab"
            type="button"
            aria-selected={tab === "stock"}
            onClick={() => setTab("stock")}
            className={tabCls(tab === "stock")}
          >
            <Package className="size-4" />
            Kho vật tư tiêu hao (BM6)
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={tab === "settlement"}
            onClick={() => setTab("settlement")}
            className={tabCls(tab === "settlement")}
          >
            <Banknote className="size-4" />
            Thanh toán & Giao nhận (BM8, BM9)
            {pending > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-red-600 text-xs font-bold text-white">
                {pending}
              </span>
            )}
          </button>
        </div>
        )}
      </PageHero>

      {message && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg bg-emerald-100 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          <CheckCircle2 className="size-5" />
          {message}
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
        <SettlementTable
          rows={settlements}
          onCollect={(code) => setPay((p) => ({ code, n: p.n + 1 }))}
          onHandover={(code) => {
            setSettlements((rs) => rs.map((r) => (r.code === code ? { ...r, handover: "done" } : r)));
            setMessage(`${code}: khách đã xác nhận nhận đủ tài liệu (dữ liệu mẫu).`);
          }}
        />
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
            `${code}: đã ghi nhận thu đủ tiền (${method === "cash" ? "tiền mặt" : "chuyển khoản"})${invoice ? ", đã yêu cầu xuất hóa đơn VAT" : ""} (dữ liệu mẫu).`,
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
            `Đã lập phiếu ${r.receiptCode}: nhập ${r.lines.length} hạng mục từ ${r.supplier} (dữ liệu mẫu, chưa ghi vào hệ thống).`,
          );
        }}
      />
    </>
  );
}
