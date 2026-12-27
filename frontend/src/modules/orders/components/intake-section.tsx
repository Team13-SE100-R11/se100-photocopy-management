import type { ReactNode } from "react";
import { stepStateLabel, TimelineMarker, type StepState } from "@/components/layout/timeline";

export function IntakeSection({
  step,
  title,
  subtitle,
  aside,
  state,
  last,
  children,
}: {
  step: string;
  title: string;
  subtitle: string;
  aside?: ReactNode;
  /** Trạng thái mốc trên dòng thời gian; bỏ trống nếu màn hình không theo dõi tiến độ */
  state?: StepState;
  /** Mốc cuối: không vẽ đường nối xuống */
  last?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="relative pl-12 sm:pl-14">
      <TimelineMarker state={state ?? "current"} last={last} />
      <section className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/8 sm:p-5">
        <header className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">Bước {step}{state && ` · ${stepStateLabel[state]}`}</p>
            <h2 className="text-lg leading-tight font-semibold">{title}</h2>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {aside}
        </header>
        <div className="mt-4">{children}</div>
      </section>
    </div>
  );
}

/** Nút chọn dạng segmented dùng chung cho khổ giấy, màu, mặt in… */
export function Segment<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-2">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={
              "flex h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none " +
              (active
                ? "bg-primary text-primary-foreground"
                : "bg-primary/5 text-foreground hover:bg-primary/10")
            }
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
