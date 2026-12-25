import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_ORDER_PRICE_CONFIG,
  OrderPricingValidationError,
  canonicalizeFinishing,
  parsePriceRulesWithFallback,
  priceOrder,
  priceOrderFile,
  printPrice,
  resolveFinishKeys,
  resolvePaperKey,
  resolveSizeKey,
  sanitizeCustomerUpdatePatch,
} from "./order-pricing";

vi.mock("server-only", () => ({}));
import {
  PriceConfigUnavailableError,
  loadActivePriceConfig,
} from "../repositories/active-price";

describe("printPrice khớp quy tắc #75", () => {
  it("tính A4 trắng đen 50 / 100 / 500 trang ra 15.000đ / 28.500đ / 135.000đ", () => {
    const spec = { size: "A4" as const, paper: "ford80" as const, color: "bw" as const };
    expect(printPrice(DEFAULT_ORDER_PRICE_CONFIG, { ...spec, pages: 50, copies: 1 }).total).toBe(15_000);
    expect(printPrice(DEFAULT_ORDER_PRICE_CONFIG, { ...spec, pages: 100, copies: 1 }).total).toBe(28_500);
    expect(printPrice(DEFAULT_ORDER_PRICE_CONFIG, { ...spec, pages: 500, copies: 1 }).total).toBe(135_000);
  });

  it("làm tròn tổng đơn lên 1.000đ giống cổng khách và quầy", () => {
    const res = priceOrder(DEFAULT_ORDER_PRICE_CONFIG, [
      {
        paperSize: "A4",
        printSide: "double",
        colorMode: "bw",
        paperType: "normal",
        paperGsm: 80,
        selectedPages: 100,
        copies: 1,
      },
    ]);
    expect(res.subtotal).toBe(28_500);
    expect(res.totalAmount).toBe(29_000);
    expect(res.depositRequired).toBe(0);
  });
});

describe("ánh xạ loại giấy, màu, khổ và gia công", () => {
  it("suy luận đúng loại giấy từ paperType và paperGsm", () => {
    expect(resolvePaperKey({ paperType: "normal", paperGsm: 80 })).toBe("ford80");
    expect(resolvePaperKey({ paperType: "thick", paperGsm: 150 })).toBe("couche150");
    expect(resolvePaperKey({ paperType: "glossy", paperGsm: 100 })).toBe("couche150");
    expect(resolvePaperKey({ paperType: "thick", paperGsm: 160 })).toBe("couche300");
    expect(resolvePaperKey({ paperType: "thick", paperGsm: 300 })).toBe("couche300");
    expect(resolvePaperKey({ paperType: "cardstock", paperGsm: 70 })).toBe("couche300");
  });

  it("tính đúng A3 màu giấy dày và giấy bìa", () => {
    const a3Thick = priceOrderFile(DEFAULT_ORDER_PRICE_CONFIG, {
      paperSize: "A3",
      printSide: "single",
      colorMode: "color",
      paperType: "thick",
      paperGsm: 150,
      selectedPages: 10,
      copies: 2,
    });
    expect(a3Thick.unitPrice).toBe(6_000);
    expect(a3Thick.lineTotal).toBe(120_000);

    const a3Card = priceOrderFile(DEFAULT_ORDER_PRICE_CONFIG, {
      paperSize: "A3",
      printSide: "double",
      colorMode: "color",
      paperType: "thick",
      paperGsm: 300,
      selectedPages: 5,
      copies: 1,
    });
    expect(a3Card.unitPrice).toBe(10_000);
    expect(a3Card.lineTotal).toBe(50_000);
  });

  it("tính đúng gia công theo cuốn / tờ và fallback từ bindingType, coverType", () => {
    expect(
      resolveFinishKeys({
        finishingOptions: { ids: ["spiral", "laminate", "plastic", "trim"] },
      }),
    ).toEqual(["spiral", "plastic", "trim"]);

    expect(
      resolveFinishKeys({
        finishingOptions: {},
        bindingType: "thermal",
        coverType: "laminated",
      }),
    ).toEqual(["glue", "plastic"]);

    const priced = priceOrderFile(DEFAULT_ORDER_PRICE_CONFIG, {
      paperSize: "A4",
      printSide: "double",
      colorMode: "bw",
      paperType: "normal",
      paperGsm: 80,
      selectedPages: 11,
      copies: 2,
      finishingOptions: { ids: ["spiral", "plastic", "trim"] },
    });
    // 11 trang x 2 bản = 22 trang * 300 = 6.600
    // spiral: 2 cuốn * 10.000 = 20.000
    // plastic: ceil(11/2) * 2 = 12 tờ * 4.000 = 48.000; trim: 0
    expect(priced.printTotal).toBe(6_600);
    expect(priced.finishingTotal).toBe(68_000);
    expect(priced.lineTotal).toBe(74_600);
  });
});

