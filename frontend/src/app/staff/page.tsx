import { redirect } from "next/navigation";

// Nhân viên không có trang tổng quan; vào thẳng màn hình làm việc chính.
export default function StaffHome() {
  redirect("/staff/orders");
}
