import { API_BASE_URL } from "../constants/api";
import { cached, invalidate } from "./cache";
import { loadSession, type AccountRole } from "./session";

export interface AuthResponse {
  token: string;
  userId: string;
  name: string;
  email: string;
  role: AccountRole;
  // Returned by student registration and student login
  registrationId?: string;
  studentId?: string;
  // Cyber cafe login and sign-up: false until a super admin approves the cafe (and again after a suspension)
  cyberCafeVerified?: boolean;
}

export interface StudentDetails {
  id: string;
  fullName: string;
  fatherName: string;
  mobileNo: string;
  gender: "MALE" | "FEMALE" | "OTHER";
  email: string;
  collegeId: number;
  degree: string;
  department: string;
  // The department to show ("B.Sc", or the typed name for Others); `department` is the code
  departmentName?: string;
  // Free text, only present when the department is "Others"
  departmentOther?: string;
  semester?: number;
  academicSession: string;
  majorSubject: string;
  registrationNumber: string;
  collegeRollNumber: string;
  batchId: number;
  courseId: number;
  collegeAddress?: string;
  city?: string;
  state?: string;
  pincode?: string;
  // Backend registration number of the internship (not the university registration number)
  internshipRegistrationNumber?: string;
  universityName?: string;
  collegeName?: string;
  courseName?: string;
  batchName?: string;
  fee?: number;
  // What the student pays: the college's special fee or the batch fee, fixed at registration
  payableAmount?: number;
  paymentStatus?: string;
  // UPI (online, Razorpay) or CASH
  paymentMethod?: string;
  paymentId?: string;
  registrationDate?: string;
  universityCode?: string;
  collegeCode?: string;
  courseCode?: string;
  // Issued by the backend once the registration is paid (see AcceptanceLetterResponse)
  letterNumber?: string;
  acceptanceDate?: string;
  registrationId?: string;
  registrationStatus?: string;
  // Internship period and hours, shown on the completion certificate
  batchStartDate?: string;
  batchEndDate?: string;
  totalDurationHours?: number;
  // From the issued letter: the QR code points at verificationUrl (set by the backend)
  verificationCode?: string;
  verificationUrl?: string;
  hasPhoto?: boolean;
  photoUrl?: string;
}

// Shape actually returned by GET /student/me and GET /student/{id}
// (id accepts either the auth userId or the studentId; unknown id -> 400).
export interface StudentApiResponse extends Partial<
  Omit<StudentDetails, "id" | "fullName" | "registrationNumber">
> {
  studentId?: string;
  studentName?: string;
  studentRegistrationNumber?: string;
  id?: string;
  fullName?: string;
  registrationNumber?: string;
  verified?: boolean;
}

export function toStudentDetails(
  raw: StudentApiResponse | null,
): Partial<StudentDetails> & { verified?: boolean } {
  const { studentId, studentName, studentRegistrationNumber, ...rest } =
    raw ?? {};
  return {
    ...rest,
    id: studentId ?? rest.id,
    fullName: studentName ?? rest.fullName,
    registrationNumber: studentRegistrationNumber ?? rest.registrationNumber,
  };
}

// GET /public/acceptance-letters/verify/{code} (no login). Fields with no value are left out; the mobile number is
// masked and there is no email or id. 404 = unknown code, valid:false = registration cancelled after the letter was issued.
export interface LetterVerification {
  valid: boolean;
  status?: string;
  message?: string;
  letterNumber?: string;
  issuedAt?: string;
  studentName?: string;
  // A path from the server root; shown directly in an <img>
  photoUrl?: string;
  mobileNo?: string;
  fatherName?: string;
  gender?: string;
  registrationNumber?: string;
  collegeRollNumber?: string;
  degree?: string;
  department?: string;
  semester?: number;
  academicSession?: string;
  majorSubject?: string;
  collegeName?: string;
  collegeCode?: string;
  district?: string;
  universityName?: string;
  courseName?: string;
  batchName?: string;
  startDate?: string;
  endDate?: string;
  durationDays?: number;
  theoryDurationHours?: number;
  practicalDurationHours?: number;
  reportPreparationHours?: number;
  totalDurationHours?: number;
  internshipStatus?: string;
}

