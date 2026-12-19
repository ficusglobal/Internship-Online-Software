import { useState } from "react";
import { studentAttendanceApi, type StudentLogSummary } from "../../lib/attendance-api";
import type { StudentDetails } from "../../lib/auth-api";
import { DropdownSelector } from "../../shared/components/dropdown-selector";
import { AttendanceSheetModal } from "../attendance/attendance-sheet-modal";

interface StudentAttendanceProps {
  // The approved internships (at least one)
  logs: StudentLogSummary[];
  student: Partial<StudentDetails>;
  onClose: () => void;
}

const nameOf = (log: StudentLogSummary) => [log.courseName, log.batchName].filter(Boolean).join(" · ") || "Internship";

// The student's approved attendance sheet. With more than one approved internship the student chooses which.
export default function StudentAttendance({ logs, student, onClose }: StudentAttendanceProps) {
  const [registrationId, setRegistrationId] = useState(logs[0].registrationId);
  const load = async () => {
    const log = await studentAttendanceApi.log(registrationId);
    // The API answers 409 until the log is approved, so a log that arrives is approved
    return { ...log, approved: true, fatherName: student.fatherName, academicSession: student.academicSession, mobileNo: student.mobileNo };
  };

  return (
    <AttendanceSheetModal description="Your approved attendance sheet is ready to download." load={load} loadKey={registrationId} onClose={onClose}>
      {logs.length > 1 && (
        <DropdownSelector ariaLabel="Internship" value={registrationId} onValueChange={setRegistrationId} options={logs.map((log) => ({ value: log.registrationId, label: nameOf(log) }))} />
      )}
    </AttendanceSheetModal>
  );
}
