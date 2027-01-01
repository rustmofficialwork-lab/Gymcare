import { useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Building2,
  CalendarCheck,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Link2,
  Mail,
  Phone,
  Play,
  Plus,
  Printer,
  QrCode,
  Radio,
  Receipt,
  RefreshCw,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { PageHeader, Panel, SaveButton, StatusBadge, useWorkspace } from "./workspace";
import { Choice } from "./members";
import { PaginationBar, PaymentReceiptDialog } from "./v5-widgets";
import {
  activityToCsv,
  addPlan,
  addTrainer,
  attendanceToCsv,
  buildRetentionInsights,
  canApproveGyms,
  canManagePlans,
  canManageTrainers,
  checkIn,
  daysBetween,
  downloadCsv,
  eligible,
  formatCurrency,
  getAutomationRuns,
  getInvitations,
  getMemberQrToken,
  getPayments,
  getPlans,
  getTrainers,
  initials,
  isValidTimezone,
  paginate,
  paymentsToCsv,
  planPrice,
  prettyDate,
  recordPayment,
  renewMembership,
  runAutomationPreview,
  safePercent,
  setMemberPaymentStatus,
  status,
  time,
  togglePlanActive,
  toggleTrainerActive,
  verifyQrCheckIn,
  type Attendance as AttendanceType,
  type FollowupOutcome,
  type GymStatus,
  type PaymentMethod,
  type PaymentRecord,
  type PaymentStatus,
} from "@/lib/gymcare";
import {
  assignMemberToTrainer,
  buildSmartReportCsv,
  computeCampaignEffectiveness,
  computeGymAnalytics,
  computeTrainerPerformance,
  evaluateMemberRetentionRisks,
  recordFollowupOutcome,
  unassignMemberFromTrainer,
  type SmartReportId,
} from "@/lib/analytics";
import { useAuth, type GymSummary } from "@/lib/auth";
import {
  liveAddTrainer,
  liveAssignMemberToTrainer,
  liveCheckIn,
  liveCreateInvitation,
  liveCreatePlan,
  liveLogAutomationRun,
  liveRecordPayment,
  liveRecordRetentionFollowup,
  liveRenewMembership,
  liveSaveAutomationRule,
  liveTogglePlanActive,
  liveToggleTrainerActive,
  liveUnassignMemberFromTrainer,
  liveUpdateGymProfile,
  liveUpdateMemberPaymentStatus,
  liveVerifyQrCheckIn,
} from "@/lib/live-data";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";

// ============================================================================
// MEMBERSHIPS
// ============================================================================
export function Memberships() {
  const { state, gym, role, save, saving, activeDay, isLive, refreshLive } = useWorkspace();
  const [filter, setFilter] = useState("All memberships");
  const [createOpen, setCreateOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [payMemberId, setPayMemberId] = useState(state.members[0]?.id ?? "");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("cash");
  const [payStatus, setPayStatus] = useState<PaymentStatus>("Paid");
  const [payIdempKey, setPayIdempKey] = useState("");
  const [receipt, setReceipt] = useState<PaymentRecord | null>(null);
  const [payPage, setPayPage] = useState(1);

  const plans = getPlans(state, gym, isLive);
  const payments = getPayments(state);
  const pagedPayments = paginate(payments, payPage, 8);
  const editable = canManagePlans(role);

  async function handleRenew(id: string, planName: string) {
    const plan = plans.find((p) => p.name === planName);
    const member = state.members.find((m) => m.id === id);
    if (isLive && member) {
      const res = await liveRenewMembership(
        gym,
        id,
        member.name,
        planName,
        member.end,
        plan?.durationDays ?? 30,
        activeDay,
      );
      if (res.ok) {
        toast.success(`Membership renewed (${planName}, +${plan?.durationDays ?? 30} days).`);
        await refreshLive();
      } else {
        toast.error(res.error ?? "Unable to renew membership.");
      }
      return;
    }
    const next = renewMembership(state, gym, id, {
      planName,
      durationDays: plan?.durationDays ?? 30,
      day: activeDay,
    });
    if (await save(next)) {
      toast.success(
        `Membership renewed (${planName}, +${plan?.durationDays ?? 30} days). Payment marked due.`,
      );
    }
  }

  async function handlePaymentToggle(id: string, nextStatus: PaymentStatus) {
    const member = state.members.find((m) => m.id === id);
    if (isLive && member) {
      const res = await liveUpdateMemberPaymentStatus(gym, id, member.name, nextStatus);
      if (res.ok) {
        toast.success(`Payment status updated to ${nextStatus} in database.`);
        await refreshLive();
      } else {
        toast.error(res.error ?? "Unable to update payment status.");
      }
      return;
    }
    const next = setMemberPaymentStatus(state, gym, id, nextStatus);
    if (await save(next)) {
      toast.success(`Payment status updated to ${nextStatus}.`);
    }
  }

  async function handleTogglePlanActive(planId: string) {
    const target = plans.find((p) => p.id === planId);
    if (!target) return;
    if (isLive) {
      const res = await liveTogglePlanActive(gym, planId, target.name, !target.isActive);
      if (res.ok) {
        toast.success(`Plan "${target.name}" ${target.isActive ? "archived" : "activated"}.`);
        await refreshLive();
      } else {
        toast.error(res.error ?? "Unable to update plan.");
      }
      return;
    }
    const next = togglePlanActive(state, gym, planId);
    if (await save(next)) {
      toast.success(`Plan "${target.name}" ${target.isActive ? "archived" : "activated"}.`);
    }
  }

  async function handleRecordPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const memberId = String(form.get("memberId") ?? payMemberId);
    const amount = Number(form.get("amount") ?? 0);
    const amountDue = Number(form.get("amountDue") ?? 0);
    const idempotencyKey = String(form.get("idempotencyKey") ?? "").trim();
    const notes = String(form.get("notes") ?? "").trim();

    if (isLive) {
      const res = await liveRecordPayment(gym, {
        memberId,
        amount,
        amountDue,
        method: payMethod,
        status: payStatus,
        idempotencyKey,
        notes,
      });
      if (res.ok) {
        toast.success(res.message);
        setPayOpen(false);
        await refreshLive();
      } else {
        toast.error(res.message);
      }
      return;
    }

    const res = recordPayment(state, gym, {
      memberId,
      amount,
      amountDue,
      method: payMethod,
      status: payStatus,
      idempotencyKey,
      notes,
      timestamp: `${activeDay}T${new Date().toISOString().slice(11)}`,
    });
    if (!res.ok) {
      toast.error(res.message);
      return;
    }
    if (res.duplicate) {
      toast.info(res.message);
      if (res.payment) setReceipt(res.payment);
      setPayOpen(false);
      return;
    }
    if (await save(res.state)) {
      toast.success(res.message);
      if (res.payment) setReceipt(res.payment);
      setPayOpen(false);
    }
  }

  async function handleCreatePlan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const price = Number(form.get("price") ?? 0);
    const durationDays = Number(form.get("durationDays") ?? 30);
    const description = String(form.get("description") ?? "").trim();
    const features = String(form.get("features") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!name) return;

    if (isLive) {
      const res = await liveCreatePlan(gym, {
        name,
        price,
        durationDays,
        description: description || "Custom gym membership plan.",
      });
      if (res.ok) {
        toast.success(`Plan "${name}" created in database.`);
        setCreateOpen(false);
        await refreshLive();
      } else {
        toast.error(res.error ?? "Unable to create plan.");
      }
      return;
    }

    const next = addPlan(state, gym, {
      name,
      price,
      durationDays,
      description: description || "Custom gym membership plan.",
      features: features.length > 0 ? features : ["Gym floor access", "Member check-in"],
    });
    if (await save(next)) {
      toast.success(`Plan "${name}" created.`);
      setCreateOpen(false);
    }
  }

  const filtered = state.members.filter(
    (m) =>
      filter === "All memberships" ||
      (filter === "Payment due" &&
        (m.payment === "Due" || m.payment === "Overdue" || m.payment === "Partial")) ||
      status(m, activeDay) === filter,
  );

  return (
    <>
      <PageHeader
        title="Memberships"
        description="Manage membership plans, renewals, payment records, and printable receipts."
      >
        {editable && (
          <>
            <button
              className="secondary-button"
              onClick={() => {
                setPayMemberId(state.members[0]?.id ?? "");
                setPayIdempKey(`key-${gym}-${crypto.randomUUID().slice(0, 8)}`);
                setPayOpen(true);
              }}
            >
              <Receipt size={15} /> Record payment
            </button>
            <button className="primary-button" onClick={() => setCreateOpen(true)}>
              <Plus size={16} /> Create plan
            </button>
          </>
        )}
      </PageHeader>

      <div className="notice">
        <ShieldCheck size={18} />
        <p>
          Manual payment ledger with idempotency protection and printable receipts. Online payment
          gateways (Stripe/Razorpay) are <strong>not connected</strong> in this environment.
        </p>
      </div>

      <div className="plans-grid">
        {plans.map((p, i) => (
          <section
            className={`panel plan-card ${i === 1 ? "featured" : ""} ${!p.isActive ? "row-inactive" : ""}`}
            key={p.id}
          >
            <div className="plan-top">
              <span className="metric-icon">
                <CreditCard size={18} />
              </span>
              {!p.isActive ? (
                <StatusBadge value="Archived" />
              ) : i === 1 ? (
                <span className="sample-label">Most popular</span>
              ) : null}
            </div>
            <h2>{p.name}</h2>
            <p>{p.description}</p>
            <div className="plan-price">
              {formatCurrency(p.price, "INR")}
              <small>/ {p.durationDays} days</small>
            </div>
            <ul>
              {p.features.map((f) => (
                <li key={f}>
                  <Check size={14} />
                  {f}
                </li>
              ))}
            </ul>
            <div className="plan-members">
              <span>
                {state.members.filter((m) => m.plan === p.name).length}{" "}
                {isLive ? "members" : "demo members"}
              </span>
              {editable && (
                <button
                  type="button"
                  className="subtle-button"
                  disabled={saving}
                  onClick={() => handleTogglePlanActive(p.id)}
                >
                  {p.isActive ? "Archive" : "Activate"}
                </button>
              )}
            </div>
          </section>
        ))}
      </div>

      <Panel
        title="Membership register"
        subtitle="Renewals extend from the current end date (or today if expired) and mark payment due."
        action={
          <div className="filter-select">
            <Choice
              value={filter}
              onChange={setFilter}
              label="Membership filter"
              options={["All memberships", "Payment due", "Expiring soon", "Expired", "Inactive"]}
            />
          </div>
        }
      >
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>MEMBER</th>
                <th>PLAN</th>
                <th>VALID UNTIL</th>
                <th>STATUS</th>
                <th>PAYMENT</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((m) => (
                <tr key={m.id}>
                  <td>
                    <div className="person">
                      <span className="avatar">{initials(m.name)}</span>
                      <strong>{m.name}</strong>
                    </div>
                  </td>
                  <td>{m.plan}</td>
                  <td>{prettyDate(m.end)}</td>
                  <td>
                    <StatusBadge value={status(m, activeDay)} />
                  </td>
                  <td>
                    {editable ? (
                      <button
                        type="button"
                        className="badge-button"
                        disabled={saving}
                        title="Click to toggle payment status"
                        onClick={() =>
                          handlePaymentToggle(m.id, m.payment === "Paid" ? "Due" : "Paid")
                        }
                      >
                        <StatusBadge value={m.payment} />
                      </button>
                    ) : (
                      <StatusBadge value={m.payment} />
                    )}
                  </td>
                  <td>
                    {editable && (
                      <button
                        className="subtle-button"
                        disabled={saving}
                        onClick={() => handleRenew(m.id, m.plan)}
                      >
                        <RefreshCw size={13} /> Renew
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && (
            <div className="empty-state">
              <p>No memberships match this filter.</p>
            </div>
          )}
        </div>
      </Panel>

      <Panel
        title="Payment history & receipts"
        subtitle="Idempotent payment ledger linked to this gym and member."
        className="mt-panel"
        action={
          <button
            className="subtle-button"
            disabled={!payments.length}
            onClick={() => {
              downloadCsv(`gymcare-payments-${gym}-${activeDay}.csv`, paymentsToCsv(payments));
              toast.success(`Exported ${payments.length} payment records.`);
            }}
          >
            <Download size={13} /> Export CSV
          </button>
        }
      >
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>RECEIPT</th>
                <th>MEMBER</th>
                <th>PAID</th>
                <th>DUE</th>
                <th>METHOD</th>
                <th>STATUS</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pagedPayments.items.map((p) => (
                <tr key={p.id}>
                  <td>
                    <code>{p.receiptNumber}</code>
                  </td>
                  <td>{p.memberName ?? p.member_id}</td>
                  <td className="tabular">{formatCurrency(p.amount, p.currency)}</td>
                  <td className="tabular">{formatCurrency(p.amountDue, p.currency)}</td>
                  <td>{p.method.replace("_", " ")}</td>
                  <td>
                    <StatusBadge value={p.status} />
                  </td>
                  <td>
                    <button className="subtle-button" onClick={() => setReceipt(p)}>
                      <Printer size={13} /> Receipt
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!payments.length && (
            <div className="empty-state">
              <Receipt size={28} />
              <p>No payments recorded yet. Click "Record payment" to create your first receipt.</p>
            </div>
          )}
        </div>
        <PaginationBar
          page={pagedPayments.page}
          totalPages={pagedPayments.totalPages}
          total={pagedPayments.total}
          onPage={setPayPage}
        />
      </Panel>

      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent>
          <DialogTitle>Record payment</DialogTitle>
          <DialogDescription>
            Transaction-safe payment entry with idempotency protection. Duplicate submissions with
            the same key are ignored.
          </DialogDescription>
          <form className="member-form" onSubmit={handleRecordPayment}>
            <label>
              Member
              <select
                name="memberId"
                value={payMemberId}
                onChange={(e) => setPayMemberId(e.target.value)}
                required
                className="native-select"
              >
                {state.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.plan})
                  </option>
                ))}
              </select>
            </label>
            <div className="form-grid">
              <label>
                Amount paid (INR ₹)
                <input
                  key={`amt-${payMemberId}`}
                  name="amount"
                  type="number"
                  step="0.01"
                  min={0}
                  defaultValue={planPrice(
                    state,
                    state.members.find((m) => m.id === payMemberId)?.plan ?? "Performance",
                  )}
                  required
                />
              </label>
              <label>
                Balance due (INR ₹)
                <input
                  name="amountDue"
                  type="number"
                  step="0.01"
                  min={0}
                  defaultValue={0}
                  required
                />
              </label>
            </div>
            <div className="form-grid">
              <label>
                Method
                <Choice
                  value={payMethod}
                  onChange={(v) => setPayMethod(v as PaymentMethod)}
                  label="Payment method"
                  options={["cash", "bank_transfer", "upi", "card_manual", "other"]}
                />
              </label>
              <label>
                Status
                <Choice
                  value={payStatus}
                  onChange={(v) => setPayStatus(v as PaymentStatus)}
                  label="Payment status"
                  options={["Paid", "Partial", "Due", "Overdue"]}
                />
              </label>
            </div>
            <label>
              Idempotency key (prevents duplicates)
              <input
                name="idempotencyKey"
                value={payIdempKey}
                onChange={(e) => setPayIdempKey(e.target.value)}
                required
                maxLength={80}
              />
            </label>
            <label>
              Notes (optional)
              <input name="notes" maxLength={160} placeholder="Invoice reference or remark" />
            </label>
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setPayOpen(false)}>
                Cancel
              </button>
              <SaveButton>Record payment</SaveButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <PaymentReceiptDialog
        gymName={state.gymName}
        payment={receipt}
        onClose={() => setReceipt(null)}
      />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogTitle>Create membership plan</DialogTitle>
          <DialogDescription>Add a new plan to {state.gymName}.</DialogDescription>
          <form className="member-form" onSubmit={handleCreatePlan}>
            <label>
              Plan name
              <input name="name" required maxLength={40} placeholder="e.g. Unlimited Pro" />
            </label>
            <div className="form-grid">
              <label>
                Price (INR ₹)
                <input
                  name="price"
                  type="number"
                  min={0}
                  max={99999}
                  defaultValue={1999}
                  required
                />
              </label>
              <label>
                Duration (days)
                <input
                  name="durationDays"
                  type="number"
                  min={1}
                  max={3650}
                  defaultValue={30}
                  required
                />
              </label>
            </div>
            <label>
              Description
              <input name="description" maxLength={120} placeholder="Short summary for members" />
            </label>
            <label>
              Features (comma-separated)
              <input name="features" placeholder="Gym floor access, Group classes, Sauna" />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </button>
              <SaveButton>Create plan</SaveButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ============================================================================
// ATTENDANCE
// ============================================================================
export function Attendance() {
  const { state, gym, role, save, saving, activeDay, isLive, refreshLive } = useWorkspace();
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState("");
  const [qrInput, setQrInput] = useState("");
  const [method, setMethod] = useState<AttendanceType["method"]>("Manual");
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [checking, setChecking] = useState(false);

  const members = state.members.filter((m) => role !== "member" || isLive || m.id.endsWith("-001"));
  const visible = members.filter((m) =>
    (m.name + " " + m.id).toLowerCase().includes(q.toLowerCase()),
  );
  const todayLogs = state.attendance.filter(
    (a) => a.day === activeDay && (role !== "member" || isLive || a.member_id.endsWith("-001")),
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    const activeMethod = role === "member" ? "QR simulation" : method;

    if (isLive) {
      setChecking(true);
      const outcome = await liveCheckIn(gym, selected, activeMethod, activeDay);
      setChecking(false);
      setResult(outcome);
      if (outcome.ok) await refreshLive();
      return;
    }

    const outcome = checkIn(
      state,
      gym,
      selected,
      activeMethod,
      new Date().toISOString(),
      activeDay,
    );
    if (!outcome.ok) {
      setResult(outcome);
      return;
    }
    if (await save(outcome.state)) {
      setResult({ ok: true, message: outcome.message });
    } else {
      setResult({
        ok: false,
        message: "Check-in not recorded. Refresh the workspace and try again.",
      });
    }
  }

  async function submitQrVerify(e: FormEvent) {
    e.preventDefault();
    if (!qrInput.trim()) return;
    if (isLive) {
      setChecking(true);
      const outcome = await liveVerifyQrCheckIn(gym, qrInput, activeDay);
      setChecking(false);
      setResult(outcome);
      if (outcome.ok) {
        setQrInput("");
        await refreshLive();
      }
      return;
    }
    const outcome = verifyQrCheckIn(state, gym, qrInput, new Date().toISOString(), activeDay);
    if (!outcome.ok) {
      setResult(outcome);
      return;
    }
    if (await save(outcome.state)) {
      setResult({ ok: true, message: outcome.message });
      setQrInput("");
    }
  }

  return (
    <>
      <PageHeader
        title="Attendance"
        description={`Desk check-in and server-verified QR workflow for ${state.gymName} · ${prettyDate(activeDay)}`}
      >
        <button
          className="secondary-button"
          disabled={!state.attendance.length}
          onClick={() => {
            downloadCsv(
              `gymcare-attendance-${gym}-${activeDay}.csv`,
              attendanceToCsv(state.attendance, state.members),
            );
            toast.success(`Exported ${state.attendance.length} attendance records.`);
          }}
        >
          <Download size={15} /> Export CSV
        </button>
      </PageHeader>

      <div className="attendance-layout">
        <Panel
          title="Quick check-in"
          subtitle={
            isLive
              ? "Verified server-side against active subscription & gym ownership."
              : "An active membership is required. Duplicates are blocked."
          }
        >
          <div className="mode-tabs">
            {(["Manual", "QR simulation"] as const)
              .filter((x) => role !== "member" || x === "QR simulation")
              .map((x) => (
                <button
                  key={x}
                  type="button"
                  className={method === x || role === "member" ? "selected" : ""}
                  onClick={() => {
                    setMethod(x);
                    setResult(null);
                  }}
                >
                  {x === "Manual" ? <Users size={16} /> : <ScanLine size={16} />}{" "}
                  {x === "Manual" ? "Staff check-in" : "QR verification"}
                </button>
              ))}
          </div>

          {method === "QR simulation" || role === "member" ? (
            <form onSubmit={submitQrVerify} className="checkin-form">
              <div className="notice">
                <QrCode size={20} />
                <p>
                  Enter or paste a member's QR token (found on their profile card). In live mode,
                  tokens are verified strictly on the server via <code>verify_and_checkin_qr</code>.
                </p>
              </div>
              <label>
                Member QR identifier
                <input
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder={
                    state.members[0] ? `e.g. ${getMemberQrToken(state.members[0])}` : "GC-..."
                  }
                  required
                />
              </label>
              <button
                className="primary-button full"
                type="submit"
                disabled={!qrInput.trim() || saving || checking}
              >
                <QrCode size={17} />
                {saving || checking ? "Verifying…" : "Verify QR & check in"}
              </button>
              {result && (
                <div role="status" className={`checkin-result ${result.ok ? "ok" : "failure"}`}>
                  <ShieldCheck size={20} />
                  {result.message}
                </div>
              )}
            </form>
          ) : (
            <form onSubmit={submit} className="checkin-form">
              <label>
                Find a member
                <div className="search-field">
                  <Search size={17} />
                  <input
                    aria-label="Find a member"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Name or member ID"
                  />
                </div>
              </label>

              <div className="checkin-members" role="group" aria-label="Select a member">
                {visible.map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    onClick={() => {
                      setSelected(m.id);
                      setResult(null);
                    }}
                    className={`checkin-person ${selected === m.id ? "selected" : ""}`}
                  >
                    <span className="avatar">{initials(m.name)}</span>
                    <span>
                      <strong>{m.name}</strong>
                      <small>
                        {getMemberQrToken(m)} · {m.plan}
                      </small>
                    </span>
                    <StatusBadge value={status(m, activeDay)} />
                    {selected === m.id && <CheckCircle2 size={18} />}
                  </button>
                ))}
                {!visible.length && <p className="empty-state">No members match your search.</p>}
              </div>

              <button
                className="primary-button full"
                type="submit"
                disabled={!selected || saving || checking}
              >
                <CalendarCheck size={17} />
                {saving || checking ? "Recording…" : "Check in member"}
              </button>

              {result && (
                <div role="status" className={`checkin-result ${result.ok ? "ok" : "failure"}`}>
                  <ShieldCheck size={20} />
                  {result.message}
                </div>
              )}
            </form>
          )}
        </Panel>

        <div>
          <Panel
            title="Today's attendance"
            subtitle={`${todayLogs.length} check-ins · Timestamps in ${state.timezone ?? "Asia/Kolkata"}`}
          >
            <div className="attendance-log">
              {todayLogs.map((a) => (
                <div className="activity-row" key={a.id}>
                  <span className="avatar">
                    {initials(state.members.find((m) => m.id === a.member_id)?.name ?? "Member")}
                  </span>
                  <div>
                    <strong>
                      {state.members.find((m) => m.id === a.member_id)?.name ?? "Member"}
                    </strong>
                    <small>
                      {a.method} · {time(a.timestamp, state.timezone ?? "Asia/Kolkata")} (
                      {state.timezone ?? "Asia/Kolkata"})
                    </small>
                  </div>
                  <span className="success-text">Checked in</span>
                </div>
              ))}
              {!todayLogs.length && (
                <div className="empty-state">
                  <CalendarCheck size={28} />
                  <p>No check-ins recorded yet today.</p>
                </div>
              )}
            </div>
          </Panel>

          <div className="integration-note">
            <Radio size={20} />
            <div>
              <strong>NFC &amp; RFID access</strong>
              <p>Coming in a later phase. No hardware integration is connected.</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// ============================================================================
// AUTOMATIONS
// ============================================================================
export function Automations() {
  const { gym, state, save, activeDay, isLive, refreshLive } = useWorkspace();
  const [threshold, setThreshold] = useState("7");
  const [preview, setPreview] = useState<string | null>(null);

  const rule = state.rules.find((r) => String(r.days) === threshold);
  const absent = state.members.filter(
    (m) => eligible(m, activeDay) && daysBetween(m.lastVisit, activeDay) >= Number(threshold),
  );
  const riskQueue = evaluateMemberRetentionRisks(state, activeDay);
  const followups = state.retentionFollowups ?? [];
  const campaignStats = computeCampaignEffectiveness(followups);

  async function toggle(days: number, enabled: boolean) {
    const targetRule = state.rules.find((r) => r.days === days);
    if (isLive && targetRule) {
      const res = await liveSaveAutomationRule(gym, {
        thresholdDays: days,
        enabled,
        template: targetRule.template,
        scheduleLabel: targetRule.scheduleLabel ?? "Daily at 09:00 UTC (preview only)",
      });
      if (res.ok) {
        toast.success(`${days}-day rule ${enabled ? "enabled" : "disabled"} in database.`);
        await refreshLive();
      } else {
        toast.error(res.error ?? "Unable to update rule.");
      }
      return;
    }
    if (
      await save({
        ...state,
        rules: state.rules.map((r) => (r.days === days ? { ...r, enabled } : r)),
      })
    ) {
      toast.success(`${days}-day rule ${enabled ? "enabled" : "disabled"}. Preview only.`);
    }
  }

  async function handleOutcome(
    risk: ReturnType<typeof evaluateMemberRetentionRisks>[number],
    outcome: FollowupOutcome,
  ) {
    if (isLive) {
      const res = await liveRecordRetentionFollowup(gym, {
        memberId: risk.member.id,
        riskLevel: risk.riskLevel,
        riskReasons: risk.reasons,
        suggestedAction: risk.suggestedAction,
        outcome,
      });
      if (res.ok) {
        toast.success(`Follow-up outcome recorded (${outcome}).`);
        await refreshLive();
      } else {
        toast.error(res.error ?? "Unable to record follow-up.");
      }
      return;
    }
    const next = recordFollowupOutcome(state, gym, {
      memberId: risk.member.id,
      riskLevel: risk.riskLevel,
      riskReasons: risk.reasons,
      suggestedAction: risk.suggestedAction,
      outcome,
    });
    if (await save(next)) {
      toast.success(`Follow-up outcome recorded for ${risk.member.name}: ${outcome}.`);
    }
  }

  return (
    <>
      <PageHeader
        title="Automations"
        description="Explainable retention risk queue, absence rules, and message preview logs."
      >
        <span className="ai-label">
          <Sparkles size={13} /> Rule-based retention
        </span>
      </PageHeader>

      <div className="notice">
        <ShieldCheck size={19} />
        <p>
          Manual staff follow-up &amp; preview only. External messaging (WhatsApp, SMS, email, AI
          calling) is <strong>not connected</strong> and never sends automatically.
        </p>
      </div>

      <Panel
        title="Explainable retention risk queue"
        subtitle={`Campaign effectiveness: ${campaignStats.positive}/${campaignStats.total} positive outcomes (${campaignStats.conversionPct}% conversion).`}
        className="mb-panel"
      >
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>MEMBER</th>
                <th>RISK</th>
                <th>EXPLAINABLE REASONS</th>
                <th>SUGGESTED ACTION</th>
                <th>RECORD OUTCOME</th>
              </tr>
            </thead>
            <tbody>
              {riskQueue.slice(0, 8).map((r) => (
                <tr key={r.member.id}>
                  <td>
                    <strong>{r.member.name}</strong>
                    <small className="block muted">{r.member.plan}</small>
                  </td>
                  <td>
                    <StatusBadge
                      value={
                        r.riskLevel === "high"
                          ? "High risk"
                          : r.riskLevel === "medium"
                            ? "Medium risk"
                            : "Low risk"
                      }
                    />
                    <small className="block muted">Score: {r.score}</small>
                  </td>
                  <td className="wrap-cell">{r.reasons.join(" · ")}</td>
                  <td className="wrap-cell">{r.suggestedAction}</td>
                  <td className="action-cell">
                    <button
                      type="button"
                      className="subtle-button"
                      onClick={() => handleOutcome(r, "contacted")}
                    >
                      Contacted
                    </button>
                    <button
                      type="button"
                      className="subtle-button"
                      onClick={() => handleOutcome(r, "renewed")}
                    >
                      Renewed
                    </button>
                    <button
                      type="button"
                      className="subtle-button"
                      onClick={() => handleOutcome(r, "returned")}
                    >
                      Returned
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!riskQueue.length && (
            <div className="empty-state">
              <CheckCircle2 size={28} />
              <p>No members currently flagged with retention risk.</p>
            </div>
          )}
        </div>
      </Panel>

      <div className="rules-grid">
        {state.rules.map((r) => (
          <section className="panel rule-card" key={r.days}>
            <div>
              <span className="rule-days">
                {r.days}
                <small>days absent</small>
              </span>
              <Switch
                aria-label={`Enable ${r.days}-day rule`}
                checked={r.enabled}
                onCheckedChange={(v) => toggle(r.days, v)}
              />
            </div>
            <h3>
              {r.days === 3
                ? "A friendly nudge"
                : r.days === 5
                  ? "Keep the momentum"
                  : r.days === 7
                    ? "Time to reconnect"
                    : "A personal check-in"}
            </h3>
            <StatusBadge value={r.enabled ? "Enabled" : "Disabled"} />
            <p>{r.scheduleLabel ?? "Daily at 09:00 UTC · Preview only"}</p>
          </section>
        ))}
      </div>

      <div className="automation-layout">
        <Panel
          title="Members who might need a nudge"
          subtitle="Only active memberships are included."
          action={
            <div className="filter-select">
              <Choice
                value={threshold}
                onChange={setThreshold}
                label="Absence threshold"
                options={["3", "5", "7", "15"]}
              />
            </div>
          }
        >
          <div className="activity-list">
            {absent.map((m) => (
              <div className="activity-row" key={m.id}>
                <span className="avatar">{initials(m.name)}</span>
                <div>
                  <strong>{m.name}</strong>
                  <small>
                    {daysBetween(m.lastVisit, activeDay)} days since last visit ·{" "}
                    {m.consent ? "Consent recorded" : "No contact consent"}
                  </small>
                </div>
                <button
                  className="subtle-button"
                  disabled={!rule?.enabled || !m.consent || m.contact === "None"}
                  onClick={() =>
                    setPreview(
                      rule?.template
                        .replace("{name}", m.name.split(" ")[0] ?? m.name)
                        .replace("{gym}", state.gymName) ?? "",
                    )
                  }
                >
                  Preview <ArrowUpRight size={13} />
                </button>
              </div>
            ))}
            {!absent.length && (
              <div className="empty-state">
                <CheckCircle2 size={32} />
                <h3>Everyone is on track</h3>
                <p>No active members match this absence threshold.</p>
              </div>
            )}
          </div>
        </Panel>

        <Panel
          title="Follow-up template & schedule"
          subtitle={`${threshold}-day rule · No external delivery connected`}
        >
          <form
            className="template-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const text = String(form.get("template") ?? "");
              const scheduleLabel =
                String(form.get("scheduleLabel") ?? "").trim() ||
                "Daily at 09:00 UTC (preview only)";
              if (isLive) {
                const res = await liveSaveAutomationRule(gym, {
                  thresholdDays: Number(threshold),
                  enabled: rule?.enabled ?? false,
                  template: text,
                  scheduleLabel,
                });
                if (res.ok) {
                  toast.success("Rule configuration saved to database.");
                  await refreshLive();
                } else {
                  toast.error(res.error ?? "Unable to save rule configuration.");
                }
                return;
              }
              if (
                await save({
                  ...state,
                  rules: state.rules.map((r) =>
                    String(r.days) === threshold
                      ? {
                          ...r,
                          template: text,
                          scheduleLabel,
                        }
                      : r,
                  ),
                })
              ) {
                toast.success("Rule configuration saved");
              }
            }}
          >
            <label>
              Schedule configuration (label)
              <input
                name="scheduleLabel"
                key={threshold + "-sched"}
                defaultValue={rule?.scheduleLabel ?? "Daily at 09:00 UTC (preview only)"}
                maxLength={80}
              />
            </label>
            <label>
              Message template
              <textarea
                name="template"
                key={threshold + rule?.template}
                defaultValue={rule?.template}
                required
                maxLength={500}
                rows={5}
              />
            </label>
            <p className="muted text-sm">
              Use {"{name}"} and {"{gym}"} to personalize previews.
            </p>
            <SaveButton>Save rule config</SaveButton>
          </form>

          <div className="integration-note">
            <Phone size={19} />
            <div>
              <strong>WhatsApp, SMS &amp; AI calling</strong>
              <p>Connect/setup required in a later phase.</p>
            </div>
          </div>
        </Panel>
      </div>

      <Panel
        title="Automation execution logs"
        subtitle="Preview runs, retry counts, and failure tracking. External delivery is NOT connected."
        className="mt-panel"
        action={
          <button
            type="button"
            className="subtle-button"
            onClick={async () => {
              const { run, state: next } = runAutomationPreview(
                state,
                gym,
                Number(threshold),
                activeDay,
              );
              if (isLive) {
                const res = await liveLogAutomationRun(gym, {
                  thresholdDays: run.thresholdDays,
                  status: run.status === "preview" ? "preview" : "skipped",
                  targetCount: run.targetCount,
                  ...(run.errorMessage ? { errorMessage: run.errorMessage } : {}),
                });
                if (res.ok) {
                  toast.success(
                    `Preview run logged (${run.thresholdDays}d · ${run.status} · ${run.targetCount} targets).`,
                  );
                  await refreshLive();
                } else {
                  toast.error(res.error ?? "Unable to log preview run.");
                }
                return;
              }
              if (await save(next)) {
                toast.success(
                  `Preview run logged (${run.thresholdDays}d · ${run.status} · ${run.targetCount} targets).`,
                );
              }
            }}
          >
            <Play size={13} /> Run preview now
          </button>
        }
      >
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>RULE</th>
                <th>TRIGGER</th>
                <th>STATUS</th>
                <th>TARGETS</th>
                <th>RETRIES</th>
                <th>EXECUTED</th>
              </tr>
            </thead>
            <tbody>
              {getAutomationRuns(state).map((run) => (
                <tr key={run.id}>
                  <td>{run.thresholdDays}-day absence</td>
                  <td>{run.triggerType}</td>
                  <td>
                    <StatusBadge value={run.status} />
                  </td>
                  <td>{run.targetCount}</td>
                  <td>{run.retryCount}</td>
                  <td>{prettyDate(run.executedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!getAutomationRuns(state).length && (
            <div className="empty-state">
              <p>No execution runs recorded yet. Click "Run preview now" to test a rule.</p>
            </div>
          )}
        </div>
      </Panel>

      <Dialog open={preview !== null} onOpenChange={() => setPreview(null)}>
        <DialogContent>
          <DialogTitle>Follow-up preview</DialogTitle>
          <DialogDescription>This is a preview, not a sent message.</DialogDescription>
          <div className="message-bubble">{preview}</div>
          <div className="notice">
            <ShieldCheck size={18} />
            <p>No message sent. Real messaging requires an integration and verified consent.</p>
          </div>
          <button className="primary-button" onClick={() => setPreview(null)}>
            Done
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ============================================================================
// TRAINERS & STAFF
// ============================================================================
export function Trainers() {
  const { gym, state, role, save, saving, isLive, activeDay, refreshLive } = useWorkspace();
  const auth = useAuth();
  const [addOpen, setAddOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");
  const [inviteRole, setInviteRole] = useState<"trainer" | "member">("trainer");

  const staff = getTrainers(state, gym, isLive);
  const performance = computeTrainerPerformance(state, gym, activeDay);
  const invitations = getInvitations(state);
  const editable = canManageTrainers(role);

  async function handleAddTrainer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const specialty = String(form.get("specialty") ?? "").trim();
    const schedule = String(form.get("schedule") ?? "").trim();
    if (!name) return;

    if (isLive) {
      const res = await liveAddTrainer(gym, { name, email, specialty, schedule });
      if (res.ok) {
        toast.success(`Trainer ${name} added to database.`);
        setAddOpen(false);
        await refreshLive();
      } else {
        toast.error(res.error ?? "Unable to add trainer.");
      }
      return;
    }

    const next = addTrainer(state, gym, { name, email, specialty, schedule });
    if (await save(next)) {
      toast.success(`Trainer ${name} added.`);
      setAddOpen(false);
    }
  }

  async function handleToggle(id: string) {
    const target = staff.find((s) => s.id === id);
    if (isLive && target) {
      const res = await liveToggleTrainerActive(gym, id, target.name, !target.isActive);
      if (res.ok) {
        toast.success("Trainer status updated in database.");
        await refreshLive();
      } else {
        toast.error(res.error ?? "Unable to update trainer.");
      }
      return;
    }
    const next = toggleTrainerActive(state, gym, id);
    if (await save(next)) {
      toast.success("Trainer status updated.");
    }
  }

  async function handleAssignMember(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const staffId = String(form.get("staffId") ?? "");
    const memberId = String(form.get("memberId") ?? "");
    const notes = String(form.get("notes") ?? "").trim();
    if (!staffId || !memberId) return;

    if (isLive) {
      const res = await liveAssignMemberToTrainer(gym, staffId, memberId, notes);
      if (res.ok) {
        toast.success("Member assigned to trainer.");
        setAssignOpen(false);
        await refreshLive();
      } else {
        toast.error(res.error ?? "Unable to assign member.");
      }
      return;
    }
    const next = assignMemberToTrainer(state, gym, staffId, memberId, notes);
    if (await save(next)) {
      toast.success("Member assigned to trainer.");
      setAssignOpen(false);
    }
  }

  async function handleInvite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    if (!email) return;

    if (isLive && auth.user) {
      const res = await liveCreateInvitation(gym, email, inviteRole, auth.user.id);
      if (res.ok && res.inviteUrl) {
        setInviteUrl(res.inviteUrl);
        toast.success("Secure invitation created.");
      } else {
        toast.error(res.error ?? "Unable to create invitation.");
      }
      return;
    }

    toast.info(
      "Demo mode: invitations require authenticated Supabase mode so token hashes are stored safely.",
    );
    setInviteUrl(`${window.location.origin}/auth?invite=DEMO_PREVIEW_TOKEN`);
  }

  return (
    <>
      <PageHeader
        title="Trainers"
        description="Manage trainers, coaching assignments, workload balance, and staff invitations."
      >
        {editable && (
          <>
            <button className="secondary-button" onClick={() => setInviteOpen(true)}>
              <UserPlus size={15} /> Invite staff / member
            </button>
            <button className="primary-button" onClick={() => setAddOpen(true)}>
              <Plus size={15} /> Add trainer
            </button>
          </>
        )}
      </PageHeader>

      <div className="summary-tabs">
        <span>
          <strong>{staff.filter((s) => s.isActive).length}</strong> Active trainers
        </span>
        <span>
          <strong>{state.gymName}</strong> Current workspace
        </span>
        <span className="sample-label">{isLive ? "Live staff" : "Fictional staff"}</span>
      </div>

      <div className="trainer-grid">
        {staff.map((s, i) => (
          <section className={`panel trainer-card ${!s.isActive ? "row-inactive" : ""}`} key={s.id}>
            <div className="trainer-top">
              <span className={`avatar large-avatar trainer-${i % 4}`}>{initials(s.name)}</span>
              <StatusBadge value={s.isActive ? "Active" : "Inactive"} />
            </div>
            <h2>{s.name}</h2>
            <p>{s.specialty}</p>
            <div className="trainer-facts">
              <span>
                <Users size={16} />
                {s.assignedMembers} assigned members
              </span>
              <span>
                <CalendarCheck size={16} />
                {s.schedule}
              </span>
              <span>
                <Mail size={16} />
                {s.email || `${s.name.toLowerCase().replace(/\s+/g, ".")}@example.com`}
              </span>
            </div>
            {editable && (
              <div className="trainer-actions">
                <button
                  className="subtle-button"
                  disabled={saving}
                  onClick={() => handleToggle(s.id)}
                >
                  {s.isActive ? "Deactivate" : "Reactivate"}
                </button>
              </div>
            )}
          </section>
        ))}
      </div>

      {invitations.length > 0 && (
        <Panel
          title="Pending invitations"
          subtitle="Token hashes are stored; raw links are shown only once."
        >
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>EMAIL</th>
                  <th>ROLE</th>
                  <th>STATUS</th>
                  <th>EXPIRES</th>
                </tr>
              </thead>
              <tbody>
                {invitations.map((inv) => (
                  <tr key={inv.id}>
                    <td>{inv.email}</td>
                    <td>{inv.role}</td>
                    <td>
                      <StatusBadge value={inv.status} />
                    </td>
                    <td>{prettyDate(inv.expiresAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogTitle>Add trainer</DialogTitle>
          <DialogDescription>Add a trainer profile to {state.gymName}.</DialogDescription>
          <form className="member-form" onSubmit={handleAddTrainer}>
            <label>
              Full name
              <input name="name" required maxLength={80} placeholder="e.g. Alex Rivera" />
            </label>
            <label>
              Email
              <input name="email" type="email" placeholder="alex@gym.com" />
            </label>
            <label>
              Specialty
              <input name="specialty" placeholder="Strength & conditioning" />
            </label>
            <label>
              Schedule
              <input name="schedule" placeholder="Mon–Fri · 9 AM–5 PM" />
            </label>
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setAddOpen(false)}>
                Cancel
              </button>
              <SaveButton>Add trainer</SaveButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={inviteOpen}
        onOpenChange={(open) => {
          setInviteOpen(open);
          if (!open) setInviteUrl("");
        }}
      >
        <DialogContent>
          <DialogTitle>Invite trainer or member</DialogTitle>
          <DialogDescription>
            Generates a one-time invitation link valid for 7 days. Only the SHA-256 hash is stored
            in PostgreSQL.
          </DialogDescription>
          <form className="member-form" onSubmit={handleInvite}>
            <label>
              Email address
              <input name="email" type="email" required placeholder="coach@gym.com" />
            </label>
            <label>
              Role
              <Choice
                value={inviteRole}
                onChange={(v) => setInviteRole(v as "trainer" | "member")}
                label="Invitation role"
                options={["trainer", "member"]}
              />
            </label>
            {inviteUrl && (
              <div className="invite-link-box">
                <code>{inviteUrl}</code>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Copy invite link"
                  onClick={() => {
                    navigator.clipboard?.writeText(inviteUrl);
                    toast.success("Link copied to clipboard.");
                  }}
                >
                  <Copy size={15} />
                </button>
              </div>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setInviteOpen(false)}
              >
                Close
              </button>
              <button type="submit" className="primary-button">
                Generate invite link
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Panel
        title="Trainer performance & workload"
        subtitle="Assigned member counts, schedules, and workload balance."
        className="mt-panel"
        action={
          editable && (
            <button className="subtle-button" onClick={() => setAssignOpen(true)}>
              <UserPlus size={13} /> Assign member
            </button>
          )
        }
      >
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>TRAINER</th>
                <th>SPECIALTY</th>
                <th>SCHEDULE</th>
                <th>ASSIGNED</th>
                <th>WORKLOAD</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {performance.map((p) => (
                <tr key={p.trainerId}>
                  <td>
                    <strong>{p.name}</strong>
                  </td>
                  <td>{p.specialty}</td>
                  <td>{p.schedule}</td>
                  <td>{p.assignedCount}</td>
                  <td>
                    <StatusBadge value={p.workloadLevel} />
                  </td>
                  <td>
                    <StatusBadge value={p.isActive ? "Active" : "Inactive"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {(state.trainerAssignments ?? []).filter((a) => !a.unassignedAt).length > 0 && (
        <Panel
          title="Active trainer-member assignments"
          subtitle="Track current coaching assignments and unassign when programs conclude."
          className="mt-panel"
        >
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>TRAINER</th>
                  <th>MEMBER</th>
                  <th>NOTES</th>
                  <th>ASSIGNED</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(state.trainerAssignments ?? [])
                  .filter((a) => !a.unassignedAt)
                  .map((a) => {
                    const tr = staff.find((s) => s.id === a.staff_id);
                    const mb = state.members.find((m) => m.id === a.member_id);
                    return (
                      <tr key={a.id}>
                        <td>
                          <strong>{tr?.name ?? a.staff_id}</strong>
                        </td>
                        <td>{mb?.name ?? a.member_id}</td>
                        <td>{a.notes ?? "—"}</td>
                        <td>{prettyDate(a.assignedAt)}</td>
                        <td>
                          {editable && (
                            <button
                              type="button"
                              className="subtle-button"
                              disabled={saving}
                              onClick={async () => {
                                if (isLive) {
                                  const res = await liveUnassignMemberFromTrainer(gym, a.id);
                                  if (res.ok) {
                                    toast.success("Member unassigned.");
                                    await refreshLive();
                                  } else {
                                    toast.error(res.error ?? "Unable to unassign.");
                                  }
                                  return;
                                }
                                const next = unassignMemberFromTrainer(state, gym, a.id);
                                if (await save(next)) toast.success("Member unassigned.");
                              }}
                            >
                              Unassign
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent>
          <DialogTitle>Assign member to trainer</DialogTitle>
          <DialogDescription>Records assignment history in trainer_assignments.</DialogDescription>
          <form className="member-form" onSubmit={handleAssignMember}>
            <label>
              Trainer
              <select name="staffId" required className="native-select">
                {staff
                  .filter((s) => s.isActive)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.specialty})
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Member
              <select name="memberId" required className="native-select">
                {state.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.plan})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Notes (optional)
              <input name="notes" maxLength={160} placeholder="Training focus or goal" />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setAssignOpen(false)}
              >
                Cancel
              </button>
              <SaveButton>Assign member</SaveButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ============================================================================
// REPORTS (SMART BUSINESS REPORTS HUB)
// ============================================================================
export function Reports() {
  const { gym, state, activeDay, isLive } = useWorkspace();
  const insights = buildRetentionInsights(state.members, activeDay);
  const analytics = computeGymAnalytics(state, gym, activeDay);
  const plans = getPlans(state, gym, isLive);
  const totalMembers = state.members.length;
  const tz = state.timezone ?? "Asia/Kolkata";
  const currency = state.payments?.[0]?.currency ?? "INR";

  const smartReports: Array<{ id: SmartReportId; title: string; summary: string }> = [
    {
      id: "daily_summary",
      title: "Daily business summary",
      summary: `${analytics.activeMembers} active · ${analytics.dailyAttendance} check-ins today · ${formatCurrency(analytics.collectedRevenue, currency)} collected`,
    },
    {
      id: "monthly_financial",
      title: "Monthly financial summary",
      summary: `${formatCurrency(analytics.collectedRevenue30d, currency)} collected (30d) · ${formatCurrency(analytics.outstandingDues, currency)} outstanding`,
    },
    {
      id: "member_growth",
      title: "Member growth report",
      summary: `${analytics.newRegistrations30d} new registrations (30d) · ${analytics.totalMembers} total members`,
    },
    {
      id: "attendance",
      title: "Attendance report",
      summary: `${analytics.dailyAttendance} today · ${analytics.weeklyAttendance} (7d) · ${analytics.monthlyAttendance} (30d)`,
    },
    {
      id: "renewals",
      title: "Membership renewal report",
      summary: `${analytics.expiring7d} expiring ≤7d · ${analytics.expiredCount} expired · ${analytics.renewalsLogged} renewals logged`,
    },
    {
      id: "outstanding_dues",
      title: "Outstanding dues report",
      summary: `${analytics.overdueMembersCount} members with due, partial, or overdue status`,
    },
    {
      id: "trainer_activity",
      title: "Trainer activity report",
      summary: `${analytics.activeTrainers} active trainers · ${analytics.totalTrainerAssignments} assigned members`,
    },
    {
      id: "inventory_maintenance",
      title: "Inventory maintenance report",
      summary: "Equipment condition, maintenance schedules, and low-stock consumables",
    },
  ];

  return (
    <>
      <PageHeader
        title="Reports"
        description={`Timezone-aware (${tz}) operational analytics and exportable CSV summaries.`}
      >
        <button className="secondary-button no-print" onClick={() => window.print()}>
          <Printer size={15} /> Print summary
        </button>
      </PageHeader>

      <Panel
        title="Exportable business reports"
        subtitle="Download any of the 8 operational reports as CSV."
        className="mb-panel"
      >
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>REPORT</th>
                <th>SNAPSHOT</th>
                <th className="no-print">EXPORT</th>
              </tr>
            </thead>
            <tbody>
              {smartReports.map((rep) => (
                <tr key={rep.id}>
                  <td>
                    <strong>{rep.title}</strong>
                  </td>
                  <td>{rep.summary}</td>
                  <td className="no-print">
                    <button
                      type="button"
                      className="subtle-button"
                      onClick={() => {
                        const out = buildSmartReportCsv(rep.id, state, gym, activeDay, isLive);
                        downloadCsv(out.filename, out.csv);
                        toast.success(`Exported ${out.title}.`);
                      }}
                    >
                      <Download size={13} /> CSV
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="reports-grid">
        <Panel title="Membership health" subtitle="Current gym member records">
          <div className="report-big">
            {safePercent(insights.activeCount, totalMembers)}
            <span>%</span>
          </div>
          <p className="muted">of members have a valid active membership</p>
          {["Active", "Expiring soon", "Expired", "Upcoming", "Inactive"].map((s) => {
            const count = state.members.filter((m) => status(m, activeDay) === s).length;
            return (
              <div className="report-bar" key={s}>
                <span>{s}</span>
                <div>
                  <i style={{ width: `${safePercent(count, totalMembers)}%` }} />
                </div>
                <strong>{count}</strong>
              </div>
            );
          })}
        </Panel>

        <Panel title="Retention insights" subtitle="Absence & renewal risk snapshot">
          <div className="report-big">
            {insights.retentionHealthPct}
            <span>%</span>
          </div>
          <p className="muted">of active members visited within the last 7 days</p>
          <div className="report-bar">
            <span>At risk (7d+)</span>
            <div>
              <i
                style={{ width: `${safePercent(insights.atRisk7Count, insights.activeCount)}%` }}
              />
            </div>
            <strong>{insights.atRisk7Count}</strong>
          </div>
          <div className="report-bar">
            <span>High risk (15d+)</span>
            <div>
              <i
                style={{ width: `${safePercent(insights.atRisk15Count, insights.activeCount)}%` }}
              />
            </div>
            <strong>{insights.atRisk15Count}</strong>
          </div>
          <div className="report-bar">
            <span>Expiring ≤7d</span>
            <div>
              <i
                style={{
                  width: `${safePercent(insights.expiringSoonCount, insights.activeCount)}%`,
                }}
              />
            </div>
            <strong>{insights.expiringSoonCount}</strong>
          </div>
        </Panel>

        <Panel title="Plan distribution" subtitle="Members by their current plan">
          {plans.map((p) => {
            const count = state.members.filter((m) => m.plan === p.name).length;
            return (
              <div className="plan-report" key={p.id}>
                <span className="metric-icon">
                  <CreditCard size={17} />
                </span>
                <div>
                  <strong>{p.name}</strong>
                  <small>{count} members</small>
                </div>
                <span>{safePercent(count, totalMembers)}%</span>
              </div>
            );
          })}
        </Panel>

        <Panel title="Attendance & collections" subtitle={`${prettyDate(activeDay)} · ${tz}`}>
          <div className="report-big">{formatCurrency(analytics.collectedRevenue, currency)}</div>
          <p className="muted">
            Recorded collections · {analytics.dailyAttendance} unique check-ins today
          </p>
          <div className="report-bar">
            <span>Paid</span>
            <strong>{state.members.filter((m) => m.payment === "Paid").length}</strong>
          </div>
          <div className="report-bar">
            <span>Partial</span>
            <strong>{state.members.filter((m) => m.payment === "Partial").length}</strong>
          </div>
          <div className="report-bar">
            <span>Due / Overdue</span>
            <strong>
              {state.members.filter((m) => m.payment === "Due" || m.payment === "Overdue").length}
            </strong>
          </div>
        </Panel>
      </div>
    </>
  );
}

// ============================================================================
// ACTIVITY LOG
// ============================================================================
export function ActivityLog() {
  const { gym, state, isLive, activeDay } = useWorkspace();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const tz = state.timezone ?? "Asia/Kolkata";
  const filtered = state.activity.filter((a) => a.action.toLowerCase().includes(q.toLowerCase()));
  const paged = paginate(filtered, page, 12);

  return (
    <>
      <PageHeader
        title="Activity"
        description={
          isLive
            ? "Append-only audit trail protected by PostgreSQL triggers and RLS."
            : "Timestamped activity log for the current demo gym."
        }
      >
        <button
          className="secondary-button"
          disabled={!filtered.length}
          onClick={() => {
            downloadCsv(`gymcare-activity-${gym}-${activeDay}.csv`, activityToCsv(filtered));
            toast.success(`Exported ${filtered.length} activity records.`);
          }}
        >
          <Download size={15} /> Export CSV
        </button>
      </PageHeader>
      <Panel
        title="Workspace activity"
        subtitle={
          isLive
            ? "Audit logs cannot be updated or deleted by authenticated users."
            : "Demo log only; live mode uses tamper-resistant append-only audit_logs."
        }
      >
        <div className="filter-row">
          <div className="search-field">
            <Search size={17} />
            <input
              aria-label="Search activity"
              placeholder="Search workspace activity…"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>ACTION</th>
                <th>WORKSPACE</th>
                <th>DATE</th>
                <th>TIME ({tz})</th>
              </tr>
            </thead>
            <tbody>
              {paged.items.map((a) => (
                <tr key={a.id}>
                  <td>
                    <div className="log-action">
                      <CalendarCheck size={16} />
                      {a.action}
                    </div>
                  </td>
                  <td>{state.gymName}</td>
                  <td>{prettyDate(a.timestamp)}</td>
                  <td className="tabular">{time(a.timestamp, tz)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && (
            <div className="empty-state">No matching activity. Try a different search.</div>
          )}
        </div>
        <PaginationBar
          page={paged.page}
          totalPages={paged.totalPages}
          total={paged.total}
          onPage={setPage}
        />
      </Panel>
    </>
  );
}

// ============================================================================
// SETTINGS
// ============================================================================
const COMMON_TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export function Settings() {
  const { gym, state, save, role, isLive, refreshLive } = useWorkspace();
  const auth = useAuth();
  const editable = role === "owner" || role === "super_admin";

  const [registerOpen, setRegisterOpen] = useState(false);
  const [adminGyms, setAdminGyms] = useState<GymSummary[] | null>(null);
  const [bootstrapSecret, setBootstrapSecret] = useState("");

  async function handleRegisterGym(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const timezone = String(form.get("timezone") ?? "Asia/Kolkata").trim() || "Asia/Kolkata";
    if (!isValidTimezone(timezone)) {
      toast.error(`Invalid IANA timezone "${timezone}". Use e.g. Asia/Kolkata or UTC.`);
      return;
    }
    const res = await auth.registerGym({
      name: String(form.get("name") ?? ""),
      timezone,
      phone: String(form.get("phone") ?? ""),
      address: String(form.get("address") ?? ""),
    });
    if (res.ok) {
      toast.success("Gym registered with status PENDING. Awaiting Platform Super Admin approval.");
      setRegisterOpen(false);
    } else {
      toast.error(res.error ?? "Unable to register gym.");
    }
  }

  async function loadAdminGyms() {
    const list = await auth.listAllGyms();
    setAdminGyms(list);
  }

  async function handleApproveGym(gymId: string, status: GymStatus) {
    const res = await auth.updateGymStatus(gymId, status);
    if (res.ok) {
      toast.success(`Gym status updated to ${status}.`);
      await loadAdminGyms();
    } else {
      toast.error(res.error ?? "Could not update gym status.");
    }
  }

  async function handleBootstrap(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!bootstrapSecret.trim()) return;
    const res = await auth.bootstrapSuperAdmin(bootstrapSecret.trim());
    if (res.ok) {
      toast.success("First Platform Super Admin bootstrapped. Clear the DB secret immediately!");
      setBootstrapSecret("");
    } else {
      toast.error(res.error ?? "Bootstrap failed.");
    }
  }

  return (
    <>
      <PageHeader
        title="Settings"
        description="Gym profile, timezone, security status, gym approvals, and integrations."
      >
        {auth.session && (
          <button className="secondary-button" onClick={() => setRegisterOpen(true)}>
            <Building2 size={15} /> Register new gym
          </button>
        )}
      </PageHeader>

      <div className="settings-layout">
        <Panel title="Gym profile" subtitle="Update workspace identity and timezone.">
          <form
            key={`${gym}-${state.gymName}-${state.timezone ?? "Asia/Kolkata"}`}
            className="member-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const name = String(form.get("gymName") ?? "").trim();
              const timezone =
                String(form.get("timezone") ?? "Asia/Kolkata").trim() || "Asia/Kolkata";
              if (!name) return;
              if (!isValidTimezone(timezone)) {
                toast.error(`Invalid IANA timezone "${timezone}". Use e.g. Asia/Kolkata or UTC.`);
                return;
              }
              if (isLive) {
                const res = await liveUpdateGymProfile(gym, name, timezone);
                if (res.ok) {
                  toast.success("Gym profile saved to database.");
                  await refreshLive();
                } else {
                  toast.error(res.error ?? "Unable to update gym profile.");
                }
                return;
              }
              if (await save({ ...state, gymName: name, timezone })) {
                toast.success("Gym profile saved");
              }
            }}
          >
            <label>
              Gym name
              <input
                name="gymName"
                required
                maxLength={60}
                defaultValue={state.gymName}
                disabled={!editable}
              />
            </label>
            <label>
              Timezone (IANA, e.g. Asia/Kolkata, UTC, America/New_York)
              <input
                name="timezone"
                list="gymcare-timezones"
                defaultValue={state.timezone ?? "Asia/Kolkata"}
                maxLength={50}
                disabled={!editable}
              />
              <datalist id="gymcare-timezones">
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz} />
                ))}
              </datalist>
            </label>
            <label>
              Language
              <input value="English" readOnly />
            </label>
            {editable && <SaveButton />}
          </form>
        </Panel>

        <Panel title="Access & security" subtitle="Honest status of this environment.">
          <div className="settings-status">
            <ShieldCheck size={22} />
            <div>
              <strong>{isLive ? "Authenticated Supabase session" : "Demo sandbox active"}</strong>
              <p>
                {isLive
                  ? "Requests are scoped by your user_roles and enforced by PostgreSQL Row Level Security."
                  : "Demo role selection controls presentation only and is NOT production authentication."}
              </p>
            </div>
          </div>

          <div className="settings-status">
            <CheckCircle2 size={22} />
            <div>
              <strong>Append-only audit logs &amp; pending gym approval</strong>
              <p>
                Migration 0001 enforces immutable audit logs, member-scoped RLS, unique global
                super_admin index, and mandatory pending approval for newly registered gyms.
              </p>
            </div>
          </div>

          <div className="notice">
            <Smartphone size={20} />
            <p>
              Responsive web application / PWA-ready. Installable via browser metadata. Not a native
              iOS or Android app.
            </p>
          </div>
        </Panel>
      </div>

      {canApproveGyms(role) && isLive && (
        <Panel
          title="Platform Super Admin · Gym approvals"
          subtitle="Approve or suspend pending gym registrations."
          action={
            <button className="subtle-button" onClick={loadAdminGyms}>
              <RefreshCw size={13} /> Refresh list
            </button>
          }
        >
          {adminGyms === null ? (
            <div className="empty-state">
              <p>Click "Refresh list" to load all registered gyms.</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>GYM</th>
                    <th>STATUS</th>
                    <th>CREATED</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {adminGyms.map((g) => (
                    <tr key={g.id}>
                      <td>
                        <strong>{g.name}</strong>
                      </td>
                      <td>
                        <StatusBadge value={g.status} />
                      </td>
                      <td>{prettyDate(g.createdAt)}</td>
                      <td className="action-cell">
                        {g.status !== "approved" && (
                          <button
                            className="subtle-button"
                            onClick={() => handleApproveGym(g.id, "approved")}
                          >
                            Approve
                          </button>
                        )}
                        {g.status !== "suspended" && (
                          <button
                            className="subtle-button"
                            onClick={() => handleApproveGym(g.id, "suspended")}
                          >
                            Suspend
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {isLive && !auth.isSuperAdmin && (
        <Panel
          title="One-time first-admin bootstrap"
          subtitle="Only works once when zero Platform Super Admins exist and app.admin_bootstrap_secret is configured in Postgres."
        >
          <form
            className="member-form"
            style={{ padding: "8px 20px 22px" }}
            onSubmit={handleBootstrap}
          >
            <label>
              Server bootstrap secret
              <input
                type="password"
                value={bootstrapSecret}
                onChange={(e) => setBootstrapSecret(e.target.value)}
                placeholder="Configured in Postgres via ALTER DATABASE"
                autoComplete="off"
              />
            </label>
            <button type="submit" className="secondary-button" style={{ alignSelf: "flex-start" }}>
              Run one-time bootstrap
            </button>
          </form>
        </Panel>
      )}

      <Panel
        title="Future integrations"
        subtitle="Nothing external is connected. No messages, calls or charges are made."
      >
        <div className="integrations-grid">
          {[
            { name: "WhatsApp messaging", icon: Send },
            { name: "SMS notifications", icon: Mail },
            { name: "AI voice calling", icon: Phone },
            { name: "Payment processing", icon: CreditCard },
            { name: "NFC / RFID hardware", icon: Radio },
            { name: "Gym software sync", icon: Link2 },
          ].map((s) => (
            <div className="integration-card" key={s.name}>
              <s.icon size={21} />
              <strong>{s.name}</strong>
              <span>Coming in a later phase</span>
              <small>Connect/setup required</small>
            </div>
          ))}
        </div>
      </Panel>

      <Dialog open={registerOpen} onOpenChange={setRegisterOpen}>
        <DialogContent>
          <DialogTitle>Register a new gym</DialogTitle>
          <DialogDescription>
            Every newly registered gym starts as <strong>pending</strong> until approved by the
            Platform Super Admin.
          </DialogDescription>
          <form className="member-form" onSubmit={handleRegisterGym}>
            <label>
              Gym name
              <input name="name" required maxLength={80} placeholder="e.g. Ironworks Athletics" />
            </label>
            <div className="form-grid">
              <label>
                Timezone
                <input name="timezone" defaultValue="Asia/Kolkata" placeholder="Asia/Kolkata" />
              </label>
              <label>
                Phone (optional)
                <input name="phone" type="tel" />
              </label>
            </div>
            <label>
              Address (optional)
              <input name="address" maxLength={160} />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setRegisterOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="primary-button">
                Submit for approval
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
