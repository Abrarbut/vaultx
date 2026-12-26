const SETS = {
  lower: "abcdefghijkmnopqrstuvwxyz",
  upper: "ABCDEFGHJKLMNPQRSTUVWXYZ",
  digit: "23456789",
  symbol: "!@#$%^&*-_+=?",
}

// Unbiased random index using crypto
function rand(max) {
  const limit = Math.floor(0xffffffff / max) * max
  const buf = new Uint32Array(1)
  do crypto.getRandomValues(buf)
  while (buf[0] >= limit)
  return buf[0] % max
}

export function generatePassword(length = 16) {
  const chars = Object.values(SETS).map((s) => s[rand(s.length)]) // one of each
  const all = Object.values(SETS).join("")
  while (chars.length < length) chars.push(all[rand(all.length)])
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rand(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join("")
}

export function checkPassword(pw = "") {
  return {
    length: pw.length >= 8,
    letter: /\p{L}/u.test(pw),
    digit: /\d/.test(pw),
    symbol: /[^\p{L}\p{N}]/u.test(pw),
  }
}

export const PASSWORD_RULE = "Use at least 8 characters with a letter, a number and a special character"
export const isStrong = (pw) => Object.values(checkPassword(pw)).every(Boolean)
