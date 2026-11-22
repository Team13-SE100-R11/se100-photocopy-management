import type { Metadata } from "next";
import { OrderIntake } from "@/modules/orders/components";

export const metadata: Metadata = {
  title: "Tiếp nhận & Lập đơn – PrintFlow",
};

export default function OrderIntakePage() {
  return <OrderIntake />;
}
