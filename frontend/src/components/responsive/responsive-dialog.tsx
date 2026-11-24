"use client";

import { ArrowLeft, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Hộp thoại ở màn hình md trở lên; dưới mốc đó là trang trượt toàn màn hình có nút quay lại (#161).
 */
export function ResponsiveDialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "md" | "lg";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby={titleId}
      className={cn(
        "m-0 h-dvh max-h-none w-screen max-w-none rounded-none bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/40",
        "md:m-auto md:h-auto md:max-h-[calc(100dvh-2rem)] md:rounded-2xl",
        size === "md" ? "md:w-[min(32rem,calc(100vw-2rem))]" : "md:w-[min(48rem,calc(100vw-2rem))]",
        "open:animate-in open:slide-in-from-right md:open:slide-in-from-right-0 md:open:zoom-in-95",
      )}
    >
      {open && (
        <div className="flex h-full max-h-[inherit] flex-col">
          <header className="sticky top-0 z-10 flex items-start gap-3 border-b border-border bg-card/95 px-4 py-3 backdrop-blur md:px-5 md:py-4">
            <button type="button" aria-label="Quay lại" onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-muted md:hidden">
              <ArrowLeft className="size-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-lg leading-tight font-semibold">{title}</h2>
              {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
            </div>
            <button type="button" aria-label="Đóng" onClick={onClose} className="hidden size-9 shrink-0 place-items-center rounded-lg hover:bg-muted md:grid">
              <X className="size-4" />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto px-4 py-4 md:px-5">{children}</div>
          {footer && <footer className="sticky bottom-0 flex justify-end gap-2 border-t border-border bg-card px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-5">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
