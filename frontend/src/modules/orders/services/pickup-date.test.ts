import { describe, expect, it } from "vitest";
import { buildPickupDueAt, formatPickupEta, resolvePickupDate } from "./tracking-mock";

const now = new Date(2026, 11, 30, 9, 0);

describe("ngày hẹn lấy hàng", () => {
  it("cho chọn ngày trong 30 ngày tới, kể cả qua năm mới", () => {
    expect(resolvePickupDate("later", "2027-01-05", now)).toEqual({ date: "2027-01-05", min: "2026-12-31", max: "2027-01-29" });
    expect(resolvePickupDate("today", "2027-01-05", now).date).toBe("2026-12-30");
  });

  it.each([null, "", "2026-12-30", "2027-01-30"])("lấy ngày mai khi chọn %s", (picked) => {
    expect(resolvePickupDate("later", picked, now).date).toBe("2026-12-31");
  });

  it("hiển thị và lưu đúng ngày đã chọn", () => {
    expect(formatPickupEta("2026-12-30", "16:00", now)).toBe("Hôm nay lúc 16:00");
    expect(formatPickupEta("2026-12-31", "16:00", now)).toBe("Ngày mai lúc 16:00");
    expect(formatPickupEta("2027-01-05", "08:30", now)).toBe("Ngày 05/01 lúc 08:30");
    expect(buildPickupDueAt("2027-01-05", "08:30")).toBe("2027-01-05T08:30:00+07:00");
  });
});
