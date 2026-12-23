"use client";

import { AlertTriangle, Clock, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { buildVietQrUrl, formatCountdown, VIETQR_TTL_SECONDS } from "@/lib/vietqr";

/**
 * Hiển thị ảnh VietQR thật kèm bộ đếm ngược hiệu lực 10 phút (#80).
 * Tính thời gian còn lại theo mốc `expiresAt` để không bị trôi khi chuyển tab trình duyệt.
 */
export function VietQrBox({
  orderCode,
  amount,
  ttlSeconds = VIETQR_TTL_SECONDS,
  onExpiredChange,
  className,
}: {
  orderCode: string;
  amount: number;
  ttlSeconds?: number;
  onExpiredChange?: (expired: boolean) => void;
  className?: string;
}) {
  const [nonce, setNonce] = useState(0);
  const [expiresAt, setExpiresAt] = useState(() => Date.now() + ttlSeconds * 1000);
  const [remaining, setRemaining] = useState(ttlSeconds);
  const [imgStatus, setImgStatus] = useState<"loading" | "loaded" | "error">("loading");

  const qrUrl = useMemo(() => {
    const base = buildVietQrUrl({ amount, orderCode });
    return nonce > 0 ? `${base}&v=${nonce}` : base;
  }, [amount, orderCode, nonce]);

  useEffect(() => {
    const tick = () => {
      const next = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setRemaining(next);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  const expired = remaining === 0;

  useEffect(() => {
    onExpiredChange?.(expired);
  }, [expired, onExpiredChange]);

  const regenerate = () => {
    setImgStatus("loading");
    setNonce((n) => n + 1);
    setExpiresAt(Date.now() + ttlSeconds * 1000);
    setRemaining(ttlSeconds);
  };

  return (
    <div className={cn("flex flex-col items-center gap-2.5", className)}>
      <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-border">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-sm font-bold text-primary">VietQR</span>
          <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
            Napas 247
          </span>
        </div>

        <div className="relative grid size-44 place-items-center overflow-hidden rounded-lg bg-slate-50">
          {imgStatus === "loading" && !expired && (
            <div aria-hidden className="absolute inset-0 animate-pulse bg-muted" />
          )}

          {imgStatus === "error" ? (
            <div className="flex flex-col items-center gap-2 p-3 text-center text-xs text-muted-foreground">
              <AlertTriangle className="size-6 text-amber-600" />
              <span>Không tải được ảnh VietQR. Kiểm tra kết nối mạng.</span>
              <button
                type="button"
                onClick={regenerate}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/15"
              >
                <RefreshCw className="size-3.5" />
                Thử lại
              </button>
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={qrUrl}
              src={qrUrl}
              alt={`Mã VietQR thanh toán đơn ${orderCode}`}
              onLoad={() => setImgStatus("loaded")}
              onError={() => setImgStatus("error")}
              className={cn(
                "size-44 object-contain transition-all",
                imgStatus === "loading" && "opacity-0",
                expired && "opacity-25 blur-[2px]",
              )}
            />
          )}

          {expired && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-card/85 p-3 text-center">
              <p className="text-xs font-bold text-red-700">Mã QR đã hết hiệu lực</p>
              <button
                type="button"
                onClick={regenerate}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-90"
              >
                <RefreshCw className="size-3.5" />
                Tạo mã QR mới
              </button>
            </div>
          )}
        </div>
      </div>

      <p
        role="status"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tabular-nums",
          expired
            ? "bg-red-100 text-red-700"
            : remaining <= 120
              ? "bg-amber-100 text-amber-800"
              : "bg-primary/10 text-primary",
        )}
      >
        <Clock className="size-3.5" />
        {expired ? "Hết hiệu lực (10 phút)" : `Hiệu lực: ${formatCountdown(remaining)}`}
      </p>
    </div>
  );
}
