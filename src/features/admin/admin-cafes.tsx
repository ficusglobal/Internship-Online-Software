import { ArrowLeft } from "lucide-react";
import { adminApi } from "../../lib/admin-api";
import { adminCafeApi, type CyberCafe } from "../../lib/cafe-api";
import { useAsync } from "../../lib/use-async";
import { useListView } from "../../lib/use-list-view";
import { DetailPills } from "../../shared/components/detail-pills";
import { ErrorState } from "../../shared/components/error-state";
import { Pagination } from "../../shared/components/pagination";
import { Skeleton, TableSkeleton } from "../../shared/components/skeleton";
import { ActiveBadge, EmptyState, Panel, SearchInput, SummaryCards } from "./admin-ui";
import { adminFilterSource, StudentListPanel } from "./student-list-panel";

const CAFE_COLUMNS = ["Shop", "Owner", "Email", "Mobile", "Address", "Verified", "Active", "Total", "Paid", "Pending", "Cancelled", "Joined"];

const dash = (value?: string | number) => (value === undefined || value === "" ? "—" : value);
const date = (value?: string) => (value && !Number.isNaN(new Date(value).getTime()) ? new Date(value).toLocaleDateString("en-IN") : "—");
const yesNo = (value?: boolean) => (value === undefined ? "—" : value ? "Yes" : "No");

// SUPER_ADMIN: summary cards, then every cyber cafe. Opening a row shows the students that cafe registered.
export function CafesSection({ onOpen }: { onOpen: (cafeId: string) => void }) {
  const summary = useAsync(() => adminCafeApi.summary());
  const cafes = useAsync(() => adminCafeApi.list());
  const view = useListView<CyberCafe>(cafes.data ?? null, (cafe) => [cafe.shopName, cafe.ownerName, cafe.email, cafe.mobileNo, cafe.address].filter(Boolean).join(" "));
  const stats = summary.data;

  return (
    <>
      <SummaryCards
        loading={summary.loading}
        cards={[
          { label: "Cyber cafes", value: stats?.totalCyberCafes },
          { label: "Verified cafes", value: stats?.verifiedCyberCafes },
          { label: "Students from cafes", value: stats?.studentsByCyberCafes.total },
          { label: "Self-registered students", value: stats?.selfRegisteredStudents.total },
        ]}
      />
      {summary.error && <ErrorState compact title="Couldn't load the summary" message={summary.error} onRetry={summary.reload} />}
      <Panel title="Cyber cafes" text="Every registered cyber cafe, most students first. Open a cafe to see the students it registered.">
        <div className="admin-toolbar">
          <SearchInput value={view.query} onChange={view.setQuery} placeholder="Search shop, owner, email or mobile" label="Search cyber cafes" />
        </div>
        {cafes.error ? (
          <ErrorState title="Couldn't load cyber cafes" message={cafes.error} onRetry={cafes.reload} />
        ) : cafes.loading || !view.rows ? (
          <TableSkeleton headers={CAFE_COLUMNS} rows={8} rowHeight={48} label="Loading cyber cafes" />
        ) : cafes.data && cafes.data.length === 0 ? (
          <EmptyState text="No cyber cafe has registered yet." />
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
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onOpen(cafe.cyberCafeId);
                        }
                      }}
                    >
                      <td className="admin-nowrap"><strong>{cafe.shopName}</strong></td>
                      <td className="admin-nowrap">{dash(cafe.ownerName)}</td>
                      <td className="admin-nowrap">{dash(cafe.email)}</td>
                      <td className="admin-nowrap">{dash(cafe.mobileNo)}</td>
                      <td>{dash(cafe.address)}</td>
                      <td>{yesNo(cafe.isVerified)}</td>
                      <td>{cafe.isActive === undefined ? "—" : <ActiveBadge active={cafe.isActive} />}</td>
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
    </>
  );
}

// The page behind a cafe row: the cafe's details and counts, then its students (GET /admin/students?cyberCafeId=)
// with the same filters, search and paging as the main student list
export function CafeStudentsPage({ cafeId, onBack, onOpenStudent }: { cafeId: string; onBack: () => void; onOpenStudent: (studentId: string) => void }) {
  const cafe = useAsync(() => adminCafeApi.one(cafeId), [cafeId]);
  const info = cafe.data;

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
          </header>
          <DetailPills
            columns={3}
            items={[
              { label: "Owner", value: info.ownerName },
              { label: "Email", value: info.email },
              { label: "Mobile", value: info.mobileNo },
              { label: "Verified", value: yesNo(info.isVerified) },
              { label: "Joined", value: info.joinedAt ? date(info.joinedAt) : undefined },
              { label: "Total students", value: info.totalStudents?.toString() },
              { label: "Paid", value: info.paidStudents?.toString() },
              { label: "Payment pending", value: info.pendingStudents?.toString() },
              { label: "Cancelled", value: info.cancelledStudents?.toString() },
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
    </>
  );
}
