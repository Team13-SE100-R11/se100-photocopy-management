"use client";

import { useSyncExternalStore } from "react";

/** Theo dõi một media query; ở server luôn trả về `false` để HTML khớp lúc hydrate. */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Mốc md (≥768px) của Tailwind: từ mốc này trở lên dùng giao diện PC */
export const useIsDesktop = () => useMediaQuery("(min-width: 768px)");
