// Only shows a message when there is no internet. It never stores pages, files or vault data.
const OFFLINE = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>VaultX - offline</title>
<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;
text-align:center;font-family:system-ui,sans-serif}main{padding:24px}a{color:inherit}</style>
<main><h1>You're offline</h1><p>VaultX needs an internet connection to open your vault.</p>
<p><a href="">Try again</a></p></main></html>`

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()))
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return
  e.respondWith(
    fetch(e.request).catch(
      () => new Response(OFFLINE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } })
    )
  )
})
