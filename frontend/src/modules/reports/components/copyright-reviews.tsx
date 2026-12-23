"use client";

import { CheckCircle2, FileCheck2, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { EmptyState, Field, Notice, Panel, Pill, Table, btnPrimary, btnSoft, inputCls, rowCls } from "@/components/ui-kit";
import { decideReviewAction, listReviewsAction } from "../actions";
import {
  needsAdmin,
  resultLabel,
  sourceLabel,
  type CopyrightReview,
  type ReviewDecision,
  type SourceType,
} from "../services/copyright-review";
import { restrictionLabel } from "../services/copyright";

const failed = { ok: false as const, error: "Không kết nối được dữ liệu. Vui lòng thử lại." };
const blank = { source: "book" as SourceType, total: "", license: "", note: "" };

/** Duyệt bản quyền từng tài liệu trên dữ liệu thật; tệp trùng danh mục hạn chế được hệ thống tự đưa vào đây. */
export function CopyrightReviews({ role }: { role: "admin" | "staff" }) {
  const [reviews, setReviews] = useState<CopyrightReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pick, setPick] = useState("");
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    const r = await listReviewsAction().catch(() => failed);
    setError(r.ok ? null : r.error);
    if (r.ok) setReviews(r.data);
  }, []);

  useEffect(() => {
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);

  // Nhân viên không xử lý được tài liệu đã chuyển Admin
  const open = (reviews ?? []).filter((r) => r.result === "pending" || (r.result === "need_approval" && role === "admin"));
  const done = (reviews ?? []).filter((r) => !open.includes(r));
  const current = open.find((r) => r.id === pick) ?? open[0];
  const total = f.total ? Number(f.total) : null;
  const badTotal = !!current && total !== null && total < current.requestedPages;
  const ratio = current && total && !badTotal ? Math.round((current.requestedPages / total) * 1000) / 10 : null;
  const overLimit = !!current && role === "staff" && needsAdmin(current, f.source, total, f.license);

  const decide = async (result: ReviewDecision) => {
    if (!current || busy) return;
    setBusy(true);
    const r = await decideReviewAction({ id: current.id, result, source: f.source, totalPages: total, license: f.license, note: f.note }).catch(() => failed);
    if (r.ok) {
      setMessage(`${current.fileName}: ${resultLabel[result].text.toLowerCase()}.`);
      setF(blank);
      setPick("");
      await reload();
    } else {
      setMessage(null);
      setError(r.error);
    }
    setBusy(false);
  };

  if (reviews === null && !error) return <p className="text-sm text-muted-foreground">Đang tải tài liệu cần duyệt…</p>;

  return (
    <>
      {error && <Notice tone="error">{error}</Notice>}
      {message && <Notice tone="success">{message}</Notice>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Panel icon={ShieldCheck} title={`Cần duyệt (${open.length})`}>
          {!current ? (
            <EmptyState icon={CheckCircle2}>Không có tài liệu nào chờ duyệt.</EmptyState>
          ) : (
            <div className="space-y-4">
              <Field label="Tài liệu" htmlFor="rv-file">
                <select id="rv-file" value={current.id} onChange={(e) => { setPick(e.target.value); setF(blank); }} className={inputCls}>
                  {open.map((r) => <option key={r.id} value={r.id}>{r.orderCode} – {r.fileName}</option>)}
                </select>
              </Field>
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                In {current.requestedPages} trang, trùng “{current.materialTitle ?? "tài liệu đã xóa khỏi danh mục"}”
                {current.restriction && ` (${restrictionLabel[current.restriction].toLowerCase()}${current.maxRatio ? ` ${current.maxRatio}%` : ""})`}
                {current.note && <span className="mt-1 block">Ghi chú: {current.note}</span>}
              </p>
              <Field label="Loại tài liệu" htmlFor="rv-source">
                <select id="rv-source" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value as SourceType })} className={inputCls}>
                  {(Object.keys(sourceLabel) as SourceType[]).map((s) => <option key={s} value={s}>{sourceLabel[s]}</option>)}
                </select>
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Tổng số trang của sách" htmlFor="rv-total">
                  <input id="rv-total" type="number" min={current.requestedPages} value={f.total} onChange={(e) => setF({ ...f, total: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Số giấy phép" htmlFor="rv-license">
                  <input id="rv-license" maxLength={100} value={f.license} onChange={(e) => setF({ ...f, license: e.target.value })} className={inputCls} />
                </Field>
              </div>
              <Field label="Ghi chú, lý do từ chối" htmlFor="rv-note">
                <input id="rv-note" maxLength={500} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className={inputCls} />
              </Field>
              {badTotal && <p role="alert" className="text-sm font-medium text-red-700">Tổng số trang phải từ {current.requestedPages} trở lên.</p>}
              {ratio !== null && <p className="text-sm">Tỷ lệ sao chép: <b>{ratio.toLocaleString("vi-VN")}%</b></p>}
              {overLimit && !badTotal && <p className="text-sm font-medium text-amber-800">Vượt ngưỡng nhân viên được duyệt. Nhập giấy phép hoặc chuyển Admin.</p>}
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy || badTotal || overLimit} onClick={() => decide("allowed")} className={btnPrimary}>Cho in</button>
                {role === "staff" && <button type="button" disabled={busy || badTotal} onClick={() => decide("need_approval")} className={btnSoft}>Chuyển Admin</button>}
                <button type="button" disabled={busy || badTotal || !f.note.trim()} onClick={() => decide("rejected")} className={btnSoft}>Từ chối</button>
              </div>
            </div>
          )}
        </Panel>

        <Panel title="Đã xử lý">
          {done.length === 0 ? (
            <EmptyState icon={FileCheck2}>Chưa có kết quả nào.</EmptyState>
          ) : (
            <Table head={[{ label: "Đơn" }, { label: "Tài liệu" }, { label: "Kết quả" }]} min={520}>
              {done.map((r) => (
                <tr key={r.id} className={rowCls}>
                  <td className="px-3 py-3 font-mono text-xs font-medium">{r.orderCode}</td>
                  <td className="px-3 py-3">
                    <span>
                      <span className="block">{r.fileName}</span>
                      <span className="block text-xs text-muted-foreground">
                        {r.requestedPages} trang{r.ratio !== null && ` • ${r.ratio.toLocaleString("vi-VN")}%`}{r.license && ` • Giấy phép ${r.license}`}
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <span>
                      <Pill tone={resultLabel[r.result].tone}>{resultLabel[r.result].text}</Pill>
                      {r.note && <span className="mt-1 block text-xs text-muted-foreground">{r.note}</span>}
                    </span>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
