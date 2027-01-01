import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  activityToCsv,
  addDays,
  addPlan,
  addTrainer,
  attendanceToCsv,
  buildInAppNotifications,
  buildRetentionInsights,
  canAccessRoute,
  canApproveGyms,
  canManageAutomations,
  canManageMembers,
  canManagePlans,
  canManageTrainers,
  checkIn,
  daysBetween,
  deactivateMember,
  DEMO_DAY,
  generateInviteToken,
  getAutomationRuns,
  getMemberQrToken,
  getPayments,
  getPlans,
  getTrainers,
  membersToCsv,
  paginate,
  paymentsToCsv,
  reactivateMember,
  recordPayment,
  renewMembership,
  runAutomationPreview,
  safePercent,
  seed,
  setMemberPaymentStatus,
  sha256Hex,
  status,
  toggleTrainerActive,
  verifyQrCheckIn,
} from "@/lib/gymcare";

describe("GymCare attendance rules", () => {
  it("records an active member with timestamp and tenant", () => {
    const s = seed("apex");
    const r = checkIn(s, "apex", "apex-009", "Manual", "2026-12-24T12:00:00Z");
    expect(r.ok).toBe(true);
    expect(r.state.attendance[0]).toMatchObject({
      gym_id: "apex",
      member_id: "apex-009",
      timestamp: "2026-12-24T12:00:00Z",
      day: DEMO_DAY,
    });
  });

  it("rejects expired memberships", () => {
    const r = checkIn(seed("apex"), "apex", "apex-005", "Manual", "2026-12-24T12:00:00Z");
    expect(r.ok).toBe(false);
    expect(r.message).toContain("not active");
  });

  it("rejects duplicate same day QR and staff attendance", () => {
    const s = seed("apex");
    const r = checkIn(s, "apex", "apex-001", "QR simulation", "2026-12-24T12:00:00Z");
    expect(r.ok).toBe(false);
    expect(r.state.attendance).toHaveLength(s.attendance.length);
  });

  it("rejects a member from another gym (tenant isolation)", () => {
    const r = checkIn(seed("apex"), "forge", "apex-009", "Manual", "2026-12-24T12:00:00Z");
    expect(r.ok).toBe(false);
    expect(r.message).toContain("not found in this gym");
  });

  it("rejects memberships that have not started", () => {
    const s = seed("apex");
    const m = s.members.find((x) => x.id === "apex-009")!;
    m.start = "2027-01-01";
    expect(checkIn(s, "apex", m.id, "Manual", "2026-12-24T12:00:00Z").ok).toBe(false);
  });

  it("allows membership end day", () => {
    const s = seed("apex");
    const m = s.members.find((x) => x.id === "apex-009")!;
    m.end = DEMO_DAY;
    expect(checkIn(s, "apex", m.id, "Manual", "2026-12-24T12:00:00Z").ok).toBe(true);
  });

  it("rejects check-in for deactivated members", () => {
    const s = deactivateMember(seed("apex"), "apex", "apex-009");
    const r = checkIn(s, "apex", "apex-009", "Manual", "2026-12-24T12:00:00Z");
    expect(r.ok).toBe(false);
    expect(r.message).toContain("deactivated");
  });
});

