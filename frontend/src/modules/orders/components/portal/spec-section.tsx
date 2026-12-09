"use client";

import { Contrast, FileText, Layers, Minus, Palette, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PortalConfig, PortalFile } from "../../dto/portal";
import { portalPapers, portalSizes } from "../../services";
import { IntakeSection, Segment } from "../intake-section";

const lbl = "mb-2 block text-sm font-medium";

export function SpecSection({
  files,
  activeId,
  onActive,
  sync,
  onSync,
  onPatch,
}: {
  files: PortalFile[];
  activeId: string | null;
  onActive: (id: string) => void;
  sync: boolean;
  onSync: (v: boolean) => void;
  onPatch: (patch: Partial<PortalConfig>) => void;
}) {
  const active = files.find((f) => f.id === activeId) ?? null;
  const c = active?.config;

  return (
    <IntakeSection
      step="3"
      title="Cách in"
      subtitle=""
      aside={
        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={sync} onChange={(e) => onSync(e.target.checked)} className="size-4 accent-[var(--primary)]" />
          Dùng cùng cách in cho tất cả tệp
        </label>
      }
    >
      {!c || !active ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Tải ít nhất một tệp ở bước 1 để chọn quy cách in.
        </p>
      ) : (
        <div className="space-y-6">
          <div role="tablist" aria-label="Chọn tệp để cấu hình" className="flex gap-1 rounded-lg bg-primary/5 p-1">
            {files.map((f) => (
              <button
                key={f.id}
                role="tab"
                type="button"
                aria-selected={f.id === activeId}
                onClick={() => onActive(f.id)}
                className={cn(
                  "flex min-w-0 flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  f.id === activeId ? "bg-card font-medium text-primary shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <FileText className="size-4 shrink-0" />
                <span className="truncate">{f.name}</span>
              </button>
            ))}
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <div>
              <span className={lbl}>Chế độ màu</span>
              <Segment label="Chế độ màu" value={c.color} onChange={(color) => onPatch({ color })}
                options={[
                  { value: "color", label: "Màu Laser", icon: <Palette className="size-4" /> },
                  { value: "bw", label: "Trắng đen", icon: <Contrast className="size-4" /> },
                ]} />
            </div>
            <div>
              <span className={lbl}>Hình thức in</span>
              <Segment label="Hình thức in" value={c.sides} onChange={(sides) => onPatch({ sides })}
                options={[{ value: 1, label: "In 1 mặt" }, { value: 2, label: "In 2 mặt" }]} />
            </div>
            <div>
              <span className={cn(lbl, "flex items-center justify-between")}>
                <label htmlFor="portal-copies">Số lượng bản</label>
                <span className="text-xs font-normal text-muted-foreground">
                  Tổng: {(active.pages * c.copies).toLocaleString("vi-VN")} trang in
                </span>
              </span>
              <div className="flex h-10 items-center rounded-lg bg-primary/5">
                <button type="button" aria-label="Giảm số lượng" onClick={() => onPatch({ copies: Math.max(1, c.copies - 1) })}
                  className="grid h-full w-10 place-items-center rounded-l-lg hover:bg-primary/10">
                  <Minus className="size-4" />
                </button>
                <input id="portal-copies" type="number" min={1} value={c.copies}
                  onChange={(e) => onPatch({ copies: Math.max(1, Math.floor(Number(e.target.value) || 1)) })}
                  className="h-full min-w-0 flex-1 bg-transparent text-center text-sm font-medium outline-none" />
                <button type="button" aria-label="Tăng số lượng" onClick={() => onPatch({ copies: c.copies + 1 })}
                  className="grid h-full w-10 place-items-center rounded-r-lg hover:bg-primary/10">
                  <Plus className="size-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Khổ và loại giấy ít khi đổi: thu gọn, đặt sẵn A4 giấy thường */}
          <details open={c.size !== "A4" || c.paper !== "ford80"} className="group rounded-xl bg-primary/5 p-3.5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium">
              <span>
                Khổ giấy & loại giấy:{" "}
                <b className="text-primary">{portalSizes.find((x) => x.id === c.size)?.label} • {portalPapers.find((x) => x.id === c.paper)?.label}</b>
              </span>
              <span className="shrink-0 text-xs text-primary group-open:hidden">Đổi</span>
              <span className="hidden shrink-0 text-xs text-muted-foreground group-open:inline">Thu gọn</span>
            </summary>
            <div className="mt-4 space-y-6">
          <div>
            <span className={lbl}>Khổ giấy in ấn</span>
            <div role="radiogroup" aria-label="Khổ giấy" className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {portalSizes.map((s) => {
                const on = c.size === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => onPatch({ size: s.id })}
                    className={cn(
                      "rounded-lg px-2 py-2.5 text-center transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      on ? "bg-primary text-primary-foreground" : "bg-primary/5 hover:bg-primary/10",
                    )}
                  >
                    <span className="block text-sm font-semibold">{s.label}</span>
                    <span className={cn("block text-[11px]", on ? "text-primary-foreground/80" : "text-muted-foreground")}>{s.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className={cn(lbl, "flex items-center gap-2")}>
              <Layers className="size-4 text-primary" />
              Loại giấy & Định lượng chuyên dụng
            </span>
            <div role="radiogroup" aria-label="Loại giấy" className="grid gap-3 md:grid-cols-3">
              {portalPapers.map((p) => {
                const on = c.paper === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => onPatch({ paper: p.id })}
                    className={cn(
                      "rounded-lg p-3.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      on ? "bg-primary/10 ring-2 ring-primary" : "bg-primary/5 hover:bg-primary/10",
                    )}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className={cn("text-sm font-semibold", on && "text-primary")}>{p.label}</span>
                      <span className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border-2", on ? "border-primary" : "border-muted-foreground/40")}>
                        {on && <span className="size-2 rounded-full bg-primary" />}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-xs font-medium">{p.sub}</span>
                    <span className="mt-2 block text-xs text-muted-foreground">{p.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

            </div>
          </details>
        </div>
      )}
    </IntakeSection>
  );
}
