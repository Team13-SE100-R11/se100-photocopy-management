// Dữ liệu mẫu cho trang theo dõi đơn của khách – thay bằng repository khi nối Supabase.
import { normalizeVietnamesePhone } from "@/lib/phone";

/** Các chặng của đơn, rút gọn từ chuỗi trạng thái đơn trong báo cáo */
export const trackingSteps = [
  "Chờ kiểm tra",
  "Chờ thanh toán",
  "Chờ in",
  "Đang in",
  "Hoàn thành",
  "Đã giao",
] as const;

export type DepositState = "unpaid" | "reported" | "confirmed";

/** Một tài liệu trong đơn với cấu hình in riêng (bảng print_files + print_configs) */
export interface OrderItem {
  /** Mã tệp trong database, dùng để mở tệp */
  fileId?: string;
  name: string;
  pages: number;
  /** Khoảng trang cần in; bỏ trống là in cả tệp */
  range?: string;
  copies: number;
  size: string;
  color: boolean;
  /** Ví dụ "A4 • Giấy thường 70gsm • Trắng đen • 2 mặt" */
  spec: string;
  finishing: string[];
  amount?: number;
  /** Số trang do khách khai, hệ thống không tự đếm được */
  pagesDeclared?: boolean;
  /** Tên tài liệu trùng trong danh mục hạn chế sao chép */
  restricted?: string;
}

/** review: chờ nhân viên kiểm tra bản quyền; chỉ "allowed" mới được in */
export type CopyrightState = "review" | "allowed" | "rejected";

export interface TrackedOrder {
  id?: string;
  code: string;
  /** Tài khoản khách sở hữu đơn: mỗi khách chỉ tra cứu được đơn của mình */
  ownerId: string;
  noShowCount?: number;
  /** Trạng thái thực tế trong print_orders (khi nối Supabase) */
  dbStatus?: "pending" | "quoted" | "confirmed" | "queued" | "printing" | "completed" | "delivered" | "cancelled";
  /** Phiên bản khóa lạc quan (khi nối Supabase) */
  version?: number;
  /** Cờ tạm dừng đơn hàng (#69) */
  isPaused?: boolean;
  pauseReason?: string;
  cancelReason?: string;
  /** Nguồn đơn: tại quầy hoặc online (mặc định online) */
  source?: "counter" | "remote";
  /** Số điện thoại đặt đơn, dùng để tra cứu cùng mã đơn */
  phone?: string;
  title: string;
  /** Chỉ số bước hiện tại trong trackingSteps */
  step: number;
  eta: string;
  /** Mốc giờ hẹn lấy chuẩn ISO 8601 (+07:00), ánh xạ cột print_orders.due_at (#173) */
  dueAt?: string;
  /** Lựa chọn ngày và giờ hẹn lấy */
  /** Ngày hẹn lấy, YYYY-MM-DD */
  pickupDate?: string;
  pickupTime?: string;
  receive: string;
  /** Số tiền đặt cọc và tình trạng chuyển khoản */
  /** Tổng tiền đơn */
  total?: number;
  deposit?: number;
  /** Tổng tiền đã thu, gồm cả tiền cọc đã xác nhận */
  amountPaid?: number;
  depositState?: DepositState;
  readyAt?: string;
  deliveredAt?: string;
  abandonedAt?: string;
  reprint?: boolean;
  reprintReason?: string;
  sourceClaimId?: string;
  /** Thời điểm bắt đầu từng giai đoạn, định dạng "dd/MM HH:mm"; phần tử i ứng với trackingSteps[i], dài step + 1 */
  times?: string[];
  /** Thời điểm khách báo chuyển khoản đặt cọc */
  depositAt?: string;
  /** Mã giao dịch ngân hàng của khoản cọc */
  depositTxn?: string;
  /** Thông tin cho hàng đợi của nhân viên (đơn khách đặt online) */
  customer?: string;
  quantityLabel?: string;
  paperLabel?: string;
  finishing?: string[];
  items?: OrderItem[];
  /** Thời điểm khách cam kết bản quyền */
  copyrightAgreedAt?: string;
  copyright?: CopyrightState;
  copyrightNote?: string;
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

const PHONE = "0912 345 678";

export const trackedOrders: TrackedOrder[] = [
  { code: "DH-250523-014", ownerId: "u-customer", phone: PHONE, title: "Tài liệu ôn thi Giải tích 2 (2 bản)", step: 3, eta: "Hôm nay 15:00", receive: POINT, times: ["23/05 16:20", "23/05 16:30", "23/05 16:55", "24/05 10:10"], depositAt: "23/05 16:42" },
  { code: "DH-250520-009", ownerId: "u-customer", phone: PHONE, title: "Giáo trình Cấu trúc dữ liệu (đóng lò xo)", step: 5, eta: "Đã hoàn tất", receive: POINT, times: ["20/05 09:05", "20/05 09:20", "20/05 09:50", "20/05 14:00", "21/05 15:45", "21/05 16:30"], depositAt: "20/05 09:30" },
  { code: "DH-250524-012", ownerId: "u-customer", phone: PHONE, title: "Đề cương ôn tập cho lớp (50 bản)", step: 0, eta: "Ngày mai 10:00", receive: POINT, deposit: 150_000, depositState: "unpaid", times: ["24/05 09:40"] },
  { code: "DH-250524-008", ownerId: "u-customer", phone: PHONE, title: "Báo cáo đồ án in màu (2 cuốn)", step: 1, eta: "Thứ Sáu 17:00", receive: POINT, times: ["24/05 08:15", "24/05 09:30"], depositAt: "24/05 09:50" },
  { code: "DH-250522-011", ownerId: "u-customer", phone: PHONE, title: "Slide bài giảng OOP (in 2 mặt)", step: 3, eta: "Hôm nay 17:30", receive: POINT, times: ["22/05 13:00", "22/05 13:20", "22/05 13:50", "24/05 09:00"], depositAt: "22/05 13:35" },
  { code: "DH-250522-006", ownerId: "u-customer", phone: PHONE, title: "Bản vẽ đồ án A3 (12 tờ)", step: 4, eta: "Sẵn sàng nhận từ 14:00", receive: POINT, readyAt: "2025-05-24T11:30:00+07:00", times: ["22/05 10:00", "22/05 10:15", "22/05 10:50", "23/05 10:40", "24/05 11:30"], depositAt: "22/05 10:30" },
  { code: "DH-250515-003", ownerId: "u-customer", phone: PHONE, title: "Luận văn tốt nghiệp (3 cuốn, gáy keo)", step: 5, eta: "Đã hoàn tất", receive: POINT, times: ["15/05 08:30", "15/05 08:45", "15/05 09:20", "16/05 09:00", "16/05 14:20", "16/05 16:05"], depositAt: "15/05 09:00" },
  // Khách vãng lai (không có tài khoản): tra cứu bằng mã đơn và số điện thoại. Đơn nhỏ không cần đặt cọc.
  { code: "DH-250524-015", ownerId: "guest", phone: "0977 888 999", title: "Hồ sơ xin việc (3 bộ)", step: 2, eta: "Hôm nay 16:00", receive: POINT, times: ["24/05 10:05", "24/05 10:20", "24/05 10:25"] },
];

/** Khách hẹn lấy xa nhất bao nhiêu ngày kể từ hôm nay */
export const PICKUP_MAX_DAYS = 30;

const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAfter = (now: Date, days: number) => dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));

