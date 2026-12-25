// Turns the text read from a card into fields. No images and no network here.
export function luhn(d) {
  let sum = 0
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i])
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9 }
    sum += n
  }
  return sum % 10 === 0
}

export function detectNetwork(d) {
  if (/^4/.test(d)) return "visa"
  if (/^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/.test(d)) return "mastercard"
  if (/^3[47]/.test(d)) return "amex"
  if (/^(6011|65|64[4-9])/.test(d)) return "discover"
  if (/^62/.test(d)) return "unionpay"
  return "other"
}

export const BANKS = [
  ["Meezan Bank", /me+zan/i], ["JazzCash", /ja[zs2]{2}\s*cash|mobilink/i], ["Easypaisa", /easy\s*paisa|telenor micro/i],
  ["SadaPay", /sada\s*pay/i], ["NayaPay", /naya\s*pay/i], ["HBL", /\bhbl\b|habib bank/i], ["UBL", /\bubl\b|united bank/i],
  ["MCB", /\bmcb\b/i], ["Allied Bank", /allied bank|\babl\b/i], ["Bank Alfalah", /alfalah/i], ["Bank Al Habib", /al[\s-]?habib/i],
  ["Askari Bank", /askari/i], ["Faysal Bank", /faysal/i], ["Standard Chartered", /standard chartered/i],
  ["BankIslami", /bank\s*islami/i], ["Dubai Islamic Bank", /dubai islamic/i], ["Bank of Punjab", /bank of punjab/i],
  ["Soneri Bank", /soneri/i], ["JS Bank", /\bjs bank/i], ["Silkbank", /silk\s*bank/i], ["HSBC", /\bhsbc\b/i],
  ["Barclays", /barclays/i], ["Citibank", /citi\s*bank/i], ["Chase", /\bchase\b/i], ["Revolut", /revolut/i], ["Wise", /\bwise\b/i],
]
// Letters and signs the text reader mistakes for digits. The checksum catches wrong guesses.
const LOOKALIKE = { O: 0, o: 0, D: 0, I: 1, l: 1, Z: 2, z: 2, A: 4, S: 5, s: 5, G: 6, "/": 7, "?": 7, T: 7, B: 8, g: 9 }
function digitsOf(text) {
  const t = text.replace(/[^A-Za-z0-9/?]/g, "")
  if (t.length === 4 && /\d.*\d/.test(t)) return [...t].map((c) => LOOKALIKE[c] ?? c).join("").replace(/\D/g, "")
  return /^\d+$/.test(t) ? t : ""
}

const LENGTHS = { visa: [16, 13, 19], mastercard: [16], amex: [15], discover: [16], unionpay: [16, 17, 18, 19] }
export const validNumber = (n) => /^\d+$/.test(n) && luhn(n) && !!LENGTHS[detectNetwork(n)]?.includes(n.length)

const mid = (b) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]

/** Groups of four digits, counted over every reading of the same card. */
function digitGroups(readings) {
  const groups = []
  for (const { words } of readings)
    for (const w of words) {
      const d = digitsOf(w.text)
      if (d.length % 4 || !d.length || d.length > 16) continue
      const parts = d.length / 4, step = (w.bbox.x1 - w.bbox.x0) / parts
      for (let i = 0; i < parts; i++) {
        const box = { x0: w.bbox.x0 + i * step, x1: w.bbox.x0 + (i + 1) * step, y0: w.bbox.y0, y1: w.bbox.y1 }
        const [x, y] = mid(box), t = d.slice(i * 4, i * 4 + 4)
        const same = groups.find((g) => g.d === t && Math.hypot(g.x - x, g.y - y) < 60)
        if (same) same.votes++
        else groups.push({ d: t, x, y, h: box.y1 - box.y0, votes: 1 })
      }
    }
  return groups.sort((a, b) => b.votes - a.votes).slice(0, 28)
}

/** Card number that passes the checksum, chosen by how many readings agree. */
export function findNumber(readings) {
  const votes = new Map()
  const vote = (n, v) => votes.set(n, (votes.get(n) ?? 0) + v)
  for (const { text } of readings)
    for (const m of text.match(/(?:\d[ \-_|[\]().]{0,3}){13,19}/g) ?? []) {
      const d = m.replace(/\D/g, "")
      if (validNumber(d)) vote(d, 6)
    }
  // Some cards print the groups in boxes or below one another, so also join them by position.
  const g = digitGroups(readings)
  const even = (p, q, r, s, k) => {
    const gaps = [q[k] - p[k], r[k] - q[k], s[k] - r[k]]
    return Math.min(...gaps) > 0 && Math.max(...gaps) < Math.min(...gaps) * 1.5
  }
  for (const a of g)
    for (const b of g) {
      if (b === a) continue
      const row = Math.abs(a.y - b.y) < 35 && b.x > a.x, col = Math.abs(a.x - b.x) < 50 && b.y > a.y
      if (!row && !col) continue
      for (const c of g)
        for (const e of g) {
          const line = row ? [b, c, e].every((v) => Math.abs(v.y - a.y) < 45) && even(a, b, c, e, "x")
            : [b, c, e].every((v) => Math.abs(v.x - a.x) < 60) && even(a, b, c, e, "y")
          const n = a.d + b.d + c.d + e.d
          if (line && validNumber(n)) vote(n, a.votes + b.votes + c.votes + e.votes)
        }
    }
  return [...votes].sort((x, y) => y[1] - x[1])[0]?.[0] ?? ""
}

function findExpiry(text) {
  const all = [...text.matchAll(/(?<!\d)(0[1-9]|1[0-2])\s*[/\\|-]\s*(20\d{2}|\d{2})(?![\d/])/g)]
    .map((m) => ({ month: Number(m[1]), year: Number(m[2].length === 2 ? `20${m[2]}` : m[2]) }))
    .filter((e) => e.year >= 2015 && e.year <= 2050)
    .sort((a, b) => b.year - a.year || b.month - a.month) // "valid from" is always earlier
  return all[0] ?? null
}

/**
 * Only details that can be trusted: a number that passes the checksum, a bank from the list,
 * and an expiry date that at least two readings agree on. Name and CVV are left to the person.
 * `readings` are several attempts at the same card side.
 */
export function parseCard(readings) {
  const text = readings.map((r) => r.text).join("\n")
  const dates = readings.map((r) => findExpiry(r.text)).filter(Boolean)
  const expiry = dates.find((d) => dates.filter((o) => o.month === d.month && o.year === d.year).length > 1) ?? null
  return {
    number: findNumber(readings),
    expiry,
    bank: BANKS.find(([, re]) => re.test(text))?.[0] ?? "",
    type: /\bcredit\b/i.test(text) ? "credit" : /prepaid/i.test(text) ? "prepaid" : /\bdebit\b/i.test(text) ? "debit" : "",
  }
}
