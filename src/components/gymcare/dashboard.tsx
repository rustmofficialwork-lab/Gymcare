import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  CalendarDays,
  Clock3,
  Plus,
  ScanLine,
  ShieldCheck,
  Users,
} from "lucide-react";
import { PageHeader, Panel, StatusBadge, useWorkspace } from "./workspace";
import {
  canManageMembers,
  eligible,
  formatCurrency,
  initials,
  prettyDate,
  safePercent,
  status,
  time,
} from "@/lib/gymcare";
import { computeGymAnalytics, evaluateMemberRetentionRisks } from "@/lib/analytics";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MemberDialog } from "./members";

export function Dashboard() {
  const { gym, state, role, activeDay, isLive } = useWorkspace();
  const [add, setAdd] = useState(false);
  const [period, setPeriod] = useState<"week" | "month">("week");

  const tz = state.timezone ?? "Asia/Kolkata";
  const memberView = role === "member";
  const members =
    memberView && !isLive ? state.members.filter((m) => m.id.endsWith("-001")) : state.members;
  const analytics = computeGymAnalytics(state, gym, activeDay);
  const risks = evaluateMemberRetentionRisks(state, activeDay);
  const highRisks = risks.filter((r) => r.riskLevel === "high");

  const todayMemberCount =
    memberView && !isLive
      ? state.attendance.filter((a) => a.day === activeDay && a.member_id.endsWith("-001")).length
      : analytics.dailyAttendance;

  const activeMembersCount = memberView
    ? members.filter((m) => eligible(m, activeDay)).length
    : analytics.activeMembers;

  const cards = [
    {
      label: "Total Members",
      value: memberView ? members.length : analytics.totalMembers,
      icon: Users,
      note: `${analytics.newRegistrations30d} joined in last 30 days`,
      badge: `${analytics.retentionRatePct}% retained`,
      badgeTone: "positive" as const,
      tone: "teal",
    },
    {
      label: "Active Memberships",
      value: activeMembersCount,
      icon: ShieldCheck,
      note: `${safePercent(activeMembersCount, Math.max(1, analytics.totalMembers))}% of total directory`,
      badge: isLive ? "Live" : "Sandbox",
      badgeTone: "positive" as const,
      tone: "blue",
    },
    {
      label: "Today's Attendance",
      value: todayMemberCount,
      icon: CalendarCheck,
      note: `${analytics.weeklyAttendance} this week · ${analytics.monthlyAttendance} in 30d`,
      badge: prettyDate(activeDay),
      badgeTone: "neutral" as const,
      tone: "teal",
    },
    {
      label: "Expiring Memberships",
      value: analytics.expiring7d,
      icon: Clock3,
      note: `${analytics.expiring30d} within 30d · ${analytics.expiredCount} expired`,
      badge: analytics.expiring7d > 0 ? "Needs attention" : "All clear",
      badgeTone: analytics.expiring7d > 0 ? ("warning" as const) : ("positive" as const),
      tone: "amber",
    },
  ];

  const activeSeries = period === "week" ? analytics.last7DaysSeries : analytics.last30DaysSeries;
  const maxBucket = Math.max(1, ...activeSeries.map((b) => b.count));

  const membershipBreakdown = [
    {
      label: "Active",
      count: analytics.activeMembers,
      tone: "",
    },
    {
      label: "Expiring within 7 days",
      count: analytics.expiring7d,
      tone: "warning",
    },
    {
      label: "Expired",
      count: analytics.expiredCount,
      tone: "danger",
    },
    {
      label: "Payment due / overdue",
      count: analytics.overdueMembersCount,
      tone: "info",
    },
  ];

  const watchlist = members
    .filter(
      (m) =>
        m.payment === "Due" ||
        m.payment === "Overdue" ||
        m.payment === "Partial" ||
        status(m, activeDay) === "Expiring soon" ||
        !eligible(m, activeDay),
    )
    .slice(0, 5);

  const primaryCurrency = state.payments?.[0]?.currency ?? "INR";

  return (
    <>
      <PageHeader
        title={memberView ? "Welcome back" : `Welcome back to ${state.gymName}`}
        description={
          memberView
            ? `Your membership and attendance overview · ${prettyDate(activeDay)}`
            : `Daily gym operations overview · ${prettyDate(activeDay)} (${tz})`
        }
      >
        <span className="date-button">
          <CalendarDays size={15} /> {prettyDate(activeDay)}
        </span>
        <Link to="/attendance" className="secondary-button">
          <ScanLine size={15} /> Quick check-in
        </Link>
        {canManageMembers(role) && (
          <button type="button" className="primary-button" onClick={() => setAdd(true)}>
            <Plus size={15} /> Add member
          </button>
        )}
      </PageHeader>

      <div className="metrics-grid">
        {cards.map((c) => (
          <section className={`metric-card ${c.tone}`} key={c.label}>
            <div className="metric-top">
              <span>{c.label}</span>
              <span className="metric-icon">
                <c.icon size={16} />
              </span>
            </div>
            <div className="metric-value">
              <span className="tabular">{c.value}</span>
              <span className={`metric-change ${c.badgeTone}`}>{c.badge}</span>
            </div>
            <small>{c.note}</small>
          </section>
        ))}
      </div>

      <div className="dashboard-main-grid">
        <Panel
          title="Attendance overview"
          subtitle={
            period === "week"
              ? "Recorded check-ins across the last 7 days."
              : "Recorded check-ins grouped in 5-day intervals over 30 days."
          }
          action={
            <Select value={period} onValueChange={(v) => setPeriod(v as "week" | "month")}>
              <SelectTrigger aria-label="Attendance period" className="compact-select">
                <SelectValue>{period === "week" ? "Last 7 days" : "Last 30 days"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="week">Last 7 days</SelectItem>
                <SelectItem value="month">Last 30 days</SelectItem>
              </SelectContent>
            </Select>
          }
        >
          <div className="chart-stats">
            <strong>
              {period === "week" ? analytics.weeklyAttendance : analytics.monthlyAttendance}
              <span>check-ins ({period === "week" ? "7d" : "30d"})</span>
            </strong>
            <span className="chart-growth">
              {analytics.dailyAttendance} <span>today</span>
            </span>
          </div>

          <div
            className="real-bar-chart"
            style={{ gridTemplateColumns: `repeat(${activeSeries.length}, 1fr)` }}
            role="img"
            aria-label={
              period === "week" ? "7-day attendance bar chart" : "30-day attendance bar chart"
            }
          >
            {activeSeries.map((b) => (
              <div className="real-bar-col" key={b.day}>
                <span className="real-bar-count">{b.count}</span>
                <div className="real-bar-track">
                  <div
                    className="real-bar-fill"
                    style={{ height: `${Math.round((b.count / maxBucket) * 100)}%` }}
                  />
                </div>
                <span className="real-bar-label">{b.label}</span>
              </div>
            ))}
          </div>

          <div className="chart-legend">
            <span>
              <i /> Verified check-ins
            </span>
            <span className="muted">Timezone: {tz}</span>
          </div>
        </Panel>

        <Panel
          title="Membership status overview"
          subtitle="Current subscription health and recorded collections."
          action={
            <Link to="/memberships" className="text-link">
              Manage <ArrowUpRight size={14} />
            </Link>
          }
        >
          <div className="status-overview-body">
            <div className="status-summary-row">
              <div>
                <strong>{formatCurrency(analytics.collectedRevenue, primaryCurrency)}</strong>
                <span className="block">Collected ledger revenue</span>
              </div>
              <span className="sample-label">
                {formatCurrency(analytics.outstandingDues, primaryCurrency)} due
              </span>
            </div>

            <div className="status-breakdown">
              {membershipBreakdown.map((item) => (
                <div className="status-bar-row" key={item.label}>
                  <div className="status-bar-meta">
                    <span>{item.label}</span>
                    <strong>{item.count}</strong>
                  </div>
                  <div className="status-bar-track">
                    <div
                      className={`status-bar-fill ${item.tone}`}
                      style={{
                        width: `${safePercent(item.count, Math.max(1, analytics.totalMembers))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="status-overview-footer">
              <span>
                {risks.length} retention flag{risks.length === 1 ? "" : "s"} ({highRisks.length}{" "}
                high risk)
              </span>
              <Link to="/automations" className="text-link">
                Review queue <ArrowRight size={13} />
              </Link>
            </div>
          </div>
        </Panel>
      </div>

      <div className="dashboard-lower-grid">
        <Panel
          title="Members needing follow-up"
          subtitle="Upcoming renewals, expired plans, or pending dues."
          action={
            <Link to="/members" className="text-link">
              View all members <ArrowUpRight size={14} />
            </Link>
          }
        >
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Plan</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {watchlist.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <div className="person">
                        <span className="avatar">{initials(m.name)}</span>
                        <span>
                          <strong>{m.name}</strong>
                          <small>{m.id.toUpperCase()}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      {m.plan}
                      <small className="block muted">{m.payment}</small>
                    </td>
                    <td>
                      <StatusBadge value={status(m, activeDay)} />
                    </td>
                    <td>
                      <Link className="subtle-button" to="/members" search={{ q: m.name }}>
                        Review <ArrowUpRight size={13} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!watchlist.length && (
              <div className="empty-state">
                <p>No members currently need urgent follow-up.</p>
              </div>
            )}
          </div>
        </Panel>

        <Panel
          title="Recent member activity"
          subtitle="Latest check-ins and workspace updates."
          action={
            <Link to="/activity" className="text-link">
              View all <ArrowUpRight size={14} />
            </Link>
          }
        >
          <div className="activity-list">
            {state.activity.slice(0, 5).map((a, i) => (
              <div className="activity-row" key={a.id}>
                <span className={`activity-icon ${i % 2 ? "purple" : ""}`}>
                  {i % 2 ? <Users size={14} /> : <CalendarCheck size={14} />}
                </span>
                <div>
                  <strong>{a.action}</strong>
                  <small>
                    {time(a.timestamp, tz)} · {isLive ? "Audit log" : "Demo activity"}
                  </small>
                </div>
              </div>
            ))}
            {!state.activity.length && (
              <div className="empty-state">
                <p>No activity recorded yet.</p>
              </div>
            )}
          </div>
          <div className="activity-footer">
            <span className="live-dot" /> {isLive ? "Live workspace log" : "Demo sandbox log"}
          </div>
        </Panel>
      </div>

      <MemberDialog
        key={add ? "dash-add-open" : "dash-add-closed"}
        open={add}
        onOpenChange={setAdd}
      />
    </>
  );
}
