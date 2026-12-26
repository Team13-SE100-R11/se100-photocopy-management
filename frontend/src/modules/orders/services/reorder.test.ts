import { describe, expect, it } from "vitest";
import type { PortalFile } from "../dto/portal";
import { applyReorder, configFromDb } from "./reorder";

const a3 = configFromDb({ paper_size: "A3", paper_gsm: 150, print_side: "single", color_mode: "color", copies: 2, finishing_options: { ids: ["spiral", "không-còn"] } });
const a4 = configFromDb({ paper_size: "A4", paper_gsm: 80, print_side: "double", color_mode: "bw", copies: 5, finishing_options: {} });
const file = (id: string): PortalFile => ({ id, name: id, kind: "pdf", pages: 1, sizeMb: 1, nativeSize: "", verdict: "", config: a4 });

describe("đặt lại đơn cũ", () => {
  it("đổi cấu hình trong database về cấu hình trang đặt in", () => {
    expect(a3).toEqual({ size: "A3", paper: "couche150", color: "color", sides: 1, copies: 2, finishing: ["spiral"] });
  });

  it("điền hai cấu hình khác nhau theo thứ tự tệp, không ghi đè tệp đã có", () => {
    const preset = { orderCode: "DH-1", items: [{ name: "a", config: a3 }, { name: "b", config: a4 }] };
    const first = applyReorder([], [file("1")], preset);
    expect(first[0].config).toEqual(a3);
    const edited = [{ ...first[0], config: { ...a3, copies: 9 } }];
    const second = applyReorder(edited, [...edited, file("2")], preset);
    expect(second.map((f) => f.config.copies)).toEqual([9, 5]);
  });
});
