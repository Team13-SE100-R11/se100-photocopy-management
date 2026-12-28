import { describe, expect, it } from "vitest";
import { canAttachStoragePath, confirmBlocker, isGuestStoragePath, mapDbOrderToTracked, needsConfirm, sanitizeStorageFileName, isAllowedDocumentLink, isUnsafeFileName, paidOf, type DbOrderRow } from "./order-rules";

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

describe("đường dẫn tệp in", () => {
  const name = `1766650000000-0a1b2c3d-${sanitizeStorageFileName("Đề cương (bản cuối).pdf")}`;
  const bad = ["guests/", "guests/.", "guests/..", `guests/../customers/ABC/${name}`, `guests/x/${name}`, `guests/%2e%2e/${name}`, `guests\\..\\${name}`, `/guests/${name}`, "guests/tu-dat-ten.pdf"];

  it("chỉ nhận tệp khách vãng lai nằm đúng một tầng trong guests/", () => {
    expect(isGuestStoragePath(`guests/${name}`)).toBe(true);
    expect(isGuestStoragePath(`customers/ABC/${name}`)).toBe(false);
    for (const p of bad) expect(isGuestStoragePath(p), p).toBe(false);
  });

  it("tạo đơn chỉ gắn được tệp vãng lai hoặc tệp của chính tài khoản", () => {
    expect(canAttachStoragePath(`guests/${name}`, null)).toBe(true);
    expect(canAttachStoragePath(`customers/ABC/${name}`, "ABC")).toBe(true);
    for (const p of [...bad, `customers/ABC/${name}`, `customers/ABC/../XYZ/${name}`]) expect(canAttachStoragePath(p, "XYZ"), p).toBe(false);
    expect(canAttachStoragePath(`customers/null/${name}`, null)).toBe(false);
  });
});

describe("link tài liệu và số đã trả", () => {
  it("chỉ nhận link https của Google Drive, OneDrive, SharePoint", () => {
    for (const ok of ["https://drive.google.com/file/d/1/view", "https://1drv.ms/x", "https://truong.sharepoint.com/a"]) expect(isAllowedDocumentLink(ok)).toBe(true);
    for (const bad of ["http://drive.google.com/a", "https://drive.google.com.evil.test/a", "https://evil.test/drive.google.com", "https://drive.google.com@evil.test", "javascript:alert(1)", ""]) expect(isAllowedDocumentLink(bad)).toBe(false);
  });
  it("chặn tên tệp chạy được", () => {
    expect(isUnsafeFileName("virus.exe")).toBe(true);
    expect(isUnsafeFileName("bai-tap.pdf")).toBe(false);
  });
  it("cộng khoản đã xác nhận, trừ khoản đã hoàn", () => {
    expect(paidOf({
      payments: [{ amount: "100000", status: "confirmed" }, { amount: 50000, status: "pending" }],
      refund_requests: [{ amount: 20000, status: "paid" }, { amount: 5000, status: "pending" }],
    })).toBe(80000);
    expect(paidOf({})).toBe(0);
  });
});
