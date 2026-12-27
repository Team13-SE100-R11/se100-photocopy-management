import type { Metadata } from "next";
import { ShiftPage } from "@/modules/reports/components/shift-page";

export const metadata: Metadata = {
  title: "Chốt ca – Printora",
};

export default function StaffShiftPage() {
  return <ShiftPage />;
}
