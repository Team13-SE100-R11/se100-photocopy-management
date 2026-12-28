import { Check, Clock, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StepState = "done" | "current" | "pending";

export const stepStateLabel: Record<StepState, string> = { done: "Đã xong", current: "Đang làm", pending: "Chưa tới" };

/** Vòng tròn mốc và đường nối xuống mốc sau. Đặt trong phần tử cha `relative` có chừa lề trái. */
export function TimelineMarker({ state, icon, last, className }: { state: StepState; icon?: LucideIcon; last?: boolean; className?: string }) {
  const Icon = state === "done" ? Check : (icon ?? Clock);
  return (
    <>
      <span
        aria-hidden
        className={cn(
          "absolute top-0 left-0 grid size-10 place-items-center rounded-full border-2",
          state === "done" && "border-primary bg-primary text-primary-foreground",
          state === "current" && "border-primary bg-card text-primary",
          state === "pending" && "border-foreground/15 bg-card text-muted-foreground",
          className,
        )}
      >
        <Icon className="size-5" />
      </span>
      {!last && <span aria-hidden className={cn("absolute top-11 bottom-1 left-[1.1875rem] w-0.5 rounded-full", state === "done" ? "bg-primary" : "bg-foreground/15")} />}
    </>
  );
}
