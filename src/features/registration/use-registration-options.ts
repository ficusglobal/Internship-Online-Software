import { useCallback, useEffect, useRef, useState } from "react";
import {
  masterDataApi,
  type InternshipBatch,
  type InternshipCourse,
  type MasterAcademicSession,
  type MasterCollege,
  type MasterDegree,
  type MasterDepartment,
  type MasterDistrict,
  type MasterMajorSubject,
  type MasterUniversity,
} from "../../lib/auth-api";
import { adminApi } from "../../lib/admin-api";

// Options offered in the Degree and Semester dropdowns (the API lists UG and PG, semesters 1-8)
const DEGREE_OPTIONS = ["UG"];
const SEMESTER_OPTIONS = [5, 7];

// A college search starts at this many characters
export const COLLEGE_SEARCH_MIN = 2;

// A late registration is for a batch whose registration is over: closed, or past its last registration day.
// (A batch still open for registration is refused: the normal form is used for it.) API times are India time.
export const registrationOver = (batch: InternshipBatch, now = Date.now()) => {
  if ((batch.status ?? "").toUpperCase() !== "OPEN") return true;
  const end = batch.registrationEndDate ? new Date(batch.registrationEndDate).getTime() : NaN;
  return !Number.isNaN(end) && end < now;
};

const messageOf = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);

// "public": the batches a student can join now (GET /public/master/batches?courseId=&collegeId=), each with the fee
// for that college. "admin" (late registration): every batch of the course from /admin/master/batches, closed ones
// too; their fee is the college's special fee, else the batch fee.
export type BatchSource = "public" | "admin";