// Shape of GET /acceptance-letters/me and POST /acceptance-letters/registrations/{id}
export interface AcceptanceLetter {
  letterNumber: string;
  sequenceNumber?: number;
  generatedAt?: string;
  registrationId?: string;
  studentId?: string;
  registrationStatus?: string;
  studentName?: string;
  fatherName?: string;
  studentRegistrationNumber?: string;
  collegeName?: string;
  academicSession?: string;
  majorSubject?: string;
  batchStartDate?: string;
  batchEndDate?: string;
  totalDurationHours?: number;
  verificationCode?: string;
  verificationUrl?: string;
  hasPhoto?: boolean;
  photoUrl?: string;
}

// POST /auth/register/student. When GET /public/config says emailVerificationRequired, the email must have been
// verified first (see registrationEmailApi) and its token is sent; otherwise there is no token.
// A cyber cafe registers a student by sending its own bearer token with this request.
export interface StudentRegistrationPayload {
  fullName: string;
  email: string;
  emailVerificationToken?: string;
  mobileNo: string;
  password: string;
  confirmPassword: string;
  collegeId: number;
  fatherName: string;
  gender: "MALE" | "FEMALE" | "OTHER";
  degree: string;
  department: string;
  departmentOther: string | null;
  semester: number;
  academicSessionId: number;
  majorSubjectId: number;
  registrationNumber: string;
  collegeRollNumber: string;
  batchId: number;
  termsAccepted: boolean;
}

// GET /auth/register/check: which of the given values are already taken
export interface RegistrationAvailability {
  available: boolean;
  emailExists?: boolean;
  mobileNoExists?: boolean;
  registrationNumberExists?: boolean;
  collegeRollNumberExists?: boolean;
  // field name -> reason, e.g. { mobileNo: "Mobile number is already registered" }
  messages?: Record<string, string>;
}

// POST /auth/register/cybercafe. The email must have been verified first (see registrationEmailApi).
export interface CyberCafeRegistrationPayload {
  shopName: string;
  ownerName: string;
  address: string;
  email: string;
  emailVerificationToken: string;
  mobileNo: string;
  password: string;
  confirmPassword: string;
}

// POST /payment/create-order
export interface CreateOrderResponse {
  orderId: string;
  amount: number;
  currency: string;
  razorpayKeyId: string;
  receiptNumber: string;
  registrationId: string;
}

// POST /payment/verify
export interface PaymentVerificationResponse {
  status: "SUCCESS" | "FAILED" | "ERROR";
  verified: boolean;
  message: string;
}

export interface MasterUniversity {
  id: number;
  name: string;
  code: string;
}

export interface MasterDistrict {
  id: number;
  name: string;
}

export interface MasterCollege {
  id: number;
  name: string;
  code?: string;
  city?: string;
  state?: string;
  university?: { id: number; name: string; code?: string };
  district?: { id: number; name: string };
  // One fee for every course and batch of this college; null / absent = the batch fee
  specialFee?: number | null;
}

// "S. K. College, Thatiya (SKC)": the code tells apart colleges with similar names
export const collegeLabel = (college: Pick<MasterCollege, "name" | "code">) =>
  college.code ? `${college.name} (${college.code})` : college.name;

// GET /public/config
export interface PublicConfig {
  // false = registration has no email code step and sends no emailVerificationToken
  emailVerificationRequired: boolean;
}

export interface InternshipCourse {
  id: number;
  name: string;
  code: string;
  description?: string;
  totalDurationHours?: number;
}

export interface InternshipBatch {
  id: number;
  batchName: string;
  startDate?: string;
  endDate?: string;
  // Registration window, India time without a zone ("2026-12-31T23:59:00"); empty = no limit on that side
  registrationStartDate?: string;
  registrationEndDate?: string;
  fee: number;
  status: string;
  // Daily class time ("HH:mm", India time), the default entry and exit time of the attendance
  classStartTime?: string;
  classEndTime?: string;
  // Signs the attendance sheet
  supervisorName?: string;
  course?: InternshipCourse;
}

// GET /public/master/degrees
export interface MasterDegree {
  code: string;
  label: string;
  maxSemester: number;
}

