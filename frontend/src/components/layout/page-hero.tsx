import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Tiêu đề trang dùng chung: một dòng tiêu đề và nút thao tác.
 * `icon`, `eyebrow`, `description`, `children` vẫn nhận để không phải sửa nơi gọi,
 * nhưng không hiển thị: người dùng mở trang để làm việc, không cần đọc giới thiệu.
 */
export function PageHero({
  title,
  actions,
  className,
}: {
  icon?: LucideIcon;
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-center justify-between gap-3", className)}>
      <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Giữ để tương thích nơi gọi; không còn hiển thị trong PageHero. */
export function HeroChip({ icon: Icon, children, tone = "default" }: { icon?: LucideIcon; children: ReactNode; tone?: "default" | "success" | "warn" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1",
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
