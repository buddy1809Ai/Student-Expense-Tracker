const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Parses a date input into a MongoDB Date anchored cleanly to IST (+05:30).
 * - Date-only "YYYY-MM-DD" becomes IST midnight (YYYY-MM-DDT00:00:00.000+05:30).
 * - Full ISO timestamps keep their exact instant so IST month queries stay accurate.
 */
function parseIstDate(input) {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input !== "string") return null;

  const trimmed = input.trim();
  const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() + 1 !== month ||
      check.getUTCDate() !== day
    ) {
      return null;
    }
    return new Date(`${trimmed}T00:00:00.000+05:30`);
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Returns [start, end) Date bounds for a "YYYY-MM" calendar month in IST (+05:30).
 */
function getIstMonthRange(monthStr) {
  if (typeof monthStr !== "string") return null;
  const match = monthStr.trim().match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const start = new Date(
    `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01T00:00:00.000+05:30`
  );

  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const end = new Date(
    `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}-01T00:00:00.000+05:30`
  );

  return { start, end };
}

/**
 * Formats any Date as a "YYYY-MM-DD" calendar string in Asia/Kolkata (IST).
 */
function formatIstDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  return IST_DATE_FORMATTER.format(date);
}

/**
 * Returns today's "YYYY-MM" month string in IST (+05:30).
 */
function getCurrentIstMonth(now = new Date()) {
  return formatIstDate(now).slice(0, 7);
}

/**
 * Returns today's day of month (1..31) in IST (+05:30).
 */
function getCurrentIstDay(now = new Date()) {
  const yyyyMmDd = formatIstDate(now);
  return Number(yyyyMmDd.slice(8, 10));
}

/**
 * Returns total calendar days in a "YYYY-MM" month (handles leap years).
 */
function getDaysInMonth(monthStr) {
  const match = String(monthStr || "").match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!match) return 30;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Shifts a "YYYY-MM" month string by `offset` months (e.g. -1 for previous month).
 */
function shiftMonthString(monthStr, offset) {
  const match = String(monthStr || "").match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1 + offset;
  const shifted = new Date(Date.UTC(year, monthIndex, 1));
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

module.exports = {
  parseIstDate,
  getIstMonthRange,
  formatIstDate,
  getCurrentIstMonth,
  getCurrentIstDay,
  getDaysInMonth,
  shiftMonthString,
};
