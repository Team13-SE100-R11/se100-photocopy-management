"use client";

import { AlertTriangle, CalendarClock, Lock, Plus, Save, ScrollText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { PageHero } from "@/components/layout/page-hero";
import { Field, Notice, Panel, Pill, btnPrimary, btnSoft, inputCls } from "@/components/ui-kit";
import { isLive } from "@/lib/mock-config";
import { cn } from "@/lib/utils";
import { listPoliciesAction, publishPolicyAction } from "../actions";
import { defaultPolicyValues as base, policyGroups as groups, validatePolicyValues, type PolicyValues as Values } from "../services/policy-rules";

interface PolicyVersion {
  id: string;
  code: string;
  effectiveFrom: string;
  status: "active" | "scheduled" | "retired";
  issuedBy: string;
  reason: string;
  ordersUsing: number;
  values: Values;
}

const TODAY = "2025-05-24";
const fmtDate = (iso: string) => iso.split("-").reverse().join("/");

const initial: PolicyVersion[] = [
  { id: "p2", code: "CS-2025-02", effectiveFrom: "2025-03-01", status: "active", issuedBy: "Phạm Minh Quân", reason: "Cập nhật quy định đặt cọc và lưu giữ thành phẩm", ordersUsing: 238, values: base },
  { id: "p1", code: "CS-2025-01", effectiveFrom: "2025-01-01", status: "retired", issuedBy: "Phạm Minh Quân", reason: "Chính sách ban đầu", ordersUsing: 330, values: { ...base, depositThreshold: 300_000, storageDays: 5, complaintWindow: 24 } },
];

const statusMeta = {
  active: { label: "Đang hiệu lực", tone: "green" as const },
  scheduled: { label: "Chờ hiệu lực", tone: "amber" as const },
  retired: { label: "Đã thay thế", tone: "gray" as const },
};

/** Admin tạo phiên bản chính sách mới; mỗi đơn chốt đúng một phiên bản tại thời điểm xác nhận. */
export function PolicyManager() {
  const live = isLive("pricing");
  const [versions, setVersions] = useState<PolicyVersion[]>(live ? [] : initial);
  const [selectedId, setSelectedId] = useState(live ? "" : "p2");
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Values | null>(null);
  const [date, setDate] = useState("2025-06-01");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const reload = async (selectNewest = false) => {
    const res = await listPoliciesAction();
    if (!res.ok) {
      setErrors([res.error]);
      return;
    }
    setVersions(res.data);
    if (selectNewest || !res.data.some((v) => v.id === selectedId)) setSelectedId(res.data[0]?.id ?? "");
  };

  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    void (async () => {
      const res = await listPoliciesAction();
      if (cancelled) return;
      if (!res.ok) {
        setErrors([res.error]);
        return;
      }
      setVersions(res.data);
      setSelectedId(res.data[0]?.id ?? "");
    })();
    return () => {
      cancelled = true;
    };
  }, [live]);

  const sorted = useMemo(() => [...versions].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)), [versions]);
  const selected: PolicyVersion =
    versions.find((v) => v.id === selectedId) ??
    sorted[0] ?? { id: "default", code: "Mặc định", effectiveFrom: "", status: "scheduled", issuedBy: "", reason: "Chưa có chính sách nào được ban hành", ordersUsing: 0, values: base };
  const editing = draft !== null;
  const values = editing ? draft : selected.values;

  const save = async () => {
    const list = validatePolicyValues(draft!);
    if (!live) {
      if (date <= TODAY) list.push("Ngày hiệu lực phải sau ngày hôm nay.");
      if (versions.some((v) => v.effectiveFrom === date && v.status !== "retired")) list.push("Đã có phiên bản chính sách khác có cùng ngày hiệu lực.");
    }
    if (reason.trim().length < 5) list.push("Cần ghi rõ lý do ban hành.");
    setErrors(list);
    if (list.length) return;

    if (live) {
      setSaving(true);
      const res = await publishPolicyAction({ values: draft!, reason: reason.trim() });
      setSaving(false);
      if (!res.ok) {
        setErrors([res.error]);
        return;
      }
      await reload(true);
      setDraft(null);
      setReason("");
      setMessage("Đã ban hành chính sách mới, áp dụng ngay. Đơn đã xác nhận trước đó giữ chính sách cũ.");
      return;
    }

    const no = versions.length + 1;
    const created: PolicyVersion = { id: `p${no}`, code: `CS-2025-${String(no).padStart(2, "0")}`, effectiveFrom: date, status: "scheduled", issuedBy: "Phạm Minh Quân", reason: reason.trim(), ordersUsing: 0, values: draft! };
    setVersions((vs) => [...vs, created]);
    setSelectedId(created.id);
    setDraft(null);
    setReason("");
    setMessage(`Đã ban hành chính sách ${created.code}, áp dụng từ ${fmtDate(date)}. Đơn đã xác nhận trước đó giữ chính sách cũ.`);
  };

  return (
    <>
      <PageHero
        icon={ScrollText}
        eyebrow="Chính sách kinh doanh"
        title="Chính sách kinh doanh"
        description="Quy định về đặt cọc, hủy đơn, hoàn tiền, lưu giữ thành phẩm, khiếu nại và bản quyền. Mỗi đơn chỉ áp dụng phiên bản chính sách tại thời điểm xác nhận."
        actions={
          !editing ? (
            <button type="button" onClick={() => { setDraft({ ...selected.values }); setErrors([]); setMessage(null); }} className={btnPrimary}>
              <Plus className="size-4" />
              Tạo phiên bản mới
            </button>
          ) : undefined
        }
      />

      {message && <Notice>{message}</Notice>}
      {!editing && errors.length > 0 && <Notice>{errors[0]}</Notice>}

      <div className="grid items-start gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-3">
          <h2 className="px-1 text-sm font-semibold">Các phiên bản</h2>
          {sorted.map((v) => {
            const m = statusMeta[v.status];
            const on = !editing && v.id === selected.id;
            return (
              <button
                key={v.id}
                type="button"
                disabled={editing}
                onClick={() => setSelectedId(v.id)}
                className={cn("w-full rounded-2xl bg-card p-4 text-left shadow-sm ring-1 transition-all disabled:cursor-not-allowed", on ? "ring-2 ring-primary" : "ring-foreground/8")}
              >
                <span className="flex items-center justify-between gap-2">
                  <b className="font-mono text-sm">{v.code}</b>
                  <Pill tone={m.tone}>{m.label}</Pill>
                </span>
                <span className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarClock className="size-3.5" />Hiệu lực từ {fmtDate(v.effectiveFrom)}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{v.ordersUsing} đơn đã chốt • {v.issuedBy}</span>
                <span className="mt-1 block text-xs">{v.reason}</span>
              </button>
            );
          })}
        </aside>

        <div className="space-y-5">
          {!editing && selected.id !== "default" && selected.status !== "scheduled" && (
            <p className="flex items-center gap-2 rounded-xl bg-muted/70 px-4 py-3 text-sm text-muted-foreground">
              <Lock className="size-4 shrink-0" />
              Phiên bản {selected.code} đã áp dụng cho đơn nên không sửa được. Muốn thay đổi, hãy tạo phiên bản mới.
            </p>
          )}

          {editing && (
            <Panel icon={CalendarClock} title="Thông tin ban hành">
              <div className="grid gap-4 sm:grid-cols-2">
                {!live && <Field label="Áp dụng từ ngày" htmlFor="pol-date"><input id="pol-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>}
                <Field label="Lý do ban hành" htmlFor="pol-reason"><input id="pol-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: Tăng thời gian giữ thành phẩm" className={inputCls} /></Field>
              </div>
            </Panel>
          )}

          {groups.map((g) => (
            <Panel key={g.title} title={g.title}>
              <ul className="divide-y divide-border">
                {g.rules.map((r) => (
                  <li key={r.key} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0 flex-1 basis-64">
                      <label htmlFor={`rule-${r.key}`} className="font-medium">{r.label}</label>
                      {r.hint && <p className="text-xs text-muted-foreground">{r.hint}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        id={`rule-${r.key}`}
                        type="number"
                        min={0}
                        disabled={!editing}
                        value={Number.isNaN(values[r.key]) ? "" : values[r.key]}
                        onChange={(e) => setDraft((d) => (d ? { ...d, [r.key]: e.target.value === "" ? NaN : Number(e.target.value) } : d))}
                        className={cn(inputCls, "h-9 w-32 text-right tabular-nums")}
                      />
                      <span className="w-24 text-xs text-muted-foreground">{r.unit}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          ))}

          <Panel title="Quy tắc cố định">
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              <li>• Phí phần đã in = số bản đạt × đơn giá đã chốt + gia công đã làm.</li>
              <li>• Tiền hoàn không âm và không vượt số tiền đã thanh toán.</li>
              <li>• Đơn in lại do lỗi cửa hàng được xếp đầu hàng đợi.</li>
              <li>• Ngoại lệ so với chính sách phải do Admin duyệt và có lý do.</li>
            </ul>
          </Panel>

          {editing && (
            <div className="space-y-3">
              {errors.length > 0 && (
                <ul role="alert" className="space-y-1 rounded-xl bg-red-50 p-4 text-sm font-medium text-red-800 ring-1 ring-red-200">
                  {errors.map((e) => (
                    <li key={e} className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{e}</li>
                  ))}
                </ul>
              )}
              <div className="flex gap-2">
                <button type="button" onClick={() => void save()} disabled={saving} className={btnPrimary}><Save className="size-4" />{saving ? "Đang lưu..." : "Ban hành phiên bản mới"}</button>
                <button type="button" onClick={() => { setDraft(null); setErrors([]); }} className={btnSoft}>Hủy</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
