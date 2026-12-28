"use client";

import { Ban, CheckCheck, Clock, FileSearch, Hourglass, LoaderCircle, PackageCheck, PackageSearch, PauseCircle, Phone, Printer, Search, Wallet } from "lucide-react";
import { OrderItems } from "../order-items";
import { StoreMap, TrackingFlow } from "./tracking-visual";
import { HeroChip, PageHero } from "@/components/layout/page-hero";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatVnd } from "@/lib/format";
import { normalizeVietnamesePhone } from "@/lib/phone";
import { isLive } from "@/lib/mock-config";
import { cn } from "@/lib/utils";
import { orderRepository } from "../../repositories";
import {
  canCancelOrder,
  normalizeOrderCode,
  normalizePhone,
  trackingSteps,
  type DepositState,
  type TrackedOrder,
} from "../../services";
import { fetchCustomerOrders, subscribeCustomerOrders } from "../../services/live-orders";
import { forgetDeviceOrder, getDeviceOrders } from "../../services/tracking-store";

const depositMeta: Record<DepositState, { label: string; cls: string }> = {
  unpaid: { label: "Chưa chuyển khoản đặt cọc", cls: "bg-red-100 text-red-700" },
  reported: { label: "Đã báo chuyển khoản – chờ nhân viên xác nhận", cls: "bg-amber-100 text-amber-800" },
  confirmed: { label: "Đã xác nhận đặt cọc", cls: "bg-emerald-100 text-emerald-800" },
};

/** So số điện thoại, coi +84 và 0 là một */
const samePhone = (a: string, b: string) => normalizePhone(a) === normalizePhone(b);

/** Biểu tượng và màu nhận diện theo trạng thái, cùng thứ tự với trackingSteps */
const stepLooks = [
  { icon: FileSearch, stripe: "bg-amber-500", tone: "bg-amber-100 text-amber-800" },
  { icon: Wallet, stripe: "bg-orange-500", tone: "bg-orange-100 text-orange-800" },
  { icon: Hourglass, stripe: "bg-violet-500", tone: "bg-violet-100 text-violet-800" },
  { icon: Printer, stripe: "bg-blue-600", tone: "bg-blue-100 text-blue-800" },
  { icon: PackageCheck, stripe: "bg-emerald-500", tone: "bg-emerald-100 text-emerald-800" },
  { icon: CheckCheck, stripe: "bg-slate-400", tone: "bg-slate-100 text-slate-700" },
];

function orderLook(o: TrackedOrder) {
  if (o.dbStatus === "cancelled") return { icon: Ban, stripe: "bg-red-600", tone: "bg-red-100 text-red-800", label: "Đã hủy" };
  if (o.isPaused) return { icon: PauseCircle, stripe: "bg-yellow-500", tone: "bg-yellow-100 text-yellow-900", label: "Tạm dừng" };
  return { ...(stepLooks[o.step] ?? stepLooks[0]), label: trackingSteps[o.step] };
}

/**
 * Hiện sẵn đơn của tài khoản và đơn đã đặt trên trình duyệt này. Lọc được bằng số điện thoại
 * trong các đơn đó; đơn đặt nơi khác cần cả mã đơn và số điện thoại.
 */
