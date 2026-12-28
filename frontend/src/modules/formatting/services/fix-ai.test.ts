import type Anthropic from "@anthropic-ai/sdk";
import JSZip from "jszip";
import { describe, expect, it, vi } from "vitest";
import { runFix } from "./fix-ai";
import { parseFixRequest } from "./fix-types";

const docx = async (...texts: string[]) => {
  const zip = new JSZip();
  zip.file("word/document.xml", `<w:document><w:body>${texts.map((t) => `<w:p><w:pPr/><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`);
  return zip.generateAsync({ type: "uint8array" });
};
const request = { rules: {}, tasks: [{ title: "Lề trang", found: "sai", where: [] }], extras: [], note: "" };

function fake(output: Uint8Array) {
  const remove = vi.fn().mockResolvedValue({});
  const client = {
    files: { upload: vi.fn().mockResolvedValue({ id: "in" }), download: vi.fn().mockResolvedValue(new Response(Buffer.from(output))), delete: remove },
    beta: { messages: {
      create: vi.fn().mockResolvedValue({
        stop_reason: "end_turn",
        usage: { input_tokens: 1, output_tokens: 1 },
        content: [
          { type: "bash_code_execution_tool_result", content: { type: "bash_code_execution_result", content: [{ file_id: "out" }] } },
          { type: "text", text: "Đã sửa lề." },
        ],
      }),
    } },
  } as unknown as Anthropic;
  return { client, remove };
}

describe("AI sửa tệp trong sandbox", () => {
  it("nhận tệp chỉ đổi số hình và xoá tệp đã tải lên", async () => {
    const { client, remove } = fake(await docx("Nội dung", "Hình 2.2: Kho"));
    const result = await runFix(await docx("Nội dung", "Hình 2.3: Kho"), request, client, "m");
    expect(result).toMatchObject({ ok: true, summary: "Đã sửa lề.", changes: [{ before: "Hình 2.3: Kho", after: "Hình 2.2: Kho" }] });
    expect(remove.mock.calls.map((c) => c[0])).toEqual(["in", "out"]);
  });

  it("vẫn xoá tệp AI đã tạo khi lượt sau bị lỗi", async () => {
    const { client, remove } = fake(await docx("A"));
    const create = vi.mocked(client.beta.messages.create);
    const first = await create({} as never);
    create.mockReset();
    create.mockResolvedValueOnce({ ...first, stop_reason: "pause_turn" } as never).mockRejectedValueOnce(new Error("hỏng"));
    expect(await runFix(await docx("A"), request, client, "m")).toMatchObject({ ok: false, reason: "api_error" });
    expect(remove.mock.calls.map((c) => c[0])).toEqual(["in", "out"]);
  });

  it("bỏ tệp bị đổi chữ hoặc mất đoạn", async () => {
    for (const output of [await docx("Nội dung khác", "A"), await docx("Nội dung")]) {
      const { client, remove } = fake(output);
      expect(await runFix(await docx("Nội dung", "A"), request, client, "m")).toMatchObject({ ok: false, reason: "no_valid_plan" });
      expect(remove).toHaveBeenCalledTimes(2);
    }
  });

  it("được sửa chính tả và thêm mục lục khi khách tick, không được viết lại câu", async () => {
    const before = await docx("Chúng tôi khảo sát quy trìnhh in ấn");
    const extras = { ...request, extras: ["toc" as const, "spelling" as const] };
    const good = fake(await docx("MỤC LỤC", "Chúng tôi khảo sát quy trình in ấn"));
    expect(await runFix(before, extras, good.client, "m")).toMatchObject({ ok: true, changes: [{ before: "", after: "MỤC LỤC" }, { after: "Chúng tôi khảo sát quy trình in ấn" }] });
    const rewritten = fake(await docx("Nhóm đã tìm hiểu cách tiệm in làm việc"));
    expect(await runFix(before, extras, rewritten.client, "m")).toMatchObject({ ok: false });
  });

  it("bắt buộc đồng ý và có lỗi được chọn", () => {
    expect(parseFixRequest({ tasks: request.tasks })).toContain("đồng ý");
    expect(parseFixRequest({ consent: true, tasks: [] })).toContain("ít nhất 1");
    expect(parseFixRequest({ consent: true, tasks: [], extras: ["toc", "hack"] })).toMatchObject({ extras: ["toc"] });
    expect(parseFixRequest({ consent: true, ...request })).toEqual(request);
  });
});
