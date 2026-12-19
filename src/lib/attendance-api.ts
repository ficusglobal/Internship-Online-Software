import { request } from "./auth-api";
import { query } from "./student-page";

// Attendance endpoints ("Attendance API reference", 18 Dec 2026). Times are "HH:mm", dates "yyyy-MM-dd" and hours
// are sent as totalMinutes. Fields with no value are left out of every response. Only paid students are listed.

export type AttendanceStatus = "PRESENT" | "ABSENT" | "NOT_MARKED";
// MANUAL = marked by the super admin (an upload never changes it), IMPORT = read from a class list
export type AttendanceSource = "MANUAL" | "IMPORT";

// GET /admin/attendance?batchId=&date= : one paid student on one date
export interface AttendanceRow {
  // Sent back in the other calls, never shown
  registrationId: string;
  universityRegistrationNumber?: string;
  studentName?: string;
  email?: string;
  mobileNo?: string;
  collegeName?: string;
  collegeRollNumber?: string;
  status: AttendanceStatus;
  timeIn?: string;
  timeOut?: string;
  totalMinutes?: number;
  remark?: string;
  source?: AttendanceSource;
  // Approved attendance is locked
  approved?: boolean;
}

// The fields one student's day can be given. A missing field keeps its value (PUT) or takes the batch's class time (bulk).
export interface AttendanceMark {
  status?: "PRESENT" | "ABSENT";
  timeIn?: string;
  timeOut?: string;
  totalMinutes?: number;
  remark?: string;
}

export interface SkippedStudent {
  registrationId: string;
  reason: string;
}

export interface BulkResult {
  saved: number;
  skipped?: SkippedStudent[];
}

export interface ApprovalResult {
  done: string[];
  skipped: SkippedStudent[];
}

export interface ImportResult {
  presentCount: number;
  absentCount: number;
  // Students the super admin had marked for this date: not changed
  keptManualCount: number;
  // Approved students: not changed
  lockedApprovedCount: number;
}

export interface AttendanceSummaryStudent {
  registrationId: string;
  universityRegistrationNumber?: string;
  studentName?: string;
  email?: string;
  mobileNo?: string;
  collegeName?: string;
  presentDays?: number;
  absentDays?: number;
  totalMinutes?: number;
  approved?: boolean;
  approvedAt?: string;
}

export interface AttendanceSummary {
  classDates: number;
  students: AttendanceSummaryStudent[];
}

export interface AttendanceDay {
  date: string;
  status: AttendanceStatus;
  timeIn?: string;
  timeOut?: string;
  totalMinutes?: number;
  remark?: string;
  source?: AttendanceSource;
  markedByName?: string;
  markedAt?: string;
}

export interface StudentAttendance {
  registrationId: string;
  approved?: boolean;
  approvedAt?: string;
  approvedByName?: string;
  canApprove?: boolean;
  approveBlockedReason?: string;
  // Every date the batch had attendance, oldest first
  days: AttendanceDay[];
}

// GET /student/attendance/logs
export interface StudentLogSummary {
  registrationId: string;
  courseName?: string;
  batchName?: string;
  canDownload?: boolean;
  approvedAt?: string;
}

// Today the API lists present days only, without a status; a day sent with status ABSENT prints as "A"
export interface AttendanceLogEntry {
  date: string;
  status?: AttendanceStatus;
  timeIn?: string;
  timeOut?: string;
  totalMinutes?: number;
  remark?: string;
}

// The data of the attendance sheet (student and admin preview answer the same)
export interface AttendanceLog {
  registrationId: string;
  studentName?: string;
  programme?: string;
  // The student's major subject
  department?: string;
  collegeName?: string;
  collegeRollNumber?: string;
  universityRegistrationNumber?: string;
  courseName?: string;
  courseCode?: string;
  batchName?: string;
  batchStartDate?: string;
  batchEndDate?: string;
  supervisorName?: string;
  approved?: boolean;
  approvedAt?: string;
  entries: AttendanceLogEntry[];
}

const get = <T>(path: string) => request<T>(path, undefined, true);
const send = <T>(method: "POST" | "PUT", path: string, body: unknown) => request<T>(path, { method, body: JSON.stringify(body) }, true);

const BASE = "/admin/attendance";
// approve / unapprove take at most this many students in one call
const APPROVAL_LIMIT = 1000;

async function decide(action: "approve" | "unapprove", registrationIds: string[]): Promise<ApprovalResult> {
  const result: ApprovalResult = { done: [], skipped: [] };
  for (let start = 0; start < registrationIds.length; start += APPROVAL_LIMIT) {
    const part = await send<Partial<ApprovalResult> | null>("POST", `${BASE}/${action}`, { registrationIds: registrationIds.slice(start, start + APPROVAL_LIMIT) });
    result.done.push(...(part?.done ?? []));
    result.skipped.push(...(part?.skipped ?? []));
  }
  return result;
}

// SUPER_ADMIN only, except importList (UNIVERSITY_ADMIN too)
export const attendanceApi = {
  // One date's Meet / Zoom list (.xlsx or .csv with an email column)
  importList: (batchId: number, date: string, file: File) => {
    const body = new FormData();
    body.append("file", file);
    body.append("batchId", String(batchId));
    body.append("date", date);
    return request<ImportResult>("/attendance/import", { method: "POST", body }, true);
  },
  daySheet: (batchId: number, date: string) => get<AttendanceRow[]>(`${BASE}${query({ batchId, date })}`),
  // Students left out of `entries` are not changed
  markMany: (batchId: number, date: string, entries: Array<AttendanceMark & { registrationId: string }>) =>
    send<BulkResult>("POST", `${BASE}/bulk`, { batchId, date, entries }),
  // 409 while the student's attendance is approved
  markOne: (registrationId: string, date: string, mark: AttendanceMark) =>
    send<AttendanceRow>("PUT", `${BASE}/${encodeURIComponent(registrationId)}${query({ date })}`, mark),
  summary: (batchId: number) => get<AttendanceSummary>(`${BASE}/summary${query({ batchId })}`),
  student: (registrationId: string) => get<StudentAttendance>(`${BASE}/students/${encodeURIComponent(registrationId)}`),
  approve: (registrationIds: string[]) => decide("approve", registrationIds),
  unapprove: (registrationIds: string[]) => decide("unapprove", registrationIds),
  // The sheet's data, whether approved or not
  log: (registrationId: string) => get<AttendanceLog>(`${BASE}/log/${encodeURIComponent(registrationId)}`),
};

// The signed-in student's own internships; a log answers 409 until it is approved
export const studentAttendanceApi = {
  logs: () => get<StudentLogSummary[]>("/student/attendance/logs"),
  log: (registrationId: string) => get<AttendanceLog>(`/student/attendance/logs/${encodeURIComponent(registrationId)}`),
};
