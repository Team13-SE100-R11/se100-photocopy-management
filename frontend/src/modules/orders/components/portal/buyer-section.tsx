"use client";

import { Coins, LogIn, User, UserRound } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { IntakeSection } from "../intake-section";

export interface BuyerAccount {
  name: string;
  company?: string;
  points: number;
}

const field =
  "h-10 w-full rounded-lg bg-primary/5 px-3 text-sm outline-none ring-1 ring-transparent focus-visible:ring-2 focus-visible:ring-ring";

/** Khách chọn đặt bằng tài khoản (được tích điểm) hoặc tiếp tục với tư cách khách vãng lai (nhập họ tên, số điện thoại). */
export function BuyerSection({
  account,
  asGuest,
  onAsGuest,
  name,
  onName,
  phone,
  onPhone,
}: {
  /** Tài khoản đang đăng nhập; null nếu chưa đăng nhập */
  account: BuyerAccount | null;
  asGuest: boolean;
  onAsGuest: (v: boolean) => void;
  name: string;
  onName: (v: string) => void;
  phone: string;
  onPhone: (v: string) => void;
}) {
  const option = (on: boolean) =>
    cn(
      "flex cursor-pointer items-start gap-3 rounded-xl p-3.5 ring-1 transition-all has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
      on ? "bg-primary/10 ring-2 ring-primary" : "bg-muted/50 ring-foreground/8 hover:bg-primary/5",
    );

  return (
    <IntakeSection step="1" title="Thông tin người đặt" subtitle="Đặt bằng tài khoản để tích điểm, hoặc tiếp tục với tư cách khách vãng lai">
      <div role="radiogroup" aria-label="Người đặt" className="grid gap-3 md:grid-cols-2">
        <label className={cn(option(!asGuest), !account && "opacity-80")}>
          <input type="radio" name="buyer" checked={!asGuest} disabled={!account} onChange={() => onAsGuest(false)} className="sr-only" />
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-primary to-violet-500 text-primary-foreground shadow-sm">
            <UserRound className="size-5" />
          </span>
          <span className="min-w-0 text-sm">
            {account ? (
              <>
                <span className="block font-semibold">{account.name}</span>
                <span className="block text-xs text-muted-foreground">{account.company ?? "Tài khoản khách hàng"}</span>
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  <Coins className="size-3" />
                  {account.points.toLocaleString("vi-VN")} điểm
                </span>
              </>
            ) : (
              <>
                <span className="block font-semibold">Đăng nhập tài khoản</span>
                <span className="block text-xs text-muted-foreground">Lưu lịch sử đơn và tích điểm cho lần sau</span>
                <Link href="/login?next=/order" className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                  <LogIn className="size-3.5" />
                  Đăng nhập ngay
                </Link>
              </>
            )}
          </span>
        </label>
        <label className={option(asGuest)}>
          <input type="radio" name="buyer" checked={asGuest} onChange={() => onAsGuest(true)} className="sr-only" />
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-primary shadow-sm">
            <User className="size-5" />
          </span>
          <span className="min-w-0 text-sm">
            <span className="block font-semibold">Khách vãng lai</span>
            <span className="block text-xs text-muted-foreground">Không cần tài khoản, tra cứu đơn bằng mã đơn và số điện thoại. Không tích điểm.</span>
          </span>
        </label>
      </div>

      {asGuest && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="guest-name" className="mb-1.5 block text-sm font-medium">Họ tên</label>
            <input id="guest-name" value={name} onChange={(e) => onName(e.target.value)} autoComplete="name" placeholder="Nguyễn Văn A" className={field} />
          </div>
          <div>
            <label htmlFor="guest-phone" className="mb-1.5 block text-sm font-medium">Số điện thoại</label>
            <input id="guest-phone" value={phone} onChange={(e) => onPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="09xx xxx xxx" className={field} />
          </div>
        </div>
      )}
    </IntakeSection>
  );
}
