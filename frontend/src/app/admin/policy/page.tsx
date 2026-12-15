import type { Metadata } from "next";
import { PolicyManager } from "@/modules/pricing/components";

export const metadata: Metadata = {
  title: "Chính sách kinh doanh – PrintFlow",
};

export default function AdminPolicyPage() {
  return <PolicyManager />;
}
