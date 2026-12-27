"use client";

import { UserRound } from "lucide-react";
import type { StepState } from "@/components/layout/timeline";
import { IntakeSection } from "../intake-section";

export interface BuyerAccount {
  name: string;
  company?: string;
  points: number;
}

const field =
  "h-10 w-full rounded-lg bg-primary/5 px-3 text-sm outline-none ring-1 ring-transparent focus-visible:ring-2 focus-visible:ring-ring";

/** Đã đăng nhập: hiện tài khoản. Chưa đăng nhập: nhập họ tên, số điện thoại. */
export function BuyerSection({
  account,
  asGuest,
  name,
  onName,
  phone,
  onPhone,
  state,
}: {
  state: StepState;
  /** Tài khoản đang đăng nhập; null nếu chưa đăng nhập */
  account: BuyerAccount | null;
  asGuest: boolean;
  name: string;
  onName: (v: string) => void;
  phone: string;
  onPhone: (v: string) => void;
}) {
  return (
    <IntakeSection step="1" state={state} title="Người đặt" subtitle="">
      {account && !asGuest && (
        <div className="flex items-center gap-3 rounded-xl bg-primary/5 p-3.5 ring-1 ring-foreground/8">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <UserRound className="size-5" />
          </span>
          <span className="min-w-0 text-sm">
            <span className="block font-semibold">{account.name}</span>
            <span className="block text-xs text-muted-foreground">{account.company ?? "Tài khoản khách hàng"}</span>
          </span>
        </div>
      )}

      {asGuest && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="guest-name" className="mb-1.5 block text-sm font-medium">Họ tên <span className="text-red-600">*</span></label>
            <input id="guest-name" value={name} onChange={(e) => onName(e.target.value)} autoComplete="name" placeholder="Nguyễn Văn A" className={field} />
          </div>
          <div>
            <label htmlFor="guest-phone" className="mb-1.5 block text-sm font-medium">Số điện thoại <span className="text-red-600">*</span></label>
            <input id="guest-phone" value={phone} onChange={(e) => onPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="09xx xxx xxx" className={field} />
          </div>
        </div>
      )}
    </IntakeSection>
  );
}
