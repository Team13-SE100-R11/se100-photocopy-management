"use client";

import { MapPin } from "lucide-react";
import { useId } from "react";
import units from "@/data/vn-admin-units.json";
import { useIsDesktop } from "@/lib/use-media-query";

export interface AddressValue {
  province: string;
  ward: string;
  street: string;
}

export const emptyAddress: AddressValue = { province: "", ward: "", street: "" };

/** Ghép địa chỉ hoàn chỉnh: "Số nhà, đường, Phường/Xã, Tỉnh/Thành" */
export const formatAddress = (v: AddressValue) =>
  [v.street, v.ward, v.province]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(", ");

const provinces = units.provinces;
const wardsOf = (province: string) => provinces.find((p) => p.name === province)?.wards ?? [];

const field =
  "h-10 w-full rounded-lg bg-muted px-3 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";

/**
 * Nhập địa chỉ theo đơn vị hành chính 2 cấp (từ 01/7/2025), tự đổi theo màn hình:
 * PC là các ô văn bản có gợi ý, mobile là ô chọn Tỉnh/Thành → Phường/Xã (#158, #162).
 */
export function AddressInput({
  value,
  onChange,
  label = "Địa chỉ",
  required = false,
}: {
  value: AddressValue;
  onChange: (v: AddressValue) => void;
  label?: string;
  required?: boolean;
}) {
  const desktop = useIsDesktop();
  const id = useId();
  const wards = wardsOf(value.province);
  const full = formatAddress(value);
  const set = (p: Partial<AddressValue>) => onChange({ ...value, ...p });

  return (
    <fieldset className="space-y-3">
      <legend className="mb-1.5 text-sm font-medium">
        {label}
        {required ? " *" : ""}
      </legend>

      {desktop ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[2fr_1fr_1fr]">
          <div>
            <label htmlFor={`${id}-street`} className="sr-only">Số nhà, đường</label>
            <input id={`${id}-street`} value={value.street} onChange={(e) => set({ street: e.target.value })} placeholder="Số nhà, tên đường" autoComplete="street-address" className={field} />
          </div>
          <div>
            <label htmlFor={`${id}-ward`} className="sr-only">Phường/Xã</label>
            <input id={`${id}-ward`} list={`${id}-wards`} value={value.ward} onChange={(e) => set({ ward: e.target.value })} placeholder="Phường/Xã" className={field} />
            <datalist id={`${id}-wards`}>
              {wards.map((w) => (
                <option key={w} value={w} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor={`${id}-province`} className="sr-only">Tỉnh/Thành phố</label>
            <input
              id={`${id}-province`}
              list={`${id}-provinces`}
              value={value.province}
              onChange={(e) => set({ province: e.target.value, ward: wardsOf(e.target.value).includes(value.ward) ? value.ward : "" })}
              placeholder="Tỉnh/Thành phố"
              className={field}
            />
            <datalist id={`${id}-provinces`}>
              {provinces.map((p) => (
                <option key={p.code} value={p.name} />
              ))}
            </datalist>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <label htmlFor={`${id}-province`} className="mb-1.5 block text-xs font-medium text-muted-foreground">Tỉnh/Thành phố</label>
            <select id={`${id}-province`} value={value.province} onChange={(e) => onChange({ province: e.target.value, ward: "", street: value.street })} className={field}>
              <option value="">Chọn Tỉnh/Thành phố</option>
              {provinces.map((p) => (
                <option key={p.code} value={p.name}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-ward`} className="mb-1.5 block text-xs font-medium text-muted-foreground">Phường/Xã/Đặc khu</label>
            {wards.length > 0 ? (
              <select id={`${id}-ward`} value={value.ward} onChange={(e) => set({ ward: e.target.value })} className={field}>
                <option value="">Chọn Phường/Xã</option>
                {wards.map((w) => (
                  <option key={w}>{w}</option>
                ))}
              </select>
            ) : (
              <input
                id={`${id}-ward`}
                value={value.ward}
                disabled={!value.province}
                onChange={(e) => set({ ward: e.target.value })}
                placeholder={value.province ? "Chưa có danh sách, nhập tên Phường/Xã" : "Chọn Tỉnh/Thành phố trước"}
                className={field}
              />
            )}
          </div>
          <div>
            <label htmlFor={`${id}-street`} className="mb-1.5 block text-xs font-medium text-muted-foreground">Số nhà, đường</label>
            <input id={`${id}-street`} value={value.street} onChange={(e) => set({ street: e.target.value })} placeholder="Ví dụ: 120 Hai Bà Trưng" autoComplete="street-address" className={field} />
          </div>
        </div>
      )}

      <p className="flex items-start gap-2 rounded-lg bg-primary/5 px-3 py-2 text-sm" aria-live="polite">
        <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
        <span className={full ? "font-medium" : "text-muted-foreground"}>{full || "Địa chỉ hoàn chỉnh sẽ hiện ở đây"}</span>
      </p>
    </fieldset>
  );
}
