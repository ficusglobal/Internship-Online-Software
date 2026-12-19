import { Download, LoaderCircle } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { downloadLetterPdf } from "../../lib/acceptance-letter";
import { signatureImage } from "../../lib/signature";
import { useAsync } from "../../lib/use-async";
import { ErrorState } from "../../shared/components/error-state";
import { Modal } from "../../shared/components/modal";
import { Skeleton, SkeletonRegion } from "../../shared/components/skeleton";
import { toast } from "../../shared/components/toast";
import { Button } from "../../shared/components/ui";
import { AttendanceSheet, type AttendanceSheetData } from "./attendance-sheet";

interface AttendanceSheetModalProps {
  description: string;
  load: () => Promise<AttendanceSheetData>;
  // Loads again when it changes (another internship was chosen)
  loadKey?: string;
  // Shown above the sheet once it is loaded (e.g. "not approved yet")
  note?: (data: AttendanceSheetData) => ReactNode;
  children?: ReactNode;
  onClose: () => void;
}

// View and download the attendance sheet. Only approved attendance can be downloaded.
export function AttendanceSheetModal({ description, load, loadKey = "", note, children, onClose }: AttendanceSheetModalProps) {
  const sheet = useAsync(load, [loadKey]);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const data = sheet.loading || sheet.error ? undefined : sheet.data;
  const hasEntries = Boolean(data?.entries?.length);

  const download = async () => {
    if (!sheetRef.current || !data) return;
    setDownloading(true);
    try {
      // The signature must be drawn and on the page, or the PDF misses it
      await signatureImage(data.supervisorName ?? "");
      await new Promise((resolve) => setTimeout(resolve));
      const reference = (data.universityRegistrationNumber || data.studentName || "student").replace(/[^\w-]+/g, "-");
      await downloadLetterPdf(sheetRef.current, `Attendance-Sheet-${reference}.pdf`);
      toast.success("Attendance sheet downloaded successfully.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to download the attendance sheet.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal title="Internship attendance sheet" description={description} onClose={onClose} size="lg" dismissOnBackdrop>
      <div className="ui-modal-body">
        {children}
        {data && note?.(data)}
        {sheet.error ? (
          <ErrorState title="Couldn't load the attendance sheet" message={sheet.error} onRetry={sheet.reload} />
        ) : !data ? (
          <SkeletonRegion label="Loading the attendance sheet">
            <Skeleton height="auto" radius={8} style={{ display: "block", aspectRatio: "794 / 1123", maxWidth: 794, marginInline: "auto" }} />
          </SkeletonRegion>
        ) : hasEntries ? (
          <AttendanceSheet ref={sheetRef} data={data} />
        ) : (
          <div className="admin-empty">
            <p>There are no present days yet, so the sheet is empty.</p>
          </div>
        )}
      </div>
      <div className="ui-modal-footer">
        <Button className="button-outline" onClick={onClose}>
          Close
        </Button>
        <Button onClick={() => void download()} disabled={downloading || !hasEntries || !data?.approved} title={data && !data.approved ? "The sheet can be downloaded after it is approved" : undefined}>
          {downloading ? <LoaderCircle className="spin" size={16} /> : <Download size={16} />}
          {downloading ? "Preparing PDF…" : "Download PDF"}
        </Button>
      </div>
    </Modal>
  );
}
