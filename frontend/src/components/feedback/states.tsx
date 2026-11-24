import { AlertTriangle, RotateCcw, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Khối khung xương khi đang tải */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-xl bg-muted", className)} />;
}

/** Khung xương của một trang quản lý: banner, hàng thẻ số và bảng */
export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Đang tải" className="space-y-5">
      <Skeleton className="h-28 rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}

/** Trạng thái trống: chưa có dữ liệu hoặc không có kết quả phù hợp */
export function EmptyBlock({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-2xl border-2 border-dashed border-border bg-card/60 p-8 text-center">
      <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-linear-to-br from-primary to-violet-500 text-primary-foreground shadow-md shadow-primary/30">
        <Icon className="size-7" />
      </span>
      <h2 className="text-lg font-bold">{title}</h2>
      {children && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Trạng thái lỗi kèm nút thử lại */
export function ErrorBlock({ title = "Đã xảy ra lỗi", children, onRetry }: { title?: string; children?: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="grid place-items-center rounded-2xl bg-red-50 p-8 text-center ring-1 ring-red-200">
      <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-red-100 text-red-600">
        <AlertTriangle className="size-7" />
      </span>
      <h2 className="text-lg font-bold text-red-800">{title}</h2>
      {children && <p className="mt-1 max-w-sm text-sm text-red-900/80">{children}</p>}
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700">
          <RotateCcw className="size-4" />
          Thử lại
        </button>
      )}
    </div>
  );
}
