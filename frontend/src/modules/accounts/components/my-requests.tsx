"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useEffect, useState } from "react";
import { isLive } from "@/lib/mock-config";
import { cn } from "@/lib/utils";
import { listOwnCareRequests, listPublicCareRequests } from "../care-actions";
import { getServerRequests, getStaffRequests, getWebRequests, subscribeRequests } from "../services/care-store";
import { unwrap } from "@/lib/action-result";

const MINE = "printflow.my-requests";
const MINE_CHANGED = "printflow:my-requests";

/** Ghi nhớ yêu cầu khách vừa gửi trên trình duyệt này (khách vãng lai không có tài khoản) */
export function rememberRequest(id: string) {
  try {
    const ids = JSON.parse(localStorage.getItem(MINE) ?? "[]") as string[];
    localStorage.setItem(MINE, JSON.stringify([id, ...ids].slice(0, 20)));
    window.dispatchEvent(new Event(MINE_CHANGED));
  } catch {
    /* bỏ qua */
  }
}

const readMine = () => {
  try {
    return localStorage.getItem(MINE) ?? "[]";
  } catch {
    return "[]";
  }
};

const statusLabel = { new: "Đã gửi", processing: "Đang xử lý", closed: "Đã xong" } as const;

/** Yêu cầu hỗ trợ của khách và câu trả lời của tiệm */
export function MyRequests({ accountId, phone }: { accountId?: string; phone?: string }) {
  const all = useSyncExternalStore(subscribeRequests, getWebRequests, getServerRequests);
  const staffRequests = useSyncExternalStore(subscribeRequests, getStaffRequests, getServerRequests);
  const mineRaw = useSyncExternalStore((notify) => {
    const unsubscribe = subscribeRequests(notify);
    window.addEventListener(MINE_CHANGED, notify);
    return () => { unsubscribe(); window.removeEventListener(MINE_CHANGED, notify); };
  }, readMine, () => "[]");
  const ids = useMemo(() => {
    try { return JSON.parse(mineRaw) as string[]; } catch { return []; }
  }, [mineRaw]);
  const [remote, setRemote] = useState<typeof all>([]);
  const [liveError, setLiveError] = useState(false);
  const live = isLive("accounts");
  useEffect(() => {
    if (!live) return;
    let current = true;
    const load = async () => {
      try {
        const requests = accountId
          ? await unwrap(listOwnCareRequests(accountId))
          : phone && ids.length
            ? await unwrap(listPublicCareRequests({ phone, ids }))
            : [];
        if (current) { setRemote(requests); setLiveError(false); }
      } catch {
        if (current) setLiveError(true);
      }
    };
    void load();
    return () => { current = false; };
  }, [accountId, ids, live, phone]);
  const digits = (v?: string) => (v ?? "").replace(/\D/g, "");
  const list = live ? remote : [...all, ...staffRequests].filter((r) => ids.includes(r.id) || (phone && digits(r.phone) === digits(phone)));
  if (live && liveError) return <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">Không tải được yêu cầu hỗ trợ. Vui lòng tải lại trang.</p>;
  if (!list.length) return null;

  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <h2 className="text-lg font-semibold">Yêu cầu của bạn</h2>
      <ul className="mt-3 space-y-4">
        {list.map((r) => (
          <li key={r.id} className="rounded-xl bg-primary/5 p-3 text-sm">
            <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="font-mono">{r.id}{r.order ? ` • ${r.order}` : ""}</span>
              <span className={cn("rounded-full px-2 py-0.5 font-semibold", r.status === "closed" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800")}>
                {statusLabel[r.status]}
              </span>
            </p>
            <ul className="mt-2 space-y-2">
              {r.interactions.map((m) => (
                <li key={m.id} className={cn("max-w-[85%] rounded-xl px-3 py-2", m.direction === "out" ? "bg-card ring-1 ring-foreground/8" : "ml-auto bg-primary text-primary-foreground")}>
                  <p>{m.content}</p>
                  <p className={cn("mt-0.5 text-[11px]", m.direction === "out" ? "text-muted-foreground" : "text-primary-foreground/80")}>
                    {m.direction === "out" ? "PrintFlow" : "Bạn"} • {m.time}
                  </p>
                </li>
              ))}
            </ul>
            {r.resolution && <p className="mt-2 text-xs font-medium text-emerald-800">Kết quả: {r.resolution}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
