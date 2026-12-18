import type { Locale, Moment } from "../../domain/model.ts";
import { day, t } from "../../site/links.ts";

// A month stays a month. A missing end is ongoing, not an invented date.
export function period(event: Moment, locale: Locale) {
  const { start, end } = event;
  function label(value: string, year: boolean) {
    return day(value, locale, {
      month: "short",
      ...(year ? { year: "numeric" } : {}),
      ...(value.length === 10 ? { day: "2-digit" } : {}),
    });
  }
  if (start === end) return label(start, true);
  const singleYear = start.slice(0, 4) === end?.slice(0, 4);
  return (
    label(start, !singleYear || locale === "zh") +
    " – " +
    (end
      ? label(end, !singleYear || locale === "en")
      : t(locale, "Present", "至今"))
  );
}
