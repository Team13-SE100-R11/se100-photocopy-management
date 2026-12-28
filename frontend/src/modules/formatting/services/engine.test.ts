import "./docx-test-dom";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { describeOp } from "./describe";
import { applyOps, checkDocxFile, formattedName, MAX_DOCX_MB, readDocx, requestPlan } from "./engine";
import { handOffToOrder, takeOrderHandOff } from "./handoff";

const zipOf = async (path: string) => {
  const zip = new JSZip();
  zip.file(path, '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Chương 1</w:t></w:r></w:p></w:body></w:document>');
  return new Blob([await zip.generateAsync({ type: "arraybuffer" })]);
};

describe("trợ lý định dạng", () => {
  it("chỉ nhận tệp .docx không rỗng, không quá giới hạn", () => {
    expect(checkDocxFile({ name: "a.DOCX", size: 10 })).toBeNull();
    expect(checkDocxFile({ name: "a.doc", size: 10 })).toContain(".docx");
    expect(checkDocxFile({ name: "a.docx", size: 0 })).toContain("trống");
    expect(checkDocxFile({ name: "a.docx", size: MAX_DOCX_MB * 1024 * 1024 + 1 })).toContain("lớn hơn");
  });

  it("báo lỗi khi tệp hỏng hoặc không phải tài liệu Word", async () => {
    await expect(readDocx(new Blob(["không phải zip"]))).rejects.toThrow("Không mở được tệp");
    await expect(readDocx(await zipOf("khac.xml"))).rejects.toThrow("không phải tài liệu Word");
    await expect(readDocx(await zipOf("word/document.xml"))).resolves.toHaveProperty("paragraphs");
  });

  it("đề xuất theo mẫu đã chọn, mỗi thay đổi có lý do và mô tả", async () => {
    const outline = await readDocx(await zipOf("word/document.xml"));
    outline.paragraphs.unshift({ id: 0, text: "Mục lục", style: "TOC1", inTable: false });
    const plan = await requestPlan({ outline, presetId: "thesis", note: "" });
    expect(plan.ops[2].op).toMatchObject({ type: "setStyle", paragraphIds: [1] });
    expect(plan.ops.map((o) => o.op.type)).toEqual(["setPage", "setBody", "setStyle", "pageNumber"]);
    for (const { op, reason } of plan.ops) {
      expect(reason).not.toBe("");
      expect(describeOp(op).detail).not.toBe("");
    }
    expect(describeOp(plan.ops[0].op).detail).toContain("trái 3,5 cm");
  });

  it("không áp dụng khi chưa chọn thay đổi nào", async () => {
    await expect(applyOps(new Blob(["x"]), [])).rejects.toThrow("ít nhất một");
  });

  it("đặt tên tệp mới và chỉ giao tệp sang đơn in một lần", () => {
    expect(formattedName("Bao cao.docx")).toBe("Bao cao-dinh-dang.docx");
    const file = new File(["x"], "a.docx");
    handOffToOrder(file, false);
    expect(takeOrderHandOff().file).toBe(file);
    expect(takeOrderHandOff().file).toBeNull();
  });
});
