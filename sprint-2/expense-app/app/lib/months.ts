/** Value of the month filter meaning "no filter". */
export const ALL_MONTHS = "all";

/** "2026-11-05" -> "2026-11"; anything without a usable date -> "" (shown as "No date"). */
export const monthKey = (date: string) => (/^\d{4}-\d{2}/.test(date) ? date.slice(0, 7) : "");

/** "2026-11" -> "November 2026" (or "Nov 2026" with short: true) */
export function monthLabel(key: string, short = false) {
  if (!key) return "No date";
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: short ? "short" : "long", year: "numeric" });
}

/** The month after "2026-12" is "2027-01". */
export function nextMonth(key: string) {
  const [y, m] = key.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}
