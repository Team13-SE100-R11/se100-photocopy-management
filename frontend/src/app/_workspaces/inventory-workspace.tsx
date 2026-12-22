"use client";

import { Banknote, CheckCircle2, Package, Plus, Wallet } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { formatVnd } from "@/lib/format";
import { isLive } from "@/lib/mock-config";
import { cn } from "@/lib/utils";
import { orderRepository } from "@/modules/orders/repositories";
import {
  acknowledgeStockAlertAction,
  createStockReceiptAction,
  listInventoryStateAction,
  upsertSupplierAction,
  upsertSupplyAction,
} from "@/modules/inventory/actions";
import {
  ReceiveDialog,
  StockAlerts,
  StockOverview,
  StockTable,
  SupplyDialog,
} from "@/modules/inventory/components";
import type { StockItem, SupplierRecord, SupplierUpsertInput, SupplyUpsertInput } from "@/modules/inventory/dto";
import { stockRepository } from "@/modules/inventory/repositories";
import { nextReceiptCode, stockLevel } from "@/modules/inventory/services";
import {
  confirmDepositPaymentAction,
  issueInvoiceAction,
  listSettlementsAction,
  recordPaymentAction,
} from "@/modules/pricing/actions";
import { PaymentDialog, SettlementTable } from "@/modules/pricing/components";
import type { SettlementRow } from "@/modules/pricing/dto";
import { settlementRepository } from "@/modules/pricing/repositories";
import type { PendingDepositRow } from "@/modules/pricing/repositories/supabase";

type Tab = "stock" | "settlement";

