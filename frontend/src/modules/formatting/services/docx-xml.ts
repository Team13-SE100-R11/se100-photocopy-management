import JSZip from "jszip";
import { checkDocxFile, FormatError } from "./docx-file";

export const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
export const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
export const REL = "http://schemas.openxmlformats.org/package/2006/relationships";
export const CT = "http://schemas.openxmlformats.org/package/2006/content-types";
export const invalid = (message: string) => new FormatError(message, "invalid");

export const all = (el: Element, tag: string) => Array.from(el.getElementsByTagNameNS(W, tag));
export const child = (el: Element, tag: string) =>
  Array.from(el.children).find(c => c.namespaceURI === W && c.localName === tag);
export const attr = (el: Element | undefined, name = "val") => el?.getAttributeNS(W, name);
export function attrs(el: Element, values: Record<string, string | number>) {
  for (const [name, value] of Object.entries(values)) el.setAttributeNS(W, "w:" + name, String(value));
}

// Word requires properties in schema order, even when patching an existing paragraph.
const order: Record<string, string[]> = {
  sectPr: "headerReference footerReference footnotePr endnotePr type pgSz pgMar paperSrc pgBorders lnNumType pgNumType cols formProt vAlign noEndnote titlePg".split(" "),
  pPr: "pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr".split(" "),
  rPr: "rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs".split(" "),
  p: ["pPr"], r: ["rPr"], rPrDefault: ["rPr"],
  style: "name aliases basedOn next link autoRedefine hidden uiPriority semiHidden unhideWhenUsed qFormat locked personal personalCompose personalReply rsid pPr rPr".split(" "),
};

export function add(parent: Element, tag: string) {
  const el = parent.ownerDocument.createElementNS(W, "w:" + tag);
  const keys = order[parent.localName];
  const index = keys?.indexOf(tag) ?? -1;
  const before = index < 0 ? null : Array.from(parent.children).find(c => {
    const pos = keys.indexOf(c.localName);
    return pos < 0 || pos > index;
  });
  return parent.insertBefore(el, before ?? null);
}

export function prop(parent: Element, tag: string, values: Record<string, string | number> = {}) {
  const el = child(parent, tag) ?? add(parent, tag);
  attrs(el, values);
  return el;
}

export async function xml(zip: JSZip, path: string, tag: string, ns = W) {
  const data = await zip.file(path)?.async("string");
  if (!data || /<!DOCTYPE/i.test(data)) throw invalid("Tệp Word bị hỏng hoặc thiếu " + path);
  const root = new DOMParser().parseFromString(data, "application/xml").documentElement;
  if (root.localName !== tag || root.namespaceURI !== ns || root.getElementsByTagName("parsererror").length)
    throw invalid("Tệp Word bị hỏng hoặc không hỗ trợ định dạng trong " + path);
  return root;
}

export function save(zip: JSZip, path: string, root: Element) {
  zip.file(path, new XMLSerializer().serializeToString(root.ownerDocument));
}

export async function openDocx(file: Blob) {
  const error = checkDocxFile({ name: "name" in file ? String(file.name) : "file.docx", size: file.size });
  if (error) throw invalid(error);
  let zip: JSZip;
  try {
    const data = await file.arrayBuffer();
    if (new DataView(data).getUint32(0) === 0xd0cf11e0)
      throw invalid("Tệp có mật khẩu hoặc là tệp .doc cũ. Hãy mở khóa và lưu lại thành .docx.");
    zip = await JSZip.loadAsync(data, { checkCRC32: true });
  } catch (e) {
    if (e instanceof FormatError) throw e;
    throw invalid("Không mở được tệp. Tệp có thể bị hỏng hoặc đang đặt mật khẩu.");
  }
  if (!zip.file("word/document.xml")) throw invalid("Tệp này không phải tài liệu Word.");
  const root = await xml(zip, "word/document.xml", "document");
  const body = child(root, "body");
  if (!body) throw invalid("Tệp Word bị hỏng, thiếu phần nội dung.");
  const sections = all(body, "sectPr").filter(s => ["body", "pPr"].includes(s.parentElement!.localName));
  return { zip, root, body, sections };
}
