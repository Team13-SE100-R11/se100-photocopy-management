"use client";

import { CheckCircle2, Download, FileText, Info, Loader2, PowerOff, Printer, Undo2, Upload, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  AI_CONSENT,
  applyOps,
  checkDocxFile,
  describeMargins,
  describeOp,
  FORMAT_PRESETS,
  FormatError,
  formattedName,
  formattingEnabled,
  handOffToOrder,
  MAX_DOCX_MB,
  readDocx,
  requestPlan,
  SAMPLE_ENGINE,
  type PresetId,
} from "../services";
import type { DocOutline, FormatOp, FormatPlan } from "../types";
import { PagePreview } from "./page-preview";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8";
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary/10 px-4 text-sm font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50";

type Proposal = { outline: DocOutline; plan: FormatPlan };

function Disabled() {
  return (
    <section className={cn(card, "grid place-items-center gap-2 p-10 text-center")}>
      <PowerOff aria-hidden className="size-8 text-muted-foreground" />
      <h2 className="text-lg font-bold">Trợ lý định dạng chưa được bật</h2>
      <p className="max-w-md text-sm text-muted-foreground">Bạn vẫn đặt in bằng tệp gốc như bình thường.</p>
      <Link href="/order" className={primary}>Đặt in</Link>
    </section>
  );
}

