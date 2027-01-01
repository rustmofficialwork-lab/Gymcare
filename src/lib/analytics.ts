import {
  addDays,
  daysBetween,
  DEMO_DAY,
  eligible,
  escapeCsvCell,
  getPayments,
  getPlans,
  getTrainers,
  isMemberActive,
  safePercent,
  status,
  type EquipmentCondition,
  type FollowupOutcome,
  type GymId,
  type InventoryItem,
  type InventoryMovement,
  type Member,
  type RetentionFollowup,
  type TrainerAssignment,
  type Workspace,
} from "./gymcare";

// ============================================================================
// TIMEZONE-AWARE DATE UTILITIES
// ============================================================================
export function dayInTimezone(date: Date, timezone = "UTC"): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function daysBefore(day: string, offset: number): string {
  return addDays(day, -Math.abs(offset));
}

// ============================================================================
// PHASE 1 — REAL-DATA ADVANCED GYM ANALYTICS (NO FABRICATED TRENDS)
// ============================================================================
export type AttendanceBucket = {
  day: string;
  label: string;
  count: number;
};

export type PlanPopularity = {
  planName: string;
  memberCount: number;
  sharePct: number;
  price: number;
};

export type GymAnalytics = {
  totalMembers: number;
  activeMembers: number;
  inactiveProfiles: number;
  newRegistrations30d: number;
  renewalsLogged: number;
  expiring7d: number;
  expiring30d: number;
  expiredCount: number;
  dailyAttendance: number;
  weeklyAttendance: number;
  monthlyAttendance: number;
  last7DaysSeries: AttendanceBucket[];
  last30DaysSeries: AttendanceBucket[];
  collectedRevenue: number;
  collectedRevenue30d: number;
  outstandingDues: number;
  overdueMembersCount: number;
  retentionRatePct: number;
  inactive7dCount: number;
  inactive15dCount: number;
  activeTrainers: number;
  totalTrainerAssignments: number;
  planPopularity: PlanPopularity[];
};

