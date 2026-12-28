"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  IdCard,
  Info,
  Split,
  Wrench,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useCurrentUserName } from "@/lib/current-user";
import { cn } from "@/lib/utils";
import {
  incidentTypes,
  severityOptions,
  technicians,
  type IncidentPrinterOption,
  type IncidentReport,
  type IncidentSeverity,
} from "../dto";

const field =
  "h-11 w-full appearance-none rounded-lg bg-primary/5 px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const label = "mb-1.5 block text-sm font-medium";

const severityStyle: Record<IncidentSeverity, { on: string; off: string }> = {
  critical: { on: "bg-red-100 ring-2 ring-red-600 text-red-900", off: "bg-red-50 hover:bg-red-100" },
  moderate: { on: "bg-amber-100 ring-2 ring-amber-600 text-amber-900", off: "bg-primary/5 hover:bg-amber-50" },
  minor: { on: "bg-sky-100 ring-2 ring-sky-600 text-sky-900", off: "bg-primary/5 hover:bg-sky-50" },
};

function Select({ children, ...props }: React.ComponentProps<"select">) {
  return (
    <div className="relative">
      <select {...props} className={field}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
    </div>
  );
}

interface LiveOptions {
  /** Người lập phiếu; bỏ trống khi chạy dữ liệu mẫu */
  reporter?: string;
  people?: readonly string[];
  severities?: typeof severityOptions;
}

