import { forwardRef, memo, useEffect, useRef, useState } from "react";
import { LETTER_HEIGHT, LETTER_WIDTH } from "../../lib/acceptance-letter";
import { formatHours, formatSheetDate, SHEET_ROWS_PER_PAGE, sheetPages } from "../../lib/attendance";
import type { AttendanceLog } from "../../lib/attendance-api";
import logoUrl from "../../assets/ficus_logo_small.png";
import stampUrl from "../../assets/stamp.png";
import "../../styles/attendance-sheet.css";

// The log plus the student details it does not carry (from the student's own record)
export interface AttendanceSheetData extends AttendanceLog {
  fatherName?: string;
  academicSession?: string;
  mobileNo?: string;
}

// The letterhead's artwork (registration tag, ISO seal, waves, title ribbon) is one full-page SVG shown as an image:
// html2canvas drops some inline SVGs and blurs SVG backgrounds. Drawn at twice the page size, so it stays sharp in the PDF.
const SHEET_ART = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${LETTER_WIDTH * 2}" height="${LETTER_HEIGHT * 2}" viewBox="0 0 794 1123" font-family="Arial, Helvetica, sans-serif">
  <defs>
    <path id="top" d="M712 84A30 30 0 0 1 772 84"/>
    <path id="bottom" d="M706 84A36 36 0 0 0 778 84"/>
  </defs>
  <path d="M0 20H182L172 40H0Z" fill="#2b3478"/><path d="M187 20H192L182 40H177Z" fill="#2b3478"/><path d="M197 20H199L189 40H187Z" fill="#2b3478"/>
  <g transform="translate(-8 0)">
    <circle cx="742" cy="84" r="41" fill="#26304f"/><circle cx="742" cy="84" r="38" fill="none" stroke="#fff" stroke-width="1.2"/>
    <circle cx="742" cy="84" r="25" fill="none" stroke="#fff" stroke-width="1"/>
    <rect x="703" y="72" width="78" height="24" rx="2" fill="#26304f" stroke="#fff" stroke-width="1"/>
    <text x="742" y="91" text-anchor="middle" font-size="20" font-weight="700" fill="#fff" letter-spacing="1">ISO</text>
    <text font-size="8" font-weight="700" fill="#fff" letter-spacing="1"><textPath href="#top" startOffset="50%" text-anchor="middle">CERTIFIED</textPath></text>
    <text font-size="8" font-weight="700" fill="#fff" letter-spacing="1"><textPath href="#bottom" startOffset="50%" text-anchor="middle">COMPANY</textPath></text>
  </g>
  <g transform="translate(0 12)">
  <path d="M0 128C70 178 170 196 270 190C420 180 560 130 794 212V382H0Z" fill="#fbeeb4"/>
  <path d="M60 162C130 190 200 196 270 192C430 182 570 132 794 222V208C590 118 430 172 270 188C200 194 130 188 60 162Z" fill="#1f86c9"/>
  <path d="M90 172C150 188 210 192 270 188C430 172 590 118 794 208V190C590 104 430 166 270 185C210 190 150 186 90 172Z" fill="#23295f"/>
  </g>
  <path d="M0 394H794V398H0Z" fill="#f3d54b"/>
  <path d="M258 412H536V438H258Z" fill="#2b3478"/>
  <path d="M252 408L240 425L252 442H244L232 425L244 408ZM542 408L554 425L542 442H550L562 425L550 408Z" fill="#2b3478"/>
</svg>`)}`;

// The signature is the supervisor's name in a cursive font. Its width at 1px font size is measured once the font is
// ready, so a long name is written just small enough to stay in its place.
function useSignatureWidth(name: string): number {
  // Until it is measured: an average letter of this font
  const [width, setWidth] = useState(name.length * 0.5);
  useEffect(() => {
    let active = true;
    const measure = () => {
      const context = document.createElement("canvas").getContext("2d");
      if (!active || !context || !name) return;
      context.font = '100px "Ficus Signature", "Segoe Script", "Snell Roundhand", cursive';
      setWidth(context.measureText(name).width / 100);
    };
    const ready = document.fonts?.load('100px "Ficus Signature"', name) ?? Promise.resolve();
    ready.then(measure, measure);
    return () => {
      active = false;
    };
  }, [name]);
  return width;
}

const fitSize = (widthAt1px: number, room: number, largest: number) => (widthAt1px > 0 ? Math.min(largest, Math.floor((room / widthAt1px) * 10) / 10) : largest);

function Field({ label, value }: { label: string; value?: string }) {
  return (
    <div className="att-field">
      <span className="att-field-label">{label} :</span>
      <span className="att-field-value" style={{ fontSize: Math.max(9, Math.min(17, Math.floor(300 / (value?.length || 1)))) }}>
        {value}
      </span>
    </div>
  );
}

