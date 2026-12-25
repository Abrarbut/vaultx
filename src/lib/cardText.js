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
const LENGTHS = { visa: [16, 13, 19], mastercard: [16], amex: [15], discover: [16], unionpay: [16, 17, 18, 19] }
export const validNumber = (n) => /^\d+$/.test(n) && luhn(n) && !!LENGTHS[detectNetwork(n)]?.includes(n.length)
