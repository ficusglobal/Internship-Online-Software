import { COURSE_LABEL } from "../constants/labels";
import { MAX_SERVER_SIZE, type AdminStudentRow, type StudentFilters, type StudentPage } from "./student-page";
import { saveBlob, xlsxBlob, type Cell } from "./xlsx";

// Student list export: reads every page of the list with the chosen filters (the same request as the table,
// 500 rows at a time) and saves an Excel or PDF file.

// Stops a runaway loop (500 × 400 = 200,000 students)
const MAX_PAGES = 400;

export type ExportFormat = "xlsx" | "pdf";

// Every student matching `filters`. `onProgress` gets the number read so far and the total when known.
export async function fetchAllStudents(
  fetchPage: (filters: StudentFilters) => Promise<StudentPage>,
  filters: StudentFilters,
  onProgress?: (loaded: number, total?: number) => void,
  signal?: AbortSignal,
): Promise<AdminStudentRow[]> {
  const rows: AdminStudentRow[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    if (signal?.aborted) throw new DOMException("Export cancelled", "AbortError");
    const result = await fetchPage({ ...filters, page, size: MAX_SERVER_SIZE });
    rows.push(...result.rows);
    onProgress?.(rows.length, result.total);
    // A plain list (no paging) arrives whole
    if (result.clientPaged || result.rows.length < MAX_SERVER_SIZE) break;
    if (result.totalPages !== undefined && page + 1 >= result.totalPages) break;
  }
  return rows;
}

// API date-times are India time without a zone: shown as they are ("2026-12-08T18:30:00" -> "08-12-2026 18:30")
export function formatApiDateTime(value?: string): string {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!match) return value ?? "";
  const [, year, month, day, hour, minute] = match;
  return `${day}-${month}-${year}${hour ? ` ${hour}:${minute}` : ""}`;
}

const STATUS_LABELS: Record<string, string> = {
  ENROLLED: "Enrolled (paid)",
  REGISTERED: "Registered (payment pending)",
  CANCELLED: "Cancelled",
};

const registeredByText = (row: AdminStudentRow) =>
  row.registeredBy === "CYBER_CAFE" ? row.registeredByCyberCafe ?? row.cyberCafe?.shopName ?? "Cyber cafe" : row.registeredBy ? "Self" : "";

interface Column {
  heading: string;
  value: (row: AdminStudentRow) => Cell;
  width: number;
  // Shown in the PDF too, with this share of the width (a landscape page holds about ten columns)
  pdf?: number;
  // A shorter heading / value for the PDF
  pdfHeading?: string;
  pdfValue?: (row: AdminStudentRow) => Cell;
}

const PDF_STATUS: Record<string, string> = { ENROLLED: "Paid", REGISTERED: "Payment pending", CANCELLED: "Cancelled" };

const COLUMNS: Column[] = [
  { heading: "Student name", value: (row) => row.studentName, width: 26, pdf: 1.4 },
  { heading: "Father's name", value: (row) => row.fatherName, width: 24, pdf: 1.2 },
  { heading: "Gender", value: (row) => row.gender, width: 9 },
  { heading: "Mobile", value: (row) => row.mobileNo, width: 13, pdf: 0.8 },
  { heading: "Email", value: (row) => row.email, width: 30 },
  { heading: "University registration no.", value: (row) => row.registrationNumber ?? row.studentRegistrationNumber, width: 18, pdf: 0.9, pdfHeading: "Reg. no." },
  { heading: "College roll no.", value: (row) => row.collegeRollNumber, width: 14, pdf: 0.65, pdfHeading: "Roll no." },
  { heading: "University", value: (row) => row.universityName, width: 28 },
  { heading: "College", value: (row) => row.collegeName, width: 36, pdf: 1.6 },
  { heading: "College code", value: (row) => row.collegeCode, width: 12 },
  { heading: COURSE_LABEL, value: (row) => row.courseName, width: 22, pdf: 1 },
  { heading: "Batch", value: (row) => row.batchName, width: 18, pdf: 0.9 },
  { heading: "Academic session", value: (row) => row.academicSession, width: 14 },
  { heading: "Degree", value: (row) => row.degree, width: 9 },
  { heading: "Department", value: (row) => row.department, width: 14 },
  { heading: "Semester", value: (row) => row.semester, width: 9 },
  { heading: "Major subject", value: (row) => row.majorSubject, width: 22 },
  { heading: "Status", value: (row) => (row.registrationStatus ? STATUS_LABELS[row.registrationStatus] ?? row.registrationStatus : ""), width: 26, pdf: 0.95, pdfValue: (row) => (row.registrationStatus ? PDF_STATUS[row.registrationStatus] ?? row.registrationStatus : "") },
  { heading: "Payment", value: (row) => row.paymentStatus, width: 11 },
  { heading: "Consent letter", value: (row) => row.consentStatus, width: 14 },
  { heading: "Registered by", value: registeredByText, width: 22 },
  { heading: "Registered on", value: (row) => formatApiDateTime(row.registeredAt), width: 17, pdf: 0.8, pdfValue: (row) => formatApiDateTime(row.registeredAt).slice(0, 10) },
  { heading: "Student ID", value: (row) => row.studentId, width: 38 },
  { heading: "Registration ID", value: (row) => row.registrationId, width: 38 },
];

