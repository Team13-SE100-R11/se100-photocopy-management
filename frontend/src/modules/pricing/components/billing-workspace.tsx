"use client";

import { useConfirm } from "@/components/confirm-dialog";
import { AlertTriangle, Ban, CheckCircle2, FilePlus2, Printer, ReceiptText, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHero } from "@/components/layout/page-hero";
import { Field, Notice, Panel, Pill, Table, Tabs, btnDanger, btnPrimary, btnSoft, inputCls, rowCls } from "@/components/ui-kit";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";

type Role = "admin" | "staff";
const STAFF_LIMIT = 50_000;

// ---------- Hoàn tiền ----------
type Situation = "cancelUnprinted" | "cancelPrinting" | "repriced" | "shopDefect";
type RefundStatus = "pending" | "done" | "rejected";

interface OrderRow {
  code: string;
  customer: string;
  paid: number;
  unitPrice: number;
  pages: number;
}

const orders: OrderRow[] = [
  { code: "DH-250524-012", customer: "Lớp KHMT2023", paid: 150_000, unitPrice: 300, pages: 1_000 },
  { code: "DH-250524-085", customer: "Nguyễn Đức Huy", paid: 186_000, unitPrice: 300, pages: 540 },
  { code: "DH-250524-005", customer: "Lê Minh Châu", paid: 64_000, unitPrice: 2_000, pages: 32 },
  { code: "DH-250524-002", customer: "Nguyễn Thị Mai", paid: 45_000, unitPrice: 300, pages: 150 },
];

const situationLabel: Record<Situation, string> = {
  cancelUnprinted: "Hủy đơn chưa in",
  cancelPrinting: "Hủy đơn đang in (trả tiền phần đã in)",
  repriced: "Đổi cấu hình, giá mới thấp hơn",
  shopDefect: "In sai do lỗi cửa hàng",
};

interface Refund {
  id: string;
  order: string;
  customer: string;
  situation: Situation;
  basis: string;
  amount: number;
  status: RefundStatus;
  requestedBy: string;
  handledBy?: string;
  txnId?: string;
  note?: string;
  time: string;
}

const initialRefunds: Refund[] = [
  { id: "HT-2405-004", order: "DH-250522-011", customer: "Trần Thị Mai", situation: "cancelPrinting", basis: "Đã in 40 trang × 300đ = 12.000đ; hoàn 30.000đ", amount: 30_000, status: "pending", requestedBy: "Ngô Thu Hà", time: "24/05 10:40" },
  { id: "HT-2405-003", order: "DH-250523-020", customer: "Trần Quốc Huy", situation: "repriced", basis: "Đổi màu sang đen trắng, giá mới thấp hơn 17.000đ", amount: 17_000, status: "pending", requestedBy: "Lê Văn Hùng", time: "24/05 09:55" },
  { id: "HT-2405-002", order: "DH-250521-007", customer: "Phạm Gia Bảo", situation: "shopDefect", basis: "In lệch lề 8 trang × 300đ", amount: 2_400, status: "done", requestedBy: "Ngô Thu Hà", handledBy: "Lê Văn Hùng", txnId: "FT25142AB10", time: "21/05 16:20" },
];

// ---------- Hóa đơn ----------
type InvoiceStatus = "issued" | "cancelled" | "adjustment";
interface Invoice {
  id: string;
  no: string;
  order: string;
  buyer: string;
  taxCode?: string;
  total: number;
  status: InvoiceStatus;
  issuedAt: string;
  note?: string;
}

const invoiceMeta: Record<InvoiceStatus, { label: string; tone: "green" | "gray" | "sky" }> = {
  issued: { label: "Đã phát hành", tone: "green" },
  cancelled: { label: "Đã hủy", tone: "gray" },
  adjustment: { label: "Hóa đơn điều chỉnh", tone: "sky" },
};

const initialInvoices: Invoice[] = [
  { id: "i1", no: "HD-2505-0041", order: "DH-250520-009", buyer: "Đoàn Thanh niên Khoa CNTT", taxCode: "0312345678", total: 300_000, status: "issued", issuedAt: "21/05 16:35" },
  { id: "i2", no: "HD-2505-0042", order: "DH-250523-014", buyer: "CLB Tin học", taxCode: "0312345678", total: 60_000, status: "issued", issuedAt: "24/05 09:20" },
  { id: "i3", no: "HD-2505-0039", order: "DH-250519-004", buyer: "Van phong Khoa CNPM", taxCode: "0312000111", total: 120_000, status: "cancelled", issuedAt: "19/05 11:00", note: "Sai tên đơn vị, đã lập hóa đơn thay thế" },
  { id: "i4", no: "HD-2505-0040", order: "DH-250519-004", buyer: "Văn phòng Khoa Công nghệ Phần mềm", taxCode: "0312000111", total: 120_000, status: "issued", issuedAt: "19/05 11:20", note: "Thay thế HD-2505-0039" },
];

