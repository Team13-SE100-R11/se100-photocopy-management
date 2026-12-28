import { describe, expect, it } from "vitest";
import { normalizePhone } from "./tracking-mock";

describe("so khớp số điện thoại của đơn", () => {
  it.each(["0906235814", "+84906235814", "84906235814", "+84 906 235 814", "0906.235.814"])("coi %s là cùng một số", (input) => {
    expect(normalizePhone(input)).toBe("0906235814");
  });

  it("không gộp hai số khác nhau", () => {
    expect(normalizePhone("0906235815")).not.toBe(normalizePhone("+84906235814"));
  });
});
