"use client";

import { countPdfPages } from "../services/page-count";
import { CheckCircle2, Eye, FileText, FileType2, Trash2, UploadCloud } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { OrderFile } from "../dto";
import { configLabel, defaultConfig } from "../services";
import { IntakeSection } from "./intake-section";

const ACCEPT = ".pdf,.docx,.pptx,.jpg,.jpeg,.png";

export function FileSection({
  files,
  selectedId,
  onSelect,
  onChange,
}: {
  files: OrderFile[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onChange: (files: OrderFile[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    // QĐ2: định dạng được hỗ trợ, tối đa 50MB mỗi tệp và 10 tệp mỗi đơn
    const valid = Array.from(list)
      .filter((f) => /\.(pdf|docx|pptx|jpe?g|png)$/i.test(f.name) && f.size <= 50 * 1024 * 1024)
      .slice(0, Math.max(0, 10 - files.length));
    if (!valid.length) return;
    // PDF đếm số trang ngay trên trình duyệt; tệp khác nhân viên nhập tay
    const counts = await Promise.all(valid.map((f) => (/\.pdf$/i.test(f.name) ? countPdfPages(f) : Promise.resolve(null))));
    const added: OrderFile[] = valid.map((f, i) => ({
      id: `${Date.now()}-${f.name}`,
      name: f.name,
      sizeMb: Math.round((f.size / 1024 / 1024) * 10) / 10,
      pages: counts[i] ?? 1,
      nativeSize: "Chưa nhận diện",
      kind: /\.pdf$/i.test(f.name) ? "pdf" : "doc",
      previewUrl: URL.createObjectURL(f),
      config: { ...defaultConfig },
    }));
    onChange([...files, ...added]);
    onSelect(added[0].id);
  };

  const patch = (id: string, p: Partial<OrderFile>) =>
    onChange(files.map((f) => (f.id === id ? { ...f, ...p } : f)));

  const remove = (id: string) => {
    const f = files.find((x) => x.id === id);
    if (f?.previewUrl) URL.revokeObjectURL(f.previewUrl);
    onChange(files.filter((x) => x.id !== id));
  };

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
          addFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
          dragging ? "border-primary bg-primary/10" : "border-primary/20 bg-primary/5",
        )}
      >
        <span className="grid size-14 place-items-center rounded-xl bg-primary/10 text-primary">
          <UploadCloud className="size-7" />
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
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          aria-label="Chọn tệp tài liệu"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <ul className="mt-4 space-y-3">
        {files.map((f) => {
          const selected = f.id === selectedId;
          const Icon = f.kind === "pdf" ? FileText : FileType2;
          return (
            <li
              key={f.id}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-lg p-3 ring-2 transition-colors",
                selected ? "bg-primary/10 ring-primary/40" : "bg-primary/5 ring-transparent",
              )}
            >
              <button
                type="button"
                onClick={() => onSelect(f.id)}
                aria-pressed={selected}
                aria-label={`Cấu hình in cho ${f.name}`}
                className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span
                  className={cn(
                    "grid size-11 shrink-0 place-items-center rounded-lg",
                    f.kind === "pdf" ? "bg-red-100 text-red-600" : "bg-primary/10 text-primary",
                  )}
                >
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{f.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {configLabel(f.config)} • {f.config.copies} bản
                  </span>
                </span>
              </button>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                Số trang
                <input
                  type="number"
                  min={1}
                  value={f.pages}
                  onChange={(e) =>
                    patch(f.id, { pages: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="h-8 w-16 rounded-md bg-card px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="size-3.5" />
                Sẵn sàng in
              </span>
              {f.previewUrl && (
                <a
                  href={f.previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Xem ${f.name}`}
                  className="grid size-8 place-items-center rounded-md hover:bg-primary/10"
                >
                  <Eye className="size-4" />
                </a>
              )}
              <button
                type="button"
                aria-label={`Xóa ${f.name}`}
                onClick={() => remove(f.id)}
                className="grid size-8 place-items-center rounded-md text-red-600 hover:bg-red-100"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          );
        })}
        {files.length === 0 && (
          <li className="py-4 text-center text-sm text-muted-foreground">
            Chưa có tệp nào. Tải tệp lên để cấu hình in.
          </li>
        )}
      </ul>
    </IntakeSection>
  );
}
