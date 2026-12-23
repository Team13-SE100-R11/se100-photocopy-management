"use client";

import { Clock, PackageCheck, PackageSearch, Phone, Search } from "lucide-react";
import { OrderItems } from "../order-items";
import { StoreMap, TrackingFlow } from "./tracking-visual";
import { HeroChip, PageHero } from "@/components/layout/page-hero";
import { useEffect, useState, useSyncExternalStore } from "react";
import { isLive } from "@/lib/mock-config";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  getSavedOrders,
  getServerSavedOrders,
  subscribeOrders,
  normalizeOrderCode,
  normalizePhone,
  trackedOrders,
  trackingSteps,
  type DepositState,
  type TrackedOrder,
} from "../../services";
import { fetchCustomerOrders, lookupGuestOrder, subscribeCustomerOrders } from "../../services/live-orders";

const depositMeta: Record<DepositState, { label: string; cls: string }> = {
  unpaid: { label: "Chưa chuyển khoản đặt cọc", cls: "bg-red-100 text-red-700" },
  reported: { label: "Đã báo chuyển khoản – chờ nhân viên xác nhận", cls: "bg-amber-100 text-amber-800" },
  confirmed: { label: "Đã xác nhận đặt cọc", cls: "bg-emerald-100 text-emerald-800" },
};

