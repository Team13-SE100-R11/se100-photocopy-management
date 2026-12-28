"use client";

import { CheckCircle2, Download, FileText, Info, Loader2, LogIn, PowerOff, Printer, ShieldCheck, Undo2, UploadCloud, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { StepState } from "@/components/layout/timeline";
import { cn } from "@/lib/utils";
import { IntakeSection, Segment } from "@/modules/orders/components/intake-section";
import {
  AI_CONSENT,
  applyOps,
  checkDocxFile,
  describeMargins,
  describeOp,
  FORMAT_PRESETS,
  FormatError,
  formattedName,
  handOffToOrder,
  MAX_DOCX_MB,
  readDocx,
  requestPlan,
  SAMPLE_PLAN,
  takeAssistantFile,
  readLayout,
  type FormatPreset,
  type DocLayout,
  type PresetId,
} from "../services";
import type { DocOutline, FormatOp, FormatPlan } from "../types";
import { PagePreview } from "./page-preview";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8";
/** Chữ mẫu cho khung xem trước khi chưa có đề xuất */
const SAMPLE_TEXT = [
  "Chương 1. Mở đầu",
  "Phần này giới thiệu bối cảnh, lý do chọn đề tài và mục tiêu cần đạt được.",
  "1.1. Mục tiêu",
  "Trình bày rõ phạm vi, đối tượng và phương pháp thực hiện của tài liệu.",
  "Các chương sau phân tích yêu cầu, thiết kế và đánh giá kết quả.",
].map((text, id) => ({ id, text, style: "Normal", inTable: false }));
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary/10 px-4 text-sm font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50";

const SAMPLE_STYLES = new Map([[0, "heading1"], [2, "heading2"]]);

type Proposal = { outline: DocOutline; plan: FormatPlan; layout: DocLayout };

function Notice({ icon: Icon, title, text, children }: { icon: typeof PowerOff; title: string; text: string; children: React.ReactNode }) {
  return (
    <section className={cn(card, "grid place-items-center gap-3 px-6 py-12 text-center")}>
      <span className="grid size-14 place-items-center rounded-2xl bg-tile text-primary"><Icon aria-hidden className="size-7" /></span>
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="max-w-md text-sm text-muted-foreground">{text}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">{children}</div>
    </section>
  );
}

/** Trang giấy nhỏ vẽ đúng tỷ lệ lề của mẫu */
function PresetThumb({ preset }: { preset: FormatPreset }) {
  const m = preset.page.marginsCm;
  return (
    <span aria-hidden className="relative block aspect-[21/29.7] w-12 shrink-0 rounded-[3px] bg-white shadow-sm ring-1 ring-black/10">
      <span
        className="absolute flex flex-col justify-between"
        style={{ left: `${(m.left / 21) * 100}%`, right: `${(m.right / 21) * 100}%`, top: `${(m.top / 29.7) * 100}%`, bottom: `${(m.bottom / 29.7) * 100}%` }}
      >
        <span className="h-1 w-3/5 rounded-full bg-primary" />
        {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className={cn("h-0.5 rounded-full bg-slate-300", i === 5 && "w-2/3")} />)}
      </span>
    </span>
  );
}

