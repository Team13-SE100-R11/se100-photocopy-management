// Giữ tệp qua lần tải lại trang (bản web mới deploy, F5). Chỉ nằm trong trình duyệt của khách,
// riêng cho từng tab và hết hạn sau 1 giờ vì có thể là máy dùng chung.
const TTL_MS = 60 * 60 * 1000;
const STORE = "kept";

const tab = () => {
  let id = sessionStorage.getItem("printora-tab");
  if (!id) sessionStorage.setItem("printora-tab", (id = crypto.randomUUID()));
  return id;
};

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  // Trình duyệt chặn lưu trữ thì bỏ qua, luồng chính vẫn chạy bằng bộ nhớ
  return new Promise<T | null>((resolve) => {
    const open = indexedDB.open("printora-format", 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => resolve(null);
    open.onsuccess = () => {
      const transaction = open.result.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => { open.result.close(); resolve(request.result); };
      transaction.onabort = () => { open.result.close(); resolve(null); };
    };
  }).catch(() => null);
}

export async function keep(key: string, value: unknown) {
  if (typeof indexedDB === "undefined") return;
  await run("readwrite", (s) => s.put({ value, at: Date.now() }, `${tab()}:${key}`));
}

export async function forget(key: string) {
  if (typeof indexedDB === "undefined") return;
  await run("readwrite", (s) => s.delete(`${tab()}:${key}`));
}

export async function recall<T>(key: string): Promise<T | null> {
  if (typeof indexedDB === "undefined") return null;
  const found = (await run("readonly", (s) => s.get(`${tab()}:${key}`))) as { value: T; at: number } | null | undefined;
  return found && Date.now() - found.at < TTL_MS ? found.value : null;
}
