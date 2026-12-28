import "./docx-test-dom";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import type { FormatOp } from "../types";
import { applyOps } from "./docx-apply";
import { readDocx } from "./docx-read";
import { diffSnapshots, M, snapshot } from "./docx-snapshot";
import { all, attr, child, save, xml } from "./docx-xml";
import { parsePlanRequest } from "./plan-request";
import { FORMAT_PRESETS, presetPlan, type PresetId } from "./presets";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const FIXTURE_NAMES = [
  "van-ban-thuong.docx",
  "co-bang.docx",
  "co-hinh.docx",
  "co-cong-thuc.docx",
  "co-muc-luc.docx",
  "dai-tren-100-trang.docx",
  "cai-lenh.docx",
] as const;

const fixturePath = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
const loadFixture = async (name: string) => new File([await readFile(fixturePath(name))], name, { type: DOCX_MIME });

async function mutateZip(source: Blob, mutator: (zip: JSZip) => Promise<void> | void): Promise<Blob> {
  const zip = await JSZip.loadAsync(await source.arrayBuffer());
  await mutator(zip);
  return zip.generateAsync({ type: "blob", mimeType: DOCX_MIME });
}

function buildExtraStyleOps(outline: Awaited<ReturnType<typeof readDocx>>): FormatOp[] {
  const candidates = outline.paragraphs.filter((p) => !p.inTable && !/^TOC/i.test(p.style) && p.text.trim().length > 0);
  const ops: FormatOp[] = [];
  if (candidates[0]) ops.push({ type: "setStyle", paragraphIds: [candidates[0].id], style: "heading1" });
  if (candidates[1]) ops.push({ type: "setStyle", paragraphIds: [candidates[1].id], style: "heading2" });
  const caption = candidates.find((p) => /^(Bảng|Hình)\s+\d+/i.test(p.text));
  if (caption && caption.id !== candidates[0]?.id && caption.id !== candidates[1]?.id) {
    ops.push({ type: "setStyle", paragraphIds: [caption.id], style: "caption" });
  }
  return ops;
}

const MATRIX: { file: string; presetId: PresetId }[] = FIXTURE_NAMES.flatMap((file) =>
  FORMAT_PRESETS.map((preset) => ({ file, presetId: preset.id })),
);

