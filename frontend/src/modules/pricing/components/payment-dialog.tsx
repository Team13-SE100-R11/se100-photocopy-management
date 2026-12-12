"use client";

import {
  ArrowLeft,
  Building2,
  Check,
  Copy,
  Landmark,
  Phone,
  QrCode,
  Receipt,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { formatVnd } from "@/lib/format";
import type { PayMethod, SettlementRow } from "../dto";

const methods: { id: PayMethod; label: string; icon: LucideIcon }[] = [
  { id: "qr", label: "QR VietQR", icon: QrCode },
  { id: "cash", label: "Tiền mặt", icon: Landmark },
];

const BANK = {
  name: "MB Bank (Quân Đội)",
  account: "0688 9999 8888",
  holder: "CTY TNHH IN AN PRINTFLOW",
};

/** QR minh họa: ô vuông sinh từ mã đơn, chưa phải mã thanh toán thật */
function PlaceholderQr({ seed }: { seed: string }) {
  const N = 25;
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const next = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 2 ** 32);
  const inFinder = (x: number, y: number) =>
    (x < 8 && y < 8) || (x >= N - 8 && y < 8) || (x < 8 && y >= N - 8);
  const cells: { x: number; y: number }[] = [];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) if (!inFinder(x, y) && next() > 0.5) cells.push({ x, y });
  const finder = (ox: number, oy: number) => (
    <g key={`${ox}-${oy}`}>
      <rect x={ox} y={oy} width="7" height="7" fill="currentColor" />
      <rect x={ox + 1} y={oy + 1} width="5" height="5" fill="white" />
      <rect x={ox + 2} y={oy + 2} width="3" height="3" fill="currentColor" />
    </g>
  );
  return (
    <svg viewBox={`0 0 ${N} ${N}`} className="size-40 text-slate-900" role="img" aria-label="Mã QR thanh toán">
      <rect width={N} height={N} fill="white" />
      {cells.map((c) => (
        <rect key={`${c.x}-${c.y}`} x={c.x} y={c.y} width="1" height="1" fill="currentColor" />
      ))}
      {finder(0, 0)}
      {finder(N - 7, 0)}
      {finder(0, N - 7)}
    </svg>
  );
}

const field =
  "h-10 w-full rounded-lg bg-card px-3 text-sm outline-none ring-1 ring-foreground/10 focus-visible:ring-2 focus-visible:ring-ring";

