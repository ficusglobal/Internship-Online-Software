import { Globe, Mail, MapPin, Phone } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { forwardRef, memo, useEffect, useRef, useState, type ReactNode } from "react";
import {
  buildLetterNumber,
  formatCertificateDate,
  formatLetterDate,
  letterIssueDate,
  LETTER_HEIGHT,
  LETTER_WIDTH,
  verificationUrl,
  type LetterDetails,
} from "../../lib/acceptance-letter";
import "../../styles/acceptance-letter-format.css";
import logoUrl from "../../assets/ficus_logo_small.png";
import signatureUrl from "../../assets/signature.png";
import stampUrl from "../../assets/stamp.png";

// WhatsApp's mark, at the size of the other footer icons (the same number as the site's WhatsApp chat)
function WhatsappIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-label="WhatsApp">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

// Both waves live in one full-page SVG used as a background image: html2canvas
// renders background images reliably, unlike multiple inline SVGs.
const letterBackground = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${LETTER_WIDTH}" height="${LETTER_HEIGHT}" viewBox="0 0 794 1123">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#bfe2f6"/><stop offset="1" stop-color="#8fcbef"/></linearGradient></defs>
  <path d="M0 0H794V150C610 60 330 40 0 120Z" fill="url(#sky)"/>
  <path d="M0 108C300 32 590 44 794 136V168C590 78 300 70 0 140Z" fill="#f7941d"/>
  <g transform="translate(0 908) scale(1 0.768)">
    <path d="M0 110C300 220 560 150 794 30V280H0Z" fill="url(#sky)"/>
    <path d="M0 76C300 190 560 118 794 0V34C560 152 300 222 0 110Z" fill="#f7941d"/>
  </g>
</svg>`)}")`;

// Certificate artwork: blue top band with a red sweep, and a blue base with a red sweep
const certificateBackground = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${LETTER_WIDTH}" height="${LETTER_HEIGHT}" viewBox="0 0 794 1123">
  <defs><linearGradient id="cs" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cfe9f8"/><stop offset="1" stop-color="#7fc0ea"/></linearGradient></defs>
  <path d="M0 0H794V84C600 14 300 6 0 60Z" fill="url(#cs)"/>
  <path d="M0 56C300 0 600 8 794 80V92C600 26 300 22 0 70Z" fill="#d7262e"/>
  <g transform="translate(0 1010) scale(1 0.7)">
    <path d="M0 40C260 0 560 60 794 0V193H0Z" fill="url(#cs)"/>
    <path d="M0 22C260 -8 560 46 794 2V20C560 66 260 16 0 40Z" fill="#d7262e"/>
  </g>
</svg>`)}")`;

const CRITERIA = [
  "Technical Knowledge & Application",
  "Quality of Work & Task Completion",
  "Initiative & Problem-Solving Ability",
  "Communication & Interpersonal Skills",
  "Punctuality, Discipline & Professional Conduct",
];

// A printed line with a value (filled in on screen and in the PDF)
function CertificateRow({ label, value, children }: { label: string; value?: string; children?: ReactNode }) {
  return (
    <div className="fg-cert-row">
      <span>{label}</span>
      <span className="fg-cert-value">{value ?? children ?? ""}</span>
    </div>
  );
}

interface AcceptanceLetterDocumentProps {
  details: LetterDetails;
  studentId: string;
  // The acceptance letter is shown after registration; the completion certificate only in the student's
  // certificate section once the internship is over
  page?: "letter" | "certificate";
}

