import { createHash } from "node:crypto";
import JSZip from "jszip";
import { all, attr, child, CT, R, REL, W, xml } from "./docx-xml";

export const M = "http://schemas.openxmlformats.org/officeDocument/2006/math";

const PAGE_INSTR = /^\s*PAGE\b/i;
const TOC_INSTR = /^\s*TOC\b/i;

export type PartSnapshot = {
  section: number;
  type: string;
  path: string;
  texts: string[];
  pageFields: number;
};

export type DocxCounts = {
  paragraphs: number;
  tables: number;
  rows: number;
  cells: number;
  drawings: number;
  picts: number;
  objects: number;
  equations: number;
  equationParas: number;
  tocSdts: number;
  tocFields: number;
  footnoteRefs: number;
  sections: number;
  breaks: number;
  tabs: number;
  gridSpans: number;
  vMerges: number;
  numPrs: number;
  hyperlinks: number;
  bookmarks: number;
};

export type DocxSnapshot = {
  documentTexts: string[];
  paragraphTexts: string[];
  mathTexts: string[];
  counts: DocxCounts;
  media: Record<string, string>;
  extraParts: Record<string, string>;
  headers: PartSnapshot[];
  footers: PartSnapshot[];
  headerFiles: string[];
  footerFiles: string[];
  integrityErrors: string[];
};

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

function walkWordElements(root: Element): Element[] {
  const result: Element[] = [];
  const stack: Element[] = [];
  for (let i = root.children.length - 1; i >= 0; i--) stack.push(root.children[i]);
  while (stack.length) {
    const el = stack.pop()!;
    if (el.namespaceURI === W) result.push(el);
    for (let i = el.children.length - 1; i >= 0; i--) stack.push(el.children[i]);
  }
  return result;
}

function collectParagraphText(p: Element): string {
  const parts: string[] = [];
  const stack: Element[] = [];
  for (let i = p.children.length - 1; i >= 0; i--) stack.push(p.children[i]);
  while (stack.length) {
    const el = stack.pop()!;
    if (el.namespaceURI === W) {
      if (el.localName === "p") continue;
      if (el.localName === "t") {
        parts.push(el.textContent ?? "");
        continue;
      }
      if (el.localName === "tab") {
        parts.push("\t");
        continue;
      }
      if (el.localName === "br" || el.localName === "cr") {
        parts.push("\n");
        continue;
      }
    } else if (el.namespaceURI === M && el.localName === "t") {
      parts.push(el.textContent ?? "");
      continue;
    }
    for (let i = el.children.length - 1; i >= 0; i--) stack.push(el.children[i]);
  }
  return parts.join("");
}

function countFieldMatches(root: Element, pattern: RegExp): number {
  let count = 0;
  const stack: (string | null)[] = [];
  for (const el of walkWordElements(root)) {
    if (el.localName === "fldSimple" && pattern.test(attr(el, "instr") ?? "")) {
      count++;
      continue;
    }
    const top = stack.length - 1;
    if (el.localName === "instrText" && top >= 0 && stack[top] !== null) {
      stack[top] += el.textContent ?? "";
      continue;
    }
    if (el.localName !== "fldChar") continue;
    const kind = attr(el, "fldCharType");
    if (kind === "begin") stack.push("");
    else if (top >= 0 && (kind === "separate" || kind === "end")) {
      if (stack[top] !== null && pattern.test(stack[top]!)) count++;
      if (kind === "end") stack.pop();
      else stack[top] = null;
    }
  }
  return count;
}

function resolveTarget(zip: JSZip, target: string): string | null {
  try {
    const raw = new URL(target, "https://docx.local/word/document.xml").pathname.slice(1);
    if (zip.file(raw)) return raw;
    const decoded = decodeURIComponent(raw);
    return zip.file(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

function hasContentType(types: Element, path: string): boolean {
  const partName = "/" + path.split("/").map(encodeURIComponent).join("/");
  const ext = path.includes(".") ? path.slice(path.lastIndexOf(".") + 1).toLowerCase() : "";
  for (const el of Array.from(types.children)) {
    if (el.localName === "Override" && (el.getAttribute("PartName") === partName || el.getAttribute("PartName") === "/" + path)) {
      return true;
    }
    if (el.localName === "Default" && el.getAttribute("Extension")?.toLowerCase() === ext) {
      return true;
    }
  }
  return false;
}

function firstDiffIndex(a: string[], b: string[]): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) return i;
  }
  return a.length === b.length ? -1 : len;
}

