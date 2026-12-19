// Calendar arithmetic on plain YYYY-MM-DD days. It runs in UTC, so a day never shifts with the computer's time zone.

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const two = (value: number) => String(value).padStart(2, "0");

/** `month` is 0-11. A day past the end of the month becomes its last day. */
export const isoOf = (year: number, month: number, day: number) => {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${String(year).padStart(4, "0")}-${two(month + 1)}-${two(Math.min(day, last))}`;
};

export const partsOf = (day: string) => ({ year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) - 1, day: Number(day.slice(8, 10)) });

export const addDays = (day: string, count: number) => {
  const { year, month, day: date } = partsOf(day);
  return new Date(Date.UTC(year, month, date + count)).toISOString().slice(0, 10);
};

export const addMonths = (day: string, count: number) => {
  const { year, month, day: date } = partsOf(day);
  const total = year * 12 + month + count;
  return isoOf(Math.floor(total / 12), total % 12, date);
};

/** Six weeks, from the Sunday on or before the 1st, so the calendar never changes its height. */
export const monthGrid = (year: number, month: number) => {
  const first = isoOf(year, month, 1);
  const start = -new Date(`${first}T00:00:00Z`).getUTCDay();
  return Array.from({ length: 42 }, (_, index) => addDays(first, start + index));
};

/** The day of a field's value; "" while it is empty or its year is still being typed (0002, 0020 …). */
export const readDate = (value: string) => (/^(19|[2-9]\d)\d\d-\d\d-\d\d/.test(value) ? value.slice(0, 10) : "");

export const readTime = (value: string) => (/^\d\d:\d\d/.test(value) ? value.slice(0, 5) : "");

/** 12-hour clock to HH:mm */
export const timeOf = (hour: number, minute: number, pm: boolean) => `${two((hour % 12) + (pm ? 12 : 0))}:${two(minute)}`;
