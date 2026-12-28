import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { runReview } from "./review-ai";
import { parseReviewRequest } from "./review-types";

const reply = (text: string, stop = "end_turn") =>
  ({ content: [{ type: "text", text }], stop_reason: stop, usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 700 } }) as unknown as Anthropic.Message;
const input = { paragraphs: [{ id: 1, text: "Mở đầu" }], note: "lề trái 3,5 cm" };

describe("AI đọc quy định và tiêu đề", () => {
  it("gọi một lần, đặt cache cho phần cố định, bỏ dữ liệu lạ", async () => {
    const create = vi.fn().mockResolvedValue(reply(JSON.stringify({ rules: { leftCm: 3.5, sizePt: 99 }, headings: [{ id: 1, kind: "heading1" }, { id: 9, kind: "heading1" }] })));
    const result = await runReview(input, { create }, "m");
    expect(result).toMatchObject({ ok: true, rules: { leftCm: 3.5 }, headings: [{ id: 1, kind: "heading1" }], usage: { inputTokens: 710, cacheReadTokens: 700 } });
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0].system[0].cache_control).toEqual({ type: "ephemeral" });
  });

  it("trả lỗi khi AI hỏng hoặc trả chữ không đọc được", async () => {
    expect(await runReview(input, { create: vi.fn().mockRejectedValue(new Error("x")) }, "m")).toMatchObject({ ok: false, reason: "api_error" });
    expect(await runReview(input, { create: vi.fn().mockResolvedValue(reply("không phải JSON")) }, "m")).toMatchObject({ ok: false, reason: "no_valid_plan" });
  });

  it("bắt buộc đồng ý và giới hạn độ dài", () => {
    expect(parseReviewRequest({ paragraphs: input.paragraphs })).toContain("đồng ý");
    expect(parseReviewRequest({ paragraphs: input.paragraphs, note: "a".repeat(3001), consent: true })).toContain("3000");
    expect(parseReviewRequest({ ...input, consent: true })).toEqual(input);
  });
});
