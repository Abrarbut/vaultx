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
export const getFiles = (userId) => call("admin_files", { uid: userId })
export const getAudit = () => call("admin_audit_list")

/** action: "preview" | "warning" | "delete" */
export async function fileAction(action, { userId, documentId, message }) {
  const { data, error } = await supabase.functions.invoke("admin-files", {
    body: { action, user_id: userId, document_id: documentId, message },
  })
  if (error) {
    const detail = await error.context?.json?.().catch(() => null)
    throw new Error(detail?.error ?? "Could not reach the server. Try again.")
  }
  return data
}

// Counts one visit per user per day. It must never block the app.
export const recordVisit = () => call("record_visit").catch(() => {})
