"use client";

import { Check, ChevronDown, Contrast, Copy, FileText, Minus, Palette, Plus } from "lucide-react";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PortalConfig, PortalFile, PortalFinishId } from "../../dto/portal";
import type { PriceConfig } from "@/modules/pricing/services/price-engine";
import { finishPriceLabel, portalFinishings, portalPapers, portalSizes } from "../../services";
import type { StepState } from "@/components/layout/timeline";
import { IntakeSection, Segment } from "../intake-section";
import { ProductPreview } from "./product-preview";

const lbl = "mb-2 block text-sm font-medium";

/** Tóm tắt cấu hình của một tài liệu, ví dụ "A4 • Giấy thường 70gsm • Trắng đen • 2 mặt" */
export const specLabel = (c: PortalConfig) =>
  [
    c.size,
    portalPapers.find((p) => p.id === c.paper)?.label,
    c.color === "color" ? "In màu" : "Trắng đen",
    c.sides === 2 ? "2 mặt" : "1 mặt",
  ].join(" • ");

export const finishLabels = (c: PortalConfig) => c.finishing.map((id) => portalFinishings.find((f) => f.id === id)?.label ?? id);

/** Mỗi tài liệu một thẻ với cấu hình in và gia công riêng; thẻ đang mở thì sửa được. */
export function SpecSection({
  prices,
  files,
  activeId,
  onActive,
  onPatch,
  onCopyToAll,
  amountOf,
  state,
}: {
  state: StepState;
  prices: PriceConfig;
  files: PortalFile[];
  activeId: string | null;
  onActive: (id: string | null) => void;
  onPatch: (id: string, patch: Partial<PortalConfig>) => void;
  /** Chép cấu hình của tài liệu này sang các tài liệu còn lại */
  onCopyToAll: (id: string) => void;
  /** Thành tiền của một tài liệu (in + gia công) */
  amountOf: (id: string) => number;
}) {
  return (
    <IntakeSection step="3" state={state} title="Cách in từng tài liệu" subtitle="">
      {files.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Tải tệp lên để chọn cách in.
        </p>
      ) : (
        <ul className="space-y-3">
          {files.map((f, i) => {
            const open = f.id === activeId;
            const c = f.config;
            const patch = (p: Partial<PortalConfig>) => onPatch(f.id, p);
            const toggle = (id: PortalFinishId) =>
              patch({ finishing: c.finishing.includes(id) ? c.finishing.filter((x) => x !== id) : [...c.finishing, id] });
            return (
              <li key={f.id} className={cn("rounded-xl ring-1", open ? "ring-2 ring-primary" : "ring-foreground/10")}>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`spec-${f.id}`}
                  onClick={() => onActive(open ? null : f.id)}
                  className="flex w-full items-center gap-3 rounded-xl p-3.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <FileText className="size-5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{i + 1}. {f.name}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{specLabel(c)} • {c.copies} bản</span>
                    {c.finishing.length > 0 && <span className="block text-xs text-muted-foreground">{finishLabels(c).join(", ")}</span>}
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{formatVnd(amountOf(f.id))}</span>
                  <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
                </button>

                {open && (
                  <div id={`spec-${f.id}`} className="space-y-5 border-t border-border p-4">
                    <ProductPreview file={f} />

                    <div className="grid gap-5 md:grid-cols-3">
                      <div>
                        <span className={lbl}>Màu in</span>
                        <Segment label={`Màu in ${f.name}`} value={c.color} onChange={(color) => patch({ color })}
                          options={[
                            { value: "bw", label: "Trắng đen", icon: <Contrast className="size-4" /> },
                            { value: "color", label: "In màu", icon: <Palette className="size-4" /> },
                          ]} />
                      </div>
                      <div>
                        <span className={lbl}>Mặt in</span>
                        <Segment label={`Mặt in ${f.name}`} value={c.sides} onChange={(sides) => patch({ sides })}
                          options={[{ value: 1, label: "1 mặt" }, { value: 2, label: "2 mặt" }]} />
                      </div>
                      <div>
                        <label htmlFor={`copies-${f.id}`} className={lbl}>Số bản</label>
                        <div className="flex h-10 items-center rounded-lg bg-primary/5">
                          <button type="button" aria-label={`Giảm số bản ${f.name}`} onClick={() => patch({ copies: Math.max(1, c.copies - 1) })}
                            className="grid h-full w-10 place-items-center rounded-l-lg hover:bg-primary/10">
                            <Minus className="size-4" />
                          </button>
                          <input id={`copies-${f.id}`} type="number" min={1} value={c.copies}
                            onChange={(e) => patch({ copies: Math.max(1, Math.floor(Number(e.target.value) || 1)) })}
                            className="h-full min-w-0 flex-1 bg-transparent text-center text-sm font-medium outline-none" />
                          <button type="button" aria-label={`Tăng số bản ${f.name}`} onClick={() => patch({ copies: c.copies + 1 })}
                            className="grid h-full w-10 place-items-center rounded-r-lg hover:bg-primary/10">
                            <Plus className="size-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-5 md:grid-cols-3">
                      <div>
                        <span className={lbl}>Khổ giấy</span>
                        <Segment label={`Khổ giấy ${f.name}`} value={c.size} onChange={(size) => patch({ size })}
                          options={portalSizes.map((s) => ({ value: s.id, label: s.label }))} />
                      </div>
                      <div className="md:col-span-2">
                        <label htmlFor={`paper-${f.id}`} className={lbl}>Loại giấy</label>
                        <select id={`paper-${f.id}`} value={c.paper} onChange={(e) => patch({ paper: e.target.value as PortalConfig["paper"] })}
                          className="h-10 w-full rounded-lg bg-primary/5 px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          {portalPapers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                        </select>
                      </div>
                    </div>

                    <fieldset>
                      <legend className={lbl}>Gia công</legend>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {portalFinishings.map((x) => {
                          const on = c.finishing.includes(x.id);
                          return (
                            <label key={x.id} className={cn("flex cursor-pointer items-center gap-3 rounded-lg p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring", on ? "bg-primary/10 ring-1 ring-primary" : "bg-primary/5 hover:bg-primary/10")}>
                              <input type="checkbox" checked={on} onChange={() => toggle(x.id)} className="sr-only" />
                              <span className={cn("grid size-5 shrink-0 place-items-center rounded border-2 text-primary-foreground", on ? "border-primary bg-primary" : "border-muted-foreground/40")}>
                                {on && <Check className="size-3.5" strokeWidth={3} />}
                              </span>
                              <span className="flex-1 text-sm font-medium">{x.label}</span>
                              <span className="text-xs text-muted-foreground">{finishPriceLabel(x.id, prices)}</span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>

                    {files.length > 1 && (
                      <button type="button" onClick={() => onCopyToAll(f.id)}
                        className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium text-primary hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                        <Copy className="size-4" />
                        Dùng cách in này cho {files.length - 1} tài liệu còn lại
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </IntakeSection>
  );
}
