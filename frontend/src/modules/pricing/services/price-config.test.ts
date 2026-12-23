import { describe, expect, it } from "vitest";
import { initialPriceVersions, roundTo, trialPrice, validateConfig } from "./price-config";

const active = initialPriceVersions.find((v) => v.status === "active")!.config;

describe("roundTo", () => {
  it("làm tròn theo đơn vị", () => {
    expect(roundTo(1249, 100)).toBe(1200);
    expect(roundTo(1250, 100)).toBe(1300);
  });
  it("đơn vị 0 giữ nguyên", () => {
    expect(roundTo(1234, 0)).toBe(1234);
  });
});

describe("trialPrice", () => {
  it("dưới 100 trang không giảm giá", () => {
    const r = trialPrice(active, { size: "A4", paper: "ford80", color: "bw", pages: 10, copies: 5 });
    expect(r.qty).toBe(50);
    expect(r.factor).toBe(1);
    expect(r.total).toBe(r.unit * 50);
  });
  it("từ 100 trang giảm 5%, từ 500 trang giảm 10%", () => {
    const base = { size: "A4", paper: "ford80", color: "color", pages: 1 } as const;
    expect(trialPrice(active, { ...base, copies: 100 }).factor).toBe(0.95);
    expect(trialPrice(active, { ...base, copies: 499 }).factor).toBe(0.95);
    expect(trialPrice(active, { ...base, copies: 500 }).factor).toBe(0.9);
  });
  it("A3 đắt hơn A4 và giấy dày đắt hơn giấy thường", () => {
    const v = { color: "color", pages: 1, copies: 1 } as const;
    const a4 = trialPrice(active, { ...v, size: "A4", paper: "ford80" }).unit;
    expect(trialPrice(active, { ...v, size: "A3", paper: "ford80" }).unit).toBeGreaterThan(a4);
    expect(trialPrice(active, { ...v, size: "A4", paper: "couche150" }).unit).toBeGreaterThan(a4);
  });
});

describe("validateConfig", () => {
  it("cấu hình hiện hành hợp lệ", () => {
    expect(validateConfig(active)).toEqual([]);
  });
  it("từ chối giá âm", () => {
    const bad = { ...active, fileEditFee: -1 };
    expect(validateConfig(bad).length).toBeGreaterThan(0);
  });
  it("từ chối bậc số lượng chồng nhau", () => {
    const bad = {
      ...active,
      qtyTiers: [
        { min: 1, max: 100, factor: 1 },
        { min: 50, max: null, factor: 0.9 },
      ],
    };
    expect(validateConfig(bad).some((e) => e.includes("chồng nhau"))).toBe(true);
  });
  it("từ chối khoảng trống giữa các bậc", () => {
    const bad = {
      ...active,
      qtyTiers: [
        { min: 1, max: 10, factor: 1 },
        { min: 20, max: null, factor: 0.9 },
      ],
    };
    expect(validateConfig(bad).some((e) => e.includes("khoảng trống"))).toBe(true);
  });
  it("bậc cuối phải không giới hạn trên", () => {
    const bad = { ...active, qtyTiers: [{ min: 1, max: 99, factor: 1 }] };
    expect(validateConfig(bad).some((e) => e.includes("không giới hạn"))).toBe(true);
  });
});