export function computeGymAnalytics(
  state: Workspace,
  gym: GymId,
  activeDay = DEMO_DAY,
): GymAnalytics {
  const members = state.members;
  const active = members.filter((m) => eligible(m, activeDay));
  const day7Ago = daysBefore(activeDay, 6);
  const day30Ago = daysBefore(activeDay, 29);

  const newRegistrations30d = members.filter(
    (m) => m.start >= day30Ago && m.start <= activeDay,
  ).length;
  const renewalsLogged = state.activity.filter((a) =>
    a.action.toLowerCase().includes("renewed"),
  ).length;

  const expiring7d = active.filter((m) => daysBetween(activeDay, m.end) <= 7).length;
  const expiring30d = active.filter((m) => daysBetween(activeDay, m.end) <= 30).length;
  const expiredCount = members.filter((m) => status(m, activeDay) === "Expired").length;

  const dailyAttendance = state.attendance.filter((a) => a.day === activeDay).length;
  const weeklyAttendance = state.attendance.filter(
    (a) => a.day >= day7Ago && a.day <= activeDay,
  ).length;
  const monthlyAttendance = state.attendance.filter(
    (a) => a.day >= day30Ago && a.day <= activeDay,
  ).length;

  const last7DaysSeries: AttendanceBucket[] = Array.from({ length: 7 }, (_, idx) => {
    const day = daysBefore(activeDay, 6 - idx);
    const label =
      idx === 6
        ? "Today"
        : new Date(day + "T12:00:00Z").toLocaleDateString("en-US", {
            weekday: "short",
            timeZone: "UTC",
          });
    const count = state.attendance.filter((a) => a.day === day).length;
    return { day, label, count };
  });

  // 6 buckets of 5 days each covering the last 30 days (real counts only)
  const last30DaysSeries: AttendanceBucket[] = Array.from({ length: 6 }, (_, idx) => {
    const bucketStart = daysBefore(activeDay, 29 - idx * 5);
    const bucketEnd = daysBefore(activeDay, 25 - idx * 5);
    const count = state.attendance.filter((a) => a.day >= bucketStart && a.day <= bucketEnd).length;
    const label =
      idx === 5
        ? "Last 5d"
        : new Date(bucketStart + "T12:00:00Z").toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            timeZone: "UTC",
          });
    return { day: bucketStart, label, count };
  });

  const payments = getPayments(state);
  const collectedRevenue = payments
    .filter((p) => p.status === "Paid" || p.status === "Partial")
    .reduce((sum, p) => sum + p.amount, 0);
  const collectedRevenue30d = payments
    .filter(
      (p) =>
        (p.status === "Paid" || p.status === "Partial") &&
        p.createdAt.slice(0, 10) >= day30Ago &&
        p.createdAt.slice(0, 10) <= activeDay,
    )
    .reduce((sum, p) => sum + p.amount, 0);
  const outstandingDues = payments.reduce((sum, p) => sum + p.amountDue, 0);
  const overdueMembersCount = members.filter(
    (m) => m.payment === "Overdue" || m.payment === "Due" || m.payment === "Partial",
  ).length;

  const inactive7dCount = active.filter((m) => daysBetween(m.lastVisit, activeDay) >= 7).length;
  const inactive15dCount = active.filter((m) => daysBetween(m.lastVisit, activeDay) >= 15).length;
  const retentionRatePct = safePercent(active.length - inactive7dCount, active.length);

  const trainers = getTrainers(state, gym);
  const activeTrainers = trainers.filter((t) => t.isActive).length;
  const assignments = (state.trainerAssignments ?? []).filter((a) => !a.unassignedAt);
  const totalTrainerAssignments =
    assignments.length > 0
      ? assignments.length
      : trainers.reduce((sum, t) => sum + t.assignedMembers, 0);

  const plans = getPlans(state, gym);
  const planPopularity: PlanPopularity[] = plans.map((p) => {
    const memberCount = members.filter((m) => m.plan === p.name).length;
    return {
      planName: p.name,
      memberCount,
      sharePct: safePercent(memberCount, members.length),
      price: p.price,
    };
  });

  return {
    totalMembers: members.length,
    activeMembers: active.length,
    inactiveProfiles: members.filter((m) => !isMemberActive(m)).length,
    newRegistrations30d,
    renewalsLogged,
    expiring7d,
    expiring30d,
    expiredCount,
    dailyAttendance,
    weeklyAttendance,
    monthlyAttendance,
    last7DaysSeries,
    last30DaysSeries,
    collectedRevenue,
    collectedRevenue30d,
    outstandingDues,
    overdueMembersCount,
    retentionRatePct,
    inactive7dCount,
    inactive15dCount,
    activeTrainers,
    totalTrainerAssignments,
    planPopularity,
  };
}

// ============================================================================
// PHASE 2 — EXPLAINABLE MEMBER RETENTION SYSTEM
// ============================================================================
export type MemberRiskAssessment = {
  member: Member;
  riskLevel: "high" | "medium" | "low";
  score: number;
  reasons: string[];
  suggestedAction: string;
};

export function evaluateMemberRetentionRisks(
  state: Workspace,
  activeDay = DEMO_DAY,
): MemberRiskAssessment[] {
  const results: MemberRiskAssessment[] = [];

  for (const m of state.members) {
    if (!isMemberActive(m)) continue;
    const reasons: string[] = [];
    let score = 0;

    const daysSinceVisit = daysBetween(m.lastVisit, activeDay);
    if (daysSinceVisit >= 15) {
      score += 45;
      reasons.push(`No visit in ${daysSinceVisit} days (15+ day drop-off)`);
    } else if (daysSinceVisit >= 7) {
      score += 25;
      reasons.push(`Declining attendance: ${daysSinceVisit} days since last visit`);
    }

    const memberStatus = status(m, activeDay);
    if (memberStatus === "Expired") {
      score += 40;
      reasons.push(`Membership expired on ${m.end}`);
    } else if (memberStatus === "Expiring soon") {
      score += 25;
      reasons.push(`Membership expires in ${daysBetween(activeDay, m.end)} days`);
    }

    if (m.payment === "Overdue") {
      score += 35;
      reasons.push("Overdue payment balance");
    } else if (m.payment === "Due" || m.payment === "Partial") {
      score += 15;
      reasons.push(`Payment status: ${m.payment}`);
    }

    if (reasons.length === 0) continue;

    const riskLevel: "high" | "medium" | "low" =
      score >= 55 ? "high" : score >= 25 ? "medium" : "low";

    const suggestedAction =
      m.payment === "Overdue"
        ? "Follow up on overdue balance and offer renewal plan"
        : memberStatus === "Expiring soon" || memberStatus === "Expired"
          ? "Schedule renewal conversation before lapse"
          : "Assign trainer check-in call to re-engage member";

    results.push({ member: m, riskLevel, score, reasons, suggestedAction });
  }

  return results.sort((a, b) => b.score - a.score);
}

