import { useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  UserX,
  Users,
} from "lucide-react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { PageHeader, Panel, SaveButton, StatusBadge, useWorkspace } from "./workspace";
import { MemberQrCard, PaginationBar } from "./v5-widgets";
import {
  addDays,
  canManageMembers,
  deactivateMember,
  downloadCsv,
  formatCurrency,
  getMemberQrToken,
  getPayments,
  getPlans,
  initials,
  isMemberActive,
  membersToCsv,
  paginate,
  prettyDate,
  reactivateMember,
  status,
  time,
  type ContactChannel,
  type Member,
  type PaymentStatus,
} from "@/lib/gymcare";
import { liveSetMemberActive, liveUpsertMember } from "@/lib/live-data";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

export function Choice({
  value,
  onChange,
  label,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  options: string[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label}>
        <SelectValue>{value}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem value={o} key={o}>
            {o}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function MemberDialog({
  open,
  onOpenChange,
  member,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  member?: Member;
}) {
  const { gym, state, save, activeDay, isLive, refreshLive } = useWorkspace();
  const plans = getPlans(state, gym, isLive);
  const planOptions = plans.map((p) => p.name);
  const defaultPlan = member?.plan ?? planOptions[0] ?? "Essential";

  const [plan, setPlan] = useState(defaultPlan);
  const [contact, setContact] = useState<ContactChannel>(member?.contact ?? "Email");
  const [payment, setPayment] = useState<PaymentStatus>(member?.payment ?? "Due");
  const [error, setError] = useState("");

  const selectedPlanDuration = plans.find((p) => p.name === plan)?.durationDays ?? 30;
  const defaultEnd = member?.end ?? addDays(activeDay, selectedPlanDuration);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const start = String(form.get("start") ?? "");
    const end = String(form.get("end") ?? "");
    if (!name) {
      setError("Please enter the member's full name.");
      return;
    }
    if (!start || !end || end < start) {
      setError("End date must be on or after the start date.");
      return;
    }

    if (isLive) {
      const res = await liveUpsertMember(gym, {
        ...(member?.id ? { id: member.id } : {}),
        name,
        email: String(form.get("email") ?? "").trim(),
        phone: String(form.get("phone") ?? "").trim(),
        planName: plan,
        start,
        end,
        payment,
        contact,
        consent: form.get("consent") === "on",
        notes: String(form.get("notes") ?? "").trim(),
      });
      if (!res.ok) {
        setError(res.error ?? "Unable to save member.");
        return;
      }
      toast.success(member ? "Member updated in database." : "Member added to database.");
      await refreshLive();
      onOpenChange(false);
      return;
    }

    const nextMember: Member = {
      id: member?.id ?? `${gym}-${crypto.randomUUID().slice(0, 8)}`,
      gym_id: gym,
      name,
      email: String(form.get("email") ?? "").trim(),
      phone: String(form.get("phone") ?? "").trim(),
      plan,
      start,
      end,
      payment,
      contact,
      consent: form.get("consent") === "on",
      lastVisit: member?.lastVisit ?? start,
      isActive: member ? isMemberActive(member) : true,
      notes: String(form.get("notes") ?? "").trim(),
    };
    const timestamp = new Date().toISOString();
    const next = {
      ...state,
      members: member
        ? state.members.map((x) => (x.id === nextMember.id ? nextMember : x))
        : [nextMember, ...state.members],
      activity: [
        {
          id: crypto.randomUUID(),
          gym_id: gym,
          action: `${name} ${member ? "updated" : "added as a member"}`,
          timestamp,
          category: "member" as const,
        },
        ...state.activity,
      ],
    };
    if (await save(next)) {
      toast.success(member ? "Member updated" : "Fictional member added");
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="member-modal">
        <DialogTitle>{member ? "Edit member" : "Add a member"}</DialogTitle>
        <DialogDescription>
          {isLive
            ? `Record belongs to ${state.gymName}.`
            : "Fictional demo records only. Never enter real personal information into this public sandbox."}
        </DialogDescription>
        <form onSubmit={submit} className="member-form">
          <label>
            Full name
            <input
              name="name"
              required
              maxLength={80}
              defaultValue={member?.name}
              placeholder="e.g. Taylor Reed"
            />
          </label>
          <div className="form-grid">
            <label>
              Email address
              <input
                name="email"
                type="email"
                defaultValue={member?.email}
                placeholder="taylor@example.com"
              />
            </label>
            <label>
              Phone number
              <input
                name="phone"
                type="tel"
                defaultValue={member?.phone}
                placeholder={isLive ? "+91 98765 43210" : "Demo contact only"}
              />
            </label>
          </div>
          <div className="form-grid">
            <label>
              Membership plan
              <Choice
                value={plan}
                onChange={setPlan}
                label="Membership plan"
                options={Array.from(new Set([...planOptions, plan]))}
              />
            </label>
            <label>
              Payment status
              <Choice
                value={payment}
                onChange={(v) => setPayment(v as PaymentStatus)}
                label="Payment status"
                options={["Paid", "Partial", "Due", "Overdue"]}
              />
            </label>
            <label>
              Start date
              <input name="start" type="date" required defaultValue={member?.start ?? activeDay} />
            </label>
            <label>
              End date
              <input name="end" type="date" required defaultValue={defaultEnd} />
            </label>
          </div>
          <label>
            Contact preference
            <Choice
              value={contact}
              onChange={(v) => setContact(v as ContactChannel)}
              label="Contact preference"
              options={["Email", "WhatsApp", "None"]}
            />
          </label>
          <label>
            Internal notes (optional)
            <textarea
              name="notes"
              rows={2}
              maxLength={300}
              defaultValue={member?.notes ?? ""}
              placeholder="Fitness goals, injury notes, preferences…"
            />
          </label>
          <label className="checkbox-label">
            <input type="checkbox" name="consent" defaultChecked={member?.consent ?? false} />
            Consent recorded for the selected contact channel
          </label>
          <p className="muted text-sm">
            Consent is recorded for tracking only. No external email or WhatsApp messages are sent.
          </p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={() => onOpenChange(false)}>
              Cancel
            </button>
            <SaveButton>{member ? "Save member" : "Add member"}</SaveButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Members() {
  const { gym, state, role, save, saving, activeDay, isLive, refreshLive } = useWorkspace();
  const search = useSearch({ strict: false }) as { q?: string; status?: string };
  const navigate = useNavigate({ from: "/members" });

  const q = search.q ?? "";
  const filter = search.status ?? "All statuses";

  const [add, setAdd] = useState(false);
  const [detail, setDetail] = useState<Member | null>(null);
  const [edit, setEdit] = useState<Member | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState<Member | null>(null);
  const [page, setPage] = useState(1);

  const editable = canManageMembers(role);

  const filtered = state.members.filter(
    (m) =>
      (m.name + " " + m.email + " " + m.id).toLowerCase().includes(q.toLowerCase()) &&
      (filter === "All statuses" || status(m, activeDay) === filter),
  );
  const paged = paginate(filtered, page, 10);

  const current = detail ? (state.members.find((m) => m.id === detail.id) ?? null) : null;

  function handleExportCsv() {
    downloadCsv(`gymcare-members-${gym}-${activeDay}.csv`, membersToCsv(filtered, activeDay));
    toast.success(`Exported ${filtered.length} members to CSV.`);
  }

  async function handleDeactivate(member: Member) {
    if (isLive) {
      const res = await liveSetMemberActive(gym, member.id, member.name, false);
      if (res.ok) {
        toast.success(`${member.name} deactivated in database.`);
        setConfirmDeactivate(null);
        setDetail(null);
        await refreshLive();
      } else {
        toast.error(res.error ?? "Unable to deactivate member.");
      }
      return;
    }
    const next = deactivateMember(state, gym, member.id);
    if (await save(next)) {
      toast.success(`${member.name} has been deactivated safely.`);
      setConfirmDeactivate(null);
      setDetail(null);
    }
  }

  async function handleReactivate(member: Member) {
    if (isLive) {
      const res = await liveSetMemberActive(gym, member.id, member.name, true);
      if (res.ok) {
        toast.success(`${member.name} reactivated in database.`);
        await refreshLive();
      } else {
        toast.error(res.error ?? "Unable to reactivate member.");
      }
      return;
    }
    const next = reactivateMember(state, gym, member.id);
    if (await save(next)) {
      toast.success(`${member.name} has been reactivated.`);
    }
  }

  const currentAttendance = current
    ? state.attendance.filter((a) => a.member_id === current.id).slice(0, 5)
    : [];
  const currentPayments = current
    ? getPayments(state)
        .filter((p) => p.member_id === current.id)
        .slice(0, 5)
    : [];

  return (
    <>
      <PageHeader
        title="Members"
        description="Manage member profiles, membership status, contact consent, and QR passes."
      >
        <button className="secondary-button" onClick={handleExportCsv} disabled={!filtered.length}>
          <Download size={15} /> Export CSV
        </button>
        {editable && (
          <button className="primary-button" onClick={() => setAdd(true)}>
            <Plus size={16} /> Add member
          </button>
        )}
      </PageHeader>

      <div className="summary-tabs">
        <span>
          <strong>{state.members.length}</strong> Total
        </span>
        <span>
          <strong>{state.members.filter((m) => status(m, activeDay) === "Active").length}</strong>{" "}
          Active
        </span>
        <span>
          <strong>
            {state.members.filter((m) => status(m, activeDay) === "Expiring soon").length}
          </strong>{" "}
          Expiring soon
        </span>
        <span>
          <strong>{state.members.filter((m) => status(m, activeDay) === "Expired").length}</strong>{" "}
          Expired
        </span>
        <span>
          <strong>{state.members.filter((m) => !isMemberActive(m)).length}</strong> Inactive
        </span>
        <span className="sample-label">{isLive ? "Live records" : "Fictional records"}</span>
      </div>

      <Panel title="Member directory" subtitle="All records belong to the current gym.">
        <div className="filter-row">
          <div className="search-field">
            <Search size={17} />
            <input
              aria-label="Search members"
              placeholder="Search by name, email or member ID…"
              value={q}
              onChange={(e) => {
                setPage(1);
                navigate({
                  to: ".",
                  search: (prev) => {
                    const next = { ...prev };
                    if (e.target.value) next.q = e.target.value;
                    else delete next.q;
                    return next;
                  },
                });
              }}
            />
          </div>
          <div className="filter-select">
            <Choice
              value={filter}
              onChange={(v) => {
                setPage(1);
                navigate({
                  to: ".",
                  search: (prev) => {
                    const next = { ...prev };
                    if (v === "All statuses") delete next.status;
                    else next.status = v;
                    return next;
                  },
                });
              }}
              label="Filter membership status"
              options={[
                "All statuses",
                "Active",
                "Expiring soon",
                "Expired",
                "Upcoming",
                "Inactive",
              ]}
            />
          </div>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>MEMBER</th>
                <th>PLAN</th>
                <th>MEMBERSHIP</th>
                <th>PAYMENT</th>
                <th>CONTACT CONSENT</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {paged.items.map((m) => (
                <tr key={m.id} className={!isMemberActive(m) ? "row-inactive" : ""}>
                  <td>
                    <button className="person person-button" onClick={() => setDetail(m)}>
                      <span className="avatar">{initials(m.name)}</span>
                      <span>
                        <strong>{m.name}</strong>
                        <small>{m.email || m.id.toUpperCase()}</small>
                      </span>
                    </button>
                  </td>
                  <td>{m.plan}</td>
                  <td>
                    <StatusBadge value={status(m, activeDay)} />
                    <small className="block muted">Ends {prettyDate(m.end)}</small>
                  </td>
                  <td>
                    <StatusBadge value={m.payment} />
                  </td>
                  <td>
                    <span className={m.consent ? "consent-yes" : "muted"}>
                      {m.consent ? "Recorded" : "Not granted"}
                    </span>
                    <small className="block muted">{m.contact}</small>
                  </td>
                  <td>
                    <button
                      aria-label={`View ${m.name}`}
                      className="icon-button"
                      onClick={() => setDetail(m)}
                    >
                      <ArrowUpRight size={17} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!filtered.length && (
            <div className="empty-state">
              <Users size={32} />
              <h3>No members found</h3>
              <p>Try another name or clear your status filter.</p>
              <button
                className="secondary-button"
                onClick={() => {
                  setPage(1);
                  navigate({ to: ".", search: {} });
                }}
              >
                Clear filters
              </button>
            </div>
          )}
        </div>

        <PaginationBar
          page={paged.page}
          totalPages={paged.totalPages}
          total={paged.total}
          onPage={setPage}
        />
        <div className="table-bottom">
          Showing {paged.items.length} of {filtered.length} matching members{" "}
          <span>
            {isLive ? "Live data" : "Sample data"} · {state.gymName}
          </span>
        </div>
      </Panel>

      <MemberDialog key={add ? "new-open" : "new-closed"} open={add} onOpenChange={setAdd} />

      {edit && (
        <MemberDialog
          key={edit.id}
          member={edit}
          open={Boolean(edit)}
          onOpenChange={() => setEdit(null)}
        />
      )}

      <Dialog open={Boolean(detail)} onOpenChange={() => setDetail(null)}>
        <DialogContent className="member-modal">
          <DialogTitle>Member profile</DialogTitle>
          <DialogDescription>
            {isLive ? "Member" : "Fictional member"} in {state.gymName}
          </DialogDescription>
          {current && (
            <>
              <div className="detail-person">
                <span className="avatar large-avatar">{initials(current.name)}</span>
                <div>
                  <h2>{current.name}</h2>
                  <p>{current.id.toUpperCase()}</p>
                </div>
                <StatusBadge value={status(current, activeDay)} />
              </div>

              <dl className="detail-grid">
                <dt>Email</dt>
                <dd>{current.email || "Not provided"}</dd>
                <dt>Phone</dt>
                <dd>{current.phone || "Not provided"}</dd>
                <dt>Plan</dt>
                <dd>{current.plan}</dd>
                <dt>Dates</dt>
                <dd>
                  {prettyDate(current.start)} – {prettyDate(current.end)}
                </dd>
                <dt>Payment status</dt>
                <dd>{current.payment}</dd>
                <dt>Contact preference</dt>
                <dd>{current.contact}</dd>
                <dt>Consent</dt>
                <dd>{current.consent ? "Recorded" : "Not granted"}</dd>
                <dt>Last visit</dt>
                <dd>{prettyDate(current.lastVisit)}</dd>
                {current.notes && (
                  <>
                    <dt>Notes</dt>
                    <dd>{current.notes}</dd>
                  </>
                )}
              </dl>

              <MemberQrCard memberName={current.name} token={getMemberQrToken(current)} />

              <div className="profile-history-section">
                <h3>Recent check-ins ({currentAttendance.length})</h3>
                {currentAttendance.length === 0 ? (
                  <p className="muted text-sm">No recent check-ins recorded.</p>
                ) : (
                  <ul className="history-list">
                    {currentAttendance.map((a) => (
                      <li key={a.id}>
                        <span>{prettyDate(a.day)}</span>
                        <span className="muted">
                          {time(a.timestamp, state.timezone ?? "Asia/Kolkata")} · {a.method}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="profile-history-section">
                <h3>Recent payments ({currentPayments.length})</h3>
                {currentPayments.length === 0 ? (
                  <p className="muted text-sm">No payment receipts recorded for this member.</p>
                ) : (
                  <ul className="history-list">
                    {currentPayments.map((p) => (
                      <li key={p.id}>
                        <code>{p.receiptNumber}</code>
                        <span className="tabular">
                          {formatCurrency(p.amount, p.currency)} · {p.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {editable && (
                <div className="modal-actions">
                  {isMemberActive(current) ? (
                    <button
                      type="button"
                      className="secondary-button danger-button"
                      onClick={() => setConfirmDeactivate(current)}
                    >
                      <UserX size={15} /> Deactivate
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={saving}
                      onClick={() => handleReactivate(current)}
                    >
                      <RotateCcw size={15} /> Reactivate
                    </button>
                  )}
                  <button
                    className="primary-button"
                    onClick={() => {
                      setEdit(current);
                      setDetail(null);
                    }}
                  >
                    <Pencil size={15} /> Edit member
                  </button>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(confirmDeactivate)} onOpenChange={() => setConfirmDeactivate(null)}>
        <DialogContent>
          <DialogTitle>Deactivate member?</DialogTitle>
          <DialogDescription>
            This safely marks <strong>{confirmDeactivate?.name}</strong> as inactive so check-ins
            are blocked while preserving attendance and audit history. You can reactivate them any
            time.
          </DialogDescription>
          <div className="modal-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setConfirmDeactivate(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="primary-button danger-primary"
              disabled={saving}
              onClick={() => confirmDeactivate && handleDeactivate(confirmDeactivate)}
            >
              Confirm deactivation
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
