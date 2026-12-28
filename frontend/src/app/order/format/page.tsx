import type { Metadata } from "next";
import { PageHero } from "@/components/layout/page-hero";
import { getCurrentUser } from "@/lib/auth";
import { FormatReport } from "@/modules/formatting/components/format-report";
import { aiConfig } from "@/modules/formatting/services/agent-client";

export const metadata: Metadata = {
  title: "Kiểm tra định dạng – Printora",
};

export default async function FormatPage() {
  // Báo cáo chạy ngay trên trình duyệt; chỉ phần nhờ AI mới cần key và đăng nhập
  const enabled = Boolean(aiConfig());
  const user = enabled ? await getCurrentUser().catch(() => null) : null;
  return (
    <>
      <PageHero title="Kiểm tra định dạng" />
      <FormatReport ai={!enabled ? "off" : user ? "ready" : "login"} />
    </>
  );
}