export function recordFollowupOutcome(
  state: Workspace,
  gym: GymId,
  input: {
    memberId: string;
    riskLevel: "high" | "medium" | "low";
    riskReasons: string[];
    suggestedAction: string;
    outcome: FollowupOutcome;
    notes?: string;
    timestamp?: string;
  },
): Workspace {
  const member = state.members.find((m) => m.id === input.memberId && m.gym_id === gym);
  if (!member) return state;
  const ts = input.timestamp ?? new Date().toISOString();
  const entry: RetentionFollowup = {
    id: `fup-${crypto.randomUUID().slice(0, 8)}`,
    gym_id: gym,
    member_id: member.id,
    memberName: member.name,
    riskLevel: input.riskLevel,
    riskReasons: input.riskReasons,
    suggestedAction: input.suggestedAction,
    outcome: input.outcome,
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    createdAt: ts,
    updatedAt: ts,
  };
  return {
    ...state,
    retentionFollowups: [entry, ...(state.retentionFollowups ?? [])],
    activity: [
      {
        id: crypto.randomUUID(),
        gym_id: gym,
        action: `Retention follow-up for ${member.name}: ${input.outcome}`,
        timestamp: ts,
        category: "automation",
      },
      ...state.activity,
    ],
  };
}

export function computeCampaignEffectiveness(followups: RetentionFollowup[]) {
  const total = followups.length;
  const positive = followups.filter(
    (f) => f.outcome === "renewed" || f.outcome === "returned",
  ).length;
  const contacted = followups.filter((f) => f.outcome === "contacted").length;
  const noResponse = followups.filter((f) => f.outcome === "no_response").length;
  return {
    total,
    positive,
    contacted,
    noResponse,
    conversionPct: safePercent(positive, total),
  };
}

// ============================================================================
// PHASE 3 — TRAINER PERFORMANCE & WORKLOAD ANALYTICS
// ============================================================================
export type TrainerPerformanceRow = {
  trainerId: string;
  name: string;
  specialty: string;
  schedule: string;
  isActive: boolean;
  assignedCount: number;
  activeAssignedAttendance7d: number;
  workloadLevel: "Light" | "Balanced" | "High";
};

export function computeTrainerPerformance(
  state: Workspace,
  gym: GymId,
  activeDay = DEMO_DAY,
): TrainerPerformanceRow[] {
  const trainers = getTrainers(state, gym);
  const assignments = (state.trainerAssignments ?? []).filter((a) => !a.unassignedAt);
  const day7Ago = daysBefore(activeDay, 6);

  return trainers.map((t) => {
    const memberIds = assignments.filter((a) => a.staff_id === t.id).map((a) => a.member_id);
    const assignedCount = Math.max(memberIds.length, t.assignedMembers);
    const activeAssignedAttendance7d =
      memberIds.length > 0
        ? state.attendance.filter(
            (a) => memberIds.includes(a.member_id) && a.day >= day7Ago && a.day <= activeDay,
          ).length
        : 0;
    const workloadLevel: "Light" | "Balanced" | "High" =
      assignedCount >= 12 ? "High" : assignedCount >= 6 ? "Balanced" : "Light";

    return {
      trainerId: t.id,
      name: t.name,
      specialty: t.specialty,
      schedule: t.schedule,
      isActive: t.isActive,
      assignedCount,
      activeAssignedAttendance7d,
      workloadLevel,
    };
  });
}