/**
 * Chụp toàn bộ nội dung văn bản, công thức, bộ đếm cấu trúc, tài nguyên nhúng, đầu/chân trang
 * và kiểm tra toàn vẹn gói OOXML trực tiếp từ XML (KHÔNG dùng `readDocx` vì bị cắt 120 ký tự/đoạn).
 */
export async function snapshot(file: Blob): Promise<DocxSnapshot> {
  const integrityErrors: string[] = [];
  const zip = await JSZip.loadAsync(await file.arrayBuffer(), { checkCRC32: true });
  const parsedCache = new Map<string, Element>();

  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir || !/\.(xml|rels)$/i.test(name)) continue;
    const content = await entry.async("string");
    if (/<!DOCTYPE/i.test(content)) {
      integrityErrors.push(`Có DOCTYPE không hợp lệ trong ${name}`);
      continue;
    }
    const parsed = new DOMParser().parseFromString(content, "application/xml").documentElement;
    if (parsed.getElementsByTagName("parsererror").length) {
      integrityErrors.push(`Lỗi phân tích XML trong ${name}`);
      continue;
    }
    parsedCache.set(name, parsed);
  }

  const getCachedXml = async (path: string, tag: string, ns = W): Promise<Element> => {
    const cached = parsedCache.get(path);
    if (cached && cached.localName === tag && cached.namespaceURI === ns) return cached;
    return xml(zip, path, tag, ns);
  };

  const root = await getCachedXml("word/document.xml", "document");
  const body = child(root, "body");
  if (!body) throw new Error("Thiếu word:body trong word/document.xml");

  const documentTexts = all(root, "t").map((el) => el.textContent ?? "");
  const bodyParagraphs = all(body, "p");
  const paragraphTexts = bodyParagraphs.map(collectParagraphText);
  const mathTexts = Array.from(root.getElementsByTagNameNS(M, "t")).map((el) => el.textContent ?? "");

  const sections = all(body, "sectPr").filter((s) => ["body", "pPr"].includes(s.parentElement?.localName ?? ""));
  const tocSdts = all(body, "sdt").filter((sdt) => countFieldMatches(sdt, TOC_INSTR) > 0).length;

  const counts: DocxCounts = {
    paragraphs: bodyParagraphs.length,
    tables: all(body, "tbl").length,
    rows: all(body, "tr").length,
    cells: all(body, "tc").length,
    drawings: all(body, "drawing").length,
    picts: all(body, "pict").length,
    objects: all(body, "object").length,
    equations: body.getElementsByTagNameNS(M, "oMath").length,
    equationParas: body.getElementsByTagNameNS(M, "oMathPara").length,
    tocSdts,
    tocFields: countFieldMatches(body, TOC_INSTR),
    footnoteRefs: all(body, "footnoteReference").length,
    sections: sections.length,
    breaks: all(body, "br").length + all(body, "cr").length,
    tabs: all(body, "tab").length,
    gridSpans: all(body, "gridSpan").length,
    vMerges: all(body, "vMerge").length,
    numPrs: all(body, "numPr").length,
    hyperlinks: all(body, "hyperlink").length,
    bookmarks: all(body, "bookmarkStart").length,
  };

  const media: Record<string, string> = {};
  for (const [name, entry] of Object.entries(zip.files)) {
    if (!entry.dir && name.startsWith("word/media/")) {
      media[name] = sha256(await entry.async("uint8array"));
    }
  }

  const extraParts: Record<string, string> = {};
  for (const path of ["word/footnotes.xml", "word/endnotes.xml", "word/comments.xml"]) {
    const entry = zip.file(path);
    if (entry && !entry.dir) extraParts[path] = sha256(await entry.async("uint8array"));
  }

  const headerFiles = Object.keys(zip.files).filter((n) => !zip.files[n].dir && /^word\/header[^/]*\.xml$/i.test(n)).sort();
  const footerFiles = Object.keys(zip.files).filter((n) => !zip.files[n].dir && /^word\/footer[^/]*\.xml$/i.test(n)).sort();

  const relPath = "word/_rels/document.xml.rels";
  const rels = zip.file(relPath) ? await getCachedXml(relPath, "Relationships", REL) : null;
  const links = rels ? Array.from(rels.children) : [];
  const types = zip.file("[Content_Types].xml") ? await getCachedXml("[Content_Types].xml", "Types", CT) : null;
  if (!types) integrityErrors.push("Thiếu [Content_Types].xml");

  const headers: PartSnapshot[] = [];
  const footers: PartSnapshot[] = [];

  for (let sIdx = 0; sIdx < sections.length; sIdx++) {
    const section = sections[sIdx];
    for (const kind of ["header", "footer"] as const) {
      const refTag = kind + "Reference";
      const targetList = kind === "header" ? headers : footers;
      const rootTag = kind === "header" ? "hdr" : "ftr";
      for (const ref of Array.from(section.children).filter((el) => el.namespaceURI === W && el.localName === refTag)) {
        const refType = attr(ref, "type") ?? "default";
        const rId = ref.getAttributeNS(R, "id");
        if (!rId) {
          integrityErrors.push(`Section ${sIdx}: ${refTag} (${refType}) thiếu r:id`);
          continue;
        }
        const link = links.find((l) => l.getAttribute("Id") === rId && l.getAttribute("Type") === `${R}/${kind}`);
        if (!link) {
          integrityErrors.push(`Section ${sIdx}: không tìm thấy quan hệ ${rId} cho ${refTag} (${refType})`);
          continue;
        }
        const target = link.getAttribute("Target");
        if (!target || link.getAttribute("TargetMode") === "External") {
          integrityErrors.push(`Section ${sIdx}: liên kết ${rId} không hợp lệ (${target ?? "trống"})`);
          continue;
        }
        const resolved = resolveTarget(zip, target);
        if (!resolved) {
          integrityErrors.push(`Section ${sIdx}: thiếu tệp ${target} của ${refTag} (${refType})`);
          continue;
        }
        if (types && !hasContentType(types, resolved)) {
          integrityErrors.push(`Thiếu khai báo ContentType cho ${resolved}`);
        }
        const partRoot = await getCachedXml(resolved, rootTag);
        targetList.push({
          section: sIdx,
          type: refType,
          path: resolved,
          texts: all(partRoot, "t").map((el) => el.textContent ?? ""),
          pageFields: countFieldMatches(partRoot, PAGE_INSTR),
        });
      }
    }
  }

  return { documentTexts, paragraphTexts, mathTexts, counts, media, extraParts, headers, footers, headerFiles, footerFiles, integrityErrors };
}

