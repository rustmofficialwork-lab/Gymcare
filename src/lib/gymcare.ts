export const DEMO_DAY = "2026-12-24";

export type Role = "owner" | "trainer" | "member" | "super_admin";
export type GymId = string;
export type DemoGymId = "apex" | "forge";
export type GymStatus = "pending" | "approved" | "suspended";
export type PaymentStatus = "Paid" | "Partial" | "Due" | "Overdue";
export type PaymentMethod = "cash" | "bank_transfer" | "upi" | "card_manual" | "other";
export type ContactChannel = "Email" | "WhatsApp" | "None";
export type CheckInMethod = "Manual" | "QR simulation" | "QR verified";

export type Member = {
  id: string;
  gym_id: GymId;
  name: string;
  email: string;
  phone: string;
  plan: string;
  start: string;
  end: string;
  payment: PaymentStatus;
  contact: ContactChannel;
  consent: boolean;
  lastVisit: string;
  isActive?: boolean;
  notes?: string;
  qrToken?: string;
};

export type PaymentRecord = {
  id: string;
  gym_id: GymId;
  member_id: string;
  memberName?: string;
  amount: number;
  amountDue: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  receiptNumber: string;
  idempotencyKey: string;
  notes?: string;
  paidAt: string | null;
  createdAt: string;
};

export type NotificationItem = {
  id: string;
  gym_id: GymId;
  member_id?: string;
  type: "expiry" | "payment" | "absence" | "system";
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
};

export type AutomationRun = {
  id: string;
  gym_id: GymId;
  thresholdDays: number;
  triggerType: "manual_preview" | "scheduled" | "retry";
  status: "queued" | "preview" | "sent" | "failed" | "skipped";
  targetCount: number;
  retryCount: number;
  errorMessage?: string;
  executedAt: string;
};

export type Plan = {
  id: string;
  gym_id: GymId;
  name: string;
  price: number;
  durationDays: number;
  description: string;
  features: string[];
  isActive: boolean;
};

export type Trainer = {
  id: string;
  gym_id: GymId;
  name: string;
  email: string;
  specialty: string;
  schedule: string;
  assignedMembers: number;
  isActive: boolean;
};

export type Invitation = {
  id: string;
  gym_id: GymId;
  email: string;
  role: "trainer" | "member";
  status: "Pending" | "Accepted" | "Expired";
  expiresAt: string;
  createdAt: string;
};

export type Attendance = {
  id: string;
  gym_id: GymId;
  member_id: string;
  timestamp: string;
  day: string;
  method: CheckInMethod;
};

export type Activity = {
  id: string;
  gym_id: GymId;
  action: string;
  timestamp: string;
  category?: "member" | "membership" | "attendance" | "automation" | "staff" | "security";
};

export type Rule = {
  days: number;
  enabled: boolean;
  template: string;
  scheduleLabel?: string;
};

export type FollowupOutcome =
  "pending" | "contacted" | "renewed" | "returned" | "no_response" | "dismissed";

