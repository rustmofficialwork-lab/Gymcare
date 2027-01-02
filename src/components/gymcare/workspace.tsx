import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Building2,
  CalendarCheck,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  CircleHelp,
  Download,
  Dumbbell,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  MoreHorizontal,
  Package,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  WifiOff,
  X,
} from "lucide-react";
import { workspaceOptions, saveWorkspace } from "@/lib/workspace-data";
import { liveMarkNotificationRead, loadLiveWorkspace } from "@/lib/live-data";
import { dayInTimezone } from "@/lib/analytics";
import { useAuth } from "@/lib/auth";
import { usePwa } from "@/lib/pwa";
import {
  canAccessRoute,
  DEMO_DAY,
  getNotifications,
  initials,
  markNotificationRead,
  roleLabel,
  type DemoGymId,
  type GymId,
  type Role,
  type Workspace,
} from "@/lib/gymcare";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast, Toaster } from "sonner";

type WorkspaceCtx = {
  gym: GymId;
  role: Role;
  state: Workspace;
  saving: boolean;
  isLive: boolean;
  activeDay: string;
  save: (state: Workspace) => Promise<boolean>;
  refreshLive: () => Promise<void>;
};

const WorkspaceContext = createContext<WorkspaceCtx | null>(null);

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("Workspace unavailable");
  return ctx;
}

type NavItem = {
  to:
    | "/"
    | "/members"
    | "/memberships"
    | "/attendance"
    | "/trainers"
    | "/inventory"
    | "/automations"
    | "/reports"
    | "/activity"
    | "/settings";
  label: string;
  icon: typeof LayoutDashboard;
};

type NavGroup = {
  caption: string;
  items: readonly NavItem[];
};

const navGroups: readonly NavGroup[] = [
  {
    caption: "Main",
    items: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard },
      { to: "/members", label: "Members", icon: Users },
      { to: "/memberships", label: "Memberships", icon: Wallet },
      { to: "/attendance", label: "Attendance", icon: CalendarCheck },
    ],
  },
  {
    caption: "Management",
    items: [
      { to: "/trainers", label: "Trainers", icon: Dumbbell },
      { to: "/inventory", label: "Inventory", icon: Package },
      { to: "/automations", label: "Automations", icon: Sparkles },
    ],
  },
  {
    caption: "Insights",
    items: [
      { to: "/reports", label: "Reports", icon: ChartNoAxesCombined },
      { to: "/activity", label: "Activity", icon: Activity },
    ],
  },
  {
    caption: "System",
    items: [{ to: "/settings", label: "Settings", icon: Settings }],
  },
];