export function BillingWorkspace({ role }: { role: Role }) {
  const [tab, setTab] = useState<"refund" | "invoice">("refund");
  const [message, setMessage] = useState<{ text: string; tone: "success" | "warn" | "error" } | null>(null);
  const actor = role === "admin" ? "Phạm Minh Quân" : "Lê Văn Hùng";

  // --- hoàn tiền ---
  const [refunds, setRefunds] = useState(initialRefunds);
  const [form, setForm] = useState({ order: orders[0].code, situation: "cancelPrinting" as Situation, printed: 40, finishing: 0, newTotal: 440_000, defect: 4 });
  const [approving, setApproving] = useState<string | null>(null);
  const [txn, setTxn] = useState("");
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const o = orders.find((x) => x.code === form.order)!;

  const calc = useMemo(() => {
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
    const clamped = Math.max(0, Math.min(o.paid, Math.round(amount)));
    return { amount: clamped, basis, raw: amount };
  }, [form, o]);

  const submitRefund = () => {
    if (calc.amount <= 0) return;
    const id = `HT-2405-${String(refunds.length + 5).padStart(3, "0")}`;
    setRefunds((rs) => [{ id, order: o.code, customer: o.customer, situation: form.situation, basis: calc.basis, amount: calc.amount, status: "pending", requestedBy: actor, time: "24/05 14:20" }, ...rs]);
    setMessage({
      text: calc.amount > STAFF_LIMIT ? `Đã tạo yêu cầu ${id} (${formatVnd(calc.amount)}). Số tiền trên ${formatVnd(STAFF_LIMIT)} nên chờ Admin duyệt.` : `Đã tạo yêu cầu ${id} (${formatVnd(calc.amount)}), nhân viên duyệt được.`,
      tone: "success",
    });
  };

  const canApprove = (r: Refund) => role === "admin" || r.amount <= STAFF_LIMIT;

  const [invoices, setInvoices] = useState(initialInvoices);
  const [confirmNode, ask] = useConfirm();
  const approve = (r: Refund) => {
    if (txn.trim().length < 5) return;
    if (!canApprove(r)) return;
    ask({
      title: `Hoàn ${formatVnd(r.amount)} cho ${r.customer}?`,
      danger: true,
      lines: [
        <>Đơn <b>{r.order}</b>, mã giao dịch <b>{txn.trim()}</b>.</>,
        "Hệ thống lập hóa đơn điều chỉnh giảm, không hủy được sau khi xác nhận.",
        "Doanh thu của ca hiện tại giảm tương ứng.",
      ],
      confirmLabel: "Xác nhận hoàn tiền",
      onConfirm: () => doApprove(r),
    });
  };
  const doApprove = (r: Refund) => {
    if (!canApprove(r)) return;
    if (refunds.some((x) => x.txnId === txn.trim())) {
      setMessage({ text: "Mã giao dịch này đã được ghi nhận cho khoản hoàn khác.", tone: "error" });
      return;
    }
    setRefunds((rs) => rs.map((x) => (x.id === r.id ? { ...x, status: "done", handledBy: actor, txnId: txn.trim() } : x)));
    // Hoàn tiền sinh hóa đơn điều chỉnh (4.4.6)
    setInvoices((is) => [{ id: `i${Date.now()}`, no: `HD-2505-${String(40 + is.length + 3).padStart(4, "0")}`, order: r.order, buyer: r.customer, total: -r.amount, status: "adjustment", issuedAt: "24/05 14:20", note: `Điều chỉnh giảm theo yêu cầu hoàn tiền ${r.id}` }, ...is]);
    setMessage({ text: `Đã hoàn ${formatVnd(r.amount)} cho ${r.customer} và lập hóa đơn điều chỉnh.`, tone: "success" });
    setApproving(null);
    setTxn("");
  };

  const reject = (r: Refund) => {
    if (rejectReason.trim().length < 5) return;
    setRefunds((rs) => rs.map((x) => (x.id === r.id ? { ...x, status: "rejected", handledBy: actor, note: rejectReason.trim() } : x)));
    setMessage({ text: `Đã từ chối yêu cầu ${r.id}.`, tone: "warn" });
    setRejecting(null);
    setRejectReason("");
  };

  // --- hóa đơn ---
  const [inv, setInv] = useState({ order: "DH-250524-005", buyer: "", taxCode: "", total: 210_000 });
  const [invError, setInvError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [invQuery, setInvQuery] = useState("");
  const [invStatus, setInvStatus] = useState("all");
  const [cancelReason, setCancelReason] = useState("");

  const issue = () => {
    const tax = inv.taxCode.replace(/\s|-/g, "");
    if (!inv.buyer.trim() || !/^\d{10}(\d{3})?$/.test(tax)) {
      setInvError("Cần tên công ty và mã số thuế gồm 10 hoặc 13 chữ số.");
      return;
    }
    setInvError(null);
    setInvoices((is) => [{ id: `i${Date.now()}`, no: `HD-2505-${String(40 + is.length + 3).padStart(4, "0")}`, order: inv.order, buyer: inv.buyer.trim(), taxCode: tax, total: inv.total, status: "issued", issuedAt: "24/05 14:20" }, ...is]);
    setMessage({ text: `Đã xuất hóa đơn công ty cho đơn ${inv.order}.`, tone: "success" });
    setInv({ ...inv, buyer: "", taxCode: "" });
  };

  const replaceInvoice = (i: Invoice) => {
    if (cancelReason.trim().length < 5) return;
    setInvoices((is) => [
      { id: `i${Date.now()}`, no: `HD-2505-${String(40 + is.length + 3).padStart(4, "0")}`, order: i.order, buyer: i.buyer, taxCode: i.taxCode, total: i.total, status: "issued", issuedAt: "24/05 14:20", note: `Thay thế ${i.no}: ${cancelReason.trim()}` },
      ...is.map((x) => (x.id === i.id ? { ...x, status: "cancelled" as const, note: `Đã hủy: ${cancelReason.trim()}` } : x)),
    ]);
    setMessage({ text: `Đã hủy ${i.no} và lập hóa đơn thay thế. Hóa đơn cũ được giữ lại, không xóa.`, tone: "success" });
    setCancelling(null);
    setCancelReason("");
  };

  const pending = refunds.filter((r) => r.status === "pending" && canApprove(r)).length;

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
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Panel icon={Undo2} title="Tính tiền hoàn" description="Tiền hoàn không âm và không vượt số tiền đã thanh toán.">
            <div className="space-y-4">
              <Field label="Đơn" htmlFor="rf-order">
                <select id="rf-order" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} className={inputCls}>
                  {orders.map((x) => <option key={x.code} value={x.code}>{x.code} – {x.customer} (đã trả {formatVnd(x.paid)})</option>)}
                </select>
              </Field>
              <Field label="Tình huống" htmlFor="rf-sit">
                <select id="rf-sit" value={form.situation} onChange={(e) => setForm({ ...form, situation: e.target.value as Situation })} className={inputCls}>
                  {(Object.keys(situationLabel) as Situation[]).map((s) => <option key={s} value={s}>{situationLabel[s]}</option>)}
                </select>
              </Field>
              {form.situation === "cancelPrinting" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Số bản đã in đạt" htmlFor="rf-printed"><input id="rf-printed" type="number" min={0} value={form.printed} onChange={(e) => setForm({ ...form, printed: Math.max(0, Number(e.target.value) || 0) })} className={inputCls} /></Field>
                  <Field label="Gia công đã làm (đ)" htmlFor="rf-fin"><input id="rf-fin" type="number" min={0} value={form.finishing} onChange={(e) => setForm({ ...form, finishing: Math.max(0, Number(e.target.value) || 0) })} className={inputCls} /></Field>
                </div>
              )}
              {form.situation === "repriced" && (
                <Field label="Giá mới của đơn (đ)" htmlFor="rf-new"><input id="rf-new" type="number" min={0} value={form.newTotal} onChange={(e) => setForm({ ...form, newTotal: Math.max(0, Number(e.target.value) || 0) })} className={inputCls} /></Field>
              )}
              {form.situation === "shopDefect" && (
                <Field label="Số bản lỗi" htmlFor="rf-def"><input id="rf-def" type="number" min={1} value={form.defect} onChange={(e) => setForm({ ...form, defect: Math.max(1, Number(e.target.value) || 1) })} className={inputCls} /></Field>
              )}

              <div className="rounded-xl bg-primary/5 p-4 text-sm">
                <p className="text-muted-foreground">{calc.basis}</p>
                <p className="mt-2 flex items-end justify-between">
                  <span className="font-semibold">Tiền hoàn đề xuất</span>
                  <span className="text-2xl font-extrabold tracking-tight text-primary tabular-nums">{formatVnd(calc.amount)}</span>
                </p>
                {calc.raw < 0 && <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-800"><AlertTriangle className="size-3.5" />Khoản này âm nên không có tiền hoàn.</p>}
                {calc.raw > o.paid && <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-800"><AlertTriangle className="size-3.5" />Đã giới hạn bằng số tiền khách đã thanh toán.</p>}
                {calc.amount > STAFF_LIMIT && <p className="mt-2 text-xs font-medium text-sky-800">Trên {formatVnd(STAFF_LIMIT)}: cần Admin duyệt.</p>}
              </div>
              <button type="button" disabled={calc.amount <= 0} onClick={submitRefund} className={btnPrimary}>Gửi yêu cầu hoàn tiền</button>
            </div>
          </Panel>

          <Panel title="Yêu cầu hoàn tiền">
            <ul className="space-y-3">
              {refunds.map((r) => (
                <li key={r.id} className="rounded-xl bg-muted/50 p-4 text-sm ring-1 ring-foreground/8">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold"><span className="font-mono text-xs text-primary">{r.id}</span> • {r.order}</p>
                      <p>{r.customer} • {situationLabel[r.situation]}</p>
                      <p className="text-xs text-muted-foreground">{r.basis}</p>
                      <p className="text-xs text-muted-foreground">Đề xuất bởi {r.requestedBy} • {r.time}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-extrabold tabular-nums">{formatVnd(r.amount)}</p>
                      <Pill tone={r.status === "done" ? "green" : r.status === "rejected" ? "gray" : canApprove(r) ? "amber" : "sky"}>
                        {r.status === "done" ? "Đã hoàn" : r.status === "rejected" ? "Đã từ chối" : canApprove(r) ? "Chờ duyệt" : "Chờ Admin duyệt"}
                      </Pill>
                    </div>
                  </div>
                  {r.status === "done" && <p className="mt-2 text-xs text-emerald-800">Đã hoàn bởi {r.handledBy} • mã giao dịch {r.txnId}</p>}
                  {r.status === "rejected" && <p className="mt-2 text-xs text-muted-foreground">Lý do từ chối: {r.note}</p>}
                  {r.status === "pending" && canApprove(r) && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {approving === r.id ? (
                        <>
                          <input autoFocus aria-label="Mã giao dịch hoàn tiền" value={txn} onChange={(e) => setTxn(e.target.value)} placeholder="Mã giao dịch ngân hàng / mã biên nhận" className={cn(inputCls, "h-9 w-64")} />
                          <button type="button" disabled={txn.trim().length < 5} onClick={() => approve(r)} className={btnPrimary}><CheckCircle2 className="size-4" />Đã hoàn tiền</button>
                          <button type="button" onClick={() => setApproving(null)} className={btnSoft}>Hủy</button>
                        </>
                      ) : rejecting === r.id ? (
                        <>
                          <input autoFocus aria-label="Lý do từ chối" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Lý do từ chối" className={cn(inputCls, "h-9 w-64")} />
                          <button type="button" disabled={rejectReason.trim().length < 5} onClick={() => reject(r)} className={btnDanger}>Từ chối</button>
                          <button type="button" onClick={() => setRejecting(null)} className={btnSoft}>Hủy</button>
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={() => { setApproving(r.id); setRejecting(null); }} className={btnSoft}>Duyệt và hoàn tiền</button>
                          <button type="button" onClick={() => { setRejecting(r.id); setApproving(null); }} className={btnDanger}><Ban className="size-3.5" />Từ chối</button>
                        </>
                      )}
                    </div>
                  )}
                  {r.status === "pending" && !canApprove(r) && <p className="mt-2 text-xs text-sky-800">Số tiền trên {formatVnd(STAFF_LIMIT)}, đã chuyển Admin duyệt.</p>}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Panel icon={FilePlus2} title="Xuất hóa đơn công ty" description="Dùng khi khách cần hóa đơn đứng tên công ty, nhập tên công ty và mã số thuế.">
            <div className="space-y-4">
              <Field label="Đơn đã thanh toán" htmlFor="iv-order">
                <select id="iv-order" value={inv.order} onChange={(e) => { const x = orders.find((y) => y.code === e.target.value)!; setInv({ ...inv, order: x.code, total: x.paid }); }} className={inputCls}>
                  {orders.map((x) => <option key={x.code} value={x.code}>{x.code} – {formatVnd(x.paid)}</option>)}
                </select>
              </Field>
              <Field label="Tên công ty" htmlFor="iv-buyer"><input id="iv-buyer" value={inv.buyer} onChange={(e) => setInv({ ...inv, buyer: e.target.value })} className={inputCls} /></Field>
              <Field label="Mã số thuế" htmlFor="iv-tax" hint="10 hoặc 13 chữ số"><input id="iv-tax" inputMode="numeric" value={inv.taxCode} onChange={(e) => setInv({ ...inv, taxCode: e.target.value })} className={inputCls} /></Field>
              {invError && <p role="alert" className="flex items-center gap-2 text-sm font-medium text-red-700"><AlertTriangle className="size-4" />{invError}</p>}
              <button type="button" onClick={issue} className={btnPrimary}>Xuất hóa đơn</button>
            </div>
          </Panel>

          <Panel title="Danh sách hóa đơn" description="Chỉ được hủy hoặc điều chỉnh, không xóa.">
            <div className="mb-3 flex flex-wrap gap-2">
              <input aria-label="Tìm hóa đơn" value={invQuery} onChange={(e) => setInvQuery(e.target.value)} placeholder="Tìm số hóa đơn, mã đơn, người mua, MST" className={cn(inputCls, "h-9 min-w-0 flex-1")} />
              <select aria-label="Lọc trạng thái" value={invStatus} onChange={(e) => setInvStatus(e.target.value)} className={cn(inputCls, "h-9 w-auto")}>
                <option value="all">Tất cả trạng thái</option>
                {Object.entries(invoiceMeta).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <Table head={[{ label: "Số hóa đơn" }, { label: "Người mua" }, { label: "Tổng tiền", right: true }, { label: "Trạng thái" }, { label: "Thao tác", right: true }]} min={720}>
              {invoices
                .filter((i) => invStatus === "all" || i.status === invStatus)
                .filter((i) => !invQuery.trim() || [i.no, i.order, i.buyer, i.taxCode ?? ""].join(" ").toLowerCase().includes(invQuery.trim().toLowerCase()))
                .map((i) => (
                <tr key={i.id} className={rowCls}>
                  <td className="px-3 py-3">
                    <p className="font-mono text-xs font-semibold">{i.no}</p>
                    <p className="text-xs text-muted-foreground">{i.order} • {i.issuedAt}</p>
                  </td>
                  <td className="px-3 py-3">
                    {i.buyer}
                    {i.taxCode && <span className="block font-mono text-xs text-muted-foreground">MST {i.taxCode}</span>}
                    {i.note && <span className="block max-w-56 text-xs text-muted-foreground">{i.note}</span>}
                  </td>
                  <td className={cn("px-3 py-3 text-right font-semibold tabular-nums", i.total < 0 && "text-red-600")}>{i.total < 0 ? "−" : ""}{formatVnd(Math.abs(i.total))}</td>
                  <td className="px-3 py-3"><Pill tone={invoiceMeta[i.status].tone}>{invoiceMeta[i.status].label}</Pill></td>
                  <td className="px-3 py-3">
                    <div className="flex justify-end gap-2">
                      {i.status === "issued" && (
                        cancelling === i.id ? (
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <input autoFocus aria-label="Lý do hủy hóa đơn" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Sai thông tin gì?" className={cn(inputCls, "h-9 w-44")} />
                            <button type="button" disabled={cancelReason.trim().length < 5} onClick={() => replaceInvoice(i)} className={btnDanger}>Hủy và thay thế</button>
                            <button type="button" onClick={() => setCancelling(null)} className={btnSoft}>Đóng</button>
                          </div>
                        ) : (
                          <>
                            <button type="button" onClick={() => setCancelling(i.id)} className={cn(btnSoft, "whitespace-nowrap")}>Điều chỉnh</button>
                            <button type="button" onClick={() => window.print()} className={btnSoft}><Printer className="size-3.5" />In</button>
                          </>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          </Panel>
        </div>
      )}
    </>
  );
}
