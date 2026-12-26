import { test, expect } from "@playwright/test"

test("signed-out users are redirected to login", async ({ page }) => {
  for (const path of ["/", "/documents", "/credentials", "/security", "/backup", "/settings"]) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/login$/)
  }
})

test("login page renders", async ({ page }) => {
  await page.goto("/login")
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible()
})

test("register shows password rules and Suggest fills a strong password", async ({ page }) => {
  await page.goto("/register")
  await page.locator("#password").fill("abc")
  await expect(page.getByText("At least 8 characters")).toBeVisible()
  await page.getByRole("button", { name: "Suggest" }).click()
  await expect(page.locator("#password")).toHaveValue(/^.{16}$/)
})

test("invalid share link shows unavailable", async ({ page }) => {
  await page.goto("/s/" + "x".repeat(43))
  await expect(page.getByText(/link is unavailable/i)).toBeVisible()
})

test("Install app explains the steps when the browser has no install popup", async ({ page }) => {
  await page.goto("/login")
  await page.getByRole("button", { name: "Install app" }).click()
  await expect(page.getByRole("dialog", { name: "Install VaultX" }).getByRole("listitem").first()).toBeVisible()
})
