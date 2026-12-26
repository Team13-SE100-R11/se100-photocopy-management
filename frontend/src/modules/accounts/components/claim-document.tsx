"use client";

import { useState } from "react";
import { inputCls } from "@/components/ui-kit";
import { incidentDocuments, reprintIncident } from "../claim-actions";

export function IncidentReprint() {
  const [items, setItems] = useState<Awaited<ReturnType<typeof incidentDocuments>>>([]);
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
            const rows = await incidentDocuments(String(form.get("incident")));
            setItems(rows);
            setMessage(rows.length ? "" : "Không có phiên đã in được bản nào cho mã sự cố này.");
          } else {
            const code = await reprintIncident(selected.incident, selected.progress, Number(form.get("qty")));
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
