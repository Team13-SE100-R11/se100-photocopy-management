import { describe, expect, it } from "vitest";
import { computeDeposit, isQuoteExpired, needsPrepay, quoteMinutesLeft, quoteValidUntil } from "./quote-rules";

const t0 = new Date("2026-12-22T10:00:00Z");

describe("hiệu lực báo giá 30 phút", () => {
  it("hết hạn sau đúng 30 phút", () => {
    const until = quoteValidUntil(t0);
    expect(until.toISOString()).toBe("2026-12-22T10:30:00.000Z");
    expect(isQuoteExpired(until, new Date("2026-12-22T10:29:59Z"))).toBe(false);
    expect(isQuoteExpired(until, new Date("2026-12-22T10:30:00Z"))).toBe(true);
  });
  it("tính số phút còn lại, không âm", () => {
    const until = quoteValidUntil(t0);
    expect(quoteMinutesLeft(until, new Date("2026-12-22T10:10:30Z"))).toBe(20);
    expect(quoteMinutesLeft(until, new Date("2026-12-22T11:00:00Z"))).toBe(0);
  });
  it("cho phép đổi thời hạn theo bảng giá", () => {
    expect(quoteValidUntil(t0, 60).toISOString()).toBe("2026-12-22T11:00:00.000Z");
  });
});

describe("cọc", () => {
  it("đơn đến 200.000đ không cọc", () => {
    expect(computeDeposit({ total: 200_000, prepayRequired: false })).toBe(0);
  });
  it("đơn trên 200.000đ cọc 50%", () => {
    expect(computeDeposit({ total: 250_000, prepayRequired: false })).toBe(125_000);
  });
  it("cọc không làm tròn lên 1.000đ", () => {
    expect(computeDeposit({ total: 201_000, prepayRequired: false })).toBe(100_500);
  });
  it("khách bỏ đơn từ 2 lần trả trước 100%", () => {
    expect(computeDeposit({ total: 250_000, prepayRequired: true })).toBe(250_000);
  });
  it("khách bị gắn cờ trả trước 100% cả với đơn nhỏ", () => {
    expect(computeDeposit({ total: 60_000, prepayRequired: true })).toBe(60_000);
  });
  it("đơn 0đ không cọc", () => {
    expect(computeDeposit({ total: 0, prepayRequired: true })).toBe(0);
  });
});

describe("cọc theo chính sách đang hiệu lực", () => {
  const policy = { threshold: 100_000, pct: 30, noShowPrepay: 1 };
  it("dùng ngưỡng và tỷ lệ của chính sách", () => {
    expect(computeDeposit({ total: 150_000, prepayRequired: false, policy })).toBe(45_000);
    expect(computeDeposit({ total: 100_000, prepayRequired: false, policy })).toBe(0);
  });
  it("trả trước theo số lần bỏ đơn hoặc cờ của khách", () => {
    expect(needsPrepay({ no_show_count: 1 }, policy)).toBe(true);
    expect(needsPrepay({ no_show_count: 1 })).toBe(false);
    expect(needsPrepay({ no_show_count: 2 })).toBe(true);
    expect(needsPrepay({ no_show_count: 0, is_prepay_required: true })).toBe(true);
    expect(needsPrepay(null)).toBe(false);
  });
});
