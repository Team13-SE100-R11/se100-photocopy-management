import type { AccountCustomer } from "../dto";

// Dữ liệu mẫu cho BM7 – thay bằng repository khi nối Supabase.
export const initialCustomers: AccountCustomer[] = [
  {
    id: "c1", name: "Công ty Kiến trúc Á Châu", contact: "Anh Vũ - Giám đốc DA", phone: "0909 123 456",
    email: "thietke@achau-arch.vn", taxCode: "0314892812", points: 2_480, noShowCount: 0,
    orders: [
      { code: "DH-250523-014", title: "Bản vẽ A1 & Catalogue dự án", date: "24/05/2025", total: 1_240_000, status: "printing" },
      { code: "DH-250524-417", title: "Hồ sơ thiết kế cơ sở (6 bộ)", date: "12/05/2025", total: 2_180_000, status: "done" },
      { code: "DH-250524-233", title: "Bản vẽ thi công A0 (20 tờ)", date: "28/04/2025", total: 3_460_000, status: "done" },
    ],
  },
  {
    id: "c2", name: "Nguyễn Thị Lan Anh", phone: "0912 345 678", email: "lananh.nguyen@gmail.com",
    points: 640, noShowCount: 0,
    orders: [
      { code: "DH-250524-581", title: "Luận văn Thạc sĩ (3 cuốn, bìa cứng)", date: "24/05/2025", total: 485_000, status: "pending" },
      { code: "DH-250524-102", title: "Tài liệu hội thảo (30 bộ)", date: "15/04/2025", total: 690_000, status: "done" },
    ],
  },
  {
    id: "c3", name: "Văn phòng Luật An Bình", contact: "Chị Hạnh - Hành chính", phone: "0987 654 321",
    email: "contact@anbinh-law.vn", taxCode: "0312456789", points: 120, noShowCount: 2,
    orders: [
      { code: "DH-250524-579", title: "Hợp đồng & Hồ sơ thầu (12 bộ)", date: "24/05/2025", total: 620_000, status: "done" },
      { code: "DH-250524-388", title: "Bộ hồ sơ tố tụng (8 bộ)", date: "08/05/2025", total: 1_200_000, status: "done" },
    ],
  },
  {
    id: "c4", name: "Trần Hoàng Nam", phone: "0933 222 111", email: "nam.tran@outlook.com",
    points: 815, noShowCount: 0,
    orders: [
      { code: "DH-250520-009", title: "Catalogue sản phẩm A4 (150 cuốn)", date: "24/05/2025", total: 3_750_000, status: "done" },
    ],
  },
  {
    id: "c5", name: "Nhà hàng Hải sản Biển Đông", contact: "Chị Mai - Quản lý", phone: "0977 888 000",
    email: "bienDong@gmail.com", points: 35, noShowCount: 0,
    orders: [
      { code: "DH-250524-085", title: "Menu nhà hàng (ép plastic, gáy lò xo)", date: "23/05/2025", total: 780_000, status: "printing" },
    ],
  },
  {
    id: "c6", name: "Công ty CP Minh Long", phone: "0908 777 555", email: "ketoan@minhlong.vn",
    taxCode: "0309988776", points: 3_960, noShowCount: 1,
    orders: [
      { code: "DH-250524-081", title: "Bộ tài liệu đào tạo nội bộ Quý 2", date: "22/05/2025", total: 1_850_000, status: "done" },
      { code: "DH-250524-870", title: "Sổ tay nhân viên (200 cuốn)", date: "02/05/2025", total: 9_600_000, status: "done" },
    ],
  },
];
