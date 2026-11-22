"use client";

import { CheckCircle2, ClipboardList, Clock, RotateCcw, FileText } from "lucide-react";
import { HeroChip, PageHero } from "@/components/layout/page-hero";
import { useMemo, useState } from "react";
import type { Customer, IntakeSource, OrderFile, PrintConfig } from "../dto";
import { formatVnd } from "@/lib/format";
import { openPrintableQuote } from "@/lib/print-quote";
import { computeQuote, customers, sampleFiles } from "../services";
import { ConfigSection } from "./config-section";
import { CustomerSection } from "./customer-section";
import { FileSection } from "./file-section";
import { QuoteSummary } from "./quote-summary";

const initial = () => ({
  source: "counter" as IntakeSource,
  customer: customers[0] as Customer | null,
  files: sampleFiles,
  selectedId: sampleFiles[1].id as string | null,
  deposit: 0,
  usePoints: false,
  note: "",
});

export function OrderIntake() {
  const [state, setState] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const { source, customer, files, selectedId, deposit, note, usePoints } = state;

  const patch = (p: Partial<ReturnType<typeof initial>>) =>
    setState((s) => ({ ...s, ...p }));

  const quote = useMemo(
    () => computeQuote(files, { points: customer?.points ?? 0, usePoints }),
    [files, customer, usePoints],
  );
  const selected = files.find((f) => f.id === selectedId) ?? null;
  const canSubmit = !!customer && files.length > 0;

  const updateFiles = (next: OrderFile[]) => {
    const stillSelected = next.some((f) => f.id === selectedId);
    patch({
      files: next,
      selectedId: stillSelected ? selectedId : (next[0]?.id ?? null),
    });
  };

  const updateConfig = (config: PrintConfig) =>
    patch({
      files: files.map((f) => (f.id === selectedId ? { ...f, config } : f)),
    });

  return (
    <>
      <PageHero
        icon={ClipboardList}
        eyebrow="Tiếp nhận • BM1 / BM2 / BM3"
        title="Tiếp nhận & Lập đơn in"
        description="Nhận khách, tải tệp, chọn quy cách và xác nhận báo giá ngay tại quầy."
        actions={
          <button
            type="button"
            onClick={() => {
              setState(initial());
              setMessage(null);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-card px-4 py-2.5 text-sm font-medium shadow-sm ring-1 ring-foreground/8 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <RotateCcw className="size-4" />
            Làm mới đơn
          </button>
        }
      >
        <HeroChip icon={FileText}>Phiếu tạm DH-250524-009</HeroChip>
        <HeroChip icon={Clock}>Ca sáng 08:30 • Nhân viên Nguyễn Minh Tuấn</HeroChip>
      </PageHero>

      {message && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg bg-emerald-100 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          <CheckCircle2 className="size-5" />
          {message}
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <CustomerSection
            source={source}
            onSourceChange={(s) => patch({ source: s })}
            customer={customer}
            onCustomerChange={(c) => patch({ customer: c })}
          />
          <FileSection
            files={files}
            selectedId={selectedId}
            onSelect={(id) => patch({ selectedId: id })}
            onChange={updateFiles}
          />
          <ConfigSection file={selected} onChange={updateConfig} />
        </div>
        <QuoteSummary
          quote={quote}
          customer={customer}
          deposit={Math.min(deposit, quote.total)}
          onDepositChange={(v) => patch({ deposit: v })}
          usePoints={usePoints}
          onUsePoints={(v) => patch({ usePoints: v })}
          note={note}
          onNoteChange={(v) => patch({ note: v })}
          canSubmit={canSubmit}
          onExport={() => {
            const ok = openPrintableQuote({
              title: "Báo giá dịch vụ in ấn",
              code: "DH-250524-009",
              customer: customer?.name,
              lines: quote.lines.flatMap((l) => [
                { title: l.title, detail: l.detail, amount: formatVnd(l.amount) },
                ...l.finishing.map((f) => ({ title: f.label, detail: f.detail, amount: formatVnd(f.amount) })),
              ]),
              summary: [
                ["Tạm tính", formatVnd(quote.subtotal)],
                ...(quote.pointsUsed > 0
                  ? [[`Dùng ${quote.pointsUsed.toLocaleString("vi-VN")} điểm tích lũy`, `-${formatVnd(quote.pointsDiscount)}`] as [string, string]]
                  : []),
                ["Đã thu trước", formatVnd(Math.min(deposit, quote.total))],
              ],
              total: { label: "Tổng thanh toán (đã gồm VAT)", value: formatVnd(quote.total) },
              footer: note || undefined,
            });
            setMessage(
              ok
                ? "Đã mở báo giá ở tab mới – chọn “Lưu thành PDF” trong hộp thoại in."
                : "Trình duyệt đã chặn cửa sổ mới. Hãy cho phép cửa sổ bật lên rồi thử lại.",
            );
          }}
          onSubmit={() => {
            setMessage(
              `Đã tạo đơn cho ${customer?.name} và đẩy vào hàng đợi in (dữ liệu mẫu, chưa ghi vào hệ thống).`,
            );
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      </div>
    </>
  );
}