// The letter and the completion certificate, each a fixed A4 canvas (794x1123px, 96dpi), so the
// PDF export matches the preview. The preview is scaled down to fit narrow screens.
export const AcceptanceLetterDocument = memo(forwardRef<HTMLDivElement, AcceptanceLetterDocumentProps>(
  function AcceptanceLetterDocument({ details, studentId, page = "letter" }, ref) {
    const frame = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(1);

    useEffect(() => {
      const node = frame.current;
      if (!node) return;
      const observer = new ResizeObserver(([entry]) =>
        setScale(Math.min(1, entry.contentRect.width / LETTER_WIDTH)),
      );
      observer.observe(node);
      return () => observer.disconnect();
    }, []);

    const universityCode = details.universityCode || "LNMU";
    const issueDate = letterIssueDate(details);

    return (
      <div className="fg-letter-frame" ref={frame} style={{ height: LETTER_HEIGHT * scale }}>
        <div data-letter-scaler style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}>
          <div className="fg-letter-pages" ref={ref}>
            {page === "letter" && (
            <section className="fg-letter" data-letter-page style={{ backgroundImage: letterBackground }}>
              <header className="fg-letter-brand">
                <img className="fg-letter-logo" src={logoUrl} alt="Ficus Global logo" />
                <span>
                  <b>Ficus Global</b>
                  <small>Technology | Innovation | Solution</small>
                </span>
              </header>

              <h1>INTERNSHIP ACCEPTANCE LETTER</h1>

              <div className="fg-letter-meta">
                <span><b>Letter No.</b> <span className="fg-fill">{buildLetterNumber(details)}</span></span>
                <span><b>Date:</b> <span className="fg-fill">{formatLetterDate(issueDate)}</span></span>
              </div>


              <p className="fg-letter-to">To</p>
              <dl className="fg-letter-recipient">
                <dd className="fg-fill">{details.fullName?.toUpperCase()}</dd><dt>(Student Name)</dt>
                <dd className="fg-fill">{details.registrationNumber}</dd><dt>(Registration Number)</dt>
                <dd className="fg-fill fg-fill-small">{details.collegeName?.toUpperCase()}</dd><dt>(Institution)</dt>
              </dl>

              <p>Dear Candidate,</p>
              <p>
                We are pleased to accept your application and offer you internship at our organization. Our
                organizations satisfy all the requirements as provided in the "{universityCode} Internship
                Guidelines for Undergraduate Programmes".
              </p>
              <p>We appreciate your interest in our organization.</p>
              <p>Thank you.</p>

              <div className="fg-letter-sign">
                <div className="fg-letter-sign-block">
                  <div className="fg-letter-sign-art">
                    <img className="fg-letter-signature" src={signatureUrl} alt="" />
                    <img className="fg-letter-stamp" src={stampUrl} alt="" />
                  </div>
                  <p>Supervisor/Head IPO</p>
                  <p>(Signature and seal)</p>
                </div>
                {verificationUrl(details) && (
                  <div className="fg-letter-qr">
                    <QRCodeCanvas value={verificationUrl(details)} size={104} level="M" marginSize={1} />
                    <small>Scan to verify</small>
                  </div>
                )}
              </div>

              {/* Three columns: where we are, email, phone. Every line has its icon. */}
              <footer className="fg-letter-footer">
                <div>
                  <span><MapPin size={14} /> C-6, Central Ashoka, Argora Ranchi Jharkhand, India</span>
                  <span><Globe size={14} /> www.ficusglobal.com</span>
                </div>
                <div>
                  <span><Mail size={14} /> info@ficusglobal.com</span>
                  <span><Mail size={14} /> training@ficusglobal.com</span>
                </div>
                <div>
                  <span><Phone size={14} /> +91-8051333007</span>
                  <span><WhatsappIcon /> +91-7654441009</span>
                </div>
              </footer>
            </section>
            )}

            {page === "certificate" && (
            <section className="fg-certificate" data-letter-page style={{ backgroundImage: certificateBackground }}>
              <p className="fg-cert-reg">Reg-No- UDYAM-JH-00026417</p>
              <div className="fg-cert-brand">
                <img className="fg-letter-logo is-small" src={logoUrl} alt="Ficus Global logo" />
                <span>
                  <span className="fg-cert-logo-text">Ficus Global</span>
                  <span className="fg-cert-tagline">Technology | Innovation | Solution</span>
                </span>
              </div>

              <h2>INTERNSHIP COMPLETION CERTIFICATE</h2>

              <CertificateRow label="Certificate No.:" />
              <CertificateRow label="This is to certify Mr./Mrs." value={details.fullName?.toUpperCase()} />
              <CertificateRow label="S/o or D/o Guardian's Name" value={details.fatherName} />
              <CertificateRow
                label="bearing University Registration/Enrolment No."
                value={details.registrationNumber}
              />
              <CertificateRow label="Name of the Institution" value={details.collegeName} />
              <div className="fg-cert-row">
                <span>Session</span>
                <span className="fg-cert-value fg-cert-value-short">{details.academicSession}</span>
                <span>with Major in Subject</span>
                <span className="fg-cert-value">{details.majorSubject}</span>
              </div>

              <p className="fg-cert-sentence">has successfully completed his/her internship with our organisation.</p>
              <div className="fg-cert-row">
                <span>Internship Duration From</span>
                <span className="fg-cert-value fg-cert-value-short">{formatCertificateDate(details.batchStartDate)}</span>
                <span>to</span>
                <span className="fg-cert-value fg-cert-value-short">{formatCertificateDate(details.batchEndDate)}</span>
              </div>
              <CertificateRow label="Total Hours Completed" value={details.totalDurationHours?.toString()} />

              <p className="fg-cert-assessment">Internship Performance Assessment</p>
              <CertificateRow label="During the internship the student worked on..." />
              <p className="fg-cert-sentence">
                Based on our observation and mentorship, we assess the student's performance as follows:
              </p>

              <table className="fg-cert-table">
                <thead>
                  <tr>
                    <th>S.No.</th>
                    <th>Assessment Criteria</th>
                    <th>Rating (Outstanding / Good / Satisfactory / Needs Improvement)</th>
                  </tr>
                </thead>
                <tbody>
                  {CRITERIA.map((criterion, index) => (
                    <tr key={criterion}>
                      <td>{index + 1}.</td>
                      <td>{criterion}</td>
                      <td />
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="fg-cert-sign">
                <b>Signature of IPO Supervisor/Head</b>
                <div>Name:</div>
                <div>Designation:</div>
                <div>Organization Seal:</div>
                <div>Date:</div>
                <div>Place:</div>
              </div>

              <footer className="fg-cert-footer">
                <div>
                  <span><MapPin size={13} /> C-6, Central Ashoka, Argora Ranchi Jharkhand, India</span>
                  <span><Mail size={13} /> ficusglobal18@gmail.com</span>
                  <span><Globe size={13} /> www.ficusglobal.com</span>
                </div>
                <div>
                  <span><Phone size={13} /> +91-8102853485</span>
                  <span>+91-7545994499</span>
                </div>
              </footer>
            </section>
            )}
          </div>
        </div>
      </div>
    );
  },
  ),
);
