"use client";

import { AlertTriangle, CalendarClock, Lock, Plus, Save, ScrollText } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHero } from "@/components/layout/page-hero";
import { Field, Notice, Panel, Pill, btnPrimary, btnSoft, inputCls } from "@/components/ui-kit";
import { cn } from "@/lib/utils";

interface Rule {
  key: string;
  label: string;
  unit: string;
  hint?: string;
}

const groups: { title: string; rules: Rule[] }[] = [
  {
    title: "Đặt cọc và thanh toán",
    rules: [
      { key: "depositThreshold", label: "Đơn trên mức này phải đặt cọc", unit: "đ" },
      { key: "depositPct", label: "Tỷ lệ đặt cọc", unit: "%" },
      { key: "noShowPrepay", label: "Số lần bỏ đơn phải trả trước 100%", unit: "lần" },
      { key: "quoteHold", label: "Thời gian giữ báo giá", unit: "phút" },
      { key: "qrValid", label: "Hiệu lực mã VietQR", unit: "phút" },
      { key: "qrRegen", label: "Số lần tạo lại mã VietQR tối đa", unit: "lần" },
      { key: "autoCancel", label: "Tự hủy đơn chưa xác nhận hoặc chưa cọc sau", unit: "giờ" },
    ],
  },
  {
    title: "Hủy đơn và hoàn tiền",
    rules: [
      { key: "unprintedCancelFee", label: "Phí hủy đơn chưa in", unit: "đ" },
      { key: "staffRefundLimit", label: "Nhân viên được duyệt hoàn tiền đến", unit: "đ", hint: "Trên mức này phải chuyển Admin duyệt." },
    ],
  },
  {
    title: "Lưu giữ thành phẩm",
    rules: [
      { key: "storageDays", label: "Giữ thành phẩm tại quầy", unit: "ngày" },
      { key: "reminder1", label: "Nhắc khách lần 1 sau", unit: "ngày" },
      { key: "reminder2", label: "Nhắc khách lần 2 sau", unit: "ngày" },
    ],
  },
  {
    title: "Khiếu nại in sai",
    rules: [
      { key: "complaintWindow", label: "Tiếp nhận khiếu nại trong", unit: "giờ", hint: "Tính từ khi khách nhận hàng. Quá hạn chỉ Admin được nhận xử lý." },
      { key: "complaintReply", label: "Phản hồi khách trong", unit: "ngày làm việc" },
    ],
  },
  {
    title: "Bản quyền",
    rules: [{ key: "copyrightRatio", label: "Tỷ lệ sao chép tối đa của sách, giáo trình đã xuất bản", unit: "%", hint: "Giá trị cửa hàng tự thiết lập; vượt ngưỡng phải có giấy phép của chủ sở hữu." }],
  },
];

type Values = Record<string, number>;

const base: Values = {
  depositThreshold: 200_000,
  depositPct: 50,
  noShowPrepay: 2,
  quoteHold: 30,
  qrValid: 10,
  qrRegen: 3,
  autoCancel: 24,
  unprintedCancelFee: 0,
  staffRefundLimit: 50_000,
  storageDays: 7,
  reminder1: 1,
  reminder2: 3,
  complaintWindow: 48,
  complaintReply: 1,
  copyrightRatio: 10,
};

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
  { id: "p2", code: "CS-2025-02", effectiveFrom: "2025-03-01", status: "active", issuedBy: "Trần Quản Trị", reason: "Cập nhật quy định đặt cọc và lưu giữ thành phẩm", ordersUsing: 238, values: base },
  { id: "p1", code: "CS-2025-01", effectiveFrom: "2025-01-01", status: "retired", issuedBy: "Trần Quản Trị", reason: "Chính sách ban đầu", ordersUsing: 330, values: { ...base, depositThreshold: 300_000, storageDays: 5, complaintWindow: 24 } },
];

const statusMeta = {
  active: { label: "Đang hiệu lực", tone: "green" as const },
  scheduled: { label: "Chờ hiệu lực", tone: "amber" as const },
  retired: { label: "Đã thay thế", tone: "gray" as const },
};

/** Admin tạo phiên bản chính sách mới; mỗi đơn chốt đúng một phiên bản tại thời điểm xác nhận (QĐ11). */
export function PolicyManager() {
  const [versions, setVersions] = useState(initial);
  const [selectedId, setSelectedId] = useState("p2");
  const [draft, setDraft] = useState<Values | null>(null);
  const [date, setDate] = useState("2025-06-01");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const sorted = useMemo(() => [...versions].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)), [versions]);
  const selected = versions.find((v) => v.id === selectedId) ?? sorted[0];
  const editing = draft !== null;
  const values = editing ? draft : selected.values;

  const save = () => {
    const list: string[] = [];
    if (Object.values(draft!).some((n) => !Number.isFinite(n) || n < 0)) list.push("Các giá trị không được âm hoặc để trống.");
    if (draft!.depositPct > 100 || draft!.copyrightRatio > 100) list.push("Tỷ lệ phần trăm không được vượt 100.");
    if (draft!.reminder2 <= draft!.reminder1) list.push("Lần nhắc thứ 2 phải sau lần nhắc thứ 1.");
    if (draft!.reminder2 > draft!.storageDays) list.push("Lần nhắc khách không được sau thời hạn giữ thành phẩm.");
    if (date <= TODAY) list.push("Ngày hiệu lực phải sau ngày hôm nay.");
    if (versions.some((v) => v.effectiveFrom === date && v.status !== "retired")) list.push("Đã có phiên bản chính sách khác có cùng ngày hiệu lực.");
    if (reason.trim().length < 5) list.push("Cần ghi rõ lý do ban hành.");
    setErrors(list);
    if (list.length) return;
    const no = versions.length + 1;
    const created: PolicyVersion = { id: `p${no}`, code: `CS-2025-${String(no).padStart(2, "0")}`, effectiveFrom: date, status: "scheduled", issuedBy: "Trần Quản Trị", reason: reason.trim(), ordersUsing: 0, values: draft! };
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
        eyebrow="Chính sách kinh doanh • QĐ11"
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
          {!editing && selected.status !== "scheduled" && (
            <p className="flex items-center gap-2 rounded-xl bg-muted/70 px-4 py-3 text-sm text-muted-foreground">
              <Lock className="size-4 shrink-0" />
              Phiên bản {selected.code} đã áp dụng cho đơn nên không sửa được. Muốn thay đổi, hãy tạo phiên bản mới.
            </p>
          )}

          {editing && (
            <Panel icon={CalendarClock} title="Thông tin ban hành">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Áp dụng từ ngày" htmlFor="pol-date"><input id="pol-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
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
                <button type="button" onClick={save} className={btnPrimary}><Save className="size-4" />Ban hành phiên bản mới</button>
                <button type="button" onClick={() => { setDraft(null); setErrors([]); }} className={btnSoft}>Hủy</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
