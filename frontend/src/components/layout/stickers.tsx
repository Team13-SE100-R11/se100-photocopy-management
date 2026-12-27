import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Sticker trang trí tự vẽ theo chủ đề tiệm in, viền trắng kiểu hình cắt dán */
function Sticker({ className, viewBox, children }: { className?: string; viewBox: string; children: ReactNode }) {
  return (
    <svg aria-hidden focusable="false" viewBox={viewBox} className={cn("pointer-events-none overflow-visible drop-shadow-[0_6px_8px_rgb(15_23_42/0.22)]", className)}>
      {children}
    </svg>
  );
}

const edge = { stroke: "#fff", strokeWidth: 6, strokeLinejoin: "round", paintOrder: "stroke" } as const;

export function PrinterSticker({ className }: { className?: string }) {
  return (
    <Sticker className={className} viewBox="0 0 100 100">
      <path d="M28 8h44v30H28z" fill="#fff" {...edge} />
      <path d="M36 18h28M36 27h20" stroke="#1d4ea8" strokeWidth="4" strokeLinecap="round" />
      <rect x="10" y="34" width="80" height="40" rx="12" fill="#ffc928" {...edge} />
      <circle cx="76" cy="45" r="4" fill="#1d4ea8" />
      <path d="M26 62h48v30H26z" fill="#fff" {...edge} />
      <path d="M38 74q4 6 8 0M56 74q4 6 8 0M42 84q9 6 18 0" fill="none" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
    </Sticker>
  );
}

export function FileSticker({ className }: { className?: string }) {
  return (
    <Sticker className={className} viewBox="0 0 80 100">
      <path d="M8 6h44l22 22v66H8z" fill="#fff" {...edge} />
      <path d="M52 6v22h22z" fill="#c7d7f5" />
      <path d="M20 38h36M20 48h42M20 84h30" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
      <rect x="0" y="56" width="52" height="22" rx="5" fill="#e5484d" />
      <text x="26" y="72" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff">PDF</text>
    </Sticker>
  );
}

/** Giọt mực có mặt và chân */
export function InkSticker({ className }: { className?: string }) {
  return (
    <Sticker className={className} viewBox="0 0 80 100">
      <path d="M32 76l-4 18h-8M48 76l4 18h8" fill="none" stroke="#0f172a" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M40 6C58 30 68 42 68 55a28 28 0 1 1-56 0C12 42 22 30 40 6z" fill="#1d4ea8" {...edge} />
      <circle cx="31" cy="54" r="7" fill="#fff" />
      <circle cx="50" cy="54" r="7" fill="#fff" />
      <circle cx="33" cy="55" r="3.5" fill="#0f172a" />
      <circle cx="48" cy="55" r="3.5" fill="#0f172a" />
      <path d="M34 68q6 5 12 0" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </Sticker>
  );
}

/** Tem tròn vàng có hai dòng chữ */
export function BadgeSticker({ top, main, className }: { top: string; main: string; className?: string }) {
  return (
    <Sticker className={className} viewBox="0 0 120 90">
      <ellipse cx="60" cy="45" rx="55" ry="40" fill="#ffc928" {...edge} />
      <text x="60" y="36" textAnchor="middle" fontSize="13" fontWeight="800" fill="#b4232a">{top}</text>
      <text x="60" y="62" textAnchor="middle" fontSize="23" fontWeight="900" fill="#b4232a">{main}</text>
    </Sticker>
  );
}
