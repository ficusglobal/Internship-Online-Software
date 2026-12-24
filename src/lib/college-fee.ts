// Colleges whose students see a fixed convenience fee instead of the batch fee of the chosen course.
// Display only: the amount charged is the backend's Razorpay order (registration.payableAmount), so the
// backend must charge the same amount for these colleges.
// `name` is the college name in lower-case letters only, used when a screen has neither id nor code.
const COLLEGE_FEES: { id: number; code: string; name: string; fee: number }[] = [
  // R. L. S. R. M. D. College, Shivajinagar, Samastipur
  { id: 80, code: "RLSRMDC", name: "rlsrmdcollege", fee: 999 },
];

export interface FeeCollege {
  id?: number | string;
  code?: string;
  name?: string;
}

// The fixed fee of the college, if it has one
export function collegeFee(college?: FeeCollege): number | undefined {
  if (!college) return undefined;
  const code = college.code?.trim().toUpperCase();
  const name = college.name?.toLowerCase().replace(/[^a-z]/g, "");
  return COLLEGE_FEES.find(
    (item) =>
      (college.id != null && college.id !== "" && String(item.id) === String(college.id)) ||
      (code && item.code === code) ||
      (name && name.startsWith(item.name)),
  )?.fee;
}

// The fee shown to the student: the college's fixed fee, else the batch fee (unknown stays unknown)
export function displayFee(batchFee: number | undefined, college?: FeeCollege): number | undefined {
  return collegeFee(college) ?? batchFee;
}
