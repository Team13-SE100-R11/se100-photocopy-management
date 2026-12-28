"use client";

import { Banknote, CheckCircle2, Clock3, Package, PhoneCall, Plus, Wallet } from "lucide-react";
import { CounterDelivery } from "@/modules/delivery/components/counter-delivery";
import { PageHero } from "@/components/layout/page-hero";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { formatVnd } from "@/lib/format";
import { isLive } from "@/lib/mock-config";
import { buildPickupDueAt, getSavedOrders, getServerSavedOrders, setOrderAbandoned, setOrderPayment, setOrderStep, subscribeOrders, trackedOrders, type TrackedOrder } from "@/modules/orders/services";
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
import { confirmOrderAbandoned, getDeliveryState, getNoShowCount, getServerDeliveryState, recordPickupContact, subscribeDelivery, syncPickupReminders, pickupWaitingSince, type PickupContactLog } from "@/modules/delivery/services";
import { Field, inputCls } from "@/components/ui-kit";
import { confirmAbandonedOrderForAdmin, listPickupFollowupsForStaff, recordPickupContactForOrder } from "@/modules/delivery/actions";
import type { SettlementRow } from "@/modules/pricing/dto";
import { settlementRepository } from "@/modules/pricing/repositories";
import type { PendingDepositRow } from "@/modules/pricing/repositories/supabase";
import { unwrap } from "@/lib/action-result";

type Tab = "stock" | "settlement";

