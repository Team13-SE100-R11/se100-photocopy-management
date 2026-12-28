"use client";

import { useEffect, useState } from "react";
import { inputCls } from "@/components/ui-kit";
import { assignClaimDocument, incidentDocuments, listClaimDocuments, reprintIncident } from "../claim-actions";
import { unwrap, type DataOf } from "@/lib/action-result";

export function useClaimDocument(code: string) {
  const [result, setResult] = useState<{ code: string; items: DataOf<typeof listClaimDocuments> }>();
  const [choice, setChoice] = useState("");
  useEffect(() => {
    if (!code) return;
    let active = true;
    const timer = setTimeout(() => {
      void unwrap(listClaimDocuments(code)).then((items) => {
        if (active) setResult({ code, items });
      }).catch(() => { if (active) setResult({ code, items: [] }); });
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [code]);

  const items = result?.code === code ? result.items : [];
  const selected = items.find((item) => item.id === choice) ?? items[0];
  return {
    id: selected?.id ?? "",
    max: selected?.copies,
    field: code && (
      <label className="block text-sm font-medium">Tài liệu bị lỗi
        <select required className={inputCls} value={selected?.id ?? ""} onChange={(event) => setChoice(event.target.value)}>
          {!selected && <option value="">{result?.code === code ? "Không có tài liệu đã giao. Kiểm tra mã đơn." : "Đang tải tài liệu…"}</option>}
          {items.map((item) => <option key={item.id} value={item.id}>{item.label} · {item.copies} bản</option>)}
        </select>
      </label>
    ),
  };
}

export function IncidentReprint() {
  const [items, setItems] = useState<DataOf<typeof incidentDocuments>>([]);
  const [choice, setChoice] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = items.find((item) => item.progress === choice) ?? items[0];
  return (
    <details className="rounded-xl border p-3 text-sm">
      <summary className="cursor-pointer font-medium">In lại miễn phí từ sự cố máy</summary>
      <form className="mt-3 space-y-3" onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        if (busy) return;
        setBusy(true);
        try {
          if (!selected) {
            const rows = await unwrap(incidentDocuments(String(form.get("incident"))));
            setItems(rows);
            setMessage(rows.length ? "" : "Không có phiên đã in được bản nào cho mã sự cố này.");
          } else {
            const code = await unwrap(reprintIncident(selected.incident, selected.progress, Number(form.get("qty"))));
            setMessage("Đơn in lại của phiên này là " + code);
            setItems([]);
          }
        } catch {
          setMessage("Không xử lý được sự cố. Kiểm tra mã và số bản rồi thử lại.");
        } finally { setBusy(false); }
      }}>
        <p>Chỉ in bù bản đã ghi đạt rồi mới phát hiện lỗi. Phần chưa in và bản hỏng đã loại được xử lý trong hàng đợi.</p>
        <input aria-label="Mã sự cố" name="incident" required disabled={busy} className={inputCls} placeholder="Mã sự cố" onChange={() => { setItems([]); setMessage(""); }} />
        {selected && <>
          <select aria-label="Phiên in bị lỗi" className={inputCls} disabled={busy} value={selected.progress} onChange={(e) => setChoice(e.target.value)}>
            {items.map((item) => <option key={item.progress} value={item.progress}>{item.label} · còn có thể in bù {item.max} bản</option>)}
          </select>
          <label>Số bản bị lỗi<input className={inputCls} name="qty" type="number" min={1} max={selected.max} required /></label>
        </>}
        <button disabled={busy} className="rounded-md bg-primary px-3 py-2 text-primary-foreground">{selected ? "Xác nhận in lại" : "Tìm phiên in"}</button>
        {message && <p role="status">{message}</p>}
      </form>
    </details>
  );
}

export function AssignClaimDocument({ code, order, refresh }: { code: string; order: string; refresh: () => Promise<void> }) {
  const choice = useClaimDocument(order);
  const [failed, setFailed] = useState(false);
  return (
    <div className="mt-3 space-y-2">
      {choice.field}
      <button className="font-medium text-primary" type="button" disabled={!choice.id} onClick={async () => {
        try {
          await unwrap(assignClaimDocument(code, choice.id));
          await refresh();
        } catch { setFailed(true); }
      }}>Gắn tài liệu vào phiếu cũ</button>
      {failed && <p role="alert">Kiểm tra lại số bản lỗi và trạng thái phiếu.</p>}
    </div>
  );
}
