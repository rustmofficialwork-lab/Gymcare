import { supabase } from "@/integrations/supabase/client";
import {
  addDays,
  generateInviteToken,
  generateMemberQrToken,
  sha256Hex,
  todayIsoUtc,
  type Activity,
  type Attendance,
  type AutomationRun,
  type ContactChannel,
  type EquipmentCondition,
  type FollowupOutcome,
  type InventoryItem,
  type InventoryMovement,
  type Invitation,
  type Member,
  type NotificationItem,
  type PaymentMethod,
  type PaymentRecord,
  type PaymentStatus,
  type Plan,
  type RetentionFollowup,
  type Rule,
  type Trainer,
  type TrainerAssignment,
  type Workspace,
} from "./gymcare";

function mapPaymentStatus(raw: string | null | undefined): PaymentStatus {
  const val = (raw ?? "due").toLowerCase();
  if (val === "paid") return "Paid";
  if (val === "partial") return "Partial";
  if (val === "overdue") return "Overdue";
  return "Due";
}

async function appendAuditLog(
  gymId: string,
  action: string,
  entityType: string,
  entityId?: string,
) {
  const { data: userData } = await supabase.auth.getUser();
  const actorId = userData.user?.id ?? null;
  await supabase.from("audit_logs").insert({
    gym_id: gymId,
    actor_id: actorId,
    action,
    entity_type: entityType,
    entity_id: entityId ?? null,
  });
}

