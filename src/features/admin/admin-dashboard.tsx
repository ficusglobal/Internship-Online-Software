import { BookOpen, Building2, CalendarCheck, ClipboardPlus, CreditCard, FileCheck2, FileText, GraduationCap, Landmark, LayoutDashboard, Library, type LucideIcon, MessageCircle, Settings, ShieldCheck, Store, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { adminApi, type AdminDistrict, type AdminUniversity } from "../../lib/admin-api";
import type { AccountRole } from "../../lib/session";
import { paths } from "../../lib/routes";
import { AdministratorsSection } from "./admin-administrators";
import { AttendanceSection } from "./admin-attendance";
import { CafesSection, CafeStudentsPage } from "./admin-cafes";
import { CollegesSection } from "./admin-colleges";
import { CoursesSection } from "./admin-courses";
import { LettersSection } from "./admin-letters";
import { MastersSection } from "./admin-masters";
import { ConsentsSection } from "./admin-consents";
import { LateRegistrationSection } from "./admin-late-registration";
import { PaymentsSection } from "./admin-payments";
import { Overview } from "./admin-overview";
import { AcademicSessionsSection, MajorSubjectsSection } from "./admin-reference";
import { adminFilterSource, StudentListPanel } from "./student-list-panel";
import { StudentsSection } from "./admin-students";
import { WhatsappSection } from "./admin-whatsapp";
import { describeError } from "./admin-ui";
import { AppShell } from "../../shared/components/app-shell";
import { COURSES_LABEL } from "../../constants/labels";
import { ConfirmHost } from "../../shared/components/confirm-dialog";

type Section = "overview" | "students" | "late-registration" | "payments" | "attendance" | "cafes" | "consents" | "colleges" | "courses" | "masters" | "reference" | "whatsapp" | "letters" | "administrators";

interface SectionConfig {
  id: Section;
  label: string;
  icon: LucideIcon;
  superAdminOnly: boolean;
  // The sidebar heading it is listed under
  group: string;
}

// The backend allows /api/admin/** to SUPER_ADMIN only. A UNIVERSITY_ADMIN is an admin for the
// student endpoints (profile, consent file, letter, group) and for uploading a class list, so it only gets
// Students and Attendance.
const SECTIONS: SectionConfig[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, superAdminOnly: true, group: "" },
  { id: "students", label: "Students", icon: Users, superAdminOnly: false, group: "People" },
  { id: "late-registration", label: "Late registration", icon: ClipboardPlus, superAdminOnly: true, group: "People" },
  { id: "payments", label: "Payments", icon: CreditCard, superAdminOnly: true, group: "People" },
  { id: "cafes", label: "Cyber cafes", icon: Store, superAdminOnly: true, group: "People" },
  { id: "consents", label: "Consent letters", icon: FileCheck2, superAdminOnly: true, group: "People" },
  { id: "letters", label: "Acceptance letters", icon: FileText, superAdminOnly: true, group: "People" },
  // A university admin may only upload class lists there
  { id: "attendance", label: "Attendance", icon: CalendarCheck, superAdminOnly: false, group: "People" },
  { id: "colleges", label: "Colleges", icon: Building2, superAdminOnly: true, group: "Academics" },
  { id: "courses", label: COURSES_LABEL, icon: BookOpen, superAdminOnly: true, group: "Academics" },
  { id: "masters", label: "Universities & districts", icon: Landmark, superAdminOnly: true, group: "Academics" },
  { id: "reference", label: "Sessions & subjects", icon: Library, superAdminOnly: true, group: "Academics" },
  { id: "whatsapp", label: "WhatsApp groups", icon: MessageCircle, superAdminOnly: true, group: "Communication" },
  { id: "administrators", label: "Administrators", icon: ShieldCheck, superAdminOnly: true, group: "Access" },
];

// Parts of the dashboard whose backend APIs are not ready yet. They are shown but disabled.
const UNAVAILABLE = [
  { label: "Internships", icon: GraduationCap },
  { label: "Settings", icon: Settings },
];

interface AdminDashboardProps {
  name: string;
  accountRole?: AccountRole;
  onLogout: () => void;
}

