"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const TABLES = ["customer_care_requests", "customer_care_interactions"];
/** Một yêu cầu mới ghi cả hai bảng: gom lại để chỉ tải lại một lần */
const DEBOUNCE_MS = 300;

/** Gọi onChange khi có yêu cầu hoặc trao đổi mới, và mỗi lần nối lại được kết nối */
export function subscribeCare(onChange: () => void): () => void {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, DEBOUNCE_MS);
  };
  let stopped = false;
  let channel: ReturnType<typeof supabase.channel> | undefined;
  // Nạp token đăng nhập trước khi nối: nối sớm hơn thì Realtime coi là khách và RLS chặn mọi thay đổi
  void supabase.realtime.setAuth().then(() => {
    if (stopped) return;
    channel = supabase.channel(`care-requests:${crypto.randomUUID()}`);
    for (const table of TABLES) channel.on("postgres_changes", { event: "*", schema: "public", table }, schedule);
    channel.subscribe((status: string) => {
      if (status === "SUBSCRIBED") schedule();
    });
  });
  return () => {
    stopped = true;
    clearTimeout(timer);
    if (channel) void supabase.removeChannel(channel);
  };
}
