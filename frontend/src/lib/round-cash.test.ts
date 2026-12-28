import { describe, expect, it } from "vitest";
import { roundCash } from "./format";

describe("làm tròn khi thu tiền mặt", () => {
  it.each([[0, 0], [28_500, 29_000], [29_000, 29_000], [100_001, 101_000]])("%i đ thu %i đ", (due, cash) => {
    expect(roundCash(due)).toBe(cash);
  });
});
