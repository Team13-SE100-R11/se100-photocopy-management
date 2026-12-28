import type { Metadata } from "next";
import { Landing } from "@/components/landing/landing";

export const metadata: Metadata = {
  title: "Printora – Đặt in online, nhận tại quầy",
  description: "Tải tệp, chọn cách in, biết giá ngay và hẹn giờ nhận tại tiệm.",
};

// Trang giới thiệu. Người đã đăng nhập được proxy chuyển thẳng về khu vực của mình.
export default function Home() {
  return <Landing />;
}
