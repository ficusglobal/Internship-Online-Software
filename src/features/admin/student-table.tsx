import { Eye } from "lucide-react";
import type { AdminStudentRow } from "../../lib/admin-api";
import { TableSkeleton } from "../../shared/components/skeleton";
import { StudentPhoto } from "../../shared/components/student-photo";
import { COURSE_LABEL } from "../../constants/labels";
import { rowLink, StatusBadge } from "./admin-ui";

// One column = one detail (name, registration no., email, mobile … each has its own column).
const BASE_COLUMNS = ["Photo", "Student name", "Registration no.", "Roll no.", "Email", "Mobile", "College", COURSE_LABEL, "Batch", "Status", "Payment", "Consent"];

export const studentColumns = (showRegisteredBy: boolean) => [...BASE_COLUMNS, ...(showRegisteredBy ? ["Registered by"] : []), "Registered on", "Details"];

export const registrationNumberOf = (row: AdminStudentRow) => row.registrationNumber ?? row.studentRegistrationNumber;

const dash = (value?: string | number) => (value === undefined || value === null || value === "" ? "—" : value);

const formatDate = (value?: string) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("en-IN") : "—";
};

// "SELF" -> "Self", otherwise the cafe's shop name
const registeredBy = (row: AdminStudentRow) => (row.registeredBy === "CYBER_CAFE" ? row.registeredByCyberCafe ?? row.cyberCafe?.shopName ?? "Cyber cafe" : row.registeredBy ? "Self" : "—");

interface StudentTableProps {
  rows: AdminStudentRow[];
  onOpen?: (studentId: string) => void;
  // Admin lists show who registered each student
  showRegisteredBy?: boolean;
}

// The student list table shared by the admin list and the cyber cafe lists. It scrolls inside its own card
// (the heading row stays in view); see .admin-scroll.
export function StudentTable({ rows, onOpen, showRegisteredBy = false }: StudentTableProps) {
  return (
    <div className="admin-table-wrap admin-scroll">
      <table className="admin-table admin-student-table has-actions">
        <thead>
          <tr>
            {studentColumns(showRegisteredBy).map((heading) => (
              <th key={heading}>{heading}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.registrationId ?? row.studentId ?? index} {...rowLink(row.studentId && onOpen ? () => onOpen(row.studentId!) : undefined)}>
              <td><StudentPhoto lazy size={34} name={row.studentName} photoUrl={row.hasPhoto ? row.photoUrl : undefined} /></td>
              <td className="admin-nowrap"><strong>{dash(row.studentName)}</strong></td>
              <td className="admin-nowrap">{dash(registrationNumberOf(row))}</td>
              <td className="admin-nowrap">{dash(row.collegeRollNumber)}</td>
              <td className="admin-nowrap">{dash(row.email)}</td>
              <td className="admin-nowrap">{dash(row.mobileNo)}</td>
              <td>{dash(row.collegeName)}</td>
              <td>{dash(row.courseName)}</td>
              <td>{dash(row.batchName)}</td>
              <td><StatusBadge status={row.registrationStatus} /></td>
              <td><StatusBadge status={row.paymentStatus} /></td>
              <td><StatusBadge status={row.consentStatus} /></td>
              {showRegisteredBy && <td>{registeredBy(row)}</td>}
              <td className="admin-nowrap">{formatDate(row.registeredAt)}</td>
              <td>
                {row.studentId && onOpen && (
                  <button type="button" className="admin-icon-button" title="Student details" aria-label={`Details of ${row.studentName ?? "student"}`} onClick={() => onOpen(row.studentId!)}>
                    <Eye size={15} />
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StudentTableSkeleton({ rows = 10, showRegisteredBy = false }: { rows?: number; showRegisteredBy?: boolean }) {
  return <TableSkeleton headers={studentColumns(showRegisteredBy)} rows={Math.min(rows, 12)} rowHeight={48} label="Loading students" />;
}