describe("GymCare v5 QR attendance verification", () => {
  it("generates deterministic member QR tokens and verifies valid check-in", () => {
    const s = seed("apex");
    const member = s.members.find((m) => m.id === "apex-009")!;
    const token = getMemberQrToken(member);
    expect(token.startsWith("GC-")).toBe(true);

    const res = verifyQrCheckIn(s, "apex", token, "2026-12-24T13:00:00Z", DEMO_DAY);
    expect(res.ok).toBe(true);
    expect(res.state.attendance[0]?.method).toBe("QR verified");
  });

  it("rejects unknown, cross-gym, duplicate, and deactivated QR tokens", () => {
    const s = seed("apex");
    expect(verifyQrCheckIn(s, "apex", "GC-INVALID", "2026-12-24T13:00:00Z").ok).toBe(false);

    const apexMember = s.members.find((m) => m.id === "apex-009")!;
    const token = getMemberQrToken(apexMember);
    expect(verifyQrCheckIn(s, "forge", token, "2026-12-24T13:00:00Z").ok).toBe(false);

    const checked = verifyQrCheckIn(s, "apex", token, "2026-12-24T13:00:00Z");
    expect(checked.ok).toBe(true);
    const dup = verifyQrCheckIn(checked.state, "apex", token, "2026-12-24T14:00:00Z");
    expect(dup.ok).toBe(false);
    expect(dup.message).toContain("Already checked in");

    const deactivated = deactivateMember(s, "apex", "apex-009");
    expect(verifyQrCheckIn(deactivated, "apex", token, "2026-12-24T15:00:00Z").ok).toBe(false);
  });
});

describe("GymCare v5 payments & idempotency", () => {
  it("records paid & partial payments with receipts and prevents duplicates via idempotencyKey", () => {
    const s0 = seed("apex");
    const r1 = recordPayment(s0, "apex", {
      memberId: "apex-001",
      amount: 50,
      amountDue: 49,
      method: "upi",
      status: "Partial",
      idempotencyKey: "inv-2026-001",
      notes: "First installment",
    });
    expect(r1.ok).toBe(true);
    expect(r1.duplicate).toBe(false);
    expect(r1.payment?.receiptNumber).toMatch(/^RCP-/);
    expect(r1.state.members.find((m) => m.id === "apex-001")?.payment).toBe("Partial");
    expect(getPayments(r1.state)).toHaveLength(1);

    const r2 = recordPayment(r1.state, "apex", {
      memberId: "apex-001",
      amount: 50,
      amountDue: 49,
      method: "upi",
      status: "Partial",
      idempotencyKey: "inv-2026-001",
    });
    expect(r2.ok).toBe(true);
    expect(r2.duplicate).toBe(true);
    expect(getPayments(r2.state)).toHaveLength(1);
    expect(r2.payment?.receiptNumber).toBe(r1.payment?.receiptNumber);
  });

  it("rejects negative amounts and cross-gym payments", () => {
    const s = seed("apex");
    expect(
      recordPayment(s, "apex", {
        memberId: "apex-001",
        amount: -10,
        method: "cash",
        status: "Paid",
      }).ok,
    ).toBe(false);

    expect(
      recordPayment(s, "forge", {
        memberId: "apex-001",
        amount: 40,
        method: "cash",
        status: "Paid",
      }).ok,
    ).toBe(false);
  });

  it("exports payment, attendance, and activity CSVs", () => {
    const s0 = seed("apex");
    const r = recordPayment(s0, "apex", {
      memberId: "apex-001",
      amount: 99,
      method: "cash",
      status: "Paid",
      idempotencyKey: "csv-key-1",
    });
    const payCsv = paymentsToCsv(getPayments(r.state));
    expect(payCsv.split("\n")[0]).toContain("Receipt,Member,Amount");
    expect(payCsv.split("\n")).toHaveLength(2);

    const attCsv = attendanceToCsv(r.state.attendance, r.state.members);
    expect(attCsv.split("\n")[0]).toContain("ID,Member,Day,Timestamp,Method");

    const actCsv = activityToCsv(r.state.activity);
    expect(actCsv.split("\n")[0]).toContain("ID,Category,Action,Timestamp");
  });
});

