import type JSZip from "jszip";
import { add, all, attr, attrs, CT, invalid, prop, R, REL, save, W, xml } from "./docx-xml";

const relPath = "word/_rels/document.xml.rels";
const typesPath = "[Content_Types].xml";

const appPath = "docProps/app.xml";
const APP = "http://schemas.openxmlformats.org/officeDocument/2006/extended-properties";

/**
 * Số trang lưu sẵn là của tệp gốc. Đặt 0 để phần đặt in bắt khách xác nhận lại, không tính tiền theo số cũ.
 * Tệp xuất từ Google Docs thường không có phần này nên phải thêm vào.
 */
export async function forgetPageCount(zip: JSZip) {
  const app = await zip.file(appPath)?.async("string");
  if (app !== undefined) {
    // Sửa trên chữ: phần phụ này viết khác chuẩn cũng không được chặn việc định dạng
    const rest = app.replace(/<((?:\w+:)?)Pages\s*(?:\/>|>[^<]*<\/\1Pages>)/gi, "");
    zip.file(appPath, rest.replace(/<((?:\w+:)?)Properties\b([^>]*?)(?:\/>|>)/i, (tag, prefix: string, attributes: string) =>
      `<${prefix}Properties${attributes}><${prefix}Pages>0</${prefix}Pages>${tag.endsWith("/>") ? `</${prefix}Properties>` : ""}`));
    return;
  }
  zip.file(appPath, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="${APP}"><Pages>0</Pages></Properties>`);
  const types = await xml(zip, typesPath, "Types", CT);
  const override = types.ownerDocument.createElementNS(CT, "Override");
  override.setAttribute("PartName", "/" + appPath);
  override.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.extended-properties+xml");
  types.append(override);
  save(zip, typesPath, types);
  if (!zip.file("_rels/.rels")) return;
  const rels = await xml(zip, "_rels/.rels", "Relationships", REL);
  if (Array.from(rels.children).some(el => el.getAttribute("Type") === R + "/extended-properties")) return;
  const link = rels.ownerDocument.createElementNS(REL, "Relationship");
  link.setAttribute("Id", "rIdPrintoraApp");
  link.setAttribute("Type", R + "/extended-properties");
  link.setAttribute("Target", appPath);
  rels.append(link);
  save(zip, "_rels/.rels", rels);
}

const pageField = /^\s*PAGE\b/i;

function hasPageField(p: Element) {
  // Each complex field has its own instruction, possibly split across runs.
  const fields: (string | null)[] = [];
  for (const el of all(p, "*")) {
    if (el.localName === "fldSimple" && pageField.test(attr(el, "instr") ?? "")) return true;
    const i = fields.length - 1;
    if (el.localName === "instrText" && fields[i] != null) fields[i] += el.textContent ?? "";
    if (el.localName !== "fldChar") continue;
    const kind = attr(el, "fldCharType");
    if (kind === "begin") fields.push("");
    else if (i >= 0 && (kind === "separate" || kind === "end")) {
      if (pageField.test(fields[i] ?? "")) return true;
      if (kind === "end") fields.pop();
      else fields[i] = null;
    }
  }
  return false;
}

export async function documentParts(zip: JSZip, root: Element) {
  const create = (ns: string, tag: string) =>
    root.ownerDocument.implementation.createDocument(ns, tag).documentElement;
  const rels = zip.file(relPath) ? await xml(zip, relPath, "Relationships", REL) : create(REL, "Relationships");
  const types = await xml(zip, typesPath, "Types", CT);
  const links = Array.from(rels.children);

  function newPart(kind: "footer" | "styles", folder = "word/") {
    let n = 1;
    while (links.some(el => el.getAttribute("Id") === "rId" + n)) n++;
    const id = "rId" + n;
    let i = kind === "footer" ? 1 : 0;
    let target = kind + (i || "") + ".xml";
    while (zip.file(folder + target)) target = kind + (++i) + ".xml";
    const path = folder + target;
    const partName = "/" + path.split("/").map(encodeURIComponent).join("/");
    const link = rels.ownerDocument.createElementNS(REL, "Relationship");
    link.setAttribute("Id", id);
    link.setAttribute("Type", R + "/" + kind);
    link.setAttribute("Target", folder === "word/" ? target : partName);
    rels.append(link);
    links.push(link);
    const override = Array.from(types.children).find(el => el.getAttribute("PartName") === partName)
      ?? types.ownerDocument.createElementNS(CT, "Override");
    override.setAttribute("PartName", partName);
    override.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.wordprocessingml." + kind + "+xml");
    if (!override.parentNode) types.append(override);
    save(zip, relPath, rels);
    save(zip, typesPath, types);
    return { id, path };
  }

  function pathOf(link: Element) {
    const target = link.getAttribute("Target");
    if (!target || link.getAttribute("TargetMode") === "External") throw invalid("Liên kết trong tệp Word bị hỏng.");
    try {
      const path = new URL(target, "https://docx.local/word/document.xml").pathname.slice(1);
      return zip.file(path) ? path : decodeURIComponent(path);
    } catch {
      throw invalid("Liên kết trong tệp Word bị hỏng.");
    }
  }

  async function ensureStyles(names: Set<string>) {
    const link = links.find(el => el.getAttribute("Type") === R + "/styles");
    const path = link ? pathOf(link) : newPart("styles").path;
    const styles = link ? await xml(zip, path, "styles") : create(W, "w:styles");
    const existing = new Set(all(styles, "style").map(el => attr(el, "styleId")));
    for (const name of names) {
      if (existing.has(name)) continue;
      const style = add(styles, "style");
      attrs(style, { type: "paragraph", styleId: name });
      const level = Number(name.at(-1));
      prop(style, "name", { val: level ? "heading " + level : name });
      if (name !== "Normal" && existing.has("Normal")) prop(style, "basedOn", { val: "Normal" });
      prop(style, "qFormat");
      if (level) {
        const p = prop(style, "pPr");
        prop(p, "keepNext");
        prop(p, "outlineLvl", { val: level - 1 });
        const r = prop(style, "rPr");
        prop(r, "b");
        prop(r, "sz", { val: 36 - level * 4 });
      } else if (name === "Caption") prop(prop(style, "rPr"), "i");
    }
    save(zip, path, styles);
  }

  /** Phông mặc định của tệp: mục lục, số thứ tự, số trang, chú thích cuối trang đều theo phông này */
  async function setDefaultFont(font: string, caption: { id: string; sizePt: number }) {
    const link = links.find(el => el.getAttribute("Type") === R + "/styles");
    if (!link) return;
    const path = pathOf(link);
    const styles = await xml(zip, path, "styles");
    const applyFont = (rPr: Element) => {
      const el = prop(rPr, "rFonts", { ascii: font, hAnsi: font, eastAsia: font, cs: font });
      for (const key of ["asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"]) el.removeAttributeNS(W, key);
    };
    const defaults = all(styles, "rPrDefault")[0];
    if (defaults) applyFont(prop(defaults, "rPr"));
    for (const style of all(styles, "style")) {
      const id = attr(style, "styleId");
      const normal = attr(style, "type") === "paragraph" && attr(style, "default") === "1";
      if (normal || id === caption.id) applyFont(prop(style, "rPr"));
      if (id !== caption.id) continue;
      // Word dựng lại số "Hình 1" theo kiểu Caption nên phải đổi cả kiểu
      const r = prop(style, "rPr");
      for (const key of ["sz", "szCs"]) prop(r, key, { val: Math.round(2 * caption.sizePt) });
      prop(r, "color", { val: "000000" }).removeAttributeNS(W, "themeColor");
    }
    save(zip, path, styles);
  }

  /** Đầu trang đã có số trang thì không đánh thêm ở chân trang */
  async function numberedInHeader(sections: Element[]) {
    for (const ref of sections.flatMap(s => Array.from(s.children)).filter(el => el.localName === "headerReference" && attr(el, "type") === "default")) {
      const link = links.find(el => el.getAttribute("Id") === ref.getAttributeNS(R, "id"));
      if (link && all(await xml(zip, pathOf(link), "hdr"), "p").some(hasPageField)) return true;
    }
    return false;
  }

  async function numberPages(sections: Element[], position: string, hasCover = false) {
    if (await numberedInHeader(sections)) return;
    // Trang bìa không in số trang. Tệp có sẵn đầu, chân trang thì giữ nguyên để không làm mất chữ trên bìa
    if (hasCover && !Array.from(sections[0].children).some(el => /^(header|footer)Reference$/.test(el.localName))) prop(sections[0], "titlePg");
    // A missing reference inherits the previous section's footer.
    if (!Array.from(sections[0].children).some(el => el.localName === "footerReference" && attr(el, "type") === "default")) {
      const { id, path } = newPart("footer");
      const ref = add(sections[0], "footerReference");
      attrs(ref, { type: "default" });
      ref.setAttributeNS(R, "r:id", id);
      save(zip, path, create(W, "w:ftr"));
    }
    const paths = new Map<string, Element[]>();
    for (const section of sections) {
      for (const ref of Array.from(section.children).filter(el => el.localName === "footerReference")) {
        const link = links.find(el => el.getAttribute("Id") === ref.getAttributeNS(R, "id") && el.getAttribute("Type") === R + "/footer");
        if (!link) throw invalid("Liên kết chân trang bị hỏng.");
        const path = pathOf(link);
        const refs = paths.get(path) ?? [];
        refs.push(ref);
        paths.set(path, refs);
      }
    }
    for (const [path, refs] of paths) {
      const footer = await xml(zip, path, "ftr");
      let destination = path;
      let p = all(footer, "p").find(hasPageField);
      if (!p) {
        const numbered = refs.filter(ref => ["default", "even"].includes(attr(ref, "type") ?? ""));
        if (!numbered.length) continue;
        // When the cover shares a footer, fork the numbered copy beside the original
        // so relative links (images, hyperlinks) keep working.
        if (numbered.length !== refs.length) {
          const folder = path.slice(0, path.lastIndexOf("/") + 1);
          const copy = newPart("footer", folder);
          destination = copy.path;
          const relsOf = (file: string) => folder + "_rels/" + file.slice(folder.length) + ".rels";
          const original = zip.file(relsOf(path));
          if (original) zip.file(relsOf(destination), await original.async("uint8array"));
          for (const ref of numbered) ref.setAttributeNS(R, "r:id", copy.id);
        }
        p = add(footer, "p");
        prop(p, "fldSimple", { instr: " PAGE " });
      }
      prop(prop(p, "pPr"), "jc", { val: position });
      save(zip, destination, footer);
    }
  }
  return { ensureStyles, numberedInHeader, setDefaultFont, numberPages };
}
