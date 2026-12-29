import {
  request,
  toStudentDetails,
  type ConsentStatus,
  type ConsentSummary,
  type InternshipBatch,
  type InternshipCourse,
  type MasterAcademicSession,
  type MasterMajorSubject,
  type StudentApiResponse,
  type StudentRegistrationPayload,
} from "./auth-api";
import { invalidate } from "./cache";
export type { AdminStudentRow, StudentFilters, StudentPage } from "./student-page";
import { fetchStudentPage, query, type StudentFilters, type StudentPage } from "./student-page";

// Admin endpoints (backend /api/admin/**, SUPER_ADMIN only). They use the signed-in admin's
// token, which is stored by the sign-in screen. Lists here come from /api/admin/master, which
// (unlike the public dropdowns) include inactive records.
//
// JSON names follow the backend entities: University and College expose `active`,
// InternshipCourse, InternshipBatch and WhatsApp groups expose `isActive`.
// Updates are partial: a field that is left out (undefined) is not changed.

export interface AdminUniversity {
  id: number;
  name: string;
  code: string;
  active?: boolean;
}

export interface AdminDistrict {
  id: number;
  name: string;
}

export interface AdminCollege {
  id: number;
  name: string;
  code?: string;
  addressLine1?: string;
  city?: string;
  state?: string;
  pincode?: string;
  active?: boolean;
  university?: { id: number; name: string; code?: string };
  district?: { id: number; name: string };
  // One fee for every course and batch of the college; null / absent = the normal batch fee
  specialFee?: number | null;
}

export interface AdminCourse extends InternshipCourse {
  theoryDurationHours?: number;
  practicalDurationHours?: number;
  reportPreparationHours?: number;
  totalDurationHours?: number;
  isActive?: boolean;
}

export interface AdminBatch extends InternshipBatch {
  maxStudents?: number;
  isActive?: boolean;
  course?: AdminCourse;
}

// Academic sessions and major subjects are written with `active`; the backend reports the flag as
// `isActive` (the public lists show the same), so read it through isRecordActive().
export type AdminAcademicSession = MasterAcademicSession & { active?: boolean };
export type AdminMajorSubject = MasterMajorSubject & { active?: boolean };

export const isRecordActive = (item: { isActive?: boolean; active?: boolean }) => item.isActive ?? item.active;

// Shape of GET /admin/acceptance-letters
export interface AdminLetter {
  letterNumber: string;
  registrationId?: string;
  studentName?: string;
  studentRegistrationNumber?: string;
  collegeName?: string;
  collegeCode?: string;
  academicSession?: string;
  registrationStatus?: string;
  generatedAt?: string;
  studentId?: string;
}

