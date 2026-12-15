"use client";

import { BookCopy, Plus, Trash2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { EmptyState, Field, Panel, Pill, Table, btnPrimary, inputCls, rowCls } from "@/components/ui-kit";
import {
  getMaterials,
  getServerMaterials,
  restrictionLabel,
  saveMaterials,
  subscribeMaterials,
  type Restriction,
} from "../services/copyright";

const blank = { title: "", keywords: "", restriction: "need_license" as Restriction, maxRatio: 10 };

/** Danh mục tài liệu hạn chế sao chép: Admin thêm, bật tắt và xóa; nhân viên chỉ xem. */
export function RestrictedMaterials({ canEdit }: { canEdit: boolean }) {
  const list = useSyncExternalStore(subscribeMaterials, getMaterials, getServerMaterials);
  const [f, setF] = useState(blank);
  const keywords = f.keywords.split(",").map((k) => k.trim()).filter(Boolean);
  const valid = f.title.trim().length > 2 && keywords.length > 0 && keywords.every((k) => k.length >= 3);

  return (
    <div className={canEdit ? "grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : undefined}>
      {canEdit && (
        <Panel title="Thêm tài liệu">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!valid) return;
              saveMaterials([
                { id: `rm${Date.now()}`, title: f.title.trim(), keywords, restriction: f.restriction, active: true, ...(f.restriction === "limited_ratio" ? { maxRatio: f.maxRatio } : {}) },
                ...list,
              ]);
              setF(blank);
            }}
          >
            <Field label="Tên tài liệu" htmlFor="rm-title"><input id="rm-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={inputCls} /></Field>
            <Field label="Từ khóa trong tên tệp" htmlFor="rm-key" hint="Cách nhau bằng dấu phẩy, mỗi từ khóa từ 3 ký tự">
              <input id="rm-key" value={f.keywords} onChange={(e) => setF({ ...f, keywords: e.target.value })} placeholder="kinh tế vi mô, ktvm" className={inputCls} />
            </Field>
            <Field label="Mức hạn chế" htmlFor="rm-res">
              <select id="rm-res" value={f.restriction} onChange={(e) => setF({ ...f, restriction: e.target.value as Restriction })} className={inputCls}>
                {(Object.keys(restrictionLabel) as Restriction[]).map((r) => <option key={r} value={r}>{restrictionLabel[r]}</option>)}
              </select>
            </Field>
            {f.restriction === "limited_ratio" && (
              <Field label="Tỷ lệ trang tối đa (%)" htmlFor="rm-max">
                <input id="rm-max" type="number" min={1} max={100} value={f.maxRatio} onChange={(e) => setF({ ...f, maxRatio: Math.min(100, Math.max(1, Number(e.target.value) || 1)) })} className={inputCls} />
              </Field>
            )}
            <button type="submit" disabled={!valid} className={btnPrimary}><Plus className="size-4" />Thêm vào danh mục</button>
          </form>
        </Panel>
      )}

      <Panel title={`Danh mục hạn chế (${list.length})`}>
        {list.length === 0 ? <EmptyState icon={BookCopy}>Chưa có tài liệu nào.</EmptyState> : (
          <Table head={[{ label: "Tài liệu" }, { label: "Mức hạn chế" }, { label: "Áp dụng" }, ...(canEdit ? [{ label: "Xóa", right: true }] : [])]} min={520}>
            {list.map((m) => (
              <tr key={m.id} className={rowCls}>
                <td className="px-3 py-3"><span><span className="block font-medium">{m.title}</span><span className="block text-xs text-muted-foreground">{m.keywords.join(", ")}</span></span></td>
                <td className="px-3 py-3">
                  <Pill tone={m.restriction === "forbidden" ? "red" : "amber"}>
                    {restrictionLabel[m.restriction]}{m.maxRatio ? ` ≤ ${m.maxRatio}%` : ""}
                  </Pill>
                </td>
                <td className="px-3 py-3">
                  <input type="checkbox" aria-label={`Áp dụng ${m.title}`} checked={m.active} disabled={!canEdit}
                    onChange={(e) => saveMaterials(list.map((x) => (x.id === m.id ? { ...x, active: e.target.checked } : x)))} className="size-4 accent-[var(--primary)]" />
                </td>
                {canEdit && (
                  <td className="px-3 py-3 text-right">
                    <button type="button" aria-label={`Xóa ${m.title}`} onClick={() => saveMaterials(list.filter((x) => x.id !== m.id))} className="inline-grid size-8 place-items-center rounded-md text-red-600 hover:bg-red-100">
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
