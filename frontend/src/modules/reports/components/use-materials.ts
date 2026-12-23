"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { isLive } from "@/lib/mock-config";
import { createMaterialAction, listMaterialsAction, matchMaterialsAction, removeMaterialAction, setMaterialActiveAction } from "../actions";
import type { ActionResult } from "../dto/report";
import {
  getMaterials,
  getServerMaterials,
  matchMaterial,
  saveMaterials,
  subscribeMaterials,
  type MaterialMatch,
  type NewMaterial,
  type RestrictedMaterial,
} from "../services/copyright";

const LIVE = isLive("reports");
const failed = { ok: false as const, error: "Không kết nối được dữ liệu. Vui lòng thử lại." };

/** Danh mục hạn chế cho trang quản lý. Các thao tác trả về lỗi dạng chữ, null là thành công. */
export function useMaterials() {
  const mock = useSyncExternalStore(subscribeMaterials, getMaterials, getServerMaterials);
  const [live, setLive] = useState<RestrictedMaterial[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const r = await listMaterialsAction().catch(() => failed);
    setError(r.ok ? null : r.error);
    if (r.ok) setLive(r.data);
  }, []);

  useEffect(() => {
    if (!LIVE) return;
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);

  const change = async (
    onServer: () => Promise<ActionResult>,
    onMock: (list: RestrictedMaterial[]) => RestrictedMaterial[],
  ): Promise<string | null> => {
    if (!LIVE) {
      saveMaterials(onMock(getMaterials()));
      return null;
    }
    const r = await onServer().catch(() => failed);
    if (!r.ok) return r.error;
    await reload();
    return null;
  };

  return {
    list: LIVE ? (live ?? []) : mock,
    loading: LIVE && live === null && !error,
    error,
    add: (m: NewMaterial) => change(() => createMaterialAction(m), (l) => [{ ...m, id: `rm${Date.now()}`, active: true }, ...l]),
    setActive: (id: string, active: boolean) =>
      change(() => setMaterialActiveAction(id, active), (l) => l.map((x) => (x.id === id ? { ...x, active } : x))),
    remove: (id: string) => change(() => removeMaterialAction(id), (l) => l.filter((x) => x.id !== id)),
  };
}

/** Không đối chiếu được danh mục thì coi như cần nhân viên kiểm tra, không cho đơn vào thẳng hàng đợi */
const UNCHECKED: MaterialMatch = { title: "Chưa đối chiếu được danh mục hạn chế", restriction: "need_license" };

/** So tên các tệp trong đơn với danh mục hạn chế; `checking` là đang chờ server trả lời */
export function useMaterialMatches(names: string[]): { matches: (MaterialMatch | null)[]; checking: boolean } {
  const mock = useSyncExternalStore(subscribeMaterials, getMaterials, getServerMaterials);
  const [known, setKnown] = useState<Record<string, MaterialMatch | null>>({});
  const missing = LIVE ? [...new Set(names)].filter((n) => !(n in known)) : [];
  const key = JSON.stringify(missing);

  useEffect(() => {
    const ask = JSON.parse(key) as string[];
    if (!ask.length) return;
    let active = true;
    matchMaterialsAction(ask)
      .catch(() => failed)
      .then((r) => {
        if (active) setKnown((k) => ({ ...k, ...Object.fromEntries(ask.map((n, i) => [n, r.ok ? r.data[i] : UNCHECKED])) }));
      });
    return () => {
      active = false;
    };
  }, [key]);

  return {
    matches: names.map((n) => (LIVE ? (known[n] ?? null) : matchMaterial(n, mock))),
    checking: missing.length > 0,
  };
}
