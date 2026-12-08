import { ArrowLeft, Ban, Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { adminApi } from "../../lib/admin-api";
import { adminCafeApi, cafeApproval, type CyberCafe } from "../../lib/cafe-api";
import { useAsync } from "../../lib/use-async";
import { useListView } from "../../lib/use-list-view";
import { useUrlState } from "../../lib/use-url-state";
import { DetailPills } from "../../shared/components/detail-pills";
import { DropdownSelector } from "../../shared/components/dropdown-selector";
import { ErrorState } from "../../shared/components/error-state";
import { Pagination } from "../../shared/components/pagination";
import { Skeleton, TableSkeleton } from "../../shared/components/skeleton";
import { ActiveBadge, EmptyState, FieldMessage, FormModal, Panel, SearchInput, SummaryCards, useAdminForm } from "./admin-ui";
import { adminFilterSource, StudentListPanel } from "./student-list-panel";

const CAFE_COLUMNS = ["Shop", "Status", "Actions", "Reason / remark", "Owner", "Email", "Mobile", "Address", "Total", "Paid", "Pending", "Cancelled", "Joined"];

const dash = (value?: string | number | null) => (value == null || value === "" ? "—" : value);
const date = (value?: string) => (value && !Number.isNaN(new Date(value).getTime()) ? new Date(value).toLocaleDateString("en-IN") : "—");
const NOTE_MAX = 500;

// A cafe is "active" once a super admin approved it (isVerified); new cafes start inactive.
// ?verified= as the API takes it: "false" covers new and deactivated cafes
const APPROVAL_OPTIONS = [
  { value: "", label: "All cafes" },
  { value: "false", label: "Inactive" },
  { value: "true", label: "Active" },
];

type CafeDecision = "approve" | "suspend";
type CafeReview = { cafe: CyberCafe; decision: CafeDecision } | null;

const isApproved = (cafe: CyberCafe) => cafeApproval(cafe) === "APPROVED";

// Activate / Deactivate for one cafe. A new cafe can also be rejected; an already refused one can only be activated.
function CafeActions({ cafe, onReview }: { cafe: CyberCafe; onReview: (decision: CafeDecision) => void }) {
  const approval = cafeApproval(cafe);
  if (!approval) return <>—</>;
  return (
    <div className="admin-row-actions">
      {approval !== "APPROVED" && (
        <button type="button" className="button cafe-approve" onClick={() => onReview("approve")}>
          <Check size={15} /> Activate
        </button>
      )}
      {approval !== "NOT_APPROVED" && (
        <button type="button" className="button button-outline" onClick={() => onReview("suspend")}>
          <Ban size={15} /> {approval === "APPROVED" ? "Deactivate" : "Reject"}
        </button>
      )}
    </div>
  );
}

// Confirms the decision. Deactivating (or rejecting) needs a reason, which the cafe sees; approving may carry a remark.
function CafeReviewModal({ cafe, decision, onClose, onSaved }: { cafe: CyberCafe; decision: CafeDecision; onClose: () => void; onSaved: () => void }) {
  const approving = decision === "approve";
  const verb = approving ? "Activate" : isApproved(cafe) ? "Deactivate" : "Reject";
  const form = useAdminForm({ note: "" });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const note = form.values.note.trim();
    const errors: Record<string, string> = {};
    if (!approving && !note) errors.note = "Give a reason, so the cafe knows why";
    void form.save(
      errors,
      () => (approving ? adminCafeApi.approve(cafe.cyberCafeId, note) : adminCafeApi.suspend(cafe.cyberCafeId, note)),
      approving ? "Cyber cafe activated." : verb === "Deactivate" ? "Cyber cafe deactivated." : "Cyber cafe rejected.",
      onSaved,
    );
  };

  return (
    <FormModal
      title={`${verb} ${cafe.shopName}?`}
      description={approving ? "The cafe will be able to register students. The owner is told by email." : "The cafe will not be able to register students. The owner is told by email."}
      onClose={onClose}
      onSubmit={submit}
      busy={form.busy}
      formError={form.formError}
      submitLabel={`${verb} cafe`}
    >
      <label>
        {approving ? "Remark (optional)" : "Reason *"}
        <textarea rows={4} maxLength={NOTE_MAX} value={form.values.note} onChange={form.change("note")} placeholder={approving ? "e.g. Shop visited" : "e.g. Documents expired"} />
        <small className="admin-subtext">
          {approving ? "" : "The cafe sees this reason. "}
          {form.values.note.length}/{NOTE_MAX}
        </small>
        <FieldMessage name="note" fields={form.fields} />
      </label>
    </FormModal>
  );
}

