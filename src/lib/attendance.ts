// Formatting and rules shared by the attendance screens and the printed sheet. The API sends raw values only.

// 125 -> "2:05"
export function formatMinutes(minutes?: number): string {
  if (minutes === undefined || minutes === null) return "—";
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

// As written on the sheet: "6 hrs", "2:05 hrs"
export const formatHours = (minutes = 0) => `${minutes % 60 === 0 ? minutes / 60 : formatMinutes(minutes)} hrs`;

// "10:00:00" or "10:00" -> "10:00" (the value of a time box)
export const toTime = (value?: string) => value?.slice(0, 5) ?? "";

// Minutes between two "HH:mm" times of one day; undefined when one is missing
export function minutesBetween(timeIn: string, timeOut: string): number | undefined {
  if (!timeIn || !timeOut) return undefined;
  const of = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  return of(timeOut) - of(timeIn);
}

// "2026-12-01" -> "01-12-2026", as printed on the sheet
export function formatSheetDate(value?: string): string {
  const [year, month, day] = value?.slice(0, 10).split("-") ?? [];
  return year && month && day ? `${day}-${month}-${year}` : "";
}

// "2026-12-01" -> "1 Dec 2026"
export const formatDay = (value?: string) =>
  value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

export const SHEET_ROWS_PER_PAGE = 15;

// Splits the sheet's rows into pages of 15
export function sheetPages<T>(rows: T[]): T[][] {
  const pages: T[][] = [];
  for (let start = 0; start < rows.length; start += SHEET_ROWS_PER_PAGE) pages.push(rows.slice(start, start + SHEET_ROWS_PER_PAGE));
  return pages;
}

// The class list: .xlsx or .csv, at most 1 MB (the API's limit)
export function classListProblem(file: File | null): string {
  if (!file) return "Choose the class list file";
  if (/\.xls$/i.test(file.name)) return "An .xls file cannot be read. Save it as .xlsx or .csv and upload that.";
  if (!/\.(xlsx|csv)$/i.test(file.name)) return "Choose an .xlsx or .csv file";
  if (file.size > 1024 * 1024) return "The file is larger than 1 MB";
  if (file.size === 0) return "The file is empty";
  return "";
}
