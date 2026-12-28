"use client";

import { AlertTriangle, BookCopy, CheckCircle2, FileCheck2, MessageSquareWarning, Plus, RotateCcw, ShieldAlert, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { getSavedOrders, getServerSavedOrders, setCopyright, subscribeOrders } from "@/modules/orders/services";
import { CopyrightReviews } from "@/modules/reports/components/copyright-reviews";
import { RestrictedMaterials } from "@/modules/reports/components/restricted-materials";
import { PageHero } from "@/components/layout/page-hero";
import { EmptyState, Field, Notice, Panel, Pill, Table, Tabs, btnPrimary, btnSoft, inputCls, rowCls } from "@/components/ui-kit";
import { formatVnd } from "@/lib/format";
import { useCurrentUserName } from "@/lib/current-user";
import { isLive } from "@/lib/mock-config";
import { cn } from "@/lib/utils";
import { getClaims, getServerClaims, subscribeClaims, createQualityClaim, updateQualityClaim, type ClaimCause, type ClaimResolution, type QualityClaim } from "@/modules/accounts/services/claims-store";
import { trackedOrders, createReprintOrder, type TrackedOrder } from "@/modules/orders/services";
import { AssignClaimDocument, useClaimDocument, IncidentReprint } from "@/modules/accounts/components/claim-document";
import { createStaffQualityClaim, decideQualityClaim, listDeliveredOrdersForStaff, listQualityClaimsForStaff, setQualityClaimCause } from "@/modules/accounts/claim-actions";
import { unwrap } from "@/lib/action-result";

type Role = "admin" | "staff";

/** Ngưỡng theo chính sách đang hiệu lực (xem Chính sách kinh doanh) */
const COPYRIGHT_MAX_RATIO = 10;
const COMPLAINT_WINDOW_HOURS = 48;
const STAFF_REFUND_LIMIT = 50_000;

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
type Cause = ClaimCause;
type Resolution = ClaimResolution;

const causeLabel: Record<Cause, string> = { shop: "Lỗi cửa hàng", customer: "Lỗi tệp của khách", none: "Không lỗi" };
const resolutionLabel: Record<Resolution, string> = {
  reprintFree: "In lại miễn phí (xếp đầu hàng đợi)",
  refund: "Hoàn tiền",
  reprintPaid: "In lại có tính phí",
  reject: "Không xử lý",
};

const deliveredAtOf = (order: TrackedOrder) => {
  if (!order.deliveredAt) return null;
  const date = new Date(order.deliveredAt);
  return Number.isNaN(date.getTime()) ? null : date;
};

const orderedQuantity = (order: TrackedOrder) => {
  const label = `${order.quantityLabel ?? ""} ${order.title}`;
  const match = /[×x(]\s*(\d+)\s*(?:bản|bộ|cuốn)/i.exec(label);
  return match ? Math.max(1, Number(match[1])) : 1;
};

const hoursSince = (date: Date) => Math.max(0, Math.round((Date.now() - date.getTime()) / 3_600_000));

export function ComplianceWorkspace({ role }: { role: Role }) {
  const liveClaimsEnabled = isLive("accounts");
  const [tab, setTab] = useState<"copyright" | "materials" | "claims">("copyright");
  const [message, setMessage] = useState<{ text: string; tone: "success" | "warn" | "error" } | null>(null);
  const actor = useCurrentUserName();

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
  const mockClaims = useSyncExternalStore(subscribeClaims, getClaims, getServerClaims);
  const [liveClaims, setLiveClaims] = useState<QualityClaim[]>([]);
  const [liveClaimOrders, setLiveClaimOrders] = useState<TrackedOrder[]>([]);
  const [claimsError, setClaimsError] = useState("");
  const claims = liveClaimsEnabled ? liveClaims : mockClaims;
  const refreshClaims = async () => {
    const next = await unwrap(listQualityClaimsForStaff());
    setLiveClaims(next);
    setClaimsError("");
  };
  useEffect(() => {
    if (!liveClaimsEnabled) return;
    let active = true;
    void Promise.all([unwrap(listQualityClaimsForStaff()), unwrap(listDeliveredOrdersForStaff())]).then(([nextClaims, orders]) => {
      if (active) {
        setLiveClaims(nextClaims);
        setLiveClaimOrders(orders);
        setClaimsError("");
      }
    }).catch((cause: unknown) => {
      if (active) setClaimsError(cause instanceof Error ? cause.message : "Không tải được khiếu nại.");
    });
    return () => { active = false; };
  }, [liveClaimsEnabled]);
  const savedOrders = useSyncExternalStore(subscribeOrders, getSavedOrders, getServerSavedOrders);
  const allOrders = useMemo(
    () => liveClaimsEnabled ? liveClaimOrders : [...savedOrders, ...trackedOrders.filter((order) => !savedOrders.some((saved) => saved.code === order.code))],
    [liveClaimOrders, liveClaimsEnabled, savedOrders],
  );
  const deliveredOrders = allOrders.filter((order) => order.step === 5);
  const [form, setForm] = useState({ order: trackedOrders.find((order) => order.step === 5)?.code ?? "", description: "", defectQty: 1, cause: "shop" as Cause });
  const selectedOrderCode = liveClaimsEnabled && liveClaimOrders.length && !liveClaimOrders.some((order) => order.code === form.order)
    ? liveClaimOrders[0].code
    : form.order;
  const [pickRes, setPickRes] = useState<Record<string, Resolution>>({});
  const order = deliveredOrders.find((candidate) => candidate.code === selectedOrderCode);
  const deliveredAt = order ? deliveredAtOf(order) : null;
  const hours = deliveredAt ? hoursSince(deliveredAt) : Number.POSITIVE_INFINITY;
  const expired = !deliveredAt || hours > COMPLAINT_WINDOW_HOURS;
  const blocked = expired && role !== "admin";

  const documentChoice = useClaimDocument(liveClaimsEnabled ? selectedOrderCode : "");
  const openClaim = async () => {
    if (!order || order.step !== 5 || !form.description.trim() || form.defectQty < 1) {
      setMessage({ text: "Cần mô tả lỗi và số lượng lỗi lớn hơn 0.", tone: "error" });
      return;
    }
    if (blocked) return;
    if (liveClaimsEnabled) {
      try {
        const claimCode = await unwrap(createStaffQualityClaim({ configId: documentChoice.id, orderCode: order.code, description: form.description, defectQty: form.defectQty, cause: form.cause }));
        await refreshClaims();
        setForm((f) => ({ ...f, description: "", defectQty: 1 }));
        setMessage({ text: `Đã ghi nhận khiếu nại ${claimCode}. Phản hồi khách trong 1 ngày làm việc.`, tone: "success" });
      } catch (cause: unknown) {
        setMessage({ text: cause instanceof Error ? cause.message : "Không ghi được khiếu nại.", tone: "error" });
      }
      return;
    }
    const c = createQualityClaim({
      order: order.code,
      ownerId: order.ownerId,
      customer: order.customer ?? "Khách hàng",
      phone: order.phone ?? "",
      description: form.description.trim(),
      defectQty: form.defectQty,
      cause: form.cause,
      paidAmount: order.amountPaid ?? order.total ?? 0,
      unitPrice: order.total ? order.total / orderedQuantity(order) : undefined,
      deliveredAt: deliveredAt?.toISOString() ?? "",
      isOverdue: expired,
    });
    setForm((f) => ({ ...f, description: "", defectQty: 1 }));
    setMessage({ text: `Đã ghi nhận khiếu nại ${c.id}. Phản hồi khách trong 1 ngày làm việc.`, tone: "success" });
  };

  const suggested = (cause?: Cause): Resolution[] => (cause === "shop" ? ["reprintFree", "refund"] : cause === "customer" ? ["reprintPaid"] : cause === "none" ? ["reject"] : []);
  const refundFor = (claim: QualityClaim) => {
    const orderForClaim = allOrders.find((candidate) => candidate.code === claim.order);
    const paid = claim.paidAmount ?? orderForClaim?.amountPaid ?? orderForClaim?.total ?? 0;
    const unitPrice = claim.unitPrice ?? (orderForClaim?.total ? orderForClaim.total / orderedQuantity(orderForClaim) : 0);
    return Math.min(paid, Math.round(claim.defectQty * unitPrice));
  };

  const closeClaim = async (claim: QualityClaim) => {
    const options = suggested(claim.cause);
    const res = options.find((o) => o === pickRes[claim.id]) ?? (claim.refundAmount ? "refund" : options[0]);
    if (!res) return;
    const amount = res === "refund" ? refundFor(claim) : undefined;
    if (liveClaimsEnabled) {
      try {
        const result = await unwrap(decideQualityClaim({ claimCode: claim.id, cause: claim.cause!, resolution: res }));
        await refreshClaims();
        setMessage({ text: result.escalated ? `Đã chuyển ${claim.id} cho Admin duyệt.` : `Đã xử lý khiếu nại ${claim.id}.`, tone: result.escalated ? "warn" : "success" });
      } catch (cause: unknown) {
        setMessage({ text: cause instanceof Error ? cause.message : "Không xử lý được khiếu nại.", tone: "error" });
      }
      return;
    }
    if (res === "refund" && amount! > STAFF_REFUND_LIMIT && role !== "admin") {
      updateQualityClaim(claim.id, { status: "escalated", resolution: res, refundAmount: amount, cause: claim.cause, handler: actor });
      setMessage({ text: `Số tiền hoàn ${formatVnd(amount!)} vượt hạn mức nhân viên (${formatVnd(STAFF_REFUND_LIMIT)}), đã chuyển Admin duyệt.`, tone: "warn" });
      return;
    }
    const source = allOrders.find((orderForClaim) => orderForClaim.code === claim.order);
    const reprint = res === "reprintFree" && source
      ? createReprintOrder(source, claim.description, claim.defectQty, claim.id)
      : undefined;
    updateQualityClaim(claim.id, {
      status: "closed",
      resolution: res,
      refundAmount: amount,
      handler: actor,
      cause: claim.cause,
      reprintOrder: reprint?.code,
    });
    setMessage({ text: res === "reprintFree" ? `Đã đóng ${claim.id}: tạo đơn in lại ${reprint?.code ?? ""}, xếp đầu hàng đợi.` : `Đã đóng khiếu nại ${claim.id}: ${resolutionLabel[res]}.`, tone: "success" });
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
      {claimsError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{claimsError}</p>}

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
              {liveClaimsEnabled && <IncidentReprint />}
              <Field label="Đơn bị khiếu nại" htmlFor="kn-order">
                <select id="kn-order" value={selectedOrderCode} onChange={(e) => setForm({ ...form, order: e.target.value })} className={inputCls}>
                  {deliveredOrders.map((o) => <option key={o.code} value={o.code}>{o.code} – {o.title}</option>)}
                </select>
              </Field>
              <p className={cn("flex items-start gap-2 rounded-lg p-3 text-sm", expired ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900")}>
                {expired ? <AlertTriangle className="mt-0.5 size-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0" />}
                {expired
                  ? deliveredAt
                    ? `Khách nhận hàng cách đây ${hours} giờ, quá thời hạn ${COMPLAINT_WINDOW_HOURS} giờ. ${role === "admin" ? "Bạn là Admin nên được nhận xử lý." : "Chỉ Admin được nhận xử lý."}`
                    : `Đơn chưa có mốc thời gian giao hàng. ${role === "admin" ? "Admin có thể tiếp nhận sau khi xác minh." : "Cần xác minh thời điểm giao trước khi tiếp nhận."}`
                  : `Khách nhận hàng cách đây ${hours} giờ, còn trong thời hạn khiếu nại.`}
              </p>
              {liveClaimsEnabled && documentChoice.field}
              <Field label="Mô tả lỗi" htmlFor="kn-desc"><textarea id="kn-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={cn(inputCls, "h-auto resize-none py-2")} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Số lượng lỗi" htmlFor="kn-qty"><input id="kn-qty" max={documentChoice.max} type="number" min={1} value={form.defectQty} onChange={(e) => setForm({ ...form, defectQty: Math.max(1, Number(e.target.value) || 1) })} className={inputCls} /></Field>
                <Field label="Nguyên nhân (sau khi đối chiếu tệp)" htmlFor="kn-cause">
                  <select id="kn-cause" value={form.cause} onChange={(e) => setForm({ ...form, cause: e.target.value as Cause })} className={inputCls}>
                    {(Object.keys(causeLabel) as Cause[]).map((c) => <option key={c} value={c}>{causeLabel[c]}</option>)}
                  </select>
                </Field>
              </div>
              <button type="button" disabled={blocked || (liveClaimsEnabled && (!documentChoice.id || form.defectQty > (documentChoice.max ?? 0)))} onClick={openClaim} className={btnPrimary}>Ghi nhận khiếu nại</button>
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
                  const claimOrder = allOrders.find((candidate) => candidate.code === c.order);
                  return (
                    <li key={c.id} className="rounded-xl bg-muted/50 p-4 text-sm ring-1 ring-foreground/8">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold"><span className="font-mono text-xs text-primary">{c.id}</span> • {c.order}</p>
                          <p className="mt-0.5">{c.description}</p>
                          <p className="text-xs text-muted-foreground">{c.document && c.document + " · "}{c.defectQty} sản phẩm lỗi • {c.cause ? causeLabel[c.cause] : "Chưa xác định nguyên nhân"} • {c.handler} • {c.time}</p>
                          {claimOrder?.customer && <p className="mt-1 text-xs text-muted-foreground">{claimOrder.customer}{claimOrder.phone ? ` · ${claimOrder.phone}` : ""}</p>}
                        </div>
                        <Pill tone={c.status === "closed" ? "green" : c.status === "escalated" ? "sky" : "amber"}>
                          {c.status === "closed" ? "Đã đóng" : c.status === "escalated" ? "Chờ Admin duyệt" : "Đang xử lý"}
                        </Pill>
                      </div>
                      {isOpen && canClose && liveClaimsEnabled && !c.document && (
                        <AssignClaimDocument code={c.id} order={c.order} refresh={refreshClaims} />
                      )}
                      {isOpen && canClose && (!liveClaimsEnabled || c.document) && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <select
                            aria-label="Nguyên nhân khiếu nại"
                            value={c.cause ?? ""}
                            onChange={(event) => {
                              const cause = event.target.value as Cause;
                              if (liveClaimsEnabled) {
                                void unwrap(setQualityClaimCause(c.id, cause)).then(refreshClaims).catch((error: unknown) => setMessage({ text: error instanceof Error ? error.message : "Không cập nhật được nguyên nhân.", tone: "error" }));
                              } else updateQualityClaim(c.id, { cause });
                            }}
                            className={cn(inputCls, "h-9 w-auto min-w-44")}
                          >
                            <option value="">Chọn nguyên nhân</option>
                            {(Object.keys(causeLabel) as Cause[]).map((cause) => <option key={cause} value={cause}>{causeLabel[cause]}</option>)}
                          </select>
                          <select
                            aria-label="Hướng xử lý"
                            value={options.find((o) => o === pickRes[c.id]) ?? (c.refundAmount ? "refund" : options[0]) ?? ""}
                            onChange={(e) => setPickRes((p) => ({ ...p, [c.id]: e.target.value as Resolution }))}
                            disabled={!options.length}
                            className={cn(inputCls, "h-9 w-auto min-w-56")}
                          >
                            {!options.length && <option value="">Chọn nguyên nhân trước</option>}
                            {options.map((o) => <option key={o} value={o}>{resolutionLabel[o]}{o === "refund" ? ` (${formatVnd(refundFor(c))})` : ""}</option>)}
                          </select>
                          <button type="button" disabled={!options.length} onClick={() => closeClaim(c)} className={btnSoft}>
                            <RotateCcw className="size-3.5" />
                            {role === "admin" && c.status === "escalated" ? "Duyệt và đóng" : "Chốt hướng xử lý và đóng"}
                          </button>
                        </div>
                      )}
                      {c.status === "closed" && c.resolution && (
                        <p className="mt-2 text-xs text-emerald-800">
                          Kết luận: {resolutionLabel[c.resolution]}{c.refundAmount ? ` • ${formatVnd(c.refundAmount)}` : ""}{c.reprintOrder ? ` • Đơn in lại ${c.reprintOrder}` : ""}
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
