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

const STORE_ADDRESS = "120 Hai Bà Trưng, P. Đa Kao, Quận 1, TP.HCM";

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

  return (
    <div className="overflow-hidden rounded-2xl ring-1 ring-foreground/8">
      <div className="relative bg-linear-to-br from-sky-50 via-indigo-50 to-violet-50">
        <svg viewBox="0 0 620 200" role="img" aria-label={`Vị trí nhận hàng: ${STORE_ADDRESS}`} className="block h-auto w-full">
          <defs>
            <pattern id="streets" width="60" height="44" patternUnits="userSpaceOnUse">
              <path d="M0 22H60M30 0V44" stroke="currentColor" strokeOpacity="0.08" strokeWidth="6" />
            </pattern>
          </defs>
          <rect width="620" height="200" fill="url(#streets)" className="text-primary" />
          <rect x="70" y="120" width="110" height="52" rx="14" fill="oklch(0.9 0.08 155)" opacity="0.55" />
          <path d="M0 176C120 150 220 195 340 180S530 155 620 175V200H0Z" fill="oklch(0.85 0.07 230)" opacity="0.45" />
          <g transform="translate(310 92)">
            {!done && (
              <circle r="22" fill="oklch(0.52 0.22 264)" opacity="0.2">
                <animate attributeName="r" values="18;46;18" dur="2.4s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.35;0;0.35" dur="2.4s" repeatCount="indefinite" />
              </circle>
            )}
            <circle r="22" fill={done ? "oklch(0.7 0.17 160)" : "oklch(0.52 0.22 264)"} />
          </g>
        </svg>
        <span aria-hidden className="pointer-events-none absolute grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center text-white" style={{ left: "50%", top: "46%" }}>
          {done ? <CheckCheck className="size-5" /> : <Store className="size-5" />}
        </span>
        <span className="absolute bottom-3 left-3 rounded-lg bg-white/90 px-2.5 py-1 text-xs font-semibold shadow-sm backdrop-blur">Chi nhánh Trung tâm</span>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noreferrer"
          className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-white/90 px-2.5 py-1 text-xs font-semibold text-primary shadow-sm backdrop-blur transition-colors hover:bg-white"
        >
          <ExternalLink className="size-3.5" />
          Chỉ đường
        </a>
      </div>
      <div className="space-y-1 bg-card px-4 py-3 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <span className={cn("size-2 shrink-0 rounded-full", done ? "bg-emerald-500" : "animate-pulse bg-primary")} />
          {caption}
        </p>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" />
          {STORE_ADDRESS} • Mở cửa 07:30 – 17:30
        </p>
      </div>
    </div>
  );
}
