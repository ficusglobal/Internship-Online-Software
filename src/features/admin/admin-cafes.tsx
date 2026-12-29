import { ArrowLeft, Ban, Banknote, Check, HandCoins } from "lucide-react";
import { useState, type FormEvent } from "react";
import { adminPaymentApi, formatRupees } from "../../lib/payments-api";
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
import { ActiveBadge, EmptyState, FieldMessage, FormAlert, FormModal, Panel, rowLink, SearchInput, SummaryCards, useAdminForm } from "./admin-ui";
import { toast } from "../../shared/components/toast";
import "../../styles/cash.css";
import { adminFilterSource, StudentListPanel } from "./student-list-panel";

const CAFE_COLUMNS = ["Shop", "Status", "Reason / remark", "Owner", "Email", "Mobile", "Address", "Total", "Paid", "Pending", "Cancelled", "Cash", "Cash limit", "Cash held", "Joined", "Actions"];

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
          { label: "Students from cafes", value: stats?.studentsByCyberCafes?.total },
          { label: "Self-registered students", value: stats?.selfRegisteredStudents?.total },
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
              <table className="admin-table admin-student-table has-actions">
                <thead>
                  <tr>
                    {CAFE_COLUMNS.map((heading) => (
                      <th key={heading}>{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map((cafe) => (
                    <tr key={cafe.cyberCafeId} aria-label={`Open students of ${cafe.shopName}`} {...rowLink(() => onOpen(cafe.cyberCafeId), true)}>
                      <td className="admin-nowrap"><strong>{cafe.shopName}</strong></td>
                      <td>{cafe.isVerified == null ? "—" : <ActiveBadge active={cafe.isVerified} />}</td>
                      <td>{dash(cafe.verificationNote)}</td>
                      <td className="admin-nowrap">{dash(cafe.ownerName)}</td>
                      <td className="admin-nowrap">{dash(cafe.email)}</td>
                      <td className="admin-nowrap">{dash(cafe.mobileNo)}</td>
                      <td>{dash(cafe.address)}</td>
                      <td>{dash(cafe.totalStudents)}</td>
                      <td>{dash(cafe.paidStudents)}</td>
                      <td>{dash(cafe.pendingStudents)}</td>
                      <td>{dash(cafe.cancelledStudents)}</td>
                      <td className="admin-nowrap">{cafe.cashAllowed == null ? "—" : cafe.cashAllowed ? "Allowed" : "Not allowed"}</td>
                      <td className="admin-nowrap">{cafe.cashAllowed ? formatRupees(cafe.cashLimit) : "—"}</td>
                      <td className="admin-nowrap">{cafe.unsettledCash ? formatRupees(cafe.unsettledCash) : "—"}</td>
                      <td className="admin-nowrap">{date(cafe.joinedAt)}</td>
                      <td>
                        <CafeActions cafe={cafe} onReview={(decision) => setReview({ cafe, decision })} />
                      </td>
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
  const [cashModal, setCashModal] = useState<"" | "permission" | "settle">("");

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
              <button type="button" className="button button-outline" onClick={() => setCashModal("permission")} title={isApproved(info) ? undefined : "Activate the cafe first"} disabled={!isApproved(info) && !info.cashAllowed}>
                <Banknote size={15} /> Cash permission
              </button>
              {Number(info.unsettledCash ?? 0) > 0 && (
                <button type="button" className="button button-outline" onClick={() => setCashModal("settle")}>
                  <HandCoins size={15} /> Settle cash
                </button>
              )}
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
              { label: "Cash payments", value: info.cashAllowed == null ? undefined : info.cashAllowed ? "Allowed" : "Not allowed" },
              { label: "Cash limit", value: info.cashAllowed ? formatRupees(info.cashLimit) : undefined },
              { label: "Cash held (not settled)", value: info.cashAllowed || info.unsettledCash ? formatRupees(info.unsettledCash ?? 0) : undefined },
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
        exportScope="dates"
        onOpen={onOpenStudent}
        emptyText="This cyber cafe has not registered any student yet."
      />
      {info && cashModal === "permission" && (
        <CashPermissionModal
          cafe={info}
          onClose={() => setCashModal("")}
          onSaved={() => {
            setCashModal("");
            cafe.reload();
          }}
        />
      )}
      {info && cashModal === "settle" && (
        <SettleCashModal
          cafe={info}
          onClose={() => setCashModal("")}
          onSaved={() => {
            setCashModal("");
            cafe.reload();
          }}
        />
      )}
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

// Allows the cafe to take cash up to a limit of cash held at a time, or stops it (PUT /admin/cyber-cafes/{id}/cash-permission).
// The cafe must be approved first; a limit is required when allowing.
function CashPermissionModal({ cafe, onClose, onSaved }: { cafe: CyberCafe; onClose: () => void; onSaved: () => void }) {
  const form = useAdminForm({ allowed: cafe.cashAllowed ? "yes" : "no", cashLimit: cafe.cashLimit != null ? String(cafe.cashLimit) : "" });
  const allowing = form.values.allowed === "yes";
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const limit = Number(form.values.cashLimit);
    const errors: Record<string, string> = {};
    if (allowing && (!form.values.cashLimit.trim() || !Number.isFinite(limit) || limit <= 0)) errors.cashLimit = "Enter a cash limit greater than 0";
    void form.save(
      errors,
      () => adminPaymentApi.setCashPermission(cafe.cyberCafeId, allowing ? { allowed: true, cashLimit: limit } : { allowed: false }),
      allowing ? "Cash payments allowed." : "Cash payments stopped.",
      onSaved,
    );
  };
  return (
    <FormModal
      title={`Cash payments for ${cafe.shopName}`}
      description="An allowed cafe can take the fee in cash from its own students, until the cash it holds reaches the limit. It hands the cash over to you, then you settle it."
      onClose={onClose}
      onSubmit={submit}
      busy={form.busy}
      formError={form.formError}
      submitLabel="Save"
    >
      <label>
        Cash payments
        <DropdownSelector
          ariaLabel="Cash payments"
          value={form.values.allowed}
          onValueChange={form.set("allowed")}
          options={[
            { value: "yes", label: "Allowed" },
            { value: "no", label: "Not allowed" },
          ]}
        />
      </label>
      {allowing && (
        <label>
          Cash limit (₹) *
          <input className="input" inputMode="decimal" value={form.values.cashLimit} onChange={form.change("cashLimit")} placeholder="e.g. 10000" />
          <small className="admin-subtext">The most cash the cafe may hold before it hands it over. Cash it holds now: {formatRupees(cafe.unsettledCash ?? 0)}.</small>
          <FieldMessage name="cashLimit" fields={form.fields} />
        </label>
      )}
    </FormModal>
  );
}

// The cafe handed over the money: settles all its unsettled cash, or the payments ticked (POST /admin/cyber-cafes/{id}/settle)
function SettleCashModal({ cafe, onClose, onSaved }: { cafe: CyberCafe; onClose: () => void; onSaved: () => void }) {
  const form = useAdminForm({ reference: "" });
  const payments = useAsync(() => adminPaymentApi.list({ cyberCafeId: cafe.cyberCafeId, method: "CASH", status: "PAID", settled: "false" }), [cafe.cyberCafeId]);
  // null = all of them
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const rows = payments.data ?? [];
  const chosen = picked ? rows.filter((row) => picked.has(row.paymentId)) : rows;
  const amount = chosen.reduce((total, row) => total + Number(row.amount ?? 0), 0);

  const toggle = (paymentId: string) =>
    setPicked((current) => {
      const next = new Set(current ?? rows.map((row) => row.paymentId));
      if (next.has(paymentId)) next.delete(paymentId);
      else next.add(paymentId);
      return next;
    });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const reference = form.values.reference.trim();
    const errors: Record<string, string> = {};
    if (!reference) errors.reference = "Enter the reference of the hand-over (e.g. the UPI transaction number)";
    if (picked && picked.size === 0) errors.reference = errors.reference ?? "Tick at least one payment";
    let message = "";
    void form.save(
      errors,
      async () => {
        const result = await adminPaymentApi.settle(cafe.cyberCafeId, reference, picked ? [...picked] : undefined);
        message = `Settled ${formatRupees(result.settledAmount ?? amount)}. Cash still held: ${formatRupees(result.unsettledCash ?? 0)}.`;
      },
      "",
      () => {
        toast.success(message);
        onSaved();
      },
    );
  };

  return (
    <FormModal
      title={`Settle cash from ${cafe.shopName}`}
      description={`Cash held now: ${formatRupees(cafe.unsettledCash ?? 0)}. Untick payments the cafe has not handed over yet.`}
      onClose={onClose}
      onSubmit={submit}
      busy={form.busy}
      formError={form.formError}
      submitLabel={`Settle ${formatRupees(amount)}`}
    >
      {payments.error ? (
        <FormAlert message={`The cash payments could not be loaded: ${payments.error}`} onRetry={payments.reload} />
      ) : payments.loading ? (
        <Skeleton height={120} radius={10} />
      ) : rows.length === 0 ? (
        <p className="admin-muted">No unsettled cash payment was found. Settling without a list settles everything the cafe holds.</p>
      ) : (
        <div className="cash-pick-list" role="group" aria-label="Cash payments to settle">
          {rows.map((row) => (
            <label key={row.paymentId}>
              <input type="checkbox" checked={picked ? picked.has(row.paymentId) : true} onChange={() => toggle(row.paymentId)} />
              <span>
                {row.studentName ?? "Student"} · {formatRupees(row.amount)}
                {row.receiptNumber ? ` · ${row.receiptNumber}` : ""}
                {row.paidAt ? ` · ${row.paidAt.slice(0, 10).split("-").reverse().join("-")}` : ""}
              </span>
            </label>
          ))}
        </div>
      )}
      <label>
        Reference *
        <input className="input" value={form.values.reference} onChange={form.change("reference")} maxLength={200} placeholder="e.g. UPI 452198…" />
        <FieldMessage name="reference" fields={form.fields} />
      </label>
    </FormModal>
  );
}
