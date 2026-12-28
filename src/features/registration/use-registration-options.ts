import { useCallback, useEffect, useRef, useState } from "react";
import {
  masterDataApi,
  type InternshipBatch,
  type InternshipCourse,
  type MasterAcademicSession,
  type MasterCollege,
  type MasterDegree,
  type MasterDepartment,
  type MasterMajorSubject,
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
// (colleges on what is typed, batches on course + college, departments and semesters on degree) are loaded by their
// loader; each loader ignores a slow answer that arrives after the user already changed their choice.
// (The shared lists are cached for a few minutes in lib/cache.ts.)
export function useRegistrationOptions(batchSource: BatchSource = "public") {
  const [courses, setCourses] = useState<InternshipCourse[]>([]);
  const [degrees, setDegrees] = useState<MasterDegree[]>([]);
  const [sessions, setSessions] = useState<MasterAcademicSession[]>([]);
  const [subjects, setSubjects] = useState<MasterMajorSubject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // The answer of the latest college search, and every college seen so far (the chosen one stays known
  // when the next search shows other colleges)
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
  const batchRequest = useRef(0);
  const degreeRequest = useRef(0);

  const reload = useCallback(async () => {
    const requestId = ++masterRequest.current;
    setLoading(true);
    setError("");
    try {
      const [c, deg, s, m] = await Promise.all([
        masterDataApi.courses(),
        masterDataApi.degrees(),
        masterDataApi.academicSessions(),
        masterDataApi.majorSubjects(),
      ]);
      if (requestId !== masterRequest.current) return;
      setCourses(c);
      setDegrees(deg.filter((item) => DEGREE_OPTIONS.includes(item.code)));
      // Newest session first; inactive ones are not offered
      setSessions(s.filter((item) => item.isActive !== false).reverse());
      setSubjects(m.filter((item) => item.isActive !== false));
      if (!c.length || !deg.length || !s.length || !m.length) {
        setError("Registration setup is incomplete. Ask an administrator to add at least one internship course, academic session and major subject, then retry.");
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

  // GET /public/master/colleges?search= (name, code or town), a moment after the typing stops. `immediate` skips the
  // wait (restoring a saved draft). Answers with the colleges found, or null when the search was replaced or failed.
  const searchColleges = useCallback(
    (query: string, immediate = false): Promise<MasterCollege[] | null> => {
      const requestId = ++collegeRequest.current;
      const text = query.trim();
      window.clearTimeout(collegeTimer.current);
      setCollegeQuery(text);
      setCollegeError("");
      if (text.length < COLLEGE_SEARCH_MIN) {
        setColleges([]);
        setCollegesLoading(false);
        return Promise.resolve(null);
      }
      setCollegesLoading(true);
      return new Promise((resolve) => {
        const run = async () => {
          try {
            const list = await masterDataApi.searchColleges(text);
            if (requestId !== collegeRequest.current) return resolve(null);
            const active = list.filter((college) => (college as { active?: boolean }).active !== false);
            setColleges(active);
            remember(active);
            resolve(active);
          } catch (err) {
            if (requestId === collegeRequest.current) setCollegeError(messageOf(err, "Unable to search colleges."));
            resolve(null);
          } finally {
            if (requestId === collegeRequest.current) setCollegesLoading(false);
          }
        };
        if (immediate) void run();
        else collegeTimer.current = window.setTimeout(() => void run(), 300);
      });
    },
    [remember],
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
