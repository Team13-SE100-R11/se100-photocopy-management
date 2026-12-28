import { AlertTriangle, Droplet, FileText, Package, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StockItem, StockKind } from "../dto";
import { closingStock, stockLevel } from "../services";

const kindIcon = { paper: FileText, ink: Droplet, supply: Package } as const;

const lowLabel: Record<StockKind, string> = {
  paper: "Sắp hết giấy",
  ink: "Sắp hết mực",
  supply: "Sắp hết vật tư",
};

export function StockAlerts({
  items,
  onReceive,
  onAcknowledge,
  updatedAt,
}: {
  items: StockItem[];
  onReceive: (code: string) => void;
  onAcknowledge?: (item: StockItem) => void;
  /** Lần tải dữ liệu gần nhất */
  updatedAt?: Date | null;
}) {
  const low = items.filter((i) => stockLevel(i) !== "ok");
  return (
    <section aria-labelledby="alerts-title" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="alerts-title" className="flex items-center gap-2 text-lg font-semibold">
          <AlertTriangle className="size-5 shrink-0 text-red-600" />
          Cảnh báo tồn kho thấp
        </h2>
        {updatedAt && (
          <span className="text-sm text-muted-foreground">
            Cập nhật lúc {updatedAt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} ngày {updatedAt.toLocaleDateString("vi-VN")}
          </span>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {low.map((i) => {
          const critical = stockLevel(i) === "critical";
          const Icon = kindIcon[i.kind];
          const closing = closingStock(i);
          return (
            <article
              key={i.code}
              className={cn(
                "relative overflow-hidden rounded-xl p-5 shadow-sm ring-1 ring-foreground/5",
                critical ? "bg-red-100" : "bg-card",
              )}
            >
              <span
                className={cn(
                  "absolute top-0 right-0 grid size-16 place-items-center rounded-bl-[2rem] sm:size-20 sm:rounded-bl-[2.25rem]",
                  critical ? "bg-red-200/70 text-red-700" : "bg-sky-100 text-sky-700",
                )}
              >
                <Icon className="size-6 sm:size-7" />
              </span>
              <span
                className={cn(
                  "inline-block rounded-md px-2 py-0.5 text-xs font-semibold",
                  critical ? "bg-red-700 text-white" : "bg-sky-100 text-sky-800",
                )}
              >
                {critical ? "Cần nhập gấp" : lowLabel[i.kind]}
              </span>
              {i.alertStatus === "acknowledged" && (
                <span className="ml-2 inline-block rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                  Đã tiếp nhận
                </span>
              )}
              <h3 className={cn("mt-3 pr-16 text-lg leading-tight font-bold sm:pr-20 sm:text-xl", critical && "text-red-900")}>
                {i.name}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">Mã: {i.code}</p>
              <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
                <p className={critical ? "text-red-900" : "text-sky-900"}>
                  <span className="text-3xl font-bold sm:text-4xl">
                    {i.levelPct !== undefined ? `${i.levelPct}%` : closing.toLocaleString("vi-VN")}
                  </span>{" "}
                  <span className="text-sm">
                    {i.levelPct !== undefined
                      ? `dung lượng ${i.unit.toLowerCase()}`
                      : `${i.unit.toLowerCase()} còn lại`}
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {onAcknowledge && i.alertId && i.alertStatus === "open" && (
                    <button
                      type="button"
                      onClick={() => onAcknowledge(i)}
                      className="inline-flex min-h-10 shrink-0 items-center rounded-lg bg-card px-3 text-xs font-semibold text-foreground ring-1 ring-border hover:bg-muted"
                    >
                      Tiếp nhận
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onReceive(i.code)}
                    className={cn(
                      "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold whitespace-nowrap text-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
                      critical ? "bg-red-700 hover:bg-red-800" : "bg-primary hover:opacity-90",
                    )}
                  >
                    <Plus className="size-4" />
                    {critical ? "Nhập ngay" : "Nhập kho"}
                  </button>
                </div>
              </div>
              {i.levelPct !== undefined && (
                <div
                  role="progressbar"
                  aria-label={`Dung lượng ${i.name}`}
                  aria-valuenow={i.levelPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  <div className="h-full rounded-full bg-primary" style={{ width: `${i.levelPct}%` }} />
                </div>
              )}
            </article>
          );
        })}
        {low.length === 0 && (
          <p className="rounded-xl bg-card p-6 text-sm text-muted-foreground shadow-sm sm:col-span-2">
            Tất cả vật tư đều đủ định mức.
          </p>
        )}
      </div>
    </section>
  );
}