export function FormatAssistant({ access }: { access: "ready" | "login" | "off" }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [presetId, setPresetId] = useState<PresetId>("course-report");
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<"plan" | "apply" | null>(null);
  const [error, setError] = useState<FormatError | null>(null);
  const [disabled, setDisabled] = useState(access === "off");
  const [dragging, setDragging] = useState(false);
  const [view, setView] = useState<"before" | "after">("after");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [output, setOutput] = useState<{ file: File; url: string } | null>(null);
  // Bỏ kết quả về muộn khi khách đã đổi tệp, mẫu hoặc yêu cầu
  const run = useRef(0);
  // Tệp đơn đặt in gửi sang. Khách chọn tệp khác thì kết quả không được thay tệp này trong đơn
  const sentFile = useRef<File | null>(null);

  // Next giữ trang này ở nền khi khách sang trang khác, nên chỉ hủy tệp kết quả khi có kết quả mới
  const showOutput = (next: { file: File; url: string } | null) => {
    if (output) URL.revokeObjectURL(output.url);
    setOutput(next);
  };

  const reset = () => {
    run.current += 1;
    setBusy(null);
    setError(null);
    setProposal(null);
    showOutput(null);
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

  // Tệp gửi sang từ trang đặt in
  const chooseRef = useRef<(f: File) => void>(() => {});
  useEffect(() => {
    chooseRef.current = chooseFile;
  });
  useEffect(() => {
    const t = setTimeout(() => {
      const sent = takeAssistantFile();
      if (!sent) return;
      sentFile.current = sent;
      chooseRef.current(sent);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const propose = async () => {
    if (!file || !consent) return;
    reset();
    const current = run.current;
    setBusy("plan");
    try {
      const [outline, layout] = await Promise.all([readDocx(file), readLayout(file)]);
      if (current !== run.current) return;
      const suggested = await requestPlan({ outline, presetId, note: note.trim() });
      const plan = { ...suggested, ops: suggested.ops.filter((o) => !(layout.numberedInHeader && o.op.type === "pageNumber")) };
      if (current !== run.current) return;
      setProposal({ outline, plan, layout });
      setPicked(new Set(plan.ops.map((_, i) => i)));
      setView("after");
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
      showOutput({ file: result, url: URL.createObjectURL(result) });
    } catch (e) {
      if (current === run.current) fail(e);
    } finally {
      if (current === run.current) setBusy(null);
    }
  };

  const toggle = (index: number) => {
    showOutput(null);
    setPicked((old) => {
      const next = new Set(old);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  };

  const sendToOrder = (which: File) => {
    const sent = sentFile.current;
    const same = !!sent && !!file && (file === sent || (file.name === sent.name && file.size === sent.size && file.lastModified === sent.lastModified));
    handOffToOrder(which, same);
    router.push("/order");
  };

  if (disabled)
    return (
      <Notice icon={PowerOff} title="Trợ lý định dạng chưa được bật" text="Bạn vẫn đặt in bằng tệp gốc như bình thường.">
        <Link href="/order" className={primary}>Đặt in</Link>
      </Notice>
    );
  if (access === "login")
    return (
      <Notice icon={LogIn} title="Đăng nhập để dùng trợ lý" text="Mỗi tài khoản có 5 lượt một giờ, 20 lượt một ngày.">
        <Link href="/login" className={primary}>Đăng nhập</Link>
        <Link href="/order" className={secondary}>Đặt in bằng tệp gốc</Link>
      </Notice>
    );

  const preset = FORMAT_PRESETS.find((p) => p.id === presetId) ?? FORMAT_PRESETS[0];
  const pageOp = chosen.find((o) => o.type === "setPage");
  const bodyOp = chosen.find((o) => o.type === "setBody");
  const numberOp = chosen.find((o) => o.type === "pageNumber");
  const styleOf = new Map(chosen.flatMap((o) => (o.type === "setStyle" ? o.paragraphIds.map((id) => [id, o.style] as const) : [])));
  const after = proposal && {
    ...proposal.outline.page,
    ...(pageOp && {
      widthCm: pageOp.paper === "A4" ? (pageOp.orientation === "portrait" ? 21 : 29.7) : pageOp.orientation === "portrait" ? 29.7 : 42,
      heightCm: pageOp.paper === "A4" ? (pageOp.orientation === "portrait" ? 29.7 : 21) : pageOp.orientation === "portrait" ? 42 : 29.7,
      marginsCm: pageOp.marginsCm,
    }),
  };

  // Mốc đầu tiên chưa xong là mốc đang làm
  const done = [!!file, !!file, !!proposal, !!output];
  const step = (i: number): StepState => (done[i] ? "done" : i === done.indexOf(false) ? "current" : "pending");

  return (
    <div className="space-y-5">
      {SAMPLE_PLAN && (
        <p className="flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          Đang dùng đề xuất theo mẫu. Yêu cầu thêm chưa được áp dụng.
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-5">
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              void propose();
            }}
          >
            <IntakeSection step="1" state={step(0)} title="Chọn tệp Word" subtitle={`.docx • tối đa ${MAX_DOCX_MB} MB`}>
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  chooseFile(e.dataTransfer.files[0]);
                }}
                className={cn(
                  "flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed p-5 transition-colors focus-within:ring-2 focus-within:ring-ring",
                  dragging ? "border-primary bg-primary/10" : "border-primary/25 bg-primary/5 hover:border-primary/50",
                )}
              >
                <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
                  {file ? <FileText aria-hidden className="size-7" /> : <UploadCloud aria-hidden className="size-7" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{file ? file.name : "Kéo thả hoặc chọn tệp"}</span>
                  {file && <span className="text-sm font-medium text-primary">Đổi tệp</span>}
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
            </IntakeSection>

            <IntakeSection step="2" state={step(1)} title="Chọn mẫu" subtitle="">
              <div role="radiogroup" aria-label="Mẫu định dạng" className="grid gap-3 xl:grid-cols-3">
                {FORMAT_PRESETS.map((p) => (
                  <label
                    key={p.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-2xl p-3 transition-colors focus-within:ring-2 focus-within:ring-ring",
                      presetId === p.id ? "bg-primary/8 ring-2 ring-primary" : "bg-muted/50 ring-1 ring-foreground/8 hover:bg-primary/5",
                    )}
                  >
                    <input
                      type="radio"
                      name="preset"
                      checked={presetId === p.id}
                      onChange={() => {
                        reset();
                        setPresetId(p.id);
                      }}
                      className="sr-only"
                    />
                    <PresetThumb preset={p} />
                    <span className="min-w-0 text-sm">
                      <span className="block font-semibold">{p.name}</span>
                      <span className="block text-xs text-muted-foreground">{p.description}</span>
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {preset.note} Nguồn:{" "}
                {preset.source.url ? (
                  <a href={preset.source.url} target="_blank" rel="noreferrer" className="underline">{preset.source.title}</a>
                ) : (
                  preset.source.title
                )}
                .
              </p>
              <label className="mt-4 block">
                <span className="mb-1.5 flex justify-between text-sm font-semibold">
                  Yêu cầu thêm
                  <span className="text-xs font-normal text-muted-foreground tabular-nums">{note.length}/500</span>
                </span>
                <textarea
                  value={note}
                  onChange={(e) => {
                    reset();
                    setNote(e.target.value);
                  }}
                  maxLength={500}
                  rows={2}
                  placeholder="Không bắt buộc. Ví dụ: lề trái 3,5 cm, chữ cỡ 14"
                  className="w-full rounded-xl bg-muted p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
            </IntakeSection>

            <IntakeSection step="3" state={step(2)} title="Nhận đề xuất" subtitle="">
              <div className="rounded-xl bg-muted/60 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck aria-hidden className="size-4 text-primary" />{AI_CONSENT.title}</p>
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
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
              {error && (
                <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">
                  {error.message} {error.code === "login" && <Link href="/login" className="underline">Đăng nhập</Link>}
                </p>
              )}
              <button type="submit" disabled={!file || !consent || !!busy} className={cn(primary, "mt-4 w-full sm:w-auto")}>
                {busy === "plan" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Wand2 aria-hidden className="size-4" />}
                {busy === "plan" ? "Đang xử lý…" : "Xem đề xuất"}
              </button>
            </IntakeSection>
          </form>

          <IntakeSection
            step="4"
            state={step(3)}
            last
            title="Duyệt thay đổi"
            subtitle={proposal ? proposal.plan.summary : ""}
            aside={
              proposal && proposal.plan.ops.length > 0 && (
                <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">{chosen.length}/{proposal.plan.ops.length} mục</span>
              )
            }
          >
            {!proposal ? (
              <p role="status" className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                {busy === "plan" && <Loader2 aria-hidden className="size-4 animate-spin text-primary" />}
                {busy === "plan" ? "Đang đọc tệp và chuẩn bị đề xuất…" : "Chưa có đề xuất"}
              </p>
            ) : proposal.plan.ops.length === 0 ? (
              <p className="rounded-xl bg-emerald-50 p-4 text-sm font-medium text-emerald-800">Tài liệu đã đúng mẫu, không cần thay đổi.</p>
            ) : (
              <div role="region" aria-label="Thay đổi được đề xuất">
                <ul className="space-y-2">
                  {proposal.plan.ops.map(({ op, reason }, i) => {
                    const text = describeOp(op);
                    return (
                      <li key={i}>
                        <label className={cn("flex cursor-pointer gap-3 rounded-xl p-3 transition-colors", picked.has(i) ? "bg-primary/5 ring-1 ring-primary/30" : "bg-muted/50 opacity-70 ring-1 ring-foreground/8")}>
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
              </div>
            )}
          </IntakeSection>
        </div>

        <aside aria-label="Xem trước" className={cn(card, "space-y-4 lg:sticky lg:top-20")}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Xem trước</h2>
            {!proposal && <span className="truncate text-sm text-muted-foreground">{preset.name}</span>}
          </div>
          {proposal && after ? (
            <>
              <Segment label="Trước hoặc sau" value={view} onChange={setView} options={[{ value: "before", label: "Trước" }, { value: "after", label: "Sau" }]} />
              {view === "before" ? (
                <PagePreview page={proposal.outline.page} layout={proposal.layout.paragraphs} paragraphs={proposal.outline.paragraphs} />
              ) : (
                <PagePreview page={after} body={bodyOp} styleOf={styleOf} layout={proposal.layout.paragraphs} pageNumber={proposal.layout.coverUnnumbered ? undefined : numberOp?.position} paragraphs={proposal.outline.paragraphs} />
              )}
              <p className="text-xs text-muted-foreground">Lề {describeMargins((view === "before" ? proposal.outline.page : after).marginsCm)}</p>
              {output ? (
                <div className="space-y-2">
                  <p role="status" className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                    <CheckCircle2 aria-hidden className="size-5 shrink-0" />
                    <span className="min-w-0 break-all">Đã tạo {output.file.name}</span>
                  </p>
                  <button type="button" onClick={() => sendToOrder(output.file)} className={cn(primary, "w-full")}><Printer aria-hidden className="size-4" />Đưa vào đơn in</button>
                  <a href={output.url} download={output.file.name} className={cn(secondary, "w-full")}><Download aria-hidden className="size-4" />Tải tệp mới</a>
                </div>
              ) : (
                <button type="button" onClick={() => void apply()} disabled={!chosen.length || !!busy} className={cn(primary, "w-full")}>
                  {busy === "apply" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <CheckCircle2 aria-hidden className="size-4" />}
                  {busy === "apply" ? "Đang áp dụng…" : `Áp dụng ${chosen.length} thay đổi`}
                </button>
              )}
            </>
          ) : (
            <PagePreview
              page={{ widthCm: 21, heightCm: 29.7, marginsCm: preset.page.marginsCm }}
              body={preset.body}
              styleOf={SAMPLE_STYLES}
              pageNumber={preset.pageNumber.position}
              paragraphs={SAMPLE_TEXT}
            />
          )}
          {file && (
            <button type="button" onClick={() => sendToOrder(file)} className="mx-auto flex min-h-11 items-center gap-2 text-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              <Undo2 aria-hidden className="size-4" />Dùng tệp gốc
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
