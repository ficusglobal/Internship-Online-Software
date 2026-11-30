import { Award, BadgeCheck, CreditCard, FileText, GraduationCap, LayoutDashboard, type LucideIcon, QrCode, ShieldCheck, Sparkles, Store, UserRoundCheck, Users } from "lucide-react";

type Role = "student" | "cyber-cafe" | "admin";

interface HeroCopy {
  kicker: string;
  title: [string, string];
  text: string;
  hindi?: string;
  features: Array<{ icon: LucideIcon; title: string; text: string }>;
  steps: string[];
}

const COPY: Record<string, HeroCopy> = {
  student: {
    kicker: "Your internship journey",
    title: ["Your internship,", "all in one place."],
    text: "Register, pay securely and download your acceptance letter in minutes.",
    hindi: "पंजीकरण करें, सुरक्षित भुगतान करें और मिनटों में स्वीकृति पत्र पाएं।",
    features: [
      { icon: FileText, title: "Acceptance letter", text: "Issued the moment your payment is confirmed." },
      { icon: QrCode, title: "Verified by QR", text: "Colleges scan the code to confirm it is genuine." },
      { icon: Award, title: "Certificate", text: "Download it when your internship is complete." },
    ],
    steps: ["Register", "Pay fee", "Get letter"],
  },
  "student-register": {
    kicker: "Start your internship",
    title: ["Take the first step", "towards your internship."],
    text: "Create your account, add a few details and you are on your way.",
    hindi: "अकाउंट बनाएं, कुछ जानकारी भरें और शुरुआत करें।",
    features: [
      { icon: UserRoundCheck, title: "Quick registration", text: "Five short steps, saved as you go." },
      { icon: CreditCard, title: "Secure payment", text: "Pay online with UPI, cards or net banking." },
      { icon: BadgeCheck, title: "Instant letter", text: "Your acceptance letter, ready to download." },
    ],
    steps: ["Register", "Pay fee", "Get letter"],
  },
  "cyber-cafe": {
    kicker: "Cyber cafe workspace",
    title: ["Register students,", "right from your counter."],
    text: "Register students, collect the fee and hand over their acceptance letter.",
    features: [
      { icon: Users, title: "Your students", text: "Every student you registered, searchable." },
      { icon: CreditCard, title: "Paid and pending", text: "See who has paid at a glance." },
      { icon: FileText, title: "Letters on the spot", text: "Download or print each acceptance letter." },
    ],
    steps: ["Register", "Collect fee", "Print letter"],
  },
  admin: {
    kicker: "Programme administration",
    title: ["Run every programme", "with confidence."],
    text: "Students, cyber cafes, consent letters and acceptance letters in one dashboard.",
    features: [
      { icon: LayoutDashboard, title: "One dashboard", text: "Registrations, payments and letters together." },
      { icon: Store, title: "Cyber cafes", text: "See the students each cafe registered." },
      { icon: ShieldCheck, title: "Reviewed and secure", text: "Approve consent letters, control access." },
    ],
    steps: ["Review", "Approve", "Issue"],
  },
};

// The left half of the sign-in screens: a gradient panel with the promise, three features, the journey and a
// preview of the acceptance letter. Decorative only (aria-hidden parts), so it never gets in the way of the form.
export function LoginHero({ role, registering }: { role: Role; registering: boolean }) {
  const copy = COPY[role === "student" && registering ? "student-register" : role];
  return (
    <aside className="login-hero">
      <div className="login-hero-orbs" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="login-hero-inner">
        <span className="login-hero-kicker">
          <Sparkles size={14} /> {copy.kicker}
        </span>
        <h1>
          {copy.title[0]} <em>{copy.title[1]}</em>
        </h1>
        <p className="login-hero-text">{copy.text}</p>
        {copy.hindi && (
          <p className="login-hero-text login-hero-hindi" lang="hi">
            {copy.hindi}
          </p>
        )}

        <ul className="login-hero-features">
          {copy.features.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <span className="login-hero-icon">
                <Icon size={20} />
              </span>
              <span>
                <b>{title}</b>
                <small>{text}</small>
              </span>
            </li>
          ))}
        </ul>

        <ol className="login-hero-steps" aria-label="How it works">
          {copy.steps.map((step, index) => (
            <li key={step}>
              <span>{index + 1}</span>
              {step}
            </li>
          ))}
        </ol>
      </div>

      {/* A miniature acceptance letter with its QR code */}
      <div className="login-hero-letter" aria-hidden="true">
        <div className="login-hero-letter-head">
          <span className="brand-mark">
            <GraduationCap size={14} />
          </span>
          <b>Ficus Global</b>
          <em>
            <BadgeCheck size={12} /> VERIFIED
          </em>
        </div>
        <div className="login-hero-letter-body">
          <span style={{ width: "70%" }} />
          <span style={{ width: "92%" }} />
          <span style={{ width: "58%" }} />
          <span style={{ width: "80%" }} />
        </div>
        <div className="login-hero-letter-foot">
          <QrCode size={34} />
          <small>Scan to verify</small>
        </div>
      </div>
    </aside>
  );
}
