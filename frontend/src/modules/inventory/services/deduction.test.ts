import { describe, expect, it } from "vitest";
import { paperQuantity, pickPaper, type PaperSupply } from "./deduction";

const paper = (code: string, paperSize: string, name: string, patch: Partial<PaperSupply> = {}): PaperSupply => ({
  id: code, code, name, paperSize, spec: null, unit: "ream", pagesPerUnit: 500, ...patch,
});

describe("chọn giấy để trừ kho", () => {
  const stock = [
    paper("G70", "A4", "Giấy A4 70gsm"),
    paper("G100", "A4", "Giấy A4", { spec: "100 g/m2" }),
    paper("A3", "A3", "Giấy A3 80gsm"),
  ];
  it("khớp khổ và định lượng trong tên hoặc quy cách", () => {
    expect(pickPaper(stock, "A4", 70)?.code).toBe("G70");
    expect(pickPaper(stock, "A4", 100)?.code).toBe("G100");
  });
  it("chỉ có một loại của khổ đó thì dùng loại đó", () => {
    expect(pickPaper(stock, "A3", 70)?.code).toBe("A3");
  });
  it("không chắc loại nào thì không trừ nhầm", () => {
    expect(pickPaper(stock, "A4", 160)).toBeNull();
    expect(pickPaper(stock, "A5", 70)).toBeNull();
    expect(pickPaper([paper("X", "A4", "Giấy 170gsm"), paper("Y", "A4", "Giấy 100gsm")], "A4", 70)).toBeNull();
  });
  it("quy đổi theo đơn vị tồn kho", () => {
    expect(paperQuantity(1001, 2, { unit: "sheet", pagesPerUnit: null })).toBe(501);
    expect(paperQuantity(1000, 2, { unit: "ream", pagesPerUnit: 500 })).toBe(1);
    expect(paperQuantity(500, 1, { unit: "ream", pagesPerUnit: 250 })).toBe(2);
  });
});