describe("kiểm thử giữ nguyên nội dung trên bộ tệp Word thật (#257)", () => {
  it.each(FIXTURE_NAMES)("đã xóa metadata cá nhân trong %s", async (name) => {
    const zip = await JSZip.loadAsync(await (await loadFixture(name)).arrayBuffer());
    const checks: { path: string; tags: string[] }[] = [
      { path: "docProps/core.xml", tags: ["creator", "lastModifiedBy", "keywords"] },
      { path: "docProps/app.xml", tags: ["Company", "Manager"] },
    ];
    for (const { path, tags } of checks) {
      const entry = zip.file(path);
      if (!entry) continue;
      const doc = new DOMParser().parseFromString(await entry.async("string"), "application/xml").documentElement;
      for (const tag of tags) {
        const matches = Array.from(doc.getElementsByTagName("*")).filter((el) => el.localName === tag);
        for (const el of matches) {
          expect(el.textContent?.trim() ?? "", `${name} ${path} <${tag}>`).toBe("");
        }
      }
    }
  });

  it.each(MATRIX)("giữ nguyên nội dung: $file với mẫu $presetId (kèm setStyle)", async ({ file, presetId }) => {
    const input = await loadFixture(file);
    const originalBytes = new Uint8Array(await input.arrayBuffer());
    const before = await snapshot(input);
    const outline = await readDocx(input);

    const parsed = parsePlanRequest({ outline, consent: true, presetId, note: "" });
    expect(typeof parsed).not.toBe("string");
    if (typeof parsed === "string") return;

    const ops: FormatOp[] = [...presetPlan(parsed.preset).ops.map((item) => item.op), ...buildExtraStyleOps(outline)];
    const output = await applyOps(input, ops);

    expect(output).not.toBe(input);
    expect(new Uint8Array(await input.arrayBuffer())).toEqual(originalBytes);

    const after = await snapshot(output);
    expect(diffSnapshots(before, after)).toEqual([]);
  }, 30_000);

  it.each(FIXTURE_NAMES)("áp dụng 2 lần liên tiếp không nhân đôi số trang: %s", async (name) => {
    const input = await loadFixture(name);
    const outline = await readDocx(input);
    const preset = FORMAT_PRESETS[0];
    const extra = buildExtraStyleOps(outline);
    const opsFirst: FormatOp[] = [...presetPlan(preset).ops.map((item) => item.op), ...extra];
    const opsSecond: FormatOp[] = [
      ...opsFirst.filter((o) => o.type !== "pageNumber"),
      { type: "pageNumber", position: "right" },
    ];

    const once = await applyOps(input, opsFirst);
    const twice = await applyOps(once, opsSecond);
    const snapOnce = await snapshot(once);
    const snapTwice = await snapshot(twice);

    expect(diffSnapshots(snapOnce, snapTwice)).toEqual([]);
    expect(snapTwice.footerFiles).toEqual(snapOnce.footerFiles);
    expect(snapTwice.footers.map((f) => f.pageFields)).toEqual(snapOnce.footers.map((f) => f.pageFields));
  }, 30_000);

  describe("test ngược (mutation self-tests): xóa/đổi dữ liệu phải báo lệch", () => {
    it("phát hiện mất 1 ký tự ở vị trí sau ký tự thứ 120 của đoạn dài", async () => {
      const input = await loadFixture("van-ban-thuong.docx");
      const base = await snapshot(input);
      const mutated = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        const longP = all(root, "p").find((p) => all(p, "t").map((t) => t.textContent ?? "").join("").length > 180);
        expect(longP).toBeTruthy();
        let seen = 0;
        for (const t of all(longP!, "t")) {
          const val = t.textContent ?? "";
          if (seen + val.length > 130) {
            const cut = 130 - seen;
            t.textContent = val.slice(0, cut) + val.slice(cut + 1);
            break;
          }
          seen += val.length;
        }
        save(zip, "word/document.xml", root);
      });
      expect(diffSnapshots(base, await snapshot(mutated)).some((d) => d.includes("w:t"))).toBe(true);
    });

    it("phát hiện mất 1 ký tự trong công thức m:t", async () => {
      const input = await loadFixture("co-cong-thuc.docx");
      const base = await snapshot(input);
      const mutated = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        const mt = Array.from(root.getElementsByTagNameNS(M, "t")).find((el) => (el.textContent ?? "").length > 0);
        expect(mt).toBeTruthy();
        mt!.textContent = (mt!.textContent ?? "").slice(1);
        save(zip, "word/document.xml", root);
      });
      expect(diffSnapshots(base, await snapshot(mutated)).some((d) => d.includes("m:t"))).toBe(true);
    });

    it("phát hiện mất 1 ký tự trong hộp văn bản w:txbxContent", async () => {
      const input = await loadFixture("co-hinh.docx");
      const base = await snapshot(input);
      const mutated = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        const box = all(root, "txbxContent")[0];
        expect(box).toBeTruthy();
        const t = all(box, "t").find((el) => (el.textContent ?? "").length > 0);
        expect(t).toBeTruthy();
        t!.textContent = (t!.textContent ?? "").slice(1);
        save(zip, "word/document.xml", root);
      });
      expect(diffSnapshots(base, await snapshot(mutated)).some((d) => d.includes("w:t"))).toBe(true);
    });

    it("phát hiện mất 1 bảng w:tbl hoặc 1 ô w:tc", async () => {
      const input = await loadFixture("co-bang.docx");
      const base = await snapshot(input);
      const dropTable = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        all(root, "tbl")[0].remove();
        save(zip, "word/document.xml", root);
      });
      const dropCell = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        all(root, "tc")[0].remove();
        save(zip, "word/document.xml", root);
      });
      expect(diffSnapshots(base, await snapshot(dropTable)).some((d) => d.includes("tables"))).toBe(true);
      expect(diffSnapshots(base, await snapshot(dropCell)).some((d) => d.includes("cells"))).toBe(true);
    });

    it("phát hiện mất 1 hình w:drawing hoặc đổi 1 byte trong word/media/*", async () => {
      const input = await loadFixture("co-hinh.docx");
      const base = await snapshot(input);
      const dropDrawing = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        all(root, "drawing")[0].remove();
        save(zip, "word/document.xml", root);
      });
      const corruptMedia = await mutateZip(input, async (zip) => {
        const mediaPath = Object.keys(zip.files).find((n) => n.startsWith("word/media/") && !zip.files[n].dir);
        expect(mediaPath).toBeTruthy();
        const bytes = new Uint8Array(await zip.file(mediaPath!)!.async("uint8array"));
        bytes[0] = bytes[0] ^ 0xff;
        zip.file(mediaPath!, bytes);
      });
      expect(diffSnapshots(base, await snapshot(dropDrawing)).some((d) => d.includes("drawings"))).toBe(true);
      expect(diffSnapshots(base, await snapshot(corruptMedia)).some((d) => d.includes("media"))).toBe(true);
    });

    it("phát hiện mất 1 ký tự trong word/footnotes.xml", async () => {
      const input = await loadFixture("van-ban-thuong.docx");
      const base = await snapshot(input);
      const mutated = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/footnotes.xml", "footnotes");
        const t = all(root, "t").find((el) => (el.textContent ?? "").trim().length > 0);
        expect(t).toBeTruthy();
        t!.textContent = (t!.textContent ?? "").slice(1);
        save(zip, "word/footnotes.xml", root);
      });
      expect(diffSnapshots(base, await snapshot(mutated)).some((d) => d.includes("footnotes.xml"))).toBe(true);
    });

    it("phát hiện mất 1 ký tự trong chân trang có chữ", async () => {
      const input = await loadFixture("van-ban-thuong.docx");
      const base = await snapshot(input);
      const targetFooter = base.footers.find((f) => f.texts.some((txt) => txt.trim().length > 0));
      expect(targetFooter).toBeTruthy();
      const mutated = await mutateZip(input, async (zip) => {
        const footer = await xml(zip, targetFooter!.path, "ftr");
        const t = all(footer, "t").find((el) => (el.textContent ?? "").trim().length > 0);
        expect(t).toBeTruthy();
        t!.textContent = (t!.textContent ?? "").slice(1);
        save(zip, targetFooter!.path, footer);
      });
      expect(diffSnapshots(base, await snapshot(mutated)).some((d) => d.includes("footer"))).toBe(true);
    });

    it("phát hiện mất trường TOC trong co-muc-luc.docx", async () => {
      const input = await loadFixture("co-muc-luc.docx");
      const base = await snapshot(input);
      expect(base.counts.tocFields).toBeGreaterThan(0);
      const mutated = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        const instr = all(root, "instrText").find((el) => /\bTOC\b/i.test(el.textContent ?? ""));
        const simple = all(root, "fldSimple").find((el) => /^\s*TOC\b/i.test(attr(el, "instr") ?? ""));
        expect(instr ?? simple).toBeTruthy();
        if (instr) instr.textContent = "";
        else if (simple) simple.remove();
        save(zip, "word/document.xml", root);
      });
      expect(diffSnapshots(base, await snapshot(mutated)).some((d) => d.includes("tocFields"))).toBe(true);
    });

    it("phát hiện dời một w:r sang đoạn w:p kế bên (dù tổng chuỗi w:t không đổi)", async () => {
      const input = await loadFixture("van-ban-thuong.docx");
      const base = await snapshot(input);
      const mutated = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        const body = child(root, "body")!;
        const directParas = Array.from(body.children).filter((el) => el.localName === "p");
        let moved = false;
        for (let i = 0; i < directParas.length - 1; i++) {
          const cur = directParas[i];
          const next = directParas[i + 1];
          const directRuns = Array.from(cur.children).filter((el) => el.localName === "r");
          const lastRun = directRuns.at(-1);
          if (!lastRun) continue;
          const runText = all(lastRun, "t").map((t) => t.textContent ?? "").join("");
          if (!runText.length) continue;
          const nextPPr = child(next, "pPr");
          if (nextPPr) next.insertBefore(lastRun, nextPPr.nextSibling);
          else next.insertBefore(lastRun, next.firstChild);
          moved = true;
          break;
        }
        expect(moved).toBe(true);
        save(zip, "word/document.xml", root);
      });
      const after = await snapshot(mutated);
      expect(after.documentTexts).toEqual(base.documentTexts);
      expect(diffSnapshots(base, after).some((d) => d.includes("w:p"))).toBe(true);
    });

    it("phát hiện xóa ngắt dòng/trang w:br hoặc ký tự tab w:tab", async () => {
      const normalInput = await loadFixture("van-ban-thuong.docx");
      const normalBase = await snapshot(normalInput);
      expect(normalBase.counts.breaks).toBeGreaterThan(0);
      const dropBreak = await mutateZip(normalInput, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        all(child(root, "body")!, "br")[0].remove();
        save(zip, "word/document.xml", root);
      });
      expect(diffSnapshots(normalBase, await snapshot(dropBreak)).some((d) => d.includes("breaks"))).toBe(true);

      const tocInput = await loadFixture("co-muc-luc.docx");
      const tocBase = await snapshot(tocInput);
      expect(tocBase.counts.tabs).toBeGreaterThan(0);
      const dropTab = await mutateZip(tocInput, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        all(child(root, "body")!, "tab")[0].remove();
        save(zip, "word/document.xml", root);
      });
      expect(diffSnapshots(tocBase, await snapshot(dropTab)).some((d) => d.includes("tabs"))).toBe(true);
    });

    it("phát hiện xóa ô gộp ngang w:gridSpan hoặc gộp dọc w:vMerge", async () => {
      const input = await loadFixture("co-bang.docx");
      const base = await snapshot(input);
      expect(base.counts.gridSpans).toBeGreaterThan(0);
      expect(base.counts.vMerges).toBeGreaterThan(0);
      const dropGridSpan = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        all(child(root, "body")!, "gridSpan")[0].remove();
        save(zip, "word/document.xml", root);
      });
      const dropVMerge = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        all(child(root, "body")!, "vMerge")[0].remove();
        save(zip, "word/document.xml", root);
      });
      expect(diffSnapshots(base, await snapshot(dropGridSpan)).some((d) => d.includes("gridSpans"))).toBe(true);
      expect(diffSnapshots(base, await snapshot(dropVMerge)).some((d) => d.includes("vMerges"))).toBe(true);
    });

    it("phát hiện xóa cấu trúc danh sách w:numPr", async () => {
      const input = await loadFixture("van-ban-thuong.docx");
      const base = await snapshot(input);
      expect(base.counts.numPrs).toBeGreaterThan(0);
      const dropNumPr = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        all(child(root, "body")!, "numPr")[0].remove();
        save(zip, "word/document.xml", root);
      });
      expect(diffSnapshots(base, await snapshot(dropNumPr)).some((d) => d.includes("numPrs"))).toBe(true);
    });

    it("phát hiện xóa liên kết w:hyperlink hoặc đánh dấu w:bookmarkStart trong mục lục", async () => {
      const input = await loadFixture("co-muc-luc.docx");
      const base = await snapshot(input);
      expect(base.counts.hyperlinks).toBeGreaterThan(0);
      expect(base.counts.bookmarks).toBeGreaterThan(0);
      const dropHyperlink = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        all(child(root, "body")!, "hyperlink")[0].remove();
        save(zip, "word/document.xml", root);
      });
      const dropBookmark = await mutateZip(input, async (zip) => {
        const root = await xml(zip, "word/document.xml", "document");
        all(child(root, "body")!, "bookmarkStart")[0].remove();
        save(zip, "word/document.xml", root);
      });
      expect(diffSnapshots(base, await snapshot(dropHyperlink)).some((d) => d.includes("hyperlinks"))).toBe(true);
      expect(diffSnapshots(base, await snapshot(dropBookmark)).some((d) => d.includes("bookmarks"))).toBe(true);
    });
  });
});
