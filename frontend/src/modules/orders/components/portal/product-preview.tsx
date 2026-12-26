"use client";

import { Eye, Loader2 } from "lucide-react";
import { useState } from "react";
import { ResponsiveDialog } from "@/components/responsive/responsive-dialog";
import { cn } from "@/lib/utils";
import type { PortalFile, PortalSize } from "../../dto/portal";
import { useFirstPage } from "./use-first-page";

/** Cạnh ngắn x cạnh dài (mm) */
const paperMm: Record<PortalSize, [number, number]> = {
  A4: [210, 297],
  A3: [297, 420],
  A2: [420, 594],
  A1: [594, 841],
  A0: [841, 1189],
  Decal: [210, 297],
  Photo: [100, 150],
};

/** Khổ lớn hơn thì hình to hơn, nhưng không theo tỉ lệ thật để A0 vẫn vừa khung */
const sheetWidth: Record<PortalSize, number> = { Photo: 130, A4: 160, Decal: 160, A3: 180, A2: 196, A1: 208, A0: 220 };

function Preview({ file }: { file: PortalFile }) {
  const c = file.config;
  const { page, failed, loading } = useFirstPage(file.rawFile);
  // null: theo chiều của trang đầu trong tệp
  const [orientation, setOrientation] = useState<"portrait" | "landscape" | null>(null);
  const landscape = orientation ? orientation === "landscape" : !!page && page.width > page.height;
  const [short, long] = paperMm[c.size];
  const width = sheetWidth[c.size] * (landscape ? long / short : 1) * (landscape ? 0.8 : 1);
  const has = (id: PortalFile["config"]["finishing"][number]) => c.finishing.includes(id);
  const bound = has("spiral") || has("glue");

  return (
    <figure className="flex flex-col items-center gap-3">
      <div className="relative max-w-full py-2 pr-3" style={{ width }}>
        {c.sides === 2 && <div aria-hidden className="absolute inset-0 top-4 left-3 rounded-sm bg-white shadow ring-1 ring-black/10" />}
        <div className="relative overflow-hidden rounded-sm bg-white shadow-md ring-1 ring-black/10" style={{ aspectRatio: landscape ? `${long} / ${short}` : `${short} / ${long}` }}>
          {page ? (
            // eslint-disable-next-line @next/next/no-img-element -- ảnh tạo trên trình duyệt, không qua trình tối ưu ảnh
            <img src={page.url} alt={`Trang đầu của ${file.name}`} className={cn("size-full object-contain", bound && "pl-3", c.color === "bw" && "grayscale")} />
          ) : (
            <div className="grid size-full place-items-center p-3 text-center text-[11px] text-neutral-500">
              {loading ? <Loader2 className="size-5 animate-spin" aria-label="Đang dựng hình" /> : failed ? "Không đọc được tệp" : `Trang ${c.size}`}
            </div>
          )}
          {has("glue") && <div aria-hidden className="absolute inset-y-0 left-0 w-2.5 bg-gradient-to-r from-neutral-700 to-neutral-400" />}
          {has("plastic") && <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/0 via-white/45 to-white/0 ring-4 ring-sky-100/70 ring-inset" />}
        </div>
        {has("spiral") && (
          <div aria-hidden className="absolute inset-y-4 -left-1.5 flex flex-col justify-between">
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i} className="block h-1.5 w-4 rounded-full border-2 border-neutral-600" />
            ))}
          </div>
        )}
      </div>
      <figcaption className="text-center text-xs text-muted-foreground">
        {c.size} • {landscape ? "Ngang" : "Dọc"} • {c.color === "color" ? "In màu" : "Trắng đen"} • {c.sides === 2 ? "In 2 mặt" : "In 1 mặt"}
        {has("spiral") && " • Gáy lò xo"}
        {has("glue") && " • Dán gáy"}
        {has("plastic") && " • Ép plastic"}
      </figcaption>
      <button type="button" onClick={() => setOrientation(landscape ? "portrait" : "landscape")}
        className="rounded-lg px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        Xem khổ {landscape ? "dọc" : "ngang"}
      </button>
    </figure>
  );
}

/** PC hiện ngay trong thẻ cấu hình; điện thoại mở bằng nút "Xem trước" */
export function ProductPreview({ file }: { file: PortalFile }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="hidden rounded-xl bg-muted/60 p-4 md:block">
        <Preview file={file} />
      </div>
      <button type="button" onClick={() => setOpen(true)}
        className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary/10 px-4 text-sm font-semibold text-primary md:hidden">
        <Eye className="size-4" />
        Xem trước
      </button>
      <ResponsiveDialog open={open} onClose={() => setOpen(false)} title="Xem trước thành phẩm" description={file.name}>
        {open && <Preview file={file} />}
      </ResponsiveDialog>
    </>
  );
}
