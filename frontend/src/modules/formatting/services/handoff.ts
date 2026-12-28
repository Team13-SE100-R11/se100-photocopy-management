// Chuyển tệp từ trang định dạng sang trang đặt in. Giữ trong bộ nhớ trình duyệt, mất khi tải lại trang.
let pending: File | null = null;

export function handOffToOrder(file: File) {
  pending = file;
}

/** Lấy ra một lần rồi xóa */
export function takeHandedOffFile(): File | null {
  const file = pending;
  pending = null;
  return file;
}
