import type { Metadata } from "next";
import { Clock, Printer, QrCode, Store } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Đăng nhập – PrintFlow",
};

async function Form({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  return <LoginForm next={typeof next === "string" ? next : ""} />;
}

const perks = [
  { icon: Clock, text: "Đặt in online, báo giá ngay" },
  { icon: QrCode, text: "Đặt cọc bằng VietQR" },
  { icon: Store, text: "Nhận tại quầy đúng giờ hẹn" },
];

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  if (!AUTH_ENABLED) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-[2.5rem] bg-card shadow-2xl ring-8 ring-white md:grid-cols-2">
        {/* Nhận diện PrintFlow: chỉ hiện trên màn hình rộng */}
        <section className="relative isolate hidden min-h-[34rem] flex-col justify-between overflow-hidden rounded-[2rem] p-8 text-white md:flex">
          <Image src="/landing/printer-poster.jpg" alt="" fill sizes="512px" className="-z-20 object-cover" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-slate-900/95 via-slate-900/70 to-slate-900/40" />
          <Link href="/" className="flex items-center gap-2">
            <span className="grid size-10 place-items-center rounded-xl bg-white/20">
              <Printer className="size-6" />
            </span>
            <span className="text-2xl font-bold tracking-tight">PrintFlow</span>
          </Link>
          <div>
            <p className="text-2xl leading-snug font-semibold">In tài liệu nhanh, nhận tại quầy.</p>
            <ul className="mt-6 space-y-3 text-sm">
              {perks.map((p) => (
                <li key={p.text} className="flex items-center gap-3">
                  <span className="grid size-8 place-items-center rounded-lg bg-white/20"><p.icon className="size-4" /></span>
                  {p.text}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-white/70">Chi nhánh Trung tâm • 120 Đường số 1, TP. Hồ Chí Minh</p>
        </section>

        <section className="p-6 sm:p-8">
          <Link href="/" className="mb-6 flex items-center justify-center gap-2 text-primary md:hidden">
            <Printer className="size-7" />
            <span className="text-xl font-bold tracking-tight">PrintFlow</span>
          </Link>
          <h1 className="mb-5 text-xl font-bold">Đăng nhập</h1>
          <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-muted" aria-hidden />}>
            <Form searchParams={searchParams} />
          </Suspense>
        </section>
      </div>
    </main>
  );
}
