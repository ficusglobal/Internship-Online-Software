import { ArrowRight, BadgeCheck, CalendarCheck, ChevronDown, Clock, CreditCard, FileCheck2, GraduationCap, Globe, Handshake, Landmark, type LucideIcon, Mail, MapPin, MessageCircle, Phone, QrCode, Smartphone, Store, UserCheck, Wallet } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { COURSES_LABEL, COURSE_LABEL } from "../../constants/labels";
import { Link, useLocation } from "react-router-dom";
// Photos from Unsplash (free to use, no credit needed): photo-1571260899304-425eee4c7efc, photo-1531482615713-2afd69097998
import cafeImage from "../../assets/banner-cafe.webp";
import studentImage from "../../assets/banner-student.webp";
import { paths } from "../../lib/routes";
import { preload } from "../../lib/screens";
import { useAsync } from "../../lib/use-async";
import { BrandLogo } from "../../shared/components/brand-logo";
import { ErrorState } from "../../shared/components/error-state";
import { Skeleton } from "../../shared/components/skeleton";
import { EmailNotice } from "../registration/email-notice";
import { CAFE_FAQS, STUDENT_FAQS, type Faq } from "./home-content";
import { loadCatalog, type CatalogCourse } from "./home-data";
import "../../styles/home-page.css";

interface HomePageProps {
  onRegister: () => void;
  onLogin: () => void;
  onCafeRegister: () => void;
  onCafeLogin: () => void;
}

const formatDate = (value?: string) => {
  if (!value) return "";
  const [year, month, day] = value.slice(0, 10).split("-");
  return year && month && day ? `${day}-${month}-${year}` : "";
};

