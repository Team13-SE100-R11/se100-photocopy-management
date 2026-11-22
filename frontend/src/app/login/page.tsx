import type { Metadata } from "next";
import { Printer, ShieldCheck, Users, ClipboardList } from "lucide-react";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CurrentDate } from "@/components/current-date";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { demoAccounts } from "@/modules/accounts/services/auth-users";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Đăng nhập – PrintFlow",
};

async function Form({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  return (
    <LoginForm
      next={typeof next === "string" ? next : ""}
      demo={process.env.NODE_ENV === "production" ? [] : demoAccounts}
    />
  );
}

const points = [
  { icon: Users, text: "Khách hàng: đặt in, nhận báo giá tức thì, theo dõi đơn và chuyển khoản đặt cọc" },
  { icon: ClipboardList, text: "Nhân viên: tiếp nhận đơn, hàng đợi in, thanh toán và giao nhận" },
  { icon: ShieldCheck, text: "Quản trị viên: báo cáo, kho vật tư và toàn bộ vận hành chi nhánh" },
];

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  // Đăng nhập đang tắt: không có gì để đăng nhập, về trang chọn khu vực
  if (!AUTH_ENABLED) redirect("/");
  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_minmax(0,32rem)]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-linear-to-br from-primary via-indigo-600 to-violet-700 p-10 text-primary-foreground lg:flex">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-white/10 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="relative flex items-center gap-2">
          <Printer className="size-8" />
          <span className="text-2xl font-bold tracking-tight">PrintFlow</span>
        </div>
        <div className="relative">
          <h1 className="max-w-md text-4xl leading-tight font-extrabold">
            Quản lý tiệm in & photocopy trên một nền tảng
          </h1>
          <ul className="mt-8 max-w-md space-y-4">
            {points.map((p) => (
              <li key={p.text} className="flex items-start gap-3 rounded-xl bg-white/10 p-3 text-sm text-primary-foreground/95 ring-1 ring-white/15 backdrop-blur transition-transform hover:translate-x-1">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/15">
                  <p.icon className="size-4" />
                </span>
                {p.text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-primary-foreground/70">© <CurrentDate format="year" /> PrintFlow</p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-2 text-primary lg:hidden">
            <Printer className="size-7" />
            <span className="text-xl font-bold tracking-tight">PrintFlow</span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Đăng nhập</h2>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">
            Hệ thống sẽ đưa bạn đến đúng khu vực theo vai trò tài khoản.
          </p>
          <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-primary/5" aria-hidden />}>
            <Form searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </main>
  );
}