// Every list the registration form offers, loaded from the master-data API. The lists that depend on a choice
// (colleges on university + district and what is typed, batches on course + college, departments and semesters on
// degree) are loaded by their loader; each loader ignores a slow answer that arrives after the user already changed their choice.
// (The shared lists are cached for a few minutes in lib/cache.ts.)
export function useRegistrationOptions(batchSource: BatchSource = "public") {
  const [universities, setUniversities] = useState<MasterUniversity[]>([]);
  const [districts, setDistricts] = useState<MasterDistrict[]>([]);
  const [courses, setCourses] = useState<InternshipCourse[]>([]);
  const [degrees, setDegrees] = useState<MasterDegree[]>([]);
  const [sessions, setSessions] = useState<MasterAcademicSession[]>([]);
  const [subjects, setSubjects] = useState<MasterMajorSubject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // The colleges shown: every college of the chosen university + district, or the answer of a search inside them.
  // Every college seen so far stays known (the chosen one too, when a search shows other colleges).
  const [colleges, setColleges] = useState<MasterCollege[]>([]);
  const [knownColleges, setKnownColleges] = useState<Map<number, MasterCollege>>(new Map());
  const [collegeQuery, setCollegeQuery] = useState("");
  const [collegesLoading, setCollegesLoading] = useState(false);
  const [collegeError, setCollegeError] = useState("");

  const [batches, setBatches] = useState<InternshipBatch[]>([]);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [batchError, setBatchError] = useState("");

  const [departments, setDepartments] = useState<MasterDepartment[]>([]);
  const [semesters, setSemesters] = useState<number[]>([]);
  const [degreeLoading, setDegreeLoading] = useState(false);
  const [degreeError, setDegreeError] = useState("");

  const masterRequest = useRef(0);
  const collegeRequest = useRef(0);
  const collegeTimer = useRef<number>();
  // The university + district the colleges belong to, and all their colleges (shown when nothing is typed)
  const collegeScope = useRef<{ universityId: number; districtId: number } | null>(null);
  const allColleges = useRef<MasterCollege[]>([]);
  const batchRequest = useRef(0);
  const degreeRequest = useRef(0);

  const reload = useCallback(async () => {
    const requestId = ++masterRequest.current;
    setLoading(true);
    setError("");
    try {
      const [u, d, c, deg, s, m] = await Promise.all([
        masterDataApi.universities(),
        masterDataApi.districts(),
        masterDataApi.courses(),
        masterDataApi.degrees(),
        masterDataApi.academicSessions(),
        masterDataApi.majorSubjects(),
      ]);
      if (requestId !== masterRequest.current) return;
      setUniversities(u);
      setDistricts(d);
      setCourses(c);
      setDegrees(deg.filter((item) => DEGREE_OPTIONS.includes(item.code)));
      // Newest session first; inactive ones are not offered
      setSessions(s.filter((item) => item.isActive !== false).reverse());
      setSubjects(m.filter((item) => item.isActive !== false));
      if (!u.length || !d.length || !c.length || !deg.length || !s.length || !m.length) {
        setError("Registration setup is incomplete. Ask an administrator to add at least one university, district, internship course, academic session and major subject, then retry.");
      }
    } catch (err) {
      if (requestId === masterRequest.current) setError(messageOf(err, "Unable to load registration options."));
    } finally {
      if (requestId === masterRequest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => () => window.clearTimeout(collegeTimer.current), []);

  const remember = useCallback((list: MasterCollege[]) => {
    if (!list.length) return;
    setKnownColleges((current) => {
      const next = new Map(current);
      list.forEach((college) => next.set(college.id, college));
      return next;
    });
  }, []);

  const onlyActive = (list: MasterCollege[]) => list.filter((college) => (college as { active?: boolean }).active !== false);

  // GET /public/master/colleges?universityId=&districtId=: every college of the chosen university and district.
  // Answers with the list, or null when it was replaced or failed.
  const loadColleges = useCallback(
    async (universityId: string, districtId: string): Promise<MasterCollege[] | null> => {
      const requestId = ++collegeRequest.current;
      window.clearTimeout(collegeTimer.current);
      allColleges.current = [];
      setColleges([]);
      setCollegeQuery("");
      setCollegeError("");
      if (!universityId || !districtId) {
        collegeScope.current = null;
        setCollegesLoading(false);
        return null;
      }
      collegeScope.current = { universityId: Number(universityId), districtId: Number(districtId) };
      setCollegesLoading(true);
      try {
        const list = onlyActive(await masterDataApi.colleges(Number(universityId), Number(districtId)));
        if (requestId !== collegeRequest.current) return null;
        allColleges.current = list;
        setColleges(list);
        remember(list);
        return list;
      } catch (err) {
        if (requestId === collegeRequest.current) setCollegeError(messageOf(err, "Unable to load colleges."));
        return null;
      } finally {
        if (requestId === collegeRequest.current) setCollegesLoading(false);
      }
    },
    [remember],
  );

  // The search box of the College list: GET /public/master/colleges?search=&universityId=&districtId= (name, code or
  // town inside the chosen university and district), a moment after the typing stops. Fewer than 2 letters (or an
  // empty box) shows every college of the university and district again.
  const searchColleges = useCallback(
    (query: string) => {
      const scope = collegeScope.current;
      const text = query.trim();
      if (!scope || text === collegeQuery) return;
      const requestId = ++collegeRequest.current;
      window.clearTimeout(collegeTimer.current);
      setCollegeQuery(text);
      setCollegeError("");
      if (text.length < COLLEGE_SEARCH_MIN) {
        setColleges(allColleges.current);
        setCollegesLoading(false);
        return;
      }
      setCollegesLoading(true);
      collegeTimer.current = window.setTimeout(async () => {
        try {
          const list = onlyActive(await masterDataApi.searchColleges(text, scope.universityId, scope.districtId));
          if (requestId !== collegeRequest.current) return;
          setColleges(list);
          remember(list);
        } catch (err) {
          if (requestId === collegeRequest.current) setCollegeError(messageOf(err, "Unable to search colleges."));
        } finally {
          if (requestId === collegeRequest.current) setCollegesLoading(false);
        }
      }, 300);
    },
    [remember, collegeQuery],
  );

  // Batches of the course for the college (the fee depends on the college). Always read afresh: a batch can fill up
  // or close at any time. Answers with the list, or null when it could not be read.
  const loadBatches = useCallback(
    async (courseId: string, college?: MasterCollege): Promise<InternshipBatch[] | null> => {
      const requestId = ++batchRequest.current;
      setBatches([]);
      setBatchError("");
      if (!courseId || !college) {
        setBatchesLoading(false);
        return null;
      }
      setBatchesLoading(true);
      try {
        const list =
          batchSource === "admin"
            ? (await adminApi.batches(Number(courseId)))
                .filter((batch) => batch.isActive !== false && registrationOver(batch))
                .map((batch) => ({ ...batch, fee: college.specialFee ?? batch.fee }))
            : await masterDataApi.freshBatches(Number(courseId), college.id);
        if (requestId !== batchRequest.current) return null;
        setBatches(list);
        return list;
      } catch (err) {
        if (requestId === batchRequest.current) setBatchError(messageOf(err, "Unable to load batches."));
        return null;
      } finally {
        if (requestId === batchRequest.current) setBatchesLoading(false);
      }
    },
    [batchSource],
  );

  // Departments and semesters depend on the degree (the API gives UG 1-8, PG 1-4)
  const loadDegreeOptions = useCallback(async (degree: string) => {
    const requestId = ++degreeRequest.current;
    setDepartments([]);
    setSemesters([]);
    setDegreeError("");
    if (!degree) {
      setDegreeLoading(false);
      return;
    }
    setDegreeLoading(true);
    try {
      const [nextDepartments, nextSemesters] = await Promise.all([masterDataApi.departments(degree), masterDataApi.semesters(degree)]);
      if (requestId !== degreeRequest.current) return;
      setDepartments(nextDepartments);
      setSemesters(nextSemesters.filter((item) => SEMESTER_OPTIONS.includes(item)));
    } catch (err) {
      if (requestId === degreeRequest.current) setDegreeError(messageOf(err, "Unable to load departments and semesters."));
    } finally {
      if (requestId === degreeRequest.current) setDegreeLoading(false);
    }
  }, []);

  return {
    universities,
    districts,
    courses,
    degrees,
    sessions,
    subjects,
    loading,
    error,
    reload,
    colleges,
    knownColleges,
    collegeQuery,
    collegesLoading,
    collegeError,
    loadColleges,
    searchColleges,
    batches,
    batchesLoading,
    batchError,
    loadBatches,
    departments,
    semesters,
    degreeLoading,
    degreeError,
    loadDegreeOptions,
  };
}

export type RegistrationOptions = ReturnType<typeof useRegistrationOptions>;