/** Ngày hẹn lấy dạng YYYY-MM-DD; ngày khách chọn mà trống hoặc ngoài khoảng cho phép thì lấy ngày mai. */
export function resolvePickupDate(slot: "today" | "later", picked: string | null, now = new Date()) {
  const min = daysAfter(now, 1);
  const max = daysAfter(now, PICKUP_MAX_DAYS);
  if (slot === "today") return { date: daysAfter(now, 0), min, max };
  const valid = picked !== null && /^\d{4}-\d{2}-\d{2}$/.test(picked) && picked >= min && picked <= max;
  return { date: valid ? picked : min, min, max };
}

/** Chuỗi hiển thị giờ hẹn lấy hàng (#173) */
export function formatPickupEta(date: string, time: string, now = new Date()): string {
  if (date === daysAfter(now, 0)) return `Hôm nay lúc ${time}`;
  if (date === daysAfter(now, 1)) return `Ngày mai lúc ${time}`;
  const [, month, day] = date.split("-");
  return `Ngày ${day}/${month} lúc ${time}`;
}

/** Sinh mốc thời gian ISO 8601 theo giờ Việt Nam (+07:00) cho print_orders.due_at (#173) */
export function buildPickupDueAt(date: string, time: string): string {
  const [hh = "16", mm = "00"] = time.split(":");
  return `${date}T${hh.padStart(2, "0")}:${mm.padStart(2, "0")}:00+07:00`;
}

/** Đưa số điện thoại về một dạng để so sánh: +84, 84 và 0 là một */
export const normalizePhone = (s: string) => normalizeVietnamesePhone(s) ?? s.replace(/\D/g, "");

export const normalizeOrderCode = (s: string) => s.trim().toUpperCase().replace(/^#/, "").replace(/\s+/g, "");
