import { describe, expect, it } from "vitest";
import { canConfirmChange, manualTargets, startChange, stateOfStatus } from "./printer-status";

describe("trạng thái máy in", () => {
  it("6 trạng thái database ánh xạ sang 6 trạng thái giao diện khác nhau", () => {
    expect(new Set(Object.values(stateOfStatus)).size).toBe(6);
  });
  it("máy sự cố chỉ mở lại qua phiếu sự cố, máy đang in chỉ được tạm dừng", () => {
    expect(manualTargets("error", true)).toEqual([]);
    expect(manualTargets("running", true)).toEqual(["paused"]);
  });
  it("chỉ Admin ngừng dùng hoặc dùng lại máy", () => {
    expect(manualTargets("idle", false)).not.toContain("offline");
    expect(manualTargets("idle", true)).toContain("offline");
    expect(manualTargets("retired", false)).toEqual([]);
  });
  it("mở ô lý do cho máy hoặc thao tác khác thì ô trống và chưa xác nhận được", () => {
    const typed = { ...startChange("paused"), reason: "Kẹt giấy khay 1" };
    expect(canConfirmChange(typed)).toBe(true);
    for (const next of [startChange("maintenance"), startChange("paused")]) {
      expect(next.reason).toBe("");
      expect(canConfirmChange(next)).toBe(false);
    }
  });
  it("lý do phải đủ 3 ký tự, không tính khoảng trắng", () => {
    expect(canConfirmChange({ to: "paused", reason: "  ab  " })).toBe(false);
    expect(canConfirmChange({ to: "paused", reason: " abc " })).toBe(true);
  });
});
