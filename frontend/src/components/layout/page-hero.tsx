import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Banner đầu trang dùng chung: icon gradient, tiêu đề, mô tả và vùng thao tác bên phải. */
export function PageHero({
  icon: Icon,
  eyebrow,
  title,
  description,
  actions,
  children,
  className,
}: {
  icon: LucideIcon;
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Hàng chip/thống kê nhỏ dưới tiêu đề */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "relative overflow-hidden rounded-2xl bg-linear-to-br from-primary/12 via-violet-500/8 to-sky-400/10 p-5 shadow-sm ring-1 ring-primary/10 sm:p-6",
        className,
      )}
    >
      <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-violet-400/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-20 left-1/3 size-56 rounded-full bg-sky-400/15 blur-3xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-primary to-violet-500 text-primary-foreground shadow-lg shadow-primary/30">
            <Icon className="size-7" />
          </span>
          <div className="min-w-0">
            {eyebrow && <p className="text-xs font-semibold tracking-wider text-primary uppercase">{eyebrow}</p>}
            <h1 className="text-2xl leading-tight font-extrabold tracking-tight sm:text-3xl">{title}</h1>
            {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="relative mt-4 flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/** Chip thông tin nhỏ đặt trong PageHero */
export function HeroChip({ icon: Icon, children, tone = "default" }: { icon?: LucideIcon; children: ReactNode; tone?: "default" | "success" | "warn" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 backdrop-blur",
        tone === "success" && "bg-emerald-100/80 text-emerald-800 ring-emerald-200",
        tone === "warn" && "bg-amber-100/80 text-amber-900 ring-amber-200",
        tone === "default" && "bg-card/80 text-foreground/80 ring-foreground/8",
      )}
    >
      {Icon && <Icon className="size-3.5" />}
      {children}
    </span>
  );
}
