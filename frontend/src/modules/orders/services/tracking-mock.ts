// Dữ liệu mẫu cho trang theo dõi đơn của khách – thay bằng repository khi nối Supabase.
/** Các chặng của đơn, rút gọn từ chuỗi trạng thái đơn trong báo cáo (QĐ4) */
export const trackingSteps = [
  "Chờ kiểm tra",
  "Chờ thanh toán",
  "Chờ in",
  "Đang in",
  "Hoàn thành",
  "Đã giao",
] as const;

export type DepositState = "unpaid" | "reported" | "confirmed";

export interface TrackedOrder {
  code: string;
  /** Tài khoản khách sở hữu đơn: mỗi khách chỉ tra cứu được đơn của mình */
  ownerId: string;
  /** Số điện thoại đặt đơn, dùng để tra cứu cùng mã đơn */
  phone?: string;
  title: string;
  /** Chỉ số bước hiện tại trong trackingSteps */
  step: number;
  eta: string;
  receive: string;
  /** Số tiền đặt cọc và tình trạng chuyển khoản */
  deposit?: number;
  depositState?: DepositState;
  /** Thời điểm bắt đầu từng giai đoạn, định dạng "dd/MM HH:mm"; phần tử i ứng với trackingSteps[i], dài step + 1 */
  times?: string[];
  /** Thời điểm khách báo chuyển khoản đặt cọc */
  depositAt?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Dấu thời gian hiện tại theo định dạng của dữ liệu theo dõi */
export const nowStamp = (d = new Date()) =>
  `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Số phút giữa hai dấu thời gian "dd/MM HH:mm" (cùng năm); null nếu không đọc được */
export function minutesBetween(a: string, b: string): number | null {
  const parse = (v: string) => {
    const m = /^(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(v);
    return m ? new Date(2025, Number(m[2]) - 1, Number(m[1]), Number(m[3]), Number(m[4])).getTime() : null;
  };
  const x = parse(a);
  const y = parse(b);
  return x === null || y === null ? null : Math.round((y - x) / 60_000);
}

const POINT = "Nhận tại quầy Chi nhánh Trung tâm";

const PHONE = "0908 123 456";

export const trackedOrders: TrackedOrder[] = [
  { code: "DH-250523-014", ownerId: "u-customer", phone: PHONE, title: "Bản vẽ A1 (24 tờ, in màu)", step: 3, eta: "Hôm nay 15:00", receive: POINT, deposit: 500_000, depositState: "confirmed", times: ["23/05 16:20", "23/05 16:30", "23/05 16:55", "24/05 10:10"], depositAt: "23/05 16:42" },
  { code: "DH-250520-009", ownerId: "u-customer", phone: PHONE, title: "Catalogue sản phẩm A4 (150 cuốn)", step: 5, eta: "Đã hoàn tất", receive: POINT, deposit: 1_125_000, depositState: "confirmed", times: ["20/05 09:05", "20/05 09:20", "20/05 09:50", "20/05 14:00", "21/05 15:45", "21/05 16:30"], depositAt: "20/05 09:30" },
  { code: "DH-250524-012", ownerId: "u-customer", phone: PHONE, title: "Hồ sơ năng lực công ty (10 cuốn, đóng gáy keo)", step: 0, eta: "Ngày mai 10:00", receive: POINT, deposit: 800_000, depositState: "unpaid", times: ["24/05 09:40"] },
  { code: "DH-250524-008", ownerId: "u-customer", phone: PHONE, title: "Tờ rơi quảng cáo A5 (2.000 tờ, 2 mặt)", step: 1, eta: "Thứ Sáu 17:00", receive: POINT, deposit: 650_000, depositState: "reported", times: ["24/05 08:15", "24/05 09:30"], depositAt: "24/05 09:50" },
  { code: "DH-250522-011", ownerId: "u-customer", phone: PHONE, title: "Bộ hồ sơ thiết kế A3 (6 bộ, cán màng)", step: 3, eta: "Hôm nay 17:30", receive: POINT, deposit: 420_000, depositState: "confirmed", times: ["22/05 13:00", "22/05 13:20", "22/05 13:50", "24/05 09:00"], depositAt: "22/05 13:35" },
  { code: "DH-250522-006", ownerId: "u-customer", phone: PHONE, title: "Poster sự kiện A1 (8 tờ, giấy Couche 150gsm)", step: 4, eta: "Sẵn sàng nhận từ 14:00", receive: POINT, deposit: 360_000, depositState: "confirmed", times: ["22/05 10:00", "22/05 10:15", "22/05 10:50", "23/05 10:40", "24/05 11:30"], depositAt: "22/05 10:30" },
  { code: "DH-250515-003", ownerId: "u-customer", phone: PHONE, title: "Bản vẽ thi công A0 (5 bản)", step: 5, eta: "Đã hoàn tất", receive: POINT, deposit: 900_000, depositState: "confirmed", times: ["15/05 08:30", "15/05 08:45", "15/05 09:20", "16/05 09:00", "16/05 14:20", "16/05 16:05"], depositAt: "15/05 09:00" },
  // Khách vãng lai (không có tài khoản): tra cứu bằng mã đơn và số điện thoại. Đơn nhỏ không cần đặt cọc.
  { code: "DH-250524-015", ownerId: "guest", phone: "0912 345 678", title: "In ảnh thẻ & hồ sơ xin việc (A4, 20 bản)", step: 2, eta: "Hôm nay 16:00", receive: POINT, times: ["24/05 10:05", "24/05 10:20", "24/05 10:25"] },
];

/** Chỉ giữ chữ số để so sánh số điện thoại */
export const normalizePhone = (s: string) => s.replace(/\D/g, "");

export const normalizeOrderCode = (s: string) => s.trim().toUpperCase().replace(/^#/, "").replace(/\s+/g, "");
