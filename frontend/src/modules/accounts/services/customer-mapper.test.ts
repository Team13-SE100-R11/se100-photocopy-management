import { describe, expect, it } from "vitest";
import { toAccountCustomers, totalSpent } from "./customer-mapper";

const customer = { id: "c1", customer_name: "Khách A", phone: "0912345678", email: null, no_show_count: 1 };
const order = { customer_id: "c1", order_code: "DH-1", status: "delivered", total_amount: "50000", created_at: "2026-12-20T18:00:00Z", print_files: [{ original_name: "de-cuong.pdf" }] };

describe("toAccountCustomers", () => {
  it("ghép đơn vào đúng khách, đổi trạng thái và ngày theo giờ Việt Nam", () => {
    const [c] = toAccountCustomers([customer], [order, { ...order, customer_id: "c2", order_code: "DH-2" }]);
    expect(c.phone).toBe("0912 345 678");
    expect(c.orders).toEqual([{ code: "DH-1", title: "de-cuong", date: "21/12/2026", total: 50000, status: "done" }]);
  });

  it("không tính đơn đã hủy vào tổng chi tiêu", () => {
    const [c] = toAccountCustomers([customer], [order, { ...order, order_code: "DH-2", status: "cancelled" }]);
    expect(totalSpent(c.orders)).toBe(50000);
  });
});