// The Ficus Global attendance sheet: fixed A4 pages (794x1123px) with 15 days each, scaled down to fit the screen.
// downloadLetterPdf() captures every [data-letter-page] into one PDF, like the acceptance letter.
export const AttendanceSheet = memo(
  forwardRef<HTMLDivElement, { data: AttendanceSheetData }>(function AttendanceSheet({ data }, ref) {
    const frame = useRef<HTMLDivElement>(null);
    const pagesRef = useRef<HTMLDivElement | null>(null);
    const [scale, setScale] = useState(1);
    const [pagesHeight, setPagesHeight] = useState(LETTER_HEIGHT);

    useEffect(() => {
      const node = frame.current;
      if (!node) return;
      const observer = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / LETTER_WIDTH)));
      observer.observe(node);
      return () => observer.disconnect();
    }, []);

    const pages = sheetPages(data.entries);
    useEffect(() => {
      setPagesHeight(pagesRef.current?.offsetHeight ?? LETTER_HEIGHT);
    }, [pages.length]);

    const supervisor = data.supervisorName?.trim() ?? "";
    const signatureWidth = useSignatureWidth(supervisor);
    const isAbsent = (status?: string) => status === "ABSENT";
    const presentDays = data.entries.filter((entry) => !isAbsent(entry.status)).length;
    const totalMinutes = data.entries.reduce((sum, entry) => sum + (isAbsent(entry.status) ? 0 : entry.totalMinutes ?? 0), 0);

    return (
      <div className="att-sheet-frame" ref={frame} style={{ height: pagesHeight * scale }}>
        <div data-letter-scaler style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}>
          <div
            className="att-sheet-pages"
            ref={(node) => {
              pagesRef.current = node;
              if (typeof ref === "function") ref(node);
              else if (ref) ref.current = node;
            }}
          >
            {pages.map((entries, pageIndex) => (
              <section key={pageIndex} className="att-sheet" data-letter-page>
                <img className="att-art" src={SHEET_ART} alt="" />
                <div className="att-reg">Reg-No- UDYAM-JH-00026417</div>
                <div className="att-msme">
                  <div className="att-msme-mark">MSME</div>
                  <div className="att-msme-small">MICRO, SMALL &amp; MEDIUM ENTERPRISES</div>
                  <div className="att-msme-line">Ministry of MSME, Govt. of India</div>
                </div>
                <img className="att-logo" src={logoUrl} alt="Ficus Global logo" />
                <div className="att-brand">Ficus Global</div>
                <div className="att-tagline">Technology | Innovation | Solution</div>
                <div className="att-office">Head Office : C-6 Central Ashoka, Argora, Ranchi (Jharkhand), India</div>

                <div className="att-fields">
                  <div>
                    <Field label="NAME" value={data.studentName?.toUpperCase()} />
                    <Field label="FATHER'S NAME" value={data.fatherName?.toUpperCase()} />
                    <Field label="UNIVERSITY REG. NO" value={data.universityRegistrationNumber} />
                    <Field label="COLLEGE ROLL NO" value={data.collegeRollNumber} />
                    <Field label="MOB NO" value={data.mobileNo} />
                  </div>
                  <div>
                    <Field label="COLLEGE" value={data.collegeName?.toUpperCase()} />
                    <Field label="DEPARTMENT" value={data.department?.toUpperCase()} />
                    <Field label="SESSION" value={data.academicSession} />
                    <Field label="INTERNSHIP START DATE" value={formatSheetDate(data.batchStartDate)} />
                    <Field label="INTERNSHIP END DATE" value={formatSheetDate(data.batchEndDate)} />
                  </div>
                </div>

                <div className="att-title">INTERNSHIP&nbsp; ATTENDANCE LOG</div>

                <img className="att-watermark" src={logoUrl} alt="" />
                <table className="att-table">
                  <thead>
                    <tr>
                      <th />
                      <th>Date</th>
                      <th>Present/Absent (P/A)</th>
                      <th>Total Class Hours</th>
                      <th>Signature</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((entry, index) => (
                      <tr key={entry.date}>
                        <td className="att-day">Day {pageIndex * SHEET_ROWS_PER_PAGE + index + 1}</td>
                        <td>{formatSheetDate(entry.date)}</td>
                        <td>{isAbsent(entry.status) ? "A" : "P"}</td>
                        <td>{isAbsent(entry.status) ? "—" : formatHours(entry.totalMinutes)}</td>
                        <td className="att-sign" style={{ fontSize: fitSize(signatureWidth, 152, 25) }}>
                          {supervisor}
                        </td>
                      </tr>
                    ))}
                    {pageIndex === pages.length - 1 && (
                      <tr className="att-total">
                        <td>Total</td>
                        <td>{data.entries.length} days</td>
                        <td>{presentDays} present</td>
                        <td>{formatHours(totalMinutes)}</td>
                        <td />
                      </tr>
                    )}
                  </tbody>
                </table>

                <div className="att-page-number">
                  Page {pageIndex + 1} of {pages.length}
                </div>
                <div className="att-seal">
                  <img src={stampUrl} alt="" />
                  <div className="att-seal-sign" style={{ fontSize: fitSize(signatureWidth, 220, 34) }}>
                    {supervisor}
                  </div>
                  <div className="att-seal-title">INTERNSHIP SUPERVISOR OFFICER</div>
                  <div className="att-seal-org">Ficus Global</div>
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
    );
  }),
);
