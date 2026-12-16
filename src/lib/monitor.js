import { supabase } from "@/lib/supabase"

// Free-tier limits. Verify against current Supabase docs and edit if they changed.
export const LIMITS = {
  db_bytes: 500 * 1024 ** 2,
  storage_bytes: 1024 ** 3,
  active_30d: 50000,
}

export const level = (pct) =>
  pct >= 100 ? "quota reached" : pct >= 90 ? "critical" : pct >= 75 ? "warning" : pct >= 50 ? "info" : "ok"

export async function isAdmin() {
  const { data, error } = await supabase.rpc("is_admin")
  if (error) throw error
  return !!data
}

export async function getUsage() {
  const { data, error } = await supabase.rpc("admin_usage")
  if (error) throw error
  return data
}

export async function snapshot() {
  const { error } = await supabase.rpc("admin_snapshot")
  if (error) throw error
}

export async function getHistory() {
  const { data, error } = await supabase.rpc("admin_history")
  if (error) throw error
  return data
}
