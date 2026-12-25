import { supabase } from "@/lib/supabase"

export const CARD_TYPES = ["debit", "credit", "prepaid"]
export const CARD_NETWORKS = ["visa", "mastercard", "amex", "discover", "unionpay", "other"]
// The encrypted part holds the photos, so it is only loaded when a card is opened.
const LIST = "id, nickname, card_type, network, issuing_bank, last_four, expiry_month, expiry_year, is_favorite"
const aad = (id) => `cards:${id}`

export async function listCards() {
  const { data, error } = await supabase.from("payment_cards").select(LIST).order("nickname")
  if (error) throw error
  return data
}

export async function saveCard(vault, meta, secrets) {
  const id = meta.id ?? crypto.randomUUID()
  const payload = await vault.encrypt(JSON.stringify(secrets), aad(id))
  const fields = {
    nickname: meta.nickname,
    card_type: meta.card_type,
    network: meta.network,
    issuing_bank: meta.issuing_bank || null,
    last_four: meta.last_four,
    expiry_month: Number(meta.expiry_month),
    expiry_year: Number(meta.expiry_year),
    payload,
  }
  const q = meta.id
    ? supabase.from("payment_cards").update(fields).eq("id", id)
    : supabase.from("payment_cards").insert({ id, ...fields })
  const { data, error } = await q.select(LIST).single()
  if (error) throw error
  return data
}

export async function revealCard(vault, row) {
  const { data, error } = await supabase.from("payment_cards").select("payload").eq("id", row.id).single()
  if (error) throw error
  return JSON.parse(await vault.decrypt(data.payload, aad(row.id)))
}

export async function setCardFavorite(id, value) {
  const { data, error } = await supabase
    .from("payment_cards").update({ is_favorite: value }).eq("id", id).select(LIST).single()
  if (error) throw error
  return data
}

export async function deleteCard(id) {
  const { error } = await supabase.from("payment_cards").delete().eq("id", id)
  if (error) throw error
}