import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Căn phải trên bảng (số tiền, số lượng) */
  right?: boolean;
  /** Cột làm tiêu đề của thẻ trên mobile (mặc định cột đầu tiên) */
  primary?: boolean;
  /** Không hiện trong thẻ trên mobile */
  hideOnCard?: boolean;
}

/**
 * Một component, hai bố cục: bảng từ màn hình md (≥768px) và danh sách thẻ dưới mốc đó (#161).
 * Chỉ dùng CSS để đổi bố cục nên không lệch giữa server và client.
 */
export function ResponsiveTable<T>({
  columns,
  rows,
  rowKey,
  actions,
  empty,
  rowClassName,
  minWidth = 720,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Nút thao tác của mỗi dòng: cột cuối trên bảng, chân thẻ trên mobile */
  actions?: (row: T) => ReactNode;
  empty?: ReactNode;
  rowClassName?: (row: T) => string | undefined;
  minWidth?: number;
}) {
  const primary = columns.find((c) => c.primary) ?? columns[0];
  const rest = columns.filter((c) => c !== primary && !c.hideOnCard);

  if (rows.length === 0) return <>{empty ?? <p className="py-8 text-center text-sm text-muted-foreground">Không có dữ liệu.</p>}</>;

  return (
    <>
      {/* Bảng: từ md trở lên */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm" style={{ minWidth }}>
          <thead>
            <tr className="bg-primary/5 text-xs tracking-wider text-muted-foreground uppercase">
              {columns.map((c, i) => (
                <th key={c.key} className={cn("px-3 py-3 font-semibold", c.right ? "text-right" : "text-left", i === 0 && "rounded-l-lg", !actions && i === columns.length - 1 && "rounded-r-lg")}>
                  {c.header}
                </th>
              ))}
              {actions && <th className="rounded-r-lg px-3 py-3 text-right font-semibold">Thao tác</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className={cn("border-b border-border/60 align-top transition-colors last:border-0 hover:bg-primary/5", rowClassName?.(row))}>
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-3 py-3", c.right && "text-right")}>
                    {c.cell(row)}
                  </td>
                ))}
                {actions && <td className="px-3 py-3"><div className="flex flex-wrap justify-end gap-2">{actions(row)}</div></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Danh sách thẻ: dưới md */}
      <ul className="space-y-3 md:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)} className={cn("rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/8", rowClassName?.(row))}>
            <div className="text-sm font-semibold">{primary.cell(row)}</div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
              {rest.map((c) => (
                <div key={c.key} className={cn("min-w-0", c.right && "text-right")}>
                  <dt className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{c.header}</dt>
                  <dd className="mt-0.5 break-words">{c.cell(row)}</dd>
                </div>
              ))}
            </dl>
            {actions && <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">{actions(row)}</div>}
          </li>
        ))}
      </ul>
    </>
  );
}
