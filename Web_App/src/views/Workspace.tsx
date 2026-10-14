import { lazy, Suspense, useState } from "react";
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import {
  Building2,
  LayoutDashboard,
  Wallet,
  FileText,
  Gauge,
  MessageSquare,
  House,
  Settings,
  Bell,
  LogOut,
  Search,
  Menu,
  ShieldCheck,
  Users,
  BarChart3,
  Folder,
  ScrollText,
  Network,
} from "lucide-react";
import { useApp } from "../app/context";
import { SearchService } from "../domain/services";
const Citizen = lazy(() => import("./Citizen"));
const Staff = lazy(() => import("./Staff"));
const Management = lazy(() => import("./Management"));
const Administration = lazy(() => import("./Administration"));
const citizen = [
  ["dashboard", "Overview", LayoutDashboard],
  ["accounts", "My accounts", House],
  ["bills", "Bills & statements", FileText],
  ["payments", "Make a payment", Wallet],
  ["history", "Payment history", Wallet],
  ["meters", "Meter readings", Gauge],
  ["consumption", "Usage & consumption", BarChart3],
  ["queries", "Queries & disputes", MessageSquare],
  ["arrangements", "Payment arrangements", Wallet],
  ["property", "Property rates", House],
  ["rebates", "Rebates & assistance", ShieldCheck],
  ["refunds", "Refunds", Wallet],
  ["documents", "Documents", Folder],
  ["notifications", "Notifications", Bell],
  ["profile", "Profile & preferences", Settings],
] as const;
const staff = [
  ["dashboard", "Operations overview", LayoutDashboard],
  ["customers", "Customer 360", Users],
  ["invoices", "Invoice review", FileText],
  ["allocations", "Payment allocation", Wallet],
  ["queries", "Query management", MessageSquare],
  ["adjustments", "Adjustment requests", ScrollText],
  ["audit", "Audit activity", ShieldCheck],
] as const;
const manager = [
  ["dashboard", "Revenue overview", LayoutDashboard],
  ["arrears", "Arrears & accounts", Wallet],
  ["approvals", "Approval queue", ShieldCheck],
  ["reports", "Performance reports", BarChart3],
  ["audit", "Audit activity", ScrollText],
] as const;
const admin = [
  ["dashboard", "System overview", LayoutDashboard],
  ["users", "User management", Users],
  ["roles", "Roles & permissions", ShieldCheck],
  ["integrations", "Integrations", Network],
  ["health", "System health", BarChart3],
  ["configuration", "Configuration", Settings],
  ["audit", "Audit logs", ScrollText],
] as const;
export default function Workspace() {
  const {
    user,
    state,
    accountId,
    setAccountId,
    logout,
    notice,
    setNotice,
    error,
    refresh,
  } = useApp();
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState("");
  const nav = useNavigate();
  if (!user) return <Navigate to="/login" replace />;
  const role = user.role;
  const links =
    role === "Citizen"
      ? citizen
      : role === "Billing Clerk"
        ? staff
        : role === "Municipal Manager"
          ? manager
          : role === "Auditor"
            ? manager.filter((x) => x[0] !== "approvals")
            : admin;
  const Page =
    role === "Citizen"
      ? Citizen
      : role === "Billing Clerk"
        ? Staff
        : role === "Municipal Manager" || role === "Auditor"
          ? Management
          : Administration;
  const accounts =
    state?.accounts.filter(
      (a) => role !== "Citizen" || a.customerId === user.customerId,
    ) || [];
  const results =
    state && search.length >= 2
      ? SearchService.search(state, search, role, accountId)
      : [];
  return (
    <div className="workspace">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <aside className={"sidebar " + (open ? "open" : "")}>
        <Link className="brand" to="/">
          <Building2 size={30} />
          <div>
            CoJ <b>Billing</b>
            <small>CITY OF JOHANNESBURG</small>
          </div>
        </Link>
        <span className="workspace-label">
          {role === "Citizen" ? "YOUR MUNICIPAL ACCOUNT" : role.toUpperCase()}
        </span>
        <nav>
          {links.map(([path, title, Icon]) => (
            <NavLink
              key={path}
              to={"/app/" + path}
              onClick={() => setOpen(false)}
            >
              <Icon size={18} />
              {title}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Link to="/help">Help & support</Link>
          <button
            onClick={async () => {
              await logout();
              nav("/login");
            }}
          >
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>
      <div className="workspace-body">
        <header className="topbar">
          <button
            className="menu-toggle"
            aria-label="Open navigation"
            onClick={() => setOpen(!open)}
          >
            <Menu />
          </button>
          <div className="global-search">
            <Search size={18} />
            <input
              aria-label="Search platform"
              placeholder="Search accounts, statements, queries…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search.length >= 2 && (
              <div className="search-results">
                {results.length ? (
                  results.map((x, i) => (
                    <Link key={i} to={x.path} onClick={() => setSearch("")}>
                      {x.title}
                    </Link>
                  ))
                ) : (
                  <p>No matching records</p>
                )}
              </div>
            )}
          </div>
          <div className="topbar-right">
            <span className="dev-chip">Fictional development data</span>
            {role === "Citizen" && (
              <Link to="/app/notifications" aria-label="Notifications">
                <Bell size={21} />
                <span className="notification-count">
                  {state?.notifications.filter(
                    (n) => n.userId === user.id && !n.read,
                  ).length || 0}
                </span>
              </Link>
            )}
            <span className="avatar">
              {user.name
                .split(" ")
                .map((x) => x[0])
                .join("")
                .slice(0, 2)}
            </span>
          </div>
        </header>
        <main id="main" className="main-content">
          <div className="workspace-heading">
            <div>
              <span className="eyebrow">
                {role === "Citizen"
                  ? "YOUR ACCOUNT, AT A GLANCE"
                  : role.toUpperCase() + " WORKSPACE"}
              </span>
              <h1>
                {role === "Citizen"
                  ? "Hello, " + user.name.split(" ")[0]
                  : "CoJ Billing"}
              </h1>
              <p className="muted">
                {role === "Citizen"
                  ? "Customer " +
                    user.customerId +
                    " · Manage your services with confidence."
                  : user.name +
                    " · Governed operations and traceable decisions."}
              </p>
            </div>
            {role === "Citizen" && (
              <select
                aria-label="Selected municipal account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {accounts.map((a) => (
                  <option value={a.id} key={a.id}>
                    {
                      state?.properties.find((p) => p.id === a.propertyId)
                        ?.address
                    }
                  </option>
                ))}
              </select>
            )}
          </div>
          {notice && (
            <div className="toast" role="status">
              {notice}
              <button
                aria-label="Dismiss notification"
                onClick={() => setNotice("")}
              >
                ×
              </button>
            </div>
          )}
          {error ? (
            <div className="error" role="alert">
              {error}
              <button onClick={() => void refresh()}>Retry</button>
            </div>
          ) : !state ? (
            <div className="skeleton">Loading workspace…</div>
          ) : (
            <Suspense
              fallback={<div className="skeleton">Loading screen…</div>}
            >
              <Routes>
                {links.map(([path]) => (
                  <Route
                    key={path}
                    path={path}
                    element={<Page page={path} />}
                  />
                ))}
                <Route path="" element={<Navigate to="dashboard" replace />} />
                <Route
                  path="*"
                  element={
                    <section className="panel">
                      <h2>403 · Screen unavailable</h2>
                      <p>This route is not available in your workspace.</p>
                      <Link to="/app/dashboard">Back to overview</Link>
                    </section>
                  }
                />
              </Routes>
            </Suspense>
          )}
        </main>
        <div className="workspace-footer">
          CoJ Billing · Development provider · No real payments processed
        </div>
      </div>
    </div>
  );
}