export function FormatAssistant() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [presetId, setPresetId] = useState<PresetId>("course-report");
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<"plan" | "apply" | null>(null);
  const [error, setError] = useState<FormatError | null>(null);
  const [disabled, setDisabled] = useState(false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [output, setOutput] = useState<{ file: File; url: string } | null>(null);
  // Bỏ kết quả về muộn khi khách đã đổi tệp, mẫu hoặc yêu cầu
  const run = useRef(0);

  useEffect(() => () => {
    if (output) URL.revokeObjectURL(output.url);
  }, [output]);

  const reset = () => {
    run.current += 1;
    setBusy(null);
    setError(null);
    setProposal(null);
    setOutput(null);
  };

  const fail = (e: unknown) => {
    const err = e instanceof FormatError ? e : new FormatError("Có lỗi khi xử lý tệp. Vui lòng thử lại.");
    if (err.code === "disabled") setDisabled(true);
    else setError(err);
  };

  const chooseFile = (next: File | undefined) => {
    if (!next) return;
    reset();
    const problem = checkDocxFile(next);
    setFile(problem ? null : next);
    if (problem) setError(new FormatError(problem, "invalid"));
  };

  const propose = async () => {
    if (!file || !consent) return;
    reset();
    const current = run.current;
    setBusy("plan");
    try {
      const outline = await readDocx(file);
      const plan = await requestPlan({ outline, presetId, note: note.trim() });
      if (current !== run.current) return;
      setProposal({ outline, plan });
      setPicked(new Set(plan.ops.map((_, i) => i)));
    } catch (e) {
      if (current === run.current) fail(e);
    } finally {
      if (current === run.current) setBusy(null);
    }
  };

  const chosen: FormatOp[] = proposal?.plan.ops.filter((_, i) => picked.has(i)).map((o) => o.op) ?? [];

  const apply = async () => {
    if (!file || !chosen.length) return;
    const current = ++run.current;
    setBusy("apply");
    setError(null);
    try {
      const blob = await applyOps(file, chosen);
      if (current !== run.current) return;
      const result = new File([blob], formattedName(file.name), { type: DOCX });
      setOutput({ file: result, url: URL.createObjectURL(result) });
    } catch (e) {
      if (current === run.current) fail(e);
    } finally {
      if (current === run.current) setBusy(null);
    }
  };

  const toggle = (index: number) => {
    setOutput(null);
    setPicked((old) => {
      const next = new Set(old);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  };

  const sendToOrder = (which: File) => {
    handOffToOrder(which);
    router.push("/order");
  };

  if (disabled || !formattingEnabled()) return <Disabled />;

  const pageOp = chosen.find((o) => o.type === "setPage");
  const bodyOp = chosen.find((o) => o.type === "setBody");
  const numberOp = chosen.find((o) => o.type === "pageNumber");
  const headingIds = chosen.flatMap((o) => (o.type === "setStyle" && o.style.startsWith("heading") ? o.paragraphIds : []));
  const after = proposal && {
    ...proposal.outline.page,
    ...(pageOp && {
      widthCm: pageOp.paper === "A4" ? (pageOp.orientation === "portrait" ? 21 : 29.7) : pageOp.orientation === "portrait" ? 29.7 : 42,
      heightCm: pageOp.paper === "A4" ? (pageOp.orientation === "portrait" ? 29.7 : 21) : pageOp.orientation === "portrait" ? 42 : 29.7,
      marginsCm: pageOp.marginsCm,
    }),
  };

  return (
    <div className="space-y-5">
      {SAMPLE_ENGINE && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          Đang chạy bằng dữ liệu mẫu: đề xuất và hình xem trước chỉ để minh họa, ô yêu cầu thêm chưa được dùng, tệp tải về vẫn giống tệp gốc.
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <form
          className={cn(card, "space-y-5")}
          onSubmit={(e) => {
            e.preventDefault();
            void propose();
          }}
        >
          <div>
            <h2 className="mb-2 font-bold">1. Chọn tệp Word</h2>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 p-4 focus-within:ring-2 focus-within:ring-ring">
              {file ? <FileText aria-hidden className="size-6 shrink-0 text-primary" /> : <Upload aria-hidden className="size-6 shrink-0 text-primary" />}
              <span className="min-w-0 text-sm">
                <span className="block truncate font-semibold">{file ? file.name : "Chọn tệp .docx"}</span>
                <span className="text-xs text-muted-foreground">{file ? "Bấm để đổi tệp" : `Tối đa ${MAX_DOCX_MB} MB`}</span>
              </span>
              <input
                type="file"
                accept=".docx"
                aria-label="Chọn tệp Word"
                className="sr-only"
                onChange={(e) => {
                  chooseFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          <fieldset>
            <legend className="mb-2 font-bold">2. Chọn mẫu</legend>
            <div className="space-y-2">
              {FORMAT_PRESETS.map((p) => (
                <label key={p.id} className={cn("flex cursor-pointer gap-3 rounded-xl p-3 ring-1", presetId === p.id ? "bg-primary/5 ring-2 ring-primary" : "ring-foreground/10")}>
                  <input
                    type="radio"
                    name="preset"
                    checked={presetId === p.id}
                    onChange={() => {
                      reset();
                      setPresetId(p.id);
                    }}
                    className="mt-1 accent-[var(--primary)]"
                  />
                  <span className="text-sm">
                    <span className="block font-semibold">{p.name}</span>
                    <span className="block text-xs text-muted-foreground">{p.description}</span>
                  </span>
                </label>
              ))}
            </div>
            {FORMAT_PRESETS.filter((p) => p.id === presetId).map((p) => (
              <p key={p.id} className="mt-2 text-xs text-muted-foreground">
                {p.note} Nguồn:{" "}
                {p.source.url ? (
                  <a href={p.source.url} target="_blank" rel="noreferrer" className="underline">{p.source.title}</a>
                ) : (
                  p.source.title
                )}
                .
              </p>
            ))}
          </fieldset>

          <label className="block">
            <span className="mb-2 block font-bold">3. Yêu cầu thêm (không bắt buộc)</span>
            <textarea
              value={note}
              onChange={(e) => {
                reset();
                setNote(e.target.value);
              }}
              maxLength={500}
              rows={3}
              placeholder="Ví dụ: lề trái 3,5 cm, chữ cỡ 14"
              className="w-full rounded-xl bg-muted p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <span className="block text-right text-xs text-muted-foreground">{note.length}/500</span>
          </label>

          <div className="rounded-xl bg-muted/60 p-3">
            <p className="text-sm font-semibold">{AI_CONSENT.title}</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
              {AI_CONSENT.points.map((p) => <li key={p}>{p}</li>)}
            </ul>
            <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => {
                  reset();
                  setConsent(e.target.checked);
                }}
                className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
              />
              {AI_CONSENT.checkbox}
            </label>
            <p className="mt-2 text-xs text-muted-foreground">{AI_CONSENT.decline}</p>
          </div>

          <button type="submit" disabled={!file || !consent || !!busy} className={cn(primary, "w-full")}>
            {busy === "plan" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Wand2 aria-hidden className="size-4" />}
            {busy === "plan" ? "Đang xử lý…" : "Xem đề xuất"}
          </button>
        </form>

        <div className="space-y-5">
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm font-medium text-red-700">
              {error.message} {error.code === "login" && <Link href="/login" className="underline">Đăng nhập</Link>}
            </p>
          )}

          {!proposal && (
            <section role="status" className={cn(card, "grid place-items-center gap-2 p-10 text-center text-sm text-muted-foreground")}>
              {busy === "plan" ? <Loader2 aria-hidden className="size-8 animate-spin text-primary" /> : <Wand2 aria-hidden className="size-8 text-primary" />}
              {busy === "plan" ? "Đang đọc tệp và chuẩn bị đề xuất…" : "Các thay đổi được đề xuất sẽ hiện ở đây. Tệp gốc luôn được giữ nguyên."}
            </section>
          )}

          {proposal && after && (
            <>
              <section aria-label="Thay đổi được đề xuất" className={card}>
                <h2 className="font-bold">Thay đổi được đề xuất</h2>
                <p className="text-sm text-muted-foreground">{proposal.plan.summary} Bỏ chọn mục bạn không muốn.</p>
                {proposal.plan.ops.length === 0 && <p className="mt-3 text-sm">Tài liệu đã đúng mẫu, không cần thay đổi.</p>}
                <ul className="mt-3 space-y-2">
                  {proposal.plan.ops.map(({ op, reason }, i) => {
                    const text = describeOp(op);
                    return (
                      <li key={i}>
                        <label className="flex cursor-pointer gap-3 rounded-xl p-3 ring-1 ring-foreground/10">
                          <input type="checkbox" checked={picked.has(i)} onChange={() => toggle(i)} className="mt-1 size-4 shrink-0 accent-[var(--primary)]" />
                          <span className="min-w-0 text-sm">
                            <span className="block font-semibold">{text.title}</span>
                            <span className="block">{text.detail}</span>
                            <span className="block text-xs text-muted-foreground">Lý do: {reason}</span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section aria-label="So sánh trước và sau" className={card}>
                <h2 className="mb-3 font-bold">So sánh trước và sau</h2>
                <div className="grid grid-cols-2 gap-4">
                  <PagePreview label="Trước" page={proposal.outline.page} headingIds={[]} paragraphs={proposal.outline.paragraphs} />
                  <PagePreview label="Sau" page={after} body={bodyOp} headingIds={headingIds} pageNumber={numberOp?.position} paragraphs={proposal.outline.paragraphs} />
                </div>
                <dl className="mt-3 space-y-1 text-xs text-muted-foreground">
                  <div><dt className="inline font-semibold">Lề trước: </dt><dd className="inline">{describeMargins(proposal.outline.page.marginsCm)}</dd></div>
                  <div><dt className="inline font-semibold">Lề sau: </dt><dd className="inline">{describeMargins(after.marginsCm)}</dd></div>
                </dl>
              </section>

              {!output ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void apply()} disabled={!chosen.length || !!busy} className={primary}>
                    {busy === "apply" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <CheckCircle2 aria-hidden className="size-4" />}
                    {busy === "apply" ? "Đang áp dụng…" : `Áp dụng ${chosen.length} thay đổi`}
                  </button>
                  <button type="button" onClick={() => file && sendToOrder(file)} className={secondary}>
                    <Undo2 aria-hidden className="size-4" />Dùng lại tệp gốc
                  </button>
                </div>
              ) : (
                <section className={cn(card, "space-y-3")}>
                  <p role="status" className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                    <CheckCircle2 aria-hidden className="size-5 shrink-0" />
                    <span className="min-w-0 break-all">Đã tạo {output.file.name}</span>
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    <a href={output.url} download={output.file.name} className={primary}><Download aria-hidden className="size-4" />Tải tệp mới</a>
                    <button type="button" onClick={() => sendToOrder(output.file)} className={secondary}><Printer aria-hidden className="size-4" />Đưa vào đơn in</button>
                    <button type="button" onClick={() => file && sendToOrder(file)} className={secondary}><Undo2 aria-hidden className="size-4" />Dùng lại tệp gốc</button>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
