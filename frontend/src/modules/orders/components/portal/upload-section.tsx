"use client";

import { CheckCircle2, Clock, Eye, FileText, HardDrive, Layers, Link2, Loader2, Plus, RefreshCw, Ruler, Trash2, UploadCloud, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { handOffToAssistant, orderFileReceived, recallOrderFile, takeOrderHandOff } from "@/modules/formatting/services";
import type { PortalFile } from "../../dto/portal";
import { defaultPortalConfig, isAllowedDocumentLink } from "../../services";
import { countFilePages, countRange } from "../../services/page-count";
import { mergeImagesToPdf } from "../../services/pdf-merge";
import type { StepState } from "@/components/layout/timeline";
import { IntakeSection } from "../intake-section";

const ACCEPT = ".pdf,.docx,.pptx,.jpg,.jpeg,.png";
/** Tệp đến 50MB tải trực tiếp; lớn hơn gửi bằng link Google Drive/OneDrive */
const EXT = /\.(pdf|docx|pptx|jpe?g|png)$/i;
const MAX_MB = 50;
const MAX_FILES = 10;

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
  "grid size-9 place-items-center rounded-lg bg-muted text-foreground/80 transition-colors hover:bg-primary/10 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

const kindStyle: Record<PortalFile["kind"], string> = {
  pdf: "bg-red-50 text-red-700",
  doc: "bg-primary/10 text-primary",
};

export function UploadSection({
  files,
  onChange,
  onAdded,
  state,
  assistant,
}: {
  state: StepState;
  files: PortalFile[];
  onChange: (files: PortalFile[]) => void;
  onAdded: (id: string) => void;
  /** Có trợ lý định dạng tệp Word hay không */
  assistant: boolean;
}) {
  const router = useRouter();
  const addRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef(files);
  const seqRef = useRef(0);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState("");

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  const toFile = (f: File): PortalFile => ({
    id: `${Date.now()}-${++seqRef.current}-${f.name}`,
    name: f.name,
    kind: kindOf(f.name),
    pages: 1,
    sizeMb: Math.round((f.size / 1024 / 1024) * 10) / 10,
    nativeSize: "Đang chờ nhận diện",
    verdict: "Nhân viên sẽ kiểm tra khổ giấy khi duyệt",
    previewUrl: URL.createObjectURL(f),
    rawFile: f,
    config: { ...defaultPortalConfig, finishing: [] },
  });

  /** Đọc số trang thật cho PDF (kể cả nén), DOCX, PPTX và ảnh (#67) */
  const withPages = async (f: File): Promise<PortalFile> => {
    const base = toFile(f);
    const res = await countFilePages(f);
    return {
      ...base,
      pages: res.pages ?? 1,
      ...(res.pages ? { filePages: res.pages } : {}),
      ...(res.note ? { pageNote: res.note } : {}),
      counting: false,
    };
  };

  /** Thay tệp nhưng giữ cấu hình in. Khoảng trang chỉ giữ khi còn đúng với tệp mới. */
  const swap = (old: PortalFile, made: PortalFile): PortalFile => {
    const next = { ...made, id: old.id, config: old.config };
    const range = old.range?.trim();
    // Chưa đếm được thì gợi ý số cũ, khách vẫn phải xác nhận
    if (!made.filePages) next.pages = old.filePages ?? old.pages;
    if (!range) return next;
    const count = made.filePages ? countRange(range, made.filePages) : null;
    if (count) return { ...next, range, pages: count };
    return { ...next, pageNote: [made.pageNote, `Khoảng trang ${range} đã bỏ, hãy chọn lại.`].filter(Boolean).join(" ") };
  };

  const accept = async (list: FileList | File[] | null) => {
    if (!list?.length) return;
    const all = Array.from(list);
    const okType = all.filter((f) => EXT.test(f.name));
    const notEmpty = okType.filter((f) => f.size > 0);
    const okSize = notEmpty.filter((f) => f.size <= MAX_MB * 1024 * 1024);
    const current = filesRef.current;
    const room = Math.max(0, MAX_FILES - current.length);
    const ok = okSize.slice(0, room);
    const problems: string[] = [];
    if (okType.length < all.length) problems.push("Có tệp sai định dạng (chỉ nhận PDF, DOCX, PPTX, JPG, PNG)");
    if (notEmpty.length < okType.length) problems.push("có tệp rỗng (0 byte)");
    if (okSize.length < notEmpty.length) problems.push(`có tệp lớn hơn ${MAX_MB}MB, hãy gửi bằng link Google Drive/OneDrive`);
    if (ok.length < okSize.length) problems.push(`mỗi đơn tối đa ${MAX_FILES} tệp`);
    setError(problems.length ? `${problems.join("; ")}. Các tệp đó đã bị bỏ qua.` : null);
    if (!ok.length) return;

    // Nhiều ảnh chụp chọn cùng lúc được gộp thành 1 tệp PDF thật (#174)
    const imgs = ok.filter((f) => /\.(jpe?g|png)$/i.test(f.name));
    const rest = imgs.length > 1 ? ok.filter((f) => !imgs.includes(f)) : ok;

    setBusy(imgs.length > 1 ? `Đang gộp ${imgs.length} ảnh thành PDF...` : "Đang đọc số trang tài liệu...");
    try {
      const added = await Promise.all(rest.map(withPages));
      if (imgs.length > 1) {
        const merged = await mergeImagesToPdf(imgs, `Anh_chup_${imgs.length}_trang.pdf`);
        added.unshift({
          ...toFile(merged),
          name: merged.name,
          kind: "pdf",
          pages: imgs.length,
          filePages: imgs.length,
          sizeMb: Math.round((merged.size / 1024 / 1024) * 10) / 10,
          verdict: `Đã gộp ${imgs.length} ảnh thành 1 tài liệu PDF`,
        });
      }
      const next = [...filesRef.current, ...added].slice(0, MAX_FILES);
      filesRef.current = next;
      onChange(next);
      if (added[0]) onAdded(added[0].id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không xử lý được tệp vừa chọn. Vui lòng thử lại.");
    } finally {
      setBusy(null);
    }
  };

  // Quay về từ trợ lý định dạng (#256): khôi phục đơn đang làm, thay tệp đã định dạng và giữ cấu hình in
  const comeBack = async () => {
    const { file, replaces, draft } = takeOrderHandOff<PortalFile>();
    // Bấm thêm lần nữa cùng một tệp thì không tạo bản trùng
    const isNew = (f: File) => !filesRef.current.some((x) => x.rawFile?.name === f.name && x.rawFile.size === f.size);
    if (!draft) {
      const sent = file ?? (await recallOrderFile());
      if (sent && isNew(sent)) await accept([sent]);
      void orderFileReceived();
      return;
    }
    void orderFileReceived();
    let next = draft.files;
    const old = next.find((x) => x.id === draft.id);
    if (file && old && replaces && file !== old.rawFile) {
      setBusy("Đang đọc số trang tài liệu...");
      try {
        const made = await withPages(file);
        if (old.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(old.previewUrl);
        next = next.map((x) => (x.id === old.id ? swap(x, made) : x));
      } catch {
        setError("Không đọc được tệp đã định dạng. Đơn vẫn dùng tệp gốc.");
      } finally {
        setBusy(null);
      }
    }
    filesRef.current = next;
    onChange(next);
    onAdded(draft.id);
    // Khách đã đổi sang tệp khác trong trợ lý: thêm vào đơn, không thay tệp cũ
    if (file && !replaces && isNew(file)) await accept([file]);
  };
  const comeBackRef = useRef(comeBack);
  useEffect(() => {
    comeBackRef.current = comeBack;
  });
  useEffect(() => {
    const t = setTimeout(() => void comeBackRef.current(), 0);
    return () => clearTimeout(t);
  }, []);

  const addLink = () => {
    const url = link.trim();
    if (filesRef.current.length >= MAX_FILES) {
      setError(`Mỗi đơn tối đa ${MAX_FILES} tệp.`);
      return;
    }
    if (!isAllowedDocumentLink(url)) {
      setError("Chỉ nhận đường link Google Drive hoặc OneDrive. Hãy mở quyền chia sẻ để nhân viên xem được.");
      return;
    }
    const f: PortalFile = {
      id: `${Date.now()}-${++seqRef.current}-link`,
      name: `Tài liệu từ link ${new URL(url).hostname.replace(/^www\./, "")}`,
      kind: "doc",
      pages: 1,
      sizeMb: 0,
      link: url,
      nativeSize: "Đang chờ nhận diện",
      verdict: "Nhân viên sẽ kiểm tra quyền truy cập link khi duyệt",
      previewUrl: url,
      config: { ...defaultPortalConfig, finishing: [] },
    };
    const next = [...filesRef.current, f];
    filesRef.current = next;
    onChange(next);
    onAdded(f.id);
    setLink("");
    setError(null);
  };

  const replace = async (list: FileList | null) => {
    const f = list?.[0];
    if (!f || !replacing) return;
    if (!EXT.test(f.name) || f.size === 0 || f.size > MAX_MB * 1024 * 1024) {
      setError(`Tệp thay thế phải đúng định dạng, không rỗng và tối đa ${MAX_MB}MB.`);
      setReplacing(null);
      return;
    }
    setBusy("Đang đọc số trang tài liệu...");
    try {
      const nextFile = await withPages(f);
      const old = filesRef.current.find((x) => x.id === replacing);
      if (old?.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(old.previewUrl);
      const next = filesRef.current.map((x) => (x.id === replacing ? swap(x, nextFile) : x));
      filesRef.current = next;
      onChange(next);
      setError(null);
    } catch {
      setError("Không thể thay thế tệp này. Vui lòng thử lại.");
    } finally {
      setBusy(null);
      setReplacing(null);
    }
  };

  /** Khách tự nhập số trang của cả tệp. Đổi số trang thì khoảng trang cũ không còn chắc đúng. */
  const enterPages = (id: string, value: number) => {
    const pages = Math.max(1, Math.trunc(value) || 1);
    onChange(files.map((x) => (x.id === id ? { ...x, pages, pagesEntered: true, range: undefined, pageNote: undefined, ...(x.rawFile ? { filePages: pages } : {}) } : x)));
  };

  const remove = (id: string) => {
    const f = filesRef.current.find((x) => x.id === id);
    if (f?.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(f.previewUrl);
    const next = filesRef.current.filter((x) => x.id !== id);
    filesRef.current = next;
    onChange(next);
  };

  const totalPages = files.reduce((s, f) => s + f.pages, 0);

  return (
    <IntakeSection
      step="2" state={state}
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
          void accept(e.dataTransfer.files);
        }}
        className={cn(
          "group flex flex-wrap items-center gap-4 rounded-2xl border-2 border-dashed px-5 py-5 transition-all",
          dragging ? "scale-[1.01] border-primary bg-primary/10" : "border-primary/25 bg-primary/5 hover:border-primary/50",
        )}
      >
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
          {busy ? <Loader2 className="size-7 animate-spin" /> : <UploadCloud className="size-7" />}
        </span>
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-semibold">
            {busy ? (
              <span>{busy}</span>
            ) : (
              <>
                <span className="hidden md:inline">Kéo thả tệp vào đây hoặc{" "}</span>
                <button
                  type="button"
                  onClick={() => addRef.current?.click()}
                  className="font-semibold text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="md:hidden">Chọn tệp hoặc chụp ảnh</span>
                  <span className="hidden md:inline">chọn tệp</span>
                </button>
              </>
            )}
          </p>
          {!busy && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Chọn nhiều ảnh JPG/PNG cùng lúc sẽ tự động gộp thành 1 tệp PDF.
            </p>
          )}
        </div>
        <input ref={addRef} type="file" multiple accept={ACCEPT} className="sr-only" aria-label="Chọn tệp tài liệu"
          onChange={(e) => { void accept(e.target.files); e.target.value = ""; }} />
        <input ref={replaceRef} type="file" accept={ACCEPT} className="sr-only" aria-label="Chọn tệp thay thế"
          onChange={(e) => { void replace(e.target.files); e.target.value = ""; }} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-muted/60 p-2.5">
        <Link2 className="ml-1 size-4 shrink-0 text-primary" />
        <input
          aria-label="Đường link Google Drive hoặc OneDrive"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLink(); } }}
          placeholder={`Tệp lớn hơn ${MAX_MB}MB? Dán link Google Drive / OneDrive`}
          className="h-9 min-w-0 flex-1 basis-48 rounded-lg bg-card px-3 text-sm outline-none ring-1 ring-border focus-visible:ring-2 focus-visible:ring-ring"
        />
        <button type="button" onClick={addLink} disabled={!link.trim()} className="h-9 rounded-lg bg-primary/10 px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/15 disabled:opacity-50">
          Thêm link
        </button>
      </div>
      {assistant && (
        <Link
          href="/order/format"
          onClick={() => {
            // Giữ các tệp đã chọn để quay lại không phải tải lên lần nữa
            const word = files.find((f) => f.rawFile && /\.docx$/i.test(f.name));
            if (word?.rawFile) handOffToAssistant(word.rawFile, files, word.id);
          }}
          className="mt-3 flex items-center gap-3 rounded-xl bg-brand-accent/20 p-3 text-sm transition-colors hover:bg-brand-accent/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-accent text-slate-950"><Wand2 aria-hidden className="size-5" /></span>
          <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            Kiểm tra lề, cỡ chữ của tệp Word?
            <span className="font-semibold text-primary">Kiểm tra định dạng</span>
          </span>
        </Link>
      )}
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
          return (
            <li
              key={f.id}
              className="group grid gap-4 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/8 transition-all hover:shadow-md hover:ring-primary/30 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
            >
              <div
                className={cn(
                  "relative grid shrink-0 place-items-center self-center justify-self-center rounded-lg ring-1 ring-black/5",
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
                {f.pageNote && (
                  <p className="mt-1.5 text-xs text-amber-800">{f.pageNote}</p>
                )}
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
                  {assistant && f.rawFile && /\.docx$/i.test(f.name) && (
                    <button
                      type="button"
                      aria-label={`Kiểm tra định dạng ${f.name}`}
                      onClick={() => {
                        handOffToAssistant(f.rawFile!, files, f.id);
                        router.push("/order/format");
                      }}
                      className={cn(iconBtn, "inline-flex w-auto items-center gap-1.5 px-3 text-xs font-semibold text-primary")}
                    >
                      <Wand2 className="size-4" />Kiểm tra
                    </button>
                  )}
                  <button type="button" title="Xóa tệp" aria-label={`Xóa ${f.name}`} onClick={() => remove(f.id)} className={cn(iconBtn, "text-red-600 hover:bg-red-100 hover:text-red-700")}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 self-center rounded-xl bg-primary/5 p-2.5 sm:w-56 [&>*:only-child]:col-span-2">
                {f.filePages && !f.pagesEntered ? (
                  <div className="flex flex-col gap-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    Số trang
                    <span className="grid h-9 place-items-center rounded-lg bg-card text-sm font-semibold text-foreground tabular-nums shadow-sm normal-case" title="Đọc từ tệp">
                      {f.pages === f.filePages ? f.filePages : `${f.pages}/${f.filePages}`}
                    </span>
                  </div>
                ) : (
                  <label className="flex flex-col gap-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    {f.rawFile && !f.pagesEntered ? "Nhập số trang" : "Số trang (ước tính)"}
                    <input
                      type="number"
                      min={1}
                      value={f.filePages ?? f.pages}
                      onChange={(e) => enterPages(f.id, Number(e.target.value))}
                      className="h-9 w-full rounded-lg bg-card px-2 text-center text-sm font-semibold text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </label>
                )}
                {f.rawFile && !f.filePages && !f.pagesEntered && (
                  <button
                    type="button"
                    onClick={() => enterPages(f.id, f.pages)}
                    className="col-span-2 h-9 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    Xác nhận {f.pages} trang
                  </button>
                )}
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
        <button type="button" disabled={!!busy} onClick={() => addRef.current?.click()}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary/10 px-4 text-sm font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50">
          <Plus className="size-4" />
          Thêm tệp tài liệu khác
        </button>
      </div>
    </IntakeSection>
  );
}
