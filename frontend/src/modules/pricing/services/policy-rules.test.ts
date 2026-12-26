import { describe, expect, it } from "vitest";
import { dayOf } from "./policy-rules";

describe("dayOf", () => {
  it("lấy ngày theo giờ Việt Nam, không theo UTC", () => {
    expect(dayOf("2026-12-25T23:30:00+00:00")).toBe("2026-12-26");
    expect(dayOf("2026-12-26T16:59:00+00:00")).toBe("2026-12-26");
  });
});
