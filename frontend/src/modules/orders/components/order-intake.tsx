"use client";

import { CheckCircle2, ClipboardList, Clock, RotateCcw, FileText } from "lucide-react";
import { HeroChip, PageHero } from "@/components/layout/page-hero";
import { useMemo, useState, useSyncExternalStore } from "react";
import { getMaterials, getServerMaterials, matchMaterial, subscribeMaterials } from "@/modules/reports/services/copyright";
import type { Customer, IntakeSource, OrderFile, PrintConfig } from "../dto";
import { formatVnd } from "@/lib/format";
import { openPrintableQuote } from "@/lib/print-quote";
import { computeQuote, configLabel, finishings, nowStamp, saveOrder } from "../services";
import { ConfigSection } from "./config-section";
import { CustomerSection } from "./customer-section";
import { FileSection } from "./file-section";
import { QuoteSummary } from "./quote-summary";

const initial = () => ({
  source: "counter" as IntakeSource,
  customer: null as Customer | null,
  files: [] as OrderFile[],
  selectedId: null as string | null,
  deposit: 0,
  usePoints: false,
  note: "",
  agreed: false,
});

export function OrderIntake() {
  const [state, setState] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const { source, customer, files, selectedId, deposit, note, usePoints, agreed } = state;

  const patch = (p: Partial<ReturnType<typeof initial>>) =>
    setState((s) => ({ ...s, ...p }));

  const quote = useMemo(
    () => computeQuote(files, { points: customer?.points ?? 0, usePoints }),
    [files, customer, usePoints],
  );
  const selected = files.find((f) => f.id === selectedId) ?? null;
  const materials = useSyncExternalStore(subscribeMaterials, getMaterials, getServerMaterials);
  const matches = files.map((f) => ({ file: f, material: matchMaterial(f.name, materials) }));
  const forbidden = matches.find((m) => m.material?.restriction === "forbidden");
  const needReview = matches.some((m) => m.material && m.material.restriction !== "forbidden");
  const canSubmit = !!customer && files.length > 0 && agreed && !forbidden;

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
        eyebrow="Tiếp nhận"
        title="Tiếp nhận & Lập đơn in"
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
          <ConfigSection
            file={selected}
            others={files.length - 1}
            onChange={updateConfig}
            onCopyToAll={() => selected && patch({ files: files.map((f) => ({ ...f, config: { ...selected.config, finishing: [...selected.config.finishing] } })) })}
          />
          <section className="space-y-3 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
            {forbidden && <p role="alert" className="text-sm font-medium text-red-700">“{forbidden.file.name}” thuộc danh mục cấm sao chép. Xóa tệp này để tiếp tục.</p>}
            {needReview && <p className="text-sm font-medium text-amber-800">Đơn có tài liệu cần kiểm tra bản quyền, tạo xong sẽ chuyển sang mục Bản quyền.</p>}
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" checked={agreed} onChange={(e) => patch({ agreed: e.target.checked })} className="size-4 accent-[var(--primary)]" />
              Khách đã cam kết bản quyền
            </label>
          </section>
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
              total: { label: "Tổng tiền", value: formatVnd(quote.total) },
              footer: note || undefined,
            });
            setMessage(
              ok
                ? "Đã mở báo giá ở tab mới – chọn “Lưu thành PDF” trong hộp thoại in."
                : "Trình duyệt đã chặn cửa sổ mới. Hãy cho phép cửa sổ bật lên rồi thử lại.",
            );
          }}
          onSubmit={() => {
            const n = new Date();
            const p2 = (x: number) => String(x).padStart(2, "0");
            const code = `DH-${p2(n.getFullYear() % 100)}${p2(n.getMonth() + 1)}${p2(n.getDate())}-${String(n.getTime() % 1000).padStart(3, "0")}`;
            const t = nowStamp();
            saveOrder({
              code,
              source: "counter",
              ownerId: customer?.id ?? "guest",
              phone: customer?.phone,
              customer: customer?.name,
              title: files.map((f) => f.name.replace(/\.[^.]+$/, "")).join(", "),
              quantityLabel: `${files.reduce((s, f) => s + f.pages * f.config.copies, 0)} trang`,
              paperLabel: [...new Set(files.map((f) => `${f.config.size} ${f.config.sides === 2 ? "2 mặt" : "1 mặt"}`))].join(", "),
              finishing: files.flatMap((f) => f.config.finishing.map((id) => finishings.find((x) => x.id === id)?.label ?? id)),
              items: matches.map(({ file: f, material }, i) => ({
                name: f.name,
                pages: f.pages,
                copies: f.config.copies,
                size: f.config.size,
                color: f.config.color === "color",
                spec: configLabel(f.config),
                finishing: f.config.finishing.map((id) => finishings.find((x) => x.id === id)?.label ?? id),
                amount: quote.lines[i] ? quote.lines[i].amount + quote.lines[i].finishing.reduce((s, x) => s + x.amount, 0) : undefined,
                restricted: material?.title,
              })),
              copyrightAgreedAt: t,
              ...(needReview ? { copyright: "review" as const } : {}),
              total: quote.total,
              step: 2,
              eta: `Hôm nay lúc ${p2(Math.min(18, n.getHours() + 2))}:00`,
              receive: "Nhận tại quầy Chi nhánh Trung tâm",
              times: [t, t, t],
            });
            setState(initial());
            setMessage(needReview ? `Đã tạo đơn ${code} cho ${customer?.name}. Đơn chờ kiểm tra bản quyền trước khi in.` : `Đã tạo đơn ${code} cho ${customer?.name}, đơn đã vào hàng đợi in.`);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      </div>
    </>
  );
}