/** Tra cứu bằng mã đơn và số điện thoại đặt đơn; khách có tài khoản còn thấy danh sách đơn của mình. */
export function OrderTracking({ userId, defaultPhone = "" }: { userId?: string; defaultPhone?: string }) {
  const [query, setQuery] = useState("");
  const [phone, setPhone] = useState(defaultPhone);
  const [picked, setResult] = useState<TrackedOrder | "none" | null>(null);
  const [liveOrders, setLiveOrders] = useState<TrackedOrder[]>([]);
  const [lookupError, setLookupError] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const live = isLive("orders");
  // Đơn vừa đặt (lưu trong trình duyệt) + đơn cũ; tự cập nhật khi khách đặt đơn mới hoặc nhân viên đổi trạng thái
  const saved = useSyncExternalStore(subscribeOrders, getSavedOrders, getServerSavedOrders);
  const all = live ? liveOrders : [...saved, ...trackedOrders.filter((o) => !saved.some((s) => s.code === o.code))];
  useEffect(() => {
    if (!live || !userId) return;
    let closed = false;
    let unsubscribe: () => void = () => {};
    const load = async () => {
      try {
        const result = await fetchCustomerOrders(userId, defaultPhone);
        if (closed) return;
        setLiveOrders(result.orders);
        unsubscribe = subscribeCustomerOrders(result.customerId, () => {
          void fetchCustomerOrders(userId, defaultPhone).then((next) => {
            if (!closed) setLiveOrders(next.orders);
          }).catch(() => setLookupError("Không thể cập nhật theo dõi trực tiếp. Đang giữ dữ liệu đã tải."));
        });
      } catch {
        if (!closed) setLookupError("Không tải được đơn hàng từ máy chủ.");
      }
    };
    void load();
    return () => { closed = true; unsubscribe(); };
  }, [defaultPhone, live, userId]);
  // Đơn của tài khoản, kể cả đơn đặt trước khi đăng ký bằng cùng số điện thoại
  const digits = (v?: string) => (v ?? "").replace(/\D/g, "");
  const mine = userId ? (live ? liveOrders : all.filter((o) => o.ownerId === userId || (!!defaultPhone && digits(o.phone) === digits(defaultPhone)))) : [];
  // Luôn hiện bản mới nhất của đơn đang xem
  const result = picked && picked !== "none" ? (all.find((o) => o.code === picked.code) ?? picked) : picked;

  return (
    <div className="space-y-5">
      <PageHero
        icon={PackageSearch}
        eyebrow="Theo dõi đơn hàng"
        title="Tra cứu đơn"
        description="Nhập mã đơn và số điện thoại đặt đơn để xem tiến độ, mốc thời gian từng giai đoạn và tình trạng nhận hàng."
      >
        <HeroChip icon={PackageCheck}>{mine.length} đơn gần đây</HeroChip>
        <HeroChip icon={Clock} tone="success">Cập nhật theo thời gian thực</HeroChip>
      </PageHero>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const code = normalizeOrderCode(query);
          setLookingUp(true);
          setLookupError("");
          if (live && !userId) {
            try {
              setResult(await lookupGuestOrder(code, phone) ?? "none");
            } catch (error) {
              setLookupError(error instanceof Error ? error.message : "Không tra cứu được đơn.");
            } finally {
              setLookingUp(false);
            }
            return;
          }
          // Khách chỉ xem được đơn khi nhập đúng cả mã đơn và số điện thoại
          setResult(all.find((o) => o.code === code && o.phone && normalizePhone(o.phone) === normalizePhone(phone)) ?? "none");
          setLookingUp(false);
        }}
        className="flex flex-wrap gap-2 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/8"
      >
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            aria-label="Mã đơn hàng"
            placeholder="Ví dụ: DH-250523-014"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-11 w-full rounded-lg bg-primary/5 pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <div className="relative min-w-44 flex-1">
          <Phone className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            aria-label="Số điện thoại đặt đơn"
            inputMode="tel"
            placeholder="Số điện thoại đặt đơn"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="h-11 w-full rounded-lg bg-primary/5 pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <button type="submit" disabled={!query.trim() || !phone.trim() || lookingUp} className="h-11 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-all disabled:opacity-50 disabled:shadow-none">
          {lookingUp ? "Đang tra cứu…" : "Tra cứu"}
        </button>
      </form>
      {lookupError && <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{lookupError}</p>}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-5">
      {mine.length > 0 && (
        <section aria-label="Đơn gần đây">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <PackageCheck className="size-4 text-primary" />
            Đơn hàng gần đây
          </h2>
          <ul className="space-y-3">
            {mine.map((o) => {
              const pct = Math.round((o.step / (trackingSteps.length - 1)) * 100);
              const active = result && result !== "none" && result.code === o.code;
              return (
                <li key={o.code}>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery(o.code);
                      if (o.phone) setPhone(o.phone);
                      setResult(o);
                    }}
                    className={cn(
                      "w-full rounded-2xl bg-card p-4 text-left shadow-sm ring-1 transition-all hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      active ? "ring-2 ring-primary" : "ring-foreground/8",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-muted-foreground">#{o.code}</span>
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", o.step === 5 ? "bg-emerald-100 text-emerald-700" : "bg-primary/10 text-primary")}>
                        {trackingSteps[o.step]}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-sm font-semibold">{o.title}</p>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(pct, 6)}%` }} />
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">Dự kiến: {o.eta}</p>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
        </div>
        <div className="space-y-5 xl:sticky xl:top-20">
      {result === null && (
        <section className="grid place-items-center rounded-2xl border-2 border-dashed border-border bg-card/60 p-10 text-center">
          <span className="grid size-16 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
            <PackageSearch className="size-8" />
          </span>
          <h2 className="mt-4 text-lg font-bold">Chọn một đơn để xem tiến độ</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {mine.length ? "Chọn đơn trong danh sách hoặc nhập mã đơn và số điện thoại." : "Nhập mã đơn và số điện thoại đã dùng khi đặt."}
          </p>
        </section>
      )}
      {result === "none" && (
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm font-medium text-red-700">
          Không tìm thấy đơn hàng với mã đơn và số điện thoại này. Vui lòng kiểm tra lại thông tin trong phiếu xác nhận.
        </p>
      )}
      {result && result !== "none" && (
        <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8" aria-live="polite">
          <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
            <span className="font-mono">#{result.code}</span>
            {result.times?.[0] && (
              <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />Tiếp nhận {result.times[0]}</span>
            )}
          </p>
          <h2 className="mt-1 text-lg font-semibold">{result.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {result.receive} • Dự kiến: <b className="text-foreground">{result.eta}</b>
          </p>
          {result.copyright === "review" && (
            <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm font-medium text-amber-900">Tiệm đang kiểm tra bản quyền tài liệu trước khi in.</p>
          )}
          {result.copyright === "rejected" && (
            <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">
              Tiệm không thể in đơn này vì lý do bản quyền{result.copyrightNote ? `: ${result.copyrightNote}` : "."}
            </p>
          )}
          {result.items && result.items.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-sm font-semibold">Tài liệu ({result.items.length})</h3>
              <OrderItems items={result.items} showAmount />
            </div>
          )}
          {result.total !== undefined && (
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:max-w-sm">
              <div className="rounded-lg bg-primary/5 p-2.5"><dt className="text-xs text-muted-foreground">Tổng tiền</dt><dd className="font-bold tabular-nums">{formatVnd(result.total)}</dd></div>
              <div className="rounded-lg bg-primary/5 p-2.5">
                <dt className="text-xs text-muted-foreground">Còn phải trả khi nhận</dt>
                <dd className="font-bold tabular-nums">{formatVnd(Math.max(0, result.total - Math.max(result.amountPaid ?? 0, result.depositState === "confirmed" ? result.deposit ?? 0 : 0)))}</dd>
              </div>
            </dl>
          )}
          {result.deposit && result.depositState && (
            <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span>Đặt cọc {formatVnd(result.deposit)}{result.depositAt ? ` (báo lúc ${result.depositAt})` : ""}:</span>
              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", depositMeta[result.depositState].cls)}>
                {depositMeta[result.depositState].label}
              </span>
            </p>
          )}
          <div className="mt-6 space-y-6">
            <TrackingFlow step={result.step} times={result.times} />
            <StoreMap step={result.step} />
          </div>
        </section>
      )}
        </div>
      </div>
    </div>
  );
}
