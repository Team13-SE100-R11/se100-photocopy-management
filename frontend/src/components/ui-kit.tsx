import { CheckCircle2, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Lớp CSS dùng chung cho các màn quản trị */
export const inputCls =
  "h-10 w-full rounded-lg bg-muted px-3 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
export const btnPrimary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50 disabled:shadow-none";
export const btnSoft =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-primary/10 px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50";
export const btnDanger =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-red-100 px-4 text-sm font-semibold text-red-700 transition-colors hover:bg-red-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50";

/** Khối nội dung có tiêu đề, icon và vùng thao tác */
export function Panel({
  icon: Icon,
  title,
  actions,
  children,
  className,
}: {
  icon?: LucideIcon;
  title?: ReactNode;
  /** Không hiển thị: giữ để không phải sửa nơi gọi */
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-3xl bg-card p-5 ring-1 ring-foreground/8 sm:p-6", className)}>
      {(title || actions) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && (
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                {Icon && (
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-tile text-primary">
                    <Icon className="size-4" />
                  </span>
                )}
                {title}
              </h2>
            )}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { id: T; label: string; icon?: LucideIcon; badge?: number }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1 rounded-3xl bg-card p-1.5 shadow-sm ring-1 ring-foreground/8">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            "flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            value === t.id ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground/80 hover:bg-primary/10",
          )}
        >
          {t.icon && <t.icon className="size-4" />}
          {t.label}
          {!!t.badge && <span className="grid size-5 place-items-center rounded-full bg-red-600 text-xs font-bold text-white">{t.badge}</span>}
        </button>
      ))}
    </div>
  );
}

const pillTones = {
  green: "bg-emerald-100 text-emerald-800",
  amber: "bg-amber-100 text-amber-800",
  red: "bg-red-100 text-red-700",
  blue: "bg-primary/10 text-primary",
  sky: "bg-sky-100 text-sky-800",
  gray: "bg-muted text-muted-foreground",
} as const;

export function Pill({ tone = "gray", children, className }: { tone?: keyof typeof pillTones; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", pillTones[tone], className)}>
      {children}
    </span>
  );
}

export function Notice({ children, tone = "success" }: { children: ReactNode; tone?: "success" | "warn" | "error" }) {
  const cls = {
    success: "bg-emerald-100 text-emerald-800",
    warn: "bg-amber-100 text-amber-900",
    error: "bg-red-100 text-red-800",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium", cls)}>
      <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function EmptyState({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-2xl border-2 border-dashed border-border p-8 text-center text-sm text-muted-foreground">
      <span className="mb-2 grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
        <Icon className="size-6" />
      </span>
      {children}
    </div>
  );
}

export { Table } from "./data-table";

export const rowCls = "border-b border-border/60 align-top transition-colors last:border-0 hover:bg-primary/5";
