import type { DailyStat } from "../dto";

const W = 720;
const H = 260;
const PAD = { top: 16, right: 16, bottom: 28, left: 32 };

export function RevenueChart({ data }: { data: DailyStat[] }) {
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / data.length;
  // Số đơn và doanh thu dùng hai thang riêng: trục trái là số đơn, đường doanh thu co theo giá trị lớn nhất
  const MAX = Math.max(10, Math.ceil((Math.max(...data.map((d) => Math.max(d.counter, d.remote))) * 1.25) / 5) * 5);
  const MAX_REV = Math.max(...data.map((d) => d.revenueMillion)) * 1.15 || 1;
  const y = (v: number) => PAD.top + innerH - (v / MAX) * innerH;
  const yRev = (v: number) => PAD.top + innerH - (v / MAX_REV) * innerH;
  const cx = (i: number) => PAD.left + slot * i + slot / 2;
  const barW = Math.min(26, slot / 3);
  const line = data
    .map((d, i) => `${i ? "L" : "M"}${cx(i)},${yRev(d.revenueMillion)}`)
    .join(" ");

  const totalOrders = data.reduce((s, d) => s + d.counter + d.remote, 0);
  const totalRemote = data.reduce((s, d) => s + d.remote, 0);
  const avgRevenue =
    data.reduce((s, d) => s + d.revenueMillion, 0) / data.length;

  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/8">
      <h2 className="text-lg font-semibold">
        Số đơn và doanh thu 7 ngày
      </h2>
      <p className="text-sm text-muted-foreground">
        Cột: số đơn tại quầy và đặt từ xa. Đường: doanh thu.
      </p>
      <ul className="mt-3 flex flex-wrap gap-4 text-sm">
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-[3px] bg-primary" />
          Tại quầy
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-[3px] bg-sky-400" />
          Đặt từ xa
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-emerald-700" />
          Doanh thu (tr.đ)
        </li>
      </ul>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Biểu đồ cột số đơn tại quầy và đặt từ xa, đường doanh thu theo ngày"
        className="mt-2 h-auto w-full"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(MAX * f)).map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(t)}
              y2={y(t)}
              className="stroke-border"
              strokeDasharray={t ? "3 4" : undefined}
            />
            <text
              x={PAD.left - 8}
              y={y(t) + 4}
              textAnchor="end"
              className="fill-muted-foreground text-[11px]"
            >
              {t}
            </text>
          </g>
        ))}
        {data.map((d, i) => (
          <g key={d.label}>
            <rect
              x={cx(i) - barW - 1}
              y={y(d.counter)}
              width={barW}
              height={y(0) - y(d.counter)}
              rx={2}
              className="fill-primary"
            >
              <title>{`${d.label} – Tại quầy: ${d.counter} đơn`}</title>
            </rect>
            <rect
              x={cx(i) + 1}
              y={y(d.remote)}
              width={barW}
              height={y(0) - y(d.remote)}
              rx={2}
              className="fill-sky-400"
            >
              <title>{`${d.label} – Đặt từ xa: ${d.remote} đơn`}</title>
            </rect>
            <text
              x={cx(i)}
              y={H - 8}
              textAnchor="middle"
              className={`text-[11px] ${i === data.length - 1 ? "fill-foreground font-semibold" : "fill-muted-foreground"}`}
            >
              {d.label}
            </text>
          </g>
        ))}
        <path d={line} fill="none" className="stroke-emerald-700" strokeWidth={2} />
        {data.map((d, i) => (
          <circle
            key={d.label}
            cx={cx(i)}
            cy={yRev(d.revenueMillion)}
            r={4}
            className="fill-card stroke-emerald-700"
            strokeWidth={2}
          >
            <title>{`${d.label} – Doanh thu: ${(d.revenueMillion * 1_000_000).toLocaleString("vi-VN")}đ`}</title>
          </circle>
        ))}
      </svg>

      <dl className="mt-3 grid gap-4 rounded-lg bg-primary/5 p-4 sm:grid-cols-3">
        <div>
          <dt className="text-xs tracking-wider text-muted-foreground uppercase">
            Tổng đơn 7 ngày
          </dt>
          <dd className="mt-1 text-lg font-semibold">{totalOrders} đơn</dd>
        </div>
        <div>
          <dt className="text-xs tracking-wider text-muted-foreground uppercase">
            Tỷ lệ đặt từ xa
          </dt>
          <dd className="mt-1 text-lg font-semibold text-sky-700">
            {((totalRemote / totalOrders) * 100).toLocaleString("vi-VN", {
              maximumFractionDigits: 1,
            })}
            % ({totalRemote} đơn)
          </dd>
        </div>
        <div>
          <dt className="text-xs tracking-wider text-muted-foreground uppercase">
            Doanh thu TB/ngày
          </dt>
          <dd className="mt-1 text-lg font-semibold text-emerald-700">
            {(avgRevenue * 1_000_000).toLocaleString("vi-VN", {
              maximumFractionDigits: 0,
            })}
            đ
          </dd>
        </div>
      </dl>
    </section>
  );
}
