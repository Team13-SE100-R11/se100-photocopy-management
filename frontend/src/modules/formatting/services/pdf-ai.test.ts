import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { runPdf } from "./pdf-ai";

function fake(output: string) {
  const remove = vi.fn().mockResolvedValue({});
  let n = 0;
  const client = {
    files: { upload: vi.fn(async () => ({ id: `in${++n}` })), download: vi.fn().mockResolvedValue(new Response(output)), delete: remove },
    messages: {
      create: vi.fn().mockResolvedValue({
        usage: { input_tokens: 1, output_tokens: 1 },
        content: [{ type: "bash_code_execution_tool_result", content: { type: "bash_code_execution_result", stdout: "OK 12", content: [{ file_id: "out" }] } }],
      }),
    },
  } as unknown as Anthropic;
  return { client, remove };
}

describe("xuất PDF trong sandbox", () => {
  it("trả tệp PDF và xoá mọi tệp đã tải lên", async () => {
    const { client, remove } = fake("%PDF-1.7 nội dung");
    expect(await runPdf(new Uint8Array([1]), client, "m")).toMatchObject({ ok: true });
    expect(remove.mock.calls.map((c) => c[0])).toEqual(["in1", "in2", "out"]);
  });

  it("từ chối tệp không phải PDF", async () => {
    const { client, remove } = fake("không phải");
    expect(await runPdf(new Uint8Array([1]), client, "m")).toMatchObject({ ok: false, reason: "no_valid_plan" });
    expect(remove).toHaveBeenCalledTimes(3);
  });
});