// SUPER_ADMIN: summary cards, then every cyber cafe. Opening a row shows the students that cafe registered.
export function CafesSection({ onOpen }: { onOpen: (cafeId: string) => void }) {
  const summary = useAsync(() => adminCafeApi.summary());
  // The approval filter lives in the URL (?verified=)
  const [{ verified }, setFilters] = useUrlState({ verified: "" });
  const [review, setReview] = useState<CafeReview>(null);
  const cafes = useAsync(() => adminCafeApi.list({ verified }), [verified]);
  const view = useListView<CyberCafe>(cafes.data ?? null, (cafe) => [cafe.shopName, cafe.ownerName, cafe.email, cafe.mobileNo, cafe.address].filter(Boolean).join(" "), verified);
  const stats = summary.data;
  // A card that applies the approval filter
  const card = (label: string, value: number | undefined, filter: string) => ({ label, value, active: verified === filter, onClick: () => setFilters({ verified: filter }) });

  return (
    <>
      <SummaryCards
        loading={summary.loading}
        cards={[
          card("Cyber cafes", stats?.totalCyberCafes, ""),
          card("Inactive cafes", stats?.pendingCyberCafes, "false"),
          { label: "Students from cafes", value: stats?.studentsByCyberCafes.total },
          { label: "Self-registered students", value: stats?.selfRegisteredStudents.total },
        ]}
      />
      {summary.error && <ErrorState compact title="Couldn't load the summary" message={summary.error} onRetry={summary.reload} />}
      <Panel title="Cyber cafes" text="A new cyber cafe is inactive until you activate it; only active cafes can register students. Open a cafe to see the students it registered.">
        <div className="admin-toolbar">
          <label>
            Status
            <DropdownSelector ariaLabel="Status" value={verified} onValueChange={(value) => setFilters({ verified: value })} options={APPROVAL_OPTIONS} />
          </label>
          <SearchInput value={view.query} onChange={view.setQuery} placeholder="Search shop, owner, email or mobile" label="Search cyber cafes" />
        </div>
        {cafes.error ? (
          <ErrorState title="Couldn't load cyber cafes" message={cafes.error} onRetry={cafes.reload} />
        ) : cafes.loading || !view.rows ? (
          <TableSkeleton headers={CAFE_COLUMNS} rows={8} rowHeight={48} label="Loading cyber cafes" />
        ) : cafes.data && cafes.data.length === 0 ? (
          <EmptyState text={verified === "false" ? "No cyber cafe is inactive." : verified ? "No cyber cafe is active yet." : "No cyber cafe has registered yet."} />
        ) : view.matches === 0 ? (
          <EmptyState text={`No cyber cafes match “${view.query.trim()}”.`} />
        ) : (
          <>
            <div className="admin-table-wrap admin-scroll">
              <table className="admin-table admin-student-table">
                <thead>
                  <tr>
                    {CAFE_COLUMNS.map((heading) => (
                      <th key={heading}>{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map((cafe) => (
                    <tr
                      key={cafe.cyberCafeId}
                      className="admin-row-link"
                      tabIndex={0}
                      aria-label={`Open students of ${cafe.shopName}`}
                      onClick={() => onOpen(cafe.cyberCafeId)}
                      onKeyDown={(event) => {
                        // Not for the buttons inside the row
                        if (event.target !== event.currentTarget) return;
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onOpen(cafe.cyberCafeId);
                        }
                      }}
                    >
                      <td className="admin-nowrap"><strong>{cafe.shopName}</strong></td>
                      <td>{cafe.isVerified == null ? "—" : <ActiveBadge active={cafe.isVerified} />}</td>
                      <td onClick={(event) => event.stopPropagation()}>
                        <CafeActions cafe={cafe} onReview={(decision) => setReview({ cafe, decision })} />
                      </td>
                      <td>{dash(cafe.verificationNote)}</td>
                      <td className="admin-nowrap">{dash(cafe.ownerName)}</td>
                      <td className="admin-nowrap">{dash(cafe.email)}</td>
                      <td className="admin-nowrap">{dash(cafe.mobileNo)}</td>
                      <td>{dash(cafe.address)}</td>
                      <td>{dash(cafe.totalStudents)}</td>
                      <td>{dash(cafe.paidStudents)}</td>
                      <td>{dash(cafe.pendingStudents)}</td>
                      <td>{dash(cafe.cancelledStudents)}</td>
                      <td className="admin-nowrap">{date(cafe.joinedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination {...view.pagination} noun="cafes" />
          </>
        )}
      </Panel>
      {review && (
        <CafeReviewModal
          {...review}
          onClose={() => setReview(null)}
          onSaved={() => {
            setReview(null);
            cafes.reload();
            summary.reload();
          }}
        />
      )}
    </>
  );
}

// The page behind a cafe row: the cafe's details and counts, then its students (GET /admin/students?cyberCafeId=)
// with the same filters, search and paging as the main student list
export function CafeStudentsPage({ cafeId, onBack, onOpenStudent }: { cafeId: string; onBack: () => void; onOpenStudent: (studentId: string) => void }) {
  const cafe = useAsync(() => adminCafeApi.one(cafeId), [cafeId]);
  const info = cafe.data;
  const [decision, setDecision] = useState<CafeDecision | null>(null);

  return (
    <>
      <button type="button" className="admin-back" onClick={onBack}>
        <ArrowLeft size={16} /> All cyber cafes
      </button>
      {cafe.error ? (
        <ErrorState title="Couldn't load this cyber cafe" message={cafe.error} onRetry={cafe.reload} />
      ) : cafe.loading || !info ? (
        <Skeleton height={190} radius={14} />
      ) : (
        <section className="admin-panel">
          <header className="admin-panel-head">
            <div>
              <h2>{info.shopName}</h2>
              <p>Cyber cafe details</p>
            </div>
            <div className="admin-panel-actions">
              <CafeActions cafe={info} onReview={setDecision} />
            </div>
          </header>
          <DetailPills
            columns={3}
            items={[
              { label: "Owner", value: info.ownerName },
              { label: "Email", value: info.email },
              { label: "Mobile", value: info.mobileNo },
              { label: "Status", value: info.isVerified == null ? undefined : <ActiveBadge active={info.isVerified} /> },
              { label: "Activated on", value: isApproved(info) && info.verifiedAt ? date(info.verifiedAt) : undefined },
              { label: "Joined", value: info.joinedAt ? date(info.joinedAt) : undefined },
              { label: "Total students", value: info.totalStudents?.toString() },
              { label: "Paid", value: info.paidStudents?.toString() },
              { label: "Payment pending", value: info.pendingStudents?.toString() },
              { label: "Cancelled", value: info.cancelledStudents?.toString() },
              { label: isApproved(info) ? "Remark" : "Reason", value: info.verificationNote, wide: true },
              { label: "Address", value: info.address, wide: true },
            ]}
          />
        </section>
      )}
      <StudentListPanel
        fill
        title={info ? `Students of ${info.shopName}` : "Students"}
        text="Students registered by this cyber cafe. Filters, search and page are kept in the address, so the view can be shared."
        fetchPage={adminApi.students}
        fixed={{ cyberCafeId: cafeId }}
        source={adminFilterSource}
        onOpen={onOpenStudent}
        emptyText="This cyber cafe has not registered any student yet."
      />
      {info && decision && (
        <CafeReviewModal
          cafe={info}
          decision={decision}
          onClose={() => setDecision(null)}
          onSaved={() => {
            setDecision(null);
            cafe.reload();
          }}
        />
      )}
    </>
  );
}
