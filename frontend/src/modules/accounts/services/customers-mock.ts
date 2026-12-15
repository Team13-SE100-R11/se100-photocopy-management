import type { AccountCustomer } from "../dto";

// Dữ liệu mẫu cho BM7 – thay bằng repository khi nối Supabase.
export const initialCustomers: AccountCustomer[] = [
  {
    id: "c1", name: "Trần Thị Mai", phone: "0912 345 678", email: "mai.tran@gmail.com", points: 0, noShowCount: 0,
    orders: [
      { code: "DH-250523-014", title: "Tài liệu ôn thi Giải tích 2 (2 bản)", date: "23/05/2025", total: 46_000, status: "printing" },
      { code: "DH-250520-009", title: "Giáo trình Cấu trúc dữ liệu (đóng lò xo)", date: "20/05/2025", total: 46_000, status: "done" },
      { code: "DH-250515-003", title: "Luận văn tốt nghiệp (3 cuốn, gáy keo)", date: "15/05/2025", total: 186_000, status: "done" },
    ],
  },
  {
    id: "c2", name: "Lê Quốc Bảo", phone: "0905 112 233", email: "bao.lq@gmail.com", points: 0, noShowCount: 0,
    orders: [
      { code: "DH-250524-081", title: "Giáo trình Cấu trúc dữ liệu (2 cuốn)", date: "22/05/2025", total: 92_000, status: "done" },
    ],
  },
  {
    id: "c3", name: "Phạm Gia Hân", phone: "0938 445 566", email: "", points: 0, noShowCount: 2,
    orders: [
      { code: "DH-250524-082", title: "Báo cáo nghiên cứu khoa học (5 cuốn)", date: "22/05/2025", total: 135_000, status: "done" },
      { code: "DH-250510-044", title: "Slide thuyết trình (in màu)", date: "10/05/2025", total: 64_000, status: "done" },
    ],
  },
  {
    id: "c4", name: "Nguyễn Đức Huy", phone: "0933 222 111", email: "huy.nd@outlook.com", points: 0, noShowCount: 0,
    orders: [
      { code: "DH-250524-085", title: "Luận văn tốt nghiệp (3 cuốn)", date: "23/05/2025", total: 186_000, status: "printing" },
    ],
  },
  {
    id: "c5", name: "CLB Tin học", contact: "Bạn Khoa - Trưởng ban", phone: "0977 333 444", email: "clbtinhoc@gmail.com", points: 0, noShowCount: 0,
    orders: [
      { code: "DH-250524-086", title: "Danh thiếp câu lạc bộ (in màu)", date: "23/05/2025", total: 60_000, status: "printing" },
    ],
  },
  {
    id: "c6", name: "Lớp KHMT2023", contact: "Lớp trưởng Tuấn", phone: "0908 777 555", email: "", points: 0, noShowCount: 1,
    orders: [
      { code: "DH-250524-012", title: "Đề cương ôn tập cho lớp (50 bản)", date: "24/05/2025", total: 300_000, status: "pending" },
    ],
  },
];
