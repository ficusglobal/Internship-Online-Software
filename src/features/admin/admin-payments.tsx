import { Ban } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { adminCafeApi } from "../../lib/cafe-api";
import { adminPaymentApi, formatRupees, methodLabel, type PaymentRow } from "../../lib/payments-api";
import { useAsync } from "../../lib/use-async";
import { useListView } from "../../lib/use-list-view";
import { useUrlState } from "../../lib/use-url-state";
import { DateTimeField } from "../../shared/components/date-time-field";
import { DropdownSelector } from "../../shared/components/dropdown-selector";
import { ErrorState } from "../../shared/components/error-state";
import { Pagination } from "../../shared/components/pagination";
import { TableSkeleton } from "../../shared/components/skeleton";
import { EmptyState, FieldMessage, FormModal, Panel, SearchInput, StatusBadge, SummaryCards, useAdminForm } from "./admin-ui";
import "../../styles/cash.css";

const COLUMNS = ["Paid at", "Student", "Reg. no.", "College", "Batch", "Amount", "Method", "Status", "Receipt", "Collected by", "Cyber cafe", "Settled", "Notes", "Actions"];

const METHOD_OPTIONS = [
  { value: "", label: "All methods" },
  { value: "UPI", label: "Online (UPI)" },
  { value: "CASH", label: "Cash" },
];
const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "PAID", label: "Paid" },
  { value: "CREATED", label: "Created (not paid)" },
  { value: "FAILED", label: "Failed" },
  { value: "CANCELLED", label: "Cancelled" },
];
const COLLECTOR_OPTIONS = [
  { value: "", label: "Admin or cafe" },
  { value: "SUPER_ADMIN", label: "Super admin" },
  { value: "CYBER_CAFE", label: "Cyber cafe" },
];
const SETTLED_OPTIONS = [
  { value: "", label: "Settled or not" },
  { value: "false", label: "Not settled" },
  { value: "true", label: "Settled" },
];

const REASON_MAX = 500;
const dash = (value?: string | number | null) => (value == null || value === "" ? "—" : value);
// API times are India time without a zone: shown as they are
const dateTime = (value?: string | null) => {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  return match ? `${match[3]}-${match[2]}-${match[1]}${match[4] ? ` ${match[4]}:${match[5]}` : ""}` : dash(value);
};

const isPaid = (row: PaymentRow) => (row.status ?? "").toUpperCase() === "PAID";
const sum = (rows: PaymentRow[]) => rows.reduce((total, row) => total + Number(row.amount ?? 0), 0);

