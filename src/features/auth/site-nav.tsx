import { Building2, Check, ChevronDown, CircleHelp, GraduationCap, Home, LogIn, type LucideIcon, Mail, MapPin, Moon, Phone, ShieldCheck, Sparkles, Sun, UserPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { paths } from "../../lib/routes";
import { preload } from "../../lib/screens";
import { BrandLogo } from "../../shared/components/brand-logo";
import { Popover } from "../../shared/components/popover";
import type { Theme } from "../../types";
import "../../styles/site-nav.css";

type Role = "admin" | "student" | "cyber-cafe";
export type NavPage = "home" | "features" | "contact";

interface SiteNavProps {
  role: Role;
  // The public page being shown (highlights its link); null on sign-in and registration screens
  page: NavPage | null;
  // Highlights the Student login / Student registration button
  action?: "login" | "register" | null;
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

// Home goes to the top of the home page; the others scroll to that section of the home page (#features, #faq, #contact)
interface NavLink {
  key: string;
  page?: NavPage;
  label: string;
  // The id of the section on the home page; absent for Home itself
  section?: string;
  icon: LucideIcon;
}

const LINKS: NavLink[] = [
  { key: "home", page: "home", label: "Home", icon: Home },
  { key: "features", label: "Features", section: "features", icon: Sparkles },
  { key: "faq", label: "FAQ", section: "faq", icon: CircleHelp },
  { key: "contact", label: "Contact", section: "contact", icon: Mail },
];

const ROLES: Array<{ role: Role; label: string; hint: string; icon: LucideIcon; path: string }> = [
  { role: "student", label: "Student", hint: "विद्यार्थी", icon: GraduationCap, path: paths.register },
  { role: "admin", label: "Administrator", hint: "Manage programmes", icon: ShieldCheck, path: paths.adminLogin },
  { role: "cyber-cafe", label: "Cyber Cafe", hint: "Register students", icon: Building2, path: paths.cafeRegister },
];

// The top bar of every public and sign-in screen: brand, the public pages, the role menu, the theme switch and the
// two student actions (Student login / Student registration). On tablets and phones the public pages move to a
// tab bar at the bottom of the screen and the buttons get compact.
export function SiteNav({ role, page, action = null, theme, setTheme }: SiteNavProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const onHome = pathname === paths.home;
  // The tab that is lit on the home page: follows the section in view while scrolling, and the clicked link at once
  const [activeKey, setActiveKey] = useState("home");
  // After a click the page scrolls smoothly through other sections; they must not steal the highlight meanwhile
  const clickedAt = useRef(0);

  useEffect(() => {
    if (!onHome) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      if (Date.now() - clickedAt.current < 900) return;
      const offset = 4 * 16 + 36 + 80; // header + contact strip + some air
      const probe = window.scrollY + offset;
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let next = "home";
      for (const link of LINKS) {
        const element = link.section ? document.getElementById(link.section) : null;
        if (element && element.getBoundingClientRect().top + window.scrollY <= probe) next = link.key;
      }
      setActiveKey(atBottom ? "contact" : next);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [onHome]);

  // Opens the home page, at the top or at one of its sections (the home page scrolls to the #hash)
  const openLink = (link: NavLink) => {
    clickedAt.current = Date.now();
    setActiveKey(link.key);
    if (link.section) navigate(`${paths.home}#${link.section}`);
    else {
      navigate(paths.home);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  // On the home page the lit tab follows the scroll; on other pages only the matching public page is lit
  const isLit = (link: NavLink) => (onHome ? link.key === activeKey : Boolean(link.page && page === link.page));
  const current = ROLES.find((item) => item.role === role) ?? ROLES[0];
  const CurrentIcon = current.icon;

  return (
    <>
      <header className="site-nav">
        {/* Contact details above the navigation */}
        <div className="site-strip">
          <div className="site-strip-inner">
            {/* Email and phone on the left, the address on the right */}
            <div className="site-strip-group">
              <a href="mailto:ficusglobal18@gmail.com">
                <Mail size={14} /> ficusglobal18@gmail.com
              </a>
              <a href="tel:+917654441009">
                <Phone size={14} /> 7654441009
              </a>
            </div>
            <span className="site-strip-address">
              <MapPin size={14} /> C-6, Central, Ashoka, Argora, Ranchi, Jharkhand
            </span>
          </div>
        </div>
        <div className="site-nav-inner">
          <a
            className="site-brand"
            href={paths.home}
            onClick={(event) => {
              event.preventDefault();
              navigate(paths.home);
            }}
            aria-label="Ficus Global home"
          >
            <BrandLogo tagline />
          </a>

          <nav className="site-links" aria-label="Public pages">
            {LINKS.map((link) => (
              <button key={link.key} type="button" className={isLit(link) ? "is-active" : ""} aria-current={isLit(link) ? "page" : undefined} onClick={() => openLink(link)}>
                {link.label}
              </button>
            ))}
          </nav>

          <div className="site-actions">
            <Popover
              className="site-role"
              trigger={({ open, toggle }) => (
                <button type="button" className="site-icon-button site-role-button" aria-label="Choose Student, Administrator, or Cyber Cafe" aria-expanded={open} aria-haspopup="menu" onClick={toggle}>
                  <CurrentIcon size={17} />
                  <span className="site-role-label">{current.label}</span>
                  <ChevronDown size={14} className="site-role-chevron" />
                </button>
              )}
            >
              {({ close }) => (
                <div className="site-menu" role="menu">
                  <p>Continue as</p>
                  {ROLES.map(({ role: target, label, hint, icon: Icon, path }) => (
                    <button
                      key={target}
                      type="button"
                      role="menuitem"
                      className={role === target ? "is-selected" : ""}
                      onClick={() => {
                        navigate(path);
                        close();
                      }}
                    >
                      <Icon size={16} />
                      <span>
                        <b>{label}</b>
                        <small>{hint}</small>
                      </span>
                      {role === target && <Check size={15} />}
                    </button>
                  ))}
                </div>
              )}
            </Popover>

            <button type="button" className="site-icon-button" onClick={() => setTheme(theme === "light" ? "dark" : "light")} aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}>
              {theme === "light" ? <Moon size={17} /> : <Sun size={17} />}
            </button>

            <span className="site-divider" aria-hidden="true" />

            <button type="button" className={`site-button site-login ${action === "login" ? "is-active" : ""}`} onClick={() => navigate(paths.login)}>
              <LogIn size={16} />
              <span>
                <span className="site-long">Student login</span>
                <span className="site-short">Login</span>
              </span>
            </button>
            <button
              type="button"
              className={`site-button site-register ${action === "register" ? "is-active" : ""}`}
              onClick={() => navigate(paths.register)}
              onPointerEnter={() => preload("registration")}
              onFocus={() => preload("registration")}
            >
              <UserPlus size={16} />
              <span>
                <span className="site-long">Student registration</span>
                <span className="site-short">Register</span>
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Tablets and phones: the public pages as a tab bar */}
      {page && (
        <nav className="site-tabs" aria-label="Public pages">
          {LINKS.map((link) => {
            const Icon = link.icon;
            return (
              <button key={link.key} type="button" className={isLit(link) ? "is-active" : ""} aria-current={isLit(link) ? "page" : undefined} onClick={() => openLink(link)}>
                <Icon size={19} />
                {link.label}
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
