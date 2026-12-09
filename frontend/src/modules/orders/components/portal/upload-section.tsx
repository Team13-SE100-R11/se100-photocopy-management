"use client";

import { CheckCircle2, Clock, Eye, FileText, HardDrive, Layers, Link2, Minus, Plus, RefreshCw, Ruler, Trash2, UploadCloud } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { PortalFile } from "../../dto/portal";
import { defaultPortalConfig } from "../../services";
import { countPdfPages, countRange } from "../../services/page-count";
import { IntakeSection } from "../intake-section";

const ACCEPT = ".pdf,.docx,.pptx,.jpg,.jpeg,.png";
/** Tệp đến 50MB tải trực tiếp; lớn hơn gửi bằng link Google Drive/OneDrive */
const EXT = /\.(pdf|docx|pptx|jpe?g|png)$/i;
const MAX_MB = 50;
const MAX_FILES = 10;
const LINK_HOSTS = /(drive\.google\.com|docs\.google\.com|onedrive\.live\.com|1drv\.ms|sharepoint\.com)/i;

const kindOf = (name: string): PortalFile["kind"] => (/\.pdf$/i.test(name) ? "pdf" : "doc");

/** Khung giấy thu nhỏ theo khổ để khách hình dung kích thước tệp */
const paperBox: Record<string, string> = {
  A4: "h-14 w-10",
  A3: "h-16 w-12",
  A2: "h-[4.5rem] w-[3.25rem]",
  A1: "h-20 w-14",
  A0: "h-20 w-14",
};

const iconBtn =
  "grid size-8 place-items-center rounded-lg bg-muted text-foreground/80 transition-colors hover:bg-primary/10 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

const kindStyle: Record<PortalFile["kind"], string> = {
  pdf: "from-rose-100 to-rose-200 text-rose-600",
  doc: "from-indigo-100 to-indigo-200 text-indigo-600",
};

