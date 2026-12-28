import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/layout/auth-shell";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = {
  title: "Đăng ký – Printora",
};

export default function RegisterPage() {
  return (
    <AuthShell lead="Đặt in nhanh hơn" accent="với tài khoản">
      <h1 className="mb-5 text-3xl font-bold tracking-tight">Tạo tài khoản</h1>
      <RegisterForm />
      {AUTH_ENABLED && (
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Đã có tài khoản?{" "}
          <Link href="/login?role=customer" className="font-semibold text-primary hover:underline">Đăng nhập</Link>
        </p>
      )}
    </AuthShell>
  );
}
