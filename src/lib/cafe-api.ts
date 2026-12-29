import { request } from "./auth-api";
import { fetchStudentPage, query, type StudentFilters, type StudentPage } from "./student-page";

// Cyber cafe endpoints (API guide, sections 8 and 9.6).
//   CYBER_CAFE:   GET /cyber-cafe/summary, GET /cyber-cafe/students (only that cafe's own students)
//   SUPER_ADMIN:  GET /admin/cyber-cafes/summary, GET /admin/cyber-cafes?search=, GET /admin/cyber-cafes/{id},
//                 GET /admin/students?cyberCafeId={id} (a cafe's students),
//                 PUT /admin/cyber-cafes/{id}/verify (approve), PUT /admin/cyber-cafes/{id}/unverify (reject or suspend)

export interface CyberCafe {
  cyberCafeId: string;
  shopName: string;
  ownerName?: string;
  mobileNo?: string;
  email?: string;
  address?: string;
  // Approved by a super admin. Not approved + a note = rejected or suspended, the note being the reason.
  isVerified?: boolean;
  verifiedAt?: string;
  verificationNote?: string;
  isActive?: boolean;
  joinedAt?: string;
  totalStudents?: number;
  paidStudents?: number;
  pendingStudents?: number;
  cancelledStudents?: number;
  // Cash payments: allowed by a super admin, up to cashLimit of cash held (unsettledCash) at a time
  cashAllowed?: boolean;
  cashLimit?: number | null;
  unsettledCash?: number | null;
}

// GET /cyber-cafe/summary
export interface CafeSummary {
  cyberCafeId?: string;
  shopName?: string;
  ownerName?: string;
  isVerified?: boolean;
  verificationNote?: string;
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
  pendingCyberCafes?: number;
  activeCyberCafes: number;
  cyberCafesWithStudents: number;
  cyberCafesWithoutStudents: number;
  studentsByCyberCafes: Counts;
  selfRegisteredStudents: Counts;
  allStudents: Counts;
}

const get = <T>(path: string) => request<T>(path, undefined, true);

export type CafeApproval = "APPROVED" | "PENDING" | "NOT_APPROVED";

// undefined when the backend does not report it
export const cafeApproval = (cafe: { isVerified?: boolean; verificationNote?: string }): CafeApproval | undefined =>
  cafe.isVerified == null ? undefined : cafe.isVerified ? "APPROVED" : cafe.verificationNote?.trim() ? "NOT_APPROVED" : "PENDING";

export const cafeApi = {
  summary: () => get<CafeSummary>("/cyber-cafe/summary"),
  // Filters: search, status, university/college/course/batch ids, page (0-based), size
  students: (filters: StudentFilters): Promise<StudentPage> => fetchStudentPage("/cyber-cafe/students", filters),
};

export const adminCafeApi = {
  summary: () => get<AdminCafeSummary>("/admin/cyber-cafes/summary"),
  // Not paged: every cafe in one answer. verified: "true" = approved, "false" = waiting or suspended, omitted = all
  list: (filters: { search?: string; verified?: string } = {}) => get<CyberCafe[]>(`/admin/cyber-cafes${query(filters)}`),
  one: (cyberCafeId: string) => get<CyberCafe>(`/admin/cyber-cafes/${encodeURIComponent(cyberCafeId)}`),
  // The remark is optional. The owner is emailed by the backend.
  approve: (cyberCafeId: string, note?: string) =>
    request<CyberCafe>(`/admin/cyber-cafes/${encodeURIComponent(cyberCafeId)}/verify`, { method: "PUT", ...(note ? { body: JSON.stringify({ note }) } : {}) }, true),
  // Rejects a new cafe or suspends an approved one; the cafe sees the reason (at most 500 characters)
  suspend: (cyberCafeId: string, note: string) =>
    request<CyberCafe>(`/admin/cyber-cafes/${encodeURIComponent(cyberCafeId)}/unverify`, { method: "PUT", body: JSON.stringify({ note }) }, true),
};
