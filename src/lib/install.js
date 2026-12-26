import { useSyncExternalStore } from "react"

// Browsers send the install event once, often before React has drawn anything, so keep it here.
let promptEvent = null
let installed = false
const listeners = new Set()
const changed = () => listeners.forEach((fn) => fn())

export function setupInstall() {
  installed = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault()
    promptEvent = e
    changed()
  })
  window.addEventListener("appinstalled", () => {
    promptEvent = null
    installed = true
    changed()
  })
  if (import.meta.env.PROD && "serviceWorker" in navigator)
    navigator.serviceWorker.register("/sw.js").catch(() => {})
}

export const useInstalled = () =>
  useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => installed)

// Opens the browser's own install popup. Returns false when this browser has none.
export async function askToInstall() {
  if (!promptEvent) return false
  const e = promptEvent
  promptEvent = null // each event works only once
  await e.prompt()
  return true
}

export const isAndroid = (ua = navigator.userAgent) => /Android/.test(ua)

// iPads describe themselves as Macs, but Macs have no touch screen
export const isApplePhone = (ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints) =>
  /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)

export function installSteps(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints) {
  if (isApplePhone(ua, touchPoints))
    return [
      "Open this page in Safari.",
      "Tap the Share button (a square with an arrow pointing up).",
      "Scroll down, tap Add to Home Screen, then tap Add.",
    ]
  if (isAndroid(ua))
    return [
      "Open this page in Chrome.",
      "Tap the menu (three dots) at the top right.",
      "Tap Install app or Add to Home screen.",
    ]
  if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua))
    return ["In the menu bar, click File.", "Click Add to Dock, then click Add."]
  return [
    "Open this page in Chrome or Edge.",
    "Click the install icon at the right end of the address bar.",
    "Click Install.",
  ]
}
