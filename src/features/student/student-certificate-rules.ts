// The internship is over once its last day has passed (the end date itself still counts as a working day)
export function internshipIsOver(endDate?: string, now = new Date()): boolean {
  if (!endDate) return false;
  const end = new Date(`${endDate.slice(0, 10)}T23:59:59`);
  return !Number.isNaN(end.getTime()) && end.getTime() < now.getTime();
}
