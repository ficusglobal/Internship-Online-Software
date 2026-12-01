import { ArrowRight, BadgeCheck, CalendarCheck, ChevronDown, ChevronLeft, ChevronRight, Clock, CreditCard, FileCheck2, GraduationCap, Handshake, Landmark, Mail, MapPin, MessageCircle, Phone, QrCode, ShieldCheck, Smartphone, Sparkles, Store, UserCheck, Wallet } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { preload } from "../../lib/screens";
import { useAsync } from "../../lib/use-async";
import { formatCurrency } from "../../lib/utils";
import { BrandLogo } from "../../shared/components/brand-logo";
import { ErrorState } from "../../shared/components/error-state";
import { Skeleton } from "../../shared/components/skeleton";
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

// How long each slide stays (ms)
const SLIDE_MS = 4500;

const priceOf = (course: CatalogCourse) => (course.fee !== undefined ? formatCurrency(course.fee) : "Fee soon");

// The home page: banner with a sliding course card, the course list, features, the cyber cafe partner banner and FAQs.
// The navigation bar is rendered by the caller (it is shared with the other public pages).
export function HomePage({ onRegister, onLogin, onCafeRegister, onCafeLogin }: HomePageProps) {
  const catalog = useAsync(loadCatalog);
  const courses = catalog.data ?? [];
  const { hash, key } = useLocation();

  // The header's Features / FAQ / Contact links open /#features etc.: scroll to that section (smoothly)
  useEffect(() => {
    const id = hash.replace(/^#/, "");
    if (!id) return;
    const frame = window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    return () => window.cancelAnimationFrame(frame);
  // `key` changes on every click, so choosing the same link again scrolls back to it
  }, [hash, key]);

  return (
    <div className="home">
      <Hero courses={courses} loading={catalog.loading} failed={Boolean(catalog.error)} onRegister={onRegister} onLogin={onLogin} />
      <CoursesSection catalog={catalog} courses={courses} onRegister={onRegister} />
      <FeaturesSection />
      <PartnerBanner onCafeRegister={onCafeRegister} onCafeLogin={onCafeLogin} />
      <FaqSection />
      <footer className="home-footer" id="contact">
        <div className="home-wrap home-footer-inner">
          <BrandLogo tagline />
          <p>
            <span>
              <Mail size={14} /> ficusglobal18@gmail.com
            </span>
            <span>
              <Phone size={14} /> 7654441009
            </span>
            <span>
              <MapPin size={14} /> C-6, Central, Ashoka, Argora, Ranchi, Jharkhand
            </span>
          </p>
          <small>© 2026 Ficus Global. All rights reserved.</small>
        </div>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------- banner and sliding course card

function Hero({ courses, loading, failed, onRegister, onLogin }: { courses: CatalogCourse[]; loading: boolean; failed: boolean; onRegister: () => void; onLogin: () => void }) {
  return (
    <section className="home-hero">
      <div className="home-hero-glow" aria-hidden="true" />
      <div className="home-wrap home-hero-grid">
        <div className="home-hero-copy">
          <span className="home-kicker">
            <Sparkles size={14} /> Internship programme
          </span>
          <h1>
            Build real skills with an <em>industry internship</em>
          </h1>
          <p>
            Pick a course, register online, pay securely and get your acceptance letter in minutes — verified by a QR code that any college can scan.
          </p>
          <p className="home-hindi" lang="hi">
            कोर्स चुनें, ऑनलाइन पंजीकरण करें, सुरक्षित भुगतान करें और मिनटों में स्वीकृति पत्र पाएं।
          </p>
          <div className="home-cta">
            <button type="button" className="home-btn is-primary" onClick={onRegister} onPointerEnter={() => preload("registration")} onFocus={() => preload("registration")}>
              Enroll now <ArrowRight size={16} />
            </button>
            <button type="button" className="home-btn is-ghost" onClick={onLogin}>
              Student login
            </button>
          </div>
          <ul className="home-trust">
            <li>
              <BadgeCheck size={16} /> Acceptance letter with QR
            </li>
            <li>
              <ShieldCheck size={16} /> Secure Razorpay payment
            </li>
            <li>
              <FileCheck2 size={16} /> Fully online
            </li>
          </ul>
        </div>

        <CourseSlider courses={courses} loading={loading} failed={failed} onRegister={onRegister} />
      </div>
    </section>
  );
}

// The summary card: a short line about the programme and a slider of the available courses (auto-advances, pauses on hover)
function CourseSlider({ courses, loading, failed, onRegister }: { courses: CatalogCourse[]; loading: boolean; failed: boolean; onRegister: () => void }) {
  const [index, setIndex] = useState(0);
  const paused = useRef(false);
  const count = courses.length;

  useEffect(() => {
    if (count < 2) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (!paused.current) setIndex((current) => (current + 1) % count);
    }, SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [count]);

  useEffect(() => {
    if (index >= count && count > 0) setIndex(0);
  }, [count, index]);

  const go = (next: number) => setIndex((next + count) % count);

  return (
    <aside
      className="home-slider"
      aria-label="Available courses"
      onMouseEnter={() => (paused.current = true)}
      onMouseLeave={() => (paused.current = false)}
      onFocus={() => (paused.current = true)}
      onBlur={() => (paused.current = false)}
    >
      <div className="home-slider-glow" aria-hidden="true" />
      <div className="home-slider-top">
        <span className="home-live">
          <i aria-hidden="true" /> Admissions open
        </span>
        {count > 1 && (
          <span className="home-count" aria-hidden="true">
            {index + 1} / {count}
          </span>
        )}
      </div>
      <header>
        <span className="home-slider-icon">
          <GraduationCap size={22} />
        </span>
        <div>
          <h2>Available courses</h2>
          <p>Short, practical internships with an acceptance letter on payment.</p>
        </div>
      </header>

      {loading ? (
        <div className="home-slide-skeleton" role="status" aria-busy="true" aria-label="Loading courses">
          <Skeleton height={18} width="40%" />
          <Skeleton height={26} width="85%" />
          <Skeleton height={14} />
          <Skeleton height={14} width="70%" />
        </div>
      ) : failed || count === 0 ? (
        <div className="home-slide-empty">
          <p>{failed ? "We could not load the courses right now." : "New courses are coming soon."}</p>
        </div>
      ) : (
        <>
          <div className="home-slides" aria-live="polite">
            <div className="home-slides-track" style={{ transform: `translateX(-${index * 100}%)` }}>
              {courses.map((course, position) => (
                <article className={`home-slide tone-${position % 4}`} key={course.id} aria-hidden={position !== index} aria-label={`${position + 1} of ${count}: ${course.name}`}>
                  <span className="home-slide-mark" aria-hidden="true">
                    {course.code}
                  </span>
                  <span className="home-chip">{course.code}</span>
                  <h3>{course.name}</h3>
                  <p>{course.description || "Hands-on training with a certificate and acceptance letter."}</p>
                  <div className="home-slide-meta">
                    {course.hours ? (
                      <span>
                        <Clock size={13} /> {course.hours} hours
                      </span>
                    ) : null}
                    {course.nextStart ? (
                      <span>
                        <CalendarCheck size={13} /> Starts {formatDate(course.nextStart)}
                      </span>
                    ) : null}
                  </div>
                  <div className="home-slide-foot">
                    <div>
                      <small>Fee</small>
                      <strong>{priceOf(course)}</strong>
                    </div>
                    <button type="button" className="home-slide-cta" tabIndex={position === index ? 0 : -1} onClick={onRegister}>
                      Enroll now <ArrowRight size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
          {count > 1 && (
            <div className="home-slider-controls">
              <button type="button" aria-label="Previous course" onClick={() => go(index - 1)}>
                <ChevronLeft size={16} />
              </button>
              <div className="home-bars" role="tablist" aria-label="Choose a course">
                {courses.map((course, position) => (
                  <button key={course.id} type="button" role="tab" aria-selected={position === index} aria-label={course.name} className={position === index ? "is-active" : position < index ? "is-done" : ""} onClick={() => setIndex(position)}>
                    {/* The active bar fills while the slide is shown (restarted by the key) */}
                    {position === index && <span key={index} style={{ animationDuration: `${SLIDE_MS}ms` }} />}
                  </button>
                ))}
              </div>
              <button type="button" aria-label="Next course" onClick={() => go(index + 1)}>
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </aside>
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
        <SectionHead eyebrow="Courses" title={<>Choose the course that <em>fits you</em></>} text="Every course ends with a verified acceptance letter. Fees are per batch and are shown before you pay." />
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
          <div className="home-grid">
            {courses.map((course) => (
              <article className="home-card home-course" key={course.id}>
                <div className="home-course-top">
                  <span className="home-chip">{course.code}</span>
                  {course.hours ? (
                    <span className="home-meta">
                      <Clock size={13} /> {course.hours} hours
                    </span>
                  ) : null}
                </div>
                <h3>{course.name}</h3>
                <p>{course.description || "Hands-on training with a certificate and an acceptance letter once your payment is confirmed."}</p>
                {course.nextStart && (
                  <p className="home-meta">
                    <CalendarCheck size={13} /> Next batch starts {formatDate(course.nextStart)}
                  </p>
                )}
                <div className="home-course-foot">
                  <div>
                    <small>Fee</small>
                    <strong>{priceOf(course)}</strong>
                  </div>
                  <button type="button" className="home-btn is-primary" onClick={onRegister} onPointerEnter={() => preload("registration")} onFocus={() => preload("registration")}>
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
        <SectionHead eyebrow="Features" title={<>Everything you need, <em>nothing you don't</em></>} text="From registration to your acceptance letter, every step happens online." />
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
            <p>Pay your internship fee on Razorpay's secure checkout. The amount always comes from your batch, so it cannot be changed.</p>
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
            <p>Register students from your counter, take their fee online, hand over their acceptance letter and keep track of every student you registered — Paid, Pending and Cancelled — in your own dashboard.</p>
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
              <CreditCard size={18} /> Fee collected online through Razorpay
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
        <SectionHead eyebrow="FAQ" title={<>Frequently asked <em>questions</em></>} text="Quick answers for students and cyber cafes. Still stuck? Write to ficusglobal18@gmail.com." />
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
