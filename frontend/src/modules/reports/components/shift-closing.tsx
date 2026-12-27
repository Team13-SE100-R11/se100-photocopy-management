"use client";

import { useConfirm } from "@/components/confirm-dialog";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Coins,
  Landmark,
  PackageCheck,
  ReceiptText,
  Send,
  Store,
} from "lucide-react";
import { useMemo, useState } from "react";
import { HeroChip, PageHero } from "@/components/layout/page-hero";
import { Notice } from "@/components/ui-kit";
import { formatSignedVnd, formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ShiftClosingInput, ShiftInfo, ShiftPayment, ShiftStockItem } from "../dto";
import type { ActionResult } from "../dto/report";

const DENOMS = [500_000, 200_000, 100_000, 50_000, 20_000, 10_000, 5_000, 2_000, 1_000];
const num = (n: number) => n.toLocaleString("vi-VN");

const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8";
const field =
  "h-10 w-full rounded-lg bg-muted px-3 text-right text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Số đếm có tối đa 2 chữ số lẻ, nhận cả dấu phẩy */
const cleanQty = (v: string) => v.replace(",", ".").replace(/[^\d.]/g, "").slice(0, 9);
const isQty = (v: string | undefined): v is string => /^\d+(\.\d{1,2})?$/.test(v ?? "");

