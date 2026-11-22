"use client";

import { Check, Copy, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PlaceholderQr } from "@/components/placeholder-qr";
import { formatVnd } from "@/lib/format";

const BANK = {
  name: "MB Bank (Quân Đội)",
  account: "0688 9999 8888",
  holder: "CTY TNHH IN AN PRINTFLOW",
};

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
      className="m-auto max-h-[calc(100vh-2rem)] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/50"
    >
      {request && (
        <div>
          <header className="flex items-start justify-between gap-3 bg-primary/5 p-5">
            <div>
              <h2 id="deposit-title" className="text-lg font-bold">
                Chuyển khoản đặt cọc đơn #{request.code}
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Xưởng sẽ lập lệnh in sau khi nhận được tiền cọc.
              </p>
            </div>
            <button type="button" aria-label="Đóng" onClick={onClose} className="grid size-9 place-items-center rounded-lg hover:bg-primary/10">
              <X className="size-5" />
            </button>
          </header>

          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-center gap-5 rounded-xl bg-primary/5 p-4">
              <div className="rounded-lg bg-white p-3 shadow-sm">
                <PlaceholderQr seed={request.code} />
                <p className="mt-1 text-center text-[11px] text-muted-foreground">Mã minh họa – chưa nối cổng thanh toán</p>
              </div>
              <dl className="min-w-52 flex-1 space-y-2.5 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Ngân hàng</dt>
                  <dd className="font-medium">{BANK.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Số tài khoản</dt>
                  <dd className="flex items-center gap-1 font-semibold text-primary">
                    {BANK.account}
                    <CopyButton value={BANK.account.replace(/\s/g, "")} label="Sao chép số tài khoản" />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Chủ tài khoản</dt>
                  <dd className="font-medium">{BANK.holder}</dd>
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
              Sau khi chuyển khoản, bấm “Tôi đã chuyển khoản”. Nhân viên sẽ đối soát và xác nhận; bạn theo dõi trạng thái ở mục “Theo dõi đơn hàng”.
            </p>
          </div>

          <footer className="flex flex-wrap justify-end gap-2 border-t border-border p-4">
            <button type="button" onClick={onClose} className="h-11 rounded-lg bg-muted px-5 text-sm font-medium hover:bg-muted/70">
              Để sau
            </button>
            <button
              type="button"
              onClick={() => onReported(request.code)}
              className="h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Tôi đã chuyển khoản
            </button>
          </footer>
        </div>
      )}
    </dialog>
  );
}
