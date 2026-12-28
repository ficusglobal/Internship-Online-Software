import { Banknote } from "lucide-react";
import { cafePaymentApi, formatRupees, methodLabel, type PaymentRow } from "../../lib/payments-api";
import { useAsync } from "../../lib/use-async";
import { useListView } from "../../lib/use-list-view";
import { ErrorState } from "../../shared/components/error-state";
import { Pagination } from "../../shared/components/pagination";
import { TableSkeleton } from "../../shared/components/skeleton";
import { EmptyState, Panel, SearchInput, StatusBadge, SummaryCards } from "../admin/admin-ui";
import "../../styles/cash.css";

const COLUMNS = ["Paid at", "Student", "Reg. no.", "College", "Batch", "Amount", "Method", "Status", "Receipt", "Handed over", "Notes"];

const dash = (value?: string | number | null) => (value == null || value === "" ? "—" : value);
// API times are India time without a zone: shown as they are
const dateTime = (value?: string | null) => {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  return match ? `${match[3]}-${match[2]}-${match[1]}${match[4] ? ` ${match[4]}:${match[5]}` : ""}` : dash(value);
};

// The cyber cafe's cash screen (GET /cyber-cafe/payments): whether it may take cash, its limit, the cash it holds and
// what is left, then its cash payments. Cash is taken from the registration's payment step or the student's page.
export function CafeCashSection() {
  const info = useAsync(() => cafePaymentApi.info());
  const data = info.data;
  const view = useListView<PaymentRow>(data ? data.payments ?? [] : null, (row) =>
    [row.studentName, row.universityRegistrationNumber, row.receiptNumber, row.collegeCode, row.batchName, row.notes].filter(Boolean).join(" "),
  );

  return (
    <>
      <SummaryCards
        loading={info.loading && !data}
        cards={[
          { label: "Cash payments", value: data ? (data.cashAllowed ? "Allowed" : "Not allowed") : undefined },
          { label: "Cash limit", value: data?.cashAllowed ? formatRupees(data.cashLimit) : data ? "—" : undefined },
          { label: "Cash you hold", value: data ? formatRupees(data.unsettledCash ?? 0) : undefined },
          { label: "You can still take", value: data?.cashAllowed ? formatRupees(data.remainingLimit) : data ? "—" : undefined },
        ]}
      />
      {data && !data.cashAllowed && (
        <p className="admin-alert action-note" role="status">
          <Banknote size={16} /> Your cyber cafe is not allowed to take cash. Students pay online, or ask the admin to allow cash payments.
        </p>
      )}
      <Panel fill title="Cash payments" text="Cash you took from your students. Hand the cash you hold over to the admin; it is then marked as handed over.">
        <div className="admin-toolbar">
          <SearchInput value={view.query} onChange={view.setQuery} placeholder="Search student, reg. no. or receipt" label="Search cash payments" />
        </div>
        {info.error ? (
          <ErrorState title="Couldn't load your cash payments" message={info.error} onRetry={info.reload} />
        ) : info.loading || !view.rows ? (
          <TableSkeleton headers={COLUMNS} rows={6} rowHeight={60} label="Loading cash payments" />
        ) : view.total === 0 ? (
          <EmptyState text="No cash payments yet." />
        ) : view.matches === 0 ? (
          <EmptyState text={`No cash payments match “${view.query.trim()}”.`} />
        ) : (
          <>
            <div className="admin-table-wrap admin-scroll">
              <table className="admin-table admin-student-table">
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
                      <td className="admin-nowrap">{row.settledAt ? dateTime(row.settledAt) : "Not yet"}</td>
                      <td>{dash(row.notes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination {...view.pagination} noun="payments" />
          </>
        )}
      </Panel>
    </>
  );
}