export function assignMemberToTrainer(
  state: Workspace,
  gym: GymId,
  staffId: string,
  memberId: string,
  notes?: string,
  timestamp = new Date().toISOString(),
): Workspace {
  const trainer = getTrainers(state, gym).find((t) => t.id === staffId);
  const member = state.members.find((m) => m.id === memberId && m.gym_id === gym);
  if (!trainer || !member) return state;

  const entry: TrainerAssignment = {
    id: `ta-${crypto.randomUUID().slice(0, 8)}`,
    gym_id: gym,
    staff_id: staffId,
    member_id: memberId,
    assignedAt: timestamp,
    unassignedAt: null,
    ...(notes?.trim() ? { notes: notes.trim() } : {}),
  };

  return {
    ...state,
    trainerAssignments: [entry, ...(state.trainerAssignments ?? [])],
    trainers: getTrainers(state, gym).map((t) =>
      t.id === staffId ? { ...t, assignedMembers: t.assignedMembers + 1 } : t,
    ),
    activity: [
      {
        id: crypto.randomUUID(),
        gym_id: gym,
        action: `${member.name} assigned to trainer ${trainer.name}`,
        timestamp,
        category: "staff",
      },
      ...state.activity,
    ],
  };
}

export function unassignMemberFromTrainer(
  state: Workspace,
  gym: GymId,
  assignmentId: string,
  timestamp = new Date().toISOString(),
): Workspace {
  const existing = (state.trainerAssignments ?? []).find(
    (a) => a.id === assignmentId && a.gym_id === gym && !a.unassignedAt,
  );
  if (!existing) return state;
  const trainer = getTrainers(state, gym).find((t) => t.id === existing.staff_id);
  const member = state.members.find((m) => m.id === existing.member_id);
  return {
    ...state,
    trainerAssignments: (state.trainerAssignments ?? []).map((a) =>
      a.id === assignmentId ? { ...a, unassignedAt: timestamp } : a,
    ),
    trainers: getTrainers(state, gym).map((t) =>
      t.id === existing.staff_id
        ? { ...t, assignedMembers: Math.max(0, t.assignedMembers - 1) }
        : t,
    ),
    activity: [
      {
        id: crypto.randomUUID(),
        gym_id: gym,
        action: `${member?.name ?? "Member"} unassigned from trainer ${trainer?.name ?? "trainer"}`,
        timestamp,
        category: "staff",
      },
      ...state.activity,
    ],
  };
}

// ============================================================================
// PHASE 4 — INVENTORY MANAGEMENT HELPERS (SEPARATE FROM MEMBERSHIPS/PAYMENTS)
// ============================================================================
export const DEFAULT_INVENTORY = (gym: GymId): InventoryItem[] => [
  {
    id: `${gym}-inv-1`,
    gym_id: gym,
    name: "Commercial Treadmill #1",
    category: "Cardio",
    itemType: "equipment",
    condition: "good",
    quantity: 1,
    minQuantity: 1,
    purchaseDate: "2025-06-15",
    lastMaintenanceDate: "2026-10-01",
    nextMaintenanceDate: "2026-12-28",
    notes: "Belt lubricated in October",
  },
  {
    id: `${gym}-inv-2`,
    gym_id: gym,
    name: "Power Rack & Barbell Set",
    category: "Strength",
    itemType: "equipment",
    condition: "excellent",
    quantity: 3,
    minQuantity: 2,
    purchaseDate: "2025-09-10",
    lastMaintenanceDate: "2026-11-15",
    nextMaintenanceDate: "2027-02-15",
  },
  {
    id: `${gym}-inv-3`,
    gym_id: gym,
    name: "Sanitizing Wipes (Packs)",
    category: "Hygiene",
    itemType: "consumable",
    condition: "good",
    quantity: 4,
    minQuantity: 8,
    notes: "Reorder below 8 packs",
  },
];

export function getInventory(state: Workspace, gym: GymId, isLive = false): InventoryItem[] {
  if (isLive) return state.inventory ?? [];
  return state.inventory && state.inventory.length > 0 ? state.inventory : DEFAULT_INVENTORY(gym);
}

export function getInventoryMovements(state: Workspace): InventoryMovement[] {
  return state.inventoryMovements ?? [];
}

export function isMaintenanceDue(item: InventoryItem, activeDay = DEMO_DAY): boolean {
  if (item.condition === "needs_maintenance" || item.condition === "out_of_service") return true;
  if (!item.nextMaintenanceDate) return false;
  return item.nextMaintenanceDate <= addDays(activeDay, 7);
}