describe("GymCare member & membership operations", () => {
  it("deactivates and reactivates a member safely with activity entries", () => {
    const s0 = seed("apex");
    const s1 = deactivateMember(s0, "apex", "apex-002");
    expect(status(s1.members.find((m) => m.id === "apex-002")!)).toBe("Inactive");
    expect(s1.activity[0]?.action).toContain("deactivated");

    const s2 = reactivateMember(s1, "apex", "apex-002");
    expect(status(s2.members.find((m) => m.id === "apex-002")!)).not.toBe("Inactive");
    expect(s2.activity[0]?.action).toContain("reactivated");
  });

  it("renews expired membership starting from active day", () => {
    const s0 = seed("apex");
    const expired = s0.members.find((m) => m.id === "apex-005")!;
    expect(expired.end < DEMO_DAY).toBe(true);
    const s1 = renewMembership(s0, "apex", "apex-005", {
      planName: "Elite",
      durationDays: 30,
      day: DEMO_DAY,
    });
    const updated = s1.members.find((m) => m.id === "apex-005")!;
    expect(updated.plan).toBe("Elite");
    expect(updated.end).toBe(addDays(DEMO_DAY, 30));
    expect(updated.payment).toBe("Due");
  });

  it("extends active membership from existing end date", () => {
    const s0 = seed("apex");
    const active = s0.members.find((m) => m.id === "apex-001")!;
    const expectedEnd = addDays(active.end, 30);
    const s1 = renewMembership(s0, "apex", "apex-001", { durationDays: 30, day: DEMO_DAY });
    expect(s1.members.find((m) => m.id === "apex-001")!.end).toBe(expectedEnd);
  });

  it("updates payment status and creates custom plans", () => {
    const s0 = seed("apex");
    const s1 = setMemberPaymentStatus(s0, "apex", "apex-001", "Overdue");
    expect(s1.members.find((m) => m.id === "apex-001")!.payment).toBe("Overdue");

    const s2 = addPlan(s1, "apex", {
      name: "Student",
      price: 25,
      durationDays: 30,
      description: "Student rate",
      features: ["Off-peak access"],
    });
    expect(getPlans(s2, "apex").some((p) => p.name === "Student")).toBe(true);
  });

  it("adds and toggles trainer active status", () => {
    const s0 = seed("forge");
    const s1 = addTrainer(s0, "forge", {
      name: "Taylor Coach",
      email: "taylor@example.com",
      specialty: "Mobility",
      schedule: "Mon–Thu",
    });
    const created = getTrainers(s1, "forge").find((t) => t.name === "Taylor Coach")!;
    expect(created.isActive).toBe(true);
    const s2 = toggleTrainerActive(s1, "forge", created.id);
    expect(getTrainers(s2, "forge").find((t) => t.id === created.id)!.isActive).toBe(false);
  });
});

describe("GymCare v5 notifications, automation runs & pagination", () => {
  it("generates expiry, payment, and absence in-app notifications", () => {
    const s = seed("apex");
    const notifs = buildInAppNotifications(s, "apex", DEMO_DAY);
    const types = notifs.map((n) => n.type);
    expect(types).toContain("expiry");
    expect(types).toContain("payment");
    expect(types).toContain("absence");
  });

  it("logs preview vs skipped automation runs", () => {
    const s0 = seed("apex");
    const enabledRun = runAutomationPreview(s0, "apex", 7, DEMO_DAY);
    expect(enabledRun.run.status).toBe("preview");
    expect(getAutomationRuns(enabledRun.state)).toHaveLength(1);

    const disabledRun = runAutomationPreview(enabledRun.state, "apex", 3, DEMO_DAY);
    expect(disabledRun.run.status).toBe("skipped");
    expect(disabledRun.run.errorMessage).toContain("disabled");
  });

  it("paginates lists safely across boundaries", () => {
    const list = Array.from({ length: 24 }, (_, i) => i + 1);
    const p1 = paginate(list, 1, 10);
    expect(p1.items).toHaveLength(10);
    expect(p1.totalPages).toBe(3);

    const p3 = paginate(list, 99, 10);
    expect(p3.page).toBe(3);
    expect(p3.items).toEqual([21, 22, 23, 24]);
  });
});

