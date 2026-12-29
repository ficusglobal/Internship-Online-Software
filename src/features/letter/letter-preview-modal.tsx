import { Download, LoaderCircle } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { downloadLetterPdf, letterDetailsFor, letterFileName } from "../../lib/acceptance-letter";
import type { AcceptanceLetter, StudentDetails } from "../../lib/auth-api";
import { Modal } from "../../shared/components/modal";
import { toast } from "../../shared/components/toast";
import { Button } from "../../shared/components/ui";
import { AcceptanceLetterDocument } from "./acceptance-letter-document";
import "../../styles/acceptance-letter.css";

interface LetterPreviewModalProps {
  student: Partial<StudentDetails>;
  letter: AcceptanceLetter;
  onClose: () => void;
}

// A student's issued acceptance letter for the admin or the registering cyber cafe: the same printable letter the
// student sees (number, date and QR from the issued letter), with a Download PDF button.
export function LetterPreviewModal({ student, letter, onClose }: LetterPreviewModalProps) {
  const letterRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const studentId = student.id ?? letter.studentId ?? "";
  const details = useMemo(() => letterDetailsFor(student, letter, { studentId }), [student, letter, studentId]);

  const download = async () => {
    if (!letterRef.current || downloading) return;
    setDownloading(true);
    try {
      await downloadLetterPdf(letterRef.current, letterFileName(details));
      toast.success("Acceptance letter downloaded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to download the acceptance letter.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal size="lg" title="Acceptance letter" description={`${student.fullName ?? "Student"} · Letter No. ${letter.letterNumber}`} onClose={onClose} dismissOnBackdrop>
      <div className="letter-preview-actions">
        <Button type="button" onClick={() => void download()} disabled={downloading}>
          {downloading ? <LoaderCircle className="spin" size={16} /> : <Download size={16} />}
          {downloading ? "Preparing PDF…" : "Download PDF"}
        </Button>
      </div>
      <AcceptanceLetterDocument ref={letterRef} details={details} studentId={studentId} />
    </Modal>
  );
}
