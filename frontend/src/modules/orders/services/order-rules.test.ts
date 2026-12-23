import { describe, expect, it } from "vitest";
import { confirmBlocker, mapDbOrderToTracked, needsConfirm, type DbOrderRow } from "./order-rules";

const row = (patch: Partial<DbOrderRow> = {}): DbOrderRow => ({
  id: "1",
  order_code: "DH-261223-001",
  channel: "online",
  status: "pending",
  total_amount: 20000,
  due_at: null,
  note: null,
  version: 1,
  is_paused: false,
  pause_reason: null,
  cancel_reason: null,
  deposit_required: 0,
  deposit_state: "none",
  deposit_reported_at: null,
  deposit_txn_id: null,
  created_at: "2026-12-23T02:00:00Z",
  print_files: [{ id: "f1", original_name: "a.pdf", page_count: 3 }],
  ...patch,
});
const order = (patch?: Partial<DbOrderRow>) => mapDbOrderToTracked(row(patch));

describe("Xác nhận đơn vào hàng đợi", () => {
  it("cho xác nhận đơn không cần cọc và giữ mã tệp để mở", () => {
    const o = order();
    expect(needsConfirm(o)).toBe(true);
    expect(confirmBlocker(o)).toBeNull();
    expect(o.items?.[0].fileId).toBe("f1");
    expect(o.copyright).toBeUndefined();
  });

  it("đơn chưa xác nhận cọc không nằm trong danh sách", () => {
    const o = order({ deposit_required: 10000, deposit_state: "reported" });
    expect(needsConfirm(o)).toBe(false);
    expect(confirmBlocker(o)).toMatch(/đặt cọc/);
  });

  it("chặn khi còn tài liệu chờ duyệt hoặc bị từ chối bản quyền", () => {
    const reviews = (...results: ("pending" | "need_approval" | "allowed" | "rejected")[]) =>
      order({ copyright_reviews: results.map((result) => ({ result, note: result === "rejected" ? "Sách có bản quyền" : null })) });
    expect(confirmBlocker(reviews("allowed", "pending"))).toMatch(/chờ duyệt/);
    expect(confirmBlocker(reviews("need_approval"))).toMatch(/chờ duyệt/);
    expect(confirmBlocker(reviews("pending", "rejected"))).toMatch(/từ chối/);
    expect(reviews("rejected").copyrightNote).toBe("Sách có bản quyền");
    expect(confirmBlocker(reviews("allowed", "allowed"))).toBeNull();
  });

  it("không xác nhận lại đơn đã vào hàng đợi hoặc đang tạm dừng", () => {
    expect(confirmBlocker(order({ status: "queued" }))).toMatch(/đã được xử lý/);
    expect(confirmBlocker(order({ is_paused: true }))).toMatch(/tạm dừng/);
  });
});
