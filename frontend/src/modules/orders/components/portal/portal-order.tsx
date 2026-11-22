"use client";

import { CheckCircle2, Clock, Home, Wifi } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatVnd } from "@/lib/format";
import { openPrintableQuote } from "@/lib/print-quote";
import { initialCustomers } from "@/modules/accounts/services";
import { initialPrinters } from "@/modules/printers/services";
import type { DeliverySlot, PortalConfig, PortalFile } from "../../dto/portal";
import {
  computePortalQuote,
  DEPOSIT_PCT,
  DEPOSIT_THRESHOLD,
  nowStamp,
  samplePortalFiles,
  saveOrder,
  setDepositState,
} from "../../services";
import { BuyerSection } from "./buyer-section";
import { DeliverySection } from "./delivery-section";
import { DepositDialog, type DepositRequest } from "./deposit-dialog";
import { FinishingSection } from "./finishing-section";
import { QuotePanel } from "./quote-panel";
import { SpecSection } from "./spec-section";
import { UploadSection } from "./upload-section";

/** Thông tin khách đang đăng nhập (lấy từ phiên ở server) */
export interface PortalCustomer {
  id: string;
  name: string;
  company?: string;
  phone?: string;
  points: number;
  noShowCount: number;
}

/** Mã đơn dạng DH-YYMMDD-NNN, tạo ở thời điểm gửi đơn */
function newOrderCode(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  const seq = String(now.getTime() % 1000).padStart(3, "0");
  return `DH-${p(now.getFullYear() % 100)}${p(now.getMonth() + 1)}${p(now.getDate())}-${seq}`;
}

