"use client";

import { useCallback, useEffect, useState } from "react";
import type { ActionResult } from "../dto/report";

/** Tải dữ liệu từ server action khi mở trang; `load` phải giữ nguyên tham chiếu giữa các lần render */
export function useActionData<T>(load: () => Promise<ActionResult<T>>) {
  const [state, setState] = useState<{ from: typeof load; data: T | null; error: string | null } | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    load()
      .catch(() => ({ ok: false as const, error: "Không kết nối được dữ liệu. Vui lòng thử lại." }))
      .then((r) => {
        if (live) setState({ from: load, data: r.ok ? r.data : null, error: r.ok ? null : r.error });
      });
    return () => {
      live = false;
    };
  }, [load, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  // Đổi nguồn (ví dụ đổi tháng) thì không hiện số liệu của nguồn cũ
  const current = state?.from === load ? state : null;
  return { data: current?.data ?? null, error: current?.error ?? null, loading: !current, reload };
}
