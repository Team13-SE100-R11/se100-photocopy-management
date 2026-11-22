import type { Metadata } from "next";
import { Printer } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { presetAccounts } from "@/modules/accounts/services/auth-users";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Đăng nhập – PrintFlow",
};

async function Form({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next, as } = await searchParams;
  const fromShop = typeof next === "string" && (next.startsWith("/staff") || next.startsWith("/admin"));
  const initialSide = as === "shop" || fromShop ? "shop" : "customer";
  return (
    <LoginForm
      key={initialSide}
      next={typeof next === "string" ? next : ""}
      initialSide={initialSide}
      presets={process.env.NODE_ENV === "production" ? [] : presetAccounts}
    />
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  if (!AUTH_ENABLED) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2 text-primary">
          <Printer className="size-7" />
          <span className="text-xl font-bold tracking-tight">PrintFlow</span>
        </Link>
        <div className="rounded-2xl bg-card p-6 shadow-sm ring-1 ring-foreground/8">
          <h1 className="mb-4 text-center text-xl font-bold">Đăng nhập</h1>
          <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-muted" aria-hidden />}>
            <Form searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
