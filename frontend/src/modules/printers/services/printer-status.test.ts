import { describe, expect, it } from "vitest";
import { manualTargets, stateOfStatus } from "./printer-status";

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
});
