"use client";

import { AlertTriangle, BookCopy, CheckCircle2, FileCheck2, MessageSquareWarning, Plus, RotateCcw, ShieldAlert, ShieldCheck } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { getSavedOrders, getServerSavedOrders, setCopyright, subscribeOrders } from "@/modules/orders/services";
import { CopyrightReviews } from "@/modules/reports/components/copyright-reviews";
import { RestrictedMaterials } from "@/modules/reports/components/restricted-materials";
import { PageHero } from "@/components/layout/page-hero";
import { EmptyState, Field, Notice, Panel, Pill, Table, Tabs, btnPrimary, btnSoft, inputCls, rowCls } from "@/components/ui-kit";
import { formatVnd } from "@/lib/format";
import { isLive } from "@/lib/mock-config";
import { cn } from "@/lib/utils";

type Role = "admin" | "staff";

/** Ngưỡng theo chính sách đang hiệu lực (xem Chính sách kinh doanh) */
const COPYRIGHT_MAX_RATIO = 10;
const COMPLAINT_WINDOW_HOURS = 48;
const STAFF_REFUND_LIMIT = 50_000;
const NOW = new Date(2025, 4, 24, 14, 20).getTime();

// ---------- Bản quyền ----------
type DocType = "normal" | "book" | "licensed" | "banned";
type ReviewResult = "accepted" | "needLicense" | "rejected" | "pendingAdmin";

interface Review {
  id: string;
  order: string;
  docType: DocType;
  ratio?: number;
  result: ReviewResult;
  note: string;
  reviewer: string;
  time: string;
}

const docLabel: Record<DocType, string> = {
  normal: "Tài liệu thông thường",
  book: "Sách, giáo trình đã xuất bản",
  licensed: "Tài liệu có giấy phép của chủ sở hữu",
  banned: "Nội dung bị pháp luật cấm",
};

const resultMeta: Record<ReviewResult, { label: string; tone: "green" | "amber" | "red" | "sky" }> = {
  accepted: { label: "Chấp nhận", tone: "green" },
  needLicense: { label: "Cần giấy phép", tone: "amber" },
  rejected: { label: "Từ chối", tone: "red" },
  pendingAdmin: { label: "Chờ Admin duyệt", tone: "sky" },
};

const sampleOrders = [
  { code: "DH-250524-012", title: "Hồ sơ năng lực công ty (10 cuốn)" },
  { code: "DH-250524-017", title: "Giáo trình Kinh tế vi mô (bản photo)" },
  { code: "DH-250524-018", title: "Tuyển tập đề thi đại học (in 30 bản)" },
];

// ---------- Khiếu nại ----------
type Cause = "shop" | "customer" | "none";
type Resolution = "reprintFree" | "refund" | "reprintPaid" | "reject";

interface Claim {
  id: string;
  order: string;
  description: string;
  defectQty: number;
  cause: Cause;
  resolution?: Resolution;
  refundAmount?: number;
  status: "open" | "escalated" | "closed";
  handler: string;
  time: string;
}

const causeLabel: Record<Cause, string> = { shop: "Lỗi cửa hàng", customer: "Lỗi tệp của khách", none: "Không lỗi" };
const resolutionLabel: Record<Resolution, string> = {
  reprintFree: "In lại miễn phí (xếp đầu hàng đợi)",
  refund: "Hoàn tiền",
  reprintPaid: "In lại có tính phí",
  reject: "Không xử lý",
};

const deliveredOrders = [
  { code: "DH-250524-004", title: "Bộ tài liệu đào tạo (25 cuốn)", deliveredAt: new Date(2025, 4, 24, 8, 30), unitPrice: 3_000, paid: 1_850_000 },
  { code: "DH-250523-020", title: "Standee cuốn nhôm TechDay", deliveredAt: new Date(2025, 4, 24, 9, 5), unitPrice: 150_000, paid: 600_000 },
  { code: "DH-250520-009", title: "Catalogue sản phẩm A4 (150 cuốn)", deliveredAt: new Date(2025, 4, 21, 16, 30), unitPrice: 25_000, paid: 3_750_000 },
];

