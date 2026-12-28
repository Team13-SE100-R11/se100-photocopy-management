import { describe, expect, it } from "vitest";
import { FORMAT_PRESETS, getPreset, presetPlan } from "./presets";

describe("mẫu định dạng (#258)", () => {
  it("có đủ 3 mẫu, mã không trùng, đều ghi nguồn", () => {
    expect(FORMAT_PRESETS.map((p) => p.id)).toEqual(["course-report", "uit-thesis", "thesis", "administrative"]);
    for (const p of FORMAT_PRESETS) expect(p.source.title).not.toBe("");
  });

  it("lề trái rộng hơn lề phải để đóng gáy", () => {
    for (const { page } of FORMAT_PRESETS) expect(page.marginsCm.left).toBeGreaterThan(page.marginsCm.right);
  });

  it("khóa luận đúng số đo trong quy định đã dẫn", () => {
    const p = getPreset("thesis")!;
    expect(p.page.marginsCm).toEqual({ top: 3, bottom: 3.5, left: 3.5, right: 2 });
    expect(p.body).toMatchObject({ font: "Times New Roman", sizePt: 13, lineSpacing: 1.5 });
    expect(p.pageNumber.position).toBe("center");
  });

  it("văn bản hành chính nằm trong khoảng của Nghị định 30/2020", () => {
    const { page, body, pageNumber } = getPreset("administrative")!;
    const within = (v: number, min: number, max: number) => v >= min && v <= max;
    expect(page.paper).toBe("A4");
    expect(within(page.marginsCm.top, 2, 2.5) && within(page.marginsCm.bottom, 2, 2.5)).toBe(true);
    expect(within(page.marginsCm.left, 3, 3.5) && within(page.marginsCm.right, 1.5, 2)).toBe(true);
    expect(within(body.sizePt, 13, 14) && within(body.lineSpacing, 1, 1.5)).toBe(true);
    expect([1, 1.27]).toContain(body.firstLineIndentCm);
    expect(body.align).toBe("justify");
    expect(pageNumber.position).toBe("center");
  });

  it("mã lạ thì không có mẫu", () => {
    expect(getPreset("khong-co")).toBeUndefined();
  });

  it("kế hoạch từ mẫu có lý do cho từng mục và không làm đổi mẫu gốc", () => {
    const preset = getPreset("thesis")!;
    const plan = presetPlan(preset);
    expect(plan.ops.map((o) => o.op.type)).toEqual(["setPage", "setBody", "pageNumber"]);
    expect(plan.ops.every((o) => o.reason.length > 0)).toBe(true);
    const page = plan.ops[0].op;
    if (page.type === "setPage") page.marginsCm.left = 9;
    expect(preset.page.marginsCm.left).toBe(3.5);
  });
});
