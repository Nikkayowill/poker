import { LEGAL_DOCUMENTS, LEGAL_DOCUMENT_SLUGS } from "@/lib/legal/documents";
import { expect, test } from "./fixtures";

test("players can reach privacy and deletion from the legal index on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/legal");
  await page.getByRole("link", { name: /Privacy Policy/ }).click();
  await expect(page.getByRole("heading", { name: "Cookies and device storage" })).toBeVisible();
  await expect(page.locator("time")).toHaveAttribute("datetime", LEGAL_DOCUMENTS.privacy_policy.updated);
  await page.getByRole("link", { name: "Request account deletion" }).click();
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await page.getByRole("link", { name: "monthly support cancellation steps" }).click();
  await expect(page.getByRole("link", { name: "Manage monthly support" })).toHaveAttribute("href", "/store");
});

test("an existing supporter can manage billing while updated purchase documents are pending", async ({ page }) => {
  await page.route("**/api/stripe/tiers", (route) => route.fulfill({
    json: {
      membership: { tierKey: "supporter", status: "active" },
      options: [],
      pendingDocuments: LEGAL_DOCUMENT_SLUGS.map((slug) => LEGAL_DOCUMENTS[slug]),
    },
  }));
  await page.goto("/store");
  await expect(page.getByRole("button", { name: "Manage membership" })).toBeEnabled();
  await expect(page.getByRole("checkbox")).toHaveCount(LEGAL_DOCUMENT_SLUGS.length);
  await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeDisabled();
  await expect(page.getByText(LEGAL_DOCUMENTS.privacy_policy.body[0])).toBeVisible();
});
