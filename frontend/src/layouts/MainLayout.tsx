import { useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import { groups as templateCategories } from "../services/templateCategories";
import { ProjectSelector } from "../components/ProjectSelector";
import { useAuth } from "../hooks/useAuth";
import { clientsApi } from "../services/api";
import type { Client } from "../types";
import { CurrentProjectProvider, useCurrentProject } from "../hooks/useCurrentProject";

function MenuLink({ to, label, child = false, end = false }: {
  to: string; label: string; child?: boolean; end?: boolean;
}) {
  return <NavLink to={to} end={end}
    className={({ isActive }) => "sidebar-link nested" + (child ? " sub-item" : "") + (isActive ? " active" : "")}>
    {label}
  </NavLink>;
}

function MenuBranch({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(() => pathname.startsWith(to + "/"));
  const menuId = "menu-" + to.slice(1);
  return <div>
    <div className="sidebar-branch">
      <MenuLink to={to} label={label} end />
      <button type="button" aria-label={`${open ? "Collapse" : "Expand"} ${label}`} aria-expanded={open}
        aria-controls={menuId} onClick={() => setOpen(!open)}>
        <span aria-hidden="true" className={"sidebar-group-chevron" + (open ? " expanded" : "")}>▶</span>
      </button>
    </div>
    <div id={menuId} hidden={!open}>{open && <div className="sidebar-group-items">{children}</div>}</div>
  </div>;
}

function ClientLinks() {
  const [clients, setClients] = useState<Client[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    clientsApi.list().then(items => { if (active) setClients(items); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  if (error || !clients?.length) return <small className="sidebar-status" role="status">
    {error ? "Could not load clients." : clients ? "No clients yet." : "Loading clients…"}
  </small>;
  return <>{clients.map(c => <MenuLink key={c.id} to={`/clients/${c.id}`} label={c.name} child />)}</>;
}

function SidebarNavigation() {
  const { projects, loading } = useCurrentProject();
  return <nav className="sidebar-nav" aria-label="Main menu">
    <div className="sidebar-group-header">Portfolio</div>
    <MenuBranch to="/clients" label="Clients"><ClientLinks /></MenuBranch>
    <MenuBranch to="/projects" label="Projects">
      {projects.map(p => <MenuLink key={p.id} to={`/projects/${p.id}/dashboard`} label={p.name} child />)}
      {!projects.length && <small className="sidebar-status">{loading ? "Loading projects…" : "No projects yet."}</small>}
    </MenuBranch>
    <div className="sidebar-group-header">Validation</div>
    <MenuLink to="/intake" label="Client File Intake" />
    <MenuBranch to="/templates" label="Document Templates">
      {templateCategories.map(c => <MenuLink key={c.slug} to={`/templates/${c.slug}`} label={c.title} child />)}
    </MenuBranch>
    <div className="sidebar-group-header">Knowledge</div>
    <MenuLink to="/knowledge" label="Knowledge Library" />
    <div className="sidebar-group-header">System</div>
    <MenuLink to="/admin" label="Administration" />
    <MenuLink to="/users" label="User Management" />
    <MenuLink to="/notifications" label="Notifications" />
    <MenuLink to="/settings" label="Settings" />
  </nav>;
}

function getInitials(name: string | undefined): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  const initials = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2);
  return initials.toUpperCase();
}

export function MainLayout() {
  const { user, logout } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const location = useLocation();

  // Close the mobile drawer whenever the route changes (i.e. after tapping a nav link).
  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  return (
    <CurrentProjectProvider>
      <div className="app-shell">
        {mobileNavOpen && <div className="sidebar-overlay" onClick={() => setMobileNavOpen(false)} />}
        <aside className={"sidebar" + (mobileNavOpen ? " mobile-open" : "")}>
          <div className="sidebar-brand">CQVIP</div>
          <SidebarNavigation />
        </aside>
        <div className="app-main">
          <header className="app-header">
            <button
              type="button"
              className="sidebar-toggle"
              aria-label="Toggle navigation"
              onClick={() => setMobileNavOpen((v) => !v)}
            >
              ☰
            </button>
            <ProjectSelector />
            <div className="app-header-user" data-initials={getInitials(user?.full_name)}>
              <span>{user?.full_name}</span>
              <button className="btn-link" onClick={logout}>
                Sign out
              </button>
            </div>
          </header>
          <main className="app-content">
            <Outlet />
          </main>
        </div>
      </div>
    </CurrentProjectProvider>
  );
}