// Route: /admin/:section, and /admin/students/:studentId to open a student directly
export function AdminDashboard({ name, accountRole, onLogout }: AdminDashboardProps) {
  const superAdmin = accountRole === "SUPER_ADMIN";
  const sections = SECTIONS.filter((item) => superAdmin || !item.superAdminOnly);
  const navigate = useNavigate();
  const params = useParams();
  const defaultSection: Section = superAdmin ? "overview" : "students";
  // Unknown sections, and sections this role may not open, fall back to the role's first section
  const current = sections.find((item) => item.id === params.section);
  const section = current?.id;
  // The second path part is a student id under Students and a cafe id under Cyber cafes
  const studentId = section === "students" ? params.studentId ?? "" : "";
  const cafeId = section === "cafes" ? params.studentId ?? "" : "";
  const [universities, setUniversities] = useState<AdminUniversity[]>([]);
  const [districts, setDistricts] = useState<AdminDistrict[]>([]);
  const [loadError, setLoadError] = useState("");
  // False until the first load of universities and districts finishes (later reloads keep showing the old lists)
  const [mastersLoaded, setMastersLoaded] = useState(false);
  const [masterKey, setMasterKey] = useState(0);

  // Universities and districts feed several sections, so they are loaded once here (SUPER_ADMIN only)
  const loadMasters = useCallback(() => {
    if (!superAdmin) return;
    setLoadError("");
    Promise.all([adminApi.universities(), adminApi.districts()])
      .then(([uni, dist]) => {
        setUniversities(uni);
        setDistricts(dist);
        setMastersLoaded(true);
      })
      .catch((err: unknown) => setLoadError(describeError(err).message));
  }, [superAdmin]);

  useEffect(() => {
    loadMasters();
  }, [loadMasters, masterKey]);

  const choose = (next: string) => navigate(paths.adminSection(next));

  const openStudent = (id: string) => navigate(paths.adminStudent(id));
  const openCafe = (id: string) => navigate(paths.adminCafe(id));

  const invalidPath = !section || (params.studentId !== undefined && section !== "students" && section !== "cafes");

  if (invalidPath) return <Navigate to={paths.adminSection(defaultSection)} replace />;

  // Sidebar headings, in order, each with its visible items
  const groups = sections.reduce<Array<{ heading: string; items: SectionConfig[] }>>((list, item) => {
    const existing = list.find((entry) => entry.heading === item.group);
    if (existing) existing.items.push(item);
    else list.push({ heading: item.group, items: [item] });
    return list;
  }, []);

  return (
    <AppShell
      badge={superAdmin ? "Admin" : "University admin"}
      userName={name}
      userRole={superAdmin ? "Super admin" : "University admin"}
      groups={groups}
      soon={UNAVAILABLE}
      active={section}
      onChoose={choose}
      onLogout={onLogout}
    >
          {/* The universities and overview screens show this failure themselves, each with its own retry */}
          {loadError && section !== "masters" && section !== "overview" && (
            <p className="admin-alert" role="alert">
              {loadError}{" "}
              <button type="button" className="admin-link" onClick={() => setMasterKey((key) => key + 1)}>
                Try again
              </button>
            </p>
          )}

          {section === "students" && (
            <>
              {/* The list is /admin/students (SUPER_ADMIN only); a university admin only has the lookup */}
              {superAdmin && !studentId && <StudentListPanel title="Students" text="All registered students. Filters, search and page are kept in the address, so a view can be shared." fetchPage={adminApi.students} source={adminFilterSource} showRegisteredBy exportScope="university" onOpen={openStudent} emptyText="No students registered yet." />}
              <StudentsSection canEdit={superAdmin} cashAs={superAdmin ? "admin" : undefined} initialId={studentId} onLookup={openStudent} onBack={superAdmin ? () => choose("students") : undefined} />
            </>
          )}
          {section === "attendance" && <AttendanceSection superAdmin={superAdmin} />}
          {superAdmin && (
            <>
              {section === "overview" && <Overview
                  name={name}
                  universities={universities}
                  districts={districts}
                  mastersLoading={!mastersLoaded && !loadError}
                  mastersError={mastersLoaded ? "" : loadError}
                  onReloadMasters={() => setMasterKey((key) => key + 1)}
                  onNavigate={choose}
                  onOpenStudent={openStudent}
                />}
              {section === "cafes" &&
                (cafeId ? (
                  <CafeStudentsPage cafeId={cafeId} onBack={() => choose("cafes")} onOpenStudent={openStudent} />
                ) : (
                  <CafesSection onOpen={openCafe} />
                ))}
              {section === "consents" && <ConsentsSection />}
              {section === "late-registration" && <LateRegistrationSection onOpenStudent={openStudent} />}
              {section === "payments" && <PaymentsSection />}
              {section === "colleges" && <CollegesSection universities={universities} districts={districts} />}
              {section === "courses" && <CoursesSection />}
              {section === "masters" && (
                <MastersSection
                  universities={universities}
                  districts={districts}
                  loading={!mastersLoaded && !loadError}
                  error={mastersLoaded ? "" : loadError}
                  onChanged={() => setMasterKey((key) => key + 1)}
                />
              )}
              {section === "reference" && (
                <>
                  <AcademicSessionsSection />
                  <MajorSubjectsSection />
                </>
              )}
              {section === "whatsapp" && <WhatsappSection />}
              {section === "letters" && <LettersSection onOpenStudent={openStudent} />}
              {section === "administrators" && <AdministratorsSection />}
            </>
          )}
      <ConfirmHost />
    </AppShell>
  );
}
