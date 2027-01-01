import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  addInventoryItem,
  assignMemberToTrainer,
  buildSmartReportCsv,
  computeCampaignEffectiveness,
  computeGymAnalytics,
  computeTrainerPerformance,
  dayInTimezone,
  evaluateMemberRetentionRisks,
  getInventory,
  getInventoryMovements,
  isLowStock,
  isMaintenanceDue,
  recordFollowupOutcome,
  recordInventoryMovement,
  type SmartReportId,
} from "@/lib/analytics";
import { DEMO_DAY, recordPayment, seed, type Workspace } from "@/lib/gymcare";

describe("v8 Real-data gym analytics", () => {
  it("computes accurate analytics from real workspace records with zero fabricated revenue", () => {
    const base = seed("apex");
    const paid = recordPayment(base, "apex", {
      memberId: "apex-001",
      amount: 99,
      amountDue: 0,
      method: "cash",
      status: "Paid",
      idempotencyKey: "an-1",
      timestamp: "2026-12-24T10:00:00Z",
    }).state;
    const partial = recordPayment(paid, "apex", {
      memberId: "apex-002",
      amount: 20,
      amountDue: 19,
      method: "upi",
      status: "Partial",
      idempotencyKey: "an-2",
      timestamp: "2026-12-24T11:00:00Z",
    }).state;

    const a = computeGymAnalytics(partial, "apex", DEMO_DAY);
    expect(a.totalMembers).toBe(24);
    expect(a.activeMembers).toBeGreaterThan(0);
    expect(a.dailyAttendance).toBe(partial.attendance.filter((x) => x.day === DEMO_DAY).length);
    expect(a.last7DaysSeries).toHaveLength(7);
    expect(a.collectedRevenue).toBe(119);
    expect(a.collectedRevenue30d).toBe(119);
    expect(a.outstandingDues).toBe(19);
    expect(a.planPopularity.reduce((s, p) => s + p.memberCount, 0)).toBe(24);
  });

  it("handles completely empty database gracefully without NaN or fabricated numbers", () => {
    const empty: Workspace = {
      gymName: "Empty Gym",
      timezone: "UTC",
      members: [],
      plans: [],
      payments: [],
      attendance: [],
      activity: [],
      rules: [],
    };
    const a = computeGymAnalytics(empty, "empty", DEMO_DAY);
    expect(a.totalMembers).toBe(0);
    expect(a.activeMembers).toBe(0);
    expect(a.collectedRevenue).toBe(0);
    expect(a.outstandingDues).toBe(0);
    expect(a.retentionRatePct).toBe(0);
    expect(Number.isNaN(a.retentionRatePct)).toBe(false);
    expect(a.dailyAttendance).toBe(0);
  });

  it("computes timezone-aware calendar dates across IANA zones and handles invalid zones", () => {
    const instant = new Date("2026-12-31T20:00:00Z");
    expect(dayInTimezone(instant, "UTC")).toBe("2026-12-31");
    expect(dayInTimezone(instant, "Asia/Kolkata")).toBe("2027-01-01");
    expect(dayInTimezone(instant, "America/New_York")).toBe("2026-12-31");
    expect(dayInTimezone(instant, "Invalid/Timezone")).toBe("2026-12-31");
  });

  it("processes large datasets (1,500 members & 3,000 attendance rows) efficiently", () => {
    const members = Array.from({ length: 1500 }, (_, i) => ({
      id: `big-${i}`,
      gym_id: "big",
      name: `Member ${i}`,
      email: `m${i}@example.com`,
      phone: "",
      plan: i % 2 === 0 ? "Essential" : "Elite",
      start: "2026-11-01",
      end: i % 10 === 0 ? "2026-12-26" : "2027-02-01",
      payment: (i % 5 === 0 ? "Due" : "Paid") as "Due" | "Paid",
      contact: "Email" as const,
      consent: true,
      lastVisit: i % 3 === 0 ? "2026-12-10" : "2026-12-24",
      isActive: true,
    }));
    const attendance = Array.from({ length: 3000 }, (_, i) => ({
      id: `att-${i}`,
      gym_id: "big",
      member_id: `big-${i % 1500}`,
      timestamp: "2026-12-24T09:00:00Z",
      day: i % 2 === 0 ? DEMO_DAY : "2026-12-22",
      method: "Manual" as const,
    }));
    const ws: Workspace = {
      gymName: "Scale Gym",
      members,
      attendance,
      activity: [],
      rules: [],
    };
    const t0 = performance.now();
    const analytics = computeGymAnalytics(ws, "big", DEMO_DAY);
    const risks = evaluateMemberRetentionRisks(ws, DEMO_DAY);
    const elapsed = performance.now() - t0;

    expect(analytics.totalMembers).toBe(1500);
    expect(analytics.dailyAttendance).toBe(1500);
    expect(risks.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(250);
  });
});

describe("v8 Explainable retention & campaign effectiveness", () => {
  it("flags declining attendance, expiring plans, and overdue payments with explainable reasons", () => {
    const s = seed("apex");
    const risks = evaluateMemberRetentionRisks(s, DEMO_DAY);
    expect(risks.length).toBeGreaterThan(0);
    expect(risks[0]?.reasons.length).toBeGreaterThan(0);
    expect(["high", "medium", "low"]).toContain(risks[0]?.riskLevel);

    const s1 = recordFollowupOutcome(s, "apex", {
      memberId: risks[0]!.member.id,
      riskLevel: risks[0]!.riskLevel,
      riskReasons: risks[0]!.reasons,
      suggestedAction: risks[0]!.suggestedAction,
      outcome: "renewed",
      notes: "Renewed after phone call",
    });
    const s2 = recordFollowupOutcome(s1, "apex", {
      memberId: risks[1]!.member.id,
      riskLevel: risks[1]!.riskLevel,
      riskReasons: risks[1]!.reasons,
      suggestedAction: risks[1]!.suggestedAction,
      outcome: "no_response",
    });
    const stats = computeCampaignEffectiveness(s2.retentionFollowups ?? []);
    expect(stats.total).toBe(2);
    expect(stats.positive).toBe(1);
    expect(stats.conversionPct).toBe(50);
  });
});

describe("v8 Trainer performance & inventory operations", () => {
  it("tracks trainer assignments and workload levels", () => {
    const s0 = seed("forge");
    const s1 = assignMemberToTrainer(s0, "forge", "forge-tr-1", "forge-001", "Strength program");
    const perf = computeTrainerPerformance(s1, "forge", DEMO_DAY);
    const chris = perf.find((t) => t.trainerId === "forge-tr-1")!;
    expect(chris.assignedCount).toBeGreaterThanOrEqual(1);
    expect(["Light", "Balanced", "High"]).toContain(chris.workloadLevel);
  });

  it("manages equipment condition, maintenance reminders, and consumable stock movements", () => {
    const s0 = seed("apex");
    const s1 = addInventoryItem(s0, "apex", {
      name: "Chalk Blocks",
      category: "Accessories",
      itemType: "consumable",
      condition: "good",
      quantity: 5,
      minQuantity: 4,
    });
    const added = getInventory(s1, "apex").find((i) => i.name === "Chalk Blocks")!;
    expect(isLowStock(added)).toBe(false);

    const s2 = recordInventoryMovement(s1, "apex", {
      itemId: added.id,
      movementType: "consume",
      quantityDelta: 2,
      notes: "Used on lifting platform",
    });
    const updated = getInventory(s2, "apex").find((i) => i.id === added.id)!;
    expect(updated.quantity).toBe(3);
    expect(isLowStock(updated)).toBe(true);
    expect(getInventoryMovements(s2)).toHaveLength(1);

    const treadmill = getInventory(s2, "apex").find((i) => i.name.includes("Treadmill"))!;
    expect(isMaintenanceDue(treadmill, DEMO_DAY)).toBe(true);
  });
});

describe("v8 Smart business reports & SQL migration 0003 security", () => {
  const reportIds: SmartReportId[] = [
    "daily_summary",
    "monthly_financial",
    "member_growth",
    "attendance",
    "renewals",
    "outstanding_dues",
    "trainer_activity",
    "inventory_maintenance",
  ];

  it.each(reportIds)("generates valid CSV for report %s", (id) => {
    const out = buildSmartReportCsv(id, seed("apex"), "apex", DEMO_DAY);
    expect(out.filename).toMatch(/\.csv$/);
    expect(out.csv.split("\n").length).toBeGreaterThanOrEqual(1);
  });

  it("verifies migration 0003 enforces RLS, approved-gym guards, and analytics indexes", () => {
    const sql0003 = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "supabase/migrations/0003_gymcare_v8_analytics_retention_inventory.sql",
      ),
      "utf8",
    );
    expect(sql0003).toContain("CREATE TABLE IF NOT EXISTS public.retention_followups");
    expect(sql0003).toContain("CREATE TABLE IF NOT EXISTS public.trainer_assignments");
    expect(sql0003).toContain("CREATE TABLE IF NOT EXISTS public.inventory_items");
    expect(sql0003).toContain("CREATE TABLE IF NOT EXISTS public.inventory_movements");
    expect(sql0003).toContain("ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY");
    expect(sql0003).toContain("public.is_gym_approved(gym_id)");
    expect(sql0003).toContain(
      "GRANT SELECT, INSERT ON public.inventory_movements TO authenticated",
    );
    expect(sql0003).toContain("members_gym_joined_idx");
  });

  it("computes real 30-day attendance buckets and supports unassigning trainer members", async () => {
    const { unassignMemberFromTrainer } = await import("@/lib/analytics");
    const s0 = seed("forge");
    const a = computeGymAnalytics(s0, "forge", DEMO_DAY);
    expect(a.last30DaysSeries).toHaveLength(6);
    expect(a.last30DaysSeries.reduce((sum, b) => sum + b.count, 0)).toBe(a.monthlyAttendance);

    const s1 = assignMemberToTrainer(s0, "forge", "forge-tr-1", "forge-001", "Hypertrophy");
    const assignId = s1.trainerAssignments?.[0]?.id;
    expect(assignId).toBeTruthy();

    const s2 = unassignMemberFromTrainer(s1, "forge", assignId!);
    expect(s2.trainerAssignments?.find((x) => x.id === assignId)?.unassignedAt).toBeTruthy();
  });
});
