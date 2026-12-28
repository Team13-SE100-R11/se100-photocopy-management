
import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import type { ReactNode } from "react";
import { HeroArt } from "./hero-art";

/** Khung trang đăng nhập, đăng ký: cùng kiểu với trang giới thiệu */
export function AuthShell({ lead, accent, children }: { lead: string; accent: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen p-2 sm:p-4">
      <div className="sheet flex w-full flex-col rounded-[2rem] p-4 sm:p-8 md:rounded-[2.5rem]">
        <Link href="/" className="flex w-fit items-center gap-2 rounded-full text-2xl font-extrabold tracking-tight text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          <BrandLogo />
        </Link>
        <div className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 py-8 lg:grid-cols-2">
          <div className="hidden text-center lg:block">
            <p className="mb-10 font-heading text-3xl leading-tight font-extrabold tracking-[-0.045em] text-primary">
              {lead}
              <br />
              <span className="block text-7xl leading-[1.08]">{accent}</span>
            </p>
            <HeroArt />
          </div>
          <div className="mx-auto w-full max-w-md rounded-[2rem] bg-card p-6 shadow-2xl shadow-slate-900/10 sm:p-8">{children}</div>
        </div>
      </div>
    </main>
  );
}
