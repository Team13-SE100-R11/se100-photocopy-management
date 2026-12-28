import type Anthropic from "@anthropic-ai/sdk";
import { toFile } from "@anthropic-ai/sdk";
import type { AgentFailure, AgentUsage } from "./agent";
import { PDF_SCRIPT } from "./pdf-script";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const TOTAL_MS = 100_000;

export type PdfAnswer = { usage: AgentUsage } & ({ ok: true; pdf: Uint8Array } | { ok: false; reason: AgentFailure });

/** Đổi Word sang PDF bằng LibreOffice trong sandbox. Claude chỉ việc chạy script có sẵn. */
export async function runPdf(input: Uint8Array, client: Anthropic, model: string): Promise<PdfAnswer> {
  const usage: AgentUsage = { rounds: 0, inputTokens: 0, outputTokens: 0 };
  const signal = AbortSignal.timeout(TOTAL_MS);
  const uploaded: string[] = [];
  const fail = (reason: AgentFailure): PdfAnswer => ({ ok: false, reason, usage });
  try {
    const source = await client.files.upload({ file: await toFile(input, "input.docx", { type: DOCX }) }, { signal });
    uploaded.push(source.id);
    const script = await client.files.upload({ file: await toFile(Buffer.from(PDF_SCRIPT), "convert.py", { type: "text/plain" }) }, { signal });
    uploaded.push(script.id);
    usage.rounds = 1;
    const response = await client.messages.create(
      {
        model,
        max_tokens: 2000,
        output_config: { effort: "low" },
        tools: [{ type: "code_execution_20250825", name: "code_execution" }],
        messages: [{
          role: "user",
          content: [
            { type: "text", text: "Run exactly this command once, then reply with one word: /usr/bin/python3 $INPUT_DIR/convert.py. Do not open or change any file yourself." },
            { type: "container_upload", file_id: source.id },
            { type: "container_upload", file_id: script.id },
          ],
        }],
      },
      { signal },
    );
    usage.inputTokens = response.usage.input_tokens;
    usage.outputTokens = response.usage.output_tokens;
    const outputs = response.content.flatMap((b) =>
      b.type === "bash_code_execution_tool_result" && b.content.type === "bash_code_execution_result" ? b.content.content.map((f) => f.file_id) : []);
    uploaded.push(...outputs);
    // Script lỗi thì model có thể tự đổi PDF bằng lệnh khác, ra tệp thiếu số trang mục lục: không nhận
    const ran = response.content.some((b) => b.type === "bash_code_execution_tool_result" && b.content.type === "bash_code_execution_result" && /^OK \d+/m.test(b.content.stdout));
    if (!ran) return fail("no_valid_plan");
    const last = outputs.at(-1);
    if (!last) return fail("no_valid_plan");
    const pdf = new Uint8Array(await (await client.files.download(last, {}, { signal })).arrayBuffer());
    if (Buffer.from(pdf.subarray(0, 5)).toString("latin1") !== "%PDF-") return fail("no_valid_plan");
    return { ok: true, pdf, usage };
  } catch (e) {
    console.error("[format/pdf]", e instanceof Error ? e.message : "lỗi");
    return fail(signal.aborted ? "timeout" : "api_error");
  } finally {
    await Promise.allSettled(uploaded.map((id) => client.files.delete(id)));
  }
}
