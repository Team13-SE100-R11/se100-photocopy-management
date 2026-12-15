"use client";

import { AlertTriangle, CheckCircle2, Info, X, XCircle, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "success" | "error" | "warn" | "info";

interface Toast {
  id: number;
  tone: Tone;
  text: string;
}

const toneMeta: Record<Tone, { icon: LucideIcon; cls: string }> = {
  success: { icon: CheckCircle2, cls: "bg-emerald-600 text-white" },
  error: { icon: XCircle, cls: "bg-red-600 text-white" },
  warn: { icon: AlertTriangle, cls: "bg-amber-500 text-white" },
  info: { icon: Info, cls: "bg-foreground text-background" },
};

const ToastContext = createContext<{ show: (text: string, tone?: Tone) => void } | null>(null);

/** Thông báo nhanh: dưới cùng giữa màn hình trên mobile (trên thanh điều hướng), góc dưới phải trên PC. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const show = useCallback(
    (text: string, tone: Tone = "success") => {
      const id = ++seq.current;
      setToasts((t) => [...t.slice(-3), { id, tone, text }]);
      setTimeout(() => dismiss(id), tone === "error" ? 7000 : 4000);
    },
    [dismiss],
  );
  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:inset-x-auto lg:right-6 lg:bottom-6 lg:items-end lg:px-0"
      >
        {toasts.map((t) => {
          const m = toneMeta[t.tone];
          return (
            <div key={t.id} role={t.tone === "error" ? "alert" : "status"} className={cn("pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl px-4 py-3 text-sm font-medium shadow-lg animate-in fade-in slide-in-from-bottom-2", m.cls)}>
              <m.icon className="mt-0.5 size-5 shrink-0" />
              <span className="min-w-0 flex-1">{t.text}</span>
              <button type="button" aria-label="Đóng thông báo" onClick={() => dismiss(t.id)} className="grid size-6 shrink-0 place-items-center rounded-md opacity-80 hover:opacity-100">
                <X className="size-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast phải được dùng bên trong ToastProvider");
  return ctx;
}
