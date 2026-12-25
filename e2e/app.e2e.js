import { test, expect } from "@playwright/test"

const email = process.env.E2E_EMAIL
const password = process.env.E2E_PASSWORD
test.skip(!email || !password, "E2E_EMAIL / E2E_PASSWORD not set")

async function login(page) {
  await page.goto("/login")
  await page.locator("#email").fill(email)
  await page.locator("#password").fill(password)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()
}

test("signing in opens credentials without another password", async ({ page }) => {
  await login(page)
  await page.goto("/credentials")
  await expect(page.getByRole("button", { name: "Add", exact: true })).toBeVisible()
})

test("upload and delete a document", async ({ page }) => {
  await login(page)
  await page.goto("/documents")
  const name = `e2e-${Date.now()}.txt`
  await page.locator('input[type="file"]').setInputFiles({
    name, mimeType: "text/plain", buffer: Buffer.from("hello vaultx"),
  })
  await expect(page.getByText(name, { exact: true })).toBeVisible()
  page.once("dialog", (d) => d.accept())
  const row = page.locator("div.cursor-pointer", { hasText: name })
  await row.getByRole("button", { name: "Actions" }).click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await expect(page.getByText(name, { exact: true })).toHaveCount(0)
})

test("mobile menu opens", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile only")
  await login(page)
  await page.getByRole("button", { name: "Open menu" }).click()
  await expect(page.getByRole("link", { name: "Documents" })).toBeVisible()
})
