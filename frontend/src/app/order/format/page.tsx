import type { Metadata } from "next";
import { PageHero } from "@/components/layout/page-hero";
import { FormatAssistant } from "@/modules/formatting/components/format-assistant";

export const metadata: Metadata = {
  title: "Trợ lý định dạng – PrintFlow",
};

export default function FormatPage() {
  return (
    <>
      <PageHero title="Trợ lý định dạng" />
      <FormatAssistant />
    </>
  );
}
