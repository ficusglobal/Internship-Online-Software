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

// The backend allows page sizes 1-200, so a bigger page (500) is read as several requests of CHUNK rows
const MAX_SERVER_SIZE = 200;
const CHUNK = 100;

// One page of a student list from `path`, whatever its size: sizes up to 200 are one request; 500 is five
// requests of 100 that are put together (the first one reports the totals).
export async function fetchStudentPage(path: string, filters: StudentFilters): Promise<StudentPage> {
  const { page = 0, size = 10, ...rest } = filters;
  const one = async (pageNumber: number, pageSize: number) =>
    toStudentPage(await request<unknown>(`${path}${query({ ...rest, page: pageNumber, size: pageSize })}`, undefined, true), pageSize);

  if (size <= MAX_SERVER_SIZE) return one(page, size);

  const parts = Math.ceil(size / CHUNK);
  const results = await Promise.all(Array.from({ length: parts }, (_, index) => one(page * parts + index, CHUNK)));
  const total = results[0].total;
  return {
    rows: results.flatMap((result) => result.rows),
    total,
    totalPages: total !== undefined ? Math.max(1, Math.ceil(total / size)) : undefined,
    clientPaged: false,
  };
}
