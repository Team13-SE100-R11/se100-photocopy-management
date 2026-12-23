import { AlertTriangle, Printer } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PrinterState, PrinterStatus } from "../dto";

const stateStyle: Record<
  PrinterState,
  { card: string; badge: string; danger: boolean }
> = {
  printing: { card: "bg-primary/5", badge: "bg-primary/10 text-primary", danger: false },
  ready: { card: "bg-primary/5", badge: "bg-emerald-100 text-emerald-700", danger: false },
  out_of_ink: { card: "bg-primary/5", badge: "bg-red-100 text-red-600", danger: false },
  jam: { card: "bg-red-50", badge: "bg-red-700 text-white", danger: true },
  stopped: { card: "bg-muted/60", badge: "bg-muted text-muted-foreground", danger: false },
};

function Supply({ label, percent }: { label: string; percent: number }) {
  const critical = percent < 10;
  const low = percent <= 30;
  return (
    <div className="flex-1">
      <div className="flex justify-between text-xs">
        <span className={cn("text-muted-foreground", critical && "text-red-600")}>
          {label}
        </span>
        <span className={cn("font-medium", critical && "text-red-600")}>
          {percent}%
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn(
            "h-full rounded-full",
            low ? "bg-red-600" : percent < 70 ? "bg-primary" : "bg-emerald-700",
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

export function PrinterMonitor({ printers }: { printers: PrinterStatus[] }) {
  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Giám sát máy in</h2>
        </div>
        <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
          {printers.length} máy
        </span>
      </div>
      <ul className="mt-4 space-y-3">
        {printers.map((p) => {
          const s = stateStyle[p.state];
          const Icon = s.danger ? AlertTriangle : Printer;
          return (
            <li key={p.id} className={cn("rounded-lg p-3.5", s.card)}>
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    "flex items-center gap-2 font-medium",
                    s.danger && "text-red-700",
                  )}
                >
                  <Icon className={cn("size-5", s.danger ? "text-red-600" : "text-primary")} />
                  {p.name}
                </span>
                <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", s.badge)}>
                  {p.stateLabel}
                </span>
              </div>
              {p.supplies.length > 0 && (
                <div className="mt-3 flex gap-4">
                  {p.supplies.map((sp) => (
                    <Supply key={sp.label} {...sp} />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