const initialClaims: Claim[] = [
  { id: "KN-2405-003", order: "DH-250520-009", description: "5 cuốn bị lệch màu bìa so với bản duyệt", defectQty: 5, cause: "shop", resolution: "reprintFree", status: "closed", handler: "Phạm Minh Quân", time: "22/05 10:15" },
];

const hoursSince = (d: Date) => Math.max(0, Math.round((NOW - d.getTime()) / 3_600_000));

export function ComplianceWorkspace({ role }: { role: Role }) {
  const [tab, setTab] = useState<"copyright" | "materials" | "claims">("copyright");
  const [message, setMessage] = useState<{ text: string; tone: "success" | "warn" | "error" } | null>(null);
  const actor = role === "admin" ? "Phạm Minh Quân" : "Lê Văn Hùng";

  // --- bản quyền ---
  // Đơn khách vừa đặt có tài liệu trùng danh mục hạn chế, rồi tới đơn mẫu
  const saved = useSyncExternalStore(subscribeOrders, getSavedOrders, getServerSavedOrders);
  const [reviews, setReviews] = useState<Review[]>([
    { id: "r1", order: "DH-250523-011", docType: "book", ratio: 6.4, result: "accepted", note: "Trong ngưỡng cho phép", reviewer: "Ngô Thu Hà", time: "23/05 15:10" },
    { id: "r2", order: "DH-250523-016", docType: "book", ratio: 42, result: "pendingAdmin", note: "Nhân viên chưa chắc chắn về nguồn tài liệu", reviewer: "Ngô Thu Hà", time: "23/05 16:30" },
  ]);
  const [cr, setCr] = useState({ order: "", docType: "book" as DocType, pledged: true, requested: 40, total: 320, license: "" });

  const done = (code: string) => reviews.some((r) => r.order === code);
  const pendingOrders = [
    ...saved.filter((o) => o.copyright === "review").map((o) => ({ code: o.code, title: o.items?.filter((i) => i.restricted).map((i) => i.name).join(", ") || o.title })),
    ...sampleOrders.filter((o) => !done(o.code)),
  ];
  const orderCode = pendingOrders.some((o) => o.code === cr.order) ? cr.order : (pendingOrders[0]?.code ?? "");
  const flagged = saved.find((o) => o.code === orderCode)?.items?.filter((i) => i.restricted) ?? [];

  const ratio = cr.docType === "book" && cr.total > 0 ? Math.round((cr.requested / cr.total) * 1000) / 10 : undefined;
  const evaluation = useMemo((): { result: ReviewResult; note: string } | null => {
    if (!cr.pledged) return null;
    if (cr.docType === "banned") return { result: "rejected", note: "Nội dung bị pháp luật cấm không được tiếp nhận." };
    if (cr.docType === "normal" || cr.docType === "licensed") return { result: "accepted", note: cr.docType === "licensed" ? "Tài liệu có giấy phép của chủ sở hữu." : "Tài liệu không thuộc diện sách, giáo trình bảo hộ." };
    if (ratio === undefined || cr.requested > cr.total) return null;
    if (ratio <= COPYRIGHT_MAX_RATIO) return { result: "accepted", note: `Tỷ lệ ${ratio}% không vượt ngưỡng ${COPYRIGHT_MAX_RATIO}%.` };
    if (cr.license.trim()) return { result: "accepted", note: `Vượt ngưỡng nhưng khách xuất trình giấy phép số ${cr.license.trim()}.` };
    return { result: "needLicense", note: `Tỷ lệ ${ratio}% vượt ngưỡng ${COPYRIGHT_MAX_RATIO}%. Yêu cầu khách xuất trình giấy phép, không có thì từ chối.` };
  }, [cr, ratio]);

  const saveReview = (result: ReviewResult, note: string) => {
    const order = orderCode;
    if (!order) return;
    // Đơn thật: chấp nhận thì vào hàng đợi, từ chối thì khách thấy lý do; còn lại vẫn chờ
    if (result === "accepted") setCopyright(order, "allowed", note);
    if (result === "rejected") setCopyright(order, "rejected", note);
    setReviews((rs) => [{ id: `r${Date.now()}`, order, docType: cr.docType, ratio, result, note, reviewer: actor, time: "24/05 14:20" }, ...rs]);
    setMessage({
      text: result === "pendingAdmin" ? `Đã chuyển đơn ${order} cho Admin duyệt.` : `Đã lưu kết quả đánh giá bản quyền cho đơn ${order}: ${resultMeta[result].label}.`,
      tone: result === "rejected" || result === "needLicense" ? "warn" : "success",
    });
  };

  const decide = (id: string, approve: boolean) => {
    const target = reviews.find((r) => r.id === id);
    if (target) setCopyright(target.order, approve ? "allowed" : "rejected", target.note);
    setReviews((rs) => rs.map((r) => (r.id === id ? { ...r, result: approve ? "accepted" : "rejected", note: `${approve ? "Admin duyệt" : "Admin từ chối"} (${r.note})`, reviewer: actor } : r)));
    setMessage({ text: approve ? "Đã duyệt, đơn được tiếp nhận." : "Đã từ chối, đơn không được đưa vào hàng đợi.", tone: approve ? "success" : "warn" });
  };

  // --- khiếu nại ---
  const [claims, setClaims] = useState(initialClaims);
  const [form, setForm] = useState({ order: deliveredOrders[0].code, description: "", defectQty: 1, cause: "shop" as Cause });
  const [pickRes, setPickRes] = useState<Record<string, Resolution>>({});
  const order = deliveredOrders.find((o) => o.code === form.order)!;
  const hours = hoursSince(order.deliveredAt);
  const expired = hours > COMPLAINT_WINDOW_HOURS;
  const blocked = expired && role !== "admin";

  const openClaim = () => {
    if (!form.description.trim() || form.defectQty < 1) {
      setMessage({ text: "Cần mô tả lỗi và số lượng lỗi lớn hơn 0.", tone: "error" });
      return;
    }
    if (blocked) return;
    const c: Claim = { id: `KN-2405-${String(claims.length + 4).padStart(3, "0")}`, order: form.order, description: form.description.trim(), defectQty: form.defectQty, cause: form.cause, status: "open", handler: actor, time: "24/05 14:20" };
    setClaims((cs) => [c, ...cs]);
    setForm((f) => ({ ...f, description: "", defectQty: 1 }));
    setMessage({ text: `Đã ghi nhận khiếu nại ${c.id}. Phản hồi khách trong 1 ngày làm việc.`, tone: "success" });
  };

  const suggested = (c: Cause): Resolution[] => (c === "shop" ? ["reprintFree", "refund"] : c === "customer" ? ["reprintPaid"] : ["reject"]);
  const refundFor = (c: Claim) => {
    const o = deliveredOrders.find((x) => x.code === c.order)!;
    return Math.min(o.paid, c.defectQty * o.unitPrice);
  };

  const closeClaim = (c: Claim) => {
    const res = pickRes[c.id] ?? suggested(c.cause)[0];
    const amount = res === "refund" ? refundFor(c) : undefined;
    if (res === "refund" && amount! > STAFF_REFUND_LIMIT && role !== "admin") {
      setClaims((cs) => cs.map((x) => (x.id === c.id ? { ...x, status: "escalated", resolution: res, refundAmount: amount } : x)));
      setMessage({ text: `Số tiền hoàn ${formatVnd(amount!)} vượt hạn mức nhân viên (${formatVnd(STAFF_REFUND_LIMIT)}), đã chuyển Admin duyệt.`, tone: "warn" });
      return;
    }
    setClaims((cs) => cs.map((x) => (x.id === c.id ? { ...x, status: "closed", resolution: res, refundAmount: amount, handler: actor } : x)));
    setMessage({ text: res === "reprintFree" ? `Đã đóng ${c.id}: tạo đơn in lại miễn phí, xếp đầu hàng đợi.` : `Đã đóng khiếu nại ${c.id}: ${resolutionLabel[res]}.`, tone: "success" });
  };

  const openCount = claims.filter((c) => c.status !== "closed").length;
  const pendingAdmin = reviews.filter((r) => r.result === "pendingAdmin").length;

  return (
    <>
      <PageHero
        icon={FileCheck2}
        eyebrow="Tuân thủ / Giải quyết khiếu nại"
        title="Bản quyền & Khiếu nại"
        description="Kiểm tra tài liệu có bản quyền trước khi vào hàng đợi, và giải quyết khiếu nại in sai theo chính sách."
      />

      <Tabs
        label="Tuân thủ"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "copyright", label: "Kiểm tra bản quyền", icon: BookCopy, badge: isLive("reports") ? 0 : pendingOrders.length + (role === "admin" ? pendingAdmin : 0) },
          { id: "materials", label: "Danh mục hạn chế", icon: ShieldAlert },
          { id: "claims", label: "Khiếu nại in sai", icon: MessageSquareWarning, badge: openCount },
        ]}
      />

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      {tab === "materials" ? (
        <RestrictedMaterials canEdit={role === "admin"} />
      ) : tab === "copyright" && isLive("reports") ? (
        <CopyrightReviews role={role} />
      ) : tab === "copyright" ? (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Panel icon={ShieldCheck} title="Đánh giá bản quyền" description="Áp dụng cho đơn ở trạng thái Chờ kiểm tra. Căn cứ Điều 25 Luật Sở hữu trí tuệ.">
            <div className="space-y-4">
              <Field label="Đơn cần kiểm tra" htmlFor="cr-order">
                <select id="cr-order" value={orderCode} onChange={(e) => setCr({ ...cr, order: e.target.value })} className={inputCls}>
                  {pendingOrders.map((o) => <option key={o.code} value={o.code}>{o.code} – {o.title}</option>)}
                </select>
              </Field>
              {flagged.map((i) => (
                <p key={i.name} className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                  <b>{i.name}</b> ({i.pages} trang) trùng “{i.restricted}”
                </p>
              ))}
              <Field label="Loại tài liệu" htmlFor="cr-type">
                <select id="cr-type" value={cr.docType} onChange={(e) => setCr({ ...cr, docType: e.target.value as DocType })} className={inputCls}>
                  {(Object.keys(docLabel) as DocType[]).map((d) => <option key={d} value={d}>{docLabel[d]}</option>)}
                </select>
              </Field>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={cr.pledged} onChange={(e) => setCr({ ...cr, pledged: e.target.checked })} className="size-4 accent-[var(--primary)]" />
                Khách đã xác nhận cam kết bản quyền khi đặt đơn
              </label>
              {cr.docType === "book" && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Số trang yêu cầu" htmlFor="cr-req"><input id="cr-req" type="number" min={0} value={cr.requested} onChange={(e) => setCr({ ...cr, requested: Number(e.target.value) })} className={inputCls} /></Field>
                  <Field label="Tổng số trang" htmlFor="cr-total"><input id="cr-total" type="number" min={1} value={cr.total} onChange={(e) => setCr({ ...cr, total: Number(e.target.value) })} className={inputCls} /></Field>
                  <Field label="Số giấy phép (nếu có)" htmlFor="cr-lic"><input id="cr-lic" value={cr.license} onChange={(e) => setCr({ ...cr, license: e.target.value })} className={inputCls} /></Field>
                </div>
              )}
              {cr.docType === "book" && cr.requested > cr.total && <p role="alert" className="text-sm font-medium text-red-700">Số trang yêu cầu không được lớn hơn tổng số trang.</p>}

              <div className={cn("rounded-xl p-4 text-sm", !evaluation ? "bg-muted" : evaluation.result === "accepted" ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900")}>
                {!cr.pledged ? (
                  <p className="flex items-center gap-2 font-medium"><AlertTriangle className="size-4" />Cần khách xác nhận cam kết bản quyền trước khi đánh giá.</p>
                ) : evaluation ? (
                  <>
                    <p className="flex items-center gap-2 font-semibold">
                      {evaluation.result === "accepted" ? <CheckCircle2 className="size-4" /> : <ShieldAlert className="size-4" />}
                      Kết quả: {resultMeta[evaluation.result].label}
                      {ratio !== undefined && <span className="font-normal">• Tỷ lệ sao chép {ratio}%</span>}
                    </p>
                    <p className="mt-1">{evaluation.note}</p>
                  </>
                ) : (
                  <p>Nhập đủ thông tin để hệ thống đánh giá.</p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!evaluation || !orderCode} onClick={() => evaluation && saveReview(evaluation.result, evaluation.note)} className={btnPrimary}>Lưu kết quả</button>
                {evaluation?.result === "needLicense" && (
                  <button type="button" disabled={!orderCode} onClick={() => saveReview("rejected", evaluation.note)} className={btnSoft}>Từ chối in</button>
                )}
                {role === "staff" && (
                  <button type="button" disabled={!cr.pledged || !orderCode} onClick={() => saveReview("pendingAdmin", "Nhân viên không chắc chắn, chuyển Admin duyệt")} className={btnSoft}>Không chắc, chuyển Admin duyệt</button>
                )}
              </div>
            </div>
          </Panel>

          <Panel title="Kết quả đã đánh giá" description="Mỗi đơn có tài liệu thuộc diện này phải có kết quả trước khi vào hàng đợi.">
            <Table head={[{ label: "Đơn" }, { label: "Loại" }, { label: "Kết quả" }, { label: "Người đánh giá" }]} min={560}>
              {reviews.map((r) => (
                <tr key={r.id} className={rowCls}>
                  <td className="px-3 py-3 font-mono text-xs font-medium">{r.order}</td>
                  <td className="px-3 py-3">
                    {docLabel[r.docType]}
                    {r.ratio !== undefined && <span className="block text-xs text-muted-foreground">Sao chép {r.ratio}%</span>}
                  </td>
                  <td className="px-3 py-3">
                    <Pill tone={resultMeta[r.result].tone}>{resultMeta[r.result].label}</Pill>
                    <p className="mt-1 max-w-64 text-xs text-muted-foreground">{r.note}</p>
                    {r.result === "pendingAdmin" && role === "admin" && (
                      <div className="mt-2 flex gap-2">
                        <button type="button" onClick={() => decide(r.id, true)} className={btnSoft}>Duyệt</button>
                        <button type="button" onClick={() => decide(r.id, false)} className={btnSoft}>Từ chối</button>
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3 text-xs text-muted-foreground">{r.reviewer}<span className="block tabular-nums">{r.time}</span></td>
                </tr>
              ))}
            </Table>
          </Panel>
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Panel icon={Plus} title="Ghi nhận khiếu nại" description="Tiếp nhận trong 48 giờ sau khi khách nhận hàng, phản hồi trong 1 ngày làm việc.">
            <div className="space-y-4">
              <Field label="Đơn bị khiếu nại" htmlFor="kn-order">
                <select id="kn-order" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} className={inputCls}>
                  {deliveredOrders.map((o) => <option key={o.code} value={o.code}>{o.code} – {o.title}</option>)}
                </select>
              </Field>
              <p className={cn("flex items-start gap-2 rounded-lg p-3 text-sm", expired ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900")}>
                {expired ? <AlertTriangle className="mt-0.5 size-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0" />}
                {expired
                  ? `Khách nhận hàng cách đây ${hours} giờ, quá thời hạn ${COMPLAINT_WINDOW_HOURS} giờ. ${role === "admin" ? "Bạn là Admin nên được nhận xử lý." : "Chỉ Admin được nhận xử lý."}`
                  : `Khách nhận hàng cách đây ${hours} giờ, còn trong thời hạn khiếu nại.`}
              </p>
              <Field label="Mô tả lỗi" htmlFor="kn-desc"><textarea id="kn-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={cn(inputCls, "h-auto resize-none py-2")} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Số lượng lỗi" htmlFor="kn-qty"><input id="kn-qty" type="number" min={1} value={form.defectQty} onChange={(e) => setForm({ ...form, defectQty: Math.max(1, Number(e.target.value) || 1) })} className={inputCls} /></Field>
                <Field label="Nguyên nhân (sau khi đối chiếu tệp)" htmlFor="kn-cause">
                  <select id="kn-cause" value={form.cause} onChange={(e) => setForm({ ...form, cause: e.target.value as Cause })} className={inputCls}>
                    {(Object.keys(causeLabel) as Cause[]).map((c) => <option key={c} value={c}>{causeLabel[c]}</option>)}
                  </select>
                </Field>
              </div>
              <button type="button" disabled={blocked} onClick={openClaim} className={btnPrimary}>Ghi nhận khiếu nại</button>
            </div>
          </Panel>

          <Panel title="Danh sách khiếu nại">
            {claims.length === 0 ? (
              <EmptyState icon={MessageSquareWarning}>Chưa có khiếu nại nào.</EmptyState>
            ) : (
              <ul className="space-y-3">
                {claims.map((c) => {
                  const options = suggested(c.cause);
                  const isOpen = c.status !== "closed";
                  const canClose = c.status === "open" || role === "admin";
                  return (
                    <li key={c.id} className="rounded-xl bg-muted/50 p-4 text-sm ring-1 ring-foreground/8">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold"><span className="font-mono text-xs text-primary">{c.id}</span> • {c.order}</p>
                          <p className="mt-0.5">{c.description}</p>
                          <p className="text-xs text-muted-foreground">{c.defectQty} sản phẩm lỗi • {causeLabel[c.cause]} • {c.handler} • {c.time}</p>
                        </div>
                        <Pill tone={c.status === "closed" ? "green" : c.status === "escalated" ? "sky" : "amber"}>
                          {c.status === "closed" ? "Đã đóng" : c.status === "escalated" ? "Chờ Admin duyệt" : "Đang xử lý"}
                        </Pill>
                      </div>
                      {isOpen && canClose && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <select
                            aria-label="Hướng xử lý"
                            value={pickRes[c.id] ?? options[0]}
                            onChange={(e) => setPickRes((p) => ({ ...p, [c.id]: e.target.value as Resolution }))}
                            className={cn(inputCls, "h-9 w-auto min-w-56")}
                          >
                            {options.map((o) => <option key={o} value={o}>{resolutionLabel[o]}{o === "refund" ? ` (${formatVnd(refundFor(c))})` : ""}</option>)}
                          </select>
                          <button type="button" onClick={() => closeClaim(c)} className={btnSoft}>
                            <RotateCcw className="size-3.5" />
                            {role === "admin" && c.status === "escalated" ? "Duyệt và đóng" : "Chốt hướng xử lý và đóng"}
                          </button>
                        </div>
                      )}
                      {c.status === "closed" && c.resolution && (
                        <p className="mt-2 text-xs text-emerald-800">
                          Kết luận: {resolutionLabel[c.resolution]}{c.refundAmount ? ` • ${formatVnd(c.refundAmount)}` : ""}
                        </p>
                      )}
                      {c.status === "escalated" && role !== "admin" && <p className="mt-2 text-xs text-sky-800">Đang chờ Admin duyệt số tiền hoàn {formatVnd(c.refundAmount ?? 0)}.</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
