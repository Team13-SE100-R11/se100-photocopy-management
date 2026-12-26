import type { ReorderPreset } from "../../services/reorder";
import { finishLabels, specLabel } from "./spec-section";

/** Nhắc khách tải lại tệp theo đúng thứ tự để nhận cấu hình của đơn cũ */
export function ReorderBanner({ preset, onDismiss }: { preset: ReorderPreset; onDismiss: () => void }) {
  return (
    <div role="status" className="rounded-lg bg-primary/5 px-4 py-3 text-sm ring-1 ring-primary/20">
      <p className="font-semibold">Đặt lại đơn #{preset.orderCode}: hãy tải lại tệp theo thứ tự dưới đây</p>
      <ol className="mt-1.5 list-decimal space-y-1 pl-5">
        {preset.items.map((item, i) => (
          <li key={i}>
            <span className="font-medium break-all">{item.name}</span>
            <span className="text-muted-foreground">
              {" "}— {specLabel(item.config)} • {item.config.copies} bản
              {item.config.finishing.length > 0 && ` • ${finishLabels(item.config).join(", ")}`}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-1.5 text-muted-foreground">Giá tính theo bảng giá hiện tại.</p>
      <button type="button" onClick={onDismiss} className="mt-1 font-medium text-primary underline">
        Bỏ cấu hình đơn cũ
      </button>
    </div>
  );
}
