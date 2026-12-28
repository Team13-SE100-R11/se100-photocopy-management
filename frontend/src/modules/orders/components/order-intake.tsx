"use client";

import { CheckCircle2, ClipboardList, RotateCcw } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMaterialMatches } from "@/modules/reports/components/use-materials";
import type { Customer, OrderFile, PrintConfig } from "../dto";
import type { DeliverySlot } from "../dto/portal";
import { formatVnd } from "@/lib/format";
import { isLive } from "@/lib/mock-config";
import { openPrintableQuote } from "@/lib/print-quote";
import type { PriceConfig } from "@/modules/pricing/services/price-engine";
import { PAPER_GSM } from "@/modules/pricing/services/price-engine";
import { orderRepository } from "../repositories";
import {
  buildPickupDueAt,
  computeQuote,
  configLabel,
  countFilePages,
  countRange,
  defaultConfig,
  formatPickupEta,
  resolvePickupDate,
  mergeImagesToPdf,
  nowStamp,
} from "../services";
import { uploadPrintFile } from "../services/upload-client";
import { ConfigSection } from "./config-section";
import { CustomerSection } from "./customer-section";
import { FileSection, type AddFilesResult } from "./file-section";
import { PICKUP_TIMES, timeValue } from "./portal/delivery-section";
import { QuoteSummary } from "./quote-summary";

const MAX_FILES = 10;
const isImageName = (name: string) => /\.(jpe?g|png)$/i.test(name);
const readHour = () => {
  const d = new Date();
  return d.getHours() + Math.floor(d.getMinutes() / 15) / 4;
};

const initial = () => ({
  customer: null as Customer | null,
  files: [] as OrderFile[],
  selectedId: null as string | null,
  deposit: 0,
  pickupSlot: "today" as DeliverySlot,
  pickedDate: null as string | null,
  pickupTime: "16:00",
  note: "",
  agreed: false,
});

const revokeBlob = (url?: string) => {
  if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
};