describe("GymCare role authorization matrix", () => {
  it("enforces role permissions cleanly", () => {
    expect(canApproveGyms("super_admin")).toBe(true);
    expect(canApproveGyms("owner")).toBe(false);
    expect(canApproveGyms("trainer")).toBe(false);
    expect(canApproveGyms("member")).toBe(false);

    expect(canManageMembers("owner")).toBe(true);
    expect(canManageMembers("trainer")).toBe(false);
    expect(canManagePlans("owner")).toBe(true);
    expect(canManagePlans("member")).toBe(false);
    expect(canManageTrainers("owner")).toBe(true);
    expect(canManageAutomations("trainer")).toBe(false);
  });

  it("gates routes per role", () => {
    expect(canAccessRoute("member", "/")).toBe(true);
    expect(canAccessRoute("member", "/attendance")).toBe(true);
    expect(canAccessRoute("member", "/members")).toBe(false);
    expect(canAccessRoute("trainer", "/members")).toBe(true);
    expect(canAccessRoute("trainer", "/memberships")).toBe(false);
    expect(canAccessRoute("owner", "/settings")).toBe(true);
    expect(canAccessRoute("super_admin", "/automations")).toBe(true);
  });
});

describe("GymCare reports, retention & security utilities", () => {
  it("marks expiry within seven days and computes absence thresholds", () => {
    const m = seed("apex").members[3]!;
    expect(status(m)).toBe("Expiring soon");
    for (const days of [3, 5, 7, 15]) {
      const date = new Date(Date.parse(DEMO_DAY + "T00:00:00Z") - days * 86400000)
        .toISOString()
        .slice(0, 10);
      expect(daysBetween(date, DEMO_DAY)).toBe(days);
    }
  });

  it("avoids division-by-zero in reports and retention insights", () => {
    expect(safePercent(0, 0)).toBe(0);
    expect(safePercent(5, 0)).toBe(0);
    const empty = buildRetentionInsights([], DEMO_DAY);
    expect(empty.retentionHealthPct).toBe(0);
    expect(empty.activeCount).toBe(0);
  });

  it("exports valid CSV with headers", () => {
    const csv = membersToCsv(seed("forge").members.slice(0, 2), DEMO_DAY);
    const lines = csv.split("\n");
    expect(lines[0]).toContain("Name,Email,Phone,Plan");
    expect(lines).toHaveLength(3);
  });

  it("generates and SHA-256 hashes secure invitation tokens", async () => {
    const token = generateInviteToken();
    expect(token.length).toBe(48);
    const hash = await sha256Hex(token);
    expect(hash.length).toBe(64);
    expect(hash).not.toBe(token);
  });
});

describe("SQL migrations 0001 & 0002 security guarantees", () => {
  const sql0001 = fs.readFileSync(
    path.resolve(process.cwd(), "supabase/migrations/0001_gymcare_auth_rls_operations.sql"),
    "utf8",
  );
  const sql0002 = fs.readFileSync(
    path.resolve(
      process.cwd(),
      "supabase/migrations/0002_gymcare_v5_payments_qr_notifications.sql",
    ),
    "utf8",
  );

  it("enforces append-only audit_logs with trigger and revoke", () => {
    expect(sql0001).toContain("REVOKE UPDATE, DELETE ON public.audit_logs");
    expect(sql0001).toContain("CREATE TRIGGER audit_logs_immutable_trigger");
    expect(sql0001).toContain("audit_logs is append-only");
  });

  it("prevents duplicate global super_admin assignments and forces pending approval", () => {
    expect(sql0001).toContain(
      "CREATE UNIQUE INDEX IF NOT EXISTS user_roles_unique_super_admin_idx",
    );
    expect(sql0001).toContain("'pending', v_uid");
    expect(sql0001).toContain("Only Platform Super Admin can update gym approval status");
  });

  it("protects member records with member-scoped RLS and safe bootstrap", () => {
    expect(sql0001).toContain("user_id = (SELECT auth.uid())");
    expect(sql0001).toContain("app.admin_bootstrap_secret");
    expect(sql0001).not.toMatch(/password\s*=\s*['"][^'"]+['"]/i);
  });

  it("enforces idempotent payments, server-side QR verification, and suspended-gym write blocks", () => {
    expect(sql0002).toContain("idempotency_key text NOT NULL UNIQUE");
    expect(sql0002).toContain("CREATE OR REPLACE FUNCTION public.record_payment");
    expect(sql0002).toContain("CREATE OR REPLACE FUNCTION public.verify_and_checkin_qr");
    expect(sql0002).toContain("CREATE TABLE IF NOT EXISTS public.notifications");
    expect(sql0002).toContain("CREATE TABLE IF NOT EXISTS public.automation_runs");
    expect(sql0002).toContain("members_insert_approved_owner");
    expect(sql0002).toContain("subscriptions_insert_approved_owner");
    expect(sql0002).toContain("public.is_gym_approved(gym_id)");
  });
});