// The home page: banner (students and cyber cafes as sliding tabs), the course list, features, the cyber cafe partner banner and FAQs.
// The navigation bar is rendered by the caller (it is shared with the other public pages).
export function HomePage({ onRegister, onLogin, onCafeRegister, onCafeLogin }: HomePageProps) {
  const catalog = useAsync(loadCatalog);
  const courses = catalog.data ?? [];
  const { hash, key } = useLocation();

  // The header's We Provide / FAQ / Contact links open /#features etc.: scroll to that section (smoothly)
  useEffect(() => {
    const id = hash.replace(/^#/, "");
    if (!id) return;
    const frame = window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    return () => window.cancelAnimationFrame(frame);
  // `key` changes on every click, so choosing the same link again scrolls back to it
  }, [hash, key]);

  return (
    <div className="home">
      <Hero onRegister={onRegister} onLogin={onLogin} onCafeRegister={onCafeRegister} onCafeLogin={onCafeLogin} />
      <div className="home-wrap home-notice">
        <EmailNotice />
      </div>
      <CoursesSection catalog={catalog} courses={courses} onRegister={onRegister} />
      <FeaturesSection />
      <PartnerBanner onCafeRegister={onCafeRegister} onCafeLogin={onCafeLogin} />
      <FaqSection />
      <HomeFooter onRegister={onRegister} onLogin={onLogin} onCafeRegister={onCafeRegister} onCafeLogin={onCafeLogin} />
    </div>
  );
}

// ---------------------------------------------------------------- footer

const CONTACTS: Array<{ icon: LucideIcon; label: string; value: string; href?: string; wide?: boolean }> = [
  { icon: Mail, label: "Email", value: "training@ficusglobal.com", href: "mailto:training@ficusglobal.com" },
  { icon: Phone, label: "Phone", value: "7654441009", href: "tel:+917654441009" },
  { icon: MessageCircle, label: "WhatsApp", value: "Chat with support", href: "https://wa.me/917654441009" },
  { icon: Globe, label: "Website", value: "ficusglobal.com", href: "https://ficusglobal.com/" },
  { icon: MapPin, label: "Head office", value: "Central Ashoka, Argora, Ranchi", wide: true },
  { icon: MapPin, label: "Branch office", value: "Oppt. Red Rose Public School, Near S.K College, Thatia, Rosera, Samastipur", wide: true },
];

function HomeFooter({ onRegister, onLogin, onCafeRegister, onCafeLogin }: HomePageProps) {
  return (
    <footer className="home-footer" id="contact">
      <div className="home-wrap home-footer-grid">
        <div className="home-footer-about">
          <BrandLogo tagline light />
          <p>Online internship registration with consent letter, secure payment and a QR-verified acceptance letter.</p>
        </div>
        <nav aria-label="Students">
          <h3>Students</h3>
          <button type="button" onClick={onRegister}>Sign up</button>
          <button type="button" onClick={onLogin}>Sign in</button>
          <Link to={`${paths.home}#courses`}>{COURSES_LABEL}</Link>
          <Link to={`${paths.home}#faq`}>FAQ</Link>
        </nav>
        <nav aria-label="Cyber cafes">
          <h3>Cyber cafes</h3>
          <button type="button" onClick={onCafeRegister}>Sign up</button>
          <button type="button" onClick={onCafeLogin}>Sign in</button>
          <Link to={`${paths.home}#features`}>We Provide</Link>
        </nav>
        <section className="home-footer-contact" aria-label="Contact us">
          <h3>Contact us</h3>
          <ul>
            {CONTACTS.map(({ icon: Icon, label, value, href, wide }) => {
              const content = (
                <>
                  <Icon size={18} />
                  <span>
                    <small>{label}</small>
                    {value}
                  </span>
                </>
              );
              return (
                <li key={label} className={wide ? "is-wide" : undefined}>
                  {href ? (
                    <a href={href} {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                      {content}
                    </a>
                  ) : (
                    <div>{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
      <div className="home-wrap home-footer-bottom">
        <small>© 2026 <strong className="home-footer-brand">Ficus Global</strong>. All rights reserved.</small>
      </div>
    </footer>
  );
}

// ---------------------------------------------------------------- banner

// How long a slide stays before the next one comes in (ms)
const SLIDE_MS = 2000;

interface BannerSlide {
  key: string;
  name: string;
  image: string;
  imageAlt: string;
  title: ReactNode;
  text: string;
  hindi: string;
  points: string[];
  primary: { label: string; onClick: () => void; onIntent?: () => void };
  secondary: { label: string; onClick: () => void };
}

// The banner: two tabs (students, cyber cafes) that slide between a photo with details and buttons. It moves on by
// itself until the visitor picks a tab or swipes; it waits while the pointer or the keyboard focus is on it.
function Hero({ onRegister, onLogin, onCafeRegister, onCafeLogin }: HomePageProps) {
  // `move` is how the slide came in: "next" from the right, "back" from the left, none on the first view
  const [{ index, move }, setSlide] = useState<{ index: number; move?: "next" | "back" }>({ index: 0 });
  const hovered = useRef(false);
  const focused = useRef(false);
  const swipeFrom = useRef<{ x: number; y: number } | null>(null);
  const panels = useRef<Array<HTMLDivElement | null>>([]);

  const slides: BannerSlide[] = [
    {
      key: "student",
      name: "Students",
      image: studentImage,
      imageAlt: "Indian college students studying together on campus",
      title: <>Start your <em>internship journey</em></>,
      text: "Choose your Purposed Course, register online and download an acceptance letter that any college can verify by QR code.",
      hindi: "कोर्स चुनें, पंजीकरण करें और मिनटों में स्वीकृति पत्र पाएं।",
      points: ["Acceptance letter with QR", "Well Trained Coordinator", "Certificate on completion", "Fully online"],
      primary: { label: "Internship Registration", onClick: onRegister, onIntent: () => preload("registration") },
      secondary: { label: "Internship Login", onClick: onLogin },
    },
    {
      key: "cafe",
      name: "Cyber cafes",
      image: cafeImage,
      imageAlt: "A man working at a computer, with Indian flags on the desk behind",
      title: <>Become a <em>cyber cafe partner</em></>,
      text: "Register students from your own shop, take their payment online, print their letters and track everyone in your dashboard.",
      hindi: "अपनी दुकान से विद्यार्थियों का पंजीकरण करें और पत्र प्रिंट करें।",
      points: ["Register from your shop", "Secure online payment", "Print letters instantly", "Track every student"],
      primary: { label: "Register", onClick: onCafeRegister },
      secondary: { label: "Login", onClick: onCafeLogin },
    },
  ];
  const count = slides.length;

  // Slides on its own every SLIDE_MS, always forward. It waits only while the mouse is on a slide's buttons (so a click
  // never lands on the other slide's button) or the keyboard is in the banner. A swipe or a dot restarts the wait
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (!hovered.current && !focused.current && !document.hidden) setSlide((current) => ({ index: (current.index + 1) % count, move: "next" }));
    }, SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [index, count]);

  // The slide that is out of view cannot be tabbed to or read out (React 18 has no `inert` prop)
  useEffect(() => {
    panels.current.forEach((panel, position) => panel?.toggleAttribute("inert", position !== index));
  }, [index]);

  return (
    <section
      className="hp-banner"
      aria-roledescription="carousel"
      aria-label="Students and cyber cafes"
      onFocus={(event) => (focused.current = event.target.matches(":focus-visible"))}
      onBlur={() => (focused.current = false)}
    >
      <div className="home-wrap">
        <div
          className="hp-slides"
          onTouchStart={(event) => (swipeFrom.current = { x: event.touches[0].clientX, y: event.touches[0].clientY })}
          onTouchEnd={(event) => {
            const from = swipeFrom.current;
            swipeFrom.current = null;
            if (!from) return;
            const dx = event.changedTouches[0].clientX - from.x;
            const dy = event.changedTouches[0].clientY - from.y;
            // A sideways swipe, not a scroll
            if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
            const step = dx < 0 ? 1 : count - 1;
            setSlide({ index: (index + step) % count, move: dx < 0 ? "next" : "back" });
          }}
        >
          <div className="hp-track" data-move={move}>
            {slides.map((slide, position) => {
              // The page's main heading is the first slide's title; both look the same
              const Heading = position === 0 ? "h1" : "h2";
              return (
                <div
                  key={slide.key}
                  ref={(element) => (panels.current[position] = element)}
                  className={`hp-slide ${position === index ? "is-on" : ""}`}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={slide.name}
                >
                  <div className="hp-slide-copy">
                    <Heading className="hp-slide-title">{slide.title}</Heading>
                    <div className="hp-slide-text">
                      <p>{slide.text}</p>
                      <p lang="hi">{slide.hindi}</p>
                    </div>
                    <ul className="hp-slide-points">
                      {slide.points.map((point) => (
                        <li key={point}>
                          <BadgeCheck size={18} /> {point}
                        </li>
                      ))}
                    </ul>
                    <div
                      className="hp-slide-actions"
                      onPointerEnter={(event) => (hovered.current = event.pointerType === "mouse")}
                      onPointerLeave={() => (hovered.current = false)}
                    >
                      <button type="button" className={`home-btn is-light ${slide.key === "student" ? "action-button" : ""}`} onClick={slide.primary.onClick} onPointerEnter={slide.primary.onIntent} onFocus={slide.primary.onIntent}>
                        {slide.primary.label} <ArrowRight size={16} />
                      </button>
                      <button type="button" className="home-btn is-outline-light" onClick={slide.secondary.onClick}>
                        {slide.secondary.label}
                      </button>
                    </div>
                  </div>
                  <div className="hp-slide-image">
                    <img src={slide.image} alt={slide.imageAlt} width={1100} height={820} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="hp-dots">
          {slides.map(({ key, name }, position) => (
            <button key={key} type="button" aria-label={`Show ${name.toLowerCase()}`} aria-current={position === index} onClick={() => position !== index && setSlide({ index: position, move: position > index ? "next" : "back" })} />
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- courses

function SectionHead({ eyebrow, title, text }: { eyebrow: string; title: ReactNode; text?: string }) {
  return (
    <header className="home-section-head">
      <span className="home-eyebrow">{eyebrow}</span>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
    </header>
  );
}

function CoursesSection({ catalog, courses, onRegister }: { catalog: { loading: boolean; error: string; reload: () => void }; courses: CatalogCourse[]; onRegister: () => void }) {
  return (
    <section className="home-section" id="courses">
      <div className="home-wrap">
        <SectionHead eyebrow={COURSES_LABEL} title={<>Choose your <em>{COURSE_LABEL}</em></>} text="Each one comes with a verified acceptance letter." />
        {catalog.error ? (
          <ErrorState title="Couldn't load the courses" message={catalog.error} onRetry={catalog.reload} />
        ) : catalog.loading ? (
          <div className="home-grid">
            {[0, 1, 2].map((key) => (
              <div className="home-card" key={key} role="status" aria-busy="true" aria-label="Loading course">
                <Skeleton height={20} width="30%" />
                <Skeleton height={26} width="80%" />
                <Skeleton height={14} />
                <Skeleton height={14} />
                <Skeleton height={44} radius={12} />
              </div>
            ))}
          </div>
        ) : courses.length === 0 ? (
          <p className="home-empty">New courses will be listed here soon.</p>
        ) : (
          <div className="home-grid home-course-grid">
            {courses.map((course) => (
              <article className="home-card home-course" key={course.id}>
                <div className="home-course-top">
                  <span className="home-course-icon">
                    <GraduationCap size={22} />
                  </span>
                  <span className="home-chip">{course.code}</span>
                </div>
                <div className="home-course-body">
                  <h3>{course.name}</h3>
                  <p>{course.description || "Hands-on training with a certificate and an acceptance letter once your payment is confirmed."}</p>
                </div>
                <div className="home-course-foot">
                  {(course.hours || course.nextStart) && (
                    <ul className="home-course-facts">
                      {course.hours ? (
                        <li>
                          <Clock size={14} /> {course.hours} hours
                        </li>
                      ) : null}
                      {course.nextStart ? (
                        <li>
                          <CalendarCheck size={14} /> Starts {formatDate(course.nextStart)}
                        </li>
                      ) : null}
                    </ul>
                  )}
                  <button type="button" className="home-btn is-primary action-button" onClick={onRegister} onPointerEnter={() => preload("registration")} onFocus={() => preload("registration")}>
                    Enroll now <ArrowRight size={15} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- features

function FeaturesSection() {
  return (
    <section className="home-section is-tinted" id="features">
      <div className="home-wrap">
        <SectionHead eyebrow="We Provide" title={<>Everything you need, <em>nothing you don't</em></>} text="From registration to your acceptance letter, every step happens online." />
        <div className="home-features">
          <article className="home-feature is-wide">
            <span className="home-feature-icon">
              <CalendarCheck size={22} />
            </span>
            <h3>
              Attendance management <span className="home-soon">Coming soon</span>
            </h3>
            <p>Daily attendance for every batch, in one place for students, colleges and administrators.</p>
            <ul>
              <li>Mark and review attendance batch by batch</li>
              <li>See your own attendance record at a glance</li>
              <li>Simple reports for colleges</li>
            </ul>
          </article>

          <article className="home-feature is-wide is-pay">
            <span className="home-feature-icon">
              <CreditCard size={22} />
            </span>
            <h3>Razorpay Checkout</h3>
            <p>Pay the convenience fee on Razorpay's secure checkout, in the last step of your registration.</p>
            <ul className="home-methods">
              <li>
                <Smartphone size={16} /> UPI
              </li>
              <li>
                <CreditCard size={16} /> Debit card
              </li>
              <li>
                <CreditCard size={16} /> Credit card
              </li>
              <li>
                <Landmark size={16} /> Net banking
              </li>
              <li>
                <Wallet size={16} /> Wallets
              </li>
            </ul>
            <small>The methods you see depend on your bank and Razorpay's settings. Paid, but the tab closed? Refresh — it is confirmed automatically.</small>
          </article>

          <Feature icon={<QrCode size={22} />} title="Acceptance letter with QR" text="Issued as soon as you are enrolled. Any college can scan the QR code to confirm it is genuine." />
          <Feature icon={<FileCheck2 size={22} />} title="Consent letter and photo" text="Upload your signed consent letter and a passport-size photo. Rejected? You see the reason and upload again." />
          <Feature icon={<MessageCircle size={22} />} title="WhatsApp batch group" text="Your batch group link is on your letter page and in your email once you have paid." />
          <Feature icon={<UserCheck size={22} />} title="Certificate on completion" text="When the internship is over, download your completion certificate from your student home." />
        </div>
      </div>
    </section>
  );
}

function Feature({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <article className="home-feature">
      <span className="home-feature-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
    </article>
  );
}

// ---------------------------------------------------------------- partner banner

function PartnerBanner({ onCafeRegister, onCafeLogin }: { onCafeRegister: () => void; onCafeLogin: () => void }) {
  return (
    <section className="home-section home-partner-section">
      <div className="home-wrap">
        <div className="home-partner">
          <div className="home-partner-glow" aria-hidden="true" />
          <div className="home-partner-copy">
            <span className="home-badge">
              <Handshake size={15} /> Partner programme
            </span>
            <h2>Become a Ficus cyber cafe partner</h2>
            <p>Register students from your counter, take the payment online, hand over their acceptance letter and keep track of every student you registered — Paid, Pending and Cancelled — in your own dashboard.</p>
            <div className="home-cta">
              <button type="button" className="home-btn is-light" onClick={onCafeRegister}>
                Become a partner <ArrowRight size={16} />
              </button>
              <button type="button" className="home-btn is-outline-light" onClick={onCafeLogin}>
                Cyber cafe login
              </button>
            </div>
          </div>
          <ul className="home-partner-points">
            <li>
              <Store size={18} /> Register students from your own shop
            </li>
            <li>
              <CreditCard size={18} /> Payment collected online through Razorpay
            </li>
            <li>
              <QrCode size={18} /> Letters with QR, ready to print
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- FAQ

function FaqSection() {
  const [group, setGroup] = useState<"student" | "cafe">("student");
  const [open, setOpen] = useState<string | null>(null);
  const faqs: Faq[] = group === "student" ? STUDENT_FAQS : CAFE_FAQS;

  return (
    <section className="home-section" id="faq">
      <div className="home-wrap home-faq-wrap">
        <SectionHead eyebrow="FAQ" title={<>Frequently asked <em>questions</em></>} text="Quick answers for students and cyber cafes. Still stuck? Write to training@ficusglobal.com." />
        <div className="home-tabs" role="tablist" aria-label="Question group">
          <button type="button" role="tab" aria-selected={group === "student"} className={group === "student" ? "is-active" : ""} onClick={() => { setGroup("student"); setOpen(null); }}>
            <GraduationCap size={16} /> Internship panel
          </button>
          <button type="button" role="tab" aria-selected={group === "cafe"} className={group === "cafe" ? "is-active" : ""} onClick={() => { setGroup("cafe"); setOpen(null); }}>
            <Store size={16} /> Cyber cafe
          </button>
        </div>
        <div className="home-faq" role="tabpanel">
          {faqs.map((item) => {
            const expanded = open === item.question;
            return (
              <div className={`home-faq-item ${expanded ? "is-open" : ""}`} key={item.question}>
                <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : item.question)}>
                  <span>{item.question}</span>
                  <ChevronDown size={18} />
                </button>
                {expanded && <p>{item.answer}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
