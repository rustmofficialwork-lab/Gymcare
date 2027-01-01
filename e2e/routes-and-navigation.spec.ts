import { expect, test } from "@playwright/test";

const ALL_ROUTES = [
  { path: "/", heading: /Welcome back/i },
  { path: "/members", heading: /^Members$/i },
  { path: "/memberships", heading: /^Memberships$/i },
  { path: "/attendance", heading: /^Attendance$/i },
  { path: "/trainers", heading: /^Trainers$/i },
  { path: "/inventory", heading: /^Inventory$/i },
  { path: "/automations", heading: /^Automations$/i },
  { path: "/reports", heading: /^Reports$/i },
  { path: "/activity", heading: /^Activity$/i },
  { path: "/settings", heading: /^Settings$/i },
  { path: "/auth", heading: /Sign in to your gym/i },
  { path: "/reset-password", heading: /Choose a new password/i },
];

test.describe("A. Route Testing", () => {
  for (const route of ALL_ROUTES) {
    test(`loads ${route.path} with HTTP 200, expected heading, and zero console/page errors`, async ({
      page,
    }) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
      page.on("pageerror", (err) => pageErrors.push(String(err)));

      const response = await page.goto(route.path, { waitUntil: "networkidle" });
      expect(response?.status(), `HTTP status for ${route.path}`).toBeLessThan(400);

      await expect(page.locator("h1").first()).toBeVisible();
      await expect(page.locator("h1").first()).toHaveText(route.heading);

      expect(consoleErrors, `Console errors on ${route.path}`).toEqual([]);
      expect(pageErrors, `Page errors on ${route.path}`).toEqual([]);
    });
  }
});

test.describe("B. Navigation Testing", () => {
  test("sidebar navigation, active state, and browser back/forward work", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="app-ready"]', { state: "attached" });

    const navTargets = [
      { label: "Members", path: "/members" },
      { label: "Memberships", path: "/memberships" },
      { label: "Attendance", path: "/attendance" },
      { label: "Trainers", path: "/trainers" },
      { label: "Inventory", path: "/inventory" },
      { label: "Automations", path: "/automations" },
      { label: "Reports", path: "/reports" },
      { label: "Activity", path: "/activity" },
      { label: "Settings", path: "/settings" },
    ];

    for (const target of navTargets) {
      if (isMobile || (page.viewportSize()?.width ?? 1440) <= 900) {
        await page.getByRole("button", { name: "Open navigation" }).click();
        await expect(page.locator("aside.sidebar.is-open")).toBeVisible();
      }

      const navLink = page.locator(`aside.sidebar nav a[href="${target.path}"]`);
      await navLink.click();
      await expect(page).toHaveURL(new RegExp(`${target.path}$`));
      await expect(navLink).toHaveAttribute("aria-current", "page");
    }

    // Verify browser Back & Forward navigation
    await page.goBack();
    await expect(page).toHaveURL(/\/activity$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/settings$/);
  });

  test("mobile navigation drawer opens and closes via close button", async ({ page }) => {
    const width = page.viewportSize()?.width ?? 1440;
    test.skip(width > 900, "Drawer toggle applies to tablet/mobile viewports (<= 900px)");

    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="app-ready"]', { state: "attached" });

    const openBtn = page.getByRole("button", { name: "Open navigation" });
    await expect(openBtn).toBeVisible();
    await openBtn.click();

    await expect(page.locator("aside.sidebar.is-open")).toBeVisible();
    await page.locator("aside.sidebar .sidebar-close").click();
    await expect(page.locator("aside.sidebar.is-open")).toHaveCount(0);
  });
});
