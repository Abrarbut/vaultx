const base = (process.argv[2] ?? "").replace(/\/$/, "")
if (!base) {
  console.error("Usage: node scripts/verify-deploy.mjs https://your-site.pages.dev")
  process.exit(1)
}

let failed = 0
const ok = (cond, msg) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`)
  if (!cond) failed++
}
const hd = (r, k) => r.headers.get(k) ?? ""

const home = await fetch(`${base}/`)
const html = await home.text()
ok(home.status === 200, "/ returns 200")
ok(hd(home, "content-security-policy").includes("default-src 'self'"), "CSP header present")
ok(hd(home, "x-content-type-options") === "nosniff", "X-Content-Type-Options nosniff")
ok(hd(home, "x-frame-options").toUpperCase() === "DENY", "X-Frame-Options DENY")
ok(hd(home, "strict-transport-security") !== "", "HSTS present")
ok(hd(home, "referrer-policy") !== "", "Referrer-Policy present")

const spa = await fetch(`${base}/documents`)
ok(spa.status === 200 && (await spa.text()).includes('id="root"'), "SPA fallback works on /documents")

const share = await fetch(`${base}/s/${"x".repeat(43)}`)
ok(hd(share, "referrer-policy").includes("no-referrer"), "Share pages send no referrer")

const robots = await fetch(`${base}/robots.txt`)
ok((await robots.text()).includes("Disallow: /"), "robots.txt blocks indexing")

const links = await fetch(`${base}/.well-known/assetlinks.json`)
ok((await links.text()).includes('"dev.pages.myvaultx"'), "assetlinks.json is served for the Android app")

const apk = await fetch(`${base}/VaultX.apk`)
ok(Buffer.from(await apk.arrayBuffer()).subarray(0, 2).toString() === "PK", "VaultX.apk downloads")

const scripts = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1])
ok(scripts.length > 0, "built scripts found")
for (const s of scripts) {
  const js = await (await fetch(base + s)).text()
  ok(!/service_role/i.test(js), `no service_role string in ${s}`)
}

process.exit(failed ? 1 : 0)
