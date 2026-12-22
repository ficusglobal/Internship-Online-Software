import { masterDataApi } from "../../lib/auth-api";

export interface CatalogCourse {
  id: number;
  name: string;
  code: string;
  description: string;
  hours?: number;
}

// The public course list with what a visitor needs to choose: description and hours (batch dates are not shown).
// The call is public (no login) and cached for 5 minutes (lib/cache.ts).
export async function loadCatalog(): Promise<CatalogCourse[]> {
  const courses = await masterDataApi.courses();
  const rows = await Promise.all(
    courses.map(async (course) => {
      return {
        id: course.id,
        name: course.name,
        code: course.code,
        description: course.description?.trim() || "",
        hours: course.totalDurationHours || undefined,
      } satisfies CatalogCourse;
    }),
  );
  return rows;
}
