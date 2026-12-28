import { BadgeSticker, FileSticker, InkSticker, PrinterSticker } from "./stickers";

/** Cụm sticker trang trí ở đầu trang */
export function HeroArt({ card }: { card?: { value: string; text: string } }) {
  return (
    <div aria-hidden className="relative mx-auto hidden h-56 w-72 shrink-0 md:block">
      <PrinterSticker className="absolute top-6 left-10 w-40 -rotate-6" />
      <FileSticker className="absolute top-0 right-4 w-20 rotate-12" />
      <InkSticker className="absolute bottom-2 left-0 w-16 -rotate-12" />
      <BadgeSticker top={card ? "BÁO GIÁ GIỮ" : "PRINTORA"} main={card?.value.toUpperCase() ?? "IN NHANH"} className="absolute right-0 bottom-0 w-36 rotate-6" />
    </div>
  );
}
