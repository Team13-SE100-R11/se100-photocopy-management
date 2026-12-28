"use client";

import { useConfirm } from "@/components/confirm-dialog";
import { EmptyBlock } from "@/components/feedback/states";
import { PageHero } from "@/components/layout/page-hero";
import { ResponsiveTable } from "@/components/responsive/responsive-table";
import { Field, Notice, Panel, Pill, Tabs, btnDanger, btnPrimary, btnSoft, inputCls } from "@/components/ui-kit";
import { formatVnd } from "@/lib/format";
import { useCurrentUserName } from "@/lib/current-user";
import { isLive } from "@/lib/mock-config";
import { openPrintableQuote } from "@/lib/print-quote";
import { cn } from "@/lib/utils";
import { AlertTriangle, Ban, CheckCircle2, FilePlus2, Printer, ReceiptText, Search, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  approveRefundAction,
  createRefundAction,
  issueInvoiceAction,
  listBillingWorkspaceAction,
  listInvoicesAction,
  rejectRefundAction,
  replaceInvoiceAction,
} from "../actions";
import type { BillingOrder, InvoiceRecord, InvoiceStatus, RefundRecord, RefundSituation, RefundStatus } from "../dto";
import { billingRepository } from "../repositories";
import { BILLING_DEMO_TIME, BILLING_ORDER_LIMIT, filterBillingOrders, filterInvoices } from "../services";
import { DEFAULT_STAFF_REFUND_LIMIT } from "../services/quote-rules";

type Role = "admin" | "staff";

const situationLabel: Record<RefundSituation, string> = {
  cancelUnprinted: "Hủy đơn chưa in",
  cancelPrinting: "Hủy đơn đang in (trả tiền phần đã in)",
  repriced: "Đổi cấu hình, giá mới thấp hơn",
  shopDefect: "In sai do lỗi cửa hàng",
};

const invoiceMeta: Record<InvoiceStatus, { label: string; tone: "green" | "gray" | "sky" }> = {
  issued: { label: "Đã phát hành", tone: "green" },
  cancelled: { label: "Đã hủy", tone: "gray" },
  adjustment: { label: "Hóa đơn điều chỉnh", tone: "sky" },
};

