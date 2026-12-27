import { describe, expect, it } from "vitest";
import { customerSearchFilter } from "./customer-search";

describe("customerSearchFilter", () => {
  it("tìm theo SĐT khi chỉ gõ số, bỏ khoảng trắng và đổi đầu +84", () => {
    expect(customerSearchFilter("0911 000")).toEqual({ column: "phone", pattern: "%0911000%" });
    expect(customerSearchFilter("+84 911 000 001")).toEqual({ column: "phone", pattern: "%0911000001%" });
  });

  it("tìm theo tên và không coi % _ là ký tự đại diện", () => {
    expect(customerSearchFilter("  Phạm Minh ")).toEqual({ column: "customer_name", pattern: "%Phạm Minh%" });
    expect(customerSearchFilter("a%_b")).toEqual({ column: "customer_name", pattern: "%a\\%\\_b%" });
  });

  it("chuỗi trống hoặc chỉ có dấu thì không lọc", () => {
    expect(customerSearchFilter("  ")).toBeNull();
    expect(customerSearchFilter("+")).toBeNull();
  });
});
