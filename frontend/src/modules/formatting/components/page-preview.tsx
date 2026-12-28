import type { DocOutline, FormatOp } from "../types";

type Body = Extract<FormatOp, { type: "setBody" }>;

/** Trang giấy thu nhỏ để so lề, giãn dòng, canh lề và số trang. Chỉ minh họa, không phải nội dung thật. */
export function PagePreview({
  page,
  body,
  headingIds,
  pageNumber,
  paragraphs,
}: {
  page: DocOutline["page"];
  body?: Body;
  headingIds: number[];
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
          {paragraphs.map((p) =>
            headingIds.includes(p.id) ? (
              <p key={p.id} className="font-bold">{p.text}</p>
            ) : (
              <p key={p.id} style={{ textAlign: body?.align ?? "left", textIndent: body ? pct(body.firstLineIndentCm) : 0 }}>{p.text}</p>
            ),
          )}
        </div>
        {pageNumber && (
          <span className={`absolute bottom-[3cqw] text-[3.5cqw] ${pageNumber === "center" ? "inset-x-0 text-center" : "right-[8cqw]"}`}>1</span>
        )}
      </div>
    </figure>
  );
}