export type RetentionFollowup = {
  id: string;
  gym_id: GymId;
  member_id: string;
  memberName?: string;
  riskLevel: "high" | "medium" | "low";
  riskReasons: string[];
  suggestedAction: string;
  outcome: FollowupOutcome;
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

export type TrainerAssignment = {
  id: string;
  gym_id: GymId;
  staff_id: string;
  member_id: string;
  assignedAt: string;
  unassignedAt?: string | null;
  notes?: string;
};

export type EquipmentCondition =
  "excellent" | "good" | "fair" | "needs_maintenance" | "out_of_service";

export type InventoryItem = {
  id: string;
  gym_id: GymId;
  name: string;
  category: string;
  itemType: "equipment" | "consumable";
  condition: EquipmentCondition;
  quantity: number;
  minQuantity: number;
  purchaseDate?: string | null;
  lastMaintenanceDate?: string | null;
  nextMaintenanceDate?: string | null;
  notes?: string;
};

export type InventoryMovement = {
  id: string;
  gym_id: GymId;
  item_id: string;
  itemName?: string;
  movementType: "restock" | "consume" | "maintenance" | "adjustment";
  quantityDelta: number;
  notes?: string;
  createdAt: string;
};

export type Workspace = {
  gymName: string;
  timezone?: string;
  members: Member[];
  plans?: Plan[];
  payments?: PaymentRecord[];
  notifications?: NotificationItem[];
  automationRuns?: AutomationRun[];
  retentionFollowups?: RetentionFollowup[];
  trainerAssignments?: TrainerAssignment[];
  inventory?: InventoryItem[];
  inventoryMovements?: InventoryMovement[];
  trainers?: Trainer[];
  invitations?: Invitation[];
  attendance: Attendance[];
  activity: Activity[];
  rules: Rule[];
};

export const gyms: Record<DemoGymId, string> = {
  apex: "Apex Fitness",
  forge: "Forge Studio",
};

export const roleLabel: Record<Role, string> = {
  owner: "Gym owner",
  trainer: "Trainer / Staff",
  member: "Member",
  super_admin: "Platform super admin",
};

export const DEFAULT_PLANS = (gym: GymId): Plan[] => [
  {
    id: `${gym}-plan-essential`,
    gym_id: gym,
    name: "Essential",
    price: 1499,
    durationDays: 30,
    description: "Core gym floor access for everyday training.",
    features: ["Gym floor access", "QR & desk check-in", "Monthly billing cycle"],
    isActive: true,
  },
  {
    id: `${gym}-plan-performance`,
    gym_id: gym,
    name: "Performance",
    price: 2999,
    durationDays: 30,
    description: "Guided group sessions and progress tracking.",
    features: ["Everything in Essential", "Group fitness classes", "Monthly body assessment"],
    isActive: true,
  },
  {
    id: `${gym}-plan-elite`,
    gym_id: gym,
    name: "Elite",
    price: 4999,
    durationDays: 30,
    description: "Dedicated personal coaching and priority access.",
    features: ["Everything in Performance", "Personal training sessions", "Priority class booking"],
    isActive: true,
  },
];

export const DEFAULT_TRAINERS = (gym: GymId): Trainer[] =>
  gym === "apex"
    ? [
        {
          id: `${gym}-tr-1`,
          gym_id: gym,
          name: "Marcus Thompson",
          email: "marcus.thompson@example.com",
          specialty: "Strength & conditioning",
          schedule: "Mon–Fri · 7 AM–3 PM",
          assignedMembers: 12,
          isActive: true,
        },
        {
          id: `${gym}-tr-2`,
          gym_id: gym,
          name: "Sarah Mitchell",
          email: "sarah.mitchell@example.com",
          specialty: "Functional fitness",
          schedule: "Tue–Sat · 9 AM–5 PM",
          assignedMembers: 8,
          isActive: true,
        },
        {
          id: `${gym}-tr-3`,
          gym_id: gym,
          name: "David Chen",
          email: "david.chen@example.com",
          specialty: "Personal training",
          schedule: "Mon–Fri · 12 PM–8 PM",
          assignedMembers: 10,
          isActive: true,
        },
        {
          id: `${gym}-tr-4`,
          gym_id: gym,
          name: "Emily Parker",
          email: "emily.parker@example.com",
          specialty: "Yoga & mobility",
          schedule: "Mon, Wed, Fri · 8 AM–2 PM",
          assignedMembers: 6,
          isActive: true,
        },
      ]
    : [
        {
          id: `${gym}-tr-1`,
          gym_id: gym,
          name: "Chris Mason",
          email: "chris.mason@example.com",
          specialty: "Strength training",
          schedule: "Mon–Fri · 8 AM–4 PM",
          assignedMembers: 5,
          isActive: true,
        },
        {
          id: `${gym}-tr-2`,
          gym_id: gym,
          name: "Avery Lane",
          email: "avery.lane@example.com",
          specialty: "Mobility",
          schedule: "Tue–Sat · 9 AM–3 PM",
          assignedMembers: 3,
          isActive: true,
        },
      ];

// ---------------------------------------------------------------------------
// Date & Formatting Utilities
// ---------------------------------------------------------------------------
export function todayIsoUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  const base = Date.parse(dateStr + "T12:00:00Z");
  return new Date(base + days * 86400000).toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.max(
    0,
    Math.floor((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000),
  );
}

export function safePercent(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.round((part / total) * 100);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .map((x) => x[0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function prettyDate(date: string): string {
  if (!date) return "—";
  const parsed = new Date(date.length === 10 ? date + "T12:00:00Z" : date);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatCurrency(amount: number, currency = "INR"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const code = (currency || "INR").toUpperCase();
  if (code === "INR") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: Number.isInteger(safe) ? 0 : 2,
    }).format(safe);
  }
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${code} ${safe.toFixed(2)}`;
  }
}

export function isValidTimezone(tz: string): boolean {
  if (!tz || !tz.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

export function time(date: string, timezone = "UTC"): string {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "—";
  const tz = isValidTimezone(timezone) ? timezone.trim() : "UTC";
  return parsed.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: tz,
  });
}

export function escapeCsvCell(val: string | number | null | undefined): string {
  const raw = String(val ?? "");
  // Prevent spreadsheet formula injection (CSV Injection / OWASP)
  const isPureNumber = typeof val === "number" || /^-?\d+(\.\d+)?$/.test(raw.trim());
  const safe = !isPureNumber && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Role & Route Authorization Helpers (UI-layer; server RLS is source of truth)
// ---------------------------------------------------------------------------
export function canManageMembers(role: Role): boolean {
  return role === "owner" || role === "super_admin";
}

export function canManagePlans(role: Role): boolean {
  return role === "owner" || role === "super_admin";
}

export function canManageTrainers(role: Role): boolean {
  return role === "owner" || role === "super_admin";
}

export function canManageAutomations(role: Role): boolean {
  return role === "owner" || role === "super_admin";
}

export function canApproveGyms(role: Role): boolean {
  return role === "super_admin";
}

export function canAccessRoute(role: Role, pathname: string): boolean {
  if (role === "super_admin" || role === "owner") return true;
  if (role === "trainer") {
    return !["/memberships", "/automations", "/settings"].includes(pathname);
  }
  return ["/", "/attendance", "/settings"].includes(pathname);
}

// ---------------------------------------------------------------------------
// Membership Status & Attendance Eligibility Rules
// ---------------------------------------------------------------------------
export function isMemberActive(m: Member): boolean {
  return m.isActive !== false;
}

export function status(m: Member, day = DEMO_DAY): string {
  if (!isMemberActive(m)) return "Inactive";
  if (m.start > day) return "Upcoming";
  if (m.end < day) return "Expired";
  if (daysBetween(day, m.end) <= 7) return "Expiring soon";
  return "Active";
}

export function eligible(m: Member, day = DEMO_DAY): boolean {
  return isMemberActive(m) && m.start <= day && m.end >= day;
}

export function planPrice(state: Workspace, planName: string): number {
  const plans = getPlans(state, state.members[0]?.gym_id ?? "apex");
  const found = plans.find((p) => p.name === planName);
  if (found) return found.price;
  if (planName === "Elite") return 99;
  if (planName === "Performance") return 69;
  return 39;
}

export function getPlans(state: Workspace, gym: GymId, isLive = false): Plan[] {
  if (isLive) return state.plans ?? [];
  return state.plans && state.plans.length > 0 ? state.plans : DEFAULT_PLANS(gym);
}

export function getTrainers(state: Workspace, gym: GymId, isLive = false): Trainer[] {
  if (isLive) return state.trainers ?? [];
  return state.trainers && state.trainers.length > 0 ? state.trainers : DEFAULT_TRAINERS(gym);
}

export function getInvitations(state: Workspace): Invitation[] {
  return state.invitations ?? [];
}

export function checkIn(
  state: Workspace,
  gym: GymId,
  memberId: string,
  method: Attendance["method"],
  timestamp: string,
  day = DEMO_DAY,
): { ok: boolean; message: string; state: Workspace } {
  const member = state.members.find((m) => m.id === memberId && m.gym_id === gym);
  if (!member) {
    return { ok: false, message: "Member not found in this gym.", state };
  }
  if (!isMemberActive(member)) {
    return { ok: false, message: "Check-in declined. This member profile is deactivated.", state };
  }
  if (!eligible(member, day)) {
    return { ok: false, message: "Check-in declined. This membership is not active.", state };
  }
  if (state.attendance.some((a) => a.gym_id === gym && a.member_id === memberId && a.day === day)) {
    return {
      ok: false,
      message: "Already checked in today. A duplicate was not recorded.",
      state,
    };
  }
  const record: Attendance = {
    id: `att-${timestamp}-${memberId}`,
    gym_id: gym,
    member_id: memberId,
    timestamp,
    day,
    method,
  };
  return {
    ok: true,
    message: `${member.name} is checked in. Have a great workout!`,
    state: {
      ...state,
      members: state.members.map((m) => (m.id === memberId ? { ...m, lastVisit: day } : m)),
      attendance: [record, ...state.attendance],
      activity: [
        {
          id: record.id,
          gym_id: gym,
          action: `${member.name} checked in · ${method}`,
          timestamp,
          category: "attendance",
        },
        ...state.activity,
      ],
    },
  };
}

// ---------------------------------------------------------------------------
// Member & Membership Operations (Pure State Transforms)
// ---------------------------------------------------------------------------
export function deactivateMember(
  state: Workspace,
  gym: GymId,
  memberId: string,
  timestamp = new Date().toISOString(),
): Workspace {
  const target = state.members.find((m) => m.id === memberId && m.gym_id === gym);
  if (!target) return state;
  return {
    ...state,
    members: state.members.map((m) =>
      m.id === memberId && m.gym_id === gym ? { ...m, isActive: false } : m,
    ),
    activity: [
      {
        id: crypto.randomUUID(),
        gym_id: gym,
        action: `${target.name} deactivated`,
        timestamp,
        category: "member",
      },
      ...state.activity,
    ],
  };
}

export function reactivateMember(
  state: Workspace,
  gym: GymId,
  memberId: string,
  timestamp = new Date().toISOString(),
): Workspace {
  const target = state.members.find((m) => m.id === memberId && m.gym_id === gym);
  if (!target) return state;
  return {
    ...state,
    members: state.members.map((m) =>
      m.id === memberId && m.gym_id === gym ? { ...m, isActive: true } : m,
    ),
    activity: [
      {
        id: crypto.randomUUID(),
        gym_id: gym,
        action: `${target.name} reactivated`,
        timestamp,
        category: "member",
      },
      ...state.activity,
    ],
  };
}

export function renewMembership(
  state: Workspace,
  gym: GymId,
  memberId: string,
  options: { planName?: string; durationDays?: number; day?: string; timestamp?: string } = {},
): Workspace {
  const target = state.members.find((m) => m.id === memberId && m.gym_id === gym);
  if (!target) return state;
  const day = options.day ?? DEMO_DAY;
  const duration = Math.max(1, options.durationDays ?? 30);
  const nextPlan = options.planName ?? target.plan;
  const base = target.end > day ? target.end : day;
  const nextEnd = addDays(base, duration);
  const timestamp = options.timestamp ?? new Date().toISOString();
  return {
    ...state,
    members: state.members.map((m) =>
      m.id === memberId && m.gym_id === gym
        ? {
            ...m,
            isActive: true,
            plan: nextPlan,
            start: m.start > day ? day : m.start,
            end: nextEnd,
            payment: "Due",
          }
        : m,
    ),
    activity: [
      {
        id: crypto.randomUUID(),
        gym_id: gym,
        action: `${target.name} renewed (${nextPlan}, +${duration} days) · sample payment due`,
        timestamp,
        category: "membership",
      },
      ...state.activity,
    ],
  };
}

export function setMemberPaymentStatus(
  state: Workspace,
  gym: GymId,
  memberId: string,
  payment: PaymentStatus,
  timestamp = new Date().toISOString(),
): Workspace {
  const target = state.members.find((m) => m.id === memberId && m.gym_id === gym);
  if (!target) return state;
  return {
    ...state,
    members: state.members.map((m) =>
      m.id === memberId && m.gym_id === gym ? { ...m, payment } : m,
    ),
    activity: [
      {
        id: crypto.randomUUID(),
        gym_id: gym,
        action: `${target.name} sample payment marked ${payment}`,
        timestamp,
        category: "membership",
      },
      ...state.activity,
    ],
  };
}

export function addPlan(
  state: Workspace,
  gym: GymId,
  planInput: {
    name: string;
    price: number;
    durationDays: number;
    description: string;
    features: string[];
  },
  timestamp = new Date().toISOString(),
): Workspace {
  const currentPlans = getPlans(state, gym);
  const newPlan: Plan = {
    id: `${gym}-plan-${crypto.randomUUID().slice(0, 8)}`,
    gym_id: gym,
    name: planInput.name.trim(),
    price: Math.max(0, planInput.price),
    durationDays: Math.max(1, planInput.durationDays),
    description: planInput.description.trim(),
    features: planInput.features.map((f) => f.trim()).filter(Boolean),
    isActive: true,
  };
  return {
    ...state,
    plans: [...currentPlans, newPlan],
    activity: [
      {
        id: crypto.randomUUID(),
        gym_id: gym,
        action: `Membership plan "${newPlan.name}" created ($${newPlan.price}/${newPlan.durationDays}d)`,
        timestamp,
        category: "membership",
      },
      ...state.activity,
    ],
  };
}

export function togglePlanActive(
  state: Workspace,
  gym: GymId,
  planId: string,
  timestamp = new Date().toISOString(),
): Workspace {
  const currentPlans = getPlans(state, gym);
  const target = currentPlans.find((p) => p.id === planId && p.gym_id === gym);
  if (!target) return state;
  const nextActive = !target.isActive;
  return {
    ...state,
    plans: currentPlans.map((p) => (p.id === planId ? { ...p, isActive: nextActive } : p)),
    activity: [
      {
        id: crypto.randomUUID(),
        gym_id: gym,
        action: `Membership plan "${target.name}" ${nextActive ? "activated" : "archived"}`,
        timestamp,
        category: "membership",
      },
      ...state.activity,
    ],
  };
}

export function addTrainer(
  state: Workspace,
  gym: GymId,
  input: { name: string; email: string; specialty: string; schedule: string },
  timestamp = new Date().toISOString(),
): Workspace {
  const current = getTrainers(state, gym);
  const trainer: Trainer = {
    id: `${gym}-tr-${crypto.randomUUID().slice(0, 8)}`,
    gym_id: gym,
    name: input.name.trim(),
    email: input.email.trim(),
    specialty: input.specialty.trim() || "General fitness",
    schedule: input.schedule.trim() || "Flexible",
    assignedMembers: 0,
    isActive: true,
  };
  return {
    ...state,
    trainers: [...current, trainer],
    activity: [
      {
        id: crypto.randomUUID(),
        gym_id: gym,
        action: `Trainer ${trainer.name} added to roster`,
        timestamp,
        category: "staff",
      },
      ...state.activity,
    ],
  };
}

export function toggleTrainerActive(
  state: Workspace,
  gym: GymId,
  trainerId: string,
  timestamp = new Date().toISOString(),
): Workspace {
  const current = getTrainers(state, gym);
  const target = current.find((t) => t.id === trainerId && t.gym_id === gym);
  if (!target) return state;
  const nextActive = !target.isActive;
  return {
    ...state,
    trainers: current.map((t) => (t.id === trainerId ? { ...t, isActive: nextActive } : t)),
    activity: [
      {
        id: crypto.randomUUID(),
        gym_id: gym,
        action: `Trainer ${target.name} ${nextActive ? "reactivated" : "deactivated"}`,
        timestamp,
        category: "staff",
      },
      ...state.activity,
    ],
  };
}

// ---------------------------------------------------------------------------
// Reports & Retention Insights (Zero-Division Safe)
// ---------------------------------------------------------------------------
export function buildRetentionInsights(members: Member[], day = DEMO_DAY) {
  const active = members.filter((m) => eligible(m, day));
  const atRisk7 = active.filter((m) => daysBetween(m.lastVisit, day) >= 7);
  const atRisk15 = active.filter((m) => daysBetween(m.lastVisit, day) >= 15);
  const expiring7 = active.filter((m) => daysBetween(day, m.end) <= 7);
  const consentedAtRisk = atRisk7.filter((m) => m.consent && m.contact !== "None");
  return {
    totalMembers: members.length,
    activeCount: active.length,
    inactiveProfileCount: members.filter((m) => !isMemberActive(m)).length,
    atRisk7Count: atRisk7.length,
    atRisk15Count: atRisk15.length,
    expiringSoonCount: expiring7.length,
    consentedAtRiskCount: consentedAtRisk.length,
    retentionHealthPct: safePercent(active.length - atRisk7.length, active.length),
  };
}

export function membersToCsv(members: Member[], day = DEMO_DAY): string {
  const header = [
    "ID",
    "Name",
    "Email",
    "Phone",
    "Plan",
    "Status",
    "Start",
    "End",
    "Payment",
    "Contact",
    "Consent",
    "Last Visit",
  ].join(",");
  const rows = members.map((m) =>
    [
      m.id,
      m.name,
      m.email,
      m.phone,
      m.plan,
      status(m, day),
      m.start,
      m.end,
      m.payment,
      m.contact,
      m.consent ? "Yes" : "No",
      m.lastVisit,
    ]
      .map((cell) => escapeCsvCell(cell))
      .join(","),
  );
  return [header, ...rows].join("\n");
}

// ---------------------------------------------------------------------------
// Secure Invitation Token Utility (Browser & Node compatible via SubtleCrypto)
// ---------------------------------------------------------------------------
export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateInviteToken(): string {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// ---------------------------------------------------------------------------
// Fictional Demo Seed Data
// ---------------------------------------------------------------------------
export function seed(gym: DemoGymId): Workspace {
  const names =
    gym === "apex"
      ? [
          "Alex Morgan",
          "Olivia Bennett",
          "James Wilson",
          "Sophia Chen",
          "Liam Anderson",
          "Emma Davis",
          "Noah Martinez",
          "Isabella Taylor",
          "Ethan Brooks",
          "Mia Johnson",
          "Lucas Harris",
          "Amelia Clark",
          "Mason Lewis",
          "Charlotte Lee",
          "Henry Walker",
          "Ava Robinson",
          "Daniel Scott",
          "Grace Mitchell",
          "Leo Turner",
          "Ella Young",
          "Jack Carter",
          "Zoe Adams",
          "Oscar Reed",
          "Lily Parker",
        ]
      : [
          "Ryan Cole",
          "Nora Ellis",
          "Sam Rivers",
          "Eva Hayes",
          "Adam Blake",
          "Lucy Stone",
          "Max Wells",
          "Aria Fox",
        ];

  const members: Member[] = names.map((name, i) => ({
    id: `${gym}-${String(i + 1).padStart(3, "0")}`,
    gym_id: gym,
    name,
    email: `${name.toLowerCase().replace(" ", ".")}@example.com`,
    phone: "+1 202 555 " + String(100 + i).padStart(4, "0"),
    plan: i % 3 === 0 ? "Elite" : i % 3 === 1 ? "Essential" : "Performance",
    start: "2026-11-24",
    end: i % 7 === 4 ? "2026-12-19" : i % 6 === 3 ? "2026-12-28" : "2027-01-24",
    payment: i % 5 === 2 ? "Due" : "Paid",
    contact: i % 4 === 0 ? "None" : "Email",
    consent: i % 4 !== 0,
    lastVisit:
      i < 8 ? "2026-12-24" : i % 3 === 0 ? "2026-12-08" : i % 3 === 1 ? "2026-12-17" : "2026-12-21",
    isActive: true,
  }));

  const attendance: Attendance[] = members
    .filter((m, i) => i < 8 && eligible(m))
    .map((m, i) => ({
      id: `seed-${m.id}`,
      gym_id: gym,
      member_id: m.id,
      timestamp: `2026-12-24T${String(8 + Math.floor(i / 3)).padStart(2, "0")}:${String(10 + i * 5).padStart(2, "0")}:00Z`,
      day: DEMO_DAY,
      method: "Manual",
    }));

  return {
    gymName: gyms[gym],
    timezone: "Asia/Kolkata",
    members,
    plans: DEFAULT_PLANS(gym),
    trainers: DEFAULT_TRAINERS(gym),
    invitations: [],
    attendance,
    activity: attendance.map((a) => ({
      id: a.id,
      gym_id: gym,
      action: `${members.find((m) => m.id === a.member_id)?.name ?? "Member"} checked in`,
      timestamp: a.timestamp,
      category: "attendance",
    })),
    rules: [3, 5, 7, 15].map((days) => ({
      days,
      enabled: days === 7,
      template: "Hi {name}, we missed you at {gym}! Ready for your next workout?",
      scheduleLabel: "Daily at 09:00 IST (preview only)",
    })),
  };
}

// ---------------------------------------------------------------------------
// v5 Helpers: QR Identifiers, Idempotent Payments, Notifications, Pagination
// ---------------------------------------------------------------------------
export function generateMemberQrToken(gymId: GymId, memberId: string): string {
  const clean = `${gymId}-${memberId}`.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return `GC-${clean.slice(0, 14)}`;
}

export function getMemberQrToken(m: Member): string {
  return m.qrToken ?? generateMemberQrToken(m.gym_id, m.id);
}

export function verifyQrCheckIn(
  state: Workspace,
  gym: GymId,
  qrToken: string,
  timestamp = new Date().toISOString(),
  day = DEMO_DAY,
): { ok: boolean; message: string; state: Workspace } {
  const normalized = qrToken.trim().toUpperCase();
  if (!normalized) {
    return { ok: false, message: "QR identifier is required.", state };
  }
  const member = state.members.find(
    (m) => m.gym_id === gym && getMemberQrToken(m).toUpperCase() === normalized,
  );
  if (!member) {
    return { ok: false, message: "Invalid QR code for this gym.", state };
  }
  return checkIn(state, gym, member.id, "QR verified", timestamp, day);
}

export function getPayments(state: Workspace): PaymentRecord[] {
  return state.payments ?? [];
}

export function getNotifications(state: Workspace, gym: GymId, day = DEMO_DAY): NotificationItem[] {
  if (state.notifications && state.notifications.length > 0) return state.notifications;
  return buildInAppNotifications(state, gym, day);
}

export function getAutomationRuns(state: Workspace): AutomationRun[] {
  return state.automationRuns ?? [];
}

export function generateReceiptNumber(day = todayIsoUtc()): string {
  const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
  return `RCP-${day.replace(/-/g, "")}-${suffix}`;
}

export function recordPayment(
  state: Workspace,
  gym: GymId,
  input: {
    memberId: string;
    amount: number;
    amountDue?: number;
    method: PaymentMethod;
    status: PaymentStatus;
    idempotencyKey?: string;
    notes?: string;
    currency?: string;
    timestamp?: string;
  },
): { ok: boolean; duplicate: boolean; message: string; payment?: PaymentRecord; state: Workspace } {
  const target = state.members.find((m) => m.id === input.memberId && m.gym_id === gym);
  if (!target) {
    return { ok: false, duplicate: false, message: "Member not found in this gym.", state };
  }
  if (input.amount < 0 || (input.amountDue ?? 0) < 0) {
    return { ok: false, duplicate: false, message: "Payment amounts cannot be negative.", state };
  }
  const key = input.idempotencyKey?.trim() || `${gym}-${input.memberId}-${Date.now()}`;
  const existing = getPayments(state).find((p) => p.gym_id === gym && p.idempotencyKey === key);
  if (existing) {
    return {
      ok: true,
      duplicate: true,
      message: `Duplicate payment prevented. Existing receipt: ${existing.receiptNumber}.`,
      payment: existing,
      state,
    };
  }
  const timestamp = input.timestamp ?? new Date().toISOString();
  const currency = input.currency ?? "INR";
  const payment: PaymentRecord = {
    id: `pay-${crypto.randomUUID().slice(0, 8)}`,
    gym_id: gym,
    member_id: target.id,
    memberName: target.name,
    amount: Math.max(0, input.amount),
    amountDue: Math.max(0, input.amountDue ?? 0),
    currency,
    method: input.method,
    status: input.status,
    receiptNumber: generateReceiptNumber(timestamp.slice(0, 10)),
    idempotencyKey: key,
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    paidAt: input.status === "Paid" || input.status === "Partial" ? timestamp : null,
    createdAt: timestamp,
  };
  const formattedAmt = formatCurrency(payment.amount, payment.currency);
  return {
    ok: true,
    duplicate: false,
    message: `Payment ${payment.receiptNumber} recorded (${formattedAmt} · ${payment.status}).`,
    payment,
    state: {
      ...state,
      members: state.members.map((m) =>
        m.id === target.id && m.gym_id === gym ? { ...m, payment: input.status } : m,
      ),
      payments: [payment, ...getPayments(state)],
      activity: [
        {
          id: crypto.randomUUID(),
          gym_id: gym,
          action: `Payment ${payment.receiptNumber} recorded for ${target.name} (${formattedAmt} · ${payment.status})`,
          timestamp,
          category: "membership",
        },
        ...state.activity,
      ],
    },
  };
}

export function markNotificationRead(
  state: Workspace,
  gym: GymId,
  notificationId: string,
  day = DEMO_DAY,
): Workspace {
  const current = getNotifications(state, gym, day);
  return {
    ...state,
    notifications: current.map((n) => (n.id === notificationId ? { ...n, read: true } : n)),
  };
}

export function buildInAppNotifications(
  state: Workspace,
  gym: GymId,
  day = DEMO_DAY,
): NotificationItem[] {
  const items: NotificationItem[] = [];
  const timestamp = `${day}T09:00:00Z`;
  const expiring = state.members.filter((m) => status(m, day) === "Expiring soon");
  if (expiring.length > 0) {
    items.push({
      id: `notif-exp-${gym}-${day}`,
      gym_id: gym,
      type: "expiry",
      title: `${expiring.length} membership${expiring.length === 1 ? "" : "s"} expiring soon`,
      message: `Review ${expiring
        .slice(0, 3)
        .map((m) => m.name)
        .join(", ")}${expiring.length > 3 ? " and others" : ""}.`,
      read: false,
      createdAt: timestamp,
    });
  }
  const unpaid = state.members.filter(
    (m) => m.payment === "Due" || m.payment === "Overdue" || m.payment === "Partial",
  );
  if (unpaid.length > 0) {
    items.push({
      id: `notif-pay-${gym}-${day}`,
      gym_id: gym,
      type: "payment",
      title: `${unpaid.length} pending or partial payment${unpaid.length === 1 ? "" : "s"}`,
      message: "Open Memberships to record payments and print receipts.",
      read: false,
      createdAt: timestamp,
    });
  }
  const absent = state.members.filter(
    (m) => eligible(m, day) && daysBetween(m.lastVisit, day) >= 7,
  );
  if (absent.length > 0) {
    items.push({
      id: `notif-abs-${gym}-${day}`,
      gym_id: gym,
      type: "absence",
      title: `${absent.length} member${absent.length === 1 ? "" : "s"} absent 7+ days`,
      message: "Review retention follow-up previews. External messaging is not connected.",
      read: false,
      createdAt: timestamp,
    });
  }
  return items;
}

export function runAutomationPreview(
  state: Workspace,
  gym: GymId,
  thresholdDays: number,
  day = DEMO_DAY,
  timestamp = new Date().toISOString(),
): { run: AutomationRun; state: Workspace } {
  const candidates = state.members.filter(
    (m) => eligible(m, day) && daysBetween(m.lastVisit, day) >= thresholdDays,
  );
  const rule = state.rules.find((r) => r.days === thresholdDays);
  const run: AutomationRun = {
    id: `run-${crypto.randomUUID().slice(0, 8)}`,
    gym_id: gym,
    thresholdDays,
    triggerType: "manual_preview",
    status: rule?.enabled ? "preview" : "skipped",
    targetCount: candidates.length,
    retryCount: 0,
    ...(!rule?.enabled ? { errorMessage: "Rule is currently disabled." } : {}),
    executedAt: timestamp,
  };
  return {
    run,
    state: {
      ...state,
      automationRuns: [run, ...getAutomationRuns(state)],
      activity: [
        {
          id: crypto.randomUUID(),
          gym_id: gym,
          action: `Automation preview ran (${thresholdDays}d rule · ${run.status} · ${candidates.length} targets)`,
          timestamp,
          category: "automation",
        },
        ...state.activity,
      ],
    },
  };
}

export function paginate<T>(
  items: T[],
  page: number,
  pageSize = 10,
): {
  items: T[];
  page: number;
  totalPages: number;
  total: number;
} {
  const safePageSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(items.length / safePageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * safePageSize;
  return {
    items: items.slice(start, start + safePageSize),
    page: safePage,
    totalPages,
    total: items.length,
  };
}

export function paymentsToCsv(payments: PaymentRecord[]): string {
  const header = [
    "Receipt",
    "Member",
    "Amount",
    "Amount Due",
    "Currency",
    "Method",
    "Status",
    "Date",
    "Idempotency Key",
  ].join(",");
  const rows = payments.map((p) =>
    [
      p.receiptNumber,
      p.memberName ?? p.member_id,
      p.amount.toFixed(2),
      p.amountDue.toFixed(2),
      p.currency,
      p.method,
      p.status,
      p.createdAt,
      p.idempotencyKey,
    ]
      .map((c) => escapeCsvCell(c))
      .join(","),
  );
  return [header, ...rows].join("\n");
}

export function attendanceToCsv(attendance: Attendance[], members: Member[]): string {
  const nameMap = new Map(members.map((m) => [m.id, m.name]));
  const header = ["ID", "Member", "Day", "Timestamp", "Method"].join(",");
  const rows = attendance.map((a) =>
    [a.id, nameMap.get(a.member_id) ?? a.member_id, a.day, a.timestamp, a.method]
      .map((c) => escapeCsvCell(c))
      .join(","),
  );
  return [header, ...rows].join("\n");
}

export function activityToCsv(activity: Activity[]): string {
  const header = ["ID", "Category", "Action", "Timestamp"].join(",");
  const rows = activity.map((a) =>
    [a.id, a.category ?? "general", a.action, a.timestamp].map((c) => escapeCsvCell(c)).join(","),
  );
  return [header, ...rows].join("\n");
}
