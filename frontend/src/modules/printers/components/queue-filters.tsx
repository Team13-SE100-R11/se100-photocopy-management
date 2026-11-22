"use client";

import { AlertTriangle, ChevronDown, Printer } from "lucide-react";
import type { ReactNode } from "react";
import { FilterSheet } from "@/components/responsive/filter-sheet";
import { cn } from "@/lib/utils";
import type { PrinterUnit } from "../dto";

export type PriorityFilter = "all" | "urgent" | "normal";
export type SourceFilter = "all" | "counter" | "remote";

function Pills<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-lg bg-primary/5 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            o.value === value
              ? "bg-card font-medium shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function QueueFilters({
  printers,
  printerId,
  onPrinterChange,
  priority,
  onPriorityChange,
  source,
  onSourceChange,
  onReportIncident,
}: {
  printers: PrinterUnit[];
  printerId: string;
  onPrinterChange: (v: string) => void;
  priority: PriorityFilter;
  onPriorityChange: (v: PriorityFilter) => void;
  source: SourceFilter;
  onSourceChange: (v: SourceFilter) => void;
  onReportIncident: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/8">
      <FilterSheet
        activeCount={[printerId !== "all", priority !== "all", source !== "all"].filter(Boolean).length}
        onReset={() => {
          onPrinterChange("all");
          onPriorityChange("all");
          onSourceChange("all");
        }}
      >
      <div className="relative">
        <Printer className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
        <select
          aria-label="Lọc theo máy in"
          value={printerId}
          onChange={(e) => onPrinterChange(e.target.value)}
          className="h-10 w-full min-w-56 appearance-none rounded-lg bg-primary/5 pr-9 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="all">Tất cả máy in ({printers.length})</option>
          {printers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <Pills
        label="Mức ưu tiên"
        value={priority}
        onChange={onPriorityChange}
        options={[
          { value: "all", label: "Tất cả" },
          {
            value: "urgent",
            label: (
              <>
                <span className="size-1.5 rounded-full bg-red-600" />
                Gấp
              </>
            ),
          },
          { value: "normal", label: "Bình thường" },
        ]}
      />
      <Pills
        label="Nguồn đơn"
        value={source}
        onChange={onSourceChange}
        options={[
          { value: "all", label: "Mọi nguồn" },
          { value: "counter", label: "Tại quầy" },
          { value: "remote", label: "Từ xa" },
        ]}
      />
      </FilterSheet>
      <button
        type="button"
        onClick={onReportIncident}
        className="ml-auto inline-flex h-10 items-center gap-2 rounded-lg bg-red-100 px-4 text-sm font-medium text-red-700 hover:bg-red-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <AlertTriangle className="size-4" />+ Báo cáo sự cố máy in (BM10)
      </button>
    </div>
  );
}
