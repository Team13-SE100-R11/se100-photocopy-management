import type { Metadata } from "next";
import { Printer } from "lucide-react";
import Link from "next/link";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = {
  title: "Đăng ký – PrintFlow",
};

export default function RegisterPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2 text-primary">
          <Printer className="size-7" />
          <span className="text-xl font-bold tracking-tight">PrintFlow</span>
        </Link>
        <div className="rounded-2xl bg-card p-6 shadow-sm ring-1 ring-foreground/8">
          <h1 className="text-center text-xl font-bold">Tạo tài khoản</h1>
          <p className="mt-1 mb-5 text-center text-sm text-muted-foreground">Lưu lịch sử đơn và thông tin cho lần sau.</p>
          <RegisterForm />
        </div>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Đã có tài khoản?{" "}
          <Link href="/login?role=customer" className="font-semibold text-primary hover:underline">Đăng nhập</Link>
        </p>
      </div>
    </main>
  );
}
