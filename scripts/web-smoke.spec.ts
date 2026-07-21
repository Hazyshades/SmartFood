import { expect, test } from "@playwright/test";

const smokeWebUrl = process.env.SMOKE_WEB_URL ?? "http://127.0.0.1:4173";

test("renders a seeded product and opens its detail", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto(smokeWebUrl, { waitUntil: "networkidle" });

  const card = page.getByTestId("product-card").first();
  await expect(card).toBeVisible();
  const productName = await card.getByRole("heading", { level: 3 }).textContent();
  expect(productName).toBeTruthy();

  await card.click();
  const detail = page.getByTestId("product-detail");
  await expect(detail).toBeVisible();
  await expect(detail).toContainText(productName!);
  expect(consoleErrors).toEqual([]);
});
