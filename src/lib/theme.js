const KEY = "vaultx_theme"

export function getTheme() {
  try {
    const t = localStorage.getItem(KEY)
    return ["light", "dark", "system"].includes(t) ? t : "system"
  } catch { return "system" }
}

export function applyTheme(t = getTheme()) {
  const dark = t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches)
  document.documentElement.classList.toggle("dark", dark)
}

export function setTheme(t) {
  try { localStorage.setItem(KEY, t) } catch { /* ignore */ }
  applyTheme(t)
}

if (typeof window !== "undefined" && window.matchMedia)
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme())