/** view "payments": nhân viên chỉ thấy thanh toán & giao nhận, không có kho vật tư */
export function InventoryWorkspace({ view = "full", role = "admin" }: { view?: "full" | "payments"; role?: "admin" | "staff" }) {
  const paymentsOnly = view === "payments";
  const liveInventory = isLive("inventory") && !paymentsOnly;
  const livePricing = isLive("pricing");
  const [pickup, setPickup] = useState<SettlementRow | null>(null);
  const [tabState, setTab] = useState<Tab>("stock");
  const tab: Tab = paymentsOnly ? "settlement" : tabState;
  const [stock, setStock] = useState<StockItem[]>(() => (liveInventory ? [] : stockRepository.list()));
  const [liveSuppliers, setLiveSuppliers] = useState<SupplierRecord[]>([]);
  const [liveSettlements, setLiveSettlements] = useState<SettlementRow[]>([]);
  const [pendingDeposits, setPendingDeposits] = useState<PendingDepositRow[]>([]);
  const [settlementOverrides, setSettlementOverrides] = useState<Record<string, Partial<SettlementRow>>>({});
  const deliveryLive = isLive("delivery");
  const [liveOrders, setLiveOrders] = useState<TrackedOrder[]>([]);
  const [liveContacts, setLiveContacts] = useState<PickupContactLog[]>([]);
  const [deliveryLoading, setDeliveryLoading] = useState(deliveryLive);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const savedOrders = useSyncExternalStore(subscribeOrders, getSavedOrders, getServerSavedOrders);
  const delivery = useSyncExternalStore(subscribeDelivery, getDeliveryState, getServerDeliveryState);
  const refreshDelivery = async () => {
    const result = await unwrap(listPickupFollowupsForStaff());
    setLiveOrders(result.orders);
    setLiveContacts(result.contacts);
    setDeliveryLoading(false);
  };
  useEffect(() => {
    if (!deliveryLive) return;
    let active = true;
    void unwrap(listPickupFollowupsForStaff()).then((result) => {
      if (!active) return;
      setLiveOrders(result.orders);
      setLiveContacts(result.contacts);
      setDeliveryLoading(false);
    }).catch(() => {
      if (!active) return;
      setDeliveryLoading(false);
      setMessage("Không tải được dữ liệu giao nhận. Vui lòng thử lại.");
    });
    return () => { active = false; };
  }, [deliveryLive]);
  const allOrders = useMemo(
    () => deliveryLive ? liveOrders : [...savedOrders, ...trackedOrders.filter((order) => !savedOrders.some((saved) => saved.code === order.code))],
    [deliveryLive, liveOrders, savedOrders],
  );
  const mockSettlements = useMemo(() => {
    const byCode = new Map<string, SettlementRow>();
    for (const row of settlementRepository.list()) {
      const order = allOrders.find((candidate) => candidate.code === row.code);
      byCode.set(row.code, {
        ...row,
        ...(order?.total !== undefined ? { total: order.total } : {}),
        ...(order?.customer ? { customer: order.customer } : {}),
        ...(order ? {
          paid: Math.max(order.amountPaid ?? 0, order.depositState === "confirmed" ? order.deposit ?? 0 : row.paid),
          handover: order.step >= 5 ? "done" : row.handover,
        } : {}),
        ...settlementOverrides[row.code],
      });
    }
    for (const order of allOrders) {
      if (order.step < 4 || order.total === undefined || byCode.has(order.code)) continue;
      byCode.set(order.code, { ...settlementFromOrder(order)!, ...settlementOverrides[order.code] });
    }
    return [...byCode.values()];
  }, [allOrders, settlementOverrides]);
  const settlements = livePricing ? liveSettlements : mockSettlements;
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
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [stockLoading, setStockLoading] = useState(liveInventory);
  const [settlementsLoading, setSettlementsLoading] = useState(livePricing);
  const [pay, setPay] = useState<{ code: string | null; n: number }>({ code: null, n: 0 });

  useEffect(() => {
    if (deliveryLive) return;
    syncPickupReminders(allOrders.map((order) => ({
      code: order.code,
      ownerId: order.ownerId,
      phone: order.phone,
      title: order.title,
      step: order.step,
      readyAt: order.readyAt ?? legacyReadyAt(order),
      dueAt: dueAtOf(order),
      abandonedAt: order.abandonedAt ?? delivery.abandoned[order.code]?.createdAt,
    })));
  }, [allOrders, delivery.abandoned, deliveryLive]);

  const reloadInventory = useCallback(async () => {
    if (!liveInventory) return;
    const res = await listInventoryStateAction();
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setStock(res.data.supplies);
    setLiveSuppliers(res.data.suppliers);
    setLoadedAt(new Date());
  }, [liveInventory]);

  useEffect(() => {
    if (liveInventory) return;
    // Dữ liệu mẫu: chỉ đọc giờ ở trình duyệt để không lệch với server
    const t = setTimeout(() => setLoadedAt(new Date()), 0);
    return () => clearTimeout(t);
  }, [liveInventory]);

  useEffect(() => {
    if (!liveInventory) return;
    let cancelled = false;
    void (async () => {
      const res = await listInventoryStateAction();
      if (cancelled) return;
      setStockLoading(false);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setStock(res.data.supplies);
      setLiveSuppliers(res.data.suppliers);
      setLoadedAt(new Date());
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
    setLiveSettlements(res.data.settlements);
    setPendingDeposits(res.data.pendingDeposits);
  }, [livePricing]);

  useEffect(() => {
    if (!livePricing) return;
    let cancelled = false;
    void (async () => {
      const res = await listSettlementsAction();
      if (cancelled) return;
      setSettlementsLoading(false);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setLiveSettlements(res.data.settlements);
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
          {stockLoading ? (
            <p role="status" className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">Đang tải kho vật tư…</p>
          ) : (
          <>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <StockAlerts
              items={stock}
              onReceive={openReceive}
              updatedAt={loadedAt}
              onAcknowledge={liveInventory ? (it) => void handleAcknowledge(it) : undefined}
            />
            <div className="xl:pt-10">
              <StockOverview items={stock} updatedAt={loadedAt} onReceive={() => openReceive()} />
            </div>
          </div>
          <StockTable items={stock} onReceive={openReceive} />
          </>
          )}
        </>
      ) : (
        <>
          {(livePricing || !deliveryLive) && (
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
          )}
        {deliveryLive && deliveryLoading ? <p role="status" className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">Đang tải đơn chờ nhận…</p> : null}
        <PickupFollowupPanel
          orders={allOrders}
          contacts={deliveryLive ? liveContacts : delivery.contacts}
          abandoned={delivery.abandoned}
          role={role}
          live={deliveryLive}
          onRefresh={refreshDelivery}
          onMessage={setMessage}
        />
        {deliveryLive && !livePricing ? (
          <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            Bật thêm phân hệ pricing để thu tiền và bàn giao tại quầy.
          </p>
        ) : (
          <SettlementTable
            rows={settlements}
            loading={settlementsLoading}
            onCollect={(code) => setPay((p) => ({ code, n: p.n + 1 }))}
            onHandover={(code) => {
              if (livePricing) {
                if (!deliveryLive) setErrorMsg("Cần bật phân hệ delivery để bàn giao.");
                else setPickup(settlements.find((row) => row.code === code) ?? null);
                return;
              }
              setOrderStep(code, 5);
              setSettlementOverrides((rows) => ({ ...rows, [code]: { handover: "done" } }));
              setMessage(`${code}: khách đã xác nhận nhận đủ tài liệu.`);
            }}
          />
        )}
        </>
      )}

      {pickup?.id && <CounterDelivery
        row={pickup}
        orderId={pickup.id}
        onClose={() => setPickup(null)}
        onDone={async (receipt) => {
          setPickup(null);
          setErrorMsg(null);
          setMessage(`${pickup.code}: đã ghi phiếu giao ${receipt}.`);
          await Promise.all([reloadSettlements(), refreshDelivery()]).catch(() =>
            setErrorMsg("Đã lưu phiếu. Hãy tải lại để cập nhật danh sách."));
        }}
      />}
      {(livePricing || !deliveryLive) && <PaymentDialog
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

          const row = settlements.find((item) => item.code === code);
          if (row) setOrderPayment(code, row.total);
          setSettlementOverrides((rows) => ({ ...rows, [code]: { paid: row?.total } }));
          setPay((p) => ({ ...p, code: null }));
          setMessage(
            `${code}: đã ghi nhận thu đủ tiền (${method === "cash" ? "tiền mặt" : "chuyển khoản"})${invoice ? ", đã yêu cầu xuất hóa đơn VAT" : ""}.`,
          );
        }}
      />}

      <ReceiveDialog
        key={dialog.n}
        open={dialog.open}
        items={stock}
        suppliers={liveInventory ? liveSuppliers.map((s) => s.name) : undefined}
        initialCodes={dialog.codes}
        receiptCode={liveInventory ? "Cấp mã khi lưu" : nextReceiptCode(receiptSeq)}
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
                disabled={v.trim().length < 5}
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

function settlementFromOrder(order: TrackedOrder): SettlementRow | undefined {
  if (order.total === undefined) return undefined;
  const paid = Math.max(order.amountPaid ?? 0, order.depositState === "confirmed" ? order.deposit ?? 0 : 0);
  return {
    code: order.code,
    customer: order.customer ?? "Khách hàng",
    total: order.total,
    paid,
    channel: "pickup",
    handover: order.step >= 5 ? "done" : "pending",
    note: order.reprint ? "Đơn in lại ưu tiên" : order.step === 4 ? "Đã hoàn thành, chờ khách nhận" : undefined,
    detail: { contact: order.phone ?? "", items: [] },
  };
}

function dueAtOf(order: TrackedOrder) {
  if (order.dueAt) return order.dueAt;
  return order.pickupDate && order.pickupTime ? buildPickupDueAt(order.pickupDate, order.pickupTime) : undefined;
}

function legacyReadyAt(order: TrackedOrder) {
  if (order.readyAt) return order.readyAt;
  const stamp = order.times?.[4];
  const match = stamp && /^(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(stamp);
  if (!match) return undefined;
  const now = new Date();
  let year = now.getFullYear();
  let date = new Date(year, Number(match[2]) - 1, Number(match[1]), Number(match[3]), Number(match[4]));
  if (date.getTime() > now.getTime() + 24 * 60 * 60 * 1000) {
    year -= 1;
    date = new Date(year, Number(match[2]) - 1, Number(match[1]), Number(match[3]), Number(match[4]));
  }
  return date.toISOString();
}

function PickupFollowupPanel({
  orders,
  contacts,
  abandoned,
  role,
  live,
  onRefresh,
  onMessage,
}: {
  orders: TrackedOrder[];
  contacts: PickupContactLog[];
  abandoned: ReturnType<typeof getDeliveryState>["abandoned"];
  role: "admin" | "staff";
  live: boolean;
  onRefresh: () => Promise<void>;
  onMessage: (message: string) => void;
}) {
  const [entries, setEntries] = useState<Record<string, { result: PickupContactLog["result"]; note: string; rescheduledAt: string }>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState(0);
  useEffect(() => {
    const initialTimer = window.setTimeout(() => setNow(Date.now()), 0);
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, []);
  const agedOrders = orders
    .filter((order) => order.step === 4 && !order.abandonedAt && (live || !abandoned[order.code]))
    .map((order) => ({ order, readyAt: legacyReadyAt(order) }))
    .filter((item): item is { order: TrackedOrder; readyAt: string } => Boolean(item.readyAt))
    .map((item) => ({ ...item, age: now - new Date(pickupWaitingSince(item.readyAt, dueAtOf(item.order))).getTime() }))
    .filter((item) => item.age >= 24 * 60 * 60 * 1000)
    .sort((a, b) => a.readyAt.localeCompare(b.readyAt));

  const saveContact = async (order: TrackedOrder) => {
    const entry = entries[order.code] ?? { result: "reached" as const, note: "", rescheduledAt: "" };
    if (live) {
      if (busy[order.code]) return;
      setBusy((current) => ({ ...current, [order.code]: true }));
      try {
        await unwrap(recordPickupContactForOrder({
          orderCode: order.code,
          result: entry.result,
          note: entry.note.trim() || "Đã liên hệ khách nhắc nhận đơn.",
          rescheduledAt: entry.rescheduledAt ? new Date(`${entry.rescheduledAt}+07:00`).toISOString() : undefined,
          idempotencyKey: crypto.randomUUID(),
        }));
        await onRefresh();
        onMessage(`${order.code}: đã lưu lần liên hệ với khách.`);
        setEntries((current) => ({ ...current, [order.code]: { ...entry, note: "" } }));
      } catch (cause) {
        onMessage(cause instanceof Error ? cause.message : "Không lưu được lần liên hệ.");
      } finally {
        setBusy((current) => ({ ...current, [order.code]: false }));
      }
      return;
    }
    recordPickupContact({
      orderCode: order.code,
      result: entry.result,
      note: entry.note.trim() || "Đã liên hệ khách nhắc nhận đơn.",
      rescheduledAt: entry.rescheduledAt ? new Date(`${entry.rescheduledAt}+07:00`).toISOString() : undefined,
      actedBy: role === "admin" ? "Phạm Minh Quân" : "Lê Văn Hùng",
    });
    onMessage(`${order.code}: đã lưu lần liên hệ với khách.`);
    setEntries((current) => ({ ...current, [order.code]: { ...entry, note: "" } }));
  };

  const confirmAbandoned = async (order: TrackedOrder, age: number, hasContact: boolean) => {
    if (role !== "admin" || age <= 7 * 24 * 60 * 60 * 1000 || !order.phone || !hasContact) return;
    const confirmed = window.confirm(`Xác nhận ${order.code} đã bỏ đơn sau hơn 7 ngày và đã liên hệ khách?`);
    if (!confirmed) return;
    const reason = window.prompt("Nhập lý do xác nhận bỏ đơn (ít nhất 5 ký tự)", entries[order.code]?.note ?? "")?.trim();
    if (reason === undefined) return;
    if (reason.length < 5) return onMessage("Lý do xác nhận bỏ đơn phải có ít nhất 5 ký tự.");
    if (live) {
      if (busy[order.code]) return;
      setBusy((current) => ({ ...current, [order.code]: true }));
      try {
        await unwrap(confirmAbandonedOrderForAdmin({ orderCode: order.code, reason }));
        await onRefresh();
        onMessage(`${order.code}: đã xác nhận bỏ đơn theo mốc quá hạn 7 ngày.`);
      } catch (cause) {
        onMessage(cause instanceof Error ? cause.message : "Không xác nhận được đơn bỏ.");
      } finally {
        setBusy((current) => ({ ...current, [order.code]: false }));
      }
      return;
    }
    const saved = confirmOrderAbandoned({
      orderCode: order.code,
      phone: order.phone,
      actor: "Phạm Minh Quân",
      reason,
      ownerId: order.ownerId,
      title: order.title,
    });
    if (!saved) return;
    setOrderAbandoned(order.code);
    onMessage(`${order.code}: đã xác nhận bỏ đơn. Số lần khách không đến nhận: ${getNoShowCount(order.phone)}.`);
  };

  if (!agedOrders.length && !contacts.length) return null;

  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Clock3 className="size-5 text-primary" />Nhắc nhận hàng & lịch sử liên hệ</h2>
      {!agedOrders.length ? (
        <p className="mt-3 text-sm text-muted-foreground">Không có đơn chờ nhận quá 1 ngày.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {agedOrders.map(({ order, readyAt, age }) => {
            const entry = entries[order.code] ?? { result: "reached" as const, note: "", rescheduledAt: "" };
            const orderContacts = contacts.filter((contact) => contact.orderCode === order.code);
            const days = Math.floor(age / (24 * 60 * 60 * 1000));
            return (
              <li key={order.code} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-48 flex-1">
                    <p className="font-mono text-xs font-semibold text-primary">{order.code}</p>
                    <p className="mt-1 font-medium">{order.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{order.customer ?? "Khách hàng"} · {order.phone ?? "Chưa có số điện thoại"}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Sẵn sàng nhận từ {new Date(readyAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} · {days} ngày{age > 168 * 3_600_000 && <strong className="ml-2 text-red-700">Quá hạn 7 ngày</strong>}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Đã liên hệ {orderContacts.length} lần{order.phone ? ` · Khách từng bỏ ${live ? order.noShowCount ?? 0 : getNoShowCount(order.phone)} đơn` : ""}</p>
                    {orderContacts.slice(0, 3).map((contact) => (
                      <p key={contact.id} className="mt-1 text-xs text-muted-foreground">{new Date(contact.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} · {contact.result === "reached" ? "Đã liên hệ" : contact.result === "no_answer" ? "Không nghe máy" : contact.result === "rescheduled" ? "Hẹn lại" : "Đã xác nhận đến nhận"} · {contact.note}</p>
                    ))}
                  </div>
                  <div className="flex w-full flex-col gap-2 sm:max-w-md">
                    <label className="text-xs font-medium">Kết quả liên hệ
                      <select value={entry.result} onChange={(event) => setEntries((current) => ({ ...current, [order.code]: { ...entry, result: event.target.value as PickupContactLog["result"] } }))} className={`${inputCls} mt-1 h-9`}>
                        <option value="reached">Đã liên hệ</option>
                        <option value="no_answer">Không nghe máy</option>
                        <option value="rescheduled">Khách hẹn lại</option>
                        <option value="confirmed_pickup">Khách xác nhận sẽ đến nhận</option>
                      </select>
                    </label>
                    {entry.result === "rescheduled" && <Field label="Thời gian hẹn nhận" htmlFor={`rescheduled-${order.code}`}><input id={`rescheduled-${order.code}`} type="datetime-local" value={entry.rescheduledAt} onChange={(event) => setEntries((current) => ({ ...current, [order.code]: { ...entry, rescheduledAt: event.target.value } }))} className={inputCls} /></Field>}
                    <textarea aria-label={`Ghi chú liên hệ ${order.code}`} rows={2} value={entry.note} onChange={(event) => setEntries((current) => ({ ...current, [order.code]: { ...entry, note: event.target.value } }))} placeholder="Ghi chú lần liên hệ" className={`${inputCls} h-auto resize-y py-2`} />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={Boolean(busy[order.code])} onClick={() => void saveContact(order)} className="inline-flex h-9 items-center gap-1 rounded-lg bg-primary/10 px-3 text-sm font-medium text-primary disabled:opacity-50"><PhoneCall className="size-4" />{busy[order.code] ? "Đang lưu…" : "Lưu lần liên hệ"}</button>
                      {role === "admin" && age > 7 * 24 * 60 * 60 * 1000 && order.phone && <button type="button" disabled={!orderContacts.length || Boolean(busy[order.code])} onClick={() => void confirmAbandoned(order, age, orderContacts.length > 0)} className="h-9 rounded-lg bg-red-100 px-3 text-sm font-medium text-red-800 disabled:opacity-50">Xác nhận bỏ đơn</button>}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {contacts.length > 0 && (
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">Lịch sử liên hệ gần đây</h3>
          <ol className="mt-2 space-y-2">
            {contacts.slice(0, 10).map((contact) => (
              <li key={contact.id} className="rounded-lg bg-muted/50 px-3 py-2 text-xs">
                <p className="font-medium">{contact.orderCode} · Lần {contact.attempt} · {contact.actedBy}</p>
                <p className="mt-0.5 text-muted-foreground">{new Date(contact.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} · {contact.note}</p>
                {contact.rescheduledAt && <p className="mt-0.5 text-muted-foreground">Hẹn lại {new Date(contact.rescheduledAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</p>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
