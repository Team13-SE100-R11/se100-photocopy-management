import { describe, expect, it } from "vitest";
import { addDays, fromVnLocal, maintenanceTimeError, toVnLocal } from "./maintenance";

describe("thời gian bảo trì", () => {
  it("đổi giờ Việt Nam sang UTC và ngược lại", () => {
    expect(fromVnLocal("2026-12-25T06:30")).toBe("2026-12-24T23:30:00.000Z");
    expect(toVnLocal("2026-12-24T23:30:00Z")).toBe("2026-12-25T06:30");
    expect(addDays("2026-12-31T07:00", 1)).toBe("2027-01-01T07:00");
  });
  it("từ chối giờ kết thúc trước giờ bắt đầu và lịch trong quá khứ", () => {
    const now = "2026-12-24T10:00";
    expect(maintenanceTimeError("2026-12-25T08:00", "2026-12-25T08:00", now)).toContain("kết thúc");
    expect(maintenanceTimeError("2026-12-24T09:00", "2026-12-24T11:00", now)).toContain("quá khứ");
    expect(maintenanceTimeError("2026-12-25T08:00", "2026-12-25T09:00", now)).toBeNull();
  });
});
