"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Children, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Bảng dữ liệu dùng chung.
 * - Quá `pageSize` hàng thì chia trang, khỏi cuộn dài.
 * - Dưới màn hình md mỗi hàng thành một thẻ, mỗi ô có nhãn cột phía trước, khỏi cuộn ngang.
 */
export function Table({
  head,
  children,
  min = 640,
  pageSize = 10,
}: {
  head: { label: string; right?: boolean }[];
  children: ReactNode;
  min?: number;
  pageSize?: number;
}) {
  const rows = Children.toArray(children);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const [page, setPage] = useState(0);
  const current = Math.min(page, pages - 1);
  const ref = useRef<HTMLTableSectionElement>(null);

  // Gắn nhãn cột vào từng ô để hiện ở dạng thẻ trên điện thoại
  useLayoutEffect(() => {
    ref.current?.querySelectorAll("tr").forEach((tr) =>
      Array.from(tr.children).forEach((td, i) => {
        if (head[i]) td.setAttribute("data-label", head[i].label);
      }),
    );
  });

  return (
    <div>
      <div className="md:overflow-x-auto">
        <table className="w-full text-sm md:[min-width:var(--min)]" style={{ ["--min" as string]: `${min}px` }}>
          <thead className="hidden md:table-header-group">
            <tr className="bg-primary/5 text-xs tracking-wider text-muted-foreground uppercase">
              {head.map((h, i) => (
                <th key={h.label} className={cn("px-3 py-3 font-semibold", h.right ? "text-right" : "text-left", i === 0 && "rounded-l-lg", i === head.length - 1 && "rounded-r-lg")}>
                  {h.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody
            ref={ref}
            className={cn(
              "max-md:block max-md:space-y-3",
              "max-md:[&>tr]:block max-md:[&>tr]:rounded-xl max-md:[&>tr]:p-3 max-md:[&>tr]:ring-1 max-md:[&>tr]:ring-foreground/8",
              "max-md:[&>tr>td]:flex max-md:[&>tr>td]:items-start max-md:[&>tr>td]:justify-between max-md:[&>tr>td]:gap-3 max-md:[&>tr>td]:px-0! max-md:[&>tr>td]:py-1.5! max-md:[&>tr>td]:text-right",
              "max-md:[&>tr>td]:before:shrink-0 max-md:[&>tr>td]:before:text-left max-md:[&>tr>td]:before:text-xs max-md:[&>tr>td]:before:font-semibold max-md:[&>tr>td]:before:text-muted-foreground max-md:[&>tr>td]:before:content-[attr(data-label)]",
            )}
          >
            {rows.slice(current * pageSize, (current + 1) * pageSize)}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav aria-label="Phân trang" className="mt-3 flex items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">
            {current * pageSize + 1}–{Math.min(rows.length, (current + 1) * pageSize)} / {rows.length}
          </span>
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Trang trước" disabled={current === 0} onClick={() => setPage(current - 1)} className="grid size-8 place-items-center rounded-lg hover:bg-primary/10 disabled:opacity-40">
              <ChevronLeft className="size-4" />
            </button>
            <span className="px-2 tabular-nums">{current + 1}/{pages}</span>
            <button type="button" aria-label="Trang sau" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} className="grid size-8 place-items-center rounded-lg hover:bg-primary/10 disabled:opacity-40">
              <ChevronRight className="size-4" />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
