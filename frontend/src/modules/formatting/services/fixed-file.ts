import JSZip from "jszip";

const APP = "docProps/app.xml";
const NS = "http://schemas.openxmlformats.org/officeDocument/2006/extended-properties";
const TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties";

/**
 * Số trang lưu sẵn là của tệp trước khi sửa. Đặt 0 để phần đặt in bắt khách xác nhận lại.
 * Sửa trên chữ để chạy được trên server.
 */
export async function forgetPageCount(data: Uint8Array): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(data);
  const app = await zip.file(APP)?.async("string");
  if (app !== undefined) {
    const rest = app.replace(/<((?:\w+:)?)Pages\s*(?:\/>|>[^<]*<\/\1Pages>)/gi, "");
    zip.file(APP, rest.replace(/<((?:\w+:)?)Properties\b([^>]*?)(\/?)>/i, (_, prefix: string, attributes: string, empty: string) =>
      `<${prefix}Properties${attributes}><${prefix}Pages>0</${prefix}Pages>${empty ? `</${prefix}Properties>` : ""}`));
  } else {
    zip.file(APP, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="${NS}"><Pages>0</Pages></Properties>`);
    const add = async (path: string, close: string, entry: string, has: string) => {
      const xml = await zip.file(path)?.async("string");
      if (xml && !xml.includes(has)) zip.file(path, xml.replace(close, entry + close));
    };
    await add("[Content_Types].xml", "</Types>", `<Override PartName="/${APP}" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>`, `"/${APP}"`);
    await add("_rels/.rels", "</Relationships>", `<Relationship Id="rIdPrintoraApp" Type="${TYPE}" Target="${APP}"/>`, `"${TYPE}"`);
  }
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

// Đoạn văn không lồng đoạn khác
const PARAGRAPH = /<w:p(?:\s[^>]*)?(?<!\/)>(?:(?!<w:p[\s>/])[\s\S])*?<\/w:p>/g;

/** Lề ghi đè trên từng mục làm gạch đầu dòng lệch nhau. Bỏ đi để theo đúng lề của danh sách. */
export async function alignLists(data: Uint8Array): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(data);
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) return data;
  const next = xml.replace(PARAGRAPH, (p) => {
    const listed = /<w:numId w:val="(?!0")/.test(p) && !/<w:pStyle w:val="(?:Heading|TOC)/.test(p);
    return listed ? p.replace(/<w:pPr>[\s\S]*?<\/w:pPr>/, (pPr) => pPr.replace(/<w:ind\s[^>]*\/>/, "")) : p;
  });
  if (next === xml) return data;
  zip.file("word/document.xml", next);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

// Thứ không phải chữ mà khách không được mất
const OBJECTS = ["w:drawing", "w:pict", "w:object", "w:tbl", "m:oMath", "w:footnoteReference", "w:endnoteReference"];

async function inventory(data: Uint8Array) {
  const zip = await JSZip.loadAsync(data);
  const count = new Map<string, number>();
  const bump = (key: string) => count.set(key, (count.get(key) ?? 0) + 1);
  for (const path of Object.keys(zip.files)) {
    if (/^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(path)) {
      const xml = await zip.file(path)!.async("string");
      for (const tag of OBJECTS) for (let i = xml.match(new RegExp(`<${tag}[ >/]`, "g"))?.length ?? 0; i > 0; i--) bump(tag);
    }
    // Ảnh có thể được đổi tên khi lưu nên so theo nội dung
    if (/^word\/(media|embeddings|charts)\//.test(path) && !zip.files[path].dir) bump(await zip.file(path)!.async("base64"));
  }
  return count;
}

/** true nếu bản sửa vẫn đủ hình, bảng, công thức, chú thích chân trang của bản gốc */
export async function keepsObjects(before: Uint8Array, after: Uint8Array) {
  const [a, b] = await Promise.all([inventory(before), inventory(after)]);
  return [...a].every(([key, n]) => (b.get(key) ?? 0) >= n);
}
