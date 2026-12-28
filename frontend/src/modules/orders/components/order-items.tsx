import { formatVnd } from "@/lib/format";
import type { OrderItem } from "../services/tracking-mock";

/** Danh sách tài liệu trong đơn, mỗi tài liệu kèm cấu hình in riêng. Dùng cho trang theo dõi và hàng đợi. */
export function OrderItems({ items, showAmount = false }: { items: OrderItem[]; showAmount?: boolean }) {
  return (
    <ol className="space-y-2 text-sm">
      {items.map((it, i) => (
        <li key={`${i}-${it.name}`} className="rounded-lg bg-primary/5 p-2.5">
          <p className="flex items-start justify-between gap-3">
            <span className="min-w-0 font-medium break-words">
              {i + 1}.{" "}
              {it.fileId ? (
                <a href={`/api/files/${it.fileId}`} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:no-underline">
                  {it.name}
                </a>
              ) : (
                it.name
              )}
            </span>
            {showAmount && it.amount !== undefined && <span className="shrink-0 tabular-nums">{formatVnd(it.amount)}</span>}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {it.range ? `Trang ${it.range} (${it.pages} trang)` : `${it.pages} trang`} × {it.copies} bản
          </p>
          {it.pagesDeclared && <p className="text-xs font-medium text-amber-800">Số trang do khách khai, cần kiểm tra</p>}
          <p className="text-xs text-muted-foreground">{it.spec}</p>
          {it.finishing.length > 0 && <p className="text-xs text-muted-foreground">{it.finishing.join(", ")}</p>}
        </li>
      ))}
    </ol>
  );
}
