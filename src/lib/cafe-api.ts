import { request } from "./auth-api";
import { fetchStudentPage, query, type StudentFilters, type StudentPage } from "./student-page";

// Cyber cafe endpoints (API guide, sections 8 and 9.6).
//   CYBER_CAFE:   GET /cyber-cafe/summary, GET /cyber-cafe/students (only that cafe's own students)
//   SUPER_ADMIN:  GET /admin/cyber-cafes/summary, GET /admin/cyber-cafes?search=, GET /admin/cyber-cafes/{id},
//                 GET /admin/students?cyberCafeId={id} (a cafe's students)

export interface CyberCafe {
  cyberCafeId: string;
  shopName: string;
  ownerName?: string;
  mobileNo?: string;
  email?: string;
  address?: string;
  isVerified?: boolean;
  isActive?: boolean;
  joinedAt?: string;
  totalStudents?: number;
  paidStudents?: number;
  pendingStudents?: number;
  cancelledStudents?: number;
}

// GET /cyber-cafe/summary
export interface CafeSummary {
  cyberCafeId?: string;
  shopName?: string;
  ownerName?: string;
  isVerified?: boolean;
  totalStudents: number;
  paidStudents: number;
  pendingStudents: number;
  cancelledStudents: number;
}

interface Counts {
  total: number;
  paid: number;
  pending: number;
  cancelled: number;
}

// GET /admin/cyber-cafes/summary
export interface AdminCafeSummary {
  totalCyberCafes: number;
  verifiedCyberCafes: number;
  activeCyberCafes: number;
  cyberCafesWithStudents: number;
  cyberCafesWithoutStudents: number;
  studentsByCyberCafes: Counts;
  selfRegisteredStudents: Counts;
  allStudents: Counts;
}

const get = <T>(path: string) => request<T>(path, undefined, true);

export const cafeApi = {
  summary: () => get<CafeSummary>("/cyber-cafe/summary"),
  // Filters: search, status, university/college/course/batch ids, page (0-based), size
  students: (filters: StudentFilters): Promise<StudentPage> => fetchStudentPage("/cyber-cafe/students", filters),
};

export const adminCafeApi = {
  summary: () => get<AdminCafeSummary>("/admin/cyber-cafes/summary"),
  // Not paged: every cafe in one answer, most students first
  list: (search?: string) => get<CyberCafe[]>(`/admin/cyber-cafes${query({ search })}`),
  one: (cyberCafeId: string) => get<CyberCafe>(`/admin/cyber-cafes/${encodeURIComponent(cyberCafeId)}`),
};
