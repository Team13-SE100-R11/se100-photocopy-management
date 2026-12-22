"use client";

import { CheckCircle2, ClipboardList, RotateCcw } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMaterialMatches } from "@/modules/reports/components/use-materials";
import type { Customer, OrderFile, PrintConfig } from "../dto";
import { formatVnd } from "@/lib/format";
import { openPrintableQuote } from "@/lib/print-quote";
import { orderRepository } from "../repositories";
import { computeQuote, configLabel, defaultConfig, nowStamp } from "../services";
import { countPdfPages } from "../services/page-count";
import { ConfigSection } from "./config-section";
import { CustomerSection } from "./customer-section";
import { FileSection, type AddFilesResult } from "./file-section";
import { QuoteSummary } from "./quote-summary";

const MAX_FILES = 10;

const initial = () => ({
  customer: null as Customer | null,
  files: [] as OrderFile[],
  selectedId: null as string | null,
  deposit: 0,
  note: "",
  agreed: false,
});

const revokeBlob = (url?: string) => {
  if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
};

export function OrderIntake() {
  const [state, setState] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [sessionKey, setSessionKey] = useState(0);

  // Giữ danh sách tệp mới nhất & mã phiên đơn để nối các lượt chọn sát nhau và bỏ qua kết quả đếm trang của đơn đã làm mới
  const latestFilesRef = useRef<OrderFile[]>([]);
  const sessionRef = useRef(0);
  const fileSeqRef = useRef(0);
  const manualPageIdsRef = useRef<Set<string>>(new Set());

  const { customer, files, selectedId, deposit, note, agreed } = state;

  useEffect(() => {
    return () => {
      latestFilesRef.current.forEach((f) => revokeBlob(f.previewUrl));
    };
  }, []);

  const patch = (p: Partial<ReturnType<typeof initial>>) =>
    setState((s) => ({ ...s, ...p }));

  const commitFiles = (next: OrderFile[], preferredSelectedId?: string | null) => {
    latestFilesRef.current = next;
    setState((s) => {
      const stillSelected = next.some((f) => f.id === s.selectedId);
      const nextSelected =
        preferredSelectedId !== undefined
          ? preferredSelectedId
          : stillSelected
            ? s.selectedId
            : (next[0]?.id ?? null);
      return { ...s, files: next, selectedId: nextSelected };
    });
  };

  const resetOrder = (keepMessage = false) => {
    latestFilesRef.current.forEach((f) => revokeBlob(f.previewUrl));
    sessionRef.current += 1;
    latestFilesRef.current = [];
    manualPageIdsRef.current.clear();
    setState(initial());
    setSessionKey((k) => k + 1);
    if (!keepMessage) setMessage(null);
  };

  const handleAddFiles = (validFiles: File[]): AddFilesResult => {
    const current = latestFilesRef.current;
    const room = Math.max(0, MAX_FILES - current.length);
    const accepted = validFiles.slice(0, room);
    const overflowCount = validFiles.length - accepted.length;
    if (!accepted.length) return { addedCount: 0, overflowCount };

    const capturedSession = sessionRef.current;
    const added: OrderFile[] = accepted.map((f) => ({
      id: `f-${capturedSession}-${++fileSeqRef.current}`,
      name: f.name,
      sizeMb: Math.round((f.size / 1024 / 1024) * 10) / 10,
      pages: 1,
      nativeSize: "Chưa nhận diện",
      kind: /\.pdf$/i.test(f.name) ? "pdf" : "doc",
      previewUrl: URL.createObjectURL(f),
      config: { ...defaultConfig, finishing: [] },
    }));

    commitFiles([...current, ...added], added[0].id);

    accepted.forEach((f, idx) => {
      if (!/\.pdf$/i.test(f.name)) return;
      const targetId = added[idx].id;
      void countPdfPages(f).then((n) => {
        if (n === null) return;
        if (sessionRef.current !== capturedSession) return;
        if (manualPageIdsRef.current.has(targetId)) return;
        if (!latestFilesRef.current.some((x) => x.id === targetId)) return;
        commitFiles(
          latestFilesRef.current.map((x) => (x.id === targetId ? { ...x, pages: n } : x)),
        );
      });
    });

    return { addedCount: added.length, overflowCount };
  };

  const handleLoadSamples = (): AddFilesResult => {
    const samples = orderRepository.listSampleFiles();
    const current = latestFilesRef.current;
    const room = Math.max(0, MAX_FILES - current.length);
    const accepted = samples.slice(0, room);
    const overflowCount = samples.length - accepted.length;
    if (!accepted.length) return { addedCount: 0, overflowCount };

    const capturedSession = sessionRef.current;
    const added: OrderFile[] = accepted.map((s) => ({
      ...s,
      id: `sample-${capturedSession}-${++fileSeqRef.current}`,
      config: { ...s.config, finishing: [...s.config.finishing] },
    }));
    commitFiles([...current, ...added], added[0].id);
    return { addedCount: added.length, overflowCount };
  };

  const handlePatchFile = (id: string, p: Partial<OrderFile>) => {
    if (p.pages !== undefined) manualPageIdsRef.current.add(id);
    commitFiles(latestFilesRef.current.map((f) => (f.id === id ? { ...f, ...p } : f)));
  };

  const handleRemoveFile = (id: string) => {
    const f = latestFilesRef.current.find((x) => x.id === id);
    revokeBlob(f?.previewUrl);
    manualPageIdsRef.current.delete(id);
    commitFiles(latestFilesRef.current.filter((x) => x.id !== id));
  };

  const updateConfig = (config: PrintConfig) => {
    if (!selectedId) return;
    commitFiles(latestFilesRef.current.map((f) => (f.id === selectedId ? { ...f, config } : f)));
  };

  const quote = useMemo(
    () => computeQuote(files, { points: customer?.points ?? 0, usePoints: false }),
    [files, customer],
  );
  const selected = files.find((f) => f.id === selectedId) ?? null;
  const { matches: found, checking } = useMaterialMatches(files.map((f) => f.name));
  const matches = files.map((f, i) => ({ file: f, material: found[i] }));
  const forbidden = matches.find((m) => m.material?.restriction === "forbidden");
  const needReview = matches.some((m) => m.material && m.material.restriction !== "forbidden");
  const canSubmit = !!customer && files.length > 0 && agreed && !checking && !forbidden;
  // Dùng cùng một số tiền thu trước (giới hạn từ 0 đến tổng đơn) cho tóm tắt, báo giá và lưu đơn
  const paidDeposit = Math.max(0, Math.min(deposit, quote.total));

  return (
    <>
      <PageHero
        icon={ClipboardList}
        eyebrow="Tiếp nhận"
        title="Tiếp nhận & Lập đơn in"
        actions={
          <button
            type="button"
            onClick={() => resetOrder(false)}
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
          <CheckCircle2 className="size-5 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <CustomerSection
            customer={customer}
            onCustomerChange={(c) => patch({ customer: c })}
          />
          <FileSection
            key={sessionKey}
            files={files}
            selectedId={selectedId}
            onSelect={(id) => patch({ selectedId: id })}
            onAddFiles={handleAddFiles}
            onLoadSamples={handleLoadSamples}
            onPatchFile={handlePatchFile}
            onRemoveFile={handleRemoveFile}
          />
          <ConfigSection
            file={selected}
            others={files.length - 1}
            onChange={updateConfig}
            onCopyToAll={() =>
              selected &&
              commitFiles(
                latestFilesRef.current.map((f) => ({
                  ...f,
                  config: { ...selected.config, finishing: [...selected.config.finishing] },
                })),
              )
            }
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
          hasCustomer={!!customer}
          deposit={paidDeposit}
          onDepositChange={(v) => patch({ deposit: Math.max(0, v) })}
          note={note}
          onNoteChange={(v) => patch({ note: v })}
          canSubmit={canSubmit}
          onExport={() => {
            const ok = openPrintableQuote({
              title: "Báo giá dịch vụ in ấn",
              code: "Báo giá tạm",
              customer: customer?.name,
              lines: quote.lines.flatMap((l) => [
                { title: l.title, detail: l.detail, amount: formatVnd(l.amount) },
                ...l.finishing.map((f) => ({ title: f.label, detail: f.detail, amount: formatVnd(f.amount) })),
              ]),
              summary: [
                ["Tạm tính", formatVnd(quote.subtotal)],
                ["Đã thu trước", formatVnd(paidDeposit)],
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
            const finishingCatalog = orderRepository.listFinishings();
            orderRepository.save({
              code,
              source: "counter",
              ownerId: customer?.id ?? "guest",
              phone: customer?.phone,
              customer: customer?.name,
              title: files.map((f) => f.name.replace(/\.[^.]+$/, "")).join(", "),
              quantityLabel: `${files.reduce((s, f) => s + f.pages * f.config.copies, 0)} trang`,
              paperLabel: [...new Set(files.map((f) => `${f.config.size} ${f.config.sides === 2 ? "2 mặt" : "1 mặt"}`))].join(", "),
              finishing: files.flatMap((f) =>
                f.config.finishing.map((id) => finishingCatalog.find((x) => x.id === id)?.label ?? id),
              ),
              items: matches.map(({ file: f, material }, i) => ({
                name: f.name,
                pages: f.pages,
                copies: f.config.copies,
                size: f.config.size,
                color: f.config.color === "color",
                spec: configLabel(f.config),
                finishing: f.config.finishing.map((id) => finishingCatalog.find((x) => x.id === id)?.label ?? id),
                amount: quote.lines[i] ? quote.lines[i].amount + quote.lines[i].finishing.reduce((s, x) => s + x.amount, 0) : undefined,
                restricted: material?.title,
              })),
              copyrightAgreedAt: t,
              ...(needReview ? { copyright: "review" as const } : {}),
              total: quote.total,
              ...(paidDeposit > 0
                ? { deposit: paidDeposit, depositState: "confirmed" as const, depositAt: t }
                : {}),
              step: 2,
              eta: `Hôm nay lúc ${p2(Math.min(18, n.getHours() + 2))}:00`,
              receive: "Nhận tại quầy Chi nhánh Trung tâm",
              times: [t, t, t],
            });
            resetOrder(true);
            setMessage(
              needReview
                ? `Đã tạo đơn ${code} cho ${customer?.name}${paidDeposit > 0 ? ` (đã thu trước ${formatVnd(paidDeposit)})` : ""}. Đơn chờ kiểm tra bản quyền trước khi in.`
                : paidDeposit > 0
                  ? `Đã tạo đơn ${code} cho ${customer?.name} (đã thu trước ${formatVnd(paidDeposit)}), đơn đã vào hàng đợi in.`
                  : `Đã tạo đơn ${code} cho ${customer?.name}, đơn đã vào hàng đợi in.`,
            );
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      </div>
    </>
  );
}
