"use client";

import { AlertTriangle, CheckCircle2, Eye, FilePlus2, FileText, FileType2, Layers, Loader2, Trash2, UploadCloud, X } from "lucide-react";
import { useRef, useState } from "react";
import { isLive } from "@/lib/mock-config";
import { cn } from "@/lib/utils";
import type { OrderFile } from "../dto";
import { configLabel, countRange } from "../services";
import { IntakeSection } from "./intake-section";

/** Tệp mẫu không có nội dung thật nên chỉ dùng khi chạy dữ liệu mẫu */
const LIVE = isLive("orders");
const ACCEPT = ".pdf,.docx,.pptx,.jpg,.jpeg,.png";
const EXT = /\.(pdf|docx|pptx|jpe?g|png)$/i;
const MAX_BYTES = 50 * 1024 * 1024;

export interface AddFilesResult {
  addedCount: number;
  overflowCount: number;
}

const isRawImage = (f: OrderFile) => !!f.rawFile && /\.(jpe?g|png)$/i.test(f.rawFile.name);

export function FileSection({
  files,
  selectedId,
  onSelect,
  onAddFiles,
  onLoadSamples,
  onMergeImages,
  onPatchFile,
  onRemoveFile,
}: {
  files: OrderFile[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAddFiles: (validFiles: File[]) => AddFilesResult;
  onLoadSamples: () => AddFilesResult;
  onMergeImages: () => Promise<string | null>;
  onPatchFile: (id: string, patch: Partial<OrderFile>) => void;
  onRemoveFile: (id: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [merging, setMerging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Dùng chung cho cả kéo thả và chọn tệp; giữ các tệp hợp lệ còn chỗ và báo đủ lỗi phần bị loại
  const handleFiles = (list: FileList | null) => {
    if (!list?.length) return;
    const all = Array.from(list);
    const okType = all.filter((f) => EXT.test(f.name));
    const notEmpty = okType.filter((f) => f.size > 0);
    const okSize = notEmpty.filter((f) => f.size <= MAX_BYTES);
    const { overflowCount } = okSize.length ? onAddFiles(okSize) : { overflowCount: 0 };

    const problems: string[] = [];
    if (okType.length < all.length) {
      problems.push("Có tệp sai định dạng (chỉ hỗ trợ PDF, DOCX, PPTX, JPG, PNG)");
    }
    if (notEmpty.length < okType.length) {
      problems.push("Có tệp rỗng (0 byte), hãy chọn lại tệp");
    }
    if (okSize.length < notEmpty.length) {
      problems.push("Có tệp vượt quá 50MB");
    }
    if (overflowCount > 0) {
      problems.push("Mỗi đơn tối đa 10 tệp");
    }
    setError(problems.length ? `${problems.join(". ")}.` : null);
  };

  const handleLoadSamples = () => {
    const { addedCount, overflowCount } = onLoadSamples();
    if (overflowCount > 0) {
      setError(addedCount > 0 ? "Mỗi đơn tối đa 10 tệp. Một số tệp mẫu đã được bỏ qua." : "Mỗi đơn tối đa 10 tệp.");
      return;
    }
    setError(null);
  };

  const handleMerge = async () => {
    setMerging(true);
    setError(null);
    const err = await onMergeImages();
    if (err) setError(err);
    setMerging(false);
  };

  const imageCount = files.filter(isRawImage).length;
  const totalPages = files.reduce((s, f) => s + f.pages, 0);

  return (
    <IntakeSection
      step="02"
      title="Tải lên & Quản lý tệp tài liệu"
      subtitle="Hỗ trợ PDF, DOCX, PPTX, JPG, PNG • Tối đa 50MB mỗi tệp, 10 tệp mỗi đơn"
      aside={
        <span className="shrink-0 text-sm text-muted-foreground">
          Tổng: <b className="text-foreground">{files.length} tệp • {totalPages} trang</b>
        </span>
      }
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors",
          dragging ? "border-primary bg-primary/10" : "border-primary/20 bg-primary/5",
        )}
      >
        <span className="grid size-14 place-items-center rounded-xl bg-primary/10 text-primary">
          {merging ? <Loader2 className="size-7 animate-spin" /> : <UploadCloud className="size-7" />}
        </span>
        <p className="font-medium">
          Kéo thả tệp tài liệu vào đây hoặc{" "}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="text-primary underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            chọn từ máy tính
          </button>
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          {!LIVE && (
            <button
              type="button"
              onClick={handleLoadSamples}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-card px-3 py-1.5 text-xs font-semibold text-primary shadow-sm ring-1 ring-primary/20 transition-colors hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <FilePlus2 className="size-3.5" />
              Nạp tệp mẫu
            </button>
          )}
          {imageCount >= 2 && (
            <button
              type="button"
              disabled={merging}
              onClick={() => void handleMerge()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm transition-colors hover:opacity-90 disabled:opacity-50"
            >
              <Layers className="size-3.5" />
              Gộp {imageCount} ảnh thành 1 PDF
            </button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          aria-label="Chọn tệp tài liệu"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700 ring-1 ring-red-200"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 flex-1">{error}</span>
          <button
            type="button"
            aria-label="Đóng thông báo lỗi tệp"
            onClick={() => setError(null)}
            className="grid size-6 shrink-0 place-items-center rounded hover:bg-red-100"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <ul className="mt-4 space-y-3">
        {files.map((f) => {
          const selected = f.id === selectedId;
          const Icon = f.kind === "pdf" ? FileText : FileType2;
          const invalidRange = !!f.range?.trim() && f.filePages ? countRange(f.range, f.filePages) === null : false;
          return (
            <li
              key={f.id}
              className={cn(
                "flex flex-col gap-3 rounded-lg p-3 ring-2 transition-colors sm:flex-row sm:flex-wrap sm:items-center",
                selected ? "bg-primary/10 ring-primary/40" : "bg-primary/5 ring-transparent",
              )}
            >
              <button
                type="button"
                onClick={() => onSelect(f.id)}
                aria-pressed={selected}
                aria-label={`Cấu hình in cho ${f.name}`}
                className="flex w-full min-w-0 items-center gap-3 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-w-64 sm:flex-1"
              >
                <span
                  className={cn(
                    "grid size-11 shrink-0 place-items-center rounded-lg",
                    f.kind === "pdf" ? "bg-red-100 text-red-600" : "bg-primary/10 text-primary",
                  )}
                >
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{f.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {configLabel(f.config)} • {f.config.copies} bản
                    {f.filePages && f.pages !== f.filePages ? ` • ${f.pages}/${f.filePages} trang` : ` • ${f.pages} trang`}
                  </span>
                  {f.pageNote && (
                    <span className="mt-0.5 block text-xs text-amber-800">{f.pageNote}</span>
                  )}
                </span>
              </button>
              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  Số trang
                  <input
                    type="number"
                    min={1}
                    value={f.pages}
                    onChange={(e) =>
                      onPatchFile(f.id, { pages: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="h-9 w-16 rounded-md bg-card px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </label>
                {f.filePages && f.filePages > 1 && (
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    In trang
                    <input
                      value={f.range ?? ""}
                      placeholder="vd: 2-5, 8"
                      aria-invalid={invalidRange}
                      onChange={(e) => {
                        const range = e.target.value;
                        const n = range.trim() ? countRange(range, f.filePages) : f.filePages;
                        onPatchFile(f.id, { range, ...(n ? { pages: n } : {}) });
                      }}
                      className="h-9 w-24 rounded-md bg-card px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:ring-2 aria-invalid:ring-red-500"
                    />
                  </label>
                )}
                {f.counting ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                    <Loader2 className="size-3.5 animate-spin" />
                    Đang đếm trang...
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="size-3.5" />
                    Sẵn sàng in
                  </span>
                )}
                <div className="flex items-center gap-1">
                  {f.previewUrl && (
                    <a
                      href={f.previewUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Xem ${f.name}`}
                      className="grid size-9 place-items-center rounded-md hover:bg-primary/10"
                    >
                      <Eye className="size-4" />
                    </a>
                  )}
                  <button
                    type="button"
                    aria-label={`Xóa ${f.name}`}
                    onClick={() => onRemoveFile(f.id)}
                    className="grid size-9 place-items-center rounded-md text-red-600 hover:bg-red-100"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            </li>
          );
        })}
        {files.length === 0 && (
          <li className="py-4 text-center text-sm text-muted-foreground">
            {LIVE ? "Chưa có tệp nào. Tải tệp lên để cấu hình in." : 'Chưa có tệp nào. Tải tệp lên hoặc bấm "Nạp tệp mẫu" để cấu hình in.'}
          </li>
        )}
      </ul>
    </IntakeSection>
  );
}