export interface WhatsappGroup {
  id: number;
  collegeId: number;
  collegeName?: string;
  collegeCode?: string;
  batchId: number;
  batchName?: string;
  courseName?: string;
  groupName: string;
  groupUrl: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UniversityInput {
  name?: string;
  code?: string;
  active?: boolean;
}

export interface CollegeInput {
  universityId?: number;
  districtId?: number;
  name?: string;
  code?: string;
  addressLine1?: string;
  city?: string;
  state?: string;
  pincode?: string;
  active?: boolean;
  // Sets one fee for all courses and batches of the college (new registrations only)
  specialFee?: number;
  // Removes the college fee (leaving specialFee out keeps the current value)
  clearSpecialFee?: boolean;
}

export interface CourseInput {
  name?: string;
  code?: string;
  description?: string;
  theoryDurationHours?: number;
  practicalDurationHours?: number;
  reportPreparationHours?: number;
  totalDurationHours?: number;
  isActive?: boolean;
}

export interface BatchCreateInput {
  courseId: number;
  batchName: string;
  startDate: string;
  endDate: string;
  fee: number;
  maxStudents?: number;
  registrationStartDate?: string;
  registrationEndDate?: string;
  // "HH:mm", India time
  classStartTime?: string;
  classEndTime?: string;
  supervisorName?: string;
}

export interface BatchUpdateInput {
  courseId?: number;
  batchName?: string;
  startDate?: string;
  endDate?: string;
  fee?: number;
  maxStudents?: number;
  status?: string;
  isActive?: boolean;
  // "YYYY-MM-DDTHH:mm", India time
  registrationStartDate?: string;
  registrationEndDate?: string;
  // A field left out keeps its value, so removing one needs its own flag
  clearRegistrationDates?: boolean;
  clearMaxStudents?: boolean;
  // "HH:mm", India time
  classStartTime?: string;
  classEndTime?: string;
  // "" removes the supervisor
  supervisorName?: string;
  // Removes both class times
  clearClassTime?: boolean;
}

// PATCH /admin/students/{studentId}: only the fields that changed; fatherName "" and collegeRollNumber "" remove them.
// The university registration number cannot be edited.
export interface StudentUpdateInput {
  fullName?: string;
  fatherName?: string;
  mobileNo?: string;
  // Must not be used by another account (409)
  email?: string;
  majorSubjectId?: number;
  collegeRollNumber?: string;
  // "YYYY-MM-DD", inside the batch's registration dates
  registrationDate?: string;
}

// POST /admin/students/register: the normal registration fields, for a batch whose registration is over (closed
// batches too). registrationDate ("YYYY-MM-DD") is optional: empty = the last day of the batch's registration.
export type LateRegistrationInput = Omit<StudentRegistrationPayload, "emailVerificationToken"> & {
  emailVerificationToken?: string;
  registrationDate?: string;
};

export interface WhatsappGroupInput {
  collegeId?: number;
  batchId?: number;
  groupName?: string;
  groupUrl?: string;
  isActive?: boolean;
}

// Public dropdown caches each write makes stale (see lib/cache.ts). A college embeds its university
// and district, and a batch embeds its course, so renaming those also clears the lists that embed them.
const AFFECTS = {
  universities: ["universities", "colleges:"],
  districts: ["districts", "colleges:"],
  colleges: ["colleges:"],
  courses: ["courses", "batches:"],
  batches: ["batches:"],
  "academic-sessions": ["academicSessions"],
  "major-subjects": ["majorSubjects"],
};

type MasterType = keyof typeof AFFECTS;

// Writes clear the cached public lists they affect, so the next read sees the change
function write<T>(method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown, affects: string[] = []): Promise<T> {
  return request<T>(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, true).then(
    (value) => {
      affects.forEach((prefix) => invalidate(prefix));
      return value;
    },
  );
}

const get = <T>(path: string) => request<T>(path, undefined, true);

// list / create / update / delete for one master table
function master<Item, Create, Update = Create>(type: MasterType) {
  const base = `/admin/master/${type}`;
  return {
    create: (body: Create) => write<Item>("POST", base, body, AFFECTS[type]),
    update: (id: number, body: Update) => write<Item>("PUT", `${base}/${id}`, body, AFFECTS[type]),
    remove: (id: number) => write<{ message: string }>("DELETE", `${base}/${id}`, undefined, AFFECTS[type]),
  };
}

export const adminApi = {
  universities: () => get<AdminUniversity[]>("/admin/master/universities"),
  university: master<AdminUniversity, UniversityInput>("universities"),

  districts: () => get<AdminDistrict[]>("/admin/master/districts"),
  district: master<AdminDistrict, { name: string }>("districts"),

  // Both filters are optional
  colleges: (filters: { universityId?: number; districtId?: number } = {}) =>
    get<AdminCollege[]>(`/admin/master/colleges${query(filters)}`),
  college: master<AdminCollege, CollegeInput>("colleges"),

  courses: () => get<AdminCourse[]>("/admin/master/courses"),
  course: master<AdminCourse, CourseInput>("courses"),

  batches: (courseId?: number) => get<AdminBatch[]>(`/admin/master/batches${query({ courseId })}`),
  batch: master<AdminBatch, BatchCreateInput, BatchUpdateInput>("batches"),

  academicSessions: () => get<AdminAcademicSession[]>("/admin/master/academic-sessions"),
  academicSession: master<AdminAcademicSession, { name?: string; active?: boolean }>("academic-sessions"),

  majorSubjects: () => get<AdminMajorSubject[]>("/admin/master/major-subjects"),
  majorSubject: master<AdminMajorSubject, { name?: string; active?: boolean }>("major-subjects"),

  // Filters are all optional and combine (search, status, registeredBy, cyberCafeId, university/college/course/batch);
  // paging is 0-based. Any page size works (sizes over 200 are read as several requests, see student-page.ts).
  students: (filters: StudentFilters = {}): Promise<StudentPage> => fetchStudentPage("/admin/students", filters),
  // Answers with the student's full details after the change
  updateStudent: (studentId: string, body: StudentUpdateInput) =>
    write<StudentApiResponse>("PATCH", `/admin/students/${encodeURIComponent(studentId)}`, body).then(toStudentDetails),
  // Late (back-dated) registration. The answer is the student's details, without a login token.
  registerStudent: (body: LateRegistrationInput) =>
    write<StudentApiResponse>("POST", "/admin/students/register", body).then((raw) => ({ raw, student: toStudentDetails(raw) })),
  // e.g. when a form was filled in wrongly; 400 "Email could not be sent: …" when the mail server fails
  emailStudent: (studentId: string, body: { subject: string; message: string }) =>
    write<{ message: string }>("POST", `/admin/students/${encodeURIComponent(studentId)}/email`, body),

  letters: (filters: { collegeCode?: string; courseCode?: string; academicSession?: string }) =>
    get<AdminLetter[]>(`/admin/acceptance-letters${query(filters)}`),

  // Only registrations that have uploaded a consent letter are listed
  consents: (status?: ConsentStatus) => get<ConsentSummary[]>(`/admin/consents${query({ status })}`),
  reviewConsent: (registrationId: string, body: { status: "APPROVED" | "REJECTED"; reason?: string }) =>
    write<ConsentSummary>("PUT", `/admin/registrations/${encodeURIComponent(registrationId)}/consent`, body),

  whatsappGroups: (filters: { collegeId?: number; batchId?: number } = {}) =>
    get<WhatsappGroup[]>(`/admin/whatsapp-groups${query(filters)}`),
  createWhatsappGroup: (body: WhatsappGroupInput) => write<WhatsappGroup>("POST", "/admin/whatsapp-groups", body),
  updateWhatsappGroup: (id: number, body: WhatsappGroupInput) =>
    write<WhatsappGroup>("PUT", `/admin/whatsapp-groups/${id}`, body),
  deleteWhatsappGroup: (id: number) => write<{ message: string }>("DELETE", `/admin/whatsapp-groups/${id}`),
  // Emails the link to paid students of the group's college and batch; `resend` includes those already sent
  sendWhatsappLinks: (id: number, resend: boolean) =>
    write<{ message: string }>("POST", `/admin/whatsapp-groups/${id}/send-pending${query({ resend: String(resend) })}`),

  // Creates another administrator. The response carries that new account's token, which the
  // dashboard deliberately ignores so the signed-in admin's session is not replaced.
  createAdministrator: (body: { fullName: string; email: string; mobileNo: string; password: string }) =>
    write<{ name: string; email: string; role: string }>("POST", "/admin/users/create", body),
};