/** Nội dung chỉ được mount khi hộp thoại mở: form luôn mới và giờ lập phiếu là giờ mở */
function IncidentForm({
  printers,
  ticketCode,
  defaultPrinterId,
  onClose,
  onSubmit,
  reporter,
  people = technicians,
  severities = severityOptions,
}: {
  printers: IncidentPrinterOption[];
  ticketCode: string;
  defaultPrinterId?: string;
  onClose: () => void;
  onSubmit: (v: IncidentReport) => void;
} & LiveOptions) {
  const actor = useCurrentUserName();
  const [printerId, setPrinterId] = useState(defaultPrinterId ?? printers[0]?.id ?? "");
  const [severity, setSeverity] = useState<IncidentSeverity>("critical");
  const [type, setType] = useState<string>(incidentTypes[0]);
  const [description, setDescription] = useState("");
  const [technician, setTechnician] = useState<string>(people[0] ?? "");
  const [failover, setFailover] = useState(true);
  const [openedAt] = useState(() => new Date());

  const printer = printers.find((p) => p.id === printerId);
  const stopped = severity === "critical";
  const time = openedAt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  const canFailover = stopped && !!printer && printer.jobCount > 0 && printer.alternatives > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!printer) return;
        onSubmit({
          printerId,
          type,
          severity,
          description: description.trim(),
          technician,
          failover: canFailover && failover,
          ticketCode,
        });
      }}
    >
      <header className="flex items-start gap-4 bg-primary/5 p-5">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-red-100 text-red-700">
          <Wrench className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="incident-title" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xl font-bold">
            Báo sự cố máy in
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="font-semibold text-primary">{ticketCode}</span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-4" />
              Hôm nay, {time}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <IdCard className="size-4" />
              {reporter ?? `${actor} (${Number(time.slice(0, 2)) < 13 ? "ca sáng" : "ca chiều"})`}
            </span>
          </p>
        </div>
        <button
          type="button"
          aria-label="Đóng"
          onClick={onClose}
          className="grid size-10 place-items-center rounded-lg hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <X className="size-5" />
        </button>
      </header>

      <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="inc-printer" className={label}>
                Máy gặp sự cố <span className="text-red-600">*</span>
              </label>
              {printer && (
                <span className="mb-1.5 text-xs font-medium">Mã TS: {printer.assetCode}</span>
              )}
            </div>
            <Select id="inc-printer" required value={printerId} onChange={(e) => setPrinterId(e.target.value)}>
              {printers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.stateLabel})
                </option>
              ))}
            </Select>
          </div>

          <fieldset>
            <legend className={label}>
              Mức độ <span className="text-red-600">*</span>
            </legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {severities.map((s) => {
                const active = s.id === severity;
                return (
                  <label
                    key={s.id}
                    className={cn(
                      "cursor-pointer rounded-lg p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                      active ? severityStyle[s.id].on : severityStyle[s.id].off,
                    )}
                  >
                    <input
                      type="radio"
                      name="severity"
                      value={s.id}
                      checked={active}
                      onChange={() => setSeverity(s.id)}
                      className="sr-only"
                    />
                    <span className="block text-sm font-semibold">{s.label}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{s.hint}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="inc-type" className={label}>Loại sự cố</label>
              <Select id="inc-type" value={type} onChange={(e) => setType(e.target.value)}>
                {incidentTypes.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="inc-tech" className={label}>Người xử lý</label>
              <Select id="inc-tech" value={technician} onChange={(e) => setTechnician(e.target.value)}>
                {people.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <label htmlFor="inc-desc" className={label}>Mô tả hiện tượng & chẩn đoán ban đầu</label>
            <textarea
              id="inc-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ví dụ: giấy kẹt ở khay 2, đã mở nắp kiểm tra, cần thay trục kéo…"
              className="w-full resize-none rounded-lg bg-primary/5 p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>

        <aside className="space-y-4">
          <section
            className={cn(
              "rounded-xl p-4",
              canFailover ? "bg-red-50" : "bg-primary/5",
            )}
          >
            <h3 className="flex items-start gap-2 font-semibold">
              {stopped ? (
                <Split className="mt-0.5 size-5 shrink-0 text-red-700" />
              ) : (
                <Info className="mt-0.5 size-5 shrink-0 text-primary" />
              )}
              {stopped
                ? "Chuyển đơn đang in sang máy khác"
                : "Máy vẫn tiếp tục nhận lệnh in"}
            </h3>
            {stopped && printer && printer.jobCount > 0 ? (
              <>
                <p className="mt-2 text-sm text-muted-foreground">
                  {printer.name} hiện có{" "}
                  <b className="text-red-700">
                    {String(printer.jobCount).padStart(2, "0")} lệnh in
                    {printer.remainingPages > 0 &&
                      ` (${printer.remainingPages.toLocaleString("vi-VN")} trang còn lại)`}
                  </b>{" "}
                  chưa hoàn tất.
                </p>
                {printer.alternatives > 0 ? (
                  <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      checked={failover}
                      onChange={(e) => setFailover(e.target.checked)}
                      className="mt-0.5 size-4 accent-[var(--primary)]"
                    />
                    Tự chuyển phần còn lại sang máy đang rảnh; lý do sẽ được điền sẵn ({printer.alternatives} máy khả dụng)
                  </label>
                ) : (
                  <p role="alert" className="mt-3 flex items-start gap-2 text-sm font-medium text-red-700">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    Không còn máy rảnh. Các lệnh bị gián đoạn sẽ hiện trong bảng Điều phối để chờ máy hoặc phân công khi có máy.
                  </p>
                )}
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                {stopped
                  ? "Máy này không có lệnh in nào bị ảnh hưởng."
                  : "Chỉ ghi nhận sự cố để theo dõi và bảo dưỡng, hàng đợi in không thay đổi."}
              </p>
            )}
          </section>

          <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <h3 className="text-sm font-semibold">Sau khi lưu</h3>
            <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
              {[
                `Lập phiếu bảo dưỡng ${ticketCode} cho ${technician}`,
                stopped
                  ? "Chuyển máy sang trạng thái Bảo trì/Lỗi, ngừng nhận lệnh mới"
                  : "Giữ nguyên trạng thái máy",
                "Lưu vào lịch sử sự cố của máy",
              ].map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" />
                  {t}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      <footer className="flex justify-end gap-2 border-t border-border p-4">
        <button
          type="button"
          onClick={onClose}
          className="h-11 rounded-lg bg-muted px-5 text-sm font-medium hover:bg-muted/70"
        >
          Hủy
        </button>
        <button
          type="submit"
          className="h-11 rounded-lg bg-red-700 px-5 text-sm font-semibold text-white hover:bg-red-800 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          Lưu sự cố
        </button>
      </footer>
    </form>
  );
}

export function IncidentDialog({
  open,
  printers,
  ticketCode,
  defaultPrinterId,
  onClose,
  onSubmit,
  ...live
}: {
  open: boolean;
  printers: IncidentPrinterOption[];
  ticketCode: string;
  defaultPrinterId?: string;
  onClose: () => void;
  onSubmit: (v: IncidentReport) => void;
} & LiveOptions) {
  const ref = useRef<HTMLDialogElement>(null);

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
      aria-labelledby="incident-title"
      className="m-auto max-h-[calc(100vh-2rem)] w-[min(60rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/50"
    >
      {open && (
        <IncidentForm
          printers={printers}
          ticketCode={ticketCode}
          defaultPrinterId={defaultPrinterId}
          onClose={onClose}
          onSubmit={onSubmit}
          {...live}
        />
      )}
    </dialog>
  );
}
