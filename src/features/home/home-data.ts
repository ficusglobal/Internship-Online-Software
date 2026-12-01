import { masterDataApi } from "../../lib/auth-api";

export interface CatalogCourse {
  id: number;
  name: string;
  code: string;
  description: string;
  hours?: number;
  // The lowest fee among the open batches (all batches when none is open); undefined when there is no batch yet
  fee?: number;
  // Start date of the nearest open batch
  nextStart?: string;
}

// The public course list with what a visitor needs to choose: description, hours, fee and the next batch.
// Both calls are public (no login) and cached for 5 minutes (lib/cache.ts).
export async function loadCatalog(): Promise<CatalogCourse[]> {
  const courses = await masterDataApi.courses();
  const rows = await Promise.all(
    courses.map(async (course) => {
      const batches = await masterDataApi.batches(course.id).catch(() => []);
      const open = batches.filter((batch) => batch.status === "OPEN");
      const pool = open.length > 0 ? open : batches;
      const fee = pool.length > 0 ? Math.min(...pool.map((batch) => Number(batch.fee))) : undefined;
      const nextStart = [...open].map((batch) => batch.startDate).filter((date): date is string => Boolean(date)).sort()[0];
      return {
        id: course.id,
        name: course.name,
        code: course.code,
        description: course.description?.trim() || "",
        hours: course.totalDurationHours || undefined,
        fee,
        nextStart,
      } satisfies CatalogCourse;
    }),
  );
  return rows;
}
