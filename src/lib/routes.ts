import type { SessionRole } from "./session";

// Every URL of the app. Hosting must rewrite unknown paths to index.html (SPA fallback).
export const paths = {
  home: "/",
  features: "/features",
  contact: "/contact",
  register: "/register",
  login: "/login",
  forgotPassword: "/forgot-password",
  adminLogin: "/admin/login",
  cafeLogin: "/cyber-cafe/login",
  cafeRegister: "/cyber-cafe/register",
  studentHome: "/student",
  studentLetter: "/student/acceptance-letter",
  // Shown right after a registration is paid: the button there generates / opens the acceptance letter
  studentPaymentSuccess: "/student/payment-success",
  // Public QR verification page; the QR code printed on every letter points here
  verifyBase: "/student/verify/acceptance-letter",
  verifyLetter: (code: string) => `/student/verify/acceptance-letter/${encodeURIComponent(code)}`,
  cafe: "/cyber-cafe",
  cafeSection: (section: string) => `/cyber-cafe/${section}`,
  cafeStudent: (studentId: string) => `/cyber-cafe/students/${encodeURIComponent(studentId)}`,
  admin: "/admin",
  adminSection: (section: string) => `/admin/${section}`,
  adminCafe: (cafeId: string) => `/admin/cafes/${encodeURIComponent(cafeId)}`,
  adminStudent: (studentId: string) => `/admin/students/${encodeURIComponent(studentId)}`,
};

export const homeFor = (role: SessionRole) =>
  role === "student" ? paths.studentHome : role === "cyber-cafe" ? paths.cafe : paths.admin;

export const loginFor = (role: SessionRole) =>
  role === "student" ? paths.login : role === "cyber-cafe" ? paths.cafeLogin : paths.adminLogin;

// After sign-in, return to the page that asked for it only if it belongs to the signed-in role
export function allowedReturn(role: SessionRole, from?: string): string | null {
  if (!from) return null;
  const prefix = homeFor(role);
  return from === prefix || from.startsWith(`${prefix}/`) ? from : null;
}