export function OrderTracking({ userId, defaultPhone = "" }: { userId?: string; defaultPhone?: string }) {
  const live = isLive("orders");
  const [query, setQuery] = useState("");
  const [phone, setPhone] = useState(defaultPhone);
  const [picked, setResult] = useState<TrackedOrder | "none" | null>(null);
  const [liveOrders, setLiveOrders] = useState<TrackedOrder[]>([]);
  const [deviceOrders, setDeviceOrders] = useState<TrackedOrder[]>([]);
  const [phoneFilter, setPhoneFilter] = useState("");
  // Đã tải được đơn của tài khoản, tức là đang đăng nhập thật
  const [accountLoaded, setAccountLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [showCancel, setShowCancel] = useState(false);

  // Chỉ nhận kết quả của lần tra cứu mới nhất
  const lookupRun = useRef(0);
  const dropPendingLookup = () => {
    lookupRun.current += 1;
    setSearching(false);
    setActionErr(null);
  };

  // Đơn vừa đặt (lưu trong trình duyệt) + đơn cũ khi ở chế độ mock
  const saved = useSyncExternalStore(
    orderRepository.subscribe,
    orderRepository.getSavedSnapshot,
    orderRepository.getServerSavedSnapshot,
  );
  const trackedOrders = live ? [] : orderRepository.listTracked();
  const all = live
    ? [...liveOrders, ...deviceOrders.filter((d) => !liveOrders.some((o) => o.code === d.code))]
    : [...saved, ...trackedOrders.filter((o) => !saved.some((s) => s.code === o.code))];

  useEffect(() => {
    if (!live || !userId) return;
    let closed = false;
    let generation = 0;
    let unsubscribe: () => void = () => {};
    // Danh sách lấy từ API để có đủ tài liệu, tiền cọc và version; Realtime chỉ báo khi nào cần tải lại
    const load = async () => {
      const request = ++generation;
      try {
        const res = await fetch("/api/orders");
        const body = (await res.json().catch(() => null)) as { orders?: TrackedOrder[] } | null;
        if (!res.ok || !Array.isArray(body?.orders)) throw new Error("load");
        if (!closed && request === generation) {
          setLiveOrders(body.orders.map(order => ({ ...order, ownerId: userId })));
          setAccountLoaded(true);
          setActionErr(current => current === "Không tải được đơn hàng từ máy chủ." ? null : current);
        }
      } catch {
        if (!closed && request === generation) setActionErr("Không tải được đơn hàng từ máy chủ.");
      }
    };
    void load();
    window.addEventListener("online", load);
    const timer = window.setInterval(load, 60_000);
    void fetchCustomerOrders(userId, defaultPhone)
      .then(({ customerId }) => {
        if (!closed) unsubscribe = subscribeCustomerOrders(customerId, () => void load());
      })
      .catch(() => {
        /* không có Realtime thì vẫn dùng được danh sách đã tải */
      });
    return () => {
      closed = true;
      unsubscribe();
      window.removeEventListener("online", load);
      window.clearInterval(timer);
    };
  }, [defaultPhone, live, userId]);

  // Đơn thật đặt trên trình duyệt này (kể cả khi không đăng nhập): lấy bản mới nhất từ máy chủ
  useEffect(() => {
    if (!live) return;
    let closed = false;
    const load = async () => {
      const found: TrackedOrder[] = [];
      for (const saved of getDeviceOrders()) {
        try {
          const res = await fetch("/api/orders/lookup", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(saved),
          });
          if (res.status === 429) break;
          const body = (await res.json().catch(() => null)) as { order?: TrackedOrder } | null;
          if (res.ok && body?.order) found.push(body.order);
        } catch {
          /* mất mạng: thử lại ở lần sau */
        }
      }
      if (!closed) setDeviceOrders(found);
    };
    void load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      closed = true;
      window.clearInterval(timer);
    };
  }, [live]);

  // Đơn của tài khoản (kể cả đơn đặt trước khi đăng ký bằng cùng số) và đơn khách vãng lai đặt ở máy này
  const mine = live
    ? all
    : all.filter(
        (o) =>
          (!!userId && o.ownerId === userId) ||
          (!!defaultPhone && !!o.phone && samePhone(o.phone, defaultPhone)) ||
          (o.ownerId === "guest" && saved.some((s) => s.code === o.code)),
      );
  // Dữ liệu mẫu nằm ngay trong trình duyệt nên lọc số điện thoại được trên tất cả
  const shown = phoneFilter ? (live ? mine : all).filter((o) => !!o.phone && samePhone(o.phone, phoneFilter)) : mine;
  // Luôn hiện bản mới nhất của đơn đang xem
  const result = picked && picked !== "none" ? (all.find((o) => o.code === picked.code) ?? picked) : picked;

  const lookup = async (rawCode: string, rawPhone: string) => {
    dropPendingLookup();
    const run = lookupRun.current;
    setActionErr(null);
    setActionMsg(null);
    setShowCancel(false);
    const code = normalizeOrderCode(rawCode);
    if (!live) {
      // Khách chỉ xem được đơn khi nhập đúng cả mã đơn và số điện thoại
      setResult(all.find((o) => o.code === code && o.phone && samePhone(o.phone, rawPhone)) ?? "none");
      return;
    }
    setSearching(true);
    try {
      const res = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code, phone: rawPhone }),
      });
      if (run !== lookupRun.current) return;
      if (res.status === 404) {
        setResult("none");
        return;
      }
      const body = (await res.json().catch(() => null)) as { order?: TrackedOrder; error?: string } | null;
      if (run !== lookupRun.current) return;
      if (!res.ok || !body?.order) {
        setActionErr(body?.error ?? "Không tra cứu được đơn hàng.");
        return;
      }
      setResult(body.order);
    } catch {
      if (run === lookupRun.current) setActionErr("Lỗi kết nối khi tra cứu đơn hàng.");
    } finally {
      if (run === lookupRun.current) setSearching(false);
    }
  };

  // Không có nút bấm: tự tra cứu khi đã nhập đủ mã đơn và số điện thoại, hoặc khi nhấn Enter
  const lookupWhenComplete = (rawCode: string, rawPhone: string) => {
    // Chỉ nhập số điện thoại: lọc danh sách, không cần mã đơn
    setPhoneFilter(!rawCode.trim() && normalizeVietnamesePhone(rawPhone) ? rawPhone : "");
    if (/^DH-\d{6}-\d{3,}$/.test(normalizeOrderCode(rawCode)) && normalizeVietnamesePhone(rawPhone)) {
      void lookup(rawCode, rawPhone);
      return;
    }
    // Đang sửa dở: bỏ lần tra cứu cũ và thông báo "không tìm thấy" của nó
    dropPendingLookup();
    if (picked === "none") setResult(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim() && phone.trim()) void lookup(query, phone);
    else if (normalizeVietnamesePhone(phone)) setPhoneFilter(phone);
  };

  const handleCancelOrder = async () => {
    if (!live || !result || result === "none" || cancelReason.trim().length < 3) return;
    setActionErr(null);
    setActionMsg(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(result.code)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "cancel",
          expectedVersion: result.version,
          reason: cancelReason.trim(),
          phone: result.phone || phone,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        order?: { version: number; status: string; cancel_reason?: string };
        error?: string;
      } | null;
      if (!res.ok || !body?.order) {
        setActionErr(body?.error ?? "Không hủy được đơn hàng.");
        return;
      }
      const updated: TrackedOrder = {
        ...result,
        dbStatus: "cancelled",
        version: body.order.version,
        cancelReason: body.order.cancel_reason ?? cancelReason.trim(),
      };
      setResult(updated);
      setLiveOrders((prev) => prev.map((o) => (o.code === updated.code ? updated : o)));
      setDeviceOrders((prev) => prev.map((o) => (o.code === updated.code ? updated : o)));
      setShowCancel(false);
      setCancelReason("");
      setActionMsg(`Đã hủy đơn #${updated.code}.`);
    } catch {
      setActionErr("Lỗi kết nối khi hủy đơn hàng.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHero
        icon={PackageSearch}
        eyebrow="Theo dõi đơn hàng"
        title="Tra cứu đơn"
        description="Đơn vừa đặt hiện sẵn bên dưới. Nhập số điện thoại để lọc, hoặc thêm mã đơn để tìm đơn đặt ở nơi khác."
      >
        <HeroChip icon={PackageCheck}>{shown.length} đơn gần đây</HeroChip>
        <HeroChip icon={Clock} tone="success">Cập nhật theo thời gian thực</HeroChip>
      </PageHero>

      <form
        onSubmit={handleSubmit}
        className="flex flex-wrap gap-2 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/8"
      >
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            aria-label="Mã đơn hàng"
            placeholder="Ví dụ: DH-250523-014"
            value={query}
            enterKeyHint="search"
            onChange={(e) => {
              setQuery(e.target.value);
              lookupWhenComplete(e.target.value, phone);
            }}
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
            enterKeyHint="search"
            onChange={(e) => {
              setPhone(e.target.value);
              lookupWhenComplete(query, e.target.value);
            }}
            className="h-11 w-full rounded-lg bg-primary/5 pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        {/* Nút ẩn để phím Enter gửi được biểu mẫu có hai ô nhập */}
        <button type="submit" tabIndex={-1} aria-hidden className="sr-only">Tra cứu</button>
        <p role="status" className="flex w-full items-center gap-1.5 px-1 text-xs text-muted-foreground">
          {searching ? (
            <><LoaderCircle aria-hidden className="size-3.5 animate-spin" />Đang tra cứu…</>
          ) : (
            "Nhập số điện thoại để lọc đơn (0… hoặc +84…). Đơn đặt ở nơi khác cần thêm mã đơn."
          )}
        </p>
      </form>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-5">
      {phoneFilter && shown.length === 0 && (
        <p role="status" className="rounded-lg bg-amber-50 p-4 text-sm font-medium text-amber-900">
          Chưa thấy đơn nào của số này ở đây. Nếu đặt tại quầy hoặc trên máy khác, hãy nhập thêm mã đơn.
        </p>
      )}
      {shown.length > 0 && (
        <section aria-label="Đơn gần đây">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <PackageCheck className="size-4 text-primary" />
            Đơn hàng gần đây
          </h2>
          <ul className="space-y-3">
            {shown.map((o) => {
              const pct = Math.round((o.step / (trackingSteps.length - 1)) * 100);
              const active = result && result !== "none" && result.code === o.code;
              const look = orderLook(o);
              return (
                <li key={o.code}>
                  <button
                    type="button"
                    onClick={() => {
                      dropPendingLookup();
                      setQuery(o.code);
                      if (o.phone) setPhone(o.phone);
                      setResult(o);
                    }}
                    className={cn(
                      "relative w-full overflow-hidden rounded-2xl bg-card py-4 pr-4 pl-6 text-left shadow-sm ring-1 transition-all hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      active ? "ring-2 ring-primary" : "ring-foreground/8",
                    )}
                  >
                    <span aria-hidden className={cn("absolute inset-y-0 left-0 w-2", look.stripe)} />
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-muted-foreground">#{o.code}</span>
                      <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", look.tone)}>
                        <look.icon aria-hidden className="size-3.5" />
                        {look.label}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-sm font-semibold">{o.title}</p>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className={cn("h-full rounded-full", look.stripe)} style={{ width: `${Math.max(pct, 6)}%` }} />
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
            {shown.length ? "Chọn đơn trong danh sách để xem chi tiết." : "Nhập mã đơn và số điện thoại đã dùng khi đặt."}
          </p>
        </section>
      )}
      {result === "none" && (
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm font-medium text-red-700">
          Không tìm thấy đơn hàng với mã đơn và số điện thoại này. Vui lòng kiểm tra lại thông tin trong phiếu xác nhận.
        </p>
      )}
      {actionErr && (!result || result === "none") && (
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm font-medium text-red-700">{actionErr}</p>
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
          {actionMsg && (
            <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{actionMsg}</p>
          )}
          {actionErr && (
            <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{actionErr}</p>
          )}
          {result.isPaused && (
            <p className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-sm font-medium text-amber-900">
              <PauseCircle className="size-4 shrink-0" />
              Đơn đang tạm dừng{result.pauseReason ? `: ${result.pauseReason}` : "."}
            </p>
          )}
          {result.dbStatus === "cancelled" && (
            <p role="alert" className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">
              <Ban className="size-4 shrink-0" />
              Đơn đã hủy{result.cancelReason ? `: ${result.cancelReason}` : "."}
            </p>
          )}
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
                <dd className="font-bold tabular-nums">{formatVnd(Math.max(0, result.total - (result.amountPaid ?? (result.depositState === "confirmed" ? result.deposit ?? 0 : 0))))}</dd>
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
          {deviceOrders.some((o) => o.code === result.code) && (
            <button
              type="button"
              onClick={() => {
                forgetDeviceOrder(result.code);
                setDeviceOrders((prev) => prev.filter((o) => o.code !== result.code));
                setResult(null);
              }}
              className="mt-4 h-9 rounded-lg px-3.5 text-sm font-medium text-muted-foreground ring-1 ring-foreground/10 hover:bg-primary/5"
            >
              Xóa đơn khỏi máy này
            </button>
          )}

          {/* Đã đăng nhập thì máy chủ chỉ cho hủy đơn của chính tài khoản */}
          {live && result.dbStatus && canCancelOrder(result.dbStatus, "customer") && (!accountLoaded || liveOrders.some((o) => o.code === result.code)) && (
            <div className="mt-4 border-t border-border pt-4">
              {!showCancel ? (
                <button
                  type="button"
                  onClick={() => setShowCancel(true)}
                  className="h-9 rounded-lg bg-red-50 px-3.5 text-sm font-medium text-red-700 hover:bg-red-100"
                >
                  Hủy đơn hàng
                </button>
              ) : (
                <div className="space-y-2 rounded-lg bg-red-50/60 p-3">
                  <label htmlFor="cancel-order-reason" className="block text-xs font-medium text-red-900">
                    Lý do hủy đơn (tối thiểu 3 ký tự)
                  </label>
                  <input
                    id="cancel-order-reason"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Ví dụ: Đổi kế hoạch in ấn..."
                    className="h-9 w-full rounded-md bg-card px-3 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={loading || cancelReason.trim().length < 3}
                      onClick={handleCancelOrder}
                      className="h-9 rounded-lg bg-red-700 px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Xác nhận hủy đơn
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowCancel(false); setCancelReason(""); }}
                      className="h-9 rounded-lg bg-card px-3.5 text-xs font-medium ring-1 ring-border"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              )}
            </div>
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
