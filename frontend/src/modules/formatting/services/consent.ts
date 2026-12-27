/** Câu chữ xin đồng ý trước khi gửi dàn ý cho dịch vụ AI. Đổi nội dung thì tăng `version`. */
export const AI_CONSENT = {
  version: 1,
  title: "Gửi nội dung rút gọn cho dịch vụ AI",
  points: [
    "Gửi đi: tối đa 120 ký tự đầu của mỗi đoạn, kiểu đoạn, khổ giấy, lề và yêu cầu bạn ghi thêm.",
    "Không gửi: tệp gốc và hình ảnh trong tệp.",
    "Nội dung này được chuyển đến nhà cung cấp AI bên ngoài cửa hàng để xử lý.",
    "Đừng dùng tính năng này cho tài liệu mật hoặc có thông tin cá nhân của người khác.",
  ],
  checkbox: "Tôi đồng ý gửi nội dung rút gọn của tài liệu cho dịch vụ AI để nhận đề xuất định dạng.",
  decline: "Không đồng ý thì bạn vẫn đặt in bằng tệp gốc như bình thường.",
} as const;
