"use client";

import { Check, Copy, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { VietQrBox } from "@/components/vietqr-box";
import { formatVnd } from "@/lib/format";
import { VIETQR_BANK } from "@/lib/vietqr";

export interface DepositRequest {
  code: string;
  amount: number;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* trình duyệt chặn clipboard: bỏ qua */
        }
      }}
      className="grid size-7 place-items-center rounded-md hover:bg-primary/10"
    >
      {done ? <Check className="size-4 text-emerald-700" /> : <Copy className="size-4" />}
    </button>
  );
}

export function DepositDialog({
  request,
  onClose,
  onReported,
}: {
  request: DepositRequest | null;
  onClose: () => void;
  onReported: (code: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [qrExpired, setQrExpired] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (request && !d.open) d.showModal();
    if (!request && d.open) d.close();
  }, [request]);

  const content = request ? request.code : "";

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="deposit-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/50"
    >
      {request && (
        <div>
          <header className="flex items-start justify-between gap-3 bg-primary/5 p-5">
            <div>
              <h2 id="deposit-title" className="text-lg font-bold">
                Chuyển khoản đặt cọc đơn #{request.code}
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Mã VietQR có hiệu lực 10 phút. Tiệm sẽ in sau khi nhận được tiền cọc.
              </p>
            </div>
            <button type="button" aria-label="Đóng" onClick={onClose} className="grid size-9 place-items-center rounded-lg hover:bg-primary/10">
              <X className="size-5" />
            </button>
          </header>

          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-center gap-5 rounded-xl bg-primary/5 p-4 sm:justify-start">
              <VietQrBox
                key={`${request.code}-${request.amount}`}
                orderCode={request.code}
                amount={request.amount}
                onExpiredChange={setQrExpired}
              />
              <dl className="w-full min-w-0 flex-1 space-y-2.5 text-sm sm:min-w-48">
                <div>
                  <dt className="text-xs text-muted-foreground">Ngân hàng</dt>
                  <dd className="font-medium">{VIETQR_BANK.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Số tài khoản</dt>
                  <dd className="flex items-center gap-1 font-semibold text-primary">
                    {VIETQR_BANK.account}
                    <CopyButton value={VIETQR_BANK.account.replace(/\s/g, "")} label="Sao chép số tài khoản" />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Chủ tài khoản</dt>
                  <dd className="font-medium">{VIETQR_BANK.holder}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Nội dung chuyển khoản (bắt buộc)</dt>
                  <dd className="flex items-center gap-1 font-mono font-medium">
                    {content}
                    <CopyButton value={content} label="Sao chép nội dung chuyển khoản" />
                  </dd>
                </div>
              </dl>
            </div>

            <p className="flex items-center justify-between rounded-lg bg-primary/5 px-4 py-3 text-sm">
              <span className="font-medium">Số tiền đặt cọc</span>
              <b className="text-xl text-primary">{formatVnd(request.amount)}</b>
            </p>
            <p className="text-xs text-muted-foreground">
              {qrExpired
                ? "Mã QR đã hết hiệu lực. Vui lòng bấm “Tạo mã QR mới” để tiếp tục chuyển khoản."
                : "Sau khi chuyển khoản, bấm “Tôi đã chuyển khoản”. Nhân viên sẽ đối soát và xác nhận; bạn theo dõi trạng thái ở mục “Theo dõi đơn hàng”."}
            </p>
          </div>

          <footer className="flex flex-wrap justify-end gap-2 border-t border-border p-4">
            <button type="button" onClick={onClose} className="h-11 rounded-lg bg-muted px-5 text-sm font-medium hover:bg-muted/70">
              Để sau
            </button>
            <button
              type="button"
              disabled={qrExpired}
              onClick={() => onReported(request.code)}
              className="h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              Tôi đã chuyển khoản
            </button>
          </footer>
        </div>
      )}
    </dialog>
  );
}
