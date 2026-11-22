import { ArrowRight, ClipboardList, Printer, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";

const areas: { href: string; title: string; desc: string; icon: LucideIcon; tone: string }[] = [
  {
    href: "/order",
    title: "Khách hàng",
    desc: "Đặt in và tra cứu đơn.",
    icon: Users,
    tone: "from-sky-500 to-blue-600",
  },
  {
    href: "/staff",
    title: "Nhân viên",
    desc: "Nhận đơn, in, thu tiền, giao đơn.",
    icon: ClipboardList,
    tone: "from-violet-500 to-fuchsia-600",
  },
  {
    href: "/admin",
    title: "Chủ tiệm",
    desc: "Bảng giá, tài khoản, kho, báo cáo.",
    icon: ShieldCheck,
    tone: "from-emerald-500 to-teal-600",
  },
];

// Trang tĩnh: chưa có backend nên chưa cần đăng nhập, chọn khu vực để xem giao diện.
export default function Home() {
  return (
    <main className="relative mx-auto flex min-h-screen max-w-5xl flex-col justify-center gap-10 px-4 py-12 sm:px-6">
      <div className="text-center">
        <div className="inline-flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-linear-to-br from-primary to-violet-500 text-primary-foreground shadow-lg shadow-primary/30">
            <Printer className="size-7" />
          </span>
          <span className="bg-linear-to-r from-primary to-violet-500 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent">PrintFlow</span>
        </div>
        <h1 className="mt-6 text-2xl font-bold tracking-tight sm:text-3xl">Phần mềm quản lý tiệm photocopy và in ấn</h1>
        <p className="mt-2 text-sm text-muted-foreground">Bản demo, dữ liệu mẫu. Bạn đăng nhập với vai trò nào?</p>
      </div>
      <ul className="grid gap-5 sm:grid-cols-3">
        {areas.map((a) => (
          <li key={a.href}>
            <Link
              href={a.href}
              className="group relative flex h-full flex-col gap-3 overflow-hidden rounded-2xl bg-card p-6 shadow-sm ring-1 ring-foreground/8 transition-all hover:-translate-y-1.5 hover:shadow-2xl hover:shadow-primary/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className={`absolute inset-x-0 top-0 h-1 bg-linear-to-r ${a.tone}`} />
              <span className={`grid size-14 place-items-center rounded-2xl bg-linear-to-br ${a.tone} text-white shadow-lg transition-transform group-hover:scale-110 group-hover:-rotate-6`}>
                <a.icon className="size-7" />
              </span>
              <span className="text-xl font-bold">{a.title}</span>
              <span className="text-sm text-muted-foreground">{a.desc}</span>
              <span className="mt-auto inline-flex items-center gap-1 pt-2 text-sm font-semibold text-primary">
                Vào <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
