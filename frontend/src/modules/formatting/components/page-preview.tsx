import type { Layout } from "../services";
import type { DocOutline, FormatOp } from "../types";

type Body = Extract<FormatOp, { type: "setBody" }>;

/** Trang giấy thu nhỏ để so lề, giãn dòng, canh lề và số trang. Chỉ minh họa, không phải nội dung thật. */
export function PagePreview({
  page,
  body,
  styleOf,
  layout,
  pageNumber,
  paragraphs,
}: {
  page: DocOutline["page"];
  body?: Body;
  /** Kiểu được đề xuất cho từng đoạn */
  styleOf?: Map<number, string>;
  layout?: Map<number, Layout>;
  pageNumber?: "center" | "right";
  paragraphs: DocOutline["paragraphs"];
}) {
  const { widthCm, heightCm, marginsCm: m } = page;
  const pct = (value: number) => `${(value / widthCm) * 100}%`;
  return (
    <figure aria-hidden className="mx-auto w-full max-w-80 min-w-0">
      <div
        className="relative w-full overflow-hidden rounded-md bg-white text-slate-800 shadow-md ring-1 ring-black/10"
        style={{ aspectRatio: `${widthCm} / ${heightCm}`, containerType: "inline-size" }}
      >
        <div
          className="absolute space-y-[3cqw] overflow-hidden"
          style={{
            // Chữ dài bị cắt ở lề dưới, không đè lên số trang
            top: `${(m.top / heightCm) * 100}%`,
            right: pct(m.right),
            bottom: `${(m.bottom / heightCm) * 100}%`,
            left: pct(m.left),
            fontFamily: body ? `"${body.font}", serif` : "Calibri, sans-serif",
            fontSize: `${((body?.sizePt ?? 11) / 28.35 / widthCm) * 100 * 1.4}cqw`,
            lineHeight: (body?.lineSpacing ?? 1.1) * 1.15,
          }}
        >
          {paragraphs.map((p) => {
            const l = layout?.get(p.id);
            const role = styleOf?.get(p.id) ?? l?.role ?? "body";
            const heading = role.startsWith("heading");
            const moved = l?.front || (l && l.align !== "left");
            const plain = !heading && role !== "caption" && role !== "list" && !moved && !l?.bold && !l?.leftCm && p.text.length >= 100;
            return (
              <p
                key={p.id}
                style={{
                  fontWeight: heading || l?.bold ? 700 : 400,
                  fontSize: heading && body && !l?.front ? `${1 + [3, 1, 0][Number(role.at(-1)) - 1] / body.sizePt}em` : undefined,
                  fontStyle: role === "caption" ? "italic" : undefined,
                  textAlign: role === "caption" && body ? "center" : moved ? l?.align : plain && body ? body.align : "left",
                  textIndent: plain && body ? pct(body.firstLineIndentCm) : 0,
                  paddingLeft: l?.leftCm ? pct(l.leftCm) : role === "list" ? "5cqw" : 0,
                }}
              >
                {p.text}
              </p>
            );
          })}
        </div>
        {pageNumber && (
          <span className={`absolute bottom-[3cqw] text-[3.5cqw] ${pageNumber === "center" ? "inset-x-0 text-center" : "right-[8cqw]"}`}>1</span>
        )}
      </div>
    </figure>
  );
}