describe("GymCare v9 security hardening & regression tests", () => {
  it("neutralizes spreadsheet formula injection in CSV exports while preserving normal numbers", async () => {
    const { escapeCsvCell } = await import("@/lib/gymcare");
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("\"'=CMD|' /C calc'!A0\"");
    expect(escapeCsvCell("+1+1")).toBe("\"'" + '+1+1"');
    expect(escapeCsvCell("@SUM(A1:A2)")).toBe('"\'@SUM(A1:A2)"');
    expect(escapeCsvCell('-HYPERLINK("http://evil")')).toBe('"\'-HYPERLINK(""http://evil"")"');
    expect(escapeCsvCell(-42.5)).toBe('"-42.5"');
    expect(escapeCsvCell("Normal Member")).toBe('"Normal Member"');
  });

  it("validates IANA timezones and formats timestamps in gym timezone", async () => {
    const { isValidTimezone, time } = await import("@/lib/gymcare");
    expect(isValidTimezone("UTC")).toBe(true);
    expect(isValidTimezone("Asia/Kolkata")).toBe(true);
    expect(isValidTimezone("America/New_York")).toBe(true);
    expect(isValidTimezone("Mars/Olympus")).toBe(false);
    expect(isValidTimezone("")).toBe(false);

    // 10:00 UTC = 3:30 PM in Asia/Kolkata (+05:30)
    expect(time("2026-12-24T10:00:00Z", "Asia/Kolkata")).toContain("3:30");
    // Invalid timezone safely falls back to UTC (10:00 AM)
    expect(time("2026-12-24T10:00:00Z", "Invalid/Zone")).toContain("10:00");
  });

  it("toggles plan active status and marks in-app notifications as read", async () => {
    const { togglePlanActive, markNotificationRead, getNotifications } =
      await import("@/lib/gymcare");
    const s0 = seed("apex");
    const firstPlan = getPlans(s0, "apex")[0]!;
    expect(firstPlan.isActive).toBe(true);

    const s1 = togglePlanActive(s0, "apex", firstPlan.id);
    expect(getPlans(s1, "apex").find((p) => p.id === firstPlan.id)?.isActive).toBe(false);

    const notifs = getNotifications(s1, "apex", DEMO_DAY);
    expect(notifs.length).toBeGreaterThan(0);
    expect(notifs[0]!.read).toBe(false);
    const s2 = markNotificationRead(s1, "apex", notifs[0]!.id, DEMO_DAY);
    expect(getNotifications(s2, "apex", DEMO_DAY)[0]!.read).toBe(true);
  });

  it("never injects fictional demo plans or trainers when isLive is true", () => {
    const emptyLive = {
      gymName: "Live Gym",
      timezone: "Asia/Kolkata",
      members: [],
      plans: [],
      trainers: [],
      attendance: [],
      activity: [],
      rules: [],
    };
    expect(getPlans(emptyLive, "live-gym-1", true)).toEqual([]);
    expect(getTrainers(emptyLive, "live-gym-1", true)).toEqual([]);
    expect(getPlans(emptyLive, "apex", false).length).toBeGreaterThan(0);
    expect(getTrainers(emptyLive, "apex", false).length).toBeGreaterThan(0);
  });
});