// File names: letters, digits and dashes only
export const fileSlug = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .slice(0, 60) || "students";

export function saveStudentsXlsx(rows: AdminStudentRow[], fileName: string) {
  saveBlob(
    xlsxBlob({
      name: "Students",
      headers: ["#", ...COLUMNS.map((column) => column.heading)],
      rows: rows.map((row, index) => [index + 1, ...COLUMNS.map((column) => column.value(row))]),
      widths: [6, ...COLUMNS.map((column) => column.width)],
    }),
    `${fileName}.xlsx`,
  );
}

// A landscape A4 table: a title, the filters used, a header row repeated on every page and page numbers
export async function saveStudentsPdf(rows: AdminStudentRow[], fileName: string, title: string, filterLines: string[]) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const columns: Column[] = [{ heading: "#", value: () => "", width: 0, pdf: 0.35 }, ...COLUMNS.filter((column) => column.pdf)];
  const totalWeight = columns.reduce((sum, column) => sum + (column.pdf ?? 0), 0);
  const widths = columns.map((column) => ((column.pdf ?? 0) / totalWeight) * (pageWidth - margin * 2));
  const rowHeight = 7;

  // One line per cell, cut with an ellipsis when it does not fit
  const fit = (text: string, width: number) => {
    if (doc.getTextWidth(text) <= width) return text;
    let cut = text;
    while (cut.length > 1 && doc.getTextWidth(`${cut}…`) > width) cut = cut.slice(0, -1);
    return `${cut}…`;
  };

  const header = (y: number) => {
    doc.setFillColor(91, 71, 201);
    doc.rect(margin, y, pageWidth - margin * 2, rowHeight, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    let x = margin;
    columns.forEach((column, index) => {
      doc.text(fit(column.pdfHeading ?? column.heading, widths[index] - 2), x + 1, y + 4.7);
      x += widths[index];
    });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(32, 39, 58);
    return y + rowHeight;
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(32, 39, 58);
  doc.text(title, margin, 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(104, 112, 132);
  const lines = [...filterLines, `${rows.length} student${rows.length === 1 ? "" : "s"} · exported ${formatApiDateTime(localIsoNow())}`];
  lines.forEach((line, index) => doc.text(fit(line, pageWidth - margin * 2), margin, 20 + index * 4.5));

  let y = header(20 + lines.length * 4.5 + 2);
  doc.setFontSize(8);
  rows.forEach((row, rowIndex) => {
    if (y + rowHeight > pageHeight - 12) {
      doc.addPage();
      y = header(margin);
      doc.setFontSize(8);
    }
    if (rowIndex % 2 === 1) {
      doc.setFillColor(244, 242, 251);
      doc.rect(margin, y, pageWidth - margin * 2, rowHeight, "F");
    }
    let x = margin;
    columns.forEach((column, index) => {
      const value = index === 0 ? String(rowIndex + 1) : String((column.pdfValue ?? column.value)(row) ?? "");
      doc.text(fit(value, widths[index] - 2), x + 1, y + 4.7);
      x += widths[index];
    });
    y += rowHeight;
  });
  if (rows.length === 0) doc.text("No students match these filters.", margin, y + 6);

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(104, 112, 132);
    doc.text(`Page ${page} of ${pages}`, pageWidth - margin, pageHeight - 6, { align: "right" });
  }
  doc.save(`${fileName}.pdf`);
}

// The current local date-time as "YYYY-MM-DDTHH:mm" (the browser runs in India for this portal's users)
export function localIsoNow(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}
