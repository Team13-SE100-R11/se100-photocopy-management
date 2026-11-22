"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Ngày hoặc năm hiện tại, tính ở trình duyệt để không làm trang bị đóng băng thời gian lúc build. */
export function CurrentDate({ format }: { format: "date" | "year" }) {
  const text = useSyncExternalStore(
    subscribe,
    () => {
      const now = new Date();
      return format === "year"
        ? String(now.getFullYear())
        : now.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
    },
    () => "",
  );
  return <span suppressHydrationWarning>{text}</span>;
}
