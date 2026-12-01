import { ClipboardPlus, Plus, Users } from "lucide-react";
import { useState } from "react";
import { Navigate } from "react-router-dom";
import { AcceptanceLetter } from "../letter/acceptance-letter";
import { PaymentSuccess } from "../payment/payment-success";
import { StudentRegistrationForm } from "../registration/student-registration-form";
import { StudentListPanel, publicFilterSource } from "../admin/student-list-panel";
import { SummaryCards } from "../admin/admin-ui";
import { useAsync } from "../../lib/use-async";
import { useUrlPaging, useUrlState } from "../../lib/use-url-state";
import { StudentsSection } from "../admin/admin-students";
import { ConfirmHost } from "../../shared/components/confirm-dialog";
import { AppShell, type ShellNavGroup } from "../../shared/components/app-shell";
import "../../styles/registration-flow.css";
import "../../styles/cafe.css";
import { toast } from "../../shared/components/toast";
import { cafeApi } from "../../lib/cafe-api";
import { paths } from "../../lib/routes";
import type { StudentDetails } from "../../lib/auth-api";

export type CafeSection = "students" | "registration";

// URL part of each section: /cyber-cafe/students and /cyber-cafe/internship-registration
const SECTION_PATH: Record<CafeSection, string> = { students: "students", registration: "internship-registration" };

const GROUPS: ShellNavGroup[] = [
  { heading: "", items: [{ id: "students", label: "Students", icon: Users }] },
  { heading: "Registration", items: [{ id: "registration", label: "Internship Registration", icon: ClipboardPlus }] },
];

interface CyberCafeWorkspaceProps {
  name: string;
  // Route parts: /cyber-cafe/:section?/:studentId?
  section?: string;
  studentId?: string;
  onNavigate: (path: string) => void;
  onLogout: () => void;
}

interface RegisteredStudent {
  token: string;
  snapshot: Partial<StudentDetails>;
  // False until the "Generate / View acceptance letter" button of the payment page is used
  letterOpened: boolean;
}

// Signed-in cyber cafe: the same layout as the admin panel. The sidebar opens the list of the students this
// cafe registered; "Internship Registration" (header button or sidebar) runs the same form + payment flow a
// student uses, then shows that student's acceptance letter to download or print.
export function CyberCafeWorkspace({ name, section, studentId, onNavigate, onLogout }: CyberCafeWorkspaceProps) {
  const [registered, setRegistered] = useState<RegisteredStudent | null>(null);
  const [formKey, setFormKey] = useState(0);
  // Bumped after each registration so the list shows the new student
  const [listVersion, setListVersion] = useState(0);

  const current = (Object.keys(SECTION_PATH) as CafeSection[]).find((key) => SECTION_PATH[key] === section);
  if (!current || (studentId !== undefined && current !== "students")) return <Navigate to={paths.cafeSection(SECTION_PATH.students)} replace />;

  // Right after the payment: a page with the button that generates the letter, then the letter itself
  if (registered && !registered.letterOpened) {
    return (
      <PaymentSuccess
        details={registered.snapshot}
        authToken={registered.token}
        onOpenLetter={() => setRegistered({ ...registered, letterOpened: true })}
        onLogout={onLogout}
        onRegisterAnother={() => {
          setRegistered(null);
          setFormKey((key) => key + 1);
          onNavigate(paths.cafeSection(SECTION_PATH.registration));
        }}
      />
    );
  }

  if (registered) {
    return (
      <AcceptanceLetter
        authToken={registered.token}
        fallbackDetails={registered.snapshot}
        onLogout={onLogout}
        onContinue={() => {
          setRegistered(null);
          setFormKey((key) => key + 1);
          onNavigate(paths.cafeSection(SECTION_PATH.students));
        }}
        onRegisterAnother={() => {
          setRegistered(null);
          setFormKey((key) => key + 1);
          onNavigate(paths.cafeSection(SECTION_PATH.registration));
        }}
      />
    );
  }

  const startRegistration = () => onNavigate(paths.cafeSection(SECTION_PATH.registration));

  return (
    <AppShell
      badge="Cyber cafe"
      userName={name}
      userRole="Cyber cafe"
      groups={GROUPS}
      active={current}
      onChoose={(id) => onNavigate(paths.cafeSection(SECTION_PATH[id as CafeSection]))}
      onLogout={onLogout}
      headerActions={
        <button type="button" className="button admin-header-action" aria-label="Internship Registration" onClick={startRegistration}>
          <Plus size={16} /> <span>Internship Registration</span>
        </button>
      }
    >
      {current === "students" && studentId ? (
        <StudentsSection
          initialId={studentId}
          showLookup={false}
          backLabel="All students"
          onBack={() => onNavigate(paths.cafeSection(SECTION_PATH.students))}
        />
      ) : current === "students" ? (
        <CafeStudents listVersion={listVersion} onOpen={(id) => onNavigate(paths.cafeStudent(id))} />
      ) : (
        // The registration card brings its own heading, stepper and buttons
        <section className="cafe-register-stage reg-stage">
          <StudentRegistrationForm
            key={formKey}
            mode="cyber-cafe"
            onComplete={(response, message, snapshot) => {
              toast.success(message);
              setListVersion((version) => version + 1);
              setRegistered({ token: response.token, snapshot, letterOpened: false });
            }}
          />
        </section>
      )}
      <ConfirmHost />
    </AppShell>
  );
}

// Summary cards (a card applies its status filter in the URL) above the cafe's student list
function CafeStudents({ listVersion, onOpen }: { listVersion: number; onOpen: (studentId: string) => void }) {
  const summary = useAsync(() => cafeApi.summary(), [listVersion]);
  const [{ status }, setFilters] = useUrlState({ status: "" });
  const { setPage } = useUrlPaging();
  const stats = summary.data;
  const card = (label: string, value: number | undefined, statusValue: string) => ({
    label,
    value,
    active: status === statusValue,
    onClick: () => {
      setFilters({ status: statusValue });
      setPage(0);
    },
  });
  return (
    <>
      <SummaryCards
        loading={summary.loading}
        cards={[
          card("Total students", stats?.totalStudents, ""),
          card("Paid", stats?.paidStudents, "ENROLLED"),
          card("Payment pending", stats?.pendingStudents, "REGISTERED"),
          card("Cancelled", stats?.cancelledStudents, "CANCELLED"),
        ]}
      />
      <StudentListPanel
        fill
        title="Students"
        text="Students you registered. Filters, search and page are kept in the address."
        fetchPage={cafeApi.students}
        source={publicFilterSource}
        onOpen={onOpen}
        refreshKey={String(listVersion)}
        emptyText="You have not registered any student yet. Use “Internship Registration” to register the first one."
      />
    </>
  );
}
