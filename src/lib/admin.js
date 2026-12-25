import { supabase } from "@/lib/supabase"

async function call(fn, args) {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw error
  return data
}

export const getOverview = () =>
  call("admin_overview", { tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" })
export const getUsers = () => call("admin_users")
export const getActivity = () => call("admin_activity")

// Counts one visit per user per day. It must never block the app.
export const recordVisit = () => call("record_visit").catch(() => {})
