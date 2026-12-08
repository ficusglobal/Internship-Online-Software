import { request } from "./auth-api";

// Student lists: GET /admin/students (SUPER_ADMIN) and GET /cyber-cafe/students (the signed-in cafe) answer with
// the same page: { content[], page, size, totalElements, totalPages }. Fields with no value are left out.

export interface CafeSummaryRef {
  cyberCafeId?: string;
  shopName?: string;
  ownerName?: string;
  mobileNo?: string;
  email?: string;
  address?: string;
  isVerified?: boolean;
  isActive?: boolean;
  joinedAt?: string;
}

// One row of a student list (same field names as GET /student/{id})
export interface AdminStudentRow {
  studentId?: string;
  studentName?: string;
  email?: string;
  mobileNo?: string;
  fatherName?: string;
  gender?: string;
  registrationId?: string;
  // ENROLLED (paid), REGISTERED (payment pending), CANCELLED
  registrationStatus?: string;
  // PAID / PENDING / CANCELLED
  paymentStatus?: string;
  payableAmount?: number;
  consentStatus?: string;
  registeredAt?: string;
  // SELF or CYBER_CAFE
  registeredBy?: string;
  registeredByCyberCafe?: string;
  cyberCafe?: CafeSummaryRef;
  hasPhoto?: boolean;
  photoUrl?: string;
  // The university registration number (older responses called it studentRegistrationNumber)
  registrationNumber?: string;
  studentRegistrationNumber?: string;
  collegeRollNumber?: string;
  universityName?: string;
  collegeName?: string;
  collegeCode?: string;
  courseName?: string;
  batchName?: string;
  academicSession?: string;
  degree?: string;
  department?: string;
  semester?: number;
  majorSubject?: string;
}

export interface StudentFilters {
  // Part of the name, email or mobile (admin: also the cafe's shop name)
  search?: string;
  // ENROLLED, REGISTERED, CANCELLED (omit for all)
  status?: string;
  // Admin only: SELF or CYBER_CAFE
  registeredBy?: string;
  cyberCafeId?: string;
  universityId?: number;
  collegeId?: number;
  courseId?: number;
  batchId?: number;
  majorSubjectId?: number;
  // Registered on or after / on or before this day (YYYY-MM-DD, India time); either can be sent alone
  fromDate?: string;
  toDate?: string;
  // 0-based
  page?: number;
  size?: number;
}

export interface StudentPage {
  rows: AdminStudentRow[];
  // Total matches when the backend reports it
  total?: number;
  totalPages?: number;
  // True when the backend returned a plain list (no paging), which is then sliced locally
  clientPaged: boolean;
}

// Reads a student list answer: a Spring page, a plain array, or an object holding the array
export function toStudentPage(raw: unknown, size: number): StudentPage {
  if (Array.isArray(raw)) {
    return { rows: raw as AdminStudentRow[], total: raw.length, totalPages: Math.max(1, Math.ceil(raw.length / size)), clientPaged: true };
  }
  const body = (raw ?? {}) as Record<string, unknown>;
  const list = [body.content, body.items, body.students, body.data].find(Array.isArray) as AdminStudentRow[] | undefined;
  return {
    rows: list ?? [],
    total: typeof body.totalElements === "number" ? body.totalElements : undefined,
    totalPages: typeof body.totalPages === "number" ? body.totalPages : undefined,
    clientPaged: false,
  };
}

export function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, String(value));
  });
  const text = search.toString();
  return text ? `?${text}` : "";
}

// The backend allows page sizes 1-500 (API guide, 1 Dec 2026)
export const MAX_SERVER_SIZE = 500;

// One page of a student list from `path`
export async function fetchStudentPage(path: string, filters: StudentFilters): Promise<StudentPage> {
  const { page = 0, size = 10, ...rest } = filters;
  return toStudentPage(await request<unknown>(`${path}${query({ ...rest, page, size: Math.min(size, MAX_SERVER_SIZE) })}`, undefined, true), size);
}
