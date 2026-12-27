import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { user, claim, finish, agent } = vi.hoisted(() => ({ user: vi.fn(), claim: vi.fn(), finish: vi.fn(), agent: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ getCurrentUser: user }));
vi.mock("@/lib/auth-config", () => ({ AUTH_ENABLED: true }));
vi.mock("@/modules/formatting/repositories/format-usage", () => ({ claimFormatRequest: claim, finishFormatRequest: finish }));
vi.mock("@/modules/formatting/services/agent", () => ({ runFormatAgent: agent }));

import { POST } from "./route";

const SECRET_TEXT = "Nội dung riêng của khách";
const body = {
  presetId: "thesis",
  note: "",
  consent: true,
  outline: {
    page: { widthCm: 21, heightCm: 29.7, marginsCm: { top: 2, bottom: 2, left: 2, right: 2 } },
    paragraphs: [{ id: 1, text: SECRET_TEXT, style: "Normal", inTable: false }],
  },
};
const usage = { rounds: 1, inputTokens: 1, outputTokens: 1 };
const post = (value: unknown = body) => POST(new Request("http://localhost/api/format/plan", { method: "POST", body: JSON.stringify(value) }));

describe("POST /api/format/plan (#255)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("AI_FORMAT_ENABLED", "true");
    vi.stubEnv("AI_API_KEY", "test-key");
    vi.stubEnv("VERCEL", "");
    user.mockResolvedValue({ id: "acc" });
    claim.mockResolvedValue({ status: "ok", id: "req" });
    agent.mockResolvedValue({ ok: true, plan: { ops: [], summary: "Xong" }, usage });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("trả kế hoạch của AI và ghi kết quả lượt dùng", async () => {
    const res = await post();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ops: [], summary: "Xong", source: "ai" });
    expect(finish).toHaveBeenCalledWith("req", "ok", usage);
  });

  it("chưa bật trên Vercel thì báo 503, ở máy thì trả kế hoạch mẫu", async () => {
    vi.stubEnv("AI_FORMAT_ENABLED", "");
    expect(await (await post()).json()).toMatchObject({ source: "preset" });
    vi.stubEnv("VERCEL", "1");
    expect((await post()).status).toBe(503);
    expect(agent).not.toHaveBeenCalled();
  });

  it("chưa đăng nhập, chưa đồng ý hoặc quá dài thì không gọi AI và không trừ lượt", async () => {
    expect((await post({ ...body, consent: false })).status).toBe(400);
    expect((await post({ ...body, note: "a".repeat(2_000_001) })).status).toBe(413);
    user.mockResolvedValue(null);
    expect((await post()).status).toBe(401);
    expect(claim).not.toHaveBeenCalled();
    expect(agent).not.toHaveBeenCalled();
  });

  it.each(["hour", "day", "busy"])("vượt giới hạn %s thì báo 429", async (status) => {
    claim.mockResolvedValue({ status });
    expect((await post()).status).toBe(429);
    expect(agent).not.toHaveBeenCalled();
  });

  it("không đếm được lượt thì không gọi AI", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    claim.mockRejectedValue(new Error("db"));
    expect((await post()).status).toBe(503);
    expect(agent).not.toHaveBeenCalled();
  });

  it("AI lỗi thì trả kế hoạch mẫu, log không có nội dung tài liệu", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    agent.mockResolvedValue({ ok: false, reason: "api_error", status: 429, usage });
    const res = await post();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ source: "preset", summary: expect.stringContaining("chưa trả lời được") });
    expect(finish).toHaveBeenCalledWith("req", "api_error", usage);
    expect(JSON.stringify(log.mock.calls)).not.toContain(SECRET_TEXT);
  });
});