/** Mount lại bằng key mỗi lần mở để reset form */
export function PaymentDialog({
  row,
  onClose,
  onConfirm,
}: {
  row: SettlementRow | null;
  onClose: () => void;
  onConfirm: (v: { code: string; method: PayMethod; invoice: boolean }) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [method, setMethod] = useState<PayMethod>("qr");
  const [received, setReceived] = useState(0);
  const [copied, setCopied] = useState(false);
  const [invoice, setInvoice] = useState(!!row?.detail?.taxCode);
  const [txn, setTxn] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (row && !d.open) d.showModal();
    if (!row && d.open) d.close();
  }, [row]);

  const detail = row?.detail;
  const due = row ? row.total - row.paid : 0;
  const items = detail?.items ?? (row ? [{ title: "Giá trị đơn hàng", detail: row.customer, amount: row.total }] : []);
  const subtotal = items.reduce((s, i) => s + i.amount, 0);
  const discount = detail ? subtotal - row!.total : 0;

  const canConfirm =
    method === "cash" ? received >= due :
    txn.trim().length >= 6;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(BANK.account.replace(/\s/g, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* trình duyệt chặn clipboard: bỏ qua */
    }
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="pay-title"
      className={cn(
        "m-0 h-dvh max-h-none w-screen max-w-none rounded-none bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/50",
        "md:m-auto md:h-auto md:max-h-[calc(100dvh-2rem)] md:w-[min(64rem,calc(100vw-2rem))] md:rounded-2xl",
      )}
    >
      {row && (
        <div className="flex h-full max-h-[inherit] flex-col">
          <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-primary/5 px-4 py-3 backdrop-blur md:items-start md:gap-4 md:p-5">
            <button
              type="button"
              aria-label="Quay lại"
              onClick={onClose}
              className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-primary/10 md:hidden"
            >
              <ArrowLeft className="size-5" />
            </button>
            <span className="hidden size-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground md:grid">
              <Receipt className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="pay-title" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-lg font-bold md:text-xl">
                <span>
                  Thanh toán <span className="text-primary">{row.code}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
                  <span className="size-1.5 rounded-full bg-current" />
                  Chờ thanh toán
                </span>
              </h2>
            </div>
            <button
              type="button"
              aria-label="Đóng"
              onClick={onClose}
              className="hidden size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:grid"
            >
              <X className="size-5" />
            </button>
          </header>

          <div className="flex-1 overflow-y-auto p-4 md:p-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <div className="space-y-4">
                <div role="tablist" aria-label="Phương thức thanh toán" className="grid grid-cols-2 gap-1.5 rounded-xl bg-primary/5 p-1.5">
                  {methods.map((m) => (
                    <button
                      key={m.id}
                      role="tab"
                      type="button"
                      aria-selected={method === m.id}
                      onClick={() => setMethod(m.id)}
                      className={cn(
                        "flex flex-col items-center gap-1 rounded-lg px-2 py-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        method === m.id ? "bg-primary text-primary-foreground" : "hover:bg-card",
                      )}
                    >
                      <m.icon className="size-5" />
                      {m.label}
                    </button>
                  ))}
                </div>

                <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10 md:p-5" role="tabpanel">
                  {method === "qr" && (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <h3 className="text-lg leading-tight font-semibold">Chuyển khoản VietQR</h3>
                      </div>
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-5 rounded-xl bg-primary/5 p-4 sm:justify-start">
                        <div className="rounded-lg bg-white p-3 shadow-sm">
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <span className="font-bold text-primary">VietQR</span>
                            <span className="rounded bg-primary px-1.5 py-0.5 text-xs font-semibold text-primary-foreground">Napas 247</span>
                          </div>
                          <PlaceholderQr seed={row.code} />
                        </div>
                        <dl className="w-full min-w-0 space-y-3 text-sm sm:min-w-56 sm:flex-1">
                          <div className="flex justify-between gap-3">
                            <dt className="text-muted-foreground">Ngân hàng thụ hưởng</dt>
                            <dd className="text-right font-medium">{BANK.name}</dd>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <dt className="text-muted-foreground">Số tài khoản chi nhánh</dt>
                            <dd className="flex items-center gap-2 font-semibold text-primary">
                              {BANK.account}
                              <button
                                type="button"
                                onClick={copy}
                                aria-label="Sao chép số tài khoản"
                                className="grid size-8 place-items-center rounded-md text-foreground hover:bg-primary/10"
                              >
                                {copied ? <Check className="size-4 text-emerald-700" /> : <Copy className="size-4" />}
                              </button>
                            </dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt className="text-muted-foreground">Tên tài khoản</dt>
                            <dd className="text-right font-medium">{BANK.holder}</dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt className="text-muted-foreground">Nội dung CK</dt>
                            <dd className="font-mono font-medium">{row.code.replace("#", "")}</dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt className="text-muted-foreground">Số tiền</dt>
                            <dd className="font-bold text-primary">{formatVnd(due)}</dd>
                          </div>
                        </dl>
                      </div>
                      {/* Nhân viên tự đối chiếu tài khoản ngân hàng rồi ghi mã giao dịch */}
                      <label htmlFor="txn-id" className="mt-4 block text-sm font-medium">Mã giao dịch ngân hàng</label>
                      <input
                        id="txn-id"
                        value={txn}
                        onChange={(e) => setTxn(e.target.value.toUpperCase())}
                        placeholder="VD: FT24112601234"
                        className="mt-1.5 h-11 w-full rounded-lg bg-muted px-4 font-mono text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </>
                  )}

                  {method === "cash" && (
                    <div className="space-y-4">
                      <h3 className="text-lg font-semibold">Thu tiền mặt tại quầy</h3>
                      <div>
                        <label htmlFor="cash-in" className="mb-1.5 block text-sm text-muted-foreground">Khách đưa (đ)</label>
                        <input
                          id="cash-in"
                          inputMode="numeric"
                          value={received ? received.toLocaleString("vi-VN") : ""}
                          onChange={(e) => setReceived(Number(e.target.value.replace(/\D/g, "")) || 0)}
                          placeholder={due.toLocaleString("vi-VN")}
                          className={field}
                        />
                        <div className="mt-2 flex flex-wrap gap-2">
                          {[...new Set([due, ...[50_000, 100_000, 200_000, 500_000].filter((m) => m > due)])].slice(0, 4).map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => setReceived(v)}
                              className="min-h-9 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary hover:bg-primary/15"
                            >
                              {formatVnd(v)}
                            </button>
                          ))}
                        </div>
                      </div>
                      <p className="rounded-lg bg-primary/5 p-3 text-sm">
                        {received >= due ? (
                          <>Tiền thối lại: <b className="text-emerald-700">{formatVnd(received - due)}</b></>
                        ) : (
                          <span className="text-muted-foreground">Cần nhận tối thiểu {formatVnd(due)}.</span>
                        )}
                      </p>
                    </div>
                  )}
                </section>
              </div>

              <div className="space-y-4">
                <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs tracking-wider text-muted-foreground uppercase">Khách hàng đặt in</p>
                  </div>
                  <h3 className="mt-2 text-lg leading-snug font-bold">{row.customer}</h3>
                  {detail && (
                    <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
                      <li className="flex items-center gap-2"><Phone className="size-4 text-primary" />{detail.contact}</li>
                      {detail.taxCode && (
                        <li className="flex items-center gap-2">
                          <Building2 className="size-4 text-primary" />
                          MST: <b className="font-mono text-foreground">{detail.taxCode}</b>
                        </li>
                      )}
                    </ul>
                  )}
                </section>

                <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold">Bảng kê chi phí in ấn</h3>
                    <span className="text-xs text-muted-foreground">{String(items.length).padStart(2, "0")} hạng mục</span>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {items.map((i) => (
                      <li key={i.title} className="flex justify-between gap-3 rounded-lg bg-primary/5 p-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{i.title}</p>
                          <p className="text-xs text-muted-foreground">{i.detail}</p>
                        </div>
                        <span className="font-semibold whitespace-nowrap">{formatVnd(i.amount)}</span>
                      </li>
                    ))}
                  </ul>
                  <dl className="mt-4 space-y-2 text-sm">
                    {discount > 0 && (
                      <>
                        <div className="flex justify-between"><dt>Tạm tính</dt><dd>{formatVnd(subtotal)}</dd></div>
                        <div className="flex justify-between text-emerald-700">
                          <dt>Giảm giá{detail?.pointsUsed ? ` (dùng ${detail.pointsUsed.toLocaleString("vi-VN")} điểm)` : ""}</dt>
                          <dd>-{formatVnd(discount)}</dd>
                        </div>
                      </>
                    )}
                    <div className="flex justify-between"><dt>Tổng giá trị đơn</dt><dd className="font-medium">{formatVnd(row.total)}</dd></div>
                    {row.paid > 0 && (
                      <div className="flex justify-between"><dt>Đã thanh toán / cọc</dt><dd>-{formatVnd(row.paid)}</dd></div>
                    )}
                    <div className="flex items-end justify-between border-t border-border pt-3">
                      <dt className="font-semibold">Cần thanh toán</dt>
                      <dd className="text-2xl font-bold text-primary">{formatVnd(due)}</dd>
                    </div>
                  </dl>
                </section>

                <label className="flex items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={invoice}
                    onChange={(e) => setInvoice(e.target.checked)}
                    className="size-4 accent-[var(--primary)]"
                  />
                  Xuất hóa đơn VAT điện tử{detail?.taxCode ? ` (MST ${detail.taxCode})` : ""}
                </label>

                <button
                  type="button"
                  disabled={!canConfirm}
                  onClick={() => onConfirm({ code: row.code, method, invoice })}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Check className="size-5" />
                  Xác nhận đã thu tiền
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