export function isLowStock(item: InventoryItem): boolean {
  return item.itemType === "consumable" && item.quantity <= item.minQuantity;
}

export function addInventoryItem(
  state: Workspace,
  gym: GymId,
  input: {
    name: string;
    category: string;
    itemType: "equipment" | "consumable";
    condition: EquipmentCondition;
    quantity: number;
    minQuantity: number;
    purchaseDate?: string;
    nextMaintenanceDate?: string;
    notes?: string;
  },
  isLive = false,
  timestamp = new Date().toISOString(),
): Workspace {
  const current = getInventory(state, gym, isLive);
  const item: InventoryItem = {
    id: `${gym}-inv-${crypto.randomUUID().slice(0, 8)}`,
    gym_id: gym,
    name: input.name.trim(),
    category: input.category.trim() || "Strength",
    itemType: input.itemType,
    condition: input.condition,
    quantity: Math.max(0, input.quantity),
    minQuantity: Math.max(0, input.minQuantity),
    purchaseDate: input.purchaseDate || null,
    lastMaintenanceDate: null,
    nextMaintenanceDate: input.nextMaintenanceDate || null,
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
  };
  return {
    ...state,
    inventory: [item, ...current],
    activity: [
      {
        id: crypto.randomUUID(),
        gym_id: gym,
        action: `Inventory item "${item.name}" added (${item.category})`,
        timestamp,
        category: "security",
      },
      ...state.activity,
    ],
  };
}

export function recordInventoryMovement(
  state: Workspace,
  gym: GymId,
  input: {
    itemId: string;
    movementType: "restock" | "consume" | "maintenance" | "adjustment";
    quantityDelta: number;
    nextMaintenanceDate?: string;
    notes?: string;
  },
  isLive = false,
  activeDay = DEMO_DAY,
  timestamp = new Date().toISOString(),
): Workspace {
  const current = getInventory(state, gym, isLive);
  const target = current.find((i) => i.id === input.itemId && i.gym_id === gym);
  if (!target) return state;

  const delta =
    input.movementType === "consume"
      ? -Math.abs(input.quantityDelta)
      : input.movementType === "restock"
        ? Math.abs(input.quantityDelta)
        : input.quantityDelta;
  const nextQty = Math.max(0, target.quantity + delta);

  const movement: InventoryMovement = {
    id: `mv-${crypto.randomUUID().slice(0, 8)}`,
    gym_id: gym,
    item_id: target.id,
    itemName: target.name,
    movementType: input.movementType,
    quantityDelta: delta,
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    createdAt: timestamp,
  };

  return {
    ...state,
    inventory: current.map((i) =>
      i.id === target.id
        ? {
            ...i,
            quantity: nextQty,
            ...(input.movementType === "maintenance"
              ? {
                  lastMaintenanceDate: activeDay,
                  condition: "good" as EquipmentCondition,
                  ...(input.nextMaintenanceDate
                    ? { nextMaintenanceDate: input.nextMaintenanceDate }
                    : {}),
                }
              : {}),
          }
        : i,
    ),
    inventoryMovements: [movement, ...getInventoryMovements(state)],
    activity: [
      {
        id: crypto.randomUUID(),
        gym_id: gym,
        action: `Inventory ${input.movementType}: ${target.name} (${delta >= 0 ? "+" : ""}${delta})`,
        timestamp,
        category: "security",
      },
      ...state.activity,
    ],
  };
}

// ============================================================================
// PHASE 5 — SMART BUSINESS REPORTS CSV EXPORTERS (ALL 8 REPORTS)
// ============================================================================
function toCsv(headers: string[], rows: Array<Array<string | number>>): string {
  return [
    headers.map((h) => escapeCsvCell(h)).join(","),
    ...rows.map((r) => r.map((c) => escapeCsvCell(c)).join(",")),
  ].join("\n");
}

export type SmartReportId =
  | "daily_summary"
  | "monthly_financial"
  | "member_growth"
  | "attendance"
  | "renewals"
  | "outstanding_dues"
  | "trainer_activity"
  | "inventory_maintenance";

