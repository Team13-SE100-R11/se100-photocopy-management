"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ActionResult } from "@/modules/reports/dto/report";
import { loadQueueAction } from "../actions";
import { toQueueJobs } from "../services/live-queue";
import { subscribeQueue } from "../services/live-queue-channel";
import { offline } from "./use-printers";

type Snapshot = Extract<Awaited<ReturnType<typeof loadQueueAction>>, { ok: true }>["data"];

const empty: Snapshot = { entries: [], printers: [], incidents: [], log: [], me: "", isAdmin: false, people: [] };

/** Dữ liệu màn hình hàng đợi, tự cập nhật khi máy khác thao tác (#91). onRemoteChange: tải lại dữ liệu đi kèm. run() chạy một thao tác rồi tải lại; lỗi trả về dạng chữ. */
export function useLiveQueue(onRemoteChange: () => void) {
  const [data, setData] = useState<Snapshot>(empty);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const r = await loadQueueAction().catch(() => offline);
    setLoading(false);
    setError(r.ok ? null : r.error);
    if (r.ok) setData(r.data);
  }, []);

  useEffect(() => {
    const t = setTimeout(reload, 0);
    // Cảnh báo sắp trễ tính theo giờ thật nên cần làm mới định kỳ kể cả khi không có thay đổi
    const every = setInterval(reload, 60_000);
    return () => {
      clearTimeout(t);
      clearInterval(every);
    };
  }, [reload]);

  useEffect(
    () =>
      subscribeQueue(() => {
        void reload();
        onRemoteChange();
      }),
    [reload, onRemoteChange],
  );

  const run = async <T,>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> => {
    const r = await fn().catch(() => offline);
    // Lỗi thường do người khác vừa thao tác trước, nên vẫn tải lại
    await reload();
    return r;
  };

  const jobs = useMemo(() => toQueueJobs(data.entries, data.printers), [data]);
  return { ...data, jobs, error, loading, reload, run };
}
