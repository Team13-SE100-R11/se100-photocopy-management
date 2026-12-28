import type { Metadata } from "next";
import { PageHero } from "@/components/layout/page-hero";
import { SectionTitle } from "@/components/layout/section";
import { getCurrentUser } from "@/lib/auth";
import { FormatAssistant } from "@/modules/formatting/components/format-assistant";
import { SAMPLE_PLAN } from "@/modules/formatting/services";
import { assistantEnabled } from "@/modules/formatting/services/access";

export const metadata: Metadata = {
  title: "Trợ lý định dạng – Printora",
};

export default async function FormatPage() {
  // Đề xuất theo mẫu chạy ngay trên trình duyệt nên không cần đăng nhập
  const enabled = assistantEnabled();
  const user = enabled ? await getCurrentUser().catch(() => null) : null;
  return (
    <>
      <PageHero title="Trợ lý định dạng" />
      {enabled && <SectionTitle lead="Đúng chuẩn trình bày," rest="tệp gốc giữ nguyên" className="px-2 pt-4 pb-2" />}
      <FormatAssistant access={!enabled ? "off" : user || SAMPLE_PLAN ? "ready" : "login"} />
    </>
  );
}