function Stat({ icon, label, value, tone, sub }: { icon: React.ReactNode; label: string; value: string; tone: string; sub?: string }) {
  return (
    <div className={cn(card, "group relative overflow-hidden")}>
      <span className={cn("grid size-10 place-items-center rounded-xl text-white shadow-md transition-transform", tone)}>{icon}</span>
      <p className="mt-3 text-xs font-medium tracking-wider text-muted-foreground uppercase">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tracking-tight">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function ShiftClosing({
  shift,
  payments,
  stock,
  onClose,
}: {
  /** Chưa có mã khi ca lấy từ database: mã được cấp lúc chốt */
  shift: Omit<ShiftInfo, "code"> & { code?: string };
  payments: ShiftPayment[];
  /** Chỉ đếm vật tư chính (giấy và mực); vật tư phụ kiểm kê theo kỳ */
  stock: ShiftStockItem[];
  /** Lưu phiếu chốt ca, trả về mã phiếu */
  onClose: (v: ShiftClosingInput) => Promise<ActionResult<string>>;
}) {
  const [floatText, setFloatText] = useState(String(shift.openingFloat));
  const openingFloat = Number(floatText) || 0;
  const [qty, setQty] = useState<Record<number, string>>({});
  const [stockCount, setStockCount] = useState<Record<string, string>>({});
  const [cashNote, setCashNote] = useState("");
  const [stockNote, setStockNote] = useState("");
  const [closedCode, setClosedCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmNode, ask] = useConfirm();

  const t = useMemo(() => {
    const sum = (f: (p: ShiftPayment) => boolean) => payments.filter(f).reduce((s, p) => s + p.amount, 0);
    const cashIn = sum((p) => p.method === "cash" && !p.refund);
    const cashRefund = sum((p) => p.method === "cash" && !!p.refund);
    const transfer = sum((p) => p.method === "transfer" && !p.refund);
    const transferRefund = sum((p) => p.method === "transfer" && !!p.refund);
    const counter = sum((p) => p.channel === "counter" && !p.refund);
    const remote = sum((p) => p.channel === "remote" && !p.refund);
    const missingTxn = payments.filter((p) => p.method === "transfer" && !p.refund && !p.txnId);
    return { cashIn, cashRefund, transfer, transferRefund, counter, remote, missingTxn, expected: openingFloat + cashIn - cashRefund };
  }, [payments, openingFloat]);

  const counted = DENOMS.reduce((s, d) => s + d * (Number(qty[d]) || 0), 0);
  const cashEntered = Object.values(qty).some((v) => v !== "" && Number(v) > 0);
  const cashDiff = counted - t.expected;

  const stockRows = stock.map((i) => {
    const raw = stockCount[i.code];
    const entered = isQty(raw);
    return { item: i, system: i.system, entered, diff: entered ? Math.round((Number(raw) - i.system) * 100) / 100 : 0 };
  });
  const stockAllEntered = stockRows.every((r) => r.entered);
  const stockHasDiff = stockRows.some((r) => r.entered && r.diff !== 0);

  const problems: string[] = [];
  if (!cashEntered) problems.push("Chưa nhập kết quả đếm tiền mặt.");
  if (cashEntered && cashDiff !== 0 && cashNote.trim().length < 5) problems.push("Tiền mặt lệch, cần ghi rõ lý do.");
  if (!stockAllEntered) problems.push("Chưa nhập số đếm của tất cả vật tư.");
  if (stockHasDiff && stockNote.trim().length < 5) problems.push("Kho lệch, cần ghi rõ lý do.");

  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await onClose({
      openingFloat,
      expectedCash: t.expected,
      denominations: Object.fromEntries(DENOMS.filter((d) => Number(qty[d]) > 0).map((d) => [String(d), Number(qty[d])])),
      cashNote: cashDiff !== 0 ? cashNote.trim() : "",
      stock: stockRows.map((r) => ({ code: r.item.code, counted: Number(stockCount[r.item.code]) })),
      stockNote: stockHasDiff ? stockNote.trim() : "",
    }).catch(() => ({ ok: false as const, error: "Không kết nối được máy chủ. Vui lòng thử lại." }));
    setBusy(false);
    if (r.ok) setClosedCode(r.data);
    else setError(r.error);
  };

  if (closedCode) {
    return (
      <section className={cn(card, "mx-auto max-w-2xl text-center")}>
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-primary text-white shadow-lg">
          <CheckCircle2 className="size-8" />
        </span>
        <h2 className="mt-4 text-2xl font-extrabold tracking-tight">Đã chốt ca và gửi Admin</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Phiếu <b className="font-mono text-foreground">#{closedCode}</b> • {shift.date} • {shift.window}
        </p>
        <dl className="mt-5 grid gap-3 text-left text-sm sm:grid-cols-3">
          <div className="rounded-xl bg-primary/5 p-3">
            <dt className="text-xs text-muted-foreground">Tiền mặt phải có</dt>
            <dd className="font-bold">{formatVnd(t.expected)}</dd>
          </div>
          <div className="rounded-xl bg-primary/5 p-3">
            <dt className="text-xs text-muted-foreground">Tiền mặt đếm được</dt>
            <dd className="font-bold">{formatVnd(counted)}</dd>
          </div>
          <div className={cn("rounded-xl p-3", cashDiff === 0 ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800")}>
            <dt className="text-xs opacity-80">Chênh lệch tiền</dt>
            <dd className="font-bold">{formatSignedVnd(cashDiff)}</dd>
          </div>
        </dl>
        <p className="mt-4 text-sm text-muted-foreground">
          {stockHasDiff ? "Kho có chênh lệch, đã báo Admin." : "Kho khớp sổ, không có chênh lệch."}
          {" "}Ca đã khóa, mọi thay đổi sau này cần Admin xử lý.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {confirmNode}
      <PageHero
        icon={Coins}
        eyebrow="Vận hành chi nhánh • Chốt ca"
        title="Chốt ca làm việc"
        description="Đối chiếu tiền mặt, chuyển khoản và vật tư trước khi bàn giao ca."
        actions={
          <span className="inline-flex items-center gap-2 rounded-xl bg-card px-3 py-2 text-sm shadow-sm ring-1 ring-foreground/8">
            <Clock className="size-4 text-primary" />
            {shift.date} • {shift.window}
          </span>
        }
      >
        <HeroChip icon={Store}>{shift.staff}</HeroChip>
        {shift.code && <HeroChip icon={ReceiptText}>{shift.code}</HeroChip>}
      </PageHero>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={<Banknote className="size-5" />} tone="bg-primary" label="Thu tiền mặt" value={formatVnd(t.cashIn)} sub={`Hoàn tiền mặt: ${formatVnd(t.cashRefund)}`} />
        <Stat icon={<Landmark className="size-5" />} tone="bg-primary" label="Thu chuyển khoản" value={formatVnd(t.transfer)} sub={`Hoàn chuyển khoản: ${formatVnd(t.transferRefund)}`} />
        <Stat icon={<Store className="size-5" />} tone="bg-primary" label="Tại quầy" value={formatVnd(t.counter)} />
        <Stat icon={<Send className="size-5" />} tone="bg-primary" label="Đặt online" value={formatVnd(t.remote)} />
      </div>

      {t.missingTxn.length > 0 && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {t.missingTxn.length} giao dịch chuyển khoản chưa có mã giao dịch ngân hàng ({t.missingTxn.map((p) => p.code).join(", ")}). Bổ sung trước khi chốt để Admin đối chiếu được.
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* Danh sách giao dịch chỉ để tra lại: thu gọn mặc định cho trang ngắn hơn */}
        <details className={cn(card, "group self-start")}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-lg font-semibold">
            <span className="flex items-center gap-2"><ReceiptText className="size-5 text-primary" />Giao dịch trong ca ({payments.length})</span>
            <span className="text-xs font-medium text-primary group-open:hidden">Xem</span>
            <span className="hidden text-xs font-medium text-muted-foreground group-open:inline">Thu gọn</span>
          </summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="bg-primary/5 text-xs tracking-wider text-muted-foreground uppercase">
                  <th className="rounded-l-lg px-3 py-2.5 text-left font-semibold">Giờ</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Đơn</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Hình thức</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Mã GD</th>
                  <th className="rounded-r-lg px-3 py-2.5 text-right font-semibold">Số tiền</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p, i) => (
                  <tr key={i} className="border-b border-border/60 transition-colors last:border-0 hover:bg-primary/5">
                    <td className="px-3 py-2.5 tabular-nums text-muted-foreground">{p.time}</td>
                    <td className="px-3 py-2.5">
                      <p className="font-mono text-xs font-medium">{p.code}</p>
                      <p className="text-xs text-muted-foreground">{p.customer}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", p.method === "cash" ? "bg-emerald-100 text-emerald-700" : "bg-sky-100 text-sky-700")}>
                        {p.method === "cash" ? "Tiền mặt" : "Chuyển khoản"}
                      </span>
                      <span className="ml-1.5 text-xs text-muted-foreground">{p.channel === "counter" ? "Quầy" : "Web"}</span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs">
                      {p.method === "transfer" ? p.txnId ?? <span className="font-sans font-semibold text-amber-700">Thiếu mã</span> : "—"}
                    </td>
                    <td className={cn("px-3 py-2.5 text-right font-semibold tabular-nums", p.refund && "text-red-600")}>
                      {p.refund ? "−" : ""}
                      {formatVnd(p.amount)}
                      {p.refund && <span className="block text-[10px] font-medium">Hoàn tiền</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        <section className={card}>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Coins className="size-5 text-primary" />
            Kiểm đếm tiền mặt
          </h2>
          <dl className="mt-3 space-y-1.5 rounded-xl bg-primary/5 p-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt><label htmlFor="opening-float">Tiền lẻ đầu ca</label></dt>
              <dd>
                <input
                  id="opening-float"
                  inputMode="numeric"
                  value={floatText && num(openingFloat)}
                  onChange={(e) => setFloatText(e.target.value.replace(/\D/g, "").slice(0, 9))}
                  className={cn(field, "h-8 w-32 bg-card tabular-nums")}
                />
              </dd>
            </div>
            <div className="flex justify-between"><dt>+ Thu tiền mặt</dt><dd className="tabular-nums">{formatVnd(t.cashIn)}</dd></div>
            <div className="flex justify-between"><dt>− Hoàn tiền mặt</dt><dd className="tabular-nums">{formatVnd(t.cashRefund)}</dd></div>
            <div className="flex justify-between border-t border-border pt-1.5 font-bold"><dt>Phải có trong két</dt><dd className="tabular-nums text-primary">{formatVnd(t.expected)}</dd></div>
          </dl>

          <div className="mt-4 grid grid-cols-[1fr_5.5rem_6.5rem] items-center gap-x-3 gap-y-1.5 text-sm">
            <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Mệnh giá</span>
            <span className="text-right text-xs font-semibold tracking-wider text-muted-foreground uppercase">Số tờ</span>
            <span className="text-right text-xs font-semibold tracking-wider text-muted-foreground uppercase">Thành tiền</span>
            {DENOMS.map((d) => (
              <div key={d} className="contents">
                <label htmlFor={`d-${d}`} className="font-medium tabular-nums">{num(d)}đ</label>
                <input
                  id={`d-${d}`}
                  inputMode="numeric"
                  value={qty[d] ?? ""}
                  placeholder="0"
                  onChange={(e) => setQty((q) => ({ ...q, [d]: e.target.value.replace(/\D/g, "").slice(0, 6) }))}
                  className={cn(field, "h-8")}
                />
                <span className="text-right tabular-nums text-muted-foreground">{num(d * (Number(qty[d]) || 0))}</span>
              </div>
            ))}
          </div>

          <div className={cn("mt-4 rounded-xl p-3 text-sm", !cashEntered ? "bg-muted" : cashDiff === 0 ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900")}>
            <div className="flex justify-between font-semibold"><span>Đếm được</span><span className="tabular-nums">{formatVnd(counted)}</span></div>
            <div className="mt-0.5 flex justify-between font-bold">
              <span>{!cashEntered ? "Chênh lệch" : cashDiff === 0 ? "Khớp sổ" : cashDiff < 0 ? "Thiếu tiền" : "Thừa tiền"}</span>
              <span className="tabular-nums">{cashEntered ? formatSignedVnd(cashDiff) : "—"}</span>
            </div>
          </div>
          {cashEntered && cashDiff !== 0 && (
            <textarea
              aria-label="Lý do lệch tiền"
              rows={2}
              value={cashNote}
              onChange={(e) => setCashNote(e.target.value)}
              placeholder="Ví dụ: Thối nhầm 20.000đ cho khách đơn DH-250524-005…"
              className="mt-3 w-full resize-none rounded-xl bg-muted p-3 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          )}
        </section>
      </div>

      <section className={card}>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <PackageCheck className="size-5 text-primary" />
          Đếm nhanh vật tư chính
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm">
            <thead>
              <tr className="bg-primary/5 text-xs tracking-wider text-muted-foreground uppercase">
                <th className="rounded-l-lg px-3 py-2.5 text-left font-semibold">Vật tư</th>
                <th className="px-3 py-2.5 text-right font-semibold">Tồn theo sổ</th>
                <th className="w-36 px-3 py-2.5 text-right font-semibold">Đếm thực tế</th>
                <th className="rounded-r-lg px-3 py-2.5 text-right font-semibold">Chênh lệch</th>
              </tr>
            </thead>
            <tbody>
              {stockRows.map(({ item, system, entered, diff }) => (
                <tr key={item.code} className="border-b border-border/60 transition-colors last:border-0 hover:bg-primary/5">
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{item.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{item.code}</p>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{num(system)} {item.unit}</td>
                  <td className="px-3 py-2.5">
                    <input
                      aria-label={`Đếm thực tế ${item.name}`}
                      inputMode="decimal"
                      value={stockCount[item.code] ?? ""}
                      placeholder={String(system)}
                      onChange={(e) => setStockCount((s) => ({ ...s, [item.code]: cleanQty(e.target.value) }))}
                      className={cn(field, "h-9")}
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {!entered ? (
                      <span className="text-muted-foreground">—</span>
                    ) : diff === 0 ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700"><CheckCircle2 className="size-4" />Khớp</span>
                    ) : (
                      <span className="font-bold text-amber-700 tabular-nums">{diff > 0 ? "+" : "−"}{num(Math.abs(diff))} {item.unit}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {stockHasDiff && (
          <textarea
            aria-label="Lý do lệch kho"
            rows={2}
            value={stockNote}
            onChange={(e) => setStockNote(e.target.value)}
            placeholder="Ví dụ: 1 ram A4 bị ẩm, đã bỏ, chưa ghi phiếu…"
            className="mt-3 w-full resize-none rounded-xl bg-muted p-3 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        )}
      </section>

      {error && <Notice tone="error">{error}</Notice>}

      <div className="sticky bottom-20 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-lg ring-1 ring-foreground/8 lg:bottom-4">
        <ul className="min-w-0 flex-1 basis-60 space-y-0.5 text-sm text-muted-foreground">
          {problems.length === 0 ? (
            <li className="flex items-center gap-1.5 font-medium text-emerald-700"><CheckCircle2 className="size-4" />Sẵn sàng chốt ca.</li>
          ) : (
            problems.map((p) => (
              <li key={p} className="flex items-center gap-1.5"><AlertTriangle className="size-3.5 text-amber-600" />{p}</li>
            ))
          )}
        </ul>
        <button
          type="button"
          disabled={busy || problems.length > 0}
          onClick={() =>
            ask({
              title: "Chốt ca và gửi Admin?",
              lines: [
                <>Tiền mặt đếm được: <b>{formatVnd(counted)}</b>, theo sổ: <b>{formatVnd(t.expected)}</b>.</>,
                stockHasDiff ? "Có vật tư lệch so với sổ, Admin sẽ xem lý do bạn đã ghi." : "Vật tư khớp với sổ.",
                "Sau khi chốt, không sửa được số liệu của ca này.",
              ],
              confirmLabel: "Chốt ca",
              onConfirm: () => void submit(),
            })
          }
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm sm:w-auto font-semibold text-primary-foreground shadow-sm transition-all hover:shadow-lg disabled:opacity-50 disabled:shadow-none"
        >
          <Send className="size-5" />
          {busy ? "Đang lưu…" : "Chốt ca và gửi Admin"}
        </button>
      </div>
    </div>
  );
}
