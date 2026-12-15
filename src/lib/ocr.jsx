const NETWORKS = ["visa", "mastercard", "amex", "discover", "unionpay", "other"]
export const CARD_NETWORKS = NETWORKS

function luhn(d) {
  let sum = 0
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i])
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9 }
    sum += n
  }
  return sum % 10 === 0
}

function detectNetwork(d) {
  if (/^4/.test(d)) return "visa"
  if (/^(5[1-5]|2(2[2-9][1-9]|[3-6]\d\d|7[01]\d|720))/.test(d)) return "mastercard"
  if (/^3[47]/.test(d)) return "amex"
  if (/^(6011|65|64[4-9])/.test(d)) return "discover"
  if (/^62/.test(d)) return "unionpay"
  return "other"
}

// Returns ONLY last four, network and expiry. The full number never leaves this function.
export async function scanCard(file) {
  const { createWorker } = await import("tesseract.js")
  const worker = await createWorker("eng")
  let text = ""
  try {
    text = (await worker.recognize(file)).data.text
  } finally {
    await worker.terminate()
  }

  const out = {}
  for (const m of text.match(/(?:\d[ -]?){13,19}/g) ?? []) {
    const digits = m.replace(/\D/g, "")
    if (digits.length >= 13 && digits.length <= 19 && luhn(digits)) {
      out.last_four = digits.slice(-4)
      out.network = detectNetwork(digits)
      break
    }
  }
  const e = text.match(/\b(0[1-9]|1[0-2])\s*[\/\-]\s*(\d{4}|\d{2})\b/)
  if (e) {
    out.expiry_month = String(Number(e[1]))
    out.expiry_year = e[2].length === 2 ? `20${e[2]}` : e[2]
  }
  return out
}