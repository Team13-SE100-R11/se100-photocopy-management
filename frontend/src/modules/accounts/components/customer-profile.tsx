"use client";

import { ArrowUpRight, Clock3, Mail, MessageSquareWarning, Phone, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { PageHero } from "@/components/layout/page-hero";
import { EmptyState, Field, Notice, Panel, Pill, btnPrimary, inputCls } from "@/components/ui-kit";
import type { SessionUser } from "@/modules/accounts/dto";
import {
  createQualityClaim,
  getClaims,
  getServerClaims,
  subscribeClaims,
  type QualityClaim,
} from "@/modules/accounts/services/claims-store";
import { useClaimDocument } from "./claim-document";
import { listOwnQualityClaims, submitQualityClaim } from "../claim-actions";
import { getDeliveryState, getServerDeliveryState, subscribeDelivery } from "@/modules/delivery/services";
import { formatVnd } from "@/lib/format";
import { isLive } from "@/lib/mock-config";
import { ReorderButton } from "@/modules/orders/components/reorder-button";
import { fetchCustomerOrders, subscribeCustomerOrders } from "@/modules/orders/services/live-orders";
import { getSavedOrders, getServerSavedOrders, normalizeOrderCode, normalizePhone, subscribeOrders, trackedOrders, trackingSteps, type TrackedOrder } from "@/modules/orders/services";
import { unwrap } from "@/lib/action-result";

const CLAIM_WINDOW_MS = 48 * 60 * 60 * 1000;

function orderTime(order: TrackedOrder) {
  return order.times?.[order.times.length - 1] ?? "—";
}

function orderTimestamp(order: TrackedOrder) {
  const iso = order.deliveredAt ?? order.readyAt;
  if (iso) {
    const timestamp = new Date(iso).getTime();
    if (Number.isFinite(timestamp)) return timestamp;
  }
  const stamp = order.times?.[order.times.length - 1];
  const match = stamp && /^(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(stamp);
  if (!match) return 0;
  const now = new Date();
  let timestamp = new Date(now.getFullYear(), Number(match[2]) - 1, Number(match[1]), Number(match[3]), Number(match[4]));
  if (timestamp.getTime() > now.getTime() + 24 * 60 * 60 * 1000) {
    timestamp = new Date(now.getFullYear() - 1, Number(match[2]) - 1, Number(match[1]), Number(match[3]), Number(match[4]));
  }
  return timestamp.getTime();
}

function deliveredDate(order: TrackedOrder) {
  if (order.deliveredAt) {
    const date = new Date(order.deliveredAt);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

function claimStatus(claim: QualityClaim) {
  if (claim.status === "closed") return { label: "Đã xử lý", tone: "green" as const };
  if (claim.status === "escalated") return { label: "Chờ quản trị viên", tone: "sky" as const };
  return { label: "Đang xem xét", tone: "amber" as const };
}

export function CustomerProfile({ user }: { user: SessionUser }) {
  const liveOrdersEnabled = isLive("orders");
  const liveClaimsEnabled = isLive("accounts");
  const [liveOrders, setLiveOrders] = useState<TrackedOrder[]>([]);
  const [liveClaims, setLiveClaims] = useState<QualityClaim[]>([]);
  const [claimsError, setClaimsError] = useState(false);
  const saved = useSyncExternalStore(subscribeOrders, getSavedOrders, getServerSavedOrders);
  const delivery = useSyncExternalStore(subscribeDelivery, getDeliveryState, getServerDeliveryState);
  const claims = useSyncExternalStore(subscribeClaims, getClaims, getServerClaims);
  useEffect(() => {
    if (!liveOrdersEnabled) return;
    let closed = false;
    let unsubscribe: () => void = () => {};
    const load = async () => {
      try {
        const current = await fetchCustomerOrders(user.id, user.phone);
        if (closed) return;
        setLiveOrders(current.orders);
        unsubscribe = subscribeCustomerOrders(current.customerId, () => {
          void fetchCustomerOrders(user.id, user.phone).then((next) => {
            if (!closed) setLiveOrders(next.orders);
          });
        });
      } catch {
        if (!closed) setLiveOrders([]);
      }
    };
    void load();
    return () => { closed = true; unsubscribe(); };
  }, [liveOrdersEnabled, user.id, user.phone]);
  useEffect(() => {
    if (!liveClaimsEnabled) return;
    let active = true;
    void unwrap(listOwnQualityClaims(user.id)).then((next) => {
      if (active) { setLiveClaims(next); setClaimsError(false); }
    }).catch(() => { if (active) setClaimsError(true); });
    return () => { active = false; };
  }, [liveClaimsEnabled, user.id]);
  const phone = normalizePhone(user.phone ?? "");
  const orders = useMemo(() => {
    const all = liveOrdersEnabled ? liveOrders : [...saved, ...trackedOrders.filter((order) => !saved.some((item) => item.code === order.code))];
    return all
      .filter((order) => order.ownerId === user.id || (!liveOrdersEnabled && phone && normalizePhone(order.phone ?? "") === phone))
      .sort((a, b) => orderTimestamp(b) - orderTimestamp(a));
  }, [liveOrders, liveOrdersEnabled, phone, saved, user.id]);
  const customerClaims = liveClaimsEnabled ? liveClaims : claims.filter(
    (claim) => claim.ownerId === user.id || (phone && normalizePhone(claim.phone) === phone),
  );

  return (
    <div className="space-y-5">
      <PageHero icon={UserRound} eyebrow="Tài khoản khách hàng" title="Hồ sơ & lịch sử đơn" />

      <Panel icon={UserRound} title="Thông tin cá nhân">
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Họ tên</dt>
            <dd className="mt-1 font-semibold">{user.name}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs font-medium text-muted-foreground"><Phone className="size-3.5" />Số điện thoại</dt>
            <dd className="mt-1 font-semibold">{user.phone || "Chưa cập nhật"}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs font-medium text-muted-foreground"><Mail className="size-3.5" />Email</dt>
            <dd className="mt-1 break-all font-semibold">{user.email || "Chưa cập nhật"}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Điểm tích lũy</dt>
            <dd className="mt-1 font-semibold">{user.points.toLocaleString("vi-VN")} điểm</dd>
          </div>
        </dl>
      </Panel>

      <Panel icon={Clock3} title="Lịch sử đơn hàng" description="Đơn cũ đặt bằng số điện thoại này được hiển thị cùng tài khoản.">
        {orders.length === 0 ? (
          <EmptyState icon={Clock3}>Bạn chưa có đơn hàng nào.</EmptyState>
        ) : (
          <ul className="divide-y divide-border">
            {orders.map((order) => {
              const abandoned = Boolean(order.abandonedAt || delivery.abandoned[order.code]);
              const state = abandoned ? "Đã xác nhận bỏ đơn" : trackingSteps[order.step] ?? "Đang xử lý";
              const paid = (order.amountPaid ?? (order.depositState === "confirmed" ? order.deposit ?? 0 : 0));
              return (
                <li key={order.code} className="flex flex-wrap items-center gap-3 py-4 first:pt-0 last:pb-0">
                  <div className="min-w-52 flex-1">
                    <p className="font-mono text-xs font-semibold text-primary">{order.code}</p>
                    <p className="mt-1 font-medium">{order.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Cập nhật gần nhất {orderTime(order)}</p>
                  </div>
                  <div className="flex min-w-40 flex-col items-start gap-2">
                    <Pill tone={abandoned ? "red" : order.step === 5 ? "green" : "amber"}>{state}</Pill>
                    {order.total !== undefined && <span className="text-xs text-muted-foreground">Đã thu {formatVnd(paid)} / {formatVnd(order.total)}</span>}
                  </div>
                  <ReorderButton orderCode={order.code} items={order.items} />
                  <Link href="/order/tracking" className="inline-flex h-9 items-center gap-1 rounded-lg bg-primary/10 px-3 text-sm font-medium text-primary hover:bg-primary/15">
                    Theo dõi <ArrowUpRight className="size-4" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <QualityClaimForm user={user} orders={orders} claims={customerClaims} live={liveClaimsEnabled} onSubmitted={setLiveClaims} claimsError={claimsError} />
    </div>
  );
}

function QualityClaimForm({ user, orders, claims, live, onSubmitted, claimsError }: { user: SessionUser; orders: TrackedOrder[]; claims: QualityClaim[]; live: boolean; onSubmitted: (claims: QualityClaim[]) => void; claimsError: boolean }) {
  const [now, setNow] = useState(0);
  const [orderCode, setOrderCode] = useState("");
  const [phone, setPhone] = useState(user.phone ?? "");
  const [description, setDescription] = useState("");
  const documentChoice = useClaimDocument(live ? normalizeOrderCode(orderCode) : "");
  const [defectQty, setDefectQty] = useState(1);
  const [message, setMessage] = useState<{ text: string; tone: "success" | "warn" | "error" } | null>(null);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => setNow(Date.now()), 0);
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, []);

  const eligibleOrders = orders.filter((order) => {
    const deliveredAt = deliveredDate(order);
    const age = deliveredAt ? now - deliveredAt.getTime() : Number.POSITIVE_INFINITY;
    return order.step === 5 && deliveredAt && age >= 0 && age <= CLAIM_WINDOW_MS && !order.abandonedAt;
  });

  const [pending, setPending] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = normalizeOrderCode(orderCode);
    const matched = orders.find((order) => normalizeOrderCode(order.code) === code);
    const deliveredAt = matched ? deliveredDate(matched) : null;
    const age = deliveredAt ? Date.now() - deliveredAt.getTime() : Number.POSITIVE_INFINITY;
    if (!matched || !matched.phone || normalizePhone(matched.phone) !== normalizePhone(phone)) {
      setMessage({ text: "Không tìm thấy đơn với mã đơn và số điện thoại này.", tone: "error" });
      return;
    }
    if (matched.step !== 5 || !deliveredAt || age < 0 || age > CLAIM_WINDOW_MS || matched.abandonedAt) {
      setMessage({ text: "Chỉ tiếp nhận khiếu nại cho đơn đã giao trong vòng 48 giờ.", tone: "error" });
      return;
    }
    if (description.trim().length < 5 || !Number.isInteger(defectQty) || defectQty < 1) {
      setMessage({ text: "Vui lòng mô tả lỗi ít nhất 5 ký tự và nhập số lượng lỗi hợp lệ.", tone: "error" });
      return;
    }

    if (live) {
      setPending(true);
      void unwrap(submitQualityClaim({ configId: documentChoice.id, accountId: user.id, orderCode: matched.code, description: description.trim(), defectQty }))
        .then(() => unwrap(listOwnQualityClaims(user.id)))
        .then((nextClaims) => {
          onSubmitted(nextClaims);
          setOrderCode("");
          setDescription("");
          setDefectQty(1);
          setMessage({ text: "Đã gửi khiếu nại. Cửa hàng dự kiến phản hồi trong 1 ngày làm việc.", tone: "success" });
        })
        .catch((cause: unknown) => setMessage({ text: cause instanceof Error ? cause.message : "Không gửi được khiếu nại.", tone: "error" }))
        .finally(() => setPending(false));
      return;
    }
    const claim = createQualityClaim({
      order: matched.code,
      ownerId: matched.ownerId,
      customer: user.name,
      phone: matched.phone,
      description: description.trim(),
      defectQty,
      deliveredAt: deliveredAt.toISOString(),
      isOverdue: false,
    });
    setOrderCode("");
    setDescription("");
    setDefectQty(1);
    setMessage({ text: `Đã gửi khiếu nại ${claim.id}. Cửa hàng dự kiến phản hồi trong 1 ngày làm việc.`, tone: "success" });
  };

  return (
    <Panel icon={MessageSquareWarning} title="Khiếu nại chất lượng in" description="Nhập mã đơn và đúng số điện thoại đặt hàng. Khiếu nại được tiếp nhận trong 48 giờ sau khi giao. Cửa hàng phản hồi trong 1 ngày làm việc.">
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {claimsError && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">Không tải được khiếu nại. Vui lòng thử lại.</p>}
      {eligibleOrders.length === 0 && <p className="mb-4 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">Hiện không có đơn đã giao còn trong thời hạn khiếu nại.</p>}
      <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
        <Field label="Mã đơn hàng" htmlFor="quality-claim-order">
          <input id="quality-claim-order" required value={orderCode} onChange={(event) => setOrderCode(event.target.value)} placeholder="DH-260614-001" className={inputCls} />
        </Field>
        <Field label="Số điện thoại đặt đơn" htmlFor="quality-claim-phone">
          <input id="quality-claim-phone" required inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} className={inputCls} />
        </Field>
        <div className="md:col-span-2">
          <Field label="Mô tả lỗi" htmlFor="quality-claim-description">
            <textarea id="quality-claim-description" required minLength={5} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} className={`${inputCls} h-auto resize-y py-2`} />
          </Field>
        </div>
        {live && documentChoice.field}
        <Field label="Số lượng sản phẩm lỗi" htmlFor="quality-claim-quantity">
          <input id="quality-claim-quantity" max={documentChoice.max} type="number" min={1} step={1} required value={defectQty} onChange={(event) => setDefectQty(Number(event.target.value))} className={inputCls} />
        </Field>
        <div className="flex items-end">
          <button type="submit" disabled={pending || (live && !documentChoice.id)} className={btnPrimary}>{pending ? "Đang gửi…" : "Gửi khiếu nại"}</button>
        </div>
      </form>

      <div className="mt-6 border-t border-border pt-4">
        <h3 className="text-sm font-semibold">Khiếu nại của bạn</h3>
        {claims.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Chưa có khiếu nại nào.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {claims.map((claim) => {
              const status = claimStatus(claim);
              return (
                <li key={claim.id} className="flex flex-wrap items-start justify-between gap-2 py-3 first:pt-0 last:pb-0">
                  <div>
                    <p className="font-medium"><span className="font-mono text-xs text-primary">{claim.id}</span> · {claim.order}</p>
                    <p className="mt-1 text-sm">{claim.description}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{claim.defectQty} sản phẩm lỗi · {claim.time}</p>
                    {claim.resolution && <p className="mt-1 text-xs text-muted-foreground">Kết quả: {claim.resolution === "reprintFree" ? "In lại miễn phí" : claim.resolution === "refund" ? `Yêu cầu hoàn ${formatVnd(claim.refundAmount ?? 0)}` : claim.resolution === "reprintPaid" ? "In lại có tính phí" : "Không xử lý"}{claim.reprintOrder ? ` · Đơn in lại ${claim.reprintOrder}` : ""}</p>}
                  </div>
                  <Pill tone={status.tone}>{status.label}</Pill>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Panel>
  );
}
