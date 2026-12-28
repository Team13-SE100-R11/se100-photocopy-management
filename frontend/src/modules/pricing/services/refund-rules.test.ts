import { describe, expect, it } from "vitest";
import type { BillingOrder } from "../dto";
import { filterBillingOrders } from "./refund-rules";

const order = (code: string, customer: string, phone?: string): BillingOrder => ({
  code, customer, phone, total: 100_000, paid: 100_000, unitPrice: 300, pages: 10,
});
const orders = [
  order("DH-250524-006", "Trần Minh Khoa", "0912 345 678"),
  order("DH-250524-005", "Lê Minh Châu", "+84987654321"),
  order("DH-250524-012", "Đoàn Thanh niên"),
];
const codes = (q: string) => filterBillingOrders(orders, q).map((o) => o.code.slice(-3));

describe("filterBillingOrders", () => {
  it("để trống thì giữ nguyên danh sách", () => expect(codes("  ")).toEqual(["006", "005", "012"]));
  it("tìm theo mã đơn, không phân biệt hoa thường", () => expect(codes("dh-250524-006")).toEqual(["006"]));
  it("tìm tên có dấu và không dấu", () => {
    expect(codes("Trần khoa")).toEqual(["006"]);
    expect(codes("doan")).toEqual(["012"]);
    expect(codes("minh")).toEqual(["006", "005"]);
  });
  it("tìm số điện thoại bất kể cách viết", () => {
    expect(codes("0912345678")).toEqual(["006"]);
    expect(codes("0912.345")).toEqual(["006"]);
    expect(codes("0987 654 321")).toEqual(["005"]);
    expect(codes("+84 912 345 678")).toEqual(["006"]);
  });
  it("không khớp thì trả về rỗng", () => expect(codes("không có")).toEqual([]));
});
