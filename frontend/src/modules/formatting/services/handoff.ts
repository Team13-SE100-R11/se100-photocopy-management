// Chuyển tệp qua lại giữa trang đặt in và trang định dạng.
// Giữ trong bộ nhớ trình duyệt, mất khi tải lại trang.
import { forget, keep, recall } from "./kept";

type Draft = { files: readonly unknown[]; id: string };

let toAssistant: File | null = null;
let toOrder: File | null = null;
let replaces = false;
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

/** `fromDraft`: tệp này làm từ chính tệp đơn gửi sang, không phải tệp khách chọn lại trong trợ lý */
export function handOffToOrder(file: File, fromDraft: boolean) {
  toOrder = file;
  replaces = fromDraft;
  void keep("to-order", file);
}

/** Tệp đã bấm đưa vào đơn nhưng trang bị tải lại trước khi kịp nhận */
export const recallOrderFile = () => recall<File>("to-order");
export const orderFileReceived = () => forget("to-order");

/** Tệp từ trợ lý gửi về và đơn đang làm dở (nếu có). Lấy ra một lần rồi xóa. */
export function takeOrderHandOff<T>(): { file: File | null; replaces: boolean; draft: { files: T[]; id: string } | null } {
  const back = { file: toOrder, replaces, draft: draft && { files: [...draft.files] as T[], id: draft.id } };
  toOrder = null;
  replaces = false;
  draft = null;
  return back;
}