// GET /public/master/departments?degree=
export interface MasterDepartment {
  code: string;
  label: string;
  degree: string;
}

// GET /public/master/academic-sessions (name looks like 2023-2027)
export interface MasterAcademicSession {
  id: number;
  name: string;
  isActive?: boolean;
}

// GET /public/master/major-subjects
export interface MasterMajorSubject {
  id: number;
  name: string;
  isActive?: boolean;
}

interface ApiErrorPayload {
  message?: string;
  validationErrors?: Record<string, string>;
}

export interface MessageResult {
  message: string;
}

// POST /auth/register/email/verify-otp: the token is valid for 30 minutes and can be used once
export interface EmailVerificationResult extends Partial<MessageResult> {
  emailVerificationToken: string;
  expiresInMinutes?: number;
}

export class ApiError extends Error {
  // Per-field messages from the backend's validation response (field name -> message)
  readonly fieldErrors: Record<string, string>;

  constructor(
    message: string,
    readonly status: number,
    fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.fieldErrors = fieldErrors;
  }
}

// Spring Security rejects a missing/expired token or a wrong role before the controller runs,
// with an empty body, so those statuses get a readable message here.
function fallbackMessage(status: number): string {
  if (status === 401) return "Your session has expired. Please sign in again.";
  if (status === 403) return "You do not have permission to do this. Sign in with an account that has access.";
  if (status === 429) return "Too many requests. Please wait a moment and try again.";
  // The web server in front of the API can refuse a big upload before the API answers (no JSON message then)
  if (status === 413) return "The file is too large. Please choose a smaller file.";
  if (status >= 500) return "The server ran into a problem. Please try again in a moment.";
  return "Unable to complete your request. Please try again.";
}

// fetch() rejects (instead of returning a response) when the server cannot be reached at all:
// offline, DNS, CORS or a dropped connection. status 0 marks that case.
const UNREACHABLE = "Cannot reach the server. Check your internet connection and try again.";

