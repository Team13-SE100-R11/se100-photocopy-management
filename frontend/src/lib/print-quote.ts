export interface PrintableQuote {
  title: string;
  code: string;
  customer?: string;
  lines: { title: string; detail?: string; amount: string }[];
  summary: [label: string, value: string][];
  total: { label: string; value: string };
  footer?: string;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function render(q: PrintableQuote) {
  const lines = q.lines
    .map(
      (l) =>
        `<tr><td><b>${esc(l.title)}</b>${l.detail ? `<br><small>${esc(l.detail)}</small>` : ""}</td><td class="r">${esc(l.amount)}</td></tr>`,
    )
    .join("");
  const summary = q.summary
    .map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${esc(v)}</td></tr>`)
    .join("");
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(q.title)} ${esc(q.code)}</title>
<style>
 body{font-family:system-ui,Arial,sans-serif;color:#111;margin:32px auto;max-width:720px;font-size:14px}
 h1{font-size:22px;margin:0}.meta{color:#555;margin:4px 0 20px}
 table{width:100%;border-collapse:collapse;margin-bottom:16px}
 td{padding:8px 6px;border-bottom:1px solid #ddd;vertical-align:top}.r{text-align:right;white-space:nowrap}
 small{color:#666}.total td{font-size:18px;font-weight:700;border-bottom:0;border-top:2px solid #111}
 .foot{color:#666;font-size:12px;margin-top:24px}
 @media print{body{margin:0}}
</style></head><body>
<h1>${esc(q.title)}</h1>
<p class="meta">Mã: ${esc(q.code)}${q.customer ? ` • Khách hàng: ${esc(q.customer)}` : ""} • Ngày lập: ${new Date().toLocaleDateString("vi-VN")}</p>
<table>${lines}</table>
<table>${summary}<tr class="total"><td>${esc(q.total.label)}</td><td class="r">${esc(q.total.value)}</td></tr></table>
${q.footer ? `<p class="foot">${esc(q.footer)}</p>` : ""}
<script>window.onload=function(){window.print()}</script>
</body></html>`;
}

/** Mở bản báo giá ở tab mới và gọi hộp thoại in (chọn "Lưu thành PDF"). Trả về false nếu trình duyệt chặn cửa sổ mới. */
export function openPrintableQuote(q: PrintableQuote): boolean {
  const url = URL.createObjectURL(new Blob([render(q)], { type: "text/html;charset=utf-8" }));
  const win = window.open(url, "_blank");
  // Giữ URL đủ lâu để tab mới tải xong
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return !!win;
}
