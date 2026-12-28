import type JSZip from "jszip";

// Số tự động của Word ("CHƯƠNG 1.", "1.3.") không nằm trong chữ của đoạn, phải tính lại từ numbering.xml.
// Dùng biểu thức chính quy vì chạy trên server, không có DOMParser.
type Level = { start: number; format: string; text: string };

const val = (xml: string | undefined, tag: string) => new RegExp(`<w:${tag} w:val="([^"]*)"`).exec(xml ?? "")?.[1];
const blocks = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<w:${tag}\\s([^>]*[^>/])?>([\\s\\S]*?)</w:${tag}>`, "g"))].map((m) => ({ attrs: m[1] ?? "", body: m[2] }));
const attr = (attrs: string, name: string) => new RegExp(`w:${name}="([^"]*)"`).exec(attrs)?.[1];

const roman = (n: number) =>
  ([[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]] as const)
    .reduce((out, [size, sign]) => { while (n >= size) { out += sign; n -= size; } return out; }, "");

function show(n: number, format: string) {
  if (format === "upperRoman") return roman(n);
  if (format === "lowerRoman") return roman(n).toLowerCase();
  const letter = String.fromCharCode(65 + ((n - 1) % 26));
  if (format === "upperLetter") return letter;
  if (format === "lowerLetter") return letter.toLowerCase();
  return String(n);
}

/** Trả về hàm nhận từng đoạn theo đúng thứ tự trong tài liệu và cho ra số đứng trước đoạn đó */
export async function listNumbers(zip: JSZip): Promise<(paragraph: string) => string> {
  const numbering = (await zip.file("word/numbering.xml")?.async("string")) ?? "";
  const styles = new Map(blocks((await zip.file("word/styles.xml")?.async("string")) ?? "", "style").map((s) => [attr(s.attrs, "styleId"), s.body]));
  const abstracts = new Map(blocks(numbering, "abstractNum").map((a) => [
    attr(a.attrs, "abstractNumId"),
    new Map(blocks(a.body, "lvl").map((l): [number, Level] => [Number(attr(l.attrs, "ilvl")), { start: Number(val(l.body, "start") ?? 1), format: val(l.body, "numFmt") ?? "decimal", text: val(l.body, "lvlText") ?? "" }])),
  ]));
  const nums = new Map(blocks(numbering, "num").map((n) => [
    attr(n.attrs, "numId"),
    { abstract: val(n.body, "abstractNumId"), overrides: blocks(n.body, "lvlOverride").map((o) => [Number(attr(o.attrs, "ilvl")), val(o.body, "startOverride")] as const) },
  ]));
  const counters = new Map<string, number[]>();
  const restarted = new Set<string>();

  return (paragraph) => {
    let numId = val(paragraph, "numId");
    let ilvl = val(paragraph, "ilvl");
    for (let id = val(paragraph, "pStyle"), seen = 0; id && seen < 10; id = val(styles.get(id), "basedOn"), seen++) {
      numId ??= val(styles.get(id), "numId");
      ilvl ??= val(styles.get(id), "ilvl");
    }
    const num = numId === undefined ? undefined : nums.get(numId);
    const levels = num && abstracts.get(num.abstract);
    const at = Number(ilvl ?? 0);
    const level = levels?.get(at);
    if (!num || !levels || !level) return "";

    const key = num.abstract!;
    const count = counters.get(key) ?? [];
    counters.set(key, count);
    if (!restarted.has(numId!)) {
      restarted.add(numId!);
      for (const [i, start] of num.overrides) if (start !== undefined) count[i] = Number(start) - 1;
    }
    // Dùng cấp con khi cấp cha chưa xuất hiện thì Word coi cấp cha đã bắt đầu
    for (let i = 0; i < at; i++) count[i] ??= levels.get(i)?.start ?? 1;
    count[at] = (count[at] ?? level.start - 1) + 1;
    count.length = at + 1;
    if (level.format === "bullet" || level.format === "none") return "";
    return level.text.replace(/%([1-9])/g, (_, k) => show(count[Number(k) - 1] ?? levels.get(Number(k) - 1)?.start ?? 1, levels.get(Number(k) - 1)?.format ?? "decimal"));
  };
}
