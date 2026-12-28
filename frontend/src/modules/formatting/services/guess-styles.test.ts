import "./docx-test-dom";
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { readDocx } from "./docx-read";
import { guessStyle, guessStyleOps } from "./guess-styles";

const root = new URL("../fixtures/", import.meta.url);

describe("tìm tiêu đề khi không có AI", () => {
  it.each([
    ["Chương 1. Giới thiệu", "heading1"],
    ["TÀI LIỆU THAM KHẢO", "heading1"],
    ["1.2. Mục tiêu", "heading2"],
    ["2.1.3 Phạm vi", "heading3"],
    ["Hình 2.1: Sơ đồ hệ thống", "caption"],
    ["TRƯỜNG ĐẠI HỌC CÔNG NGHỆ", null],
    ["Phần lớn khách hàng in tài liệu", null],
    ["Bảng 1 cho thấy doanh thu tăng.", null],
    ["Chương 1. Giới thiệu\t5", null],
    ["1.5 triệu đồng là chi phí in của cả nhóm trong một tháng.", null],
  ])("%s", (text, style) => expect(guessStyle(text)).toBe(style));

  it("dòng trong danh mục hình không phải chú thích", () => {
    const row = (id: number, text: string, style = "Normal") => ({ id, text, style, inTable: false });
    const page = { widthCm: 21, heightCm: 29.7, marginsCm: { top: 2, bottom: 2, left: 3, right: 2 } };
    const paragraphs = [row(1, "DANH MỤC HÌNH ẢNH", "Title"), row(2, "Hình 1.1. Sơ đồ"), row(3, "Hình 1.2. Giao diện"), row(4, "Chương 1. Mở đầu"), row(5, "Hình 1.1. Sơ đồ")];
    expect(guessStyleOps({ page, paragraphs }).find((o) => o.style === "caption")?.paragraphIds).toEqual([5]);
  });

  it("mỗi chương đánh số hình lại từ 1 thì nhận hết", () => {
    const page = { widthCm: 21, heightCm: 29.7, marginsCm: { top: 2, bottom: 2, left: 3, right: 2 } };
    const paragraphs = ["Chương 1. Mở đầu", "Hình 1. Sơ đồ", "Nội dung", "Chương 2. Thiết kế", "Hình 1. Giao diện"].map((text, i) => ({ id: i + 1, text, style: "Normal", inTable: false }));
    expect(guessStyleOps({ page, paragraphs }).find((o) => o.style === "caption")?.paragraphIds).toEqual([2, 5]);
  });

  it.each(["van-ban-thuong", "co-bang", "co-hinh", "co-cong-thuc", "co-muc-luc", "dai-tren-100-trang"])("không gán nhầm đoạn nào trong %s", async (name) => {
    const file = `${name}.docx`;
    const truth = JSON.parse(await readFile(new URL("ground-truth.json", root), "utf8"));
    const outline = await readDocx(new File([await readFile(new URL(file, root))], file));
    const expected: Expected[] = truth[file] ?? [];
    const found = guessStyleOps(outline).flatMap((o) => o.paragraphIds.map((id) => [outline.paragraphs[id - 1].text.trim(), o.style]));
    const wrong = found.filter(([text, style]) => !expected.some((e) => e.style === style && text.includes(e.matchText.trim())));
    const missed = expected.filter((e) => !e.alreadyStyled && e.editable && !found.some(([text]) => text.includes(e.matchText.trim())));
    expect({ wrong, missed: missed.map((e) => e.matchText) }).toEqual({ wrong: [], missed: [] });
  });
});

type Expected = { matchText: string; style: string; alreadyStyled: boolean; editable: boolean };
