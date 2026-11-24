"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

/**
 * Bộ lọc: nằm ngang trên màn hình md trở lên, thành bottom sheet bật bằng nút "Bộ lọc" dưới mốc đó (#161).
 * Các ô lọc chỉ được render một lần nên không bị trùng id.
 * Khi mở trên mobile, sheet được đưa ra document.body: thẻ cha có backdrop-blur sẽ làm `fixed`
 * bám theo thẻ cha thay vì màn hình, khiến sheet nằm khuất ngoài khung nhìn.
 */
export function FilterSheet({
  children,
  activeCount = 0,
  onReset,
  title = "Bộ lọc",
  className,
}: {
  children: ReactNode;
  /** Số bộ lọc đang bật, hiện trên nút ở mobile */
  activeCount?: number;
  onReset?: () => void;
  title?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Chỉ đưa ra body khi đang mở; ở màn hình md trở lên bộ lọc nằm ngang tại chỗ như cũ
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const wrap = (node: ReactNode) => (open && mobile ? createPortal(node, document.body) : node);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative inline-flex h-10 items-center gap-2 rounded-lg bg-primary/10 px-4 text-sm font-semibold text-primary md:hidden"
      >
        <SlidersHorizontal className="size-4" />
        {title}
        {activeCount > 0 && <span className="grid size-5 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{activeCount}</span>}
      </button>

      {open && createPortal(<button type="button" aria-label="Đóng bộ lọc" onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/40 md:hidden" />, document.body)}

      {wrap(<div
        role={open ? "dialog" : undefined}
        aria-label={title}
        className={cn(
          open
            ? "fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col gap-4 overflow-y-auto rounded-t-3xl bg-card p-5 pb-8 shadow-2xl animate-in slide-in-from-bottom"
            : "hidden",
          "md:static md:z-auto md:flex md:max-h-none md:flex-row md:flex-wrap md:items-center md:gap-3 md:overflow-visible md:rounded-none md:bg-transparent md:p-0 md:shadow-none md:animate-none",
          className,
        )}
      >
        <div className="flex items-center justify-between md:hidden">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" aria-label="Đóng" onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-lg hover:bg-muted">
            <X className="size-5" />
          </button>
        </div>
        {children}
        <div className="flex gap-2 md:hidden">
          {onReset && (
            <button type="button" onClick={onReset} className="h-11 flex-1 rounded-xl bg-muted text-sm font-semibold">
              Đặt lại
            </button>
          )}
          <button type="button" onClick={() => setOpen(false)} className="h-11 flex-1 rounded-xl bg-linear-to-r from-primary to-violet-600 text-sm font-semibold text-primary-foreground">
            Áp dụng
          </button>
        </div>
      </div>)}
    </>
  );
}
