// Danh mục tài liệu hạn chế sao chép (#121, bảng restricted_materials trong docs/data/reports.md).
// Phần so khớp dùng chung; kho trong trình duyệt bên dưới chỉ dùng khi phân hệ reports chưa nối Supabase.

/** Cấm sao chép, cần giấy phép, giới hạn tỷ lệ trang */
export type Restriction = "forbidden" | "need_license" | "limited_ratio";

export interface RestrictedMaterial {
  id: string;
  title: string;
  /** Từ khóa để so với tên tệp */
  keywords: string[];
  restriction: Restriction;
  /** Tỷ lệ trang tối đa (%) khi limited_ratio */
  maxRatio?: number;
  active: boolean;
}

/** Thông tin trả về cho trang đặt in: không lộ từ khóa trong danh mục cho khách */
export type MaterialMatch = Pick<RestrictedMaterial, "title" | "restriction">;

export type NewMaterial = Omit<RestrictedMaterial, "id" | "active">;

export const restrictionLabel: Record<Restriction, string> = {
  forbidden: "Cấm sao chép",
  need_license: "Cần giấy phép",
  limited_ratio: "Giới hạn số trang",
};

const defaults: RestrictedMaterial[] = [
  { id: "rm1", title: "Đề thi chưa công bố", keywords: ["đề thi chính thức", "đề thi mật"], restriction: "forbidden", active: true },
  { id: "rm2", title: "Giáo trình Kinh tế vi mô", keywords: ["kinh tế vi mô"], restriction: "limited_ratio", maxRatio: 10, active: true },
  { id: "rm3", title: "Giáo trình Cấu trúc dữ liệu và giải thuật", keywords: ["cấu trúc dữ liệu", "ctdl"], restriction: "limited_ratio", maxRatio: 10, active: true },
  { id: "rm4", title: "Tuyển tập đề thi đại học", keywords: ["tuyển tập đề thi"], restriction: "need_license", active: true },
];

const KEY = "printflow.restricted-materials";
const EVENT = "printflow:restricted";
let cacheRaw: string | null = null;
let cache = defaults;

export const getServerMaterials = () => defaults;

export function getMaterials(): RestrictedMaterial[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== cacheRaw) {
      cacheRaw = raw;
      cache = raw ? (JSON.parse(raw) as RestrictedMaterial[]) : defaults;
    }
  } catch {
    cache = defaults;
  }
  return cache;
}

export function saveMaterials(list: RestrictedMaterial[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* bộ nhớ trình duyệt bị chặn */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeMaterials(cb: () => void) {
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Bỏ dấu, viết thường, đổi ký tự lạ thành khoảng trắng để "Giao_trinh_CTDL.pdf" khớp từ khóa "ctdl" */
export const normalizeName = (s: string) =>
  ` ${s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

/** Lỗi nhập liệu của một tài liệu hạn chế, hoặc null nếu hợp lệ. Dùng ở cả giao diện và server. */
export function validateMaterial(m: NewMaterial): string | null {
  if (m.title.trim().length < 3 || m.title.length > 255) return "Tên tài liệu phải từ 3 đến 255 ký tự.";
  if (!m.keywords.length || m.keywords.length > 20) return "Cần 1 đến 20 từ khóa.";
  // Từ khóa quá ngắn sẽ khớp nhầm gần như mọi tệp
  if (m.keywords.some((k) => normalizeName(k).trim().length < 3 || k.length > 100)) return "Mỗi từ khóa phải có ít nhất 3 chữ hoặc số.";
  if (!(m.restriction in restrictionLabel)) return "Mức hạn chế không hợp lệ.";
  if (m.restriction === "limited_ratio" && !(m.maxRatio && m.maxRatio > 0 && m.maxRatio <= 100)) return "Tỷ lệ trang phải từ 1 đến 100%.";
  return null;
}

/** Tài liệu hạn chế đầu tiên khớp tên tệp; mục cấm được ưu tiên */
export function matchMaterial(fileName: string, list: RestrictedMaterial[]): RestrictedMaterial | null {
  const name = normalizeName(fileName);
  const hits = list.filter((m) => m.active && m.keywords.some((k) => k.trim() && name.includes(normalizeName(k))));
  return hits.find((m) => m.restriction === "forbidden") ?? hits[0] ?? null;
}
