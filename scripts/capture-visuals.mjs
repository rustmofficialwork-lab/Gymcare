import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const stage = process.argv[2] ?? "before";
const baseUrl = process.argv[3] ?? "https://gymcare-ai.vercel.app";
const outDir = path.resolve(process.cwd(), "docs/visual-regression", stage);

const viewports = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
];

const routes = [
  { slug: "dashboard", path: "/" },
  { slug: "members", path: "/members" },
  { slug: "memberships", path: "/memberships" },
  { slug: "attendance", path: "/attendance" },
  { slug: "trainers", path: "/trainers" },
  { slug: "inventory", path: "/inventory" },
  { slug: "automations", path: "/automations" },
  { slug: "reports", path: "/reports" },
  { slug: "activity", path: "/activity" },
  { slug: "settings", path: "/settings" },
  { slug: "auth", path: "/auth" },
  { slug: "reset-password", path: "/reset-password" },
];

fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROME_PATH ?? "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
});

const summary = [];

for (const vp of viewports) {
  const vpDir = path.join(outDir, vp.name);
  fs.mkdirSync(vpDir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const page = await context.newPage();

  for (const r of routes) {
    const url = `${baseUrl.replace(/\/$/, "")}${r.path}`;
    const consoleErrors = [];
    page.removeAllListeners("console");
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
    await page.waitForTimeout(350);

    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      h1FontSize: document.querySelector("h1")
        ? getComputedStyle(document.querySelector("h1")).fontSize
        : null,
    }));

    const filePath = path.join(vpDir, `${r.slug}.png`);
    await page.screenshot({ path: filePath, fullPage: false });

    summary.push({
      stage,
      viewport: vp.name,
      route: r.path,
      status: resp?.status() ?? 0,
      overflowPx: Math.max(0, metrics.scrollWidth - metrics.innerWidth),
      scrollWidth: metrics.scrollWidth,
      innerWidth: metrics.innerWidth,
      consoleErrors: consoleErrors.length,
      file: path.relative(process.cwd(), filePath),
    });
  }
  await context.close();
}

await browser.close();
fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(summary, null, 2));
console.log(`Captured ${summary.length} screenshots into ${outDir}`);
