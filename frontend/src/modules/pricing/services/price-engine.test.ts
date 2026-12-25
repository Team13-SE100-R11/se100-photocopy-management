import { describe, expect, it } from "vitest";
import { computePortalQuote, computeQuote, defaultConfig, defaultPortalConfig } from "@/modules/orders/services";
import type { OrderFile } from "@/modules/orders/dto";
import type { PortalFile } from "@/modules/orders/dto/portal";
import { DEFAULT_PRICE_CONFIG as cfg, pagePrice, printPrice, qtyDiscountLabel, type PriceConfig } from "./price-engine";

const bw = { size: "A4", paper: "ford80", color: "bw" } as const;
const noPoints = { points: 0, usePoints: false };

const portalFile = (pages: number, patch: Partial<PortalFile["config"]> = {}): PortalFile => ({
  id: "p", name: "a.pdf", kind: "pdf", pages, sizeMb: 1, nativeSize: "A4", verdict: "", config: { ...defaultPortalConfig, ...patch },
});
const counterFile = (pages: number, patch: Partial<OrderFile["config"]> = {}): OrderFile => ({
  id: "c", name: "a.pdf", kind: "pdf", pages, sizeMb: 1, nativeSize: "A4", config: { ...defaultConfig, ...patch },
});

describe("printPrice", () => {
  it.each([
    [50, 15_000],
    [99, 29_700],
    [100, 28_500],
    [499, 142_200],
    [500, 135_000],
  ])("A4 trắng đen %i trang", (pages, total) => {
    expect(printPrice(cfg, { ...bw, pages, copies: 1 }).total).toBe(total);
  });

  it("bậc số lượng tính theo số trang × số bản", () => {
    expect(printPrice(cfg, { ...bw, pages: 20, copies: 5 }).total).toBe(28_500);
  });

  it("nhân hệ số khổ, màu và loại giấy", () => {
    expect(pagePrice(cfg, { size: "A3", paper: "couche300", color: "color" })).toBe(10_000);
    // 300 × 1,5 = 450, làm tròn 100đ
    expect(pagePrice(cfg, { ...bw, paper: "couche150" })).toBe(500);
  });

  it("nhãn giảm giá không lộ sai số dấu phẩy động", () => {
    expect(qtyDiscountLabel(0.95)).toBe("giảm 5% theo số lượng");
    expect(qtyDiscountLabel(0.93)).toBe("giảm 7% theo số lượng");
    expect(qtyDiscountLabel(1)).toBe("");
  });
});

describe("giá ở quầy và cổng khách", () => {
  const pairs = [["plain70", "ford80"], ["plain80", "couche150"], ["couche150", "couche300"]] as const;
  it.each(pairs)("giấy %s ở quầy bằng %s ở cổng khách", (paperId, paper) => {
    for (const size of ["A4", "A3"] as const)
      for (const color of ["color", "bw"] as const)
        for (const pages of [1, 120, 600]) {
          const counter = computeQuote([counterFile(pages, { paperId, size, color })], noPoints);
          const portal = computePortalQuote([portalFile(pages, { paper, size, color })], { ...noPoints, noShowCount: 0 });
          expect(counter.subtotal).toBe(portal.subtotal);
          expect(counter.total).toBe(portal.total);
        }
  });

  it.each([
    [1, 200_000],
    [2, 100_000],
  ] as const)("ép plastic tính theo tờ, in %i mặt", (sides, plastic) => {
    const printing = 15_000 * 2 * 0.95;
    expect(computePortalQuote([portalFile(50, { sides, copies: 2, color: "bw", finishing: ["plastic"] })], { ...noPoints, noShowCount: 0 }).subtotal).toBe(printing + plastic * 2);
    expect(computeQuote([counterFile(50, { sides, copies: 2, color: "bw", finishing: ["laminate"] })], noPoints).subtotal).toBe(printing + plastic * 2);
  });

  it.each([
    // [số trang trắng đen, số lần bỏ đơn, tổng tiền, cọc]
    [20, 1, 6_000, 0],
    [20, 2, 6_000, 6_000],
    [1_000, 1, 270_000, 135_000],
    [1_000, 2, 270_000, 270_000],
  ])("cổng khách: %i trang, bỏ đơn %i lần thì tổng %i, cọc %i", (pages, noShowCount, total, deposit) => {
    const quote = computePortalQuote([portalFile(pages, { color: "bw" })], { ...noPoints, noShowCount });
    expect([quote.total, quote.deposit]).toEqual([total, deposit]);
  });

  it("dùng bảng giá được truyền vào, kể cả giá gia công", () => {
    const next: PriceConfig = { ...cfg, base: { ...cfg.base, A4: { color: 2_000, bw: 500 } }, finishing: { ...cfg.finishing, spiral: 12_000 } };
    expect(computePortalQuote([portalFile(10, { finishing: ["spiral"] })], { ...noPoints, noShowCount: 0 }, next).subtotal).toBe(17_000);
    expect(computeQuote([counterFile(10, { finishing: ["spiral"] })], noPoints, next).subtotal).toBe(17_000);
  });
});