// SUPER_ADMIN: every payment (GET /admin/payments, at most 2000 rows, newest first) with the API's filters in the URL,
// totals worked out here, and Cancel for a cash entry (refused once the acceptance letter is issued).
export function PaymentsSection() {
  const [filters, setFilters] = useUrlState({ method: "", status: "", collector: "", person: "", settled: "", cafe: "", from: "", to: "" });
  const [cancelling, setCancelling] = useState<PaymentRow | null>(null);
  const cafes = useAsync(() => adminCafeApi.list());
  const key = JSON.stringify(filters);
  const payments = useAsync(
    () =>
      adminPaymentApi.list({
        method: filters.method,
        status: filters.status,
        collectorType: filters.collector,
        collectedBy: filters.person,
        settled: filters.settled,
        cyberCafeId: filters.cafe,
        fromDate: filters.from,
        toDate: filters.to,
      }),
    [key],
  );
  const view = useListView<PaymentRow>(
    payments.data ?? null,
    (row) => [row.studentName, row.universityRegistrationNumber, row.receiptNumber, row.collegeCode, row.batchName, row.collectedByName, row.cyberCafeName, row.notes].filter(Boolean).join(" "),
    key,
  );

  // Totals of what the filters show (the search box narrows the table only)
  const totals = useMemo(() => {
    const rows = payments.data ?? [];
    const paid = rows.filter(isPaid);
    const cash = paid.filter((row) => row.paymentMethod === "CASH");
    return {
      count: rows.length,
      paidCount: paid.length,
      paid: sum(paid),
      online: sum(paid.filter((row) => row.paymentMethod === "UPI")),
      cash: sum(cash),
      unsettled: sum(cash.filter((row) => row.cyberCafeId && !row.settledAt)),
    };
  }, [payments.data]);

  // People who collected payments (collectedBy filter): every one seen so far, so the list does not shrink with the filters
  const collectors = useRef(new Map<string, string>());
  for (const row of payments.data ?? []) if (row.collectedBy) collectors.current.set(row.collectedBy, row.collectedByName || row.cyberCafeName || row.collectedBy);
  const personOptions = [{ value: "", label: "Everyone" }, ...[...collectors.current].map(([value, label]) => ({ value, label }))];

  const cafeOptions = [{ value: "", label: "All cyber cafes" }, ...(cafes.data ?? []).map((cafe) => ({ value: cafe.cyberCafeId, label: cafe.shopName }))];

  return (
    <>
      <SummaryCards
        loading={payments.loading && !payments.data}
        cards={[
          { label: "Paid payments", value: totals.paidCount },
          { label: "Amount received", value: formatRupees(totals.paid) },
          { label: "Online (UPI)", value: formatRupees(totals.online) },
          { label: "Cash", value: formatRupees(totals.cash) },
        ]}
      />
      <Panel fill title="Payments" text="Every online (UPI) and cash payment. Filters, search and page are kept in the address. Totals count paid payments only.">
        <div className="admin-toolbar">
          <label>
            Method
            <DropdownSelector ariaLabel="Method" value={filters.method} onValueChange={(value) => setFilters({ method: value })} options={METHOD_OPTIONS} />
          </label>
          <label>
            Status
            <DropdownSelector ariaLabel="Status" value={filters.status} onValueChange={(value) => setFilters({ status: value })} options={STATUS_OPTIONS} />
          </label>
          <label>
            Collector type
            <DropdownSelector ariaLabel="Collector type" value={filters.collector} onValueChange={(value) => setFilters({ collector: value })} options={COLLECTOR_OPTIONS} />
          </label>
          <label>
            Collected by
            <DropdownSelector ariaLabel="Collected by" value={filters.person} onValueChange={(value) => setFilters({ person: value })} options={personOptions} />
          </label>
          <label>
            Settled
            <DropdownSelector ariaLabel="Settled" value={filters.settled} onValueChange={(value) => setFilters({ settled: value })} options={SETTLED_OPTIONS} />
          </label>
          <label>
            Cyber cafe
            <DropdownSelector ariaLabel="Cyber cafe" value={filters.cafe} onValueChange={(value) => setFilters({ cafe: value })} options={cafeOptions} />
          </label>
          <label>
            From
            <DateTimeField value={filters.from} max={filters.to || undefined} onValueChange={(value, incomplete) => !incomplete && setFilters({ from: value })} aria-label="From date" />
          </label>
          <label>
            To
            <DateTimeField value={filters.to} min={filters.from || undefined} onValueChange={(value, incomplete) => !incomplete && setFilters({ to: value })} aria-label="To date" />
          </label>
          <SearchInput value={view.query} onChange={view.setQuery} placeholder="Search student, reg. no. or receipt" label="Search payments" />
        </div>
        {payments.data && (
          <p className="cash-totals" role="status">
            <span>
              <b>{totals.count}</b> payment{totals.count === 1 ? "" : "s"} listed{totals.count >= 2000 ? " (the first 2000: narrow the filters)" : ""}
            </span>
            <span>
              Received <b>{formatRupees(totals.paid)}</b>
            </span>
            <span>
              Cash held by cafes <b>{formatRupees(totals.unsettled)}</b>
            </span>
          </p>
        )}
        {payments.error ? (
          <ErrorState title="Couldn't load payments" message={payments.error} onRetry={payments.reload} />
        ) : payments.loading || !view.rows ? (
          <TableSkeleton headers={COLUMNS} rows={8} rowHeight={60} label="Loading payments" />
        ) : payments.data && payments.data.length === 0 ? (
          <EmptyState text="No payments match these filters." />
        ) : view.matches === 0 ? (
          <EmptyState text={`No payments match “${view.query.trim()}”.`} />
        ) : (
          <>
            <div className="admin-table-wrap admin-scroll">
              <table className="admin-table admin-student-table has-actions">
                <thead>
                  <tr>
                    {COLUMNS.map((heading) => (
                      <th key={heading}>{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map((row) => (
                    <tr key={row.paymentId}>
                      <td className="admin-nowrap">{dateTime(row.paidAt)}</td>
                      <td className="admin-nowrap">
                        <strong>{dash(row.studentName)}</strong>
                      </td>
                      <td className="admin-nowrap">{dash(row.universityRegistrationNumber)}</td>
                      <td className="admin-nowrap">{dash(row.collegeCode)}</td>
                      <td className="admin-nowrap">{dash(row.batchName)}</td>
                      <td className="admin-nowrap">{formatRupees(row.amount)}</td>
                      <td className="admin-nowrap">{methodLabel(row.paymentMethod)}</td>
                      <td>
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="admin-nowrap">{dash(row.receiptNumber)}</td>
                      <td className="admin-nowrap">{dash(row.collectedByName)}</td>
                      <td className="admin-nowrap">{dash(row.cyberCafeName)}</td>
                      <td className="admin-nowrap">
                        {row.paymentMethod !== "CASH" || !row.cyberCafeId ? "—" : row.settledAt ? `${dateTime(row.settledAt)}${row.settlementReference ? ` · ${row.settlementReference}` : ""}` : "Not settled"}
                      </td>
                      <td>{dash(row.notes)}</td>
                      <td>
                        {row.paymentMethod === "CASH" && isPaid(row) ? (
                          <button type="button" className="button button-outline" onClick={() => setCancelling(row)}>
                            <Ban size={15} /> Cancel
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination {...view.pagination} noun="payments" />
          </>
        )}
      </Panel>
      {cancelling && (
        <CancelCashModal
          payment={cancelling}
          onClose={() => setCancelling(null)}
          onSaved={() => {
            setCancelling(null);
            payments.reload();
          }}
        />
      )}
    </>
  );
}

// Cancels a cash entry (e.g. entered for the wrong student). A reason is required.
export function CancelCashModal({ payment, onClose, onSaved }: { payment: PaymentRow; onClose: () => void; onSaved: () => void }) {
  const form = useAdminForm({ reason: "" });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const reason = form.values.reason.trim();
    void form.save(reason ? {} : { reason: "Give a reason" }, () => adminPaymentApi.cancel(payment.paymentId, reason), "Cash payment cancelled.", onSaved);
  };
  return (
    <FormModal
      title="Cancel this cash payment?"
      description={`${payment.studentName ?? "The student"} · ${formatRupees(payment.amount)}${payment.receiptNumber ? ` · receipt ${payment.receiptNumber}` : ""}. The registration goes back to payment pending. Not possible once the acceptance letter is issued.`}
      onClose={onClose}
      onSubmit={submit}
      busy={form.busy}
      formError={form.formError}
      submitLabel="Cancel payment"
    >
      <label>
        Reason *
        <textarea rows={3} maxLength={REASON_MAX} value={form.values.reason} onChange={form.change("reason")} placeholder="e.g. Entered for the wrong student" />
        <FieldMessage name="reason" fields={form.fields} />
      </label>
    </FormModal>
  );
}
