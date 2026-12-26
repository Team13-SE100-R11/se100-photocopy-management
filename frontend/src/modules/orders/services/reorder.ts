import type { PortalConfig, PortalFile, PortalFinishId } from "../dto/portal";
import { portalFinishings, portalPapers } from "./portal-pricing";

/** Đặt lại đơn cũ (#204): chỉ mang theo cấu hình in, khách tải lại tệp và giá tính theo bảng giá hiện tại. */

export interface ReorderItem {
  name: string;
  config: PortalConfig;
}

export interface ReorderPreset {
  orderCode: string;
  items: ReorderItem[];
}

export interface DbReorderConfig {
  paper_size: string;
  paper_gsm: number;
  print_side: string;
  color_mode: string;
  copies: number;
  finishing_options: { ids?: unknown } | null;
}

export interface SavedReorderItem {
  name: string;
  size: string;
  color: boolean;
  spec: string;
  copies: number;
  finishing: string[];
}

const KEY = "printshop:reorder";
const sizes: PortalConfig["size"][] = ["A4", "A3", "A2", "A1", "A0", "Decal", "Photo"];
const toSize = (s: string): PortalConfig["size"] => (s === "custom" ? "Photo" : (sizes.find((x) => x === s) ?? "A4"));

export function configFromDb(c: DbReorderConfig): PortalConfig {
  const ids = Array.isArray(c.finishing_options?.ids) ? c.finishing_options.ids : [];
  return {
    size: toSize(c.paper_size),
    paper: c.paper_gsm === 300 ? "couche300" : c.paper_gsm === 150 ? "couche150" : "ford80",
    color: c.color_mode === "color" ? "color" : "bw",
    sides: c.print_side === "single" ? 1 : 2,
    copies: Math.max(1, c.copies),
    finishing: ids.filter((id): id is PortalFinishId => portalFinishings.some((f) => f.id === id)),
  };
}

/** Đơn lưu trên trình duyệt (chế độ mẫu) chỉ có nhãn hiển thị nên tra ngược từ nhãn */
export function configFromSaved(item: SavedReorderItem): PortalConfig {
  return {
    size: toSize(item.size),
    paper: portalPapers.find((p) => item.spec.includes(p.label))?.id ?? "ford80",
    color: item.color ? "color" : "bw",
    sides: item.spec.includes("2 mặt") ? 2 : 1,
    copies: Math.max(1, item.copies),
    finishing: portalFinishings.filter((f) => item.finishing.includes(f.label)).map((f) => f.id),
  };
}

/** Tệp mới thêm nhận cấu hình của tài liệu cũ cùng vị trí; tệp đã có giữ nguyên */
export function applyReorder(previous: PortalFile[], next: PortalFile[], preset: ReorderPreset | null): PortalFile[] {
  if (!preset) return next;
  const known = new Set(previous.map((f) => f.id));
  return next.map((f, i) => {
    const config = preset.items[i]?.config;
    return known.has(f.id) || !config ? f : { ...f, config: { ...config, finishing: [...config.finishing] } };
  });
}

export function saveReorder(preset: ReorderPreset) {
  sessionStorage.setItem(KEY, JSON.stringify(preset));
}

/** Đọc một lần rồi xóa, để lần vào trang sau không bị điền lại */
export function takeReorder(): ReorderPreset | null {
  const raw = sessionStorage.getItem(KEY);
  if (!raw) return null;
  sessionStorage.removeItem(KEY);
  try {
    return JSON.parse(raw) as ReorderPreset;
  } catch {
    return null;
  }
}
