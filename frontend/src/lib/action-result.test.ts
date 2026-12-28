import { afterEach, describe, expect, it, vi } from "vitest";
import { act, dbErrorMessage, unwrap, UserError } from "./action-result";

afterEach(() => vi.restoreAllMocks());

describe("thông báo lỗi cho người dùng", () => {
  it("giữ câu tiếng Việt do database trả về", () => {
    expect(dbErrorMessage({ code: "P0001", message: "Đơn chưa nhận đủ tiền đặt cọc" })).toBe("Đơn chưa nhận đủ tiền đặt cọc");
    expect(dbErrorMessage({ code: "40001", message: "Đơn hàng đã được cập nhật bởi người khác" })).toContain("người khác");
  });
  it("không lộ lỗi kỹ thuật", () => {
    expect(dbErrorMessage({ code: "23514", message: 'violates check constraint "x"' }, "Lỗi chung")).toBe("Lỗi chung");
    expect(dbErrorMessage({ code: "42P01", message: "Không có bảng" }, "Lỗi chung")).toBe("Lỗi chung");
    expect(dbErrorMessage({ code: "42501", message: "permission denied for table payments" })).toContain("không có quyền");
  });
  it("trả lỗi nghiệp vụ qua giá trị, phía gọi nhận lại đúng câu", async () => {
    const result = act("x", async () => { throw new UserError("Mã đã tồn tại"); });
    await expect(result).resolves.toEqual({ ok: false, error: "Mã đã tồn tại" });
    await expect(unwrap(result)).rejects.toThrow("Mã đã tồn tại");
    await expect(unwrap(act("x", async () => 5))).resolves.toBe(5);
  });
  it("lỗi bất ngờ thì dùng câu chung và ghi log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await act("x", async () => { throw new Error("socket hang up"); });
    expect(r.ok ? "" : r.error).not.toContain("socket");
    expect(log).toHaveBeenCalledOnce();
  });
});
