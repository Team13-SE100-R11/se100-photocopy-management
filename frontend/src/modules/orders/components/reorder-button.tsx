"use client";

import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isLive } from "@/lib/mock-config";
import { loadReorderPreset } from "../services/load-reorder";
import { configFromSaved, saveReorder, type SavedReorderItem } from "../services/reorder";

/** Nút "Đặt lại" trong lịch sử đơn (#204). Đơn mẫu không lưu từng tài liệu thì không có nút. */
export function ReorderButton({ orderCode, items }: { orderCode: string; items?: SavedReorderItem[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = isLive("orders");
  if (!live && !items?.length) return null;

  const reorder = async () => {
    setBusy(true);
    setError(null);
    try {
      const preset = live
        ? await loadReorderPreset(orderCode)
        : { orderCode, items: (items ?? []).map((i) => ({ name: i.name, config: configFromSaved(i) })) };
      saveReorder(preset);
      router.push("/order");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không đặt lại được đơn này.");
      setBusy(false);
    }
  };

  return (
    <span className="flex flex-col items-start gap-1">
      <button type="button" onClick={reorder} disabled={busy}
        className="inline-flex h-9 items-center gap-1 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50">
        <RotateCcw className="size-4" /> Đặt lại
      </button>
      {error && <span role="alert" className="text-xs font-medium text-red-600">{error}</span>}
    </span>
  );
}