export function PortalOrder({ customer }: { customer: PortalCustomer | null }) {
  const [files, setFiles] = useState<PortalFile[]>(samplePortalFiles);
  const [activeId, setActiveId] = useState<string | null>(samplePortalFiles[0].id);
  const [sync, setSync] = useState(false);
  const [slot, setSlot] = useState<DeliverySlot>("today");
  const [note, setNote] = useState("");
  const [usePoints, setUsePoints] = useState(false);
  const [asGuest, setAsGuest] = useState(!customer);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [message, setMessage] = useState<React.ReactNode>(null);
  const [deposit, setDeposit] = useState<DepositRequest | null>(null);

  const active = files.find((f) => f.id === activeId) ?? null;
  // Khách vãng lai không có điểm; số lần bỏ đơn tra theo số điện thoại (hồ sơ đã có)
  const guestDigits = guestPhone.replace(/\D/g, "");
  const guestNoShow = guestDigits.length >= 9 ? (initialCustomers.find((c) => c.phone.replace(/\D/g, "") === guestDigits)?.noShowCount ?? 0) : 0;
  const buyer = asGuest || !customer
    ? { id: "guest", name: guestName.trim(), company: undefined, phone: guestPhone.trim(), points: 0, noShowCount: guestNoShow }
    : customer;
  const quote = useMemo(
    () => computePortalQuote(files, { points: buyer.points, usePoints: usePoints && buyer.points > 0, noShowCount: buyer.noShowCount }),
    [files, usePoints, buyer.points, buyer.noShowCount],
  );
  const printersReady = initialPrinters.filter((p) => p.state === "idle" || p.state === "running").length;

  const updateFiles = (next: PortalFile[]) => {
    setFiles(next);
    if (!next.some((f) => f.id === activeId)) setActiveId(next[0]?.id ?? null);
  };

  const patch = (p: Partial<PortalConfig>) =>
    setFiles((fs) =>
      fs.map((f) => (sync || f.id === activeId ? { ...f, config: { ...f.config, ...p } } : f)),
    );

  const toggleSync = (v: boolean) => {
    setSync(v);
    if (v && active) {
      // Đồng bộ: lấy cấu hình của tệp đang chọn áp cho mọi tệp
      setFiles((fs) => fs.map((f) => ({ ...f, config: { ...active.config } })));
    }
  };

  const canSubmit = files.length > 0 && (!asGuest || (guestName.trim().length > 1 && guestDigits.length >= 9));

  const trackingLink = (
    <Link href="/order/tracking" className="underline">
      Theo dõi đơn hàng
    </Link>
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <nav aria-label="Đường dẫn" className="flex items-center gap-1.5 text-primary">
          <Home className="size-3.5" />
          Cổng khách hàng <span className="text-muted-foreground">/</span>
          <span className="text-foreground">Đặt in trực tuyến & Báo giá tức thì</span>
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 font-medium text-emerald-800">
            <Wifi className="size-3.5" />
            Máy in hoạt động: {printersReady}/{initialPrinters.length}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 font-medium text-primary">
            <Clock className="size-3.5" />
            Báo giá giữ giá 30 phút
          </span>
        </div>
      </div>

      {message && (
        <div role="status" className="flex items-center gap-2 rounded-lg bg-emerald-100 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="size-5 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <BuyerSection
            account={customer}
            asGuest={asGuest}
            onAsGuest={setAsGuest}
            name={guestName}
            onName={setGuestName}
            phone={guestPhone}
            onPhone={setGuestPhone}
          />
          <UploadSection files={files} onChange={updateFiles} onAdded={setActiveId} />
          <SpecSection
            files={files}
            activeId={activeId}
            onActive={setActiveId}
            sync={sync}
            onSync={toggleSync}
            onPatch={patch}
          />
          <FinishingSection config={active?.config ?? null} fileName={sync ? "tất cả tệp" : active?.name} onPatch={patch} />
          <DeliverySection slot={slot} onSlot={setSlot} note={note} onNote={setNote} />
        </div>
        <QuotePanel
          quote={quote}
          orderCode="Cấp mã khi gửi đơn"
          points={buyer.points}
          isGuest={asGuest || !customer}
          usePoints={usePoints}
          onUsePoints={setUsePoints}
          canSubmit={canSubmit}
          onSaveQuote={() => {
            const ok = openPrintableQuote({
              title: "Báo giá đặt in trực tuyến",
              code: "BẢN NHÁP",
              customer: buyer.company ?? buyer.name,
              lines: [...quote.printLines, ...quote.finishLines].map((l) => ({
                title: l.title,
                detail: l.detail,
                amount: l.free ? "Miễn phí" : formatVnd(l.amount),
              })),
              summary: [
                ["Tạm tính giá dịch vụ", formatVnd(quote.subtotal)],
                ...(quote.pointsUsed ? [[`Dùng ${quote.pointsUsed.toLocaleString("vi-VN")} điểm tích lũy`, `-${formatVnd(quote.pointsDiscount)}`] as [string, string]] : []),
                ["Thuế GTGT (8%)", formatVnd(quote.vat)],
              ],
              total: { label: "Tổng thanh toán", value: formatVnd(quote.total) },
              footer: quote.deposit
                ? `Đặt cọc ${quote.prepayAll ? 100 : DEPOSIT_PCT}%: ${formatVnd(quote.deposit)} để cửa hàng lập lệnh in. Báo giá có hiệu lực 30 phút.`
                : `Đơn không quá ${formatVnd(DEPOSIT_THRESHOLD)}: không cần đặt cọc. Báo giá có hiệu lực 30 phút.`,
            });
            setMessage(
              ok
                ? "Đã mở báo giá ở tab mới – chọn “Lưu thành PDF” trong hộp thoại in."
                : "Trình duyệt đã chặn cửa sổ mới. Hãy cho phép cửa sổ bật lên rồi thử lại.",
            );
          }}
          onSubmit={() => {
            // Mã đơn tạo tại thời điểm gửi (không tạo lúc render để tránh lệch giữa server và client)
            const code = newOrderCode();
            const needDeposit = quote.deposit > 0;
            saveOrder({
              code,
              ownerId: buyer.id,
              phone: buyer.phone,
              title: files.map((f) => f.name.replace(/\.[^.]+$/, "")).join(", "),
              step: 0,
              eta: slot === "today" ? "Trong hôm nay" : "Ngày mai",
              receive: "Nhận tại quầy Chi nhánh Trung tâm",
              times: [nowStamp()],
              ...(needDeposit ? { deposit: quote.deposit, depositState: "unpaid" as const } : {}),
            });
            if (needDeposit) {
              setDeposit({ code, amount: quote.deposit });
              setMessage(<>Đã gửi đơn #{code}. Vui lòng chuyển khoản {quote.prepayAll ? "trả trước toàn bộ" : "đặt cọc"} để cửa hàng lập lệnh in. {trackingLink}</>);
            } else {
              setMessage(<>Đã gửi đơn #{code}. Đơn không cần đặt cọc, nhân viên sẽ kiểm tra tệp rồi báo giá chốt. {trackingLink}</>);
            }
          }}
        />
      </div>

      <DepositDialog
        request={deposit}
        onClose={() => setDeposit(null)}
        onReported={(code) => {
          setDepositState(code, "reported");
          setDeposit(null);
          setMessage(<>Đã ghi nhận bạn chuyển khoản cho đơn #{code}. Nhân viên sẽ đối soát và xác nhận. {trackingLink}</>);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    </>
  );
}
