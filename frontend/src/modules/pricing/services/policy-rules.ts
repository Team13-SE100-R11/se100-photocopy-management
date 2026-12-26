/** Danh sách quy tắc chính sách và kiểm tra giá trị; dùng chung cho giao diện và server action. */

export interface Rule {
  key: string;
  label: string;
  unit: string;
  hint?: string;
}

export const policyGroups: { title: string; rules: Rule[] }[] = [
  {
    title: "Đặt cọc và thanh toán",
    rules: [
      { key: "depositThreshold", label: "Đơn trên mức này phải đặt cọc", unit: "đ" },
      { key: "depositPct", label: "Tỷ lệ đặt cọc", unit: "%" },
      { key: "noShowPrepay", label: "Số lần bỏ đơn phải trả trước 100%", unit: "lần" },
      { key: "quoteHold", label: "Thời gian giữ báo giá", unit: "phút" },
      { key: "qrValid", label: "Hiệu lực mã VietQR", unit: "phút" },
      { key: "qrRegen", label: "Số lần tạo lại mã VietQR tối đa", unit: "lần" },
      { key: "autoCancel", label: "Tự hủy đơn chưa xác nhận hoặc chưa cọc sau", unit: "giờ" },
    ],
  },
  {
    title: "Hủy đơn và hoàn tiền",
    rules: [
      { key: "unprintedCancelFee", label: "Phí hủy đơn chưa in", unit: "đ" },
      { key: "staffRefundLimit", label: "Nhân viên được duyệt hoàn tiền đến", unit: "đ", hint: "Trên mức này phải chuyển Admin duyệt." },
    ],
  },
  {
    title: "Lưu giữ thành phẩm",
    rules: [
      { key: "storageDays", label: "Giữ thành phẩm tại quầy", unit: "ngày" },
      { key: "reminder1", label: "Nhắc khách lần 1 sau", unit: "ngày" },
      { key: "reminder2", label: "Nhắc khách lần 2 sau", unit: "ngày" },
    ],
  },
  {
    title: "Khiếu nại in sai",
    rules: [
      { key: "complaintWindow", label: "Tiếp nhận khiếu nại trong", unit: "giờ", hint: "Tính từ khi khách nhận hàng. Quá hạn chỉ Admin được nhận xử lý." },
      { key: "complaintReply", label: "Phản hồi khách trong", unit: "ngày làm việc" },
    ],
  },
  {
    title: "Bản quyền",
    rules: [{ key: "copyrightRatio", label: "Tỷ lệ sao chép tối đa của sách, giáo trình đã xuất bản", unit: "%", hint: "Giá trị cửa hàng tự thiết lập; vượt ngưỡng phải có giấy phép của chủ sở hữu." }],
  },
];

export type PolicyValues = Record<string, number>;

export const defaultPolicyValues: PolicyValues = {
  depositThreshold: 200_000,
  depositPct: 50,
  noShowPrepay: 2,
  quoteHold: 30,
  qrValid: 10,
  qrRegen: 3,
  autoCancel: 24,
  unprintedCancelFee: 0,
  staffRefundLimit: 50_000,
  storageDays: 7,
  reminder1: 1,
  reminder2: 3,
  complaintWindow: 48,
  complaintReply: 1,
  copyrightRatio: 10,
};

export type PolicyValueType = "money" | "percent" | "int" | "hours" | "days" | "minutes";

const TYPE_BY_UNIT: Record<string, PolicyValueType> = {
  "đ": "money",
  "%": "percent",
  "lần": "int",
  "phút": "minutes",
  "giờ": "hours",
  "ngày": "days",
  "ngày làm việc": "days",
};

export const policyRuleList = policyGroups.flatMap((g) => g.rules).map((r) => ({
  key: r.key,
  unit: r.unit,
  description: r.label,
  valueType: TYPE_BY_UNIT[r.unit],
}));

/** Trả về danh sách lỗi (rỗng nếu hợp lệ). */
export function validatePolicyValues(v: PolicyValues): string[] {
  const list: string[] = [];
  if (policyRuleList.some((r) => !Number.isFinite(v[r.key]) || v[r.key] < 0)) list.push("Các giá trị không được âm hoặc để trống.");
  if (v.depositPct > 100 || v.copyrightRatio > 100) list.push("Tỷ lệ phần trăm không được vượt 100.");
  if (v.reminder2 <= v.reminder1) list.push("Lần nhắc thứ 2 phải sau lần nhắc thứ 1.");
  if (v.reminder2 > v.storageDays) list.push("Lần nhắc khách không được sau thời hạn giữ thành phẩm.");
  return list;
}

const vnDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" });

/** Ngày (yyyy-MM-dd) theo giờ Việt Nam của một mốc thời gian ISO */
export const dayOf = (iso: string) => vnDay.format(new Date(iso));