export function OrderIntake({ prices }: { prices: PriceConfig }) {
  const [state, setState] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sessionKey, setSessionKey] = useState(0);
  const [nowHour, setNowHour] = useState(0);

  // Giữ danh sách tệp mới nhất & mã phiên đơn để nối các lượt chọn sát nhau và bỏ qua kết quả đếm/gộp của đơn đã làm mới
  const latestFilesRef = useRef<OrderFile[]>([]);
  const sessionRef = useRef(0);
  const fileSeqRef = useRef(0);
  const manualPageIdsRef = useRef<Set<string>>(new Set());

  const { customer, files, selectedId, deposit, pickupSlot, pickedDate, pickupTime, note, agreed } = state;

  useEffect(() => {
    const tick = () => setNowHour(readHour());
    const t = setTimeout(tick, 0);
    const i = setInterval(tick, 60_000);
    return () => {
      clearTimeout(t);
      clearInterval(i);
    };
  }, []);

  useEffect(() => {
    return () => {
      latestFilesRef.current.forEach((f) => revokeBlob(f.previewUrl));
    };
  }, []);

  const todayFull = PICKUP_TIMES.every((t) => timeValue(t) < nowHour + 1);
  const effectiveSlot: DeliverySlot = todayFull ? "later" : pickupSlot;
  const { date: pickupDate, min: minDate, max: maxDate } = resolvePickupDate(effectiveSlot, pickedDate);
  const pastTimes = effectiveSlot === "today" ? PICKUP_TIMES.filter((t) => timeValue(t) < nowHour + 1) : [];
  const effectiveTime = pastTimes.includes(pickupTime)
    ? (PICKUP_TIMES.find((t) => !pastTimes.includes(t)) ?? pickupTime)
    : pickupTime;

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
    const imgs = accepted.filter((f) => isImageName(f.name));
    const singleFiles = imgs.length > 1 ? accepted.filter((f) => !imgs.includes(f)) : accepted;

    const added: OrderFile[] = singleFiles.map((f) => {
      const isImg = isImageName(f.name);
      return {
        id: `f-${capturedSession}-${++fileSeqRef.current}`,
        name: f.name,
        sizeMb: Math.round((f.size / 1024 / 1024) * 10) / 10,
        pages: 1,
        ...(isImg ? { filePages: 1 } : {}),
        counting: !isImg,
        nativeSize: "Chưa nhận diện",
        kind: /\.pdf$/i.test(f.name) ? "pdf" : "doc",
        previewUrl: URL.createObjectURL(f),
        rawFile: f,
        config: { ...defaultConfig, finishing: [] },
      };
    });

    // Giữ chỗ trước cho tệp PDF gộp từ nhiều ảnh để khóa đúng giới hạn 10 tệp ngay lập tức (#174)
    let mergedPlaceholderId: string | null = null;
    if (imgs.length > 1) {
      mergedPlaceholderId = `merged-${capturedSession}-${++fileSeqRef.current}`;
      added.unshift({
        id: mergedPlaceholderId,
        name: `Anh_chup_${imgs.length}_trang.pdf`,
        sizeMb: Math.round((imgs.reduce((n, f) => n + f.size, 0) / 1024 / 1024) * 10) / 10,
        pages: imgs.length,
        filePages: imgs.length,
        counting: true,
        pageNote: `Đang gộp ${imgs.length} ảnh thành 1 tệp PDF...`,
        nativeSize: "Chưa nhận diện",
        kind: "pdf",
        config: { ...defaultConfig, finishing: [] },
      });
    }

    commitFiles([...current, ...added], added[0].id);

    // Gộp nhiều ảnh thành 1 tệp PDF thật bất đồng bộ (bỏ qua nếu đơn đã làm mới)
    if (imgs.length > 1 && mergedPlaceholderId) {
      const targetId = mergedPlaceholderId;
      void mergeImagesToPdf(imgs, `Anh_chup_${imgs.length}_trang.pdf`)
        .then((mergedPdf) => {
          if (sessionRef.current !== capturedSession) return;
          if (!latestFilesRef.current.some((x) => x.id === targetId)) return;
          const url = URL.createObjectURL(mergedPdf);
          commitFiles(
            latestFilesRef.current.map((x) =>
              x.id === targetId
                ? {
                    ...x,
                    name: mergedPdf.name,
                    sizeMb: Math.round((mergedPdf.size / 1024 / 1024) * 10) / 10,
                    counting: false,
                    pageNote: `Đã gộp ${imgs.length} ảnh thành 1 tài liệu PDF`,
                    previewUrl: url,
                    rawFile: mergedPdf,
                  }
                : x,
            ),
          );
        })
        .catch((e) => {
          if (sessionRef.current !== capturedSession) return;
          const errMsg = e instanceof Error ? e.message : "Không thể gộp ảnh thành PDF.";
          commitFiles(
            latestFilesRef.current.map((x) =>
              x.id === targetId ? { ...x, counting: false, pageNote: errMsg } : x,
            ),
          );
        });
    }

    // Đếm số trang tự động cho PDF (kể cả nén), DOCX, PPTX (#67)
    singleFiles.forEach((f) => {
      if (isImageName(f.name)) return;
      const target = added.find((a) => a.rawFile === f);
      if (!target) return;
      const targetId = target.id;
      void countFilePages(f).then((res) => {
        if (sessionRef.current !== capturedSession) return;
        if (!latestFilesRef.current.some((x) => x.id === targetId)) return;
        const edited = manualPageIdsRef.current.has(targetId);
        commitFiles(
          latestFilesRef.current.map((x) =>
            x.id === targetId
              ? {
                  ...x,
                  counting: false,
                  ...(res.pages && !edited ? { pages: res.pages, filePages: res.pages } : {}),
                  ...(res.note ? { pageNote: res.note } : {}),
                }
              : x,
          ),
        );
      });
    });

    return { addedCount: added.length, overflowCount };
  };

  const handleMergeImages = async (): Promise<string | null> => {
    const imgs = latestFilesRef.current.filter((f) => f.rawFile && isImageName(f.rawFile.name));
    if (imgs.length < 2) return null;
    const capturedSession = sessionRef.current;
    try {
      const mergedPdf = await mergeImagesToPdf(
        imgs.map((x) => x.rawFile!),
        `Anh_chup_${imgs.length}_trang.pdf`,
      );
      if (sessionRef.current !== capturedSession) return null;
      const mergedIds = new Set(imgs.map((x) => x.id));
      imgs.forEach((x) => {
        revokeBlob(x.previewUrl);
        manualPageIdsRef.current.delete(x.id);
      });
      const mergedItem: OrderFile = {
        id: `merged-${capturedSession}-${++fileSeqRef.current}`,
        name: mergedPdf.name,
        sizeMb: Math.round((mergedPdf.size / 1024 / 1024) * 10) / 10,
        pages: imgs.length,
        filePages: imgs.length,
        pageNote: `Đã gộp ${imgs.length} ảnh thành 1 tài liệu PDF`,
        nativeSize: "Chưa nhận diện",
        kind: "pdf",
        previewUrl: URL.createObjectURL(mergedPdf),
        rawFile: mergedPdf,
        config: { ...imgs[0].config, finishing: [...imgs[0].config.finishing] },
      };
      commitFiles(
        [mergedItem, ...latestFilesRef.current.filter((x) => !mergedIds.has(x.id))],
        mergedItem.id,
      );
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Không thể gộp ảnh thành PDF.";
    }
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
      filePages: s.pages,
      config: { ...s.config, finishing: [...s.config.finishing] },
    }));
    commitFiles([...current, ...added], added[0].id);
    return { addedCount: added.length, overflowCount };
  };

  const handlePatchFile = (id: string, p: Partial<OrderFile>) => {
    const typed = p.pages !== undefined && p.range === undefined;
    if (typed) manualPageIdsRef.current.add(id);
    commitFiles(latestFilesRef.current.map((f) => (f.id === id ? { ...f, ...p, ...(typed ? { pagesEntered: true } : {}) } : f)));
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
    () => computeQuote(files, { points: customer?.points ?? 0, usePoints: false }, prices),
    [files, customer, prices],
  );
  const selected = files.find((f) => f.id === selectedId) ?? null;
  const { matches: found, checking } = useMaterialMatches(files.map((f) => f.name));
  const matches = files.map((f, i) => ({ file: f, material: found[i] }));
  const forbidden = matches.find((m) => m.material?.restriction === "forbidden");
  const needReview = matches.some((m) => m.material && m.material.restriction !== "forbidden");
  // Tệp không đọc được số trang thì nhân viên phải tự nhập, không mặc định 1 trang
  const uncounted = files.find((f) => f.rawFile && !f.counting && !f.filePages && !f.pagesEntered);
  const counting = files.some((f) => f.counting);
  const canSubmit = !uncounted && !counting && !!customer && files.length > 0 && agreed && !checking && !forbidden && !submitting;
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

      {errorMsg && (
        <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {errorMsg}
        </div>
      )}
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
            onMergeImages={handleMergeImages}
            onPatchFile={handlePatchFile}
            onRemoveFile={handleRemoveFile}
          />
          <ConfigSection
            prices={prices}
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
            {uncounted && <p role="alert" className="text-sm font-medium text-amber-800">Không tự đếm được số trang của “{uncounted.name}”. Hãy nhập số trang ở bước 02.</p>}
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
          pickupSlot={effectiveSlot}
          onPickupSlotChange={(s) => patch({ pickupSlot: s })}
          pickupDate={pickedDate ?? pickupDate}
          minDate={minDate}
          maxDate={maxDate}
          onPickupDateChange={(d) => patch({ pickedDate: d })}
          onPickupDateBlur={() => { if (pickedDate !== pickupDate) patch({ pickedDate: null }); }}
          pickupTime={effectiveTime}
          onPickupTimeChange={(t) => patch({ pickupTime: t })}
          disabledTimes={pastTimes}
          todayClosed={todayFull}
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
          onSubmit={async () => {
            setErrorMsg(null);
            const n = new Date();
            const t = nowStamp(n);
            const dueAt = buildPickupDueAt(pickupDate, effectiveTime);
            const finishingCatalog = orderRepository.listFinishings();

            if (isLive("orders")) {
              if (!customer) return;
              setSubmitting(true);
              try {
                const payloadFiles = [];
                for (let i = 0; i < files.length; i++) {
                  const f = files[i];
                  const validRange =
                    f.range?.trim() && countRange(f.range, f.filePages) !== null ? f.range.trim() : "all";
                  const finLabels = f.config.finishing.map(
                    (id) => finishingCatalog.find((x) => x.id === id)?.label ?? id,
                  );
                  const lineTotal = quote.lines[i]
                    ? quote.lines[i].amount + quote.lines[i].finishing.reduce((s, x) => s + x.amount, 0)
                    : 0;
                  if (!f.rawFile) {
                    throw new Error(
                      `Tệp "${f.name}" là tệp mẫu không có nội dung thật. Khi nối Supabase, vui lòng chọn tệp thật từ máy tính.`,
                    );
                  }
                  const uploaded = await uploadPrintFile(f.rawFile, i);
                  payloadFiles.push({
                    sourceType: "storage",
                    originalName: f.name,
                    mimeType: f.rawFile.type || undefined,
                    fileSizeBytes: f.rawFile.size,
                    storageBucket: uploaded.bucket,
                    storagePath: uploaded.path,
                    pageCount: f.filePages ?? f.pages,
                    pageCountSource: manualPageIdsRef.current.has(f.id) ? "manual_staff" : "auto",
                    config: {
                      paperSize: f.config.size === "Decal" ? "custom" : f.config.size,
                      printSide: f.config.sides === 1 ? "single" : "double",
                      colorMode: f.config.color,
                      paperType:
                        f.config.size === "Decal"
                          ? "decal"
                          : f.config.paperId === "plain70"
                            ? "normal"
                            : "thick",
                      paperGsm:
                        f.config.size === "Decal"
                          ? 70
                          : PAPER_GSM[orderRepository.listPapers().find((p) => p.id === f.config.paperId)?.priceKey ?? "ford80"],
                      pageRange: validRange,
                      selectedPageCount: f.pages,
                      copies: f.config.copies,
                      bindingType: f.config.finishing.includes("glue")
                        ? "thermal"
                        : f.config.finishing.includes("spiral")
                          ? "spiral"
                          : "none",
                      coverType: f.config.finishing.includes("laminate") ? "laminated" : "none",
                      finishingOptions: { ids: f.config.finishing, labels: finLabels },
                      unitPrice: Math.round(lineTotal / Math.max(1, f.pages * f.config.copies)),
                      lineTotal,
                    },
                  });
                }

                const res = await fetch("/api/orders", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({
                    channel: "counter",
                    customerName: customer.name,
                    phone: customer.phone,
                    email: customer.email || undefined,
                    note: note || undefined,
                    dueAt,
                    totalAmount: quote.total,
                    depositAmount: paidDeposit,
                    copyrightAgreed: agreed,
                    files: payloadFiles,
                  }),
                });
                const body = (await res.json().catch(() => null)) as {
                  order?: { order_code: string };
                  warning?: string;
                  error?: string;
                } | null;
                if (!res.ok || !body?.order?.order_code) {
                  throw new Error(body?.error ?? "Không tạo được đơn hàng.");
                }
                const serverCode = body.order.order_code;
                resetOrder(true);
                if (body.warning) setErrorMsg(`${serverCode}: ${body.warning}`);
                setMessage(
                  paidDeposit > 0 && !body.warning
                    ? `Đã tạo đơn ${serverCode} cho ${customer.name} (đã thu trước ${formatVnd(paidDeposit)}), đơn đã vào hàng đợi in.`
                    : `Đã tạo đơn ${serverCode} cho ${customer.name}, đơn đã vào hàng đợi in.`,
                );
                window.scrollTo({ top: 0, behavior: "smooth" });
              } catch (e) {
                setErrorMsg(e instanceof Error ? e.message : "Không tạo được đơn hàng.");
                window.scrollTo({ top: 0, behavior: "smooth" });
              } finally {
                setSubmitting(false);
              }
              return;
            }

            const p2 = (x: number) => String(x).padStart(2, "0");
            const code = `DH-${p2(n.getFullYear() % 100)}${p2(n.getMonth() + 1)}${p2(n.getDate())}-${String(n.getTime() % 1000).padStart(3, "0")}`;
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
                range: f.range?.trim() && countRange(f.range, f.filePages) !== null ? f.range.trim() : undefined,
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
              eta: formatPickupEta(pickupDate, effectiveTime),
              dueAt,
              pickupDate,
              pickupTime: effectiveTime,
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
