"use client";

import { Check, Contrast, Palette } from "lucide-react";
import { useMemo } from "react";
import { formatVnd } from "@/lib/format";
import type { PriceConfig } from "@/modules/pricing/services/price-engine";
import type { FinishingId, OrderFile, PrintConfig } from "../dto";
import { orderRepository } from "../repositories";
import { IntakeSection, Segment } from "./intake-section";

const labelCls = "mb-1.5 block text-sm text-muted-foreground";

export function ConfigSection({
  prices,
  file,
  others,
  onChange,
  onCopyToAll,
}: {
  prices: PriceConfig;
  file: OrderFile | null;
  /** Số tài liệu còn lại trong đơn */
  others: number;
  onCopyToAll: () => void;
  onChange: (config: PrintConfig) => void;
}) {
  const finishings = useMemo(() => orderRepository.listFinishings(), []);
  const paperSizes = useMemo(() => orderRepository.listPaperSizes(), []);
  const papers = useMemo(() => orderRepository.listPapers(), []);

  const c = file?.config;
  const set = (p: Partial<PrintConfig>) => c && onChange({ ...c, ...p });
  const toggleFinishing = (id: FinishingId) =>
    c &&
    set({
      finishing: c.finishing.includes(id)
        ? c.finishing.filter((x) => x !== id)
        : [...c.finishing, id],
    });

  return (
    <IntakeSection
      step="03"
      title="Cấu hình thông số in ấn & Gia công"
      subtitle={
        file
          ? `Đang cấu hình: ${file.name}`
          : "Chọn một tệp ở bước 02 để thiết lập quy cách"
      }
      aside={
        c && others > 0 ? (
          <button type="button" onClick={onCopyToAll} className="shrink-0 rounded-lg px-3 py-2 text-sm font-medium text-primary hover:bg-primary/10">
            Dùng cho {others} tệp còn lại
          </button>
        ) : undefined
      }
    >
      {!c ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Chưa có tệp nào được chọn.
        </p>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <span className={labelCls}>Khổ giấy</span>
              <Segment
                label="Khổ giấy"
                value={c.size}
                onChange={(size) => set({ size })}
                options={paperSizes.map((s) => ({ value: s, label: s }))}
              />
            </div>
            <div>
              <label htmlFor="paper" className={labelCls}>
                Định lượng & Loại giấy
              </label>
              <select
                id="paper"
                value={c.paperId}
                onChange={(e) => set({ paperId: e.target.value })}
                className="h-10 w-full rounded-lg bg-primary/5 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {papers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className={labelCls}>Chế độ màu</span>
              <Segment
                label="Chế độ màu"
                value={c.color}
                onChange={(color) => set({ color })}
                options={[
                  { value: "color", label: "In màu", icon: <Palette className="size-4" /> },
                  { value: "bw", label: "Trắng đen", icon: <Contrast className="size-4" /> },
                ]}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span className={labelCls}>Mặt in</span>
                <Segment
                  label="Mặt in"
                  value={c.sides}
                  onChange={(sides) => set({ sides })}
                  options={[
                    { value: 1, label: "1 mặt" },
                    { value: 2, label: "2 mặt" },
                  ]}
                />
              </div>
              <div>
                <label htmlFor="copies" className={labelCls}>
                  Số lượng bản
                </label>
                <div className="flex h-10 items-center rounded-lg bg-primary/5 px-3 focus-within:ring-2 focus-within:ring-ring">
                  <input
                    id="copies"
                    type="number"
                    min={1}
                    value={c.copies}
                    onChange={(e) =>
                      set({ copies: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full bg-transparent text-sm outline-none"
                  />
                  <span className="text-xs text-muted-foreground">bản</span>
                </div>
              </div>
            </div>
          </div>

          <fieldset className="-mx-5 -mb-5 rounded-b-xl bg-primary/5 p-5">
            <legend className="sr-only">Gia công sau in</legend>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {finishings.map((f) => {
                const checked = c.finishing.includes(f.id);
                return (
                  <label
                    key={f.id}
                    className="flex cursor-pointer items-center gap-3 rounded-lg bg-card p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleFinishing(f.id)}
                      className="peer sr-only"
                    />
                    <span className="grid size-5 shrink-0 place-items-center rounded border-2 border-primary/40 text-primary-foreground peer-checked:border-primary peer-checked:bg-primary">
                      {checked && <Check className="size-3.5" strokeWidth={3} />}
                    </span>
                    <span>
                      <span className="block text-sm font-medium">{f.label}</span>
                      <span className="block text-xs text-muted-foreground">
                        {prices.finishing[f.priceKey] ? `+${formatVnd(prices.finishing[f.priceKey])}/${f.unit}` : "Miễn phí"}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </div>
      )}
    </IntakeSection>
  );
}
