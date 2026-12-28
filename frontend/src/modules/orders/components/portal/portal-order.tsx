"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { formatVnd } from "@/lib/format";
import { isLive } from "@/lib/mock-config";
import { openPrintableQuote } from "@/lib/print-quote";
import { initialCustomers } from "@/modules/accounts/services";
import { getDeliveryState, getServerDeliveryState, subscribeDelivery } from "@/modules/delivery/services";
import { useMaterialMatches } from "@/modules/reports/components/use-materials";
import { PAPER_GSM, type PriceConfig } from "@/modules/pricing/services/price-engine";
import type { DepositPolicy } from "@/modules/pricing/services/quote-rules";
import type { DeliverySlot, PortalConfig, PortalFile } from "../../dto/portal";
import { orderRepository } from "../../repositories";
import {
  buildPickupDueAt,
  computePortalQuote,
  formatPickupEta,
  resolvePickupDate,
  nowStamp,
} from "../../services";
import { countRange } from "../../services/page-count";
import { applyReorder, takeReorder, type ReorderPreset } from "../../services/reorder";
import { uploadPrintFile } from "../../services/upload-client";
import { BuyerSection } from "./buyer-section";
import { DeliverySection, PICKUP_TIMES, timeValue } from "./delivery-section";
import { rememberDeviceOrder } from "../../services/tracking-store";
import { DepositDialog, type DepositRequest } from "./deposit-dialog";
import { QuotePanel } from "./quote-panel";
import { ReorderBanner } from "./reorder-banner";
import { finishLabels, SpecSection, specLabel } from "./spec-section";
import { UploadSection } from "./upload-section";
import { useQuoteHold } from "./use-quote-hold";

/** Thông tin khách đang đăng nhập (lấy từ phiên ở server) */
export interface PortalCustomer {
  id: string;
  name: string;
  company?: string;
  phone?: string;
  points: number;
  noShowCount: number;
}

const readHour = () => {
  const d = new Date();
  return d.getHours() + Math.floor(d.getMinutes() / 15) / 4;
};

/** Mã đơn dạng DH-YYMMDD-NNN, tạo ở thời điểm gửi đơn */
function newOrderCode(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  const seq = String(now.getTime() % 1000).padStart(3, "0");
  return `DH-${p(now.getFullYear() % 100)}${p(now.getMonth() + 1)}${p(now.getDate())}-${seq}`;
}