async function send(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_BASE_URL}${path}`, init);
  } catch {
    throw new ApiError(UNREACHABLE, 0);
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const apiError = (await response.json().catch(() => null)) as ApiErrorPayload | null;
  const validationMessage = apiError?.validationErrors
    ? Object.values(apiError.validationErrors)[0]
    : undefined;
  return new ApiError(
    validationMessage ?? apiError?.message ?? fallbackMessage(response.status),
    response.status,
    apiError?.validationErrors ?? {},
  );
}

function bearer(auth: boolean | string): Record<string, string> {
  const token =
    typeof auth === "string"
      ? auth
      : auth
        ? localStorage.getItem("authToken")
        : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Auth is opt-in: public endpoints (login, registration, master data) never
// send a token. `auth: true` uses the stored session token; a string uses that token.
// A FormData body (file upload) is sent as multipart; the browser sets its Content-Type.
export async function request<T>(
  path: string,
  init?: RequestInit,
  auth: boolean | string = false,
): Promise<T> {
  const response = await send(path, {
    ...init,
    headers: {
      ...(typeof init?.body === "string" ? { "Content-Type": "application/json" } : {}),
      ...bearer(auth),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    if (auth === true) void checkSession(response.status);
    throw await toApiError(response);
  }
  return (await response.json().catch(() => null)) as T;
}

// Fired when the server no longer accepts the stored token; App listens and signs the user out
export const SESSION_EXPIRED_EVENT = "ficus:session-expired";

// A call each role is always allowed to make. UNIVERSITY_ADMIN has none, so only its token's expiry is checked.
const OWN_PATH: Partial<Record<AccountRole, string>> = {
  SUPER_ADMIN: "/admin/master/districts",
  STUDENT: "/student/me",
  CYBER_CAFE: "/cyber-cafe/summary",
};

let sessionCheck: Promise<void> | null = null;

// 401 = the token is not accepted. The live server answers 403 for that too, the same as for a missing permission,
// so after a 403 the role's own call is tried: refused as well = the token is dead, otherwise the user stays signed in.
function checkSession(status: number): Promise<void> {
  const signOut = () => void window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
  const token = localStorage.getItem("authToken");
  if (status === 401) signOut();
  // No token = already signed out (another call got here first)
  if (status !== 403 || !token) return Promise.resolve();
  sessionCheck ??= (async () => {
    const session = loadSession();
    if (!session) return signOut();
    const role = session.accountRole ?? (session.role === "student" ? "STUDENT" : session.role === "cyber-cafe" ? "CYBER_CAFE" : undefined);
    const path = role && OWN_PATH[role];
    if (!path) return;
    const { status: own } = await send(path, { headers: { Authorization: `Bearer ${token}` } });
    // Ignore the answer if someone signed in again meanwhile
    if ((own === 401 || own === 403) && localStorage.getItem("authToken") === token) signOut();
  })()
    .catch(() => undefined) // unreachable server: not a reason to sign out
    .finally(() => {
      sessionCheck = null;
    });
  return sessionCheck;
}

// For endpoints that return a file (e.g. the consent letter) instead of JSON
export async function requestBlob(path: string, auth: boolean | string = true): Promise<Blob> {
  const response = await send(path, { headers: bearer(auth) });
  if (!response.ok) {
    if (auth === true) void checkSession(response.status);
    throw await toApiError(response);
  }
  return response.blob();
}

const post = <T>(path: string, body: unknown, auth?: boolean | string) =>
  request<T>(path, { method: "POST", body: JSON.stringify(body) }, auth);

export const authApi = {
  login: (emailOrMobile: string, password: string) =>
    post<AuthResponse>("/auth/login", { emailOrMobile, password }),
  // Pass `useStoredSession` only when a cyber cafe registers a student: the backend
  // links the registration to the signed-in cafe from the bearer token.
  registerStudent: (
    payload: StudentRegistrationPayload,
    useStoredSession = false,
  ) => post<AuthResponse>("/auth/register/student", payload, useStoredSession),
  // Reports which of the values are already registered (email, mobile, university registration
  // number, college roll number within the college). Every parameter is optional.
  checkAvailability: (values: {
    email?: string;
    mobileNo?: string;
    registrationNumber?: string;
    collegeRollNumber?: string;
    collegeId?: number;
  }) => {
    const search = new URLSearchParams();
    Object.entries(values).forEach(([key, value]) => {
      if (value !== undefined && value !== "") search.set(key, String(value));
    });
    return request<RegistrationAvailability>(`/auth/register/check?${search}`);
  },
  registerCyberCafe: (payload: CyberCafeRegistrationPayload) =>
    post<AuthResponse>("/auth/register/cybercafe", payload),
  // `authToken` lets a cyber cafe load a freshly registered student's details
  // with that student's token without replacing the cafe's own session.
  getStudentDetails: (authToken?: string) =>
    request<StudentApiResponse>(
      "/student/me",
      undefined,
      authToken ?? true,
    ).then(toStudentDetails),
  // Public QR verification (no login): 404 "This QR code is not valid" for an unknown id
  verifyLetter: (code: string) =>
    request<LetterVerification>(`/public/acceptance-letters/verify/${encodeURIComponent(code)}`),
  getStudentById: (studentId: string) =>
    request<StudentApiResponse>(
      `/student/${encodeURIComponent(studentId)}`,
      undefined,
      true,
    ).then(toStudentDetails),
};

// Email verification BEFORE registering: the code is emailed, verifying it returns the
// emailVerificationToken that POST /auth/register/student and /auth/register/cybercafe require. 409 = the email is already
// registered, 429 = wait for the resend cooldown.
export const registrationEmailApi = {
  sendCode: (email: string) =>
    post<MessageResult>("/auth/register/email/send-otp", { email }),
  verifyCode: (email: string, otp: string) =>
    post<EmailVerificationResult>("/auth/register/email/verify-otp", { email, otp }),
};

// Email verification for an existing account whose email is not verified yet (accounts created
// before the pre-registration check). New registrations are already verified. These endpoints are public.
export const emailVerificationApi = {
  sendCode: (email: string) =>
    post<MessageResult>("/auth/email/send-otp", { email }),
  verifyCode: (email: string, otp: string) =>
    post<MessageResult>("/auth/email/verify-otp", { email, otp }),
};

// Forgot password: request a code, then reset with code + new password in one call.
export const passwordResetApi = {
  requestCode: (email: string) =>
    post<MessageResult>("/auth/password/forgot", { email }),
  reset: (payload: {
    email: string;
    otp: string;
    newPassword: string;
    confirmPassword: string;
  }) => post<MessageResult>("/auth/password/reset", payload),
};

// Razorpay order flow: the registration must exist before an order can be created.
export const paymentApi = {
  createOrder: (registrationId: string, authToken?: string) =>
    post<CreateOrderResponse>(
      "/payment/create-order",
      { registrationId },
      authToken ?? true,
    ),
  verify: (
    payload: {
      registrationId: string;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    },
    authToken?: string,
  ) =>
    post<PaymentVerificationResponse>(
      "/payment/verify",
      payload,
      authToken ?? true,
    ),
};

export const acceptanceLetterApi = {
  // 404 until the registration is paid and the letter has been issued
  getMine: (authToken?: string) =>
    request<AcceptanceLetter>(
      "/acceptance-letters/me",
      undefined,
      authToken ?? true,
    ),
  // Creates the letter the first time and returns the same one afterwards. Two letters issued at the same moment
  // answer 409 "Busy" (or 500): the call is retried once after a second, as the API guide says.
  generate: async (registrationId: string, authToken?: string): Promise<AcceptanceLetter> => {
    const call = () =>
      request<AcceptanceLetter>(`/acceptance-letters/registrations/${encodeURIComponent(registrationId)}`, { method: "POST" }, authToken ?? true);
    try {
      return await call();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.status >= 500)) {
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
        return call();
      }
      throw err;
    }
  },
  // Owner student, the registering cafe or an admin; 404 until the letter is issued
  getByRegistration: (registrationId: string, authToken?: string) =>
    request<AcceptanceLetter>(
      `/acceptance-letters/registrations/${encodeURIComponent(registrationId)}`,
      undefined,
      authToken ?? true,
    ),
};

export type ConsentStatus = "PENDING" | "APPROVED" | "REJECTED";

// Shape of the consent endpoints (student status/upload and the admin list/review).
// consentStatus is PENDING even before anything is uploaded, so check consentUploaded first.
export interface ConsentSummary {
  registrationId: string;
  studentName?: string;
  email?: string;
  mobileNo?: string;
  collegeId?: number;
  batchId?: number;
  registrationStatus?: string;
  consentStatus?: ConsentStatus;
  consentUploaded?: boolean;
  rejectionReason?: string;
  reviewedAt?: string;
}

const consentPath = (registrationId: string) =>
  `/student/registrations/${encodeURIComponent(registrationId)}/consent`;

// Allowed for the student, the cafe that registered them, and admins (SUPER_ADMIN or UNIVERSITY_ADMIN)
export const consentApi = {
  status: (registrationId: string, authToken?: string) =>
    request<ConsentSummary>(`${consentPath(registrationId)}/status`, undefined, authToken ?? true),
  // `approve` (SUPER_ADMIN uploading for the student) approves the new file in the same step
  upload: (registrationId: string, file: File, authToken?: string, approve = false) => {
    const body = new FormData();
    body.append("file", file);
    return request<ConsentSummary>(`${consentPath(registrationId)}${approve ? "?approve=true" : ""}`, { method: "POST", body }, authToken ?? true);
  },
  download: (registrationId: string, authToken?: string) =>
    requestBlob(consentPath(registrationId), authToken ?? true),
};

// POST /student/registrations/{id}/photo and GET .../photo/status. canChange is false once the letter is issued.
export interface PhotoStatus {
  registrationId?: string;
  studentId?: string;
  hasPhoto: boolean;
  // A path from the server root; absent when there is no photo
  photoUrl?: string;
  photoUploadedAt?: string;
  canChange?: boolean;
}

const photoPath = (registrationId: string) => `/student/registrations/${encodeURIComponent(registrationId)}/photo`;

// The student, the cafe that registered them and admins can use these; the photo itself needs the token
export const photoApi = {
  status: (registrationId: string, authToken?: string) =>
    request<PhotoStatus>(`${photoPath(registrationId)}/status`, undefined, authToken ?? true),
  upload: (registrationId: string, file: File, authToken?: string) => {
    const body = new FormData();
    body.append("file", file, "photo.jpg");
    return request<PhotoStatus>(photoPath(registrationId), { method: "POST", body }, authToken ?? true);
  },
  // photoUrl comes from the backend as "/api/…" (a path from the server root); API paths here are relative to /api
  download: (photoUrl: string, authToken?: string) => requestBlob(photoUrl.replace(/^\/api(?=\/)/, ""), authToken ?? true),
};

export interface StudentGroup {
  groupName: string;
  groupUrl: string;
}

// Only after the payment is confirmed: 400 before that, 404 while no group exists for the college and batch
export const whatsappGroupApi = {
  forRegistration: (registrationId: string, authToken?: string) =>
    request<StudentGroup>(
      `/student/registrations/${encodeURIComponent(registrationId)}/whatsapp-group`,
      undefined,
      authToken ?? true,
    ),
};

// Public master data is cached (see lib/cache.ts); callers always get fresh-enough lists without
// repeating the request on every screen.
export const masterDataApi = {
  universities: () =>
    cached("universities", () => request<MasterUniversity[]>("/public/master/universities")),
  districts: () => cached("districts", () => request<MasterDistrict[]>("/public/master/districts")),
  colleges: (universityId: number, districtId: number) =>
    cached(`colleges:${universityId}:${districtId}`, () =>
      request<MasterCollege[]>(
        `/public/master/colleges?universityId=${encodeURIComponent(universityId)}&districtId=${encodeURIComponent(districtId)}`,
      ),
    ),
  // Matches the college name, code or town (dots and spaces are ignored), inside a university + district when given
  searchColleges: (search: string, universityId?: number, districtId?: number) => {
    const scope = universityId && districtId ? `&universityId=${encodeURIComponent(universityId)}&districtId=${encodeURIComponent(districtId)}` : "";
    return cached(`colleges:search:${search.trim().toLowerCase()}${scope}`, () =>
      request<MasterCollege[]>(`/public/master/colleges?search=${encodeURIComponent(search.trim())}${scope}`),
    );
  },
  courses: () => cached("courses", () => request<InternshipCourse[]>("/public/master/courses")),
  degrees: () => cached("degrees", () => request<MasterDegree[]>("/public/master/degrees")),
  departments: (degree: string) =>
    cached(`departments:${degree}`, () =>
      request<MasterDepartment[]>(`/public/master/departments?degree=${encodeURIComponent(degree)}`),
    ),
  semesters: (degree: string) =>
    cached(`semesters:${degree}`, () =>
      request<number[]>(`/public/master/semesters?degree=${encodeURIComponent(degree)}`),
    ),
  academicSessions: () =>
    cached("academicSessions", () => request<MasterAcademicSession[]>("/public/master/academic-sessions")),
  majorSubjects: () =>
    cached("majorSubjects", () => request<MasterMajorSubject[]>("/public/master/major-subjects")),
  // Only batches that can be joined right now. A batch opens, closes or fills up at any moment, so the registration
  // form reads the list with freshBatches.
  // With a college, each batch's `fee` is the fee for that college (its special fee, else the batch fee)
  batches: (courseId: number, collegeId?: number) =>
    cached(`batches:${courseId}:${collegeId ?? ""}`, () =>
      request<InternshipBatch[]>(
        `/public/master/batches?courseId=${encodeURIComponent(courseId)}${collegeId ? `&collegeId=${encodeURIComponent(collegeId)}` : ""}`,
      ),
    ),
  freshBatches: (courseId: number, collegeId?: number): Promise<InternshipBatch[]> => {
    invalidate(`batches:${courseId}:${collegeId ?? ""}`);
    return masterDataApi.batches(courseId, collegeId);
  },
  // Registration has an email code step only when this says so. An older backend has no such endpoint (404):
  // it always needs the code.
  config: () =>
    cached("publicConfig", () =>
      request<PublicConfig>("/public/config").catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 404) return { emailVerificationRequired: true };
        throw error;
      }),
    ),
};
