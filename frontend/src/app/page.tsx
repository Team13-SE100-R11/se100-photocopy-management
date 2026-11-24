import { redirect } from "next/navigation";

// Trang đầu là trang đặt in của khách. Nhân viên và Admin vào qua link ở chân trang (/login?as=shop).
export default function Home() {
  redirect("/order");
}
