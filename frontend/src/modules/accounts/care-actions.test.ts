import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPublicCareRequest } from "./care-actions";

const mocks = vi.hoisted(() => ({
  authEnabled: true,
  getCurrentUser: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/auth-config", () => ({ get AUTH_ENABLED() { return mocks.authEnabled; } }));
vi.mock("@/lib/action-auth", () => ({ requirePermission: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: mocks.from, rpc: mocks.rpc }) }));

const own = { id: "own-customer", account_id: "account", phone: "0906235814" };
const orders: Record<string, { id: string; customer_id: string }> = {
  "DH-261229-001": { id: "own-order", customer_id: own.id },
  "DH-261229-002": { id: "other-order", customer_id: "someone-else" },
};
let saved: Record<string, unknown>[] = [];
let customerError: object | null = null;

const input = { customer: "Khách Mới", phone: "+84 906 235 814", content: "Tôi cần hỗ trợ về đơn in." };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authEnabled = true;
  saved = [];
  customerError = null;
  mocks.getCurrentUser.mockResolvedValue({ id: "account", role: "customer" });
  // Tài khoản tự đăng ký chưa xác minh số: hàm trong database báo lỗi
  mocks.rpc.mockResolvedValue({ data: null, error: { code: "P0001" } });
  mocks.from.mockImplementation((table: string) => {
    const filters: Record<string, string> = {};
    const query = {
      select: () => query,
      eq: (field: string, value: string) => { filters[field] = value; return query; },
      maybeSingle: async () => {
        if (table === "print_orders") return { data: orders[filters.order_code] ?? null, error: null };
        const match = filters.account_id === own.account_id && filters.phone === own.phone;
        return { data: match ? { id: own.id } : null, error: customerError };
      },
      insert: (row: Record<string, unknown>) => {
        if (table === "customer_care_requests") saved.push(row);
        const data = { id: "row", created_at: "2026-12-29T03:00:00Z", ...row };
        return { select: () => ({ single: async () => ({ data, error: null }) }) };
      },
    };
    return query;
  });
});

describe("createPublicCareRequest", () => {
  it("lưu yêu cầu vào hồ sơ của khách đang đăng nhập dù số chưa xác minh", async () => {
    expect((await createPublicCareRequest({ ...input, order: "dh-261229-001" })).ok).toBe(true);
    expect(saved).toEqual([expect.objectContaining({ customer_id: own.id, order_id: "own-order" })]);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("không cho gắn đơn của người khác", async () => {
    expect((await createPublicCareRequest({ ...input, order: "DH-261229-002" })).ok).toBe(false);
    expect(saved).toEqual([]);
  });

  it("vẫn chặn khách chưa đăng nhập dùng số chưa xác minh", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    expect((await createPublicCareRequest(input)).ok).toBe(false);
    expect(saved).toEqual([]);
  });

  it.each([
    ["khách vãng lai", null, input.phone],
    ["khách đăng nhập nhập số khác", { id: "account", role: "customer" }, "0906235899"],
  ])("%s đi qua upsert_guest_customer", async (_label, user, phone) => {
    mocks.getCurrentUser.mockResolvedValue(user);
    mocks.rpc.mockResolvedValue({ data: "guest-customer", error: null });
    expect((await createPublicCareRequest({ ...input, phone })).ok).toBe(true);
    expect(saved).toEqual([expect.objectContaining({ customer_id: "guest-customer" })]);
  });

  it("tắt đăng nhập thì không tra hồ sơ theo tài khoản mẫu", async () => {
    mocks.authEnabled = false;
    mocks.rpc.mockResolvedValue({ data: "guest-customer", error: null });
    expect((await createPublicCareRequest(input)).ok).toBe(true);
    expect(mocks.getCurrentUser).not.toHaveBeenCalled();
  });

  it("báo lỗi khi không đọc được hồ sơ, không tạo yêu cầu", async () => {
    customerError = { code: "XX000" };
    expect((await createPublicCareRequest(input)).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(saved).toEqual([]);
  });
});