/** So sánh hai bản chụp, trả về mảng mô tả sai lệch (rỗng nếu giữ nguyên đầy đủ). */
export function diffSnapshots(before: DocxSnapshot, after: DocxSnapshot): string[] {
  const diffs: string[] = [];

  for (const err of after.integrityErrors) diffs.push(`Toàn vẹn XML: ${err}`);

  const textIdx = firstDiffIndex(before.documentTexts, after.documentTexts);
  if (textIdx >= 0) {
    diffs.push(
      `Lệch chữ w:t tại vị trí ${textIdx} (trước=${before.documentTexts.length}, sau=${after.documentTexts.length}): ` +
      `${JSON.stringify(before.documentTexts[textIdx] ?? "<hết>")} -> ${JSON.stringify(after.documentTexts[textIdx] ?? "<hết>")}`,
    );
  }

  const paraIdx = firstDiffIndex(before.paragraphTexts, after.paragraphTexts);
  if (paraIdx >= 0) {
    diffs.push(
      `Lệch nội dung đoạn w:p tại vị trí ${paraIdx} (trước=${before.paragraphTexts.length}, sau=${after.paragraphTexts.length}): ` +
      `${JSON.stringify(before.paragraphTexts[paraIdx] ?? "<hết>")} -> ${JSON.stringify(after.paragraphTexts[paraIdx] ?? "<hết>")}`,
    );
  }

  const mathIdx = firstDiffIndex(before.mathTexts, after.mathTexts);
  if (mathIdx >= 0) {
    diffs.push(
      `Lệch chữ công thức m:t tại vị trí ${mathIdx}: ` +
      `${JSON.stringify(before.mathTexts[mathIdx] ?? "<hết>")} -> ${JSON.stringify(after.mathTexts[mathIdx] ?? "<hết>")}`,
    );
  }

  for (const key of Object.keys(before.counts) as (keyof DocxCounts)[]) {
    if (before.counts[key] !== after.counts[key]) {
      diffs.push(`Lệch số lượng ${key}: trước=${before.counts[key]}, sau=${after.counts[key]}`);
    }
  }

  const mediaKeys = new Set([...Object.keys(before.media), ...Object.keys(after.media)]);
  for (const key of mediaKeys) {
    if (!(key in after.media)) diffs.push(`Mất tệp media: ${key}`);
    else if (!(key in before.media)) diffs.push(`Phát sinh tệp media lạ: ${key}`);
    else if (before.media[key] !== after.media[key]) diffs.push(`Nội dung tệp media bị đổi: ${key}`);
  }

  const extraKeys = new Set([...Object.keys(before.extraParts), ...Object.keys(after.extraParts)]);
  for (const key of extraKeys) {
    if (!(key in after.extraParts)) diffs.push(`Mất phần phụ: ${key}`);
    else if (!(key in before.extraParts)) diffs.push(`Phát sinh phần phụ lạ: ${key}`);
    else if (before.extraParts[key] !== after.extraParts[key]) diffs.push(`Nội dung phần phụ bị đổi: ${key}`);
  }

  const toMap = (items: PartSnapshot[]) => new Map(items.map((item) => [`${item.section}:${item.type}`, item]));
  const bh = toMap(before.headers);
  const ah = toMap(after.headers);
  for (const [key, prev] of bh) {
    const next = ah.get(key);
    if (!next) {
      diffs.push(`Mất header ${key} (${prev.path})`);
      continue;
    }
    const idx = firstDiffIndex(prev.texts, next.texts);
    if (idx >= 0) diffs.push(`Lệch chữ header ${key} tại vị trí ${idx}`);
    if (prev.pageFields !== next.pageFields) {
      diffs.push(`Lệch số trường PAGE ở header ${key}: trước=${prev.pageFields}, sau=${next.pageFields}`);
    }
  }
  for (const key of ah.keys()) {
    if (!bh.has(key)) diffs.push(`Phát sinh header lạ ${key}`);
  }

  const bf = toMap(before.footers);
  const af = toMap(after.footers);
  for (const [key, prev] of bf) {
    const next = af.get(key);
    if (!next) {
      diffs.push(`Mất footer ${key} (${prev.path})`);
      continue;
    }
    const idx = firstDiffIndex(prev.texts, next.texts);
    if (idx >= 0) {
      diffs.push(
        `Lệch chữ footer ${key} tại vị trí ${idx}: ` +
        `${JSON.stringify(prev.texts[idx] ?? "<hết>")} -> ${JSON.stringify(next.texts[idx] ?? "<hết>")}`,
      );
    }
    if (next.pageFields < prev.pageFields) {
      diffs.push(`Mất trường PAGE ở footer ${key}: trước=${prev.pageFields}, sau=${next.pageFields}`);
    }
  }
  for (const [key, next] of af) {
    if (!bf.has(key) && next.texts.some((t) => t.length > 0)) {
      diffs.push(`Footer mới ${key} chứa chữ ngoài trường PAGE: ${JSON.stringify(next.texts)}`);
    }
  }

  return diffs;
}