export function UploadSection({
  files,
  onChange,
  onAdded,
}: {
  files: PortalFile[];
  onChange: (files: PortalFile[]) => void;
  onAdded: (id: string) => void;
}) {
  const addRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState("");

  const toFile = (f: File): PortalFile => ({
    id: `${Date.now()}-${f.name}`,
    name: f.name,
    kind: kindOf(f.name),
    pages: 1,
    sizeMb: Math.round((f.size / 1024 / 1024) * 10) / 10,
    nativeSize: "Đang chờ nhận diện",
    verdict: "Nhân viên sẽ kiểm tra khổ giấy khi duyệt",
    previewUrl: URL.createObjectURL(f),
    config: { ...defaultPortalConfig },
  });

  /** Đọc số trang thật: PDF đếm trên trình duyệt, ảnh là 1 trang; Word/PowerPoint để khách ước lượng */
  const withPages = async (f: File): Promise<PortalFile> => {
    const base = toFile(f);
    const n = /\.pdf$/i.test(f.name) ? await countPdfPages(f) : /\.(jpe?g|png)$/i.test(f.name) ? 1 : null;
    return n ? { ...base, pages: n, filePages: n } : base;
  };

  const accept = async (list: FileList | null) => {
    if (!list?.length) return;
    const all = Array.from(list);
    const okType = all.filter((f) => EXT.test(f.name));
    const okSize = okType.filter((f) => f.size <= MAX_MB * 1024 * 1024);
    const room = Math.max(0, MAX_FILES - files.length);
    const ok = okSize.slice(0, room);
    const problems: string[] = [];
    if (okType.length < all.length) problems.push("Có tệp sai định dạng (chỉ nhận PDF, DOCX, PPTX, JPG, PNG)");
    if (okSize.length < okType.length) problems.push(`có tệp lớn hơn ${MAX_MB}MB, hãy gửi bằng link Google Drive/OneDrive`);
    if (ok.length < okSize.length) problems.push(`mỗi đơn tối đa ${MAX_FILES} tệp`);
    setError(problems.length ? `${problems.join("; ")}. Các tệp đó đã bị bỏ qua.` : null);
    if (!ok.length) return;
    // Nhiều ảnh chụp chọn cùng lúc được gộp thành 1 tài liệu, mỗi ảnh là 1 trang
    const imgs = ok.filter((f) => /\.(jpe?g|png)$/i.test(f.name));
    const rest = imgs.length > 1 ? ok.filter((f) => !imgs.includes(f)) : ok;
    const added = await Promise.all(rest.map(withPages));
    if (imgs.length > 1) {
      const base = toFile(imgs[0]);
      added.unshift({
        ...base,
        name: `Ảnh chụp tài liệu (${imgs.length} trang)`,
        pages: imgs.length,
        filePages: imgs.length,
        sizeMb: Math.round((imgs.reduce((n, f) => n + f.size, 0) / 1024 / 1024) * 10) / 10,
        verdict: "Các ảnh được ghép theo thứ tự đã chọn",
      });
    }
    onChange([...files, ...added]);
    onAdded(added[0].id);
  };

  const addLink = () => {
    const url = link.trim();
    if (files.length >= MAX_FILES) {
      setError(`Mỗi đơn tối đa ${MAX_FILES} tệp.`);
      return;
    }
    let ok = false;
    try {
      ok = ["http:", "https:"].includes(new URL(url).protocol) && LINK_HOSTS.test(new URL(url).hostname);
    } catch {
      ok = false;
    }
    if (!ok) {
      setError("Chỉ nhận đường link Google Drive hoặc OneDrive. Hãy mở quyền chia sẻ để nhân viên xem được.");
      return;
    }
    const f: PortalFile = {
      id: `${Date.now()}-link`,
      name: `Tài liệu từ link ${new URL(url).hostname.replace(/^www\./, "")}`,
      kind: "doc",
      pages: 1,
      sizeMb: 0,
      link: url,
      nativeSize: "Đang chờ nhận diện",
      verdict: "Nhân viên sẽ kiểm tra quyền truy cập link khi duyệt",
      previewUrl: url,
      config: { ...defaultPortalConfig },
    };
    onChange([...files, f]);
    onAdded(f.id);
    setLink("");
    setError(null);
  };

  const replace = async (list: FileList | null) => {
    const f = list?.[0];
    if (!f || !replacing) return;
    const old = files.find((x) => x.id === replacing);
    if (old?.previewUrl) URL.revokeObjectURL(old.previewUrl);
    const next = await withPages(f);
    onChange(files.map((x) => (x.id === replacing ? { ...next, id: x.id, config: x.config } : x)));
    setReplacing(null);
  };

  const remove = (id: string) => {
    const f = files.find((x) => x.id === id);
    if (f?.previewUrl) URL.revokeObjectURL(f.previewUrl);
    onChange(files.filter((x) => x.id !== id));
  };

  const setCopies = (id: string, n: number) =>
    onChange(files.map((x) => (x.id === id ? { ...x, config: { ...x.config, copies: Math.max(1, Math.floor(n) || 1) } } : x)));

  const totalPages = files.reduce((s, f) => s + f.pages, 0);

  return (
    <IntakeSection
      step="2"
      title="Tải tệp"
      subtitle="PDF, DOCX, PPTX, JPG, PNG • tối đa 50 MB/tệp, 10 tệp/đơn"
      aside={
        files.length > 0 && (
          <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            {files.length} tệp • {totalPages} trang
          </span>
        )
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
          accept(e.dataTransfer.files);
        }}
        className={cn(
          "group flex flex-wrap items-center gap-4 rounded-2xl border-2 border-dashed px-5 py-5 transition-all",
          dragging ? "scale-[1.01] border-primary bg-primary/10" : "border-primary/25 bg-linear-to-br from-primary/5 to-violet-500/5 hover:border-primary/50",
        )}
      >
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-primary to-violet-500 text-primary-foreground shadow-lg shadow-primary/30 transition-transform group-hover:-translate-y-0.5">
          <UploadCloud className="size-7" />
        </span>
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-semibold">
            <span className="hidden md:inline">Kéo thả tệp vào đây hoặc{" "}</span>
            <button
              type="button"
              onClick={() => addRef.current?.click()}
              className="font-semibold text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="md:hidden">Chọn tệp hoặc chụp ảnh</span>
              <span className="hidden md:inline">chọn tệp</span>
            </button>
          </p>
        </div>
        <input ref={addRef} type="file" multiple accept={ACCEPT} className="sr-only" aria-label="Chọn tệp tài liệu"
          onChange={(e) => { accept(e.target.files); e.target.value = ""; }} />
        <input ref={replaceRef} type="file" accept={ACCEPT} className="sr-only" aria-label="Chọn tệp thay thế"
          onChange={(e) => { replace(e.target.files); e.target.value = ""; }} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-muted/60 p-2.5">
        <Link2 className="ml-1 size-4 shrink-0 text-primary" />
        <input
          aria-label="Đường link Google Drive hoặc OneDrive"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLink(); } }}
          placeholder={`Tệp lớn hơn ${MAX_MB}MB? Dán link Google Drive / OneDrive`}
          className="h-9 min-w-48 flex-1 rounded-lg bg-card px-3 text-sm outline-none ring-1 ring-border focus-visible:ring-2 focus-visible:ring-ring"
        />
        <button type="button" onClick={addLink} disabled={!link.trim()} className="h-9 rounded-lg bg-primary/10 px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/15 disabled:opacity-50">
          Thêm link
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-600">
          {error}
        </p>
      )}

      <h3 className="mt-6 mb-3 flex items-center gap-2 text-sm font-semibold">
        <Layers className="size-4 text-primary" />
        Tệp đã phân tích
        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">{files.length}</span>
      </h3>
      <ul className="space-y-3">
        {files.map((f) => {
          const sizeKey = /^A[0-4]\b/.exec(f.nativeSize)?.[0];
          const recognized = f.nativeSize !== "Đang chờ nhận diện";
          const total = f.pages * f.config.copies;
          return (
            <li
              key={f.id}
              className="group grid gap-4 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/8 transition-all hover:shadow-md hover:ring-primary/30 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
            >
              <div
                className={cn(
                  "relative grid shrink-0 place-items-center self-center justify-self-center rounded-lg bg-linear-to-br shadow-md ring-1 ring-black/5 transition-transform group-hover:-rotate-3 group-hover:scale-105",
                  (sizeKey && paperBox[sizeKey]) || paperBox.A4,
                  kindStyle[f.kind],
                )}
              >
                <FileText className="size-6" />
                {sizeKey && (
                  <span className="absolute -right-2 -bottom-2 rounded-md bg-foreground px-1.5 py-0.5 text-[10px] font-bold text-background">{sizeKey}</span>
                )}
              </div>

              <div className="min-w-0 self-center">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-bold" title={f.name}>{f.name}</p>
                  {recognized ? (
                    <span title={f.verdict} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      <CheckCircle2 className="size-3.5" />
                      Hợp lệ
                    </span>
                  ) : (
                    <span title={f.verdict} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      <Clock className="size-3.5" />
                      Chờ duyệt
                    </span>
                  )}
                </div>
                <ul className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  <li className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 font-semibold text-primary"><Layers className="size-3.5" />{f.pages} trang</li>
                  {recognized && (
                    <li className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 font-medium text-muted-foreground"><Ruler className="size-3.5" />{f.nativeSize}</li>
                  )}
                  <li className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 font-medium text-muted-foreground">{f.link ? <><Link2 className="size-3.5" />Link</> : <><HardDrive className="size-3.5" />{f.sizeMb} MB</>}</li>
                </ul>
                <div className="mt-3 flex items-center gap-1.5">
                  {f.previewUrl ? (
                    <a href={f.previewUrl} target="_blank" rel="noreferrer" title="Xem trước" aria-label={`Xem trước ${f.name}`} className={iconBtn}>
                      <Eye className="size-4" />
                    </a>
                  ) : (
                    <button type="button" disabled title="Chưa xem trước được tệp này" aria-label="Chưa xem trước được" className={cn(iconBtn, "opacity-40")}>
                      <Eye className="size-4" />
                    </button>
                  )}
                  <button type="button" title="Thay thế tệp" aria-label={`Thay thế ${f.name}`} onClick={() => { setReplacing(f.id); replaceRef.current?.click(); }} className={iconBtn}>
                    <RefreshCw className="size-4" />
                  </button>
                  <button type="button" title="Xóa tệp" aria-label={`Xóa ${f.name}`} onClick={() => remove(f.id)} className={cn(iconBtn, "text-red-600 hover:bg-red-100 hover:text-red-700")}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 self-center rounded-xl bg-primary/5 p-2.5 sm:w-56">
{f.filePages ? (
                  <div className="flex flex-col gap-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    Số trang
                    <span className="grid h-9 place-items-center rounded-lg bg-card text-sm font-semibold text-foreground tabular-nums shadow-sm normal-case" title="Đọc từ tệp">
                      {f.pages === f.filePages ? f.filePages : `${f.pages}/${f.filePages}`}
                    </span>
                  </div>
                ) : (
                  <label className="flex flex-col gap-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    Số trang (ước tính)
                    <input
                      type="number"
                      min={1}
                      value={f.pages}
                      onChange={(e) =>
                        onChange(files.map((x) => (x.id === f.id ? { ...x, pages: Math.max(1, Number(e.target.value) || 1) } : x)))
                      }
                      className="h-9 w-full rounded-lg bg-card px-2 text-center text-sm font-semibold text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </label>
                )}
                <div className="flex flex-col gap-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                  <span id={`copies-${f.id}`}>Số bản</span>
                  <div role="group" aria-labelledby={`copies-${f.id}`} className="flex h-9 items-center rounded-lg bg-card shadow-sm">
                    <button type="button" aria-label={`Giảm số bản ${f.name}`} onClick={() => setCopies(f.id, f.config.copies - 1)}
                      className="grid h-full w-8 place-items-center rounded-l-lg text-foreground hover:bg-primary/10">
                      <Minus className="size-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      aria-label={`Số bản ${f.name}`}
                      value={f.config.copies}
                      onChange={(e) => setCopies(f.id, Number(e.target.value))}
                      className="h-full min-w-0 flex-1 bg-transparent text-center text-sm font-semibold text-foreground outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button type="button" aria-label={`Tăng số bản ${f.name}`} onClick={() => setCopies(f.id, f.config.copies + 1)}
                      className="grid h-full w-8 place-items-center rounded-r-lg text-foreground hover:bg-primary/10">
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                </div>
                {f.filePages && f.filePages > 1 && (
                  <label className="col-span-2 flex flex-col gap-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    In trang
                    <input
                      value={f.range ?? ""}
                      placeholder={`Tất cả (vd: 2-5, 8)`}
                      onChange={(e) => {
                        const range = e.target.value;
                        const n = range.trim() ? countRange(range, f.filePages) : f.filePages;
                        onChange(files.map((x) => (x.id === f.id ? { ...x, range, pages: n ?? x.pages } : x)));
                      }}
                      aria-invalid={!!f.range?.trim() && countRange(f.range, f.filePages) === null}
                      className="h-9 w-full rounded-lg bg-card px-2 text-center text-sm font-medium text-foreground normal-case shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:ring-2 aria-invalid:ring-red-500"
                    />
                  </label>
                )}
                <p className="col-span-2 text-center text-xs font-medium text-muted-foreground">
                  = <b className="text-primary">{total.toLocaleString("vi-VN")}</b> lượt in
                </p>
              </div>
            </li>
          );
        })}
        {files.length === 0 && (
          <li className="rounded-2xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
            Chưa có tệp nào. Tải tệp lên để nhận báo giá.
          </li>
        )}
      </ul>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => addRef.current?.click()}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary/10 px-4 text-sm font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          <Plus className="size-4" />
          Thêm tệp tài liệu khác
        </button>
      </div>
    </IntakeSection>
  );
}
