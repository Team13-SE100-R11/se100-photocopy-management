"use client";

import { Check, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PortalConfig, PortalFinishId } from "../../dto/portal";
import { portalFinishings } from "../../services";
import { IntakeSection } from "../intake-section";

export function FinishingSection({
  config,
  fileName,
  onPatch,
}: {
  config: PortalConfig | null;
  fileName?: string;
  onPatch: (patch: Partial<PortalConfig>) => void;
}) {
  const toggle = (id: PortalFinishId) =>
    config &&
    onPatch({
      finishing: config.finishing.includes(id)
        ? config.finishing.filter((x) => x !== id)
        : [...config.finishing, id],
    });

  return (
    <IntakeSection
      step="4"
      title="Dịch vụ gia công sau in"
      subtitle={
        fileName
          ? `Hoàn thiện sản phẩm chuyên nghiệp cho: ${fileName}`
          : "Hoàn thiện sản phẩm chuyên nghiệp, tăng tính thẩm mỹ và độ bền"
      }
      aside={
        <span className="hidden shrink-0 items-center gap-1.5 text-xs font-medium text-emerald-700 sm:flex">
          <Wrench className="size-3.5" />
          Thợ lành nghề gia công tỉ mỉ
        </span>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {portalFinishings.map((f) => {
          const on = !!config?.finishing.includes(f.id);
          return (
            <label
              key={f.id}
              className={cn(
                "flex cursor-pointer flex-col rounded-lg p-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                on ? "bg-primary/10 ring-2 ring-primary" : "bg-primary/5 hover:bg-primary/10",
                !config && "cursor-not-allowed opacity-50",
              )}
            >
              <input type="checkbox" disabled={!config} checked={on} onChange={() => toggle(f.id)} className="peer sr-only" />
              <span className="flex items-start justify-between gap-2">
                <span>
                  <span className={cn("block text-sm font-semibold", on && "text-primary")}>{f.label}</span>
                  <span className={cn("block text-xs font-medium", f.price === 0 ? "text-emerald-700" : "text-primary")}>
                    {f.priceLabel}
                  </span>
                </span>
                <span className={cn("grid size-5 shrink-0 place-items-center rounded border-2 text-primary-foreground", on ? "border-primary bg-primary" : "border-muted-foreground/40")}>
                  {on && <Check className="size-3.5" strokeWidth={3} />}
                </span>
              </span>
              <span className="mt-2 text-xs text-muted-foreground">{f.desc}</span>
            </label>
          );
        })}
      </div>
    </IntakeSection>
  );
}
