import { GraduationCap, LogOut, type LucideIcon, Menu, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { BrandLogo } from "./brand-logo";
import { Button } from "./ui";
import { Avatar } from "../../features/admin/admin-ui";
import "../../styles/admin-dashboard.css";
import "../../styles/admin-crud.css";
import "../../styles/admin-theme.css";
import "../../styles/app-shell.css";

export interface ShellNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
}

export interface ShellNavGroup {
  heading: string;
  items: ShellNavItem[];
}

interface AppShellProps {
  // Small badge beside the brand ("Admin", "Cyber cafe")
  badge: string;
  userName: string;
  userRole: string;
  groups: ShellNavGroup[];
  // Parts that are not ready yet: shown, disabled, at the bottom of the sidebar
  soon?: Array<{ label: string; icon: LucideIcon }>;
  active?: string;
  onChoose: (id: string) => void;
  onLogout: () => void;
  // Buttons in the header, left of the user (e.g. "Internship Registration")
  headerActions?: ReactNode;
  className?: string;
  children: ReactNode;
}

// The signed-in layout shared by the admin panel and the cyber cafe workspace: a header, a sidebar
// (a slide-in menu on phones) and the page. Both roles therefore look and behave the same.
export function AppShell({ badge, userName, userRole, groups, soon = [], active, onChoose, onLogout, headerActions, className = "", children }: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  // Table cells are cut to one line (rows are a fixed 100px): hovering a cut value shows all of it
  useEffect(() => {
    const show = (event: MouseEvent) => {
      const cell = (event.target as HTMLElement | null)?.closest?.("td");
      if (cell && !cell.title && cell.scrollWidth > cell.clientWidth) cell.title = cell.textContent ?? "";
    };
    document.addEventListener("mouseover", show);
    return () => document.removeEventListener("mouseover", show);
  }, []);

  const choose = (id: string) => {
    onChoose(id);
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className={`admin-app admin-scope ${className}`}>
      <header className="admin-topbar">
        <button
          type="button"
          className="admin-menu-button"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <div className="admin-brand">
          <BrandLogo />
          <small>{badge}</small>
        </div>
        <div className="admin-topbar-user">
          {headerActions}
          <div className="admin-user-chip">
            <Avatar name={userName} size="sm" />
            <span className="admin-user-text">
              <strong>{userName}</strong>
              <small>{userRole}</small>
            </span>
          </div>
          <Button className="button-outline admin-logout" onClick={onLogout}>
            <LogOut size={16} /> <span>Logout</span>
          </Button>
        </div>
      </header>

      <div className="admin-body">
        {menuOpen && <button type="button" className="admin-nav-scrim" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
        <nav className={`admin-nav ${menuOpen ? "is-open" : ""}`} aria-label="Sections">
          {groups.map((group) => (
            <div className="admin-nav-group" key={group.heading || "top"}>
              {group.heading && <p className="admin-nav-heading">{group.heading}</p>}
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`admin-nav-item ${active === item.id ? "active" : ""}`}
                    aria-current={active === item.id ? "page" : undefined}
                    onClick={() => choose(item.id)}
                  >
                    <span className="admin-nav-icon">
                      <Icon size={17} />
                    </span>
                    <span className="admin-nav-label">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
          {soon.length > 0 && (
            <div className="admin-nav-group admin-nav-soon">
              <p className="admin-nav-heading">Coming soon</p>
              {soon.map((item) => {
                const Icon = item.icon;
                return (
                  <button key={item.label} type="button" className="admin-nav-item" disabled title="Not available yet">
                    <span className="admin-nav-icon">
                      <Icon size={17} />
                    </span>
                    <span className="admin-nav-label">{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </nav>
        <main className="admin-main">{children}</main>
      </div>
    </div>
  );
}
