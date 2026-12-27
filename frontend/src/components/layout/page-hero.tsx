import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { HeroArt } from "./hero-art";

/**
 * Tiêu đề trang dùng chung: nhãn, tiêu đề lớn (hai chữ cuối tô màu), nút thao tác, nhãn phụ và hình trang trí.
 * `description` vẫn nhận để không phải sửa nơi gọi, nhưng không hiển thị.
 */
export function PageHero({
  icon,
  eyebrow,
  title,
  actions,
  children,
  card,
  className,
}: {
  icon?: LucideIcon;
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  /** Nội dung trên thẻ xanh của hình trang trí */
  card?: { value: string; text: string };
  className?: string;
}) {
  const words = typeof title === "string" ? title.split(" ") : null;
  return (
    <header data-hero className={cn("flex items-center justify-between gap-6 overflow-hidden px-2 py-6 sm:px-6 sm:py-8", className)}>
      <div className="min-w-0 flex-1">
        {eyebrow && <p className="mb-4 inline-flex rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground">{eyebrow}</p>}
        <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
          {words && words.length > 2 ? (
            <>
              {words.slice(0, -2).join(" ")} <span className="text-brand-accent">{words.slice(-2).join(" ")}</span>
            </>
          ) : (
            title
          )}
        </h1>
        {actions && <div className="mt-5 flex flex-wrap items-center gap-2">{actions}</div>}
        {children && <div className="mt-5 flex flex-wrap gap-2 border-t border-foreground/10 pt-4">{children}</div>}
      </div>
      <HeroArt icon={icon} card={card} />
    </header>
  );
}

/** Nhãn nhỏ dưới tiêu đề trang */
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