function nextRefundCode(refunds: RefundRecord[]) {
  const maxSeq = refunds.reduce((max, r) => {
    const n = Number(r.id.split("-").pop() ?? 0);
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);
  return `HT-2405-${String(maxSeq + 1).padStart(3, "0")}`;
}

export function BillingWorkspace({ role }: { role: Role }) {
  const livePricing = isLive("pricing");
  const mockOrders = useMemo(() => (livePricing ? [] : billingRepository.listOrders()), [livePricing]);
  const [staffLimit, setStaffLimit] = useState(DEFAULT_STAFF_REFUND_LIMIT);
  const [liveOrders, setLiveOrders] = useState<BillingOrder[]>([]);
  const billingOrders = livePricing ? liveOrders : mockOrders;
  const paidOrders = useMemo(() => billingOrders.filter((x) => !x.cancelled && x.paid >= x.total), [billingOrders]);

  const [tab, setTab] = useState<"refund" | "invoice">("refund");
  const [message, setMessage] = useState<{ text: string; tone: "success" | "warn" | "error" } | null>(null);
  const actor = useCurrentUserName();

  // --- hoàn tiền ---
  const [refunds, setRefunds] = useState<RefundRecord[]>(() => (livePricing ? [] : billingRepository.listRefunds()));
  const [rfQuery, setRfQuery] = useState("");
  const [rfStatus, setRfStatus] = useState<"all" | RefundStatus>("all");
  const [form, setForm] = useState(() => ({
    order: mockOrders[0]?.code ?? "",
    situation: "cancelPrinting" as RefundSituation,
    printed: 40,
    finishing: 0,
    newTotal: 440_000,
    defect: 4,
  }));
  const [orderQuery, setOrderQuery] = useState("");
  const [approving, setApproving] = useState<string | null>(null);
  const [txn, setTxn] = useState("");
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() => (livePricing ? [] : billingRepository.listInvoices()));
  const [confirmNode, ask] = useConfirm();

  const reloadBilling = useCallback(async () => {
    if (!livePricing) return;
    const res = await listBillingWorkspaceAction();
    if (!res.ok) {
      setMessage({ text: res.error, tone: "error" });
      return;
    }
    setLiveOrders(res.data.orders);
    setRefunds(res.data.refunds);
    setInvoices(res.data.invoices);
    setStaffLimit(res.data.staffRefundLimit);
    setForm((prev) => (prev.order ? prev : { ...prev, order: res.data.orders[0]?.code ?? "" }));
  }, [livePricing]);

  useEffect(() => {
    if (!livePricing) return;
    let cancelled = false;
    void (async () => {
      const res = await listBillingWorkspaceAction();
      if (cancelled) return;
      if (!res.ok) {
        setMessage({ text: res.error, tone: "error" });
        return;
      }
      setLiveOrders(res.data.orders);
      setRefunds(res.data.refunds);
      setInvoices(res.data.invoices);
      setStaffLimit(res.data.staffRefundLimit);
      setForm((prev) => (prev.order ? prev : { ...prev, order: res.data.orders[0]?.code ?? "" }));
    })();
    return () => {
      cancelled = true;
    };
  }, [livePricing]);

  const matchedOrders = useMemo(() => filterBillingOrders(billingOrders, orderQuery), [billingOrders, orderQuery]);
  // Không khớp đơn nào thì không có đơn được chọn, tránh gửi nhầm đơn đang bị ẩn
  const o = matchedOrders.find((x) => x.code === form.order) ?? matchedOrders[0];

  // Số bản, phí gia công và giá mới là của riêng từng đơn, không mang sang đơn khác
  const selectOrder = (next: BillingOrder) => {
    if (next.code === form.order) return;
    setForm((prev) => ({ ...prev, order: next.code, printed: 0, finishing: 0, newTotal: next.total, defect: 1 }));
  };

  const searchOrder = (query: string) => {
    setOrderQuery(query);
    if (!query.trim() || query.trim() === orderQuery.trim()) return;
    // Từ khóa đổi thì chọn lại kết quả khớp nhất, không giữ đơn cũ chỉ tình cờ còn trong danh sách
    const best = filterBillingOrders(billingOrders, query)[0];
    if (best) selectOrder(best);
  };

  const calc = useMemo(() => {
    if (!o) return { amount: 0, basis: "", raw: 0 };
    let amount = 0;
    let basis = "";
    if (form.situation === "cancelUnprinted") {
      amount = o.paid;
      basis = "Đơn chưa in, hoàn toàn bộ số tiền đã thanh toán.";
    } else if (form.situation === "cancelPrinting") {
      const fee = form.printed * o.unitPrice + form.finishing;
      amount = o.paid - fee;
      basis = `Phí phần đã in = ${form.printed.toLocaleString("vi-VN")} bản đạt × ${formatVnd(o.unitPrice)} + gia công ${formatVnd(form.finishing)} = ${formatVnd(fee)}.`;
    } else if (form.situation === "repriced") {
      amount = o.paid - form.newTotal;
      basis = `Đã trả ${formatVnd(o.paid)}, giá mới ${formatVnd(form.newTotal)}.`;
    } else {
      amount = form.defect * o.unitPrice;
      basis = `${form.defect} bản lỗi × ${formatVnd(o.unitPrice)}.`;
    }
    const clamped = Math.max(0, Math.min(o.refundable ?? o.paid, Math.round(amount)));
    return { amount: clamped, basis, raw: amount };
  }, [form, o]);

  const submitRefund = async () => {
    if (!o || calc.amount <= 0) return;
    if (livePricing) {
      if (!o.id) return;
      const res = await createRefundAction({
        orderId: o.id,
        amount: calc.amount,
        reason: `${situationLabel[form.situation]}: ${calc.basis}`,
      });
      if (!res.ok) {
        setMessage({ text: res.error, tone: "error" });
        return;
      }
      setMessage({
        text:
          calc.amount > staffLimit
            ? `Đã tạo yêu cầu ${res.data.id} (${formatVnd(calc.amount)}). Số tiền trên ${formatVnd(staffLimit)} cần Admin duyệt.`
            : `Đã tạo yêu cầu ${res.data.id} (${formatVnd(calc.amount)}), nhân viên duyệt được.`,
        tone: "success",
      });
      await reloadBilling();
      return;
    }

    const id = nextRefundCode(refunds);
    setRefunds((rs) => [
      {
        id,
        order: o.code,
        customer: o.customer,
        situation: form.situation,
        basis: calc.basis,
        amount: calc.amount,
        status: "pending",
        requestedBy: actor,
        time: BILLING_DEMO_TIME,
      },
      ...rs,
    ]);
    setMessage({
      text:
        calc.amount > staffLimit
          ? `Đã tạo yêu cầu ${id} (${formatVnd(calc.amount)}). Số tiền trên ${formatVnd(staffLimit)} cần Admin duyệt.`
          : `Đã tạo yêu cầu ${id} (${formatVnd(calc.amount)}), nhân viên duyệt được.`,
      tone: "success",
    });
  };

  const canApprove = (r: RefundRecord) => role === "admin" || r.amount <= staffLimit;

  const startApprove = (id: string) => {
    setApproving(id);
    setRejecting(null);
    setTxn("");
    setRejectReason("");
  };

  const startReject = (id: string) => {
    setRejecting(id);
    setApproving(null);
    setRejectReason("");
    setTxn("");
  };

  const approve = (r: RefundRecord) => {
    if (txn.trim().length < 5 || !canApprove(r)) return;
    ask({
      title: `Hoàn ${formatVnd(r.amount)} cho ${r.customer}?`,
      danger: true,
      lines: [
        <>Đơn <b>{r.order}</b>, mã giao dịch <b>{txn.trim()}</b>.</>,
        "Hệ thống lập hóa đơn điều chỉnh giảm, không hủy được sau khi xác nhận.",
        "Doanh thu của ca hiện tại giảm tương ứng.",
      ],
      confirmLabel: "Xác nhận hoàn tiền",
      onConfirm: () => { void doApprove(r); },
    });
  };

  const doApprove = async (r: RefundRecord) => {
    if (!canApprove(r)) return;
    const cleanTxn = txn.trim();
    if (livePricing) {
      if (!r.dbId) return;
      const res = await approveRefundAction(r.dbId, cleanTxn);
      if (!res.ok) {
        setMessage({ text: res.error, tone: "error" });
        return;
      }
      setMessage({ text: `Đã hoàn ${formatVnd(r.amount)} cho ${r.customer} và lập hóa đơn điều chỉnh.`, tone: "success" });
      setApproving(null);
      setTxn("");
      await reloadBilling();
      return;
    }

    if (refunds.some((x) => x.txnId === cleanTxn)) {
      setMessage({ text: "Mã giao dịch này đã được ghi nhận cho khoản hoàn khác.", tone: "error" });
      return;
    }
    setRefunds((rs) => rs.map((x) => (x.id === r.id ? { ...x, status: "done", handledBy: actor, txnId: cleanTxn } : x)));
    // Hoàn tiền sinh hóa đơn điều chỉnh (4.4.6)
    setInvoices((is) => [
      {
        id: `i${Date.now()}`,
        no: `HD-2505-${String(40 + is.length + 3).padStart(4, "0")}`,
        order: r.order,
        buyer: r.customer,
        total: -r.amount,
        status: "adjustment",
        issuedAt: BILLING_DEMO_TIME,
        note: `Điều chỉnh giảm theo yêu cầu hoàn tiền ${r.id}`,
      },
      ...is,
    ]);
    setMessage({ text: `Đã hoàn ${formatVnd(r.amount)} cho ${r.customer} và lập hóa đơn điều chỉnh.`, tone: "success" });
    setApproving(null);
    setTxn("");
  };

  const reject = async (r: RefundRecord) => {
    if (rejectReason.trim().length < 5) return;
    if (livePricing) {
      if (!r.dbId) return;
      const res = await rejectRefundAction(r.dbId, rejectReason.trim());
      if (!res.ok) {
        setMessage({ text: res.error, tone: "error" });
        return;
      }
      setMessage({ text: `Đã từ chối yêu cầu ${r.id}.`, tone: "warn" });
      setRejecting(null);
      setRejectReason("");
      await reloadBilling();
      return;
    }

    setRefunds((rs) => rs.map((x) => (x.id === r.id ? { ...x, status: "rejected", handledBy: actor, note: rejectReason.trim() } : x)));
    setMessage({ text: `Đã từ chối yêu cầu ${r.id}.`, tone: "warn" });
    setRejecting(null);
    setRejectReason("");
  };

  // --- hóa đơn ---
  const [inv, setInv] = useState(() => ({
    order: paidOrders[0]?.code ?? "",
    buyer: "",
    taxCode: "",
    total: paidOrders[0]?.total ?? 0,
  }));
  const [invError, setInvError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [invQuery, setInvQuery] = useState("");
  const [invStatus, setInvStatus] = useState<"all" | InvoiceStatus>("all");
  const [cancelReason, setCancelReason] = useState("");

  const issue = async () => {
    if (!inv.order) return;
    const tax = inv.taxCode.replace(/\s|-/g, "");
    if (!inv.buyer.trim() || !/^\d{10}(\d{3})?$/.test(tax)) {
      setInvError("Cần tên công ty và mã số thuế gồm 10 hoặc 13 chữ số.");
      return;
    }
    setInvError(null);
    if (livePricing) {
      const targetOrder = paidOrders.find((x) => x.code === inv.order);
      if (!targetOrder?.id) {
        setInvError("Không tìm thấy đơn hàng đã thu đủ tiền.");
        return;
      }
      const res = await issueInvoiceAction({
        orderId: targetOrder.id,
        buyerName: inv.buyer.trim(),
        taxCode: tax,
      });
      if (!res.ok) {
        setInvError(res.error);
        return;
      }
      setMessage({ text: `Đã xuất hóa đơn công ty cho đơn ${inv.order} (${formatVnd(res.data.total)}).`, tone: "success" });
      setInv({ ...inv, buyer: "", taxCode: "" });
      await reloadBilling();
      return;
    }

    setInvoices((is) => [
      {
        id: `i${Date.now()}`,
        no: `HD-2505-${String(40 + is.length + 3).padStart(4, "0")}`,
        order: inv.order,
        buyer: inv.buyer.trim(),
        taxCode: tax,
        total: inv.total,
        status: "issued",
        issuedAt: BILLING_DEMO_TIME,
      },
      ...is,
    ]);
    setMessage({ text: `Đã xuất hóa đơn công ty cho đơn ${inv.order} (${formatVnd(inv.total)}).`, tone: "success" });
    setInv({ ...inv, buyer: "", taxCode: "" });
  };

  const startCancelInvoice = (id: string) => {
    setCancelling(id);
    setCancelReason("");
  };

  const replaceInvoice = async (i: InvoiceRecord) => {
    if (cancelReason.trim().length < 5) return;
    if (livePricing) {
      const res = await replaceInvoiceAction(i.id, cancelReason.trim());
      if (!res.ok) {
        setMessage({ text: res.error, tone: "error" });
        return;
      }
      setMessage({ text: `Đã hủy ${i.no} và lập hóa đơn thay thế. Hóa đơn cũ được giữ lại, không xóa.`, tone: "success" });
      setCancelling(null);
      setCancelReason("");
      await reloadBilling();
      return;
    }

    setInvoices((is) => [
      {
        id: `i${Date.now()}`,
        no: `HD-2505-${String(40 + is.length + 3).padStart(4, "0")}`,
        order: i.order,
        buyer: i.buyer,
        taxCode: i.taxCode,
        total: i.total,
        status: "issued",
        issuedAt: BILLING_DEMO_TIME,
        note: `Thay thế ${i.no}: ${cancelReason.trim()}`,
      },
      ...is.map((x) => (x.id === i.id ? { ...x, status: "cancelled" as const, note: `Đã hủy: ${cancelReason.trim()}` } : x)),
    ]);
    setMessage({ text: `Đã hủy ${i.no} và lập hóa đơn thay thế. Hóa đơn cũ được giữ lại, không xóa.`, tone: "success" });
    setCancelling(null);
    setCancelReason("");
  };

  const printInvoice = (i: InvoiceRecord) => {
    const signedTotal = `${i.total < 0 ? "−" : ""}${formatVnd(Math.abs(i.total))}`;
    const ok = openPrintableQuote({
      title: i.status === "adjustment" ? "Hóa đơn điều chỉnh" : "Hóa đơn bán hàng",
      code: i.no,
      customer: i.taxCode ? `${i.buyer} (MST: ${i.taxCode})` : i.buyer,
      lines: [
        {
          title: i.status === "adjustment" ? `Điều chỉnh giảm đơn ${i.order}` : `Dịch vụ in ấn đơn ${i.order}`,
          detail: i.note || `Trạng thái: ${invoiceMeta[i.status].label}`,
          amount: signedTotal,
        },
      ],
      summary: [
        ["Mã đơn hàng", i.order],
        ["Ngày phát hành", i.issuedAt],
        ["Trạng thái", invoiceMeta[i.status].label],
      ],
      total: { label: "Tổng tiền hóa đơn", value: signedTotal },
      footer: i.note || "Hóa đơn được quản lý và lưu vết trên hệ thống Printora.",
    });
    if (!ok) {
      setMessage({ text: "Trình duyệt đã chặn cửa sổ mới. Hãy cho phép cửa sổ bật lên rồi thử lại.", tone: "warn" });
    }
  };

  const pending = refunds.filter((r) => r.status === "pending" && canApprove(r)).length;

  const filteredRefunds = useMemo(
    () =>
      refunds
        .filter((r) => rfStatus === "all" || r.status === rfStatus)
        .filter(
          (r) =>
            !rfQuery.trim() ||
            [r.id, r.order, r.customer, r.basis, r.txnId ?? ""].join(" ").toLowerCase().includes(rfQuery.trim().toLowerCase()),
        ),
    [refunds, rfStatus, rfQuery],
  );

  useEffect(() => {
    if (!livePricing) return;
    let cancelled = false;
    const t = setTimeout(() => {
      void listInvoicesAction({ query: invQuery, status: invStatus }).then((res) => {
        if (!cancelled && res.ok) setInvoices(res.data);
      });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [livePricing, invQuery, invStatus]);

  const filteredInvoices = useMemo(
    () => (livePricing ? invoices : filterInvoices(invoices, { query: invQuery, status: invStatus })),
    [livePricing, invoices, invStatus, invQuery],
  );

  return (
    <>
      {confirmNode}
      <PageHero
        icon={ReceiptText}
        eyebrow="Thanh toán"
        title="Hoàn tiền & Hóa đơn"
        description="Tính tiền hoàn khi hủy hoặc đổi đơn, và quản lý hóa đơn. Hóa đơn không bị xóa, chỉ hủy hoặc điều chỉnh."
      />

      <Tabs
        label="Hoàn tiền và hóa đơn"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "refund", label: "Hoàn tiền", icon: Undo2, badge: pending },
          { id: "invoice", label: "Hóa đơn", icon: ReceiptText },
        ]}
      />

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      {tab === "refund" ? (
        <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          <Panel icon={Undo2} title="Tính tiền hoàn" description="Tiền hoàn không âm và không vượt số tiền đã thanh toán.">
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-1">
                <Field label="Tìm đơn cần hoàn" htmlFor="rf-order-search">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="rf-order-search"
                      type="search"
                      value={orderQuery}
                      onChange={(e) => searchOrder(e.target.value)}
                      placeholder="Mã đơn, tên khách, SĐT..."
                      className={cn(inputCls, "pl-9")}
                    />
                  </div>
                </Field>
                <Field
                  label={orderQuery.trim() ? `Đơn (${matchedOrders.length} kết quả)` : "Đơn"}
                  htmlFor="rf-order"
                  hint={!o ? (livePricing && orderQuery.trim() ? `Chỉ tìm trong ${BILLING_ORDER_LIMIT} đơn mới nhất.` : undefined) : `${o.phone ? `SĐT ${o.phone} • ` : ""}Đã trả ${formatVnd(o.paid)} • Còn hoàn được ${formatVnd(o.refundable ?? o.paid)}`}
                >
                  <select id="rf-order" value={o?.code ?? ""} disabled={!o} onChange={(e) => { const next = matchedOrders.find((x) => x.code === e.target.value); if (next) selectOrder(next); }} className={inputCls}>
                    {!o && <option value="">{orderQuery.trim() ? "Không tìm thấy đơn phù hợp" : "Chưa có đơn"}</option>}
                    {matchedOrders.map((x) => (
                      <option key={x.code} value={x.code}>
                        {x.code} – {x.customer} ({x.cancelled ? "đã hủy, " : ""}còn hoàn được {formatVnd(x.refundable ?? x.paid)})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Tình huống" htmlFor="rf-sit">
                  <select id="rf-sit" value={form.situation} onChange={(e) => setForm({ ...form, situation: e.target.value as RefundSituation })} className={inputCls}>
                    {(Object.keys(situationLabel) as RefundSituation[]).map((s) => (
                      <option key={s} value={s}>{situationLabel[s]}</option>
                    ))}
                  </select>
                </Field>
              </div>
              {form.situation === "cancelPrinting" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Số bản đã in đạt" htmlFor="rf-printed">
                    <input id="rf-printed" type="number" min={0} value={form.printed} onChange={(e) => setForm({ ...form, printed: Math.max(0, Number(e.target.value) || 0) })} className={inputCls} />
                  </Field>
                  <Field label="Gia công đã làm (đ)" htmlFor="rf-fin">
                    <input id="rf-fin" type="number" min={0} value={form.finishing} onChange={(e) => setForm({ ...form, finishing: Math.max(0, Number(e.target.value) || 0) })} className={inputCls} />
                  </Field>
                </div>
              )}
              {form.situation === "repriced" && (
                <Field label="Giá mới của đơn (đ)" htmlFor="rf-new">
                  <input id="rf-new" type="number" min={0} value={form.newTotal} onChange={(e) => setForm({ ...form, newTotal: Math.max(0, Number(e.target.value) || 0) })} className={inputCls} />
                </Field>
              )}
              {form.situation === "shopDefect" && (
                <Field label="Số bản lỗi" htmlFor="rf-def">
                  <input id="rf-def" type="number" min={1} value={form.defect} onChange={(e) => setForm({ ...form, defect: Math.max(1, Number(e.target.value) || 1) })} className={inputCls} />
                </Field>
              )}

              <div className="rounded-xl bg-primary/5 p-4 text-sm">
                <p className="text-muted-foreground">{calc.basis}</p>
                <p className="mt-2 flex items-end justify-between gap-2">
                  <span className="font-semibold">Tiền hoàn đề xuất</span>
                  <span className="text-2xl font-extrabold tracking-tight text-primary tabular-nums">{formatVnd(calc.amount)}</span>
                </p>
                {calc.raw < 0 && <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-800"><AlertTriangle className="size-3.5 shrink-0" />Khoản này âm nên không có tiền hoàn.</p>}
                {o && calc.raw > o.paid && <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-800"><AlertTriangle className="size-3.5 shrink-0" />Đã giới hạn bằng số tiền khách đã thanh toán.</p>}
                {calc.amount > staffLimit && <p className="mt-2 text-xs font-medium text-sky-800">Trên {formatVnd(staffLimit)}: cần Admin duyệt.</p>}
              </div>
              <button type="button" disabled={calc.amount <= 0} onClick={submitRefund} className={btnPrimary}>Gửi yêu cầu hoàn tiền</button>
            </div>
          </Panel>

          <Panel title="Yêu cầu hoàn tiền">
            <div className="mb-4 flex flex-wrap gap-2">
              <div className="relative min-w-0 flex-1 basis-52">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  aria-label="Tìm yêu cầu hoàn tiền"
                  value={rfQuery}
                  onChange={(e) => setRfQuery(e.target.value)}
                  placeholder="Tìm mã yêu cầu, mã đơn, khách hàng, mã GD..."
                  className={cn(inputCls, "h-9 pl-9")}
                />
              </div>
              <select aria-label="Lọc trạng thái hoàn tiền" value={rfStatus} onChange={(e) => setRfStatus(e.target.value as "all" | RefundStatus)} className={cn(inputCls, "h-9 w-full sm:w-auto")}>
                <option value="all">Tất cả trạng thái</option>
                <option value="pending">Chờ duyệt</option>
                <option value="done">Đã hoàn</option>
                <option value="rejected">Đã từ chối</option>
              </select>
            </div>

            <ResponsiveTable
              rows={filteredRefunds}
              rowKey={(r) => r.id}
              minWidth={640}
              empty={
                <EmptyBlock
                  icon={Undo2}
                  title="Không có yêu cầu hoàn tiền phù hợp"
                  action={
                    (rfQuery || rfStatus !== "all") && (
                      <button
                        type="button"
                        onClick={() => {
                          setRfQuery("");
                          setRfStatus("all");
                        }}
                        className={btnSoft}
                      >
                        Xóa bộ lọc
                      </button>
                    )
                  }
                >
                  Thử đổi từ khóa hoặc xóa bộ lọc trạng thái để xem tất cả yêu cầu.
                </EmptyBlock>
              }
              columns={[
                {
                  key: "id",
                  header: "Mã yêu cầu",
                  primary: true,
                  cell: (r) => (
                    <div>
                      <p className="font-mono text-xs font-semibold text-primary">{r.id}</p>
                      <p className="text-xs text-muted-foreground">{r.order} • {r.time}</p>
                    </div>
                  ),
                },
                {
                  key: "detail",
                  header: "Khách hàng & Lý do",
                  cell: (r) => (
                    <div className="space-y-0.5">
                      <p className="font-medium">{r.customer}</p>
                      <p className="text-xs text-foreground/80">{situationLabel[r.situation]}</p>
                      <p className="text-xs text-muted-foreground">{r.basis}</p>
                      <p className="text-xs text-muted-foreground">Đề xuất: {r.requestedBy}</p>
                      {r.status === "done" && (
                        <p className="text-xs font-medium text-emerald-800">
                          Đã hoàn bởi {r.handledBy} • mã GD <span className="font-mono">{r.txnId}</span>
                        </p>
                      )}
                      {r.status === "rejected" && (
                        <p className="text-xs text-red-700">Lý do từ chối: {r.note}</p>
                      )}
                    </div>
                  ),
                },
                {
                  key: "amount",
                  header: "Số tiền",
                  right: true,
                  cell: (r) => <span className="font-bold whitespace-nowrap tabular-nums">{formatVnd(r.amount)}</span>,
                },
                {
                  key: "status",
                  header: "Trạng thái",
                  cell: (r) => (
                    <Pill tone={r.status === "done" ? "green" : r.status === "rejected" ? "gray" : canApprove(r) ? "amber" : "sky"}>
                      {r.status === "done" ? "Đã hoàn" : r.status === "rejected" ? "Đã từ chối" : canApprove(r) ? "Chờ duyệt" : "Chờ Admin duyệt"}
                    </Pill>
                  ),
                },
              ]}
              actions={(r) => {
                if (r.status !== "pending") return null;
                if (!canApprove(r)) {
                  return (
                    <span className="text-xs font-medium text-sky-800">
                      Trên {formatVnd(staffLimit)} (Admin duyệt)
                    </span>
                  );
                }
                if (approving === r.id) {
                  return (
                    <div className="flex w-full flex-wrap items-center justify-end gap-2">
                      <input
                        autoFocus
                        aria-label="Mã giao dịch hoàn tiền"
                        value={txn}
                        onChange={(e) => setTxn(e.target.value.toUpperCase())}
                        placeholder="Mã GD ngân hàng"
                        className={cn(inputCls, "h-9 w-full sm:w-44")}
                      />
                      <button type="button" disabled={txn.trim().length < 5} onClick={() => approve(r)} className={cn(btnPrimary, "h-9 min-h-9 px-3 text-xs")}>
                        <CheckCircle2 className="size-3.5" />
                        Đã hoàn tiền
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setApproving(null);
                          setTxn("");
                        }}
                        className={cn(btnSoft, "min-h-9")}
                      >
                        Hủy
                      </button>
                    </div>
                  );
                }
                if (rejecting === r.id) {
                  return (
                    <div className="flex w-full flex-wrap items-center justify-end gap-2">
                      <input
                        autoFocus
                        aria-label="Lý do từ chối"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Lý do từ chối"
                        className={cn(inputCls, "h-9 w-full sm:w-44")}
                      />
                      <button type="button" disabled={rejectReason.trim().length < 5} onClick={() => reject(r)} className={cn(btnDanger, "min-h-9")}>
                        Từ chối
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejecting(null);
                          setRejectReason("");
                        }}
                        className={cn(btnSoft, "min-h-9")}
                      >
                        Hủy
                      </button>
                    </div>
                  );
                }
                return (
                  <>
                    <button type="button" onClick={() => startApprove(r.id)} className={cn(btnSoft, "min-h-9 whitespace-nowrap")}>
                      Duyệt và hoàn tiền
                    </button>
                    <button type="button" onClick={() => startReject(r.id)} className={cn(btnDanger, "min-h-9 whitespace-nowrap")}>
                      <Ban className="size-3.5" />
                      Từ chối
                    </button>
                  </>
                );
              }}
            />
          </Panel>
        </div>
      ) : (
        <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          <Panel icon={FilePlus2} title="Xuất hóa đơn công ty" description="Chỉ xuất cho đơn đã thu đủ tiền; nhập tên công ty và mã số thuế.">
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-3 2xl:grid-cols-1">
                <Field label="Đơn đã thanh toán" htmlFor="iv-order">
                  <select
                    id="iv-order"
                    value={inv.order}
                    onChange={(e) => {
                      const x = paidOrders.find((y) => y.code === e.target.value);
                      if (x) setInv({ ...inv, order: x.code, total: x.total });
                    }}
                    className={inputCls}
                  >
                    {paidOrders.map((x) => (
                      <option key={x.code} value={x.code}>
                        {x.code} – {x.customer} ({formatVnd(x.total)})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Tên công ty" htmlFor="iv-buyer">
                  <input id="iv-buyer" value={inv.buyer} onChange={(e) => setInv({ ...inv, buyer: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Mã số thuế" htmlFor="iv-tax" hint="10 hoặc 13 chữ số">
                  <input id="iv-tax" inputMode="numeric" value={inv.taxCode} onChange={(e) => setInv({ ...inv, taxCode: e.target.value })} className={inputCls} />
                </Field>
              </div>
              {invError && <p role="alert" className="flex items-center gap-2 text-sm font-medium text-red-700"><AlertTriangle className="size-4 shrink-0" />{invError}</p>}
              <button type="button" disabled={paidOrders.length === 0} onClick={issue} className={btnPrimary}>Xuất hóa đơn</button>
            </div>
          </Panel>

          <Panel title="Danh sách hóa đơn" description="Chỉ được hủy hoặc điều chỉnh, không xóa.">
            <div className="mb-4 flex flex-wrap gap-2">
              <div className="relative min-w-0 flex-1 basis-52">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  aria-label="Tìm hóa đơn"
                  value={invQuery}
                  onChange={(e) => setInvQuery(e.target.value)}
                  placeholder="Tìm số hóa đơn, mã đơn, người mua, MST"
                  className={cn(inputCls, "h-9 pl-9")}
                />
              </div>
              <select aria-label="Lọc trạng thái" value={invStatus} onChange={(e) => setInvStatus(e.target.value as "all" | InvoiceStatus)} className={cn(inputCls, "h-9 w-full sm:w-auto")}>
                <option value="all">Tất cả trạng thái</option>
                {Object.entries(invoiceMeta).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>

            <ResponsiveTable
              rows={filteredInvoices}
              rowKey={(i) => i.id}
              minWidth={640}
              empty={
                <EmptyBlock
                  icon={ReceiptText}
                  title="Không tìm thấy hóa đơn phù hợp"
                  action={
                    (invQuery || invStatus !== "all") && (
                      <button
                        type="button"
                        onClick={() => {
                          setInvQuery("");
                          setInvStatus("all");
                        }}
                        className={btnSoft}
                      >
                        Xóa bộ lọc
                      </button>
                    )
                  }
                >
                  Thử thay đổi từ khóa tìm kiếm hoặc chọn lại bộ lọc trạng thái.
                </EmptyBlock>
              }
              columns={[
                {
                  key: "no",
                  header: "Số hóa đơn",
                  primary: true,
                  cell: (i) => (
                    <div>
                      <p className="font-mono text-xs font-semibold">{i.no}</p>
                      <p className="text-xs text-muted-foreground">{i.order} • {i.issuedAt}</p>
                    </div>
                  ),
                },
                {
                  key: "buyer",
                  header: "Người mua",
                  cell: (i) => (
                    <div>
                      <p className="font-medium">{i.buyer}</p>
                      {i.taxCode && <span className="block font-mono text-xs text-muted-foreground">MST {i.taxCode}</span>}
                      {i.note && <span className="block max-w-64 text-xs text-muted-foreground">{i.note}</span>}
                    </div>
                  ),
                },
                {
                  key: "total",
                  header: "Tổng tiền",
                  right: true,
                  cell: (i) => (
                    <span className={cn("font-semibold whitespace-nowrap tabular-nums", i.total < 0 && "text-red-600")}>
                      {i.total < 0 ? "−" : ""}{formatVnd(Math.abs(i.total))}
                    </span>
                  ),
                },
                {
                  key: "status",
                  header: "Trạng thái",
                  cell: (i) => <Pill tone={invoiceMeta[i.status].tone}>{invoiceMeta[i.status].label}</Pill>,
                },
              ]}
              actions={(i) => {
                if (i.status === "cancelled") return null;
                if (i.status === "issued" && cancelling === i.id) {
                  return (
                    <div className="flex w-full flex-wrap items-center justify-end gap-2">
                      <input
                        autoFocus
                        aria-label="Lý do hủy hóa đơn"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="Sai thông tin gì?"
                        className={cn(inputCls, "h-9 w-full sm:w-44")}
                      />
                      <button type="button" disabled={cancelReason.trim().length < 5} onClick={() => replaceInvoice(i)} className={cn(btnDanger, "min-h-9 whitespace-nowrap")}>
                        Hủy và thay thế
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCancelling(null);
                          setCancelReason("");
                        }}
                        className={cn(btnSoft, "min-h-9")}
                      >
                        Đóng
                      </button>
                    </div>
                  );
                }
                return (
                  <>
                    {i.status === "issued" && (
                      <button type="button" onClick={() => startCancelInvoice(i.id)} className={cn(btnSoft, "min-h-9 whitespace-nowrap")}>
                        Điều chỉnh
                      </button>
                    )}
                    <button type="button" onClick={() => printInvoice(i)} className={cn(btnSoft, "min-h-9 whitespace-nowrap")}>
                      <Printer className="size-3.5" />
                      In
                    </button>
                  </>
                );
              }}
            />
          </Panel>
        </div>
      )}
    </>
  );
}
