// Danh mục tài liệu hạn chế sao chép (#121, bảng restricted_materials trong docs/data/reports.md).
// Lưu tạm trong trình duyệt cho đến khi nối Supabase.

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

/** Tài liệu hạn chế đầu tiên khớp tên tệp; mục cấm được ưu tiên */
export function matchMaterial(fileName: string, list: RestrictedMaterial[]): RestrictedMaterial | null {
  const name = normalizeName(fileName);
  const hits = list.filter((m) => m.active && m.keywords.some((k) => k.trim() && name.includes(normalizeName(k))));
  return hits.find((m) => m.restriction === "forbidden") ?? hits[0] ?? null;
}
