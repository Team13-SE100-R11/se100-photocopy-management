import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthShell } from "@/components/layout/auth-shell";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Đăng nhập – PrintFlow",
};

async function Form({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  return <LoginForm next={typeof next === "string" ? next : ""} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  if (!AUTH_ENABLED) redirect("/");
  return (
    <AuthShell lead="Chào mừng" accent="bạn quay lại">
      <h1 className="mb-5 text-3xl font-bold tracking-tight">Đăng nhập</h1>
      <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-muted" aria-hidden />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
