import { describe, expect, it } from "vitest";
import { pickupWaitingSince } from "./delivery-store";

describe("pickupWaitingSince", () => {
  const ready = "2026-12-01T09:00:00+07:00";

  it("counts from the appointment when the order is printed early", () => {
    expect(pickupWaitingSince(ready, "2026-12-09T17:00:00+07:00")).toBe("2026-12-09T17:00:00+07:00");
  });

  it("counts from completion when there is no later appointment", () => {
    expect(pickupWaitingSince(ready)).toBe(ready);
    expect(pickupWaitingSince(ready, "2026-11-30T17:00:00+07:00")).toBe(ready);
  });
});
