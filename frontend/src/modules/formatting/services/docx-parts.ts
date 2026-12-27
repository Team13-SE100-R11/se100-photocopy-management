import type JSZip from "jszip";
import { add, all, attr, attrs, CT, invalid, prop, R, REL, save, W, xml } from "./docx-xml";

const relPath = "word/_rels/document.xml.rels";
const typesPath = "[Content_Types].xml";

export async function documentParts(zip: JSZip, root: Element) {
  const create = (ns: string, tag: string) =>
    root.ownerDocument.implementation.createDocument(ns, tag).documentElement;
  const rels = zip.file(relPath) ? await xml(zip, relPath, "Relationships", REL) : create(REL, "Relationships");
  const types = await xml(zip, typesPath, "Types", CT);
  const links = Array.from(rels.children);

  function newPart(kind: "footer" | "styles") {
    let n = 1;
    while (links.some(el => el.getAttribute("Id") === "rId" + n)) n++;
    const id = "rId" + n;
    let i = kind === "footer" ? 1 : 0;
    let target = kind + (i || "") + ".xml";
    while (zip.file("word/" + target)) target = kind + (++i) + ".xml";
    const link = rels.ownerDocument.createElementNS(REL, "Relationship");
    link.setAttribute("Id", id);
    link.setAttribute("Type", R + "/" + kind);
    link.setAttribute("Target", target);
    rels.append(link);
    links.push(link);
    const override = types.ownerDocument.createElementNS(CT, "Override");
    override.setAttribute("PartName", "/word/" + target);
    override.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.wordprocessingml." + kind + "+xml");
    types.append(override);
    save(zip, relPath, rels);
    save(zip, typesPath, types);
    return { id, path: "word/" + target };
  }

  function pathOf(link: Element) {
    const target = link.getAttribute("Target");
    if (!target || link.getAttribute("TargetMode") === "External") throw invalid("Liên kết trong tệp Word bị hỏng.");
    return new URL(target, "https://docx.local/word/document.xml").pathname.slice(1);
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

  async function numberPages(sections: Element[], position: string) {
    // A missing reference inherits the previous section's footer.
    if (!Array.from(sections[0].children).some(el => el.localName === "footerReference" && attr(el, "type") === "default")) {
      const { id, path } = newPart("footer");
      const ref = add(sections[0], "footerReference");
      attrs(ref, { type: "default" });
      ref.setAttributeNS(R, "r:id", id);
      save(zip, path, create(W, "w:ftr"));
    }
    const paths = new Set<string>();
    for (const section of sections) {
      for (const ref of Array.from(section.children).filter(el => el.localName === "footerReference")) {
        const link = links.find(el => el.getAttribute("Id") === ref.getAttributeNS(R, "id") && el.getAttribute("Type") === R + "/footer");
        if (!link) throw invalid("Liên kết chân trang bị hỏng.");
        paths.add(pathOf(link));
      }
    }
    for (const path of paths) {
      const footer = await xml(zip, path, "ftr");
      let p = all(footer, "p").find(el =>
        all(el, "fldSimple").some(f => /^\s*PAGE\b/i.test(attr(f, "instr") ?? "")) ||
        all(el, "instrText").some(f => /^\s*PAGE\b/i.test(f.textContent ?? "")),
      );
      if (!p) {
        p = add(footer, "p");
        prop(p, "fldSimple", { instr: " PAGE " });
      }
      prop(prop(p, "pPr"), "jc", { val: position });
      save(zip, path, footer);
    }
  }
  return { ensureStyles, numberPages };
}
