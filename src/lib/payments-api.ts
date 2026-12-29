import { request } from "./auth-api";
import { query } from "./student-page";

// Payments (Frontend update guide, sections 4 and 6). Methods are only UPI (every online / Razorpay payment)
// and CASH (every offline payment). Amounts, dates and receipt numbers of cash are set by the server.
//   CYBER_CAFE:   GET /cyber-cafe/payments, POST /cyber-cafe/registrations/{id}/cash-payment
//   SUPER_ADMIN:  POST /admin/registrations/{id}/cash-payment, POST /admin/payments/{id}/cancel, GET /admin/payments,
//                 PUT /admin/cyber-cafes/{id}/cash-permission, POST /admin/cyber-cafes/{id}/settle

export type PaymentMethod = "UPI" | "CASH";
export type PaymentState = "PAID" | "CREATED" | "FAILED" | "CANCELLED";

// One row of GET /admin/payments and of the cafe's payment list. Fields with no value are left out or null.
export interface PaymentRow {
  paymentId: string;
  registrationId?: string;
  studentName?: string;
  universityRegistrationNumber?: string;
  collegeCode?: string;
  batchName?: string;
  amount?: number;
  paymentMethod?: PaymentMethod | string;
  status?: PaymentState | string;
  receiptNumber?: string;
  paidAt?: string;
  collectedBy?: string;
  collectedByName?: string;
  cyberCafeId?: string;
  cyberCafeName?: string;
  settledAt?: string | null;
  settlementReference?: string | null;
  notes?: string;
}

// Answer of both cash-payment calls
export interface CashPaymentResult {
  paymentId?: string;
  registrationId?: string;
  amount?: number;
  receiptNumber?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  paidAt?: string;
  settled?: boolean;
  registrationStatus?: string;
  message?: string;
}

// GET /cyber-cafe/payments
export interface CafeCashInfo {
  cashAllowed: boolean;
  cashLimit?: number | null;
  // Cash the cafe holds and has not handed over yet
  unsettledCash?: number | null;
  remainingLimit?: number | null;
  payments?: PaymentRow[];
}

export interface PaymentFilters {
  method?: string;
  status?: string;
  collectorType?: string;
  settled?: string;
  cyberCafeId?: string;
  collectedBy?: string;
  // "YYYY-MM-DD", the payment date
  fromDate?: string;
  toDate?: string;
}

export interface AdminCashInput {
  // The paper receipt-book number; empty = created by the server
  receiptNumber?: string;
  // "YYYY-MM-DD": today or earlier, not before the registration date; empty = today
  paidDate?: string;
  note?: string;
}

export interface SettleResult {
  settledPaymentIds?: string[];
  settledAmount?: number;
  unsettledCash?: number;
}

const id = encodeURIComponent;
const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: "POST", ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, true);
// Leaves out empty strings, so an optional field the user did not fill in is not sent
const filled = <T extends object>(body: T): Partial<T> =>
  Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined && value !== "")) as Partial<T>;

export const cafePaymentApi = {
  info: () => request<CafeCashInfo>("/cyber-cafe/payments", undefined, true),
  // Only the cafe's own unpaid students with a consent letter that is not rejected, within the cash limit
  acceptCash: (registrationId: string, note?: string) =>
    post<CashPaymentResult>(`/cyber-cafe/registrations/${id(registrationId)}/cash-payment`, note?.trim() ? { note: note.trim() } : {}),
};

export const adminPaymentApi = {
  // At most 2000 rows, newest first; every filter is optional
  list: (filters: PaymentFilters = {}) => request<PaymentRow[]>(`/admin/payments${query(filters as Record<string, string | undefined>)}`, undefined, true),
  // No amount: it is always the student's payable amount
  acceptCash: (registrationId: string, body: AdminCashInput) =>
    post<CashPaymentResult>(`/admin/registrations/${id(registrationId)}/cash-payment`, filled(body)),
  // 409 once the acceptance letter is issued
  cancel: (paymentId: string, reason: string) => post<PaymentRow>(`/admin/payments/${id(paymentId)}/cancel`, { reason }),
  // The cafe must be approved first; a limit is required when allowing
  setCashPermission: (cyberCafeId: string, body: { allowed: true; cashLimit: number } | { allowed: false }) =>
    request<unknown>(`/admin/cyber-cafes/${id(cyberCafeId)}/cash-permission`, { method: "PUT", body: JSON.stringify(body) }, true),
  // Without paymentIds every unsettled cash payment of the cafe is settled; the reference is required
  settle: (cyberCafeId: string, reference: string, paymentIds?: string[]) =>
    post<SettleResult>(`/admin/cyber-cafes/${id(cyberCafeId)}/settle`, paymentIds?.length ? { paymentIds, reference } : { reference }),
};

export const formatRupees = (amount?: number | null) =>
  amount == null || Number.isNaN(Number(amount))
    ? "—"
    : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(Number(amount));

// "Online (UPI)" / "Cash"
export const methodLabel = (method?: string) => (method === "CASH" ? "Cash" : method === "UPI" ? "Online (UPI)" : method ?? "—");
