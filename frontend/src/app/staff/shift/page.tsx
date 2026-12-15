import type { Metadata } from "next";
import { ShiftClosing } from "@/modules/reports/components";
import { currentShift, shiftPayments } from "@/modules/reports/services";

export const metadata: Metadata = {
  title: "Chốt ca – PrintFlow",
};

export default function StaffShiftPage() {
  return <ShiftClosing shift={currentShift} payments={shiftPayments} />;
}
