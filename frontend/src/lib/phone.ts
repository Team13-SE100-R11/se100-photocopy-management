/** Normalize Vietnamese mobile numbers to the database's canonical 0xxxxxxxxx form. */
export function normalizeVietnamesePhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  const local = digits.startsWith("84") ? `0${digits.slice(2)}` : digits;
  return /^0\d{9}$/.test(local) ? local : null;
}

export function formatVietnamesePhone(value: string): string {
  const normalized = normalizeVietnamesePhone(value);
  if (!normalized) return value.trim();
  return `${normalized.slice(0, 4)} ${normalized.slice(4, 7)} ${normalized.slice(7)}`;
}
