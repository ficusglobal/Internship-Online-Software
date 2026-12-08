import { masterDataApi } from "../../lib/auth-api";

export interface CatalogCourse {
  id: number;
  name: string;
  code: string;
  description: string;
  hours?: number;
  // Start date of the nearest open batch
  nextStart?: string;
}

// The public course list with what a visitor needs to choose: description, hours and the next batch.
// Both calls are public (no login) and cached for 5 minutes (lib/cache.ts).
export async function loadCatalog(): Promise<CatalogCourse[]> {
  const courses = await masterDataApi.courses();
  const rows = await Promise.all(
    courses.map(async (course) => {
      const batches = await masterDataApi.batches(course.id).catch(() => []);
      const open = batches.filter((batch) => batch.status === "OPEN");
      const nextStart = [...open].map((batch) => batch.startDate).filter((date): date is string => Boolean(date)).sort()[0];
      return {
        id: course.id,
        name: course.name,
        code: course.code,
        description: course.description?.trim() || "",
        hours: course.totalDurationHours || undefined,
        nextStart,
      } satisfies CatalogCourse;
    }),
  );
  return rows;
}
