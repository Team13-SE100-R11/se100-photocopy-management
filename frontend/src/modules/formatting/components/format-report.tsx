"use client";

import { Download, FileText, Loader2, Printer, UploadCloud, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { IntakeSection } from "@/modules/orders/components/intake-section";
import { AI_CONSENT } from "../services/consent";
import { FIX_EXTRAS, type ExtraId } from "../services/fix-extras";
import { FormatError } from "../services/docx-file";
import { keep, recall } from "../services/kept";
import { handOffToOrder, takeAssistantFile } from "../services/handoff";
import { inspectDocx, type Inspection } from "../services/inspect";
import { ALLOWED_FONTS } from "../services/plan-check";
import { FORMAT_PRESETS, getPreset, type PresetId } from "../services/presets";
import { buildReport, guessHeadings, type HeadingKind, type ReportItem } from "../services/report";
import { REVIEW_LIMITS } from "../services/review-limits";
import type { ReviewResult } from "../services/review-types";
import type { TextChange } from "../services/text-check";
import { NUMBER_RANGES, rulesFrom, type Rules } from "../services/rules";

const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8";
const field = "h-10 w-full rounded-lg bg-muted px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50";

const NUMBER_LABELS: Record<keyof typeof NUMBER_RANGES, string> = {
  topCm: "Lề trên (cm)", bottomCm: "Lề dưới (cm)", leftCm: "Lề trái (cm)", rightCm: "Lề phải (cm)",
  sizePt: "Cỡ chữ", lineSpacing: "Giãn dòng", indentCm: "Thụt đầu dòng (cm)",
};
const LEVELS: { level: ReportItem["level"]; title: string; tone: string }[] = [
  { level: "fix", title: "Cần sửa", tone: "border-red-500" },
  { level: "should", title: "Nên sửa", tone: "border-amber-500" },
  { level: "check", title: "Tự kiểm tra", tone: "border-slate-400" },
];

type Kept = {
  file: File;
  fromDraft: boolean;
  fixed: { file: File; name: string; summary: string; changes: TextChange[] } | null;
  pdf: File | null;
};

export function FormatReport({ ai }: { ai: "ready" | "login" | "off" }) {
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<Inspection | null>(null);
  const [presetId, setPresetId] = useState<PresetId>("course-report");
  const [rules, setRules] = useState<Rules>(() => rulesFrom(FORMAT_PRESETS[0]));
  const [aiHeadings, setAiHeadings] = useState<Map<number, HeadingKind> | null>(null);
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const [extras, setExtras] = useState<Set<ExtraId>>(new Set());
  const [wish, setWish] = useState("");
  const [fixConsent, setFixConsent] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [fixed, setFixed] = useState<{ file: File; url: string; name: string; summary: string; changes: TextChange[] } | null>(null);
  const [fixError, setFixError] = useState<string | null>(null);
  const [pdf, setPdf] = useState<{ file: File; url: string } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  // Bỏ kết quả về muộn khi khách đã đổi tệp
  const run = useRef(0);
  const router = useRouter();
  // Tệp đơn đặt in gửi sang, và tệp đang làm việc có xuất phát từ nó không
  const sentFile = useRef<File | null>(null);
  const fromDraft = useRef(false);

  // keep: đang kiểm lại bản AI vừa sửa nên giữ kết quả sửa và tiêu đề AI đã tìm
  const choose = async (next: File | undefined, keep = false) => {
    if (!next) return;
    if (!keep) {
      const sent = sentFile.current;
      fromDraft.current = !!sent && next.name === sent.name && next.size === sent.size && next.lastModified === sent.lastModified;
      if (fixed) URL.revokeObjectURL(fixed.url);
      setFixed(null);
      setFixError(null);
      setFixing(false);
      setSkip(new Set());
      setAiHeadings(null);
    }
    if (pdf) URL.revokeObjectURL(pdf.url);
    setPdf(null);
    setPdfError(null);
    setExporting(false);
    const current = ++run.current;
    setFile(next);
    setDoc(null);
    setAiMessage(null);
    setError(null);
    setBusy(false);
    try {
      const inspected = await inspectDocx(next);
      if (current === run.current) setDoc(inspected);
    } catch (e) {
      if (current === run.current) setError(e instanceof FormatError ? e.message : "Không đọc được tệp. Vui lòng thử lại.");
    }
  };

  // Mở lại trang: hiện tiếp kết quả lần trước. Tệp khác gửi sang thì bắt đầu lại.
  const restore = async (sent: File | null) => {
    const same = (a: File, b: File | null | undefined) => !!b && a.name === b.name && a.size === b.size;
    if (sent && (same(sent, file) || same(sent, fixed?.file))) return;
    if (sent) return choose(sent);
    if (file) return;
    const last = await recall<Kept>("report");
    if (!last) return;
    await choose(last.file);
    fromDraft.current = last.fromDraft;
    if (last.fixed) setFixed({ ...last.fixed, url: URL.createObjectURL(last.fixed.file) });
    if (last.pdf) setPdf({ file: last.pdf, url: URL.createObjectURL(last.pdf) });
  };
  const restoreRef = useRef(restore);
  useEffect(() => {
    restoreRef.current = restore;
  });
  useEffect(() => {
    if (!file) return;
    const saved = fixed && { file: fixed.file, name: fixed.name, summary: fixed.summary, changes: fixed.changes };
    void keep("report", { file, fromDraft: fromDraft.current, fixed: saved, pdf: pdf?.file ?? null } satisfies Kept);
  }, [file, fixed, pdf]);

  // Tệp gửi sang từ trang đặt in
  useEffect(() => {
    const t = setTimeout(() => {
      const sent = takeAssistantFile();
      if (sent) sentFile.current = sent;
      void restoreRef.current(sent);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const askAi = async () => {
    if (!doc || !consent) return;
    const current = run.current;
    setBusy(true);
    setAiMessage(null);
    const res = await fetch("/api/format/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        consent: true,
        note: note.trim(),
        paragraphs: doc.paragraphs.filter((p) => !p.inTable && p.text.trim()).map(({ id, text }) => ({ id, text })),
      }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as (Partial<ReviewResult> & { error?: string }) | null;
    if (current !== run.current) return;
    setBusy(false);
    if (!res?.ok || !body?.headings) return setAiMessage(body?.error ?? "Lỗi kết nối. Vui lòng thử lại.");
    setAiHeadings(new Map(body.headings.map((h) => [h.id, h.kind])));
    setRules((old) => ({ ...old, ...body.rules }));
    const count = Object.keys(body.rules ?? {}).length;
    setAiMessage(count ? `AI đã điền ${count} tiêu chí từ quy định của bạn. Hãy xem lại ở mục 2.` : "AI đã đọc xong tài liệu, tiêu chí giữ nguyên.");
  };

  const fix = async (tasks: ReportItem[]) => {
    if (!file || !fixConsent) return;
    const current = run.current;
    setFixing(true);
    setFixError(null);
    const form = new FormData();
    form.set("file", file);
    form.set("request", JSON.stringify({ consent: true, rules, extras: [...extras], note: wish.trim(), tasks: tasks.map(({ title, found, where }) => ({ title, found, where })) }));
    const res = await fetch("/api/format/fix", { method: "POST", body: form }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { file?: string; summary?: string; changes?: TextChange[]; error?: string } | null;
    if (current !== run.current) return;
    setFixing(false);
    if (!res?.ok || !body?.file) return setFixError(body?.error ?? "Lỗi kết nối. Vui lòng thử lại.");
    const name = `${file.name.replace(/(-dinh-dang)?\.docx$/i, "")}-dinh-dang.docx`;
    const next = new File([Uint8Array.from(atob(body.file), (c) => c.charCodeAt(0))], name);
    if (fixed) URL.revokeObjectURL(fixed.url);
    setFixed({ file: next, url: URL.createObjectURL(next), name, summary: body.summary ?? "", changes: body.changes ?? [] });
    void choose(next, true);
  };

  /** Trả tệp PDF của tệp đang mở, hoặc null nếu chưa tạo được */
  const exportPdf = async () => {
    // Có bản AI đã sửa nghĩa là khách đã đồng ý gửi tệp này
    if (!file || !(fixConsent || fixed)) return null;
    const current = run.current;
    setExporting(true);
    setPdfError(null);
    const form = new FormData();
    form.set("file", file);
    form.set("consent", "true");
    const res = await fetch("/api/format/pdf", { method: "POST", body: form }).catch(() => null);
    const data = res?.ok ? await res.blob().catch(() => null) : null;
    const message = res && !res.ok ? ((await res.json().catch(() => null)) as { error?: string } | null)?.error : null;
    if (current !== run.current) return null;
    setExporting(false);
    if (!data) {
      setPdfError(message ?? "Lỗi kết nối. Vui lòng thử lại.");
      return null;
    }
    const next = new File([data], file.name.replace(/\.docx$/i, ".pdf"), { type: "application/pdf" });
    setPdf({ file: next, url: URL.createObjectURL(next) });
    return next;
  };

  const sendToOrder = (which: File) => {
    handOffToOrder(which, fromDraft.current);
    router.push("/order");
  };

  // Đơn in đếm số trang từ PDF nên khách khỏi xác nhận tay
  const sendAsPdf = async () => {
    const made = pdf?.file ?? (await exportPdf());
    if (made) sendToOrder(made);
  };

  const items = doc ? buildReport(doc, rules, aiHeadings ?? guessHeadings(doc)) : [];
  const fixable = items.filter((i) => i.level !== "check");
  const picked = fixable.filter((i) => !skip.has(i.title));
  const set = (patch: Partial<Rules>) => setRules((old) => ({ ...old, ...patch }));

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
      <div className="min-w-0 space-y-5">
        <IntakeSection step="1" state={doc ? "done" : "current"} title="Chọn tệp Word" subtitle={`.docx • tối đa ${REVIEW_LIMITS.fileMb} MB, ${REVIEW_LIMITS.paragraphs} đoạn`}>
          <label className="flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed border-primary/25 bg-primary/5 p-5 focus-within:ring-2 focus-within:ring-ring">
            {file ? <FileText aria-hidden className="size-7 shrink-0 text-primary" /> : <UploadCloud aria-hidden className="size-7 shrink-0 text-primary" />}
            <span className="min-w-0 truncate font-semibold">{file ? file.name : "Chọn tệp"}</span>
            <input type="file" accept=".docx" aria-label="Chọn tệp Word" className="sr-only" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          <p className="mt-2 text-xs text-muted-foreground">Tệp được kiểm tra ngay trên máy bạn. Tệp gốc luôn được giữ nguyên.</p>
          {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p>}
        </IntakeSection>

        <IntakeSection step="2" state={doc ? "done" : "pending"} title="Tiêu chí" subtitle="Chọn mẫu rồi sửa theo quy định của bạn">
          <select aria-label="Mẫu định dạng" value={presetId} className={field} onChange={(e) => {
            const preset = getPreset(e.target.value)!;
            setPresetId(preset.id);
            setRules(rulesFrom(preset));
          }}>
            {FORMAT_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <p className="mt-2 text-xs text-muted-foreground">{getPreset(presetId)!.note}</p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold text-muted-foreground">Phông chữ
              <select value={rules.font} onChange={(e) => set({ font: e.target.value })} className={field}>
                {ALLOWED_FONTS.map((f) => <option key={f}>{f}</option>)}
              </select>
            </label>
            {(Object.keys(NUMBER_LABELS) as (keyof typeof NUMBER_RANGES)[]).map((key) => (
              <label key={key} className="text-xs font-semibold text-muted-foreground">{NUMBER_LABELS[key]}
                <input type="number" step="0.05" min={NUMBER_RANGES[key][0]} max={NUMBER_RANGES[key][1]} value={rules[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} className={field} />
              </label>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={rules.justify} onChange={(e) => set({ justify: e.target.checked })} />Canh đều hai bên</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={rules.pageNumber} onChange={(e) => set({ pageNumber: e.target.checked })} />Có số trang</label>
          </div>
        </IntakeSection>

        <IntakeSection step="3" state={aiHeadings ? "done" : "pending"} last title="Nhờ AI (không bắt buộc)" subtitle="AI đọc quy định bạn dán và tìm tiêu đề">
          {ai === "off" ? <p className="text-sm text-muted-foreground">AI chưa được bật. Báo cáo theo mẫu vẫn dùng được.</p>
            : ai === "login" ? <p className="text-sm text-muted-foreground"><Link href="/login" className="font-semibold text-primary underline">Đăng nhập</Link> để nhờ AI.</p>
            : (
              <>
                <textarea aria-label="Quy định trình bày" value={note} onChange={(e) => setNote(e.target.value)} maxLength={REVIEW_LIMITS.noteChars} rows={4} placeholder="Dán quy định của khoa, ví dụ: lề trái 3,5 cm, chữ cỡ 13, giãn dòng 1,5" className="w-full rounded-xl bg-muted p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 shrink-0" />
                  <span>{AI_CONSENT.checkbox} Gửi tối đa 120 ký tự đầu mỗi đoạn và quy định bạn dán, không gửi tệp gốc. Đừng dùng cho tài liệu mật.</span>
                </label>
                <button type="button" onClick={() => void askAi()} disabled={!doc || !consent || busy} className={cn(primary, "mt-3")}>
                  {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Wand2 aria-hidden className="size-4" />}
                  {busy ? "Đang đọc…" : "Nhờ AI đọc"}
                </button>
              </>
            )}
          {aiMessage && <p role="status" className="mt-3 text-sm font-medium">{aiMessage}</p>}
        </IntakeSection>
      </div>

      <section aria-label="Báo cáo" className={cn(card, "space-y-4")}>
        <h2 className="text-lg font-semibold">Báo cáo</h2>
        {!doc && <p className="text-sm text-muted-foreground">Chọn tệp để xem báo cáo.</p>}
        {doc && LEVELS.map(({ level, title, tone }) => {
          const list = items.filter((i) => i.level === level);
          return (
            <div key={level}>
              <h3 className="mb-2 font-semibold">{title} ({list.length})</h3>
              <ul className="space-y-2">
                {list.map((item) => (
                  <li key={item.title} className={cn("rounded-r-xl border-l-4 bg-muted/50 p-3 text-sm", tone)}>
                    <p className="font-semibold">
                      {ai === "ready" && level !== "check" ? (
                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={!skip.has(item.title)}
                            onChange={() => setSkip((old) => {
                              const next = new Set(old);
                              if (!next.delete(item.title)) next.add(item.title);
                              return next;
                            })}
                          />
                          {item.title}
                        </label>
                      ) : item.title}
                    </p>
                    <p>{item.found}</p>
                    <p className="text-muted-foreground">{item.how}</p>
                    {item.where.length > 0 && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-primary">Xem {item.where.length} đoạn</summary>
                        <ul className="mt-1 list-disc pl-5 text-muted-foreground">{item.where.map((w, i) => <li key={i}>{w}</li>)}</ul>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        {fixed && (
          <div role="status" className="space-y-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="font-semibold">AI đã sửa xong. Báo cáo phía trên là của bản mới.</p>
            <p className="whitespace-pre-line">{fixed.summary}</p>
            {fixed.changes.length > 0 && (
              <ul className="list-disc pl-5">{fixed.changes.map((c, i) => <li key={i}>{c.before ? `“${c.before}” → “${c.after}”` : `Thêm: “${c.after}”`}</li>)}</ul>
            )}
            <a href={fixed.url} download={fixed.name} className={primary}><Download aria-hidden className="size-4" />Tải bản đã sửa</a>
            <button type="button" onClick={() => void sendAsPdf()} disabled={exporting || fixing} className={cn(primary, "ml-2")}>
              {exporting ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Printer aria-hidden className="size-4" />}
              {exporting ? "Đang tạo PDF…" : "Đưa vào đơn in"}
            </button>
            {pdfError && (
              <p role="alert">
                {pdfError}{" "}
                <button type="button" onClick={() => sendToOrder(fixed.file)} className="font-semibold underline">Đưa tệp Word vào đơn</button>
              </p>
            )}
            <p>Hãy mở bằng Word và xem lại trước khi in.</p>
          </div>
        )}
        {doc && ai === "ready" && (
          <div className="space-y-3 rounded-xl bg-muted/60 p-4">
            <fieldset className="space-y-1.5 text-sm">
              <legend className="mb-1.5 font-semibold">Việc khó hơn, giao thêm cho AI</legend>
              {FIX_EXTRAS.map((e) => (
                <label key={e.id} className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={extras.has(e.id)} onChange={() => setExtras((old) => {
                    const next = new Set(old);
                    if (!next.delete(e.id)) next.add(e.id);
                    return next;
                  })} />
                  {e.label}
                </label>
              ))}
              <textarea aria-label="Yêu cầu khác cho AI" value={wish} onChange={(e) => setWish(e.target.value)} maxLength={REVIEW_LIMITS.noteChars} rows={2} placeholder="Yêu cầu khác, ví dụ: thêm đầu trang ghi tên đề tài, căn giữa trang bìa" className="w-full rounded-lg bg-card p-2 outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </fieldset>
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input type="checkbox" checked={fixConsent} onChange={(e) => setFixConsent(e.target.checked)} className="mt-0.5 size-4 shrink-0" />
              <span>Tôi đồng ý gửi <strong>cả tệp</strong> cho dịch vụ AI để sửa hoặc xuất PDF. Nhà cung cấp có thể giữ dữ liệu xử lý tới 30 ngày. Đừng dùng cho tài liệu mật.</span>
            </label>
            <button type="button" onClick={() => void fix(picked)} disabled={!fixConsent || !(picked.length + extras.size || wish.trim()) || fixing || (file?.size ?? 0) > REVIEW_LIMITS.fixMb * 1024 * 1024} className={cn(primary, "w-full")}>
              {fixing ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Wand2 aria-hidden className="size-4" />}
              {fixing ? "AI đang sửa, có thể mất vài phút…" : `AI sửa ${picked.length + extras.size} mục đã chọn`}
            </button>
            {fixError && <p role="alert" className="text-sm font-medium text-red-700">{fixError}</p>}
            {pdf ? (
              <div role="status" className="space-y-2 rounded-xl bg-card p-3 text-sm">
                <p className="break-all font-semibold">Đã tạo {pdf.file.name}</p>
                <p className="text-muted-foreground">Mở xem trước khi in: phông chữ có thể làm ngắt trang hơi khác Word.</p>
                <a href={pdf.url} target="_blank" rel="noreferrer" className="font-semibold text-primary underline">Xem PDF</a>
                <a href={pdf.url} download={pdf.file.name} className="ml-4 font-semibold text-primary underline">Tải PDF</a>
                <button type="button" onClick={() => sendToOrder(pdf.file)} className={cn(primary, "w-full")}>
                  <Printer aria-hidden className="size-4" />In bản PDF
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => void exportPdf()} disabled={!fixConsent || exporting || fixing || (file?.size ?? 0) > REVIEW_LIMITS.fixMb * 1024 * 1024} className={cn(primary, "w-full")}>
                {exporting ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <FileText aria-hidden className="size-4" />}
                {exporting ? "Đang tạo PDF…" : "Xuất PDF"}
              </button>
            )}
            {pdfError && <p role="alert" className="text-sm font-medium text-red-700">{pdfError}</p>}
          </div>
        )}
        {doc && ai !== "ready" && <p className="text-sm text-muted-foreground">{ai === "login" ? "Đăng nhập để AI sửa tệp giúp bạn." : "AI sửa tệp chưa được bật."}</p>}
        <Link href="/order" className="inline-block text-sm font-medium text-primary underline">Quay lại đặt in</Link>
      </section>
    </div>
  );
}
