import type { ReportScope } from "../dto/report";
import type { ReportData } from "./report-service";

interface Sheet {
  name: string;
  head: string[];
  rows: (string | number)[][];
}

/** Các bảng của báo cáo, dùng chung cho Excel và PDF để hai tệp luôn cùng số liệu */
export function reportSheets(r: ReportData, unit: "Ngày" | "Tháng", scope: ReportScope): Sheet[] {
  const t = r.totals;
  const revenue: Sheet = {
      name: "Doanh thu",
      head: [unit, "Đơn tại quầy", "Đơn online", "Tiền mặt (đ)", "Chuyển khoản (đ)", "Hoàn tiền (đ)", "Doanh thu thuần (đ)"],
      rows: [
        ...r.rows.map((x) => [x.label, x.counter, x.remote, x.cash, x.transfer, x.refund, x.net]),
        ["Tổng", t.counter, t.remote, t.cash, t.transfer, t.refund, t.net],
      ],
  };
  const orders: Sheet = {
    name: "Số đơn",
    head: [unit, "Đơn tại quầy", "Đơn online", "Tổng số đơn"],
    rows: [...r.rows.map((x) => [x.label, x.counter, x.remote, x.counter + x.remote]), ["Tổng", t.counter, t.remote, t.orders]],
  };
  return [
    scope.revenue ? revenue : orders,
    { name: "Giờ cao điểm", head: ["Khung giờ", "Số đơn"], rows: r.hours.map((h) => [`${h.hour}:00 – ${h.hour + 1}:00`, h.orders]) },
    ...(scope.printers ? [{ name: "Máy in", head: ["Máy", "Số trang", "Phút chạy", "Công suất (%)", "Sự cố"], rows: r.printers.map((p) => [p.name, p.pages, p.busyMinutes, p.usagePct, p.incidents]) }] : []),
    ...(scope.materials ? [{ name: "Vật tư", head: ["Vật tư", "Đơn vị", "Đã dùng", "Hỏng", "Tỷ lệ hỏng (%)"], rows: r.materials.map((m) => [m.name, m.unit, m.used, m.damaged, m.damagedPct]) }] : []),
  ];
}

export async function exportExcel(sheets: Sheet[], fileName: string) {
  // Chỉ tải thư viện khi bấm xuất
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  await writeXlsxFile(
    sheets.map((s) => ({
      sheet: s.name,
      columns: s.head.map((h, i) => ({ width: i === 0 ? 30 : Math.max(14, h.length + 2) })),
      stickyRowsCount: 1,
      data: [
        s.head.map((h) => ({ value: h, fontWeight: "bold" as const })),
        ...s.rows.map((r) =>
          r.map((v) => (typeof v === "number" ? { value: v, type: Number, format: Number.isInteger(v) ? "#,##0" : "0.0" } : { value: v, type: String })),
        ),
      ],
    })),
  ).toFile(fileName);
}

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Mở bản in ở tab mới, người dùng chọn "Lưu thành PDF". Trả về false nếu trình duyệt chặn cửa sổ. */
export function exportPdf(sheets: Sheet[], title: string): boolean {
  const cell = (v: string | number, tag: string) =>
    `<${tag}${typeof v === "number" ? ' class="r"' : ""}>${esc(typeof v === "number" ? v.toLocaleString("vi-VN") : v)}</${tag}>`;
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font-family:system-ui,Arial,sans-serif;color:#111;margin:24px;font-size:12px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 6px}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:5px 7px;text-align:left}th{background:#eee}.r{text-align:right}
thead{display:table-header-group}tr{break-inside:avoid}@media print{body{margin:0}}</style></head><body>
<h1>${esc(title)}</h1><p>Tiệm photocopy PrintFlow – Chi nhánh Trung tâm</p>
${sheets.map((s) => `<h2>${esc(s.name)}</h2><table><thead><tr>${s.head.map((h) => cell(h, "th")).join("")}</tr></thead><tbody>${s.rows.map((r) => `<tr>${r.map((v) => cell(v, "td")).join("")}</tr>`).join("")}</tbody></table>`).join("")}
<script>window.onload=function(){window.print()}</script></body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const win = window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return !!win;
}
