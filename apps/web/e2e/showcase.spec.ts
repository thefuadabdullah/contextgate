import { test, expect } from "@playwright/test";

/**
 * Critical journey E2E.
 * Requires API + web + seeded DB to be running:
 *   pnpm db:setup && pnpm --filter @contextgate/api dev
 *   pnpm --filter @contextgate/web dev
 */
test.describe("ContextGate showcase", () => {
  test("login page renders demo accounts", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.getByText("agent@acme.demo")).toBeVisible();
  });

  test("agent can sign in and open assistant", async ({ page }) => {
    test.skip(
      !process.env.E2E_FULL,
      "Set E2E_FULL=1 with running stack for full journey",
    );
    await page.goto("/login");
    await page.getByLabel("Email").fill("agent@acme.demo");
    await page.getByLabel("Password").fill("demo1234!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Assistant" })).toBeVisible({
      timeout: 30_000,
    });
  });
});