const allNavItems: NavItem[] = navGroups.flatMap((g) => [...g.items]);

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const { data: demoData } = useSuspenseQuery(workspaceOptions);
  const query = useQueryClient();
  const auth = useAuth();
  const pwa = usePwa();
  const location = useLocation();
  const navigate = useNavigate();

  const [demoGym, setDemoGym] = useState<DemoGymId>("apex");
  const [demoRole, setDemoRole] = useState<Role>("owner");
  const [saving, setSaving] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [entry, setEntry] = useState(false);
  const [help, setHelp] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [notices, setNotices] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobile(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isLive = Boolean(auth.session && !auth.demoMode && auth.activeGymId);
  const role: Role = isLive ? (auth.activeRole ?? "member") : demoRole;
  const gym: GymId = isLive && auth.activeGymId ? auth.activeGymId : demoGym;

  // CRITICAL: When authenticated (isLive), fetch real tenant data from Supabase.
  // Never silently fall back to demo data!
  const liveQuery = useQuery({
    queryKey: ["live-workspace", auth.activeGymId],
    queryFn: () => loadLiveWorkspace(auth.activeGymId!),
    enabled: isLive,
    retry: 1,
  });

  const demoRow = demoData.find((r) => r.gym === demoGym) ?? demoData[0];
  if (!demoRow) throw new Error("Demo gym not found.");
  const state: Workspace = isLive && liveQuery.data ? liveQuery.data : demoRow.state;
  const activeDay = isLive ? dayInTimezone(new Date(), state.timezone ?? "Asia/Kolkata") : DEMO_DAY;

  async function refreshLive() {
    if (isLive) {
      await query.invalidateQueries({ queryKey: ["live-workspace", auth.activeGymId] });
    }
  }

  async function save(next: Workspace) {
    if (saving) return false;
    setSaving(true);
    try {
      if (isLive) {
        // Optimistically update cache; specific mutations call real Supabase RPCs/tables
        query.setQueryData(["live-workspace", auth.activeGymId], next);
        return true;
      }
      const revision = await saveWorkspace(
        demoGym,
        next,
        demoRow!.revision,
        Boolean(demoRow!.offlineFallback),
      );
      query.setQueryData(
        workspaceOptions.queryKey,
        demoData.map((r) => (r.gym === demoGym ? { ...r, state: next, revision } : r)),
      );
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save");
      if (!isLive) {
        await query.invalidateQueries({ queryKey: workspaceOptions.queryKey });
      }
      return false;
    } finally {
      setSaving(false);
    }
  }

  const allowedGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessRoute(role, item.to)),
    }))
    .filter((group) => group.items.length > 0);

  const pageAllowed = allNavItems.some(
    (n) => n.to === location.pathname && canAccessRoute(role, n.to),
  );
  const currentNav = allNavItems.find((n) => n.to === location.pathname);

  const authorizedGyms = auth.roles.filter((r) => Boolean(r.gymId));
  const canSwitchLiveGyms = isLive && authorizedGyms.length > 1;

  const notifications = getNotifications(state, gym, activeDay);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const displayName = isLive
    ? (auth.profile?.fullName ?? auth.user?.email ?? "Signed-in user")
    : "Jordan Davis";
  const displayInitials = initials(displayName);
  const activeRoleText = isLive ? roleLabel[role] : `${roleLabel[role]} · Demo`;
  const pendingGym = isLive && auth.activeGymStatus === "pending";
  const suspendedGym = isLive && auth.activeGymStatus === "suspended";

  return (
    <WorkspaceContext.Provider
      value={{ gym, role, state, saving, isLive, activeDay, save, refreshLive }}
    >
      <div className="app-layout">
        {mobile && (
          <button
            className="sidebar-scrim"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          />
        )}

        <aside className={`sidebar ${mobile ? "is-open" : ""}`} aria-label="Sidebar">
          <div className="sidebar-header">
            <Link to="/" className="brand" onClick={() => setMobile(false)}>
              <span className="brand-mark">
                <Dumbbell size={16} />
              </span>
              <span>
                GymCare<span className="brand-ai"> AI</span>
              </span>
            </Link>
            <button
              type="button"
              className="icon-button sidebar-close"
              aria-label="Close navigation"
              onClick={() => setMobile(false)}
            >
              <X size={18} />
            </button>
          </div>

          <div className="gym-picker">
            <span className="gym-avatar">
              <Building2 size={16} />
            </span>
            <div className="gym-picker-meta">
              <strong>{isLive && liveQuery.isLoading ? "Loading gym…" : state.gymName}</strong>
              <small>{isLive ? "Live workspace" : "Demo sandbox"}</small>
            </div>
            {canSwitchLiveGyms ? (
              <Select value={auth.activeGymId ?? ""} onValueChange={(v) => auth.setActiveGymId(v)}>
                <SelectTrigger aria-label="Switch authorized gym" className="gym-switch">
                  <ChevronDown size={15} />
                </SelectTrigger>
                <SelectContent>
                  {authorizedGyms.map((g) => (
                    <SelectItem key={g.id} value={g.gymId!}>
                      {g.gymName ?? g.gymId}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : role === "super_admin" && !isLive ? (
              <Select value={demoGym} onValueChange={(v) => setDemoGym(v as DemoGymId)}>
                <SelectTrigger aria-label="Switch demo gym" className="gym-switch">
                  <ChevronDown size={15} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="apex">Apex Fitness</SelectItem>
                  <SelectItem value="forge">Forge Studio</SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <ShieldCheck size={15} className="muted" />
            )}
          </div>

          <nav className="sidebar-nav" aria-label="Main navigation">
            {allowedGroups.map((group) => (
              <div className="nav-group" key={group.caption}>
                <div className="nav-caption">{group.caption}</div>
                {group.items.map((n) => {
                  const isActive = location.pathname === n.to;
                  return (
                    <Link
                      key={n.to}
                      to={n.to}
                      aria-current={isActive ? "page" : undefined}
                      className={`nav-item ${isActive ? "active" : ""}`}
                      onClick={() => setMobile(false)}
                    >
                      <n.icon size={16} />
                      <span>{n.label}</span>
                      {n.to === "/members" && (
                        <span className="nav-count">{state.members.length}</span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="sidebar-bottom">
            {pwa.canInstall && (
              <button
                type="button"
                className="nav-item"
                onClick={async () => {
                  const accepted = await pwa.promptInstall();
                  if (accepted) toast.success("GymCare AI installed to your device.");
                }}
              >
                <Download size={16} />
                <span>Install app</span>
              </button>
            )}

            <button type="button" className="nav-item" onClick={() => setHelp(true)}>
              <CircleHelp size={16} />
              <span>Help &amp; guide</span>
            </button>

            <button type="button" className="profile" onClick={() => setEntry(true)}>
              <span className="avatar owner-avatar">{displayInitials}</span>
              <span className="profile-meta">
                <strong>{displayName}</strong>
                <small>{activeRoleText}</small>
              </span>
              <ChevronDown size={14} className="muted" />
            </button>
          </div>
        </aside>

        <div className="main-area">
          <div className="workspace-sheet">
            <header className="topbar">
              <div className="topbar-left">
                <button
                  type="button"
                  className="icon-button mobile-menu"
                  aria-label="Open navigation"
                  onClick={() => setMobile(true)}
                >
                  <Menu size={20} />
                </button>
                <span className="breadcrumb">
                  <span className="breadcrumb-prefix">
                    <span>{state.gymName}</span>
                    <span>/</span>
                  </span>
                  <strong>{currentNav?.label ?? "Dashboard"}</strong>
                </span>
              </div>

              <div className="topbar-right">
                <span className={`demo-chip ${isLive ? "live-chip" : ""}`}>
                  <span />
                  {isLive
                    ? "Live session"
                    : demoRow.offlineFallback
                      ? "Demo sandbox"
                      : "Demo workspace"}
                </span>
                <span className="header-divider" />
                <button
                  type="button"
                  className="icon-button notification"
                  aria-label={`View notifications (${unreadCount} unread)`}
                  onClick={() => setNotices(true)}
                >
                  <Bell size={18} />
                  {unreadCount > 0 && <i />}
                </button>
                <button
                  type="button"
                  className="avatar mini-avatar"
                  aria-label="Account and workspace options"
                  onClick={() => setEntry(true)}
                >
                  {displayInitials}
                </button>
              </div>
            </header>

            <main>
              {hydrated && (
                <span className="sr-only" data-testid="app-ready">
                  Application ready
                </span>
              )}

              {pwa.offline && (
                <div className="notice warning-notice" role="alert" data-testid="offline-banner">
                  <WifiOff size={18} />
                  <p>
                    <strong>You are offline.</strong> Live data and changes cannot be saved or
                    synchronized until your internet connection is restored.
                  </p>
                </div>
              )}

              {pendingGym && (
                <div className="notice warning-notice" role="status">
                  <AlertTriangle size={18} />
                  <p>
                    Your gym registration is <strong>pending approval</strong> by the Platform Super
                    Admin. Restricted write operations are blocked by RLS until approved.
                  </p>
                </div>
              )}

              {suspendedGym && (
                <div className="notice warning-notice" role="alert">
                  <AlertTriangle size={18} />
                  <p>
                    This gym workspace is currently <strong>suspended</strong>. Write operations are
                    blocked by PostgreSQL RLS. Contact your Platform Super Admin.
                  </p>
                </div>
              )}

              {isLive && !auth.emailVerified && (
                <div className="notice warning-notice" role="status">
                  <ShieldCheck size={18} />
                  <p>Please verify your email address to complete your account setup.</p>
                </div>
              )}

              {auth.loading ? (
                <div className="empty-state">
                  <Loader2 size={32} className="spin" />
                  <h3>Restoring your session…</h3>
                  <p>Verifying authentication status with Supabase.</p>
                </div>
              ) : auth.configured && !auth.session && !auth.demoMode ? (
                <div className="empty-state">
                  <ShieldCheck size={40} />
                  <h1>Sign in to access your gym workspace</h1>
                  <p>
                    Supabase authentication is enabled. Sign in to load your tenant-scoped gym
                    records, or explicitly switch to Demo Sandbox Mode.
                  </p>
                  <div className="action-cell">
                    <Link to="/auth" className="primary-button">
                      <LogIn size={15} /> Sign in / Register
                    </Link>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => auth.enterDemoMode()}
                    >
                      Explore demo sandbox
                    </button>
                  </div>
                </div>
              ) : auth.session && !auth.demoMode && !auth.activeGymId ? (
                <div className="empty-state">
                  <Building2 size={40} />
                  <h1>No gym workspace assigned yet</h1>
                  <p>
                    You are signed in as <strong>{auth.user?.email}</strong>. Open Settings to
                    register a new gym for Platform Super Admin approval, or open an invitation link
                    from your gym owner. Demo data is never substituted for live accounts.
                  </p>
                  <div className="action-cell">
                    <Link to="/settings" className="primary-button">
                      <Building2 size={15} /> Go to Settings &amp; register gym
                    </Link>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={async () => {
                        await auth.signOut();
                        await navigate({ to: "/auth" });
                      }}
                    >
                      <LogOut size={15} /> Sign out
                    </button>
                  </div>
                </div>
              ) : isLive && liveQuery.isLoading ? (
                <div className="empty-state">
                  <Loader2 size={32} className="spin" />
                  <h3>Loading live gym workspace…</h3>
                  <p>Fetching tenant-scoped records from Supabase.</p>
                </div>
              ) : isLive && liveQuery.isError ? (
                <div className="empty-state">
                  <AlertTriangle size={36} />
                  <h1>Unable to load live gym data</h1>
                  <p>
                    {liveQuery.error instanceof Error
                      ? liveQuery.error.message
                      : "Supabase returned an error. Demo data will NOT be shown silently."}
                  </p>
                  <button className="primary-button" onClick={() => liveQuery.refetch()}>
                    <RefreshCw size={15} /> Retry loading
                  </button>
                </div>
              ) : pageAllowed ? (
                children
              ) : (
                <div className="empty-state">
                  <ShieldCheck size={40} />
                  <h1>Restricted view</h1>
                  <p>
                    Your current role ({roleLabel[role]}) does not include access to this page.
                    {!isLive &&
                      " Demo role selection is for preview only, not secure authorization."}
                  </p>
                  <Link to="/" className="primary-button">
                    Back to overview
                  </Link>
                </div>
              )}

              <footer className="page-footer">
                <span>
                  <ShieldCheck size={13} />{" "}
                  {isLive
                    ? "Tenant-scoped session. External messaging & payment gateways remain unconnected."
                    : "Fictional demo data. No real payments or messages."}
                </span>
                <span>
                  GymCare AI <span className="muted">·</span> Responsive web app / PWA
                </span>
              </footer>
            </main>
          </div>
        </div>
        <nav className="mobile-bottom-nav" aria-label="Quick navigation">
          <Link to="/" aria-current={location.pathname === "/" ? "page" : undefined} className={`mobile-bottom-item ${location.pathname === "/" ? "active" : ""}`}>
            <LayoutDashboard size={19} /><span>Home</span>
          </Link>
          {canAccessRoute(role, "/members") && (
            <Link to="/members" aria-current={location.pathname === "/members" ? "page" : undefined} className={`mobile-bottom-item ${location.pathname === "/members" ? "active" : ""}`}>
              <Users size={19} /><span>Members</span>
            </Link>
          )}
          {canAccessRoute(role, "/attendance") && (
            <Link to="/attendance" aria-current={location.pathname === "/attendance" ? "page" : undefined} className={`mobile-bottom-item ${location.pathname === "/attendance" ? "active" : ""}`}>
              <CalendarCheck size={19} /><span>Attendance</span>
            </Link>
          )}
          <button type="button" className="mobile-bottom-item" onClick={() => setMobile(true)} aria-label="Open more sections">
            <MoreHorizontal size={19} /><span>More</span>
          </button>
        </nav>
      </div>

      <Dialog open={entry} onOpenChange={setEntry}>
        <DialogContent>
          <DialogTitle>{isLive ? "Your account" : "Welcome to GymCare AI"}</DialogTitle>
          <DialogDescription>
            {isLive
              ? `Signed in as ${auth.user?.email ?? "user"} (${roleLabel[role]}).`
              : "Explore a fictional gym workspace. Demo role selection is NOT secure authentication. Do not enter real personal information."}
          </DialogDescription>

          <div className="entry-brand">
            <Dumbbell size={28} />
            <strong>A better way to care for your gym.</strong>
          </div>

          {!isLive && (
            <>
              <label className="field-label">Explore demo as</label>
              <Select
                value={demoRole}
                onValueChange={(v) => {
                  const nextRole = v as Role;
                  setDemoRole(nextRole);
                  if (nextRole !== "super_admin") setDemoGym("apex");
                }}
              >
                <SelectTrigger aria-label="Demo role">
                  <SelectValue>{roleLabel[demoRole]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(roleLabel).map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="notice">
                <ShieldCheck size={18} />
                <p>
                  Real authentication uses Supabase Auth with tenant-scoped PostgreSQL RLS. Only the
                  platform super admin can switch gyms and approve pending registrations.
                </p>
              </div>
              <button className="primary-button full" onClick={() => setEntry(false)}>
                Continue in demo workspace <ArrowUpRight size={16} />
              </button>
              <button
                className="secondary-button full"
                onClick={async () => {
                  setEntry(false);
                  await navigate({ to: "/auth" });
                }}
              >
                <LogIn size={16} /> Sign in / Register real account
              </button>
            </>
          )}

          {isLive && (
            <div className="member-form">
              <button
                className="secondary-button full"
                onClick={async () => {
                  setEntry(false);
                  await auth.signOut();
                  toast.success("Signed out.");
                  await navigate({ to: "/auth" });
                }}
              >
                <LogOut size={16} /> Sign out
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent>
          <DialogTitle>GymCare AI Guide</DialogTitle>
          <DialogDescription>GymCare AI v10 workspace overview.</DialogDescription>
          <p>
            Manage members, membership plans, idempotent payment records with printable receipts,
            QR-verified attendance check-ins, explainable retention risk queues, trainer workload,
            equipment inventory, and timezone-aware smart reports.
          </p>
          <p>
            In authenticated mode, live data is loaded strictly from Supabase — no silent fallback
            to demo data.
          </p>
          <p>
            WhatsApp, SMS, email delivery, AI calling, NFC/RFID hardware, and online payment
            gateways remain unconnected until provider credentials are configured.
          </p>
        </DialogContent>
      </Dialog>

      <Dialog open={notices} onOpenChange={setNotices}>
        <DialogContent>
          <DialogTitle>In-app notifications</DialogTitle>
          <DialogDescription>
            {isLive ? "Live reminders for your gym" : "Generated alerts from demo data"}
          </DialogDescription>
          <div className="notif-list">
            {notifications.length === 0 ? (
              <p className="muted">You're all caught up. No active reminders.</p>
            ) : (
              notifications.map((n) => (
                <div className={`notice ${n.read ? "row-inactive" : ""}`} key={n.id}>
                  <Bell size={18} />
                  <div style={{ flex: 1 }}>
                    <strong>{n.title}</strong>
                    <p>{n.message}</p>
                  </div>
                  {!n.read && (
                    <button
                      type="button"
                      className="subtle-button"
                      onClick={async () => {
                        if (isLive) {
                          await liveMarkNotificationRead(gym, n.id);
                          await refreshLive();
                        } else {
                          await save(markNotificationRead(state, gym, n.id, activeDay));
                        }
                        toast.success("Notification marked as read.");
                      }}
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
          <div className="modal-actions">
            <Link to="/automations" className="secondary-button" onClick={() => setNotices(false)}>
              Automation logs
            </Link>
            <Link to="/memberships" className="primary-button" onClick={() => setNotices(false)}>
              Review memberships
            </Link>
          </div>
        </DialogContent>
      </Dialog>

      <Toaster theme="dark" position="bottom-right" richColors />
    </WorkspaceContext.Provider>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div className="page-heading-copy">
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children ? <div className="heading-actions">{children}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  children,
  action,
  className = "",
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export type BadgeTone = "success" | "warning" | "danger" | "neutral";

export function StatusBadge({ value, tone }: { value: string; tone?: BadgeTone }) {
  const normalized = value.toLowerCase();
  const resolvedTone: BadgeTone =
    tone ??
    (normalized === "active" ||
    normalized === "paid" ||
    normalized === "enabled" ||
    normalized === "approved" ||
    normalized === "accepted" ||
    normalized === "preview" ||
    normalized === "excellent" ||
    normalized === "good" ||
    normalized === "balanced" ||
    normalized === "low risk" ||
    normalized === "renewed" ||
    normalized === "returned"
      ? "success"
      : normalized === "expired" ||
          normalized === "overdue" ||
          normalized === "suspended" ||
          normalized === "failed" ||
          normalized === "high risk" ||
          normalized === "out of service" ||
          normalized === "needs maintenance"
        ? "danger"
        : normalized === "due" ||
            normalized === "partial" ||
            normalized === "pending" ||
            normalized === "expiring soon" ||
            normalized === "inactive" ||
            normalized === "archived" ||
            normalized === "medium risk" ||
            normalized === "fair" ||
            normalized === "high"
          ? "warning"
          : "neutral");
  return (
    <span className={`status-badge ${resolvedTone}`}>
      <span />
      {value}
    </span>
  );
}

export function SaveButton({ children = "Save changes" }: { children?: ReactNode }) {
  const { saving } = useWorkspace();
  return (
    <button type="submit" className="primary-button" disabled={saving}>
      {saving ? <Loader2 size={16} className="spin" /> : <Check size={16} />}{" "}
      {saving ? "Saving…" : children}
    </button>
  );
}
