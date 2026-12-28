import { CheckCircle2, ClipboardPlus, UserRound } from "lucide-react";
import { useState } from "react";
import type { StudentDetails } from "../../lib/auth-api";
import { toast } from "../../shared/components/toast";
import { StudentRegistrationForm } from "../registration/student-registration-form";
import "../../styles/registration-flow.css";
import "../../styles/cafe.css";

interface Finished {
  studentId?: string;
  message: string;
  snapshot: Partial<StudentDetails>;
}

// SUPER_ADMIN: late (back-dated) registration (POST /admin/students/register). The same form as the student's, for a
// batch whose registration is over, with an optional registration date; then the consent letter (uploaded and approved
// by the admin) and the cash payment. The student signs in later with the password entered in the form.
export function LateRegistrationSection({ onOpenStudent }: { onOpenStudent: (studentId: string) => void }) {
  const [formKey, setFormKey] = useState(0);
  const [finished, setFinished] = useState<Finished | null>(null);

  if (finished) {
    const paid = finished.snapshot.registrationStatus === "ENROLLED";
    return (
      <section className="admin-panel late-done" role="status">
        <header className="admin-panel-head">
          <div>
            <h2>
              <CheckCircle2 size={20} /> {finished.snapshot.fullName ?? "The student"} is registered
            </h2>
            <p>{finished.message}</p>
          </div>
        </header>
        <p className="admin-muted">
          {paid
            ? "The registration is paid. The acceptance letter can be issued from the student's own sign-in."
            : "The payment is still pending. You can record a cash payment later from the student's profile."}{" "}
          The student signs in with the email or mobile number and the password entered in the form.
        </p>
        <div className="admin-row-actions">
          {finished.studentId && (
            <button type="button" className="button" onClick={() => onOpenStudent(finished.studentId!)}>
              <UserRound size={16} /> Open student profile
            </button>
          )}
          <button
            type="button"
            className="button button-outline"
            onClick={() => {
              setFinished(null);
              setFormKey((key) => key + 1);
            }}
          >
            <ClipboardPlus size={16} /> Register another student
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="cafe-register-stage reg-stage">
      <StudentRegistrationForm
        key={formKey}
        mode="admin"
        onComplete={(response, message, snapshot) => {
          toast.success(message);
          setFinished({ studentId: response.studentId ?? snapshot.id, message, snapshot });
        }}
      />
    </section>
  );
}
