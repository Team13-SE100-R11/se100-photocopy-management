import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { login, logout, register } from "./actions";

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(), signUp: vi.fn(), signOut: vi.fn(),
  getUserById: vi.fn(), deleteUser: vi.fn(),
}));
const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
const jar = vi.hoisted(() => ({ get: vi.fn(), delete: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: () => jar }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error("redirect " + url); } }));
vi.mock("@/lib/auth-config", () => ({ AUTH_ENABLED: true }));
vi.mock("@/lib/mock-config", () => ({ USE_MOCK: true }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => ({ auth }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ ...db, auth: { admin: auth } }) }));

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};
const registration = () => form({
  name: "Guest Test", phone: "+84 906 235 814", email: "Guest@example.test",
  password: "test-password", confirm: "test-password",
});
const user = { id: "uid", identities: [{ provider: "email" }] };
const rows: Record<string, object | null> = {};
const lookup = vi.fn();

afterEach(() => { vi.unstubAllEnvs(); });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test");
  vi.stubEnv("SUPABASE_SECRET_KEY", "test");
  rows.accounts = { id: "account", auth_user_id: user.id, is_active: true, role_id: "role" };
  rows.customers = { account_id: "account" };
  db.from.mockImplementation((table: string) => ({
    select: () => ({
      eq: (field: string, value: string) => {
        lookup(table, field, value);
        return { maybeSingle: () => ({ data: rows[table] }) };
      },
    }),
  }));
  auth.getUserById.mockResolvedValue({ data: { user: { email: "guest@example.test" } } });
  auth.signInWithPassword.mockResolvedValue({ data: { user } });
  auth.signUp.mockResolvedValue({ data: { user, session: null } });
  db.rpc.mockResolvedValue({ error: null });
  rows.customers = null;
  rows.employees = null;
});

describe("unified login", () => {
  beforeEach(() => { rows.customers = { account_id: "account" }; });

  it.each([
    ["Guest@example.test", "customer", "/order"],
    ["+84 906 235 814", "staff", "/staff"],
    ["NV0906235814", "admin", "/admin"],
  ])("routes %s using the database role", async (loginId, code, home) => {
    rows.roles = { code };
    if (code === "staff") {
      rows.customers = null;
      rows.employees = { account_id: "account" };
    }
    await expect(login({}, form({ login: loginId, password: "secret", next: "/admin", role: "admin" })))
      .rejects.toThrow("redirect " + home);
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "guest@example.test", password: "secret" });
    if (code === "staff") expect(lookup).toHaveBeenCalledWith("employees", "phone", "0906235814");
    if (code === "admin") expect(lookup).toHaveBeenCalledWith("accounts", "username", loginId.toLowerCase());
  });

  it("clears a session when the account is locked", async () => {
    rows.accounts = { is_active: false };
    expect((await login({}, form({ login: "user@example.test", password: "secret" }))).error).toBeTruthy();
    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it("signs out and clears the session before redirecting", async () => {
    await expect(logout()).rejects.toThrow("redirect /");
    expect(auth.signOut).toHaveBeenCalledOnce();
    expect(jar.delete).toHaveBeenCalledOnce();
  });
});

describe("customer registration", () => {
  it("refuses a phone used by an employee", async () => {
    rows.employees = { account_id: "account" };
    expect((await register({}, registration())).error).toContain("nhân viên");
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("refuses a phone that already has a customer record", async () => {
    rows.customers = { account_id: null };
    expect((await register({}, registration())).error).toContain("liên hệ tiệm");
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("creates the profile from the form alone and waits for email confirmation", async () => {
    expect((await register({}, registration())).success).toContain("xác nhận email");
    expect(db.rpc).toHaveBeenCalledWith("create_customer_account_profile", {
      p_auth_user_id: user.id, p_phone: "0906235814", p_username: "0906235814",
      p_customer_name: "Guest Test", p_email: "guest@example.test",
    });
  });

  it("uses the active signup session without a second login", async () => {
    auth.signUp.mockResolvedValue({ data: { user, session: {} } });
    await expect(register({}, registration())).rejects.toThrow("redirect /order");
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("does not claim orders for a masked duplicate signup", async () => {
    auth.signUp.mockResolvedValue({ data: { user: { ...user, identities: [] } } });
    expect((await register({}, registration())).error).toBeTruthy();
    expect(db.rpc).not.toHaveBeenCalled();
    expect(auth.deleteUser).not.toHaveBeenCalled();
  });

  it.each([true, false])("cleans up a failed signup only if unlinked (linked=%s)", async (linked) => {
    if (!linked) rows.accounts = null;
    auth.signUp.mockResolvedValue({ data: { user, session: {} } });
    db.rpc.mockResolvedValue({ error: { message: "profile failed" } });
    expect((await register({}, registration())).error).toBeTruthy();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(auth.deleteUser).toHaveBeenCalledTimes(linked ? 0 : 1);
  });
});
