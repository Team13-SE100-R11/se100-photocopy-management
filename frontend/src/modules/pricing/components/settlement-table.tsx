import { Banknote, PackageCheck } from "lucide-react";
import { EmptyBlock } from "@/components/feedback/states";
import { ResponsiveTable } from "@/components/responsive/responsive-table";
import { cn } from "@/lib/utils";
import { formatVnd } from "@/lib/format";
import type { HandoverStatus } from "@/modules/delivery/dto";
import type { SettlementRow } from "../dto";

const handoverMeta: Record<HandoverStatus, { label: string; cls: string }> = {
  pending: { label: "Chờ khách nhận", cls: "bg-amber-100 text-amber-800" },
  done: { label: "Đã nhận đủ", cls: "bg-emerald-100 text-emerald-800" },
};

/** Đơn thật chưa in xong (hoặc đã xác nhận bỏ) thì chưa thể bàn giao */
const handoverOf = (r: SettlementRow) =>
  r.handover !== "done" && r.readyForPickup === false ? { label: "Chưa sẵn sàng giao", cls: "bg-muted text-muted-foreground" } : handoverMeta[r.handover];

// Thu tiền mặt có làm tròn lên nên số đã thu có thể nhỉnh hơn tổng đơn
const due = (r: SettlementRow) => Math.max(0, r.total - r.paid);

export function SettlementTable({
  rows,
  onCollect,
  onHandover,
  loading = false,
}: {
  rows: SettlementRow[];
  onCollect: (code: string) => void;
  onHandover: (code: string) => void;
  loading?: boolean;
}) {
  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <h2 className="text-lg font-semibold">Thanh toán & Giao nhận</h2>
      <div className="mt-4">
        <ResponsiveTable
          rows={rows}
          rowKey={(r) => r.code}
          minWidth={860}
          empty={
            <EmptyBlock icon={Banknote} title={loading ? "Đang tải danh sách đơn…" : "Chưa có đơn chờ thanh toán"}>
              {loading ? "Vui lòng chờ trong giây lát." : "Các đơn hoàn tất in hoặc chờ thu tiền sẽ hiển thị tại đây."}
            </EmptyBlock>
          }
          columns={[
            { key: "code", header: "Mã đơn", primary: true, cell: (r) => <span className="font-semibold whitespace-nowrap text-primary">{r.code}</span> },
            { key: "customer", header: "Khách hàng", cell: (r) => r.customer },
            { key: "total", header: "Tổng tiền", right: true, cell: (r) => <span className="font-medium whitespace-nowrap">{formatVnd(r.total)}</span> },
            {
              key: "due",
              header: "Còn phải thu",
              right: true,
              cell: (r) => (
                <span className={cn("font-medium whitespace-nowrap", due(r) > 0 ? "text-red-600" : "text-emerald-700")}>
                  {due(r) > 0 ? formatVnd(due(r)) : "Đã thanh toán"}
                </span>
              ),
            },
            {
              key: "channel",
              header: "Hình thức nhận",
              cell: (r) => (
                <>
                  <span className="block">Nhận tại quầy</span>
                  {r.note && <span className="block text-xs text-muted-foreground">{r.note}</span>}
                </>
              ),
            },
            {
              key: "handover",
              header: "Bàn giao",
              cell: (r) => (
                <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap", handoverOf(r).cls)}>
                  {handoverOf(r).label}
                </span>
              ),
            },
          ]}
          actions={(r) => (
            <>
              {due(r) > 0 && (
                <button
                  type="button"
                  onClick={() => onCollect(r.code)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md bg-primary/10 px-3 py-2 text-xs font-medium whitespace-nowrap text-primary hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <Banknote className="size-3.5" />
                  Thu tiền
                </button>
              )}
              {r.handover !== "done" && r.readyForPickup !== false && (
                <button
                  type="button"
                  disabled={!r.readyForPickup && due(r) > 0}
                  title={!r.readyForPickup && due(r) > 0 ? "Cần thu đủ tiền trước khi bàn giao" : undefined}
                  onClick={() => onHandover(r.code)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md bg-primary px-3 py-2 text-xs font-medium whitespace-nowrap text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <PackageCheck className="size-3.5" />
                  {r.readyForPickup ? "Bàn giao" : "Xác nhận đã nhận đủ"}
                </button>
              )}
            </>
          )}
        />
      </div>
    </section>
  );
}
