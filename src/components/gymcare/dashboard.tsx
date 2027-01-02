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

  const primaryCurrency = state.payments?.[0]?.currency ?? "INR";

  const kpis = [
    {
      label: "Total Members",
      value: memberView ? members.length : analytics.totalMembers,
      delta: `${analytics.retentionRatePct}% retained`,
      deltaTone: "",
      note: `${analytics.newRegistrations30d} joined in last 30d`,
      icon: Users,
      iconTone: "",
    },
    {
      label: "Active Memberships",
      value: activeMembersCount,
      delta: `${safePercent(activeMembersCount, Math.max(1, analytics.totalMembers))}% active`,
      deltaTone: "",
      note: isLive ? "Live tenant directory" : "Demo sandbox directory",
      icon: ShieldCheck,
      iconTone: "info",
    },
    {
      label: memberView ? "Today's Attendance" : "Collected Revenue",
      value: memberView ? todayMemberCount : formatCurrency(analytics.collectedRevenue, primaryCurrency),
      delta: memberView ? `${analytics.weeklyAttendance} this week` : `${formatCurrency(analytics.outstandingDues, primaryCurrency)} outstanding`,
      deltaTone: memberView ? "muted" : analytics.outstandingDues > 0 ? "warning" : "success",
      note: memberView ? `${analytics.monthlyAttendance} check-ins in 30d` : "Recorded payments in this workspace",
      icon: memberView ? CalendarCheck : ShieldCheck,
      iconTone: "",
    },
    {
      label: "Expiring Memberships",
      value: analytics.expiring7d,
      delta: analytics.expiring7d > 0 ? "Needs attention" : "All clear",
      deltaTone: analytics.expiring7d > 0 ? "warning" : "",
      note: `${analytics.expiring30d} in 30d · ${analytics.expiredCount} expired`,
      icon: Clock3,
      iconTone: "amber",
    },
  ];

  const activeSeries = period === "week" ? analytics.last7DaysSeries : analytics.last30DaysSeries;
  const maxBucket = Math.max(1, ...activeSeries.map((b) => b.count));

  const totalBase = Math.max(1, analytics.totalMembers);
  const activePct = safePercent(analytics.activeMembers, totalBase);
  const expiringPct = safePercent(analytics.expiring7d, totalBase);
  const expiredPct = safePercent(analytics.expiredCount, totalBase);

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


  return (
    <>
      <PageHeader
        title={memberView ? "Welcome back" : `Welcome back, ${state.gymName}`}
        description={
          memberView
            ? `Your membership & attendance summary · ${prettyDate(activeDay)}`
            : `Operations snapshot · ${prettyDate(activeDay)} (${tz})`
        }
      >
        <span className="date-button">
          <CalendarDays size={14} /> {prettyDate(activeDay)}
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

      <section className="dashboard-hero" aria-label="Gym business overview">
        <div className="dashboard-hero-copy">
          <span className="dashboard-hero-eyebrow">GYMCARE / OWNER OVERVIEW</span>
          <h2>{memberView ? "Your fitness, in focus." : "Know your gym. Grow with clarity."}</h2>
          <p>
            {memberView
              ? "Your membership and attendance, clearly organised."
              : "See how your gym is doing, spot what needs attention, and take the next best action."}
          </p>
          <div className="dashboard-hero-meta">
            <span><i className="dashboard-hero-live-dot" /> {isLive ? "Live workspace" : "Demo workspace"}</span>
            <span>{activeMembersCount} active members</span>
            {!memberView && <span>{analytics.expiring7d} renewals due soon</span>}
          </div>
        </div>
        <div className="dashboard-hero-art" aria-hidden="true">
          <div className="dashboard-hero-ring dashboard-hero-ring-one" />
          <div className="dashboard-hero-ring dashboard-hero-ring-two" />
          <div className="dashboard-hero-orb"><Users size={34} /></div>
          <span className="dashboard-hero-orbit dashboard-hero-orbit-one" />
          <span className="dashboard-hero-orbit dashboard-hero-orbit-two" />
        </div>
      </section>
      {!memberView && (
        <section className="owner-actions" aria-label="Recommended business actions">
          <div className="owner-actions-heading">
            <div>
              <span className="owner-actions-eyebrow">YOUR NEXT MOVE</span>
              <h2>What needs your attention?</h2>
              <p>Turn today's numbers into clear business actions.</p>
            </div>
            <span className="owner-actions-count">{highRisks.length + analytics.expiring7d + analytics.overdueMembersCount} items to review</span>
          </div>
          <div className="owner-actions-grid">
            <article className="owner-action-card">
              <span className="owner-action-index">01 / RETENTION</span>
              <strong>{highRisks.length ? `${highRisks.length} high-risk members need a follow-up` : "Review member engagement"}</strong>
              <p>{highRisks.length ? "Prioritise members showing strong inactivity signals before they disengage." : "Keep an eye on attendance patterns and catch inactivity early."}</p>
              <Link to="/automations" className="owner-action-link">Open retention queue <ArrowRight size={14} /></Link>
            </article>
            <article className="owner-action-card">
              <span className="owner-action-index">02 / RENEWALS</span>
              <strong>{analytics.expiring7d ? `${analytics.expiring7d} memberships expiring in 7 days` : "Renewals are looking clear"}</strong>
              <p>{analytics.expiring7d ? "Reach out early so members have time to renew without a break." : "Check upcoming renewals regularly to keep membership continuity."}</p>
              <Link to="/memberships" className="owner-action-link">Review memberships <ArrowRight size={14} /></Link>
            </article>
            <article className="owner-action-card">
              <span className="owner-action-index">03 / COLLECTIONS</span>
              <strong>{analytics.overdueMembersCount ? `${analytics.overdueMembersCount} members have payment dues` : "Payment records are up to date"}</strong>
              <p>{analytics.outstandingDues > 0 ? `${formatCurrency(analytics.outstandingDues, primaryCurrency)} is currently outstanding in recorded dues.` : "Keep payment records accurate and review new collections."}</p>
              <Link to="/memberships" className="owner-action-link">Review dues <ArrowRight size={14} /></Link>
            </article>
          </div>
        </section>
      )}

      {/* Stripe-style segmented 4-column KPI strip */}
      <section className="kpi-strip" aria-label="Key performance metrics">
        {kpis.map((k) => (
          <div className="kpi-cell" key={k.label}>
            <div className="kpi-label-row">
              <span>{k.label}</span>
              <span className={`kpi-icon-dot ${k.iconTone}`}>
                <k.icon size={14} />
              </span>
            </div>
            <div className="kpi-value-row">
              <span className="kpi-number">{k.value}</span>
              <span className={`kpi-delta ${k.deltaTone}`}>{k.delta}</span>
            </div>
            <span className="kpi-footnote">{k.note}</span>
          </div>
        ))}
      </section>

      <div className="dashboard-main-grid">
        <Panel
          title="Attendance overview"
          subtitle={
            period === "week"
              ? "Verified daily check-ins over the past 7 days."
              : "Verified check-ins grouped in 5-day windows over 30 days."
          }
          action={
            <div className="segmented-control" role="group" aria-label="Attendance timeframe">
              <button
                type="button"
                className={period === "week" ? "selected" : ""}
                aria-pressed={period === "week"}
                onClick={() => setPeriod("week")}
              >
                7D
              </button>
              <button
                type="button"
                className={period === "month" ? "selected" : ""}
                aria-pressed={period === "month"}
                onClick={() => setPeriod("month")}
              >
                30D
              </button>
            </div>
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

          <div className="pulse-chart-wrap">
            <div
              className="real-bar-chart"
              style={{ gridTemplateColumns: `repeat(${activeSeries.length}, 1fr)` }}
              role="img"
              aria-label={
                period === "week" ? "7-day attendance bar chart" : "30-day attendance bar chart"
              }
            >
              {activeSeries.map((b) => (
                <div className={`real-bar-col ${b.count > 0 ? "has-data" : ""}`} key={b.day}>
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
          </div>

          <div className="chart-legend">
            <span>
              <i /> Verified check-ins
            </span>
            <span className="muted">Timezone: {tz}</span>
          </div>
        </Panel>

        <Panel
          title="Membership overview"
          subtitle="Subscription distribution & ledger revenue."
          action={
            <Link to="/memberships" className="text-link">
              Manage <ArrowUpRight size={14} />
            </Link>
          }
        >
          <div className="status-overview-body">
            <div className="revenue-highlight">
              <div>
                <strong>{formatCurrency(analytics.collectedRevenue, primaryCurrency)}</strong>
                <span>Collected ledger revenue</span>
              </div>
              <span className="sample-label">
                {formatCurrency(analytics.outstandingDues, primaryCurrency)} due
              </span>
            </div>

            <div className="stacked-health-bar" aria-label="Membership status proportion">
              <div className="stacked-segment active" style={{ width: `${activePct}%` }} />
              <div className="stacked-segment expiring" style={{ width: `${expiringPct}%` }} />
              <div className="stacked-segment expired" style={{ width: `${expiredPct}%` }} />
            </div>

            <div className="health-legend-grid">
              <div className="health-legend-item">
                <span>
                  <i /> Active
                </span>
                <strong>{analytics.activeMembers}</strong>
              </div>
              <div className="health-legend-item">
                <span>
                  <i className="warning" /> Expiring 7d
                </span>
                <strong>{analytics.expiring7d}</strong>
              </div>
              <div className="health-legend-item">
                <span>
                  <i className="danger" /> Expired
                </span>
                <strong>{analytics.expiredCount}</strong>
              </div>
              <div className="health-legend-item">
                <span>
                  <i className="info" /> Payment due
                </span>
                <strong>{analytics.overdueMembersCount}</strong>
              </div>
            </div>

            <div className="status-overview-footer">
              <span>
                {risks.length} retention flag{risks.length === 1 ? "" : "s"} ({highRisks.length}{" "}
                high)
              </span>
              <Link to="/automations" className="text-link">
                Retention queue <ArrowRight size={13} />
              </Link>
            </div>
          </div>
        </Panel>
      </div>

      <div className="dashboard-lower-grid">
        <Panel
          title="Members needing follow-up"
          subtitle="Renewals, expired memberships, or pending dues."
          action={
            <Link to="/members" className="text-link">
              View directory <ArrowUpRight size={14} />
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
                          <small className="mono">{m.id.toUpperCase()}</small>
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
          title="Recent activity"
          subtitle="Latest check-ins and workspace events."
          action={
            <Link to="/activity" className="text-link">
              View all <ArrowUpRight size={14} />
            </Link>
          }
        >
          <div className="timeline-list">
            {state.activity.slice(0, 5).map((a, i) => (
              <div className="timeline-item" key={a.id}>
                <span className={`timeline-dot ${i % 2 ? "info" : ""}`} />
                <div className="timeline-content">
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