describe("tính tiền cọc và nhiều tệp", () => {
  it("đơn trên 200.000đ cọc 50% làm tròn lên 1.000đ", () => {
    const res = priceOrder(DEFAULT_ORDER_PRICE_CONFIG, [
      {
        paperSize: "A4",
        printSide: "single",
        colorMode: "color",
        paperType: "normal",
        paperGsm: 80,
        selectedPages: 60,
        copies: 2,
      },
    ]);
    // 120 trang * 2.000 * 0.95 = 228.000 -> cọc 50% = 114.000
    expect(res.totalAmount).toBe(228_000);
    expect(res.depositRequired).toBe(114_000);
  });

  it("khách bắt trả trước 100% áp dụng cả với đơn nhỏ", () => {
    const res = priceOrder(
      DEFAULT_ORDER_PRICE_CONFIG,
      [
        {
          paperSize: "A4",
          printSide: "double",
          colorMode: "bw",
          paperType: "normal",
          paperGsm: 80,
          selectedPages: 50,
          copies: 1,
        },
      ],
      { prepayRequired: true },
    );
    expect(res.totalAmount).toBe(15_000);
    expect(res.depositRequired).toBe(15_000);
  });
});

describe("parsePriceRulesWithFallback", () => {
  it("dùng giá từ DB và fallback an toàn cho khóa bị thiếu", () => {
    const cfg = parsePriceRulesWithFallback([
      { rule_type: "base", rule_key: "A4:bw", value: "400", qty_min: null, qty_max: null },
      { rule_type: "qty_tier", rule_key: "tier1", value: 1, qty_min: 1, qty_max: 49 },
      { rule_type: "qty_tier", rule_key: "tier2", value: 0.8, qty_min: 50, qty_max: null },
    ]);
    expect(cfg.base.A4.bw).toBe(400);
    expect(cfg.base.A4.color).toBe(DEFAULT_ORDER_PRICE_CONFIG.base.A4.color);
    expect(printPrice(cfg, { size: "A4", paper: "ford80", color: "bw", pages: 50, copies: 1 }).total).toBe(16_000);

    const empty = parsePriceRulesWithFallback([]);
    expect(empty.base.A4.bw).toBe(300);
    expect(empty.qtyTiers).toHaveLength(3);
  });
});

describe("sanitizeCustomerUpdatePatch (#212)", () => {
  it("loại bỏ mọi trường tiền và không báo đổi cấu hình khi khách chỉ gửi giá", () => {
    const res = sanitizeCustomerUpdatePatch({
      total_amount: 0,
      deposit_required: 0,
      deposit_state: "confirmed",
      note: "Giao trước 17h",
      configs: [{ config_id: "cfg-1", unit_price: 0, line_total: 0, selected_page_count: 1 }],
    });
    expect(res.hasSpecChanges).toBe(false);
    expect(res.sanitizedTopPatch).toEqual({ note: "Giao trước 17h" });
    expect(res.configSpecPatches).toEqual([]);
  });

  it("nhận diện thay đổi thông số in và vẫn bỏ các trường tiền", () => {
    const res = sanitizeCustomerUpdatePatch({
      total_amount: 0,
      configs: [
        {
          config_id: "cfg-1",
          copies: 5,
          color_mode: "color",
          unit_price: 0,
          line_total: 0,
          selected_page_count: 1,
        },
      ],
    });
    expect(res.hasSpecChanges).toBe(true);
    expect(res.sanitizedTopPatch).toBeNull();
    expect(res.configSpecPatches).toEqual([
      { config_id: "cfg-1", spec: { copies: 5, color_mode: "color" } },
    ]);
  });
});

