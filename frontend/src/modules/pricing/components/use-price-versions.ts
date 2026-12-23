"use client";

import { useCallback, useEffect, useState } from "react";
import { isLive } from "@/lib/mock-config";
import type { ActionResult } from "@/modules/reports/dto/report";
import { cancelPriceVersionAction, createPriceVersionAction, listPriceVersionsAction } from "../actions";
import { DEMO_TODAY, initialPriceVersions, type PriceVersion } from "../services/price-config";
import type { PriceConfig } from "../services/price-engine";

const LIVE = isLive("pricing");
const failed = { ok: false as const, error: "Không kết nối được bảng giá. Vui lòng thử lại." };

/** yyyy-MM-dd theo giờ Việt Nam; dữ liệu mẫu dùng ngày cố định */
export const pricingToday = () => (LIVE ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()) : DEMO_TODAY);

/** Các phiên bản bảng giá. create/cancel trả về lỗi dạng chữ, null là thành công. */
export function usePriceVersions() {
  const [versions, setVersions] = useState<PriceVersion[]>(LIVE ? [] : initialPriceVersions);
  const [loading, setLoading] = useState(LIVE);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const r = await listPriceVersionsAction().catch(() => failed);
    setLoading(false);
    setError(r.ok ? null : r.error);
    if (r.ok) setVersions(r.data);
  }, []);

  useEffect(() => {
    if (!LIVE) return;
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);

  const create = async (effectiveFrom: string, config: PriceConfig, replaceId?: string): Promise<ActionResult<string>> => {
    if (LIVE) {
      const r = await createPriceVersionAction({ effectiveFrom, config, replaceId }).catch(() => failed);
      if (r.ok) await reload();
      return r;
    }
    const versionNo = Math.max(...versions.map((v) => v.versionNo)) + 1;
    const created: PriceVersion = {
      id: `pv${versionNo}`, versionNo, effectiveFrom, status: "scheduled", createdBy: "Phạm Minh Quân", createdAt: "24/05/2025 14:20", ordersUsing: 0, config,
    };
    setVersions((vs) => [...vs.filter((v) => v.id !== replaceId), created]);
    return { ok: true, data: created.id };
  };

  const cancel = async (id: string): Promise<string | null> => {
    if (LIVE) {
      const r = await cancelPriceVersionAction(id).catch(() => failed);
      if (!r.ok) return r.error;
      await reload();
      return null;
    }
    setVersions((vs) => vs.filter((v) => v.id !== id));
    return null;
  };

  return { versions, loading, error, create, cancel };
}
