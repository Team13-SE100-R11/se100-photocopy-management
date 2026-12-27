import { ArrowUpRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Nhãn nhỏ có chấm, đặt trên tiêu đề khối */
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-xs font-medium ring-1 ring-foreground/10">
      <span aria-hidden className="size-1.5 rounded-full bg-brand-accent" />
      {children}
    </p>
  );
}

/** Tiêu đề khối hai tông: phần đầu đậm, phần sau nhạt */
export function SectionTitle({ id, lead, rest, className }: { id?: string; lead: string; rest: string; className?: string }) {
  return (
    <h2 id={id} className={cn("text-3xl font-bold tracking-tight text-balance sm:text-4xl", className)}>
      {lead} <span className="text-foreground/50">{rest}</span>
    </h2>
  );
}

/** Một hàng trong danh sách: biểu tượng tròn, tiêu đề, mô tả; có `href` thì cả hàng bấm được */
export function ListRow({ icon: Icon, title, text, href, aside }: { icon: LucideIcon; title: string; text: string; href?: string; aside?: ReactNode }) {
  const body = (
    <>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-tile text-primary">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="mt-1 block text-sm text-muted-foreground">{text}</span>
      </span>
      {aside}
      {href && <ArrowUpRight aria-hidden className="size-5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />}
    </>
  );
  const cls = "group flex items-center gap-4 py-4";
  return (
    <li>
      {href ? (
        <Link href={href} className={cn(cls, "rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none")}>{body}</Link>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}
