import { AlertTriangle, Ban, CheckCircle2, PauseCircle, Printer, PrinterCheck, Wrench, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { PrinterUnit } from "../dto";

const badge: Record<PrinterUnit["state"], { label: string; cls: string; icon: LucideIcon; tile: string }> = {
  idle: { label: "Sẵn sàng", cls: "bg-emerald-100 text-emerald-800", icon: CheckCircle2, tile: "bg-emerald-200 text-emerald-800" },
  running: { label: "Đang in", cls: "bg-primary/10 text-primary", icon: Printer, tile: "bg-primary/10 text-primary" },
  paused: { label: "Tạm dừng", cls: "bg-amber-100 text-amber-800", icon: PauseCircle, tile: "bg-amber-100 text-amber-700" },
  error: { label: "Đang gặp sự cố", cls: "bg-red-700 text-white", icon: AlertTriangle, tile: "bg-red-100 text-red-600" },
  maintenance: { label: "Đang bảo trì", cls: "bg-sky-100 text-sky-800", icon: Wrench, tile: "bg-sky-100 text-sky-700" },
  retired: { label: "Ngừng hoạt động", cls: "bg-muted text-muted-foreground", icon: Ban, tile: "bg-muted text-muted-foreground" },
};

export function PrinterFleet({ printers, controls }: { printers: PrinterUnit[]; controls?: (p: PrinterUnit) => ReactNode }) {
  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <header className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <PrinterCheck className="size-6 text-primary" />
          Trạng thái dàn máy in
        </h2>
        <span className="text-sm text-muted-foreground">Cập nhật trực tiếp</span>
      </header>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {printers.map((p) => {
          const b = badge[p.state];
          const Icon = b.icon;
          return (
            <li
              key={p.id}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-lg p-3",
                p.state === "error" ? "bg-red-50" : "bg-primary/5",
              )}
            >
              <span className={cn("grid size-11 shrink-0 place-items-center rounded-lg", b.tile)}>
                <Icon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.name}</p>
                <p className={cn("truncate text-sm", p.state === "error" ? "text-red-600" : "text-muted-foreground")}>
                  {p.state === "running" ? `Đang in ${p.currentJobCode ?? ""}` : p.note}
                </p>
              </div>
              <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", b.cls)}>
                {b.label}
              </span>
              {controls && <div className="flex w-full flex-wrap justify-end gap-2 empty:hidden">{controls(p)}</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