/** view "payments": nhân viên chỉ thấy thanh toán & giao nhận, không có kho vật tư */
export function InventoryWorkspace({ view = "full" }: { view?: "full" | "payments" }) {
  const paymentsOnly = view === "payments";
  const liveInventory = isLive("inventory") && !paymentsOnly;
  const livePricing = isLive("pricing");
  const [tabState, setTab] = useState<Tab>("stock");
  const tab: Tab = paymentsOnly ? "settlement" : tabState;
  const [stock, setStock] = useState<StockItem[]>(() => (liveInventory ? [] : stockRepository.list()));
  const [liveSuppliers, setLiveSuppliers] = useState<SupplierRecord[]>([]);
  const [settlements, setSettlements] = useState<SettlementRow[]>(() => (livePricing ? [] : settlementRepository.list()));
  const [pendingDeposits, setPendingDeposits] = useState<PendingDepositRow[]>([]);
  const [dialog, setDialog] = useState<{ open: boolean; codes: string[]; n: number }>({
    open: false,
    codes: stockRepository.list()[0] ? [stockRepository.list()[0].code] : [],
    n: 0,
  });
  const [crudDialog, setCrudDialog] = useState<{ open: boolean; mode: "supply" | "supplier"; n: number }>({
    open: false,
    mode: "supply",
    n: 0,
  });
  const [receiptSeq, setReceiptSeq] = useState(7);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pay, setPay] = useState<{ code: string | null; n: number }>({ code: null, n: 0 });

  const reloadInventory = useCallback(async () => {
    if (!liveInventory) return;
    const res = await listInventoryStateAction();
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setStock(res.data.supplies);
    setLiveSuppliers(res.data.suppliers);
  }, [liveInventory]);

  useEffect(() => {
    if (!liveInventory) return;
    let cancelled = false;
    void (async () => {
      const res = await listInventoryStateAction();
      if (cancelled) return;
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setStock(res.data.supplies);
      setLiveSuppliers(res.data.suppliers);
    })();
    return () => {
      cancelled = true;
    };
  }, [liveInventory]);

  const reloadSettlements = useCallback(async () => {
    if (!livePricing) return;
    const res = await listSettlementsAction();
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setSettlements(res.data.settlements);
    setPendingDeposits(res.data.pendingDeposits);
  }, [livePricing]);

  useEffect(() => {
    if (!livePricing) return;
    let cancelled = false;
    void (async () => {
      const res = await listSettlementsAction();
      if (cancelled) return;
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setSettlements(res.data.settlements);
      setPendingDeposits(res.data.pendingDeposits);
    })();
    return () => {
      cancelled = true;
    };
  }, [livePricing]);

  const pending = settlements.filter((s) => s.handover !== "done").length;
  // Nút chung: gợi ý nhập các vật tư đang thấp; nút theo dòng: chỉ vật tư đó
  const openReceive = (code?: string) => {
    if (!stock.length) {
      setErrorMsg("Chưa có vật tư nào trong kho. Hãy thêm vật tư trước.");
      return;
    }
    const low = stock.filter((i) => stockLevel(i) !== "ok").map((i) => i.code);
    const codes = code ? [code] : low.length ? low : [stock[0].code];
    setDialog((d) => ({ open: true, codes, n: d.n + 1 }));
  };

  const handleAcknowledge = async (item: StockItem) => {
    if (!liveInventory || !item.alertId) return;
    setErrorMsg(null);
    const res = await acknowledgeStockAlertAction(item.alertId);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setMessage(`Đã tiếp nhận cảnh báo tồn thấp cho ${item.name}.`);
    await reloadInventory();
  };

  const handleSaveSupply = async (input: SupplyUpsertInput) => {
    setErrorMsg(null);
    if (liveInventory) {
      const res = await upsertSupplyAction(input);
      if (!res.ok) throw new Error(res.error);
      setMessage(`Đã lưu vật tư ${input.code} – ${input.name}.`);
      await reloadInventory();
      return;
    }
    setStock((st) => [
      {
        code: input.code,
        name: input.name,
        unit: input.unit,
        kind: input.kind,
        opening: input.initialQty ?? 0,
        received: 0,
        issued: 0,
        minLevel: input.minLevel,
        maxLevel: input.maxLevel,
        alertEnabled: input.alertEnabled,
        receiveUnit: { label: input.receiveUnitLabel, factor: input.receiveFactor },
        unitCost: input.unitCost,
      },
      ...st,
    ]);
    setMessage(`Đã thêm vật tư ${input.code} – ${input.name}.`);
  };

  const handleSaveSupplier = async (input: SupplierUpsertInput) => {
    setErrorMsg(null);
    if (liveInventory) {
      const res = await upsertSupplierAction(input);
      if (!res.ok) throw new Error(res.error);
      setMessage(`Đã lưu nhà cung cấp ${res.data.name}.`);
      await reloadInventory();
      return;
    }
    setMessage(`Đã ghi nhận nhà cung cấp ${input.name} (chế độ dữ liệu mẫu).`);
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

      {errorMsg && (
        <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {errorMsg}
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
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCrudDialog((d) => ({ open: true, mode: "supplier", n: d.n + 1 }))}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-card px-3.5 text-sm font-medium ring-1 ring-border hover:bg-muted"
            >
              <Plus className="size-4" />
              Thêm nhà cung cấp
            </button>
            <button
              type="button"
              onClick={() => setCrudDialog((d) => ({ open: true, mode: "supply", n: d.n + 1 }))}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              <Plus className="size-4" />
              Thêm vật tư
            </button>
          </div>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <StockAlerts
              items={stock}
              onReceive={openReceive}
              onAcknowledge={liveInventory ? (it) => void handleAcknowledge(it) : undefined}
            />
            <div className="xl:pt-10">
              <StockOverview items={stock} onReceive={() => openReceive()} />
            </div>
          </div>
          <StockTable items={stock} onReceive={openReceive} />
        </>
      ) : (
        <>
          <DepositQueue
            liveDeposits={livePricing ? pendingDeposits : undefined}
            onConfirmLive={
              livePricing
                ? async (d, txnId) => {
                    setErrorMsg(null);
                    const res = await confirmDepositPaymentAction({
                      orderId: d.orderId,
                      amount: d.deposit,
                      externalTxnId: txnId,
                    });
                    if (!res.ok) {
                      setErrorMsg(res.error);
                      return;
                    }
                    setMessage(`${d.code}: đã xác nhận nhận cọc ${formatVnd(d.deposit)}, đơn đã vào hàng đợi in.`);
                    await reloadSettlements();
                  }
                : undefined
            }
            onDone={setMessage}
          />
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
        onConfirm={async ({ code, method, invoice, txnId }) => {
          setErrorMsg(null);
          if (livePricing) {
            const target = settlements.find((r) => r.code === code);
            if (!target?.id) return;
            const remaining = Math.max(0, target.total - target.paid);
            const res = await recordPaymentAction({
              orderId: target.id,
              kind: target.paid > 0 ? "balance" : "full",
              method: method === "cash" ? "cash" : "bank_transfer",
              amount: remaining,
              externalTxnId: txnId,
              note: invoice ? "Khách yêu cầu xuất hóa đơn VAT" : undefined,
            });
            if (!res.ok) {
              setErrorMsg(res.error);
              return;
            }
            let invSuffix = "";
            if (invoice && target.detail?.taxCode) {
              const invRes = await issueInvoiceAction({
                orderId: target.id,
                buyerName: target.customer,
                taxCode: target.detail.taxCode,
              });
              invSuffix = invRes.ok ? `, đã xuất hóa đơn ${invRes.data.no}` : `, chưa xuất hóa đơn (${invRes.error})`;
            } else if (invoice) {
              invSuffix = ", đã ghi nhận yêu cầu xuất hóa đơn VAT";
            }
            setPay((p) => ({ ...p, code: null }));
            setMessage(
              `${code}: đã ghi nhận thu đủ tiền (${method === "cash" ? "tiền mặt" : "chuyển khoản"})${invSuffix}.`,
            );
            await reloadSettlements();
            return;
          }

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
        suppliers={liveInventory ? liveSuppliers.map((s) => s.name) : undefined}
        initialCodes={dialog.codes}
        receiptCode={nextReceiptCode(receiptSeq)}
        onClose={() => setDialog((d) => ({ ...d, open: false }))}
        onSubmit={async (r) => {
          setErrorMsg(null);
          if (liveInventory) {
            const supplier = liveSuppliers.find((s) => s.name === r.supplier);
            if (!supplier) {
              setErrorMsg("Chưa chọn nhà cung cấp hợp lệ trong cơ sở dữ liệu.");
              return;
            }
            const supplyIdByCode: Record<string, string> = {};
            for (const it of stock) {
              if (it.id) supplyIdByCode[it.code] = it.id;
            }
            const res = await createStockReceiptAction(r, supplier.id, supplyIdByCode);
            if (!res.ok) {
              setErrorMsg(res.error);
              return;
            }
            setReceiptSeq((n) => n + 1);
            setDialog((d) => ({ ...d, open: false }));
            setMessage(`Đã lưu phiếu nhập ${res.data.receiptCode} (${formatVnd(res.data.totalAmount)}) từ ${r.supplier}.`);
            await reloadInventory();
            return;
          }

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

      <SupplyDialog
        key={`crud-${crudDialog.n}`}
        open={crudDialog.open}
        mode={crudDialog.mode}
        onClose={() => setCrudDialog((d) => ({ ...d, open: false }))}
        onSaveSupply={handleSaveSupply}
        onSaveSupplier={handleSaveSupplier}
      />
    </>
  );
}

/** Tiền cọc khách báo đã chuyển: nhân viên đối chiếu tài khoản ngân hàng, nhập mã giao dịch rồi xác nhận để đơn vào hàng đợi in */
function DepositQueue({
  liveDeposits,
  onConfirmLive,
  onDone,
}: {
  liveDeposits?: PendingDepositRow[];
  onConfirmLive?: (row: PendingDepositRow, txnId: string) => Promise<void>;
  onDone: (m: string) => void;
}) {
  const saved = useSyncExternalStore(
    orderRepository.subscribe,
    orderRepository.getSavedSnapshot,
    orderRepository.getServerSavedSnapshot,
  );
  const rows = liveDeposits
    ? liveDeposits.map((d) => ({
        code: d.code,
        customer: d.customer,
        phone: d.phone,
        deposit: d.deposit,
        depositState: d.depositState,
        depositAt: d.depositAt,
        raw: d,
      }))
    : saved
        .filter((o) => o.deposit && o.depositState !== "confirmed" && o.copyright !== "rejected")
        .map((o) => ({
          code: o.code,
          customer: o.customer ?? "",
          phone: o.phone ?? "",
          deposit: o.deposit ?? 0,
          depositState: o.depositState ?? "unpaid",
          depositAt: o.depositAt,
          raw: undefined as PendingDepositRow | undefined,
        }));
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
                <p className="font-bold tabular-nums">{formatVnd(o.deposit)}</p>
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
                  if (o.raw && onConfirmLive) {
                    void onConfirmLive(o.raw, v.trim());
                    return;
                  }
                  orderRepository.updateDepositState(o.code, "confirmed", v.trim());
                  onDone(`${o.code}: đã xác nhận nhận cọc ${formatVnd(o.deposit)}, đơn đã vào hàng đợi in.`);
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
