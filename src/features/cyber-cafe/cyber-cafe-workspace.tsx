import { Ban, Banknote, ClipboardPlus, Clock, Plus, RefreshCw, Users } from "lucide-react";
import { CafeCashSection } from "./cafe-cash";
import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { AcceptanceLetter } from "../letter/acceptance-letter";
import { PaymentSuccess } from "../payment/payment-success";
import { StudentRegistrationForm } from "../registration/student-registration-form";
import { StudentListPanel, publicFilterSource } from "../admin/student-list-panel";
import { SummaryCards } from "../admin/admin-ui";
import { loadDraft } from "../registration/registration-draft";
import { RegistrationSkeleton } from "../registration/registration-skeleton";
import { useAsync, type AsyncState } from "../../lib/use-async";
import { useUrlPaging, useUrlState } from "../../lib/use-url-state";
import { StudentsSection } from "../admin/admin-students";
import { ConfirmHost } from "../../shared/components/confirm-dialog";
import { AppShell, type ShellNavGroup } from "../../shared/components/app-shell";
import "../../styles/registration-flow.css";
import "../../styles/cafe.css";
import { toast } from "../../shared/components/toast";
import { cafeApi, type CafeSummary } from "../../lib/cafe-api";
import { paths } from "../../lib/routes";
import type { StudentDetails } from "../../lib/auth-api";

export type CafeSection = "students" | "cash" | "registration";

// URL part of each section: /cyber-cafe/students, /cyber-cafe/cash-payments and /cyber-cafe/internship-registration
const SECTION_PATH: Record<CafeSection, string> = { students: "students", cash: "cash-payments", registration: "internship-registration" };

const GROUPS: ShellNavGroup[] = [
  {
    heading: "",
    items: [
      { id: "students", label: "Students", icon: Users },
      { id: "cash", label: "Cash payments", icon: Banknote },
    ],
  },
  { heading: "Registration", items: [{ id: "registration", label: "Internship Registration", icon: ClipboardPlus }] },
];

interface CyberCafeWorkspaceProps {
  name: string;
  // The approval state in the sign-in answer, used until the summary has loaded
  verifiedAtSignIn?: boolean;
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
// Until a super admin approves the cafe (or after a suspension) it sees its students but cannot register new ones.
export function CyberCafeWorkspace({ name, verifiedAtSignIn, section, studentId, onNavigate, onLogout }: CyberCafeWorkspaceProps) {
  const [registered, setRegistered] = useState<RegisteredStudent | null>(null);
  const [formKey, setFormKey] = useState(0);
  // Bumped after each registration so the list shows the new student
  const [listVersion, setListVersion] = useState(0);

  const current = (Object.keys(SECTION_PATH) as CafeSection[]).find((key) => SECTION_PATH[key] === section);
  // Read again whenever a section opens: an admin can approve the cafe while it is signed in
  const summary = useAsync(() => cafeApi.summary(), [listVersion, current]);
  const unapproved = (summary.data?.isVerified ?? verifiedAtSignIn) === false;
  // A student whose account was already created can still be finished (consent letter, payment)
  const unfinished = Boolean(loadDraft<{ savedAt: number; session?: unknown }>("cyber-cafe")?.session);
  const canRegister = !unapproved || unfinished;

  // While the cafe waits, coming back to the tab checks again
  const { reload } = summary;
  useEffect(() => {
    if (!unapproved) return;
    const check = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [unapproved, reload]);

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
      groups={canRegister ? GROUPS : GROUPS.filter((group) => group.heading !== "Registration")}
      active={current}
      onChoose={(id) => onNavigate(paths.cafeSection(SECTION_PATH[id as CafeSection]))}
      onLogout={onLogout}
      headerActions={
        canRegister && (
          <button type="button" className="button admin-header-action" aria-label="Internship Registration" onClick={startRegistration}>
            <Plus size={16} /> <span>Internship Registration</span>
          </button>
        )
      }
    >
      {unapproved && !studentId && <ApprovalNotice summary={summary} />}
      {current === "students" && studentId ? (
        <StudentsSection
          initialId={studentId}
          showLookup={false}
          backLabel="All students"
          cashAs="cafe"
          onBack={() => onNavigate(paths.cafeSection(SECTION_PATH.students))}
        />
      ) : current === "cash" ? (
        <CafeCashSection />
      ) : current === "students" ? (
        <CafeStudents summary={summary} canRegister={canRegister} listVersion={listVersion} onOpen={(id) => onNavigate(paths.cafeStudent(id))} />
      ) : !canRegister ? null : summary.loading && !summary.data && verifiedAtSignIn === undefined ? (
        <section className="cafe-register-stage reg-stage">
          <RegistrationSkeleton />
        </section>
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

// Why the cafe cannot register students: not approved yet, or rejected / suspended with the admin's reason
function ApprovalNotice({ summary }: { summary: AsyncState<CafeSummary> }) {
  const reason = summary.data?.verificationNote?.trim();
  const Icon = reason ? Ban : Clock;
  return (
    <section className={`cafe-approval ${reason ? "is-refused" : ""}`} role="status">
      <Icon size={24} />
      <div>
        <h2>{reason ? "Your cyber cafe is not approved to register students" : "Your cyber cafe is waiting for admin approval"}</h2>
        {reason ? (
          <p className="action-note">
            <b>Reason:</b> {reason.replace(/\.$/, "")}. Please contact the portal team.
          </p>
        ) : (
          <p className="action-note">You can register students after it is approved. We will email you.</p>
        )}
      </div>
      <button type="button" className="button button-outline" onClick={summary.reload} disabled={summary.loading}>
        <RefreshCw size={15} className={summary.loading ? "spin" : ""} /> Check again
      </button>
    </section>
  );
}

// Summary cards (a card applies its status filter in the URL) above the cafe's student list
function CafeStudents({ summary, canRegister, listVersion, onOpen }: { summary: AsyncState<CafeSummary>; canRegister: boolean; listVersion: number; onOpen: (studentId: string) => void }) {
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
        loading={summary.loading && !summary.data}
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
        exportScope="dates"
        onOpen={onOpen}
        refreshKey={String(listVersion)}
        emptyText={canRegister ? "You have not registered any student yet. Use “Internship Registration” to register the first one." : "You have not registered any student yet."}
      />
    </>
  );
}
