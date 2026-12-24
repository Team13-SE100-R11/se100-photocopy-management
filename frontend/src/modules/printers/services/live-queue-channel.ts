"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { debounceWithMax } from "./debounce";

const TABLES = ["printers", "queue_entries", "print_progresses", "print_incidents", "print_orders"];
/** Một thao tác đổi nhiều bảng cùng lúc: gom lại để chỉ tải lại một lần */
const DEBOUNCE_MS = 300;
/** Thay đổi đến dồn dập không ngắt thì vẫn tải lại sau chừng này */
const MAX_WAIT_MS = 2_000;

/** Gọi onChange khi hàng đợi, máy hoặc đơn thay đổi, và mỗi lần nối lại được kết nối */
export function subscribeQueue(onChange: () => void): () => void {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return () => {};
  const { schedule, cancel } = debounceWithMax(onChange, DEBOUNCE_MS, MAX_WAIT_MS);
  let stopped = false;
  let channel: ReturnType<typeof supabase.channel> | undefined;
  // Nạp token đăng nhập trước khi nối: nối sớm hơn thì Realtime coi là khách và RLS chặn mọi thay đổi
  void supabase.realtime.setAuth().then(() => {
    if (stopped) return;
    channel = supabase.channel(`print-queue:${crypto.randomUUID()}`);
    for (const table of TABLES) channel.on("postgres_changes", { event: "*", schema: "public", table }, schedule);
    channel.subscribe((status: string) => {
      if (status === "SUBSCRIBED") schedule();
    });
  });
  return () => {
    stopped = true;
    cancel();
    if (channel) void supabase.removeChannel(channel);
  };
}
