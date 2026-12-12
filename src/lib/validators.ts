/** Indian mobile: 10 digits starting 6-9 (spaces, +91 or leading 0 allowed). */
export function isMobile(v: string): boolean {
  const d = v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(d);
}

/** Mobile or landline with STD code (10 to 12 digits). */
export function isPhone(v: string): boolean {
  const d = v.replace(/\D/g, "");
  return isMobile(v) || (/^0?\d{10,11}$/.test(d) && d.length >= 10);
}

export function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}

/** GSTIN format: 2-digit state code, PAN (10), entity number, "Z", check character. */
export function isGstin(v: string): boolean {
  return /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v.trim().toUpperCase());
}

/** FSSAI licence number: 14 digits. */
export function isFssai(v: string): boolean {
  return /^\d{14}$/.test(v.trim());
}

/** HSN (goods) or SAC (services) code: 4, 6 or 8 digits. */
export function isHsnSac(v: string): boolean {
  return /^(\d{4}|\d{6}|\d{8})$/.test(v.trim());
}

/** Formats a 10-digit mobile as "98765 43210". */
export function formatMobile(v: string): string {
  const d = v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : v.trim();
}
