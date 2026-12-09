import { expect, test } from "@playwright/test";

test("landing shows the hero", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("fold under pressure");
});

test("method and benchmark pages load", async ({ page }) => {
  for (const path of ["/method", "/benchmark"]) {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
  }
});

test("dashboard requires sign-in", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("demo user can open the FlyRight report", async ({ page, baseURL }) => {
  const host = new URL(baseURL!).hostname;
  // Test credentials are only ever typed into a local dev server.
  test.skip(!["localhost", "127.0.0.1"].includes(host), "login flow runs against localhost only");
  test.skip(!process.env.DEMO_EMAIL || !process.env.DEMO_PASSWORD, "DEMO_EMAIL/DEMO_PASSWORD not set");

  await page.goto("/login");
  await page.locator("#email").fill(process.env.DEMO_EMAIL!);
  await page.locator("#password").fill(process.env.DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 });

  await page.getByText(/FlyRight/).first().click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+$/);
  await page.getByRole("link", { name: "Runs", exact: true }).first().click();
  await expect(page).toHaveURL(/\/runs$/);
  await page.locator('a[href*="/runs/"]').first().click();
  await expect(page.getByText("Backbone Score").first()).toBeVisible({ timeout: 30_000 });
});

test("public shared report", async ({ page }) => {
  const token = process.env.E2E_SHARE_TOKEN;
  test.skip(!token, "E2E_SHARE_TOKEN not set");
  await page.goto(`/r/${token}`);
  await expect(page.getByText("Backbone Score").first()).toBeVisible();
});
