import {
  Check,
  CheckCheck,
  ClipboardCheck,
  Clock,
  ExternalLink,
  ListOrdered,
  MapPin,
  PackageCheck,
  Printer,
  Store,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { minutesBetween, trackingSteps } from "../../services";

const stepIcons: LucideIcon[] = [ClipboardCheck, Wallet, ListOrdered, Printer, PackageCheck, CheckCheck];

function elapsed(mins: number | null) {
  if (mins === null || mins < 0) return null;
  if (mins < 60) return `${mins} phút`;
  if (mins < 1440) return `${Math.floor(mins / 60)} giờ${mins % 60 ? ` ${mins % 60}p` : ""}`;
  return `${Math.floor(mins / 1440)} ngày`;
}

/**
 * Luồng xử lý đơn: các chặng nối với nhau bằng một đường tiến độ.
 * Ngang trên màn hình rộng, dọc trên màn hình hẹp.
 */
export function TrackingFlow({ step, times }: { step: number; times?: string[] }) {
  const last = trackingSteps.length - 1;
  const fill = (step / last) * 100;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-semibold text-muted-foreground">
          Chặng {step + 1}/{trackingSteps.length}
        </span>
        <span className={cn("rounded-full px-2.5 py-0.5 font-bold", step === last ? "bg-emerald-100 text-emerald-700" : "bg-primary/10 text-primary")}>
          {step === last ? "Hoàn tất" : `Đang ở: ${trackingSteps[step]}`}
        </span>
      </div>

      <ol className="relative grid gap-4 md:grid-cols-6 md:gap-0">
        {/* Đường nền và đường tiến độ (chỉ hiện ngang từ md) */}
        <div aria-hidden className="absolute top-6 right-[8.33%] left-[8.33%] hidden h-1 rounded-full bg-muted md:block">
          <div className="h-full rounded-full bg-linear-to-r from-primary to-violet-500 transition-[width] duration-700" style={{ width: `${fill}%` }} />
        </div>

        {trackingSteps.map((label, i) => {
          const Icon = stepIcons[i];
          const done = i < step;
          const current = i === step;
          const t = times?.[i];
          const prev = times?.[i - 1];
          const took = i > 0 && t && prev ? elapsed(minutesBetween(prev, t)) : null;
          return (
            <li key={label} aria-current={current ? "step" : undefined} className="relative flex items-center gap-3 md:flex-col md:gap-2 md:text-center">
              <span
                className={cn(
                  "relative z-10 grid size-12 shrink-0 place-items-center rounded-2xl transition-all",
                  done && "bg-linear-to-br from-primary to-violet-500 text-primary-foreground shadow-md shadow-primary/30",
                  current && "scale-110 bg-card text-primary shadow-lg shadow-primary/25 ring-2 ring-primary",
                  !done && !current && "bg-muted text-muted-foreground",
                )}
              >
                {current && step < last && <span aria-hidden className="absolute inset-0 animate-ping rounded-2xl bg-primary/20" />}
                {done ? <Check className="size-5" strokeWidth={3} /> : <Icon className="relative size-5" />}
              </span>
              <div className="min-w-0">
                <p className={cn("text-sm leading-tight", current ? "font-bold text-primary" : done ? "font-semibold" : "font-medium text-muted-foreground")}>{label}</p>
                {t ? (
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground tabular-nums md:justify-center">
                    <Clock className="size-3" />
                    {t}
                  </p>
                ) : (
                  <p className="mt-0.5 text-[11px] text-muted-foreground/70">Chưa tới</p>
                )}
                {took && <p className="text-[10px] text-muted-foreground/80">+{took}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const STORE_ADDRESS = "120 Đường số 1, TP. Hồ Chí Minh";

/**
 * Bản đồ cách điệu nơi nhận hàng: cửa hàng chỉ giao nhận trực tiếp tại quầy.
 * Chỉ nhấn mạnh chi nhánh và nhắc khách khi đơn đã hoàn thành.
 */
export function StoreMap({ step }: { step: number }) {
  const last = trackingSteps.length - 1;
  const ready = step === last - 1;
  const done = step >= last;
  const caption = done
    ? "Bạn đã nhận đủ hàng tại quầy"
    : ready
      ? "Đơn đã hoàn thành, mời bạn đến quầy nhận hàng (giữ tối đa 7 ngày)"
      : "Đơn đang được xử lý, bạn sẽ nhận hàng tại quầy chi nhánh";
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(STORE_ADDRESS)}`;

  // Khách nhận tại quầy chỉ cần địa chỉ và nút chỉ đường, không cần bản đồ lớn
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-primary/5 p-4 ring-1 ring-foreground/8">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl text-white", done ? "bg-emerald-500" : "bg-primary")}>
        {done ? <CheckCheck className="size-5" /> : <Store className="size-5" />}
      </span>
      <div className="min-w-0 flex-1 basis-56 text-sm">
        <p className="font-medium">{caption}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" />
          Chi nhánh Trung tâm • {STORE_ADDRESS} • 07:00 – 19:00
        </p>
      </div>
      <a
        href={mapsUrl}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-card px-3 text-sm font-semibold text-primary shadow-sm hover:bg-primary/10"
      >
        <ExternalLink className="size-4" />
        Chỉ đường
      </a>
    </div>
  );
}
