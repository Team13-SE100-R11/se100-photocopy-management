// Chuyển tệp qua lại giữa trang đặt in và trang định dạng.
// Giữ trong bộ nhớ trình duyệt, mất khi tải lại trang.
type Draft = { files: readonly unknown[]; id: string };

let toAssistant: File | null = null;
let toOrder: File | null = null;
let draft: Draft | null = null;

/** Từ đơn sang trợ lý: nhớ danh sách tệp đang chọn và tệp cần định dạng */
export function handOffToAssistant(file: File, files: readonly unknown[], id: string) {
  toAssistant = file;
  draft = { files, id };
}

/** Lấy ra một lần rồi xóa */
export function takeAssistantFile(): File | null {
  const file = toAssistant;
  toAssistant = null;
  return file;
}

export function handOffToOrder(file: File) {
  toOrder = file;
}

/** Tệp từ trợ lý gửi về và đơn đang làm dở (nếu có). Lấy ra một lần rồi xóa. */
export function takeOrderHandOff<T>(): { file: File | null; draft: { files: T[]; id: string } | null } {
  const back = { file: toOrder, draft: draft && { files: [...draft.files] as T[], id: draft.id } };
  toOrder = null;
  draft = null;
  return back;
}
