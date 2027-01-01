import { expect, test } from "@playwright/test";

const CHECK_ROUTES = [
  "/",
  "/members",
  "/memberships",
  "/attendance",
  "/reports",
  "/settings",
  "/auth",
];

test.describe("E. Responsive UI & F. Accessibility Quality Checks", () => {
  for (const route of CHECK_ROUTES) {
    test(`no horizontal overflow and accessible controls on ${route}`, async ({ page }) => {
      await page.goto(route, { waitUntil: "networkidle" });
      await page.waitForTimeout(200);

      // 1. Zero horizontal overflow
      const layout = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        layout.scrollWidth,
        `Horizontal overflow on ${route} (${layout.scrollWidth} > ${layout.innerWidth})`,
      ).toBeLessThanOrEqual(layout.innerWidth);

      // 2. Accessibility checks: accessible button names, form labels, image alt, heading presence
      const a11y = await page.evaluate(() => {
        const unlabeledButtons: string[] = [];
        for (const btn of Array.from(document.querySelectorAll("button"))) {
          const rect = btn.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          const label =
            btn.getAttribute("aria-label") ||
            btn.getAttribute("aria-labelledby") ||
            btn.textContent?.trim() ||
            "";
          if (!label) unlabeledButtons.push(btn.outerHTML.slice(0, 80));
        }

        const unlabeledInputs: string[] = [];
        for (const input of Array.from(document.querySelectorAll("input, textarea, select"))) {
          const rect = input.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          const hasLabel =
            Boolean(input.getAttribute("aria-label")) ||
            Boolean(input.closest("label")) ||
            Boolean(input.id && document.querySelector(`label[for="${input.id}"]`));
          if (!hasLabel) unlabeledInputs.push(input.outerHTML.slice(0, 80));
        }

        const missingAltImgs = Array.from(document.querySelectorAll("img"))
          .filter((img) => !img.hasAttribute("alt"))
          .map((img) => img.src);

        const h1Count = document.querySelectorAll("h1").length;

        // Contrast check between body text and canvas/body background
        function parseRgb(str: string): [number, number, number] {
          const m = str.match(/\d+/g);
          return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [0, 0, 0];
        }
        function luminance([r, g, b]: [number, number, number]) {
          const [rs, gs, bs] = [r, g, b].map((c) => {
            const v = c / 255;
            return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
          });
          return 0.2126 * rs! + 0.7152 * gs! + 0.0722 * bs!;
        }
        const fg = parseRgb(getComputedStyle(document.body).color);
        const bg = parseRgb(getComputedStyle(document.body).backgroundColor);
        const l1 = Math.max(luminance(fg), luminance(bg));
        const l2 = Math.min(luminance(fg), luminance(bg));
        const contrastRatio = (l1 + 0.05) / (l2 + 0.05);

        return {
          unlabeledButtons,
          unlabeledInputs,
          missingAltImgs,
          h1Count,
          contrastRatio,
        };
      });

      expect(a11y.h1Count, `Expected h1 on ${route}`).toBeGreaterThanOrEqual(1);
      expect(a11y.unlabeledButtons, `Unlabeled buttons on ${route}`).toEqual([]);
      expect(a11y.unlabeledInputs, `Unlabeled inputs on ${route}`).toEqual([]);
      expect(a11y.missingAltImgs, `Images missing alt on ${route}`).toEqual([]);
      expect(a11y.contrastRatio, `Primary text contrast on ${route}`).toBeGreaterThanOrEqual(4.5);
    });
  }

  test("keyboard Tab navigation moves focus to interactive controls on Dashboard", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await page.keyboard.press("Tab");
    const activeTag = await page.evaluate(() => document.activeElement?.tagName ?? "");
    expect(["A", "BUTTON", "INPUT"]).toContain(activeTag);
  });
});
