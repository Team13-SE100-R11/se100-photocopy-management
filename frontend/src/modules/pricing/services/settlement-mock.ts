import type { SettlementRow } from "../dto";

// Dữ liệu mẫu cho BM8/BM9 – thay bằng repository khi nối Supabase.
export const initialSettlements: SettlementRow[] = [
  {
    code: "DH-250523-014",
    customer: "Trần Thị Mai",
    total: 46_000,
    paid: 0,
    channel: "pickup",
    handover: "pending",
    note: "Trả khi nhận",
    detail: {
      contact: "0912 345 678",
      taxCode: "",
      pointsUsed: 0,
      items: [
        { title: "Tài liệu ôn thi Giải tích 2", detail: "60 trang × 2 bản | A4 đen trắng 2 mặt", amount: 36_000 },
        { title: "Đóng gáy lò xo", detail: "1 cuốn × 10.000đ", amount: 10_000 },
      ],
    },
  },
  { code: "DH-250524-081", customer: "Lê Quốc Bảo", total: 92_000, paid: 92_000, channel: "pickup", handover: "pending", note: "Đã đóng gói tại quầy" },
  { code: "DH-250524-082", customer: "Phạm Gia Hân", total: 135_000, paid: 0, channel: "pickup", handover: "pending", note: "Chờ khách đến nhận" },
  { code: "DH-250524-085", customer: "Nguyễn Đức Huy", total: 186_000, paid: 0, channel: "pickup", handover: "pending" },
  { code: "DH-250524-086", customer: "CLB Tin học", total: 60_000, paid: 0, channel: "pickup", handover: "pending" },
  { code: "DH-250524-012", customer: "Lớp KHMT2023", total: 300_000, paid: 150_000, channel: "pickup", handover: "pending", note: "Đã cọc 150.000đ" },
  { code: "DH-250524-079", customer: "Võ Minh Thư", total: 18_000, paid: 18_000, channel: "pickup", handover: "done" },
];
