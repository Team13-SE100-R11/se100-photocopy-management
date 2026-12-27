import { Check, FileText, Printer, type LucideIcon } from "lucide-react";

/** Hình trang trí nhiều lớp ở đầu trang: vòng tròn đồng tâm, thẻ màu và các nhãn nổi */
export function HeroArt({ icon: Icon = Printer, card }: { icon?: LucideIcon; card?: { value: string; text: string } }) {
  return (
    <div aria-hidden className="relative mx-auto hidden h-64 w-80 shrink-0 md:block">
      <span className="absolute inset-y-[-12%] left-1/2 aspect-square -translate-x-1/2 rounded-full border border-primary/10" />
      <span className="absolute inset-y-[4%] left-1/2 aspect-square -translate-x-1/2 rounded-full border border-brand-accent/40" />
      <span className="absolute top-1/2 left-1/2 size-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-accent/25 blur-3xl" />

      <div className="absolute top-6 right-0 h-32 w-52 rotate-3 rounded-3xl bg-gradient-to-br from-orange-300 to-brand-accent p-4 text-slate-950 shadow-xl">
        <Icon className="size-7" />
        <span className="mt-8 block h-2 w-32 rounded-full bg-slate-950/25" />
        <span className="mt-2 block h-2 w-20 rounded-full bg-slate-950/15" />
      </div>
      <div className="absolute bottom-4 left-0 h-36 w-56 -rotate-3 rounded-3xl bg-gradient-to-br from-sky-700 to-primary p-4 text-white shadow-2xl">
        <p className="flex items-center justify-between text-xs font-semibold">PrintFlow<FileText className="size-4" /></p>
        <p className="mt-6 font-mono text-lg tracking-widest">{card?.value ?? "A4 · A3"}</p>
        <p className="mt-1 line-clamp-2 text-[11px] text-white/80">{card?.text ?? "In, photocopy, đóng cuốn"}</p>
      </div>

      <div className="absolute top-0 left-4 flex h-16 w-28 items-end gap-1.5 rounded-2xl bg-card p-3 shadow-lg">
        {[45, 70, 55, 90, 65, 80].map((h, i) => (
          <span key={i} className={i % 2 ? "w-2 rounded-full bg-brand-accent" : "w-2 rounded-full bg-primary"} style={{ height: `${h}%` }} />
        ))}
      </div>
      <span className="absolute right-2 bottom-8 grid size-12 place-items-center rounded-full bg-brand-accent text-slate-950 shadow-lg"><Check className="size-5" /></span>
    </div>
  );
}
