import { describe, expect, it, vi } from "vitest";
import { BusinessError, fail, ok, toResult } from "./service-result";

describe("service-result", () => {
  it("ok và fail dựng đúng cấu trúc", () => {
    expect(ok(1)).toEqual({ ok: true, data: 1 });
    expect(fail("NOT_FOUND", "Không tìm thấy")).toEqual({
      ok: false,
      error: { code: "NOT_FOUND", message: "Không tìm thấy", fields: undefined },
    });
  });
  it("BusinessError giữ nguyên mã và thông điệp", () => {
    const r = toResult(new BusinessError("QUOTE_EXPIRED", "Báo giá đã hết hạn"));
    expect(r).toEqual({ ok: false, error: { code: "QUOTE_EXPIRED", message: "Báo giá đã hết hạn", fields: undefined } });
  });
  it("lỗi lạ trả INTERNAL, không lộ thông điệp gốc", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = toResult(new Error('relation "x" does not exist'));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe("INTERNAL");
      expect(r.error.message).not.toContain("relation");
    }
    spy.mockRestore();
  });
});
