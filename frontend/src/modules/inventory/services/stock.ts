import type { StockItem, StockLevel } from "../dto";

// Dữ liệu mẫu cho BM6 – thay bằng repository khi nối Supabase.
export const initialStock: StockItem[] = [
  { code: "VT-A4-DA80", name: "Giấy A4 Double A 80gsm", unit: "Ram", kind: "paper", spec: "Độ trắng 148% CIE", opening: 50, received: 20, issued: 66, minLevel: 10, maxLevel: 120, alertEnabled: true, receiveUnit: { label: "Thùng (5 ram)", factor: 5 }, unitCost: 345_000 },
  { code: "VT-A3-IK70", name: "Giấy A3 IK Plus 70gsm", unit: "Ram", kind: "paper", spec: "Độ trắng 146% CIE", opening: 25, received: 30, issued: 27, minLevel: 20, maxLevel: 80, alertEnabled: true, receiveUnit: { label: "Thùng (5 ram)", factor: 5 }, unitCost: 780_000 },
  { code: "VT-C300-A3", name: "Giấy Couche 300gsm (Khổ 32×43)", unit: "Tờ", kind: "paper", spec: "Bóng 2 mặt", opening: 1200, received: 2000, issued: 1450, minLevel: 500, maxLevel: 4000, alertEnabled: true, receiveUnit: { label: "Gói (100 tờ)", factor: 100 }, unitCost: 310_000 },
  { code: "VT-MK-C6100", name: "Hộp mực Cyan Konica Minolta", unit: "Ống", kind: "ink", spec: "TN-619C", opening: 3, received: 0, issued: 2, minLevel: 2, maxLevel: 8, alertEnabled: true, levelPct: 12, receiveUnit: { label: "Ống", factor: 1 }, unitCost: 1_950_000 },
  { code: "VT-LX-12MM", name: "Lò xo gáy xoắn nhựa 12mm", unit: "Hộp", kind: "supply", spec: "100 chiếc/hộp", opening: 12, received: 10, issued: 8, minLevel: 5, maxLevel: 30, alertEnabled: true, receiveUnit: { label: "Hộp", factor: 1 }, unitCost: 95_000 },
  { code: "VT-EP-A4", name: "Màng ép plastic A4 (80 mic)", unit: "Xấp", kind: "supply", spec: "100 tờ/xấp", opening: 18, received: 15, issued: 11, minLevel: 8, maxLevel: 40, alertEnabled: true, receiveUnit: { label: "Xấp", factor: 1 }, unitCost: 65_000 },
];

export const closingStock = (i: StockItem) => i.opening + i.received - i.issued;

export function levelFor(closing: number, minLevel: number, alertEnabled = true): StockLevel {
  if (!alertEnabled || closing > minLevel) return "ok";
  return closing / minLevel <= 0.4 ? "critical" : "low";
}

export const stockLevel = (i: StockItem): StockLevel => levelFor(closingStock(i), i.minLevel, i.alertEnabled);