export function PortalOrder({ customer, prices, policy, assistant = false }: { customer: PortalCustomer | null; prices: PriceConfig; policy: DepositPolicy; assistant?: boolean }) {
  const delivery = useSyncExternalStore(subscribeDelivery, getDeliveryState, getServerDeliveryState);
  const [files, setFiles] = useState<PortalFile[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [slot, setSlot] = useState<DeliverySlot>("today");
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [pickupTime, setPickupTime] = useState("16:00");
  // Giờ hiện tại chỉ đọc ở trình duyệt để không lệch giữa server và client
  const [nowHour, setNowHour] = useState(0);
  useEffect(() => {
    // Đọc giờ ở trình duyệt sau khi gắn trang, cập nhật mỗi phút
    const tick = () => setNowHour(readHour());
    const t = setTimeout(tick, 0);
    const i = setInterval(tick, 60_000);
    return () => {
      clearTimeout(t);
      clearInterval(i);
    };
  }, []);
  // Hôm nay chỉ nhận giờ hẹn cách hiện tại ít nhất 1 tiếng
  const todayFull = PICKUP_TIMES.every((t) => timeValue(t) < nowHour + 1);
  const effectiveSlot: DeliverySlot = todayFull ? "later" : slot;
  const { date: pickupDate, min: minDate, max: maxDate } = resolvePickupDate(effectiveSlot, pickedDate);
  const pastTimes = effectiveSlot === "today" ? PICKUP_TIMES.filter((t) => timeValue(t) < nowHour + 1) : [];
  const effectiveTime = pastTimes.includes(pickupTime) ? (PICKUP_TIMES.find((t) => !pastTimes.includes(t)) ?? pickupTime) : pickupTime;
  const [note, setNote] = useState("");
  // Tính lại theo tài khoản mỗi lần render, để sau khi đăng nhập/đăng xuất không phải tải lại trang
  const asGuest = !customer;
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [message, setMessage] = useState<React.ReactNode>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deposit, setDeposit] = useState<DepositRequest | null>(null);
  const [lastOrderPhone, setLastOrderPhone] = useState<string>("");
  const [reorder, setReorder] = useState<ReorderPreset | null>(null);
  useEffect(() => {
    // Cấu hình đơn cũ do nút "Đặt lại" để lại (#204)
    const t = setTimeout(() => {
      const preset = takeReorder();
      if (preset) setReorder(preset);
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const router = useRouter();
  const hold = useQuoteHold();

  // Khách vãng lai không có điểm; số lần bỏ đơn tra theo số điện thoại (hồ sơ đã có)
  const guestDigits = guestPhone.replace(/\D/g, "");
  const guestNoShow = !isLive("orders") && guestDigits.length >= 9
    ? Math.max(initialCustomers.find((c) => c.phone.replace(/\D/g, "") === guestDigits)?.noShowCount ?? 0, delivery.noShowCounts[guestDigits] ?? 0)
    : 0;
  const buyer = asGuest || !customer
    ? { id: "guest", name: guestName.trim(), company: undefined, phone: guestPhone.trim(), points: 0, noShowCount: guestNoShow }
    : customer;
  const quote = useMemo(
    () => computePortalQuote(files, { points: buyer.points, usePoints: false, noShowCount: buyer.noShowCount }, prices, policy),
    [prices, policy, files, buyer.points, buyer.noShowCount],
  );
  // Tiền in và gia công của từng tài liệu (khóa dòng báo giá bắt đầu bằng mã tệp)
  const amountOf = (id: string) =>
    quote.printLines.filter((l) => l.key === id).reduce((s, l) => s + l.amount, 0) +
    quote.finishLines.filter((l) => l.key.startsWith(`${id}-`)).reduce((s, l) => s + l.amount, 0);

  // So tên tệp với danh mục hạn chế sao chép: tài liệu cấm thì không nhận, còn lại chờ nhân viên kiểm tra
  const { matches: found, checking } = useMaterialMatches(files.map((f) => f.name));
  const matches = files.map((f, i) => ({ file: f, material: found[i] }));
  const forbidden = matches.find((m) => m.material?.restriction === "forbidden");
  const needReview = matches.filter((m) => m.material && m.material.restriction !== "forbidden");

  const updateFiles = (next: PortalFile[]) => {
    setFiles(applyReorder(files, next, reorder));
    if (next.length === 0) hold.clear();
    else if (files.length === 0) hold.start();
    if (!next.some((f) => f.id === activeId)) setActiveId(next[0]?.id ?? null);
  };

  const patch = (id: string, p: Partial<PortalConfig>) =>
    setFiles((fs) => fs.map((f) => (f.id === id ? { ...f, config: { ...f.config, ...p } } : f)));

  const copyToAll = (id: string) =>
    setFiles((fs) => {
      const from = fs.find((f) => f.id === id);
      return from ? fs.map((f) => ({ ...f, config: { ...from.config, finishing: [...from.config.finishing] } })) : fs;
    });

  const buyerOk = !asGuest || (guestName.trim().length > 1 && guestDigits.length >= 9);
  // Tệp không đọc được số trang thì khách phải tự nhập, không mặc định 1 trang
  const uncounted = files.find((f) => f.rawFile && !f.filePages && !f.pagesEntered);
  // Mốc đầu tiên chưa đủ thông tin là mốc đang làm
  const stepsDone = [buyerOk, files.length > 0, files.length > 0 && !uncounted, files.length > 0 && agreed];
  const currentStep = stepsDone.indexOf(false);
  const stepState = (i: number) => (stepsDone[i] ? "done" : i === currentStep ? "current" : "pending") as "done" | "current" | "pending";
  const canSubmit = files.length > 0 && !uncounted && buyerOk && agreed && !checking && !forbidden && !submitting && !hold.expired;
  // Lý do chưa đặt được, hiện ngay dưới nút Đặt in
  const blocker = submitting ? "Đang gửi đơn hàng…" : !buyerOk ? "Vui lòng nhập họ tên và số điện thoại" : files.length === 0
      ? "Vui lòng tải lên ít nhất 1 tệp"
      : hold.expired
        ? "Báo giá đã quá 30 phút, vui lòng xem lại giá"
        : forbidden
        ? `Tiệm không nhận in "${forbidden.file.name}"`
        : uncounted
        ? `Vui lòng nhập số trang của "${uncounted.name}"`
        : !agreed
          ? "Vui lòng xác nhận cam kết bản quyền"
          : checking
            ? "Đang kiểm tra tài liệu…"
            : null;

  const trackingLink = (
    <Link href="/order/tracking" className="underline">
      Theo dõi đơn hàng
    </Link>
  );

  return (
    <>
      {errorMsg && (
        <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {errorMsg}
        </div>
      )}
      {message && (
        <div role="status" className="flex items-center gap-2 rounded-lg bg-emerald-100 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="size-5 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {reorder && <ReorderBanner preset={reorder} onDismiss={() => setReorder(null)} />}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <BuyerSection
            state={stepState(0)}
            account={customer}
            asGuest={asGuest}
            name={guestName}
            onName={setGuestName}
            phone={guestPhone}
            onPhone={setGuestPhone}
          />
          <UploadSection state={stepState(1)} files={files} onChange={updateFiles} onAdded={setActiveId} assistant={assistant} />
          <SpecSection state={stepState(2)} prices={prices} files={files} activeId={activeId} onActive={setActiveId} onPatch={patch} onCopyToAll={copyToAll} amountOf={amountOf} />
          <DeliverySection state={stepState(3)} slot={effectiveSlot} onSlot={setSlot} date={pickedDate ?? pickupDate} minDate={minDate} maxDate={maxDate} onDate={setPickedDate} onDateBlur={() => { if (pickedDate !== pickupDate) setPickedDate(null); }} todayClosed={todayFull} disabledTimes={pastTimes} time={effectiveTime} onTime={setPickupTime} note={note} onNote={setNote} />
          <section className="space-y-3 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
            {forbidden && (
              <p role="alert" className="text-sm font-medium text-red-700">
                “{forbidden.file.name}” thuộc danh mục cấm sao chép ({forbidden.material?.title}). Hãy xóa tệp này để tiếp tục.
              </p>
            )}
            {needReview.length > 0 && (
              <p className="text-sm font-medium text-amber-800">
                Tiệm cần kiểm tra bản quyền trước khi in: {needReview.map((m) => m.file.name).join(", ")}.
              </p>
            )}
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]" />
              Tôi cam kết có quyền sao chép các tài liệu này và chịu trách nhiệm về bản quyền.
            </label>
          </section>
        </div>
        <QuotePanel
          quote={quote}
          policy={policy}
          orderCode="Cấp mã khi gửi đơn"
          canSubmit={canSubmit}
          blocker={blocker}
          minutesLeft={hold.minutesLeft}
          expired={hold.expired}
          onRequote={() => {
            // Tải lại bảng giá đang áp dụng rồi mới giữ giá thêm 30 phút
            router.refresh();
            hold.start();
            setMessage("Đã cập nhật báo giá theo bảng giá hiện tại. Vui lòng kiểm tra lại tổng tiền trước khi đặt.");
          }}
          onSaveQuote={() => {
            const ok = openPrintableQuote({
              title: "Báo giá đặt in trực tuyến",
              code: "Báo giá tạm",
              customer: buyer.company ?? buyer.name,
              lines: [...quote.printLines, ...quote.finishLines].map((l) => ({
                title: l.title,
                detail: l.detail,
                amount: l.free ? "Miễn phí" : formatVnd(l.amount),
              })),
              summary: [
                ["Tạm tính", formatVnd(quote.subtotal)],
              ],
              total: { label: "Tổng tiền", value: formatVnd(quote.total) },
              footer: quote.deposit
                ? `Đặt cọc ${quote.prepayAll ? 100 : policy.pct}%: ${formatVnd(quote.deposit)} để cửa hàng lập lệnh in. Báo giá có hiệu lực 30 phút.`
                : `Đơn không quá ${formatVnd(policy.threshold)}: không cần đặt cọc. Báo giá có hiệu lực 30 phút.`,
            });
            setMessage(
              ok
                ? "Đã mở báo giá ở tab mới – chọn “Lưu thành PDF” trong hộp thoại in."
                : "Trình duyệt đã chặn cửa sổ mới. Hãy cho phép cửa sổ bật lên rồi thử lại.",
            );
          }}
          onSubmit={async () => {
            setErrorMsg(null);
            if (hold.checkExpired()) return;
            const needDeposit = quote.deposit > 0;
            const dueAt = buildPickupDueAt(pickupDate, effectiveTime);
            const live = isLive("orders");

            if (live) {
              setSubmitting(true);
              try {
                const payloadFiles = [];
                for (let idx = 0; idx < files.length; idx++) {
                  const f = files[idx];
                  const validRange =
                    f.range?.trim() && countRange(f.range, f.filePages) !== null ? f.range.trim() : "all";
                  if (f.rawFile) {
                    const uploaded = await uploadPrintFile(f.rawFile, idx);
                    payloadFiles.push({
                      sourceType: "storage",
                      originalName: f.name,
                      mimeType: f.rawFile.type || undefined,
                      fileSizeBytes: f.rawFile.size,
                      storageBucket: uploaded.bucket,
                      storagePath: uploaded.path,
                      pageCount: f.filePages ?? f.pages,
                      pageCountSource: "auto",
                      config: {
                        paperSize: f.config.size === "Photo" ? "custom" : f.config.size,
                        printSide: f.config.sides === 1 ? "single" : "double",
                        colorMode: f.config.color,
                        paperType: f.config.paper === "ford80" ? "normal" : "thick",
                        paperGsm: PAPER_GSM[f.config.paper],
                        pageRange: validRange,
                        selectedPageCount: f.pages,
                        copies: f.config.copies,
                        bindingType: f.config.finishing.includes("glue")
                          ? "thermal"
                          : f.config.finishing.includes("spiral")
                            ? "spiral"
                            : "none",
                        coverType: f.config.finishing.includes("plastic") ? "laminated" : "none",
                        finishingOptions: { ids: f.config.finishing, labels: finishLabels(f.config) },
                        unitPrice: Math.round(amountOf(f.id) / Math.max(1, f.pages * f.config.copies)),
                        lineTotal: amountOf(f.id),
                      },
                    });
                  } else if (f.link) {
                    payloadFiles.push({
                      sourceType: "external_link",
                      originalName: f.name,
                      externalUrl: f.link,
                      pageCount: f.filePages ?? f.pages,
                      pageCountSource: "customer_declared",
                      config: {
                        paperSize: f.config.size === "Photo" ? "custom" : f.config.size,
                        printSide: f.config.sides === 1 ? "single" : "double",
                        colorMode: f.config.color,
                        paperType: f.config.paper === "ford80" ? "normal" : "thick",
                        paperGsm: PAPER_GSM[f.config.paper],
                        pageRange: validRange,
                        selectedPageCount: f.pages,
                        copies: f.config.copies,
                        bindingType: f.config.finishing.includes("glue")
                          ? "thermal"
                          : f.config.finishing.includes("spiral")
                            ? "spiral"
                            : "none",
                        coverType: f.config.finishing.includes("plastic") ? "laminated" : "none",
                        finishingOptions: { ids: f.config.finishing, labels: finishLabels(f.config) },
                        unitPrice: Math.round(amountOf(f.id) / Math.max(1, f.pages * f.config.copies)),
                        lineTotal: amountOf(f.id),
                      },
                    });
                  } else {
                    throw new Error(`Tệp "${f.name}" chưa có dữ liệu gốc hoặc liên kết để tải lên.`);
                  }
                }

                const res = await fetch("/api/orders", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({
                    channel: "online",
                    customerName: buyer.name || "Khách vãng lai",
                    phone: buyer.phone ?? "",
                    note: note || undefined,
                    dueAt,
                    totalAmount: quote.total,
                    depositAmount: needDeposit ? quote.deposit : 0,
                    copyrightAgreed: agreed,
                    files: payloadFiles,
                  }),
                });
                const body = (await res.json().catch(() => null)) as {
                  order?: { order_code: string; deposit_required?: number | string };
                  guest?: boolean;
                  error?: string;
                } | null;
                if (!res.ok || !body?.order?.order_code) {
                  throw new Error(body?.error ?? "Không gửi được đơn hàng.");
                }

                const serverCode = body.order.order_code;
                // Đơn gắn với tài khoản đã hiện khi đăng nhập, không lưu lại trên máy
                if (body.guest) rememberDeviceOrder(serverCode, buyer.phone ?? "");
                const parsedDeposit = Number(body.order.deposit_required);
                const serverDeposit =
                  body.order.deposit_required !== undefined && Number.isFinite(parsedDeposit)
                    ? Math.max(0, parsedDeposit)
                    : needDeposit
                      ? quote.deposit
                      : 0;
                const serverNeedDeposit = serverDeposit > 0;
                setLastOrderPhone(buyer.phone ?? "");
                setFiles([]);
                setReorder(null);
                hold.clear();
                setActiveId(null);
                setNote("");
                setAgreed(false);
                window.scrollTo({ top: 0, behavior: "smooth" });
                if (serverNeedDeposit) {
                  setDeposit({ code: serverCode, amount: serverDeposit });
                  setMessage(<>Đã gửi đơn #{serverCode}. Vui lòng chuyển khoản {quote.prepayAll ? "trả trước toàn bộ" : "đặt cọc"} để cửa hàng lập lệnh in. {trackingLink}</>);
                } else {
                  setMessage(<>Đã gửi đơn #{serverCode}. Đơn không cần đặt cọc, nhân viên sẽ kiểm tra tệp rồi báo giá chốt. {trackingLink}</>);
                }
              } catch (e) {
                setErrorMsg(e instanceof Error ? e.message : "Không gửi được đơn hàng.");
                window.scrollTo({ top: 0, behavior: "smooth" });
              } finally {
                setSubmitting(false);
              }
              return;
            }

            // Chế độ mock giữ nguyên
            const code = newOrderCode();
            orderRepository.save({
              code,
              ownerId: buyer.id,
              phone: buyer.phone,
              title: files.map((f) => f.name.replace(/\.[^.]+$/, "")).join(", "),
              customer: buyer.name || "Khách vãng lai",
              quantityLabel: `${files.reduce((n, f) => n + f.pages * f.config.copies, 0)} trang in`,
              paperLabel: [...new Set(files.map((f) => `${f.config.size} ${f.config.sides === 2 ? "2 mặt" : "1 mặt"}`))].join(", "),
              finishing: quote.finishLines.map((l) => l.title),
              items: matches.map(({ file: f, material }) => ({
                name: f.name,
                pages: f.pages,
                range: f.range?.trim() && countRange(f.range, f.filePages) !== null ? f.range.trim() : undefined,
                copies: f.config.copies,
                size: f.config.size,
                color: f.config.color === "color",
                spec: specLabel(f.config),
                finishing: finishLabels(f.config),
                amount: amountOf(f.id),
                restricted: material?.title,
              })),
              copyrightAgreedAt: nowStamp(),
              ...(needReview.length ? { copyright: "review" as const } : {}),
              step: 0,
              total: quote.total,
              eta: formatPickupEta(pickupDate, effectiveTime),
              dueAt,
              pickupDate,
              pickupTime: effectiveTime,
              receive: "Nhận tại quầy Chi nhánh Trung tâm",
              times: [nowStamp()],
              ...(needDeposit ? { deposit: quote.deposit, depositState: "unpaid" as const } : {}),
            });
            // Xóa tệp đã gửi để không gửi trùng đơn khi bấm lại
            setFiles([]);
            setReorder(null);
            hold.clear();
            setActiveId(null);
            setNote("");
            setAgreed(false);
            window.scrollTo({ top: 0, behavior: "smooth" });
            if (needDeposit) {
              setDeposit({ code, amount: quote.deposit });
              setMessage(<>Đã gửi đơn #{code}. Vui lòng chuyển khoản {quote.prepayAll ? "trả trước toàn bộ" : "đặt cọc"} để cửa hàng lập lệnh in. {trackingLink}</>);
            } else {
              setMessage(<>Đã gửi đơn #{code}. Đơn không cần đặt cọc, nhân viên sẽ kiểm tra tệp rồi báo giá chốt. {trackingLink}</>);
            }
          }}
        />
      </div>

      {/* Chừa chỗ cho thanh tổng tiền cố định trên điện thoại */}
      <div aria-hidden className="h-20 lg:hidden" />

      <DepositDialog
        request={deposit}
        onClose={() => setDeposit(null)}
        onReported={async (code) => {
          if (isLive("orders")) {
            try {
              const res = await fetch(`/api/orders/${encodeURIComponent(code)}`, {
                method: "PATCH",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  action: "report_deposit",
                  phone: lastOrderPhone || undefined,
                }),
              });
              if (!res.ok) {
                const body = (await res.json().catch(() => null)) as { error?: string } | null;
                setErrorMsg(body?.error ?? "Không ghi nhận được báo chuyển khoản.");
                return;
              }
            } catch {
              setErrorMsg("Lỗi kết nối khi báo chuyển khoản đặt cọc.");
              return;
            }
          } else {
            orderRepository.updateDepositState(code, "reported");
          }
          setDeposit(null);
          setMessage(<>Đã ghi nhận bạn chuyển khoản cho đơn #{code}. Nhân viên sẽ đối soát và xác nhận. {trackingLink}</>);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    </>
  );
}
