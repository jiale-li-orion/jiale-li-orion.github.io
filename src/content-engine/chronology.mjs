export function dateKey(value) {
  const [year, month, day] = String(value).trim().split(/[./-]/).map(Number);
  return (year || 0) * 10000 + (month || 0) * 100 + (day || 0);
}
export const newest = (a, b) => dateKey(b.date) - dateKey(a.date);
export function dateLabel(value, zh = false) {
  const [year, month, day] = String(value).split(/[./-]/).map(Number);
  if (!year || !month) return String(value);
  if (zh) return year + " 年 " + month + " 月" + (day ? " " + day + " 日" : "");
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: day ? "numeric" : undefined,
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day || 1)));
}
