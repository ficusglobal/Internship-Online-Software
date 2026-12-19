import { CalendarCheck, Inbox, MailWarning, Video, type LucideIcon } from "lucide-react";

// Why the email matters. The class lists (Google Meet / Zoom) are matched to students by this address, so a student who
// joins with another account is marked absent. `forStudent`: a cyber cafe is filling in the form for the student.
// `registered`: the student already has an account, so the note is about the email they registered with.
// `compact`: one line per point, for the registration form where the email box must stay in view.
export function EmailNotice({ forStudent = false, registered = false, compact = false }: { forStudent?: boolean; registered?: boolean; compact?: boolean }) {
  const title = registered ? "Important: keep using your registered email" : forStudent ? "Important: use the student's own email" : "Important: use your own active email";
  const hindi = registered ? "अपने पंजीकृत ईमेल का ही उपयोग करें।" : forStudent ? "छात्र का अपना ईमेल ही दर्ज करें।" : "अपना चालू ईमेल ही दर्ज करें।";
  const points: Array<{ icon: LucideIcon; title: string; text: string }> = [
    { icon: CalendarCheck, title: "One email for everything", text: "Attendance, online classes and all internship instructions use this email." },
    { icon: Video, title: "Join every class with it", text: "With a different email in Google Meet or Zoom, the attendance may be marked absent." },
    { icon: Inbox, title: "Check it regularly", text: "Look in the spam folder too, so no instruction is missed." },
  ];
  return (
    <div className={`email-notice ${compact ? "is-compact" : ""}`} role="note">
      <div className="email-notice-head">
        <span className="email-notice-badge" aria-hidden="true">
          <MailWarning size={compact ? 17 : 20} />
        </span>
        <div>
          <strong>{title}</strong>
          <p lang="hi">{hindi}</p>
        </div>
      </div>
      <ul>
        {points.map(({ icon: Icon, title: heading, text }) => (
          <li key={heading}>
            <Icon size={17} aria-hidden="true" />
            <div>
              <b>{heading}{compact && ":"}</b>{" "}
              <span>{text}</span>
            </div>
          </li>
        ))}
      </ul>
      <p className="email-notice-hindi" lang="hi">
        उपस्थिति, ऑनलाइन कक्षा और इंटर्नशिप के सभी निर्देश इसी ईमेल से जुड़े हैं। हर कक्षा में इसी ईमेल से जुड़ें, नहीं तो अनुपस्थिति लग सकती है।
      </p>
    </div>
  );
}
