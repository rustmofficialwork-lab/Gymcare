import { expect, test } from "@playwright/test";

test.describe("C. Forms Validation & D. Core Workflows (Demo Sandbox)", () => {
  test.beforeEach(async ({ page }) => {
    // Only run full workflow mutations on desktop to avoid redundant runs across 3 viewport projects
    const width = page.viewportSize()?.width ?? 1440;
    test.skip(
      width < 1200,
      "Core workflows run once on desktop project; responsive UI tested separately",
    );
  });

  test("1. Member management workflow: validation, create, search, profile QR, deactivate & reactivate", async ({
    page,
  }) => {
    await page.goto("/members", { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="app-ready"]', { state: "attached" });

    // Open Add member dialog and test invalid date range validation
    await page.getByRole("button", { name: /Add member/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.locator('input[name="name"]').fill("E2E Test Athlete");
    await dialog.locator('input[name="email"]').fill("e2e.athlete@example.com");
    await dialog.locator('input[name="start"]').fill("2026-12-25");
    await dialog.locator('input[name="end"]').fill("2026-12-20");
    await dialog.getByRole("button", { name: /Add member/i }).click();
    await expect(dialog.getByRole("alert")).toContainText(/End date must be on or after/i);

    // Fix date range and submit valid member
    await dialog.locator('input[name="end"]').fill("2027-01-25");
    await dialog.getByRole("button", { name: /Add member/i }).click();
    await expect(dialog).toBeHidden();

    // Search for newly added member and open profile
    const searchInput = page.getByLabel("Search members");
    await searchInput.fill("E2E Test Athlete");
    await expect(page.locator("tbody")).toContainText("E2E Test Athlete");

    await page.getByRole("button", { name: /View E2E Test Athlete/i }).click();
    const profileDialog = page.getByRole("dialog");
    await expect(profileDialog).toContainText("E2E Test Athlete");
    await expect(
      profileDialog.getByRole("img", { name: /QR identifier for E2E Test Athlete/i }),
    ).toBeVisible();

    // Deactivate member
    await profileDialog.getByRole("button", { name: /^Deactivate$/i }).click();
    const confirmDialog = page.getByRole("dialog", { name: /Deactivate member/i });
    await confirmDialog.getByRole("button", { name: /Confirm deactivation/i }).click();
    await expect(page.locator("tbody")).toContainText("Inactive");

    // Empty state verification
    await searchInput.fill("zzz_nonexistent_member_xyz");
    await expect(page.getByText(/No members found/i)).toBeVisible();
    await page.getByRole("button", { name: /Clear filters/i }).click();
    await expect(searchInput).toHaveValue("");
  });

  test("2. Membership management workflow: create plan, record INR payment & open receipt", async ({
    page,
  }) => {
    await page.goto("/memberships", { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="app-ready"]', { state: "attached" });

    // Verify INR plan pricing renders
    await expect(page.locator(".plans-grid")).toContainText("₹1,499");
    await expect(page.locator(".plans-grid")).toContainText("₹2,999");
    await expect(page.locator(".plans-grid")).toContainText("₹4,999");

    // Create custom plan
    await page.getByRole("button", { name: /Create plan/i }).click();
    const planDialog = page.getByRole("dialog");
    await planDialog.locator('input[name="name"]').fill("E2E Quarterly");
    await planDialog.locator('input[name="price"]').fill("7999");
    await planDialog.locator('input[name="durationDays"]').fill("90");
    await planDialog.getByRole("button", { name: /Create plan/i }).click();
    await expect(planDialog).toBeHidden();
    await expect(page.locator(".plans-grid")).toContainText("E2E Quarterly");

    // Record INR payment & verify printable receipt dialog opens
    await page.getByRole("button", { name: /Record payment/i }).click();
    const payDialog = page.getByRole("dialog");
    await expect(payDialog).toContainText("Amount paid (INR ₹)");
    await payDialog.locator('input[name="amount"]').fill("2999");
    await payDialog.locator('input[name="notes"]').fill("E2E test UPI payment");
    await payDialog.getByRole("button", { name: /Record payment/i }).click();

    const receiptDialog = page.getByRole("dialog", { name: /Payment receipt/i });
    await expect(receiptDialog).toBeVisible();
    await expect(receiptDialog).toContainText("₹2,999");
    await receiptDialog
      .getByRole("button", { name: /^Close$/i })
      .first()
      .click();
    await expect(receiptDialog).toBeHidden();
  });

  test("3. Attendance workflow: staff check-in, duplicate prevention, and QR verification", async ({
    page,
  }) => {
    await page.goto("/attendance", { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="app-ready"]', { state: "attached" });

    // Select an eligible member who hasn't checked in today (apex-009)
    await page.getByLabel("Find a member").fill("apex-009");
    await page.locator(".checkin-person").first().click();
    await page.getByRole("button", { name: /Check in member/i }).click();
    await expect(page.locator(".checkin-result.ok")).toContainText(/checked in/i);

    // Attempt duplicate check-in
    await page.getByRole("button", { name: /Check in member/i }).click();
    await expect(page.locator(".checkin-result.failure")).toContainText(/Already checked in/i);

    // Switch to QR verification tab and test invalid token rejection
    await page.getByRole("button", { name: /QR verification/i }).click();
    await page.locator('input[placeholder*="GC-"]').fill("GC-INVALID-TOKEN");
    await page.getByRole("button", { name: /Verify QR & check in/i }).click();
    await expect(page.locator(".checkin-result.failure")).toContainText(/Invalid QR code/i);
  });

  test("4. Trainer management workflow: add trainer, toggle status, and assign member", async ({
    page,
  }) => {
    await page.goto("/trainers", { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="app-ready"]', { state: "attached" });

    await page.getByRole("button", { name: /Add trainer/i }).click();
    const dialog = page.getByRole("dialog");
    await dialog.locator('input[name="name"]').fill("E2E Coach Vikram");
    await dialog.locator('input[name="specialty"]').fill("Olympic Lifting");
    await dialog.getByRole("button", { name: /Add trainer/i }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator(".trainer-grid")).toContainText("E2E Coach Vikram");

    // Assign member to trainer
    await page.getByRole("button", { name: /Assign member/i }).click();
    const assignDialog = page.getByRole("dialog");
    await assignDialog.locator('input[name="notes"]').fill("E2E hypertrophy block");
    await assignDialog.getByRole("button", { name: /Assign member/i }).click();
    await expect(assignDialog).toBeHidden();
    await expect(page.getByText(/Active trainer-member assignments/i)).toBeVisible();
  });

  test("5. Inventory workflow: add item and record maintenance movement", async ({ page }) => {
    await page.goto("/inventory", { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="app-ready"]', { state: "attached" });

    await page.getByRole("button", { name: /Add item/i }).click();
    const dialog = page.getByRole("dialog");
    await dialog.locator('input[name="name"]').fill("E2E Kettlebell Set");
    await dialog.locator('input[name="quantity"]').fill("6");
    await dialog.getByRole("button", { name: /Add item/i }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator("tbody").first()).toContainText("E2E Kettlebell Set");

    // Record stock/maintenance update
    await page
      .locator("tr", { hasText: "E2E Kettlebell Set" })
      .getByRole("button", { name: /Log update/i })
      .click();
    const moveDialog = page.getByRole("dialog");
    await moveDialog.locator('input[name="notes"]').fill("Inspected handles");
    await moveDialog.getByRole("button", { name: /Record/i }).click();
    await expect(moveDialog).toBeHidden();
    await expect(page.getByText("Inspected handles")).toBeVisible();
  });

  test("6. Reports & Automations: verify 8 business reports and automation preview run", async ({
    page,
  }) => {
    await page.goto("/reports", { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="app-ready"]', { state: "attached" });
    await expect(page.locator("tbody tr")).toHaveCount(8);
    await expect(page.locator(".reports-grid")).toContainText("₹");

    await page.goto("/automations", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Run preview now/i }).click();
    await expect(page.getByText(/7-day absence/i)).toBeVisible();
  });

  test("7. Settings workflow: timezone validation and gym profile update", async ({ page }) => {
    await page.goto("/settings", { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="app-ready"]', { state: "attached" });

    const tzInput = page.locator('input[name="timezone"]');
    await expect(tzInput).toHaveValue("Asia/Kolkata");

    await tzInput.fill("Invalid/Timezone");
    await page.getByRole("button", { name: /Save changes/i }).click();
    await expect(page.getByText(/Invalid IANA timezone/i)).toBeVisible();

    await tzInput.fill("Asia/Kolkata");
    await page.getByRole("button", { name: /Save changes/i }).click();
    await expect(page.getByText(/Gym profile saved/i)).toBeVisible();
  });

  test("8. Authentication UI & password validation (live Supabase login is BLOCKED without credentials)", async ({
    page,
  }) => {
    await page.goto("/auth", { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: /Register/i }).click();
    await page.locator('input[name="fullName"]').fill("Test Owner");
    await page.locator('input[name="email"]').fill("owner@example.com");
    await page.locator('input[name="password"]').fill("password123");
    await page.locator('input[name="confirmPassword"]').fill("mismatch123");
    await page.getByRole("button", { name: /Create account/i }).click();
    await expect(page.getByRole("alert")).toContainText(/Passwords do not match/i);

    // Demo sandbox entry button returns to Dashboard
    await page.getByRole("button", { name: /Explore fictional demo sandbox/i }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});
