import type { SettlementRow } from "../dto";

// Dữ liệu mẫu cho BM8/BM9 – thay bằng repository khi nối Supabase.
export const initialSettlements: SettlementRow[] = [
  {
    code: "DH-250523-014",
    customer: "Công ty TNHH Tư Vấn Thiết Kế Kiến Trúc Á Châu",
    total: 1_240_000,
    paid: 500_000,
    channel: "pickup",
    handover: "pending",
    note: "Đã cọc 500.000đ",
    detail: {
      contact: "0909 123 456 (Anh Vũ - Giám đốc DA)",
      taxCode: "0314892812",
      pointsUsed: 0,
      items: [
        { title: "In bản vẽ kỹ thuật A1", detail: "24 trang x 10 bản | In màu giấy Ford 80gsm", amount: 600_000 },
        { title: "In Catalogue giới thiệu dự án A4", detail: "48 trang x 10 bản | Couche 150gsm, cán màng mờ", amount: 627_778 },
        { title: "Gia công: Đóng gáy xoắn", detail: "10 cuốn × 15.000đ", amount: 150_000 },
      ],
    },
  },
  { code: "DH-250524-081", customer: "Công ty CP Minh Long", total: 1_850_000, paid: 1_850_000, channel: "pickup", handover: "pending", note: "Đã đóng gói tại quầy B" },
  { code: "DH-250524-082", customer: "Công ty Sự kiện TechDay", total: 2_400_000, paid: 1_200_000, channel: "pickup", handover: "pending", note: "Chờ khách đến nhận tại quầy" },
  { code: "DH-250524-085", customer: "Nhà hàng Hải sản Biển Đông", total: 780_000, paid: 0, channel: "pickup", handover: "pending" },
  { code: "DH-250524-086", customer: "Ban tổ chức Hội nghị VIP", total: 1_560_000, paid: 0, channel: "pickup", handover: "pending" },
  { code: "DH-250524-090", customer: "Trần Hoàng Nam", total: 3_750_000, paid: 3_750_000, channel: "pickup", handover: "pending", note: "Khách hẹn nhận lúc 16:30" },
  { code: "DH-250524-079", customer: "Văn phòng Luật An Bình", total: 620_000, paid: 620_000, channel: "pickup", handover: "done" },
];