export async function loadLiveWorkspace(gymId: string): Promise<Workspace> {
  const [
    { data: gymRow, error: gymErr },
    { data: memberRows },
    { data: planRows },
    { data: subRows },
    { data: attendanceRows },
    { data: staffRows },
    { data: ruleRows },
    { data: auditRows },
    { data: consentRows },
    { data: inviteRows },
    { data: paymentRows },
    { data: notificationRows },
    { data: runRows },
    { data: followupRows },
    { data: assignmentRows },
    { data: inventoryRows },
    { data: movementRows },
  ] = await Promise.all([
    supabase.from("gyms").select("*").eq("id", gymId).single(),
    supabase
      .from("members")
      .select("*")
      .eq("gym_id", gymId)
      .order("created_at", { ascending: false }),
    supabase.from("membership_plans").select("*").eq("gym_id", gymId).order("price_cents"),
    supabase
      .from("member_subscriptions")
      .select("*")
      .eq("gym_id", gymId)
      .order("ends_on", { ascending: false }),
    supabase
      .from("attendance")
      .select("*")
      .eq("gym_id", gymId)
      .order("checked_in_at", { ascending: false })
      .limit(500),
    supabase.from("staff").select("*").eq("gym_id", gymId).order("created_at"),
    supabase.from("automation_rules").select("*").eq("gym_id", gymId).order("threshold_days"),
    supabase
      .from("audit_logs")
      .select("*")
      .eq("gym_id", gymId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("consent_records")
      .select("*")
      .eq("gym_id", gymId)
      .order("recorded_at", { ascending: false }),
    supabase
      .from("invitations")
      .select("*")
      .eq("gym_id", gymId)
      .order("created_at", { ascending: false }),
    supabase
      .from("payments")
      .select("*")
      .eq("gym_id", gymId)
      .order("created_at", { ascending: false })
      .limit(300),
    supabase
      .from("notifications")
      .select("*")
      .eq("gym_id", gymId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("automation_runs")
      .select("*")
      .eq("gym_id", gymId)
      .order("executed_at", { ascending: false })
      .limit(100),
    supabase
      .from("retention_followups")
      .select("*")
      .eq("gym_id", gymId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("trainer_assignments")
      .select("*")
      .eq("gym_id", gymId)
      .order("assigned_at", { ascending: false })
      .limit(300),
    supabase.from("inventory_items").select("*").eq("gym_id", gymId).order("name"),
    supabase
      .from("inventory_movements")
      .select("*")
      .eq("gym_id", gymId)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  if (gymErr || !gymRow) {
    throw new Error(gymErr?.message ?? "Unable to load live gym workspace from Supabase.");
  }

  const planById = new Map((planRows ?? []).map((p) => [p.id, p]));
  const latestSubByMember = new Map<
    string,
    typeof subRows extends (infer T)[] | null ? T : never
  >();
  for (const s of subRows ?? []) {
    if (!latestSubByMember.has(s.member_id)) latestSubByMember.set(s.member_id, s);
  }
  const latestVisitByMember = new Map<string, string>();
  for (const a of attendanceRows ?? []) {
    if (!latestVisitByMember.has(a.member_id))
      latestVisitByMember.set(a.member_id, a.attendance_day);
  }
  const latestConsentByMember = new Map<string, boolean>();
  for (const c of consentRows ?? []) {
    if (!latestConsentByMember.has(c.member_id)) latestConsentByMember.set(c.member_id, c.granted);
  }

  const today = todayIsoUtc();

  const members: Member[] = (memberRows ?? []).map((m) => {
    const sub = latestSubByMember.get(m.id);
    const plan = sub ? planById.get(sub.plan_id) : undefined;
    const contactRaw = m.contact_preference;
    const contact: ContactChannel =
      contactRaw === "Email" || contactRaw === "WhatsApp" ? contactRaw : "None";
    return {
      id: m.id,
      gym_id: m.gym_id,
      name: m.name,
      email: m.email ?? "",
      phone: m.phone ?? "",
      plan: plan?.name ?? "Unassigned",
      start: sub?.starts_on ?? m.joined_on ?? today,
      end: sub?.ends_on ?? m.joined_on ?? today,
      payment: mapPaymentStatus(sub?.payment_status),
      contact,
      consent: latestConsentByMember.get(m.id) ?? false,
      lastVisit: latestVisitByMember.get(m.id) ?? m.joined_on ?? today,
      isActive: m.is_active,
      qrToken: m.qr_token ?? generateMemberQrToken(m.gym_id, m.id),
      ...(m.notes ? { notes: m.notes } : {}),
    };
  });

  const memberNameById = new Map(members.map((m) => [m.id, m.name]));

  const plans: Plan[] = (planRows ?? []).map((p) => ({
    id: p.id,
    gym_id: p.gym_id,
    name: p.name,
    price: Math.round(p.price_cents / 100),
    durationDays: p.duration_days,
    description: p.description || "Gym membership plan",
    features: ["Gym floor access", "Member check-in"],
    isActive: p.is_active,
  }));

  const payments: PaymentRecord[] = (paymentRows ?? []).map((p) => ({
    id: p.id,
    gym_id: p.gym_id,
    member_id: p.member_id,
    memberName: memberNameById.get(p.member_id) ?? p.member_id,
    amount: p.amount_cents / 100,
    amountDue: p.amount_due_cents / 100,
    currency: p.currency,
    method: (p.method as PaymentMethod) ?? "cash",
    status: mapPaymentStatus(p.status),
    receiptNumber: p.receipt_number,
    idempotencyKey: p.idempotency_key,
    ...(p.notes ? { notes: p.notes } : {}),
    paidAt: p.paid_at,
    createdAt: p.created_at,
  }));

  const notifications: NotificationItem[] = (notificationRows ?? []).map((n) => ({
    id: n.id,
    gym_id: n.gym_id,
    ...(n.member_id ? { member_id: n.member_id } : {}),
    type: n.type === "expiry" || n.type === "payment" || n.type === "absence" ? n.type : "system",
    title: n.title,
    message: n.message,
    read: Boolean(n.read_at),
    createdAt: n.created_at,
  }));

  const automationRuns: AutomationRun[] = (runRows ?? []).map((r) => ({
    id: r.id,
    gym_id: r.gym_id,
    thresholdDays: r.threshold_days ?? 7,
    triggerType:
      r.trigger_type === "scheduled" || r.trigger_type === "retry"
        ? r.trigger_type
        : "manual_preview",
    status:
      r.status === "queued" ||
      r.status === "sent" ||
      r.status === "failed" ||
      r.status === "skipped"
        ? r.status
        : "preview",
    targetCount: r.target_count,
    retryCount: r.retry_count,
    ...(r.error_message ? { errorMessage: r.error_message } : {}),
    executedAt: r.executed_at,
  }));

  const retentionFollowups: RetentionFollowup[] = (followupRows ?? []).map((f) => ({
    id: f.id,
    gym_id: f.gym_id,
    member_id: f.member_id,
    memberName: memberNameById.get(f.member_id) ?? f.member_id,
    riskLevel: f.risk_level === "high" || f.risk_level === "medium" ? f.risk_level : "low",
    riskReasons: f.risk_reasons ?? [],
    suggestedAction: f.suggested_action,
    outcome: (f.outcome as FollowupOutcome) ?? "pending",
    ...(f.notes ? { notes: f.notes } : {}),
    createdAt: f.created_at,
    updatedAt: f.updated_at,
  }));

  const trainerAssignments: TrainerAssignment[] = (assignmentRows ?? []).map((ta) => ({
    id: ta.id,
    gym_id: ta.gym_id,
    staff_id: ta.staff_id,
    member_id: ta.member_id,
    assignedAt: ta.assigned_at,
    unassignedAt: ta.unassigned_at,
    ...(ta.notes ? { notes: ta.notes } : {}),
  }));

  const activeAssignCount = new Map<string, number>();
  for (const ta of trainerAssignments) {
    if (!ta.unassignedAt) {
      activeAssignCount.set(ta.staff_id, (activeAssignCount.get(ta.staff_id) ?? 0) + 1);
    }
  }

  const trainers: Trainer[] = (staffRows ?? []).map((s) => ({
    id: s.id,
    gym_id: s.gym_id,
    name: s.name,
    email: s.email ?? "",
    specialty: s.specialty ?? "General fitness",
    schedule: s.schedule ?? "Flexible",
    assignedMembers: activeAssignCount.get(s.id) ?? 0,
    isActive: s.is_active,
  }));

  const inventory: InventoryItem[] = (inventoryRows ?? []).map((item) => ({
    id: item.id,
    gym_id: item.gym_id,
    name: item.name,
    category: item.category,
    itemType: item.item_type === "consumable" ? "consumable" : "equipment",
    condition: (item.condition as EquipmentCondition) ?? "good",
    quantity: item.quantity,
    minQuantity: item.min_quantity,
    purchaseDate: item.purchase_date,
    lastMaintenanceDate: item.last_maintenance_date,
    nextMaintenanceDate: item.next_maintenance_date,
    ...(item.notes ? { notes: item.notes } : {}),
  }));

  const itemNameById = new Map(inventory.map((i) => [i.id, i.name]));
  const inventoryMovements: InventoryMovement[] = (movementRows ?? []).map((mv) => ({
    id: mv.id,
    gym_id: mv.gym_id,
    item_id: mv.item_id,
    itemName: itemNameById.get(mv.item_id) ?? mv.item_id,
    movementType:
      mv.movement_type === "restock" ||
      mv.movement_type === "consume" ||
      mv.movement_type === "maintenance"
        ? mv.movement_type
        : "adjustment",
    quantityDelta: mv.quantity_delta,
    ...(mv.notes ? { notes: mv.notes } : {}),
    createdAt: mv.created_at,
  }));

  const attendance: Attendance[] = (attendanceRows ?? []).map((a) => ({
    id: a.id,
    gym_id: a.gym_id,
    member_id: a.member_id,
    timestamp: a.checked_in_at,
    day: a.attendance_day,
    method:
      a.method === "QR verified"
        ? "QR verified"
        : a.method === "QR simulation"
          ? "QR simulation"
          : "Manual",
  }));

  const invitations: Invitation[] = (inviteRows ?? []).map((inv) => {
    const expired = Date.parse(inv.expires_at) < Date.now();
    return {
      id: inv.id,
      gym_id: inv.gym_id,
      email: inv.email,
      role: inv.role === "trainer" ? "trainer" : "member",
      status: inv.accepted_at ? "Accepted" : expired ? "Expired" : "Pending",
      expiresAt: inv.expires_at,
      createdAt: inv.created_at,
    };
  });

  const activity: Activity[] = (auditRows ?? []).map((row) => ({
    id: row.id,
    gym_id: row.gym_id,
    action: row.action,
    timestamp: row.created_at,
    ...(row.entity_type === "member" ||
    row.entity_type === "membership" ||
    row.entity_type === "attendance" ||
    row.entity_type === "automation" ||
    row.entity_type === "staff"
      ? { category: row.entity_type }
      : { category: "security" }),
  }));

  const existingRuleMap = new Map((ruleRows ?? []).map((r) => [r.threshold_days, r]));
  const rules: Rule[] = [3, 5, 7, 15].map((days) => {
    const found = existingRuleMap.get(days);
    return {
      days,
      enabled: found?.enabled ?? false,
      template:
        found?.template || "Hi {name}, we missed you at {gym}! Ready for your next workout?",
      scheduleLabel: found?.schedule_label || "Daily at 09:00 UTC (preview only)",
    };
  });

  return {
    gymName: gymRow.name,
    timezone: gymRow.timezone,
    members,
    plans,
    payments,
    notifications,
    automationRuns,
    retentionFollowups,
    trainerAssignments,
    inventory,
    inventoryMovements,
    trainers,
    invitations,
    attendance,
    activity,
    rules,
  };
}

// ============================================================================
// COMPLETE LIVE CRUD OPERATIONS (Members, Plans, Subscriptions, Trainers, Rules, Gym)
// ============================================================================

export async function liveUpsertMember(
  gymId: string,
  input: {
    id?: string;
    name: string;
    email: string;
    phone: string;
    planName: string;
    start: string;
    end: string;
    payment: PaymentStatus;
    contact: ContactChannel;
    consent: boolean;
    notes?: string;
  },
): Promise<{ ok: boolean; error?: string }> {
  const isEdit = Boolean(input.id);
  let memberId = input.id;

  if (isEdit && memberId) {
    const { error } = await supabase
      .from("members")
      .update({
        name: input.name.trim(),
        email: input.email.trim() || null,
        phone: input.phone.trim() || null,
        contact_preference: input.contact,
        notes: input.notes?.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", memberId)
      .eq("gym_id", gymId);
    if (error) return { ok: false, error: error.message };
  } else {
    const { data, error } = await supabase
      .from("members")
      .insert({
        gym_id: gymId,
        name: input.name.trim(),
        email: input.email.trim() || null,
        phone: input.phone.trim() || null,
        contact_preference: input.contact,
        notes: input.notes?.trim() || null,
        joined_on: input.start,
        is_active: true,
      })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: error?.message ?? "Could not create member." };
    memberId = data.id;
    await supabase
      .from("members")
      .update({ qr_token: generateMemberQrToken(gymId, memberId) })
      .eq("id", memberId)
      .eq("gym_id", gymId);
  }

  // Link or create membership subscription if matching plan exists
  const { data: planRow } = await supabase
    .from("membership_plans")
    .select("id")
    .eq("gym_id", gymId)
    .eq("name", input.planName)
    .maybeSingle();

  if (planRow && memberId) {
    if (isEdit) {
      const { data: latestSub } = await supabase
        .from("member_subscriptions")
        .select("id")
        .eq("gym_id", gymId)
        .eq("member_id", memberId)
        .order("ends_on", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestSub) {
        await supabase
          .from("member_subscriptions")
          .update({
            plan_id: planRow.id,
            starts_on: input.start,
            ends_on: input.end,
            payment_status: input.payment.toLowerCase(),
          })
          .eq("id", latestSub.id)
          .eq("gym_id", gymId);
      } else {
        await supabase.from("member_subscriptions").insert({
          gym_id: gymId,
          member_id: memberId,
          plan_id: planRow.id,
          starts_on: input.start,
          ends_on: input.end,
          payment_status: input.payment.toLowerCase(),
        });
      }
    } else {
      await supabase.from("member_subscriptions").insert({
        gym_id: gymId,
        member_id: memberId,
        plan_id: planRow.id,
        starts_on: input.start,
        ends_on: input.end,
        payment_status: input.payment.toLowerCase(),
      });
    }
  }

  if (memberId) {
    await supabase.from("consent_records").insert({
      gym_id: gymId,
      member_id: memberId,
      channel: input.contact,
      granted: input.consent,
    });
    await appendAuditLog(
      gymId,
      `${input.name.trim()} ${isEdit ? "updated" : "added as a member"}`,
      "member",
      memberId,
    );
  }

  return { ok: true };
}

export async function liveSetMemberActive(
  gymId: string,
  memberId: string,
  memberName: string,
  isActive: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase
    .from("members")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", memberId)
    .eq("gym_id", gymId);
  if (error) return { ok: false, error: error.message };
  await appendAuditLog(
    gymId,
    `${memberName} ${isActive ? "reactivated" : "deactivated"}`,
    "member",
    memberId,
  );
  return { ok: true };
}

export async function liveCreatePlan(
  gymId: string,
  input: { name: string; price: number; durationDays: number; description: string },
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase
    .from("membership_plans")
    .insert({
      gym_id: gymId,
      name: input.name.trim(),
      price_cents: Math.round(Math.max(0, input.price) * 100),
      duration_days: Math.max(1, input.durationDays),
      description: input.description.trim(),
      is_active: true,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  await appendAuditLog(
    gymId,
    `Membership plan "${input.name.trim()}" created ($${input.price}/${input.durationDays}d)`,
    "membership",
    data?.id,
  );
  return { ok: true };
}

export async function liveTogglePlanActive(
  gymId: string,
  planId: string,
  planName: string,
  nextActive: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase
    .from("membership_plans")
    .update({ is_active: nextActive })
    .eq("id", planId)
    .eq("gym_id", gymId);
  if (error) return { ok: false, error: error.message };
  await appendAuditLog(
    gymId,
    `Membership plan "${planName}" ${nextActive ? "activated" : "archived"}`,
    "membership",
    planId,
  );
  return { ok: true };
}

export async function liveUpdateMemberPaymentStatus(
  gymId: string,
  memberId: string,
  memberName: string,
  payment: PaymentStatus,
): Promise<{ ok: boolean; error?: string }> {
  const { data: latestSub } = await supabase
    .from("member_subscriptions")
    .select("id")
    .eq("gym_id", gymId)
    .eq("member_id", memberId)
    .order("ends_on", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!latestSub) {
    return { ok: false, error: "No active subscription found for this member." };
  }

  const { error } = await supabase
    .from("member_subscriptions")
    .update({ payment_status: payment.toLowerCase() })
    .eq("id", latestSub.id)
    .eq("gym_id", gymId);
  if (error) return { ok: false, error: error.message };
  await appendAuditLog(
    gymId,
    `${memberName} payment status updated to ${payment}`,
    "membership",
    latestSub.id,
  );
  return { ok: true };
}

export async function liveRenewMembership(
  gymId: string,
  memberId: string,
  memberName: string,
  planName: string,
  currentEnd: string,
  durationDays: number,
  activeDay = todayIsoUtc(),
): Promise<{ ok: boolean; error?: string }> {
  const { data: planRow } = await supabase
    .from("membership_plans")
    .select("id")
    .eq("gym_id", gymId)
    .eq("name", planName)
    .maybeSingle();
  if (!planRow) return { ok: false, error: `Plan "${planName}" not found in this gym.` };

  const base = currentEnd > activeDay ? currentEnd : activeDay;
  const nextEnd = addDays(base, Math.max(1, durationDays));

  const { data, error } = await supabase
    .from("member_subscriptions")
    .insert({
      gym_id: gymId,
      member_id: memberId,
      plan_id: planRow.id,
      starts_on: activeDay,
      ends_on: nextEnd,
      payment_status: "due",
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  await appendAuditLog(
    gymId,
    `${memberName} renewed (${planName}, +${durationDays} days)`,
    "membership",
    data?.id,
  );
  return { ok: true };
}

export async function liveAddTrainer(
  gymId: string,
  input: { name: string; email: string; specialty: string; schedule: string },
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase
    .from("staff")
    .insert({
      gym_id: gymId,
      name: input.name.trim(),
      email: input.email.trim() || null,
      specialty: input.specialty.trim() || "General fitness",
      schedule: input.schedule.trim() || "Flexible",
      role: "trainer",
      is_active: true,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  await appendAuditLog(gymId, `Trainer ${input.name.trim()} added to roster`, "staff", data?.id);
  return { ok: true };
}

export async function liveToggleTrainerActive(
  gymId: string,
  trainerId: string,
  trainerName: string,
  nextActive: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase
    .from("staff")
    .update({ is_active: nextActive })
    .eq("id", trainerId)
    .eq("gym_id", gymId);
  if (error) return { ok: false, error: error.message };
  await appendAuditLog(
    gymId,
    `Trainer ${trainerName} ${nextActive ? "reactivated" : "deactivated"}`,
    "staff",
    trainerId,
  );
  return { ok: true };
}

export async function liveAssignMemberToTrainer(
  gymId: string,
  staffId: string,
  memberId: string,
  notes?: string,
): Promise<{ ok: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("trainer_assignments")
    .insert({
      gym_id: gymId,
      staff_id: staffId,
      member_id: memberId,
      assigned_by: userData.user?.id ?? null,
      notes: notes?.trim() || null,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  await appendAuditLog(gymId, "Member assigned to trainer", "staff", data?.id);
  return { ok: true };
}

export async function liveUnassignMemberFromTrainer(
  gymId: string,
  assignmentId: string,
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase
    .from("trainer_assignments")
    .update({ unassigned_at: new Date().toISOString() })
    .eq("id", assignmentId)
    .eq("gym_id", gymId);
  if (error) return { ok: false, error: error.message };
  await appendAuditLog(gymId, "Member unassigned from trainer", "staff", assignmentId);
  return { ok: true };
}

export async function liveSaveAutomationRule(
  gymId: string,
  input: { thresholdDays: number; enabled: boolean; template: string; scheduleLabel: string },
): Promise<{ ok: boolean; error?: string }> {
  const { data: existing } = await supabase
    .from("automation_rules")
    .select("id")
    .eq("gym_id", gymId)
    .eq("threshold_days", input.thresholdDays)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("automation_rules")
      .update({
        enabled: input.enabled,
        template: input.template,
        schedule_label: input.scheduleLabel,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .eq("gym_id", gymId);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await supabase.from("automation_rules").insert({
      gym_id: gymId,
      threshold_days: input.thresholdDays,
      enabled: input.enabled,
      template: input.template,
      schedule_label: input.scheduleLabel,
      preview_only: true,
    });
    if (error) return { ok: false, error: error.message };
  }
  await appendAuditLog(
    gymId,
    `Automation rule (${input.thresholdDays}d) updated (${input.enabled ? "enabled" : "disabled"})`,
    "automation",
  );
  return { ok: true };
}

export async function liveLogAutomationRun(
  gymId: string,
  input: {
    thresholdDays: number;
    status: "preview" | "skipped";
    targetCount: number;
    errorMessage?: string;
  },
): Promise<{ ok: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  const { data: ruleRow } = await supabase
    .from("automation_rules")
    .select("id")
    .eq("gym_id", gymId)
    .eq("threshold_days", input.thresholdDays)
    .maybeSingle();

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("automation_runs")
    .insert({
      gym_id: gymId,
      rule_id: ruleRow?.id ?? null,
      threshold_days: input.thresholdDays,
      trigger_type: "manual_preview",
      status: input.status,
      target_count: input.targetCount,
      retry_count: 0,
      error_message: input.errorMessage ?? null,
      executed_by: userData.user?.id ?? null,
      completed_at: nowIso,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  await appendAuditLog(
    gymId,
    `Automation preview ran (${input.thresholdDays}d rule · ${input.status} · ${input.targetCount} targets)`,
    "automation",
    data?.id,
  );
  return { ok: true };
}

export async function liveRecordRetentionFollowup(
  gymId: string,
  input: {
    memberId: string;
    riskLevel: "high" | "medium" | "low";
    riskReasons: string[];
    suggestedAction: string;
    outcome: FollowupOutcome;
    notes?: string;
  },
): Promise<{ ok: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("retention_followups")
    .insert({
      gym_id: gymId,
      member_id: input.memberId,
      risk_level: input.riskLevel,
      risk_reasons: input.riskReasons,
      suggested_action: input.suggestedAction,
      outcome: input.outcome,
      notes: input.notes?.trim() || null,
      recorded_by: userData.user?.id ?? null,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  await appendAuditLog(
    gymId,
    `Retention follow-up recorded (${input.outcome})`,
    "automation",
    data?.id,
  );
  return { ok: true };
}

export async function liveAddInventoryItem(
  gymId: string,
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
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase
    .from("inventory_items")
    .insert({
      gym_id: gymId,
      name: input.name.trim(),
      category: input.category.trim() || "Strength",
      item_type: input.itemType,
      condition: input.condition,
      quantity: Math.max(0, input.quantity),
      min_quantity: Math.max(0, input.minQuantity),
      purchase_date: input.purchaseDate || null,
      next_maintenance_date: input.nextMaintenanceDate || null,
      notes: input.notes?.trim() || null,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  await appendAuditLog(gymId, `Inventory item "${input.name.trim()}" added`, "security", data?.id);
  return { ok: true };
}

export async function liveRecordInventoryMovement(
  gymId: string,
  input: {
    itemId: string;
    itemName: string;
    movementType: "restock" | "consume" | "maintenance" | "adjustment";
    quantityDelta: number;
    newQuantity: number;
    nextMaintenanceDate?: string;
    notes?: string;
    activeDay?: string;
  },
): Promise<{ ok: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  const { error: mvErr } = await supabase.from("inventory_movements").insert({
    gym_id: gymId,
    item_id: input.itemId,
    movement_type: input.movementType,
    quantity_delta: input.quantityDelta,
    notes: input.notes?.trim() || null,
    recorded_by: userData.user?.id ?? null,
  });
  if (mvErr) return { ok: false, error: mvErr.message };

  const updates: {
    quantity: number;
    updated_at: string;
    last_maintenance_date?: string;
    next_maintenance_date?: string | null;
    condition?: string;
  } = {
    quantity: Math.max(0, input.newQuantity),
    updated_at: new Date().toISOString(),
  };
  if (input.movementType === "maintenance") {
    updates.last_maintenance_date = input.activeDay ?? todayIsoUtc();
    updates.condition = "good";
    if (input.nextMaintenanceDate) updates.next_maintenance_date = input.nextMaintenanceDate;
  }

  const { error: itemErr } = await supabase
    .from("inventory_items")
    .update(updates)
    .eq("id", input.itemId)
    .eq("gym_id", gymId);
  if (itemErr) return { ok: false, error: itemErr.message };

  await appendAuditLog(
    gymId,
    `Inventory ${input.movementType} on "${input.itemName}" (${input.quantityDelta >= 0 ? "+" : ""}${input.quantityDelta})`,
    "security",
    input.itemId,
  );
  return { ok: true };
}

export async function liveUpdateGymProfile(
  gymId: string,
  name: string,
  timezone: string,
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase
    .from("gyms")
    .update({
      name: name.trim(),
      timezone: timezone.trim() || "UTC",
      updated_at: new Date().toISOString(),
    })
    .eq("id", gymId);
  if (error) return { ok: false, error: error.message };
  await appendAuditLog(
    gymId,
    `Gym profile updated (${name.trim()}, ${timezone.trim()})`,
    "security",
    gymId,
  );
  return { ok: true };
}

export async function liveCheckIn(
  gymId: string,
  memberId: string,
  method: "Manual" | "QR simulation" | "QR verified",
  day = todayIsoUtc(),
): Promise<{ ok: boolean; message: string }> {
  const { error } = await supabase.rpc("record_attendance_checkin", {
    p_gym_id: gymId,
    p_member_id: memberId,
    p_method: method,
    p_day: day,
  });
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Check-in verified and recorded." };
}

export async function liveVerifyQrCheckIn(
  gymId: string,
  qrToken: string,
  day = todayIsoUtc(),
): Promise<{ ok: boolean; message: string }> {
  const { error } = await supabase.rpc("verify_and_checkin_qr", {
    p_gym_id: gymId,
    p_qr_token: qrToken.trim(),
    p_day: day,
  });
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "QR code verified on server and check-in recorded." };
}

export async function liveRecordPayment(
  gymId: string,
  input: {
    memberId: string;
    amount: number;
    amountDue?: number;
    method: PaymentMethod;
    status: PaymentStatus;
    idempotencyKey: string;
    notes?: string;
  },
): Promise<{ ok: boolean; message: string; receiptNumber?: string }> {
  const { data: latestSub } = await supabase
    .from("member_subscriptions")
    .select("id")
    .eq("gym_id", gymId)
    .eq("member_id", input.memberId)
    .order("ends_on", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data, error } = await supabase.rpc("record_payment", {
    p_gym_id: gymId,
    p_member_id: input.memberId,
    p_subscription_id: latestSub?.id ?? null,
    p_amount_cents: Math.round(input.amount * 100),
    p_amount_due_cents: Math.round((input.amountDue ?? 0) * 100),
    p_method: input.method,
    p_status: input.status.toLowerCase(),
    p_idempotency_key: input.idempotencyKey,
    p_notes: input.notes?.trim() || null,
  });
  if (error || !data) {
    return { ok: false, message: error?.message ?? "Unable to record payment." };
  }
  return {
    ok: true,
    message: `Payment recorded. Receipt: ${data.receipt_number}`,
    receiptNumber: data.receipt_number,
  };
}

export async function liveMarkNotificationRead(gymId: string, id: string): Promise<void> {
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("gym_id", gymId);
}

export async function liveCreateInvitation(
  gymId: string,
  email: string,
  role: "trainer" | "member",
  invitedBy: string,
): Promise<{ ok: boolean; inviteUrl?: string; error?: string }> {
  const token = generateInviteToken();
  const tokenHash = await sha256Hex(token);
  const { error } = await supabase.from("invitations").insert({
    gym_id: gymId,
    email: email.trim().toLowerCase(),
    role,
    token_hash: tokenHash,
    invited_by: invitedBy,
    expires_at: addDays(todayIsoUtc(), 7) + "T23:59:59Z",
  });
  if (error) return { ok: false, error: error.message };
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return {
    ok: true,
    inviteUrl: `${origin}/auth?invite=${token}`,
  };
}

export async function liveAcceptInvitation(
  token: string,
): Promise<{ ok: boolean; error?: string }> {
  const tokenHash = await sha256Hex(token.trim());
  const { error } = await supabase.rpc("accept_invitation", {
    p_token_hash: tokenHash,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
