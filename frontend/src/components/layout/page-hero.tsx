import type { LucideIcon } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Tiêu đề trang dùng chung: ảnh nền, nhãn nhỏ, một dòng tiêu đề lớn và nút thao tác.
 * `icon`, `description`, `children` vẫn nhận để không phải sửa nơi gọi,
 * nhưng không hiển thị: người dùng mở trang để làm việc, không cần đọc giới thiệu.
 */
export function PageHero({
  eyebrow,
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
    <header className={cn("relative isolate flex min-h-36 flex-wrap items-end justify-between gap-4 overflow-hidden rounded-[2rem] bg-primary p-5 text-white sm:min-h-44 sm:p-7", className)}>
      <Image src="/landing/paper-stack.jpg" alt="" fill sizes="(min-width: 1280px) 1280px, 100vw" className="-z-20 object-cover" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-primary via-primary/85 to-primary/20" />
      <div>
        {eyebrow && <p className="mb-3 inline-flex rounded-full px-3 py-1 text-xs font-medium ring-1 ring-white/45">{eyebrow}</p>}
        <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">{title}</h1>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/90 p-1.5 text-foreground backdrop-blur">{actions}</div>}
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