export function buildSmartReportCsv(
  reportId: SmartReportId,
  state: Workspace,
  gym: GymId,
  activeDay = DEMO_DAY,
  isLive = false,
): { filename: string; title: string; csv: string } {
  const analytics = computeGymAnalytics(state, gym, activeDay);

  switch (reportId) {
    case "daily_summary":
      return {
        filename: `gymcare-daily-summary-${gym}-${activeDay}.csv`,
        title: "Daily business summary",
        csv: toCsv(
          [
            "Date",
            "Timezone",
            "Active Members",
            "Today Check-ins",
            "Expiring 7d",
            "Collected Revenue",
            "Outstanding Dues",
          ],
          [
            [
              activeDay,
              state.timezone ?? "UTC",
              analytics.activeMembers,
              analytics.dailyAttendance,
              analytics.expiring7d,
              analytics.collectedRevenue.toFixed(2),
              analytics.outstandingDues.toFixed(2),
            ],
          ],
        ),
      };
    case "monthly_financial":
      return {
        filename: `gymcare-monthly-financial-${gym}-${activeDay}.csv`,
        title: "Monthly financial summary",
        csv: toCsv(
          ["Receipt", "Member", "Paid", "Due", "Method", "Status", "Date"],
          getPayments(state).map((p) => [
            p.receiptNumber,
            p.memberName ?? p.member_id,
            p.amount.toFixed(2),
            p.amountDue.toFixed(2),
            p.method,
            p.status,
            p.createdAt,
          ]),
        ),
      };
    case "member_growth":
      return {
        filename: `gymcare-member-growth-${gym}-${activeDay}.csv`,
        title: "Member growth report",
        csv: toCsv(
          ["Member ID", "Name", "Plan", "Start Date", "End Date", "Status"],
          state.members.map((m) => [m.id, m.name, m.plan, m.start, m.end, status(m, activeDay)]),
        ),
      };
    case "attendance":
      return {
        filename: `gymcare-attendance-report-${gym}-${activeDay}.csv`,
        title: "Attendance report",
        csv: toCsv(
          ["Day", "Label", "Check-ins"],
          analytics.last7DaysSeries.map((b) => [b.day, b.label, b.count]),
        ),
      };
    case "renewals":
      return {
        filename: `gymcare-renewals-${gym}-${activeDay}.csv`,
        title: "Membership renewal report",
        csv: toCsv(
          ["Member", "Plan", "End Date", "Status", "Payment"],
          state.members
            .filter(
              (m) => status(m, activeDay) === "Expiring soon" || status(m, activeDay) === "Expired",
            )
            .map((m) => [m.name, m.plan, m.end, status(m, activeDay), m.payment]),
        ),
      };
    case "outstanding_dues":
      return {
        filename: `gymcare-outstanding-dues-${gym}-${activeDay}.csv`,
        title: "Outstanding dues report",
        csv: toCsv(
          ["Member", "Plan", "Payment Status", "Email", "Phone"],
          state.members
            .filter(
              (m) => m.payment === "Due" || m.payment === "Overdue" || m.payment === "Partial",
            )
            .map((m) => [m.name, m.plan, m.payment, m.email, m.phone]),
        ),
      };
    case "trainer_activity":
      return {
        filename: `gymcare-trainer-activity-${gym}-${activeDay}.csv`,
        title: "Trainer activity report",
        csv: toCsv(
          ["Trainer", "Specialty", "Schedule", "Active", "Assigned Members", "Workload"],
          computeTrainerPerformance(state, gym, activeDay).map((t) => [
            t.name,
            t.specialty,
            t.schedule,
            t.isActive ? "Yes" : "No",
            t.assignedCount,
            t.workloadLevel,
          ]),
        ),
      };
    case "inventory_maintenance":
      return {
        filename: `gymcare-inventory-maintenance-${gym}-${activeDay}.csv`,
        title: "Inventory maintenance report",
        csv: toCsv(
          [
            "Item",
            "Category",
            "Type",
            "Condition",
            "Qty",
            "Min Qty",
            "Next Maintenance",
            "Attention Needed",
          ],
          getInventory(state, gym, isLive).map((i) => [
            i.name,
            i.category,
            i.itemType,
            i.condition,
            i.quantity,
            i.minQuantity,
            i.nextMaintenanceDate ?? "—",
            isMaintenanceDue(i, activeDay) || isLowStock(i) ? "Yes" : "No",
          ]),
        ),
      };
  }
}
