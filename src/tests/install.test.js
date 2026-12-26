import { expect, test } from "vitest"
import { installSteps } from "@/lib/install"

test("install steps match the device", () => {
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15"
  expect(installSteps("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)", 5).join()).toContain("Add to Home Screen")
  expect(installSteps(mac, 5).join()).toContain("Add to Home Screen") // iPad
  expect(installSteps(mac, 0).join()).toContain("Add to Dock")
  expect(installSteps("Mozilla/5.0 (Linux; Android 15) Chrome/140", 5).join()).toContain("three dots")
  expect(installSteps("Mozilla/5.0 (Windows NT 10.0) Chrome/140", 0).join()).toContain("address bar")
})