describe("chặn lách giá theo review PR #221", () => {
  it("hợp ids với bindingType/coverType và tự sinh labels, không bị lách bằng ids: []", () => {
    const priced = priceOrderFile(DEFAULT_ORDER_PRICE_CONFIG, {
      paperSize: "A4",
      printSide: "double",
      colorMode: "bw",
      paperType: "normal",
      paperGsm: 80,
      selectedPages: 10,
      copies: 2,
      bindingType: "thermal",
      coverType: "none",
      finishingOptions: { ids: [], labels: ["Đóng gáy keo"] },
    });
    expect(priced.finishingTotal).toBe(30_000);
    expect(priced.canonicalFinishing).toEqual({
      bindingType: "thermal",
      coverType: "none",
      finishingOptions: {
        ids: ["glue"],
        labels: ["Đóng gáy keo"],
      },
    });
  });

  it("bỏ hoàn toàn labels giả khi không có mã gia công nào", () => {
    const priced = priceOrderFile(DEFAULT_ORDER_PRICE_CONFIG, {
      paperSize: "A4",
      printSide: "double",
      colorMode: "bw",
      paperType: "normal",
      paperGsm: 80,
      selectedPages: 10,
      copies: 1,
      bindingType: "none",
      coverType: "none",
      finishingOptions: { ids: [], labels: ["Đóng gáy keo"] },
    });
    expect(priced.finishingTotal).toBe(0);
    expect(priced.canonicalFinishing).toEqual({
      bindingType: "none",
      coverType: "none",
      finishingOptions: {
        ids: [],
        labels: [],
      },
    });
    expect(canonicalizeFinishing(["spiral", "plastic"])).toEqual({
      bindingType: "spiral",
      coverType: "laminated",
      finishingOptions: {
        ids: ["spiral", "plastic"],
        labels: ["Đóng gáy lò xo", "Ép plastic"],
      },
    });
  });

  it("từ chối mã gia công lạ, ids không phải mảng, binding/cover chưa có giá", () => {
    expect(() =>
      resolveFinishKeys({ finishingOptions: { ids: ["gold-foil"] } }),
    ).toThrow(OrderPricingValidationError);
    expect(() =>
      resolveFinishKeys({ finishingOptions: { ids: "spiral" } }),
    ).toThrow(OrderPricingValidationError);
    for (const bindingType of ["hardcover", "staple", "booklet"]) {
      expect(() => resolveFinishKeys({ bindingType })).toThrow(OrderPricingValidationError);
    }
    for (const coverType of ["clear_plastic", "colored_paper"]) {
      expect(() => resolveFinishKeys({ coverType })).toThrow(OrderPricingValidationError);
    }
  });

  it("từ chối khổ giấy ngoài bảng giá và loại giấy decal", () => {
    for (const size of ["A2", "A1", "A0", "A5", "custom", ""]) {
      expect(() => resolveSizeKey(size)).toThrow(OrderPricingValidationError);
    }
    expect(() => resolvePaperKey({ paperType: "decal", paperGsm: 70 })).toThrow(
      OrderPricingValidationError,
    );
  });

  it("loadActivePriceConfig ném PriceConfigUnavailableError khi DB lỗi hoặc rỗng", async () => {
    const mockDbWith = (result: { data: unknown; error: { message: string } | null }) =>
      ({
        from: () => ({
          select: () => ({
            in: () => ({
              lte: () => ({
                order: () => ({
                  order: () => ({
                    limit: () => ({
                      maybeSingle: async () => result,
                    }),
                  }),
                }),
              }),
            }),
          }),
        }),
      }) as unknown as SupabaseClient;

    await expect(
      loadActivePriceConfig(mockDbWith({ data: null, error: { message: "db down" } })),
    ).rejects.toThrow(PriceConfigUnavailableError);

    await expect(
      loadActivePriceConfig(mockDbWith({ data: { id: "v1", price_rules: [] }, error: null })),
    ).rejects.toThrow(PriceConfigUnavailableError);

    await expect(
      loadActivePriceConfig(mockDbWith({ data: null, error: null })),
    ).rejects.toThrow(PriceConfigUnavailableError);
  });
});
