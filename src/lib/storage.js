import { supabase } from "@/lib/supabase"
import { fmtBytes } from "@/lib/files"

export const MB = 1024 * 1024
export const SIZES_MB = [100, 200, 500, 1024] // what people can ask for

async function call(fn, args) {
  const { data, error } = await supabase.rpc(fn, args)
  if (error?.code === "PGRST202") return null // supabase/sql/phase13_storage_limits.sql has not been run yet
  if (error) throw error
  return data ?? true
}

/** { used, limit, request }. limit is null for the admin. Null when limits are not switched on. */
export const getMyStorage = () => call("my_storage")
export const requestStorage = (mb, note) => call("request_storage", { wanted_mb: mb, note })

export const getAllStorage = () => call("admin_storage")
export const countWaiting = async () => Number(await call("admin_storage_waiting")) || 0
export const setStorage = (userId, mb) => call("admin_set_storage", { uid: userId, new_mb: mb })
export const declineStorage = (userId) => call("admin_decline_storage", { uid: userId })

/** A friendly message before a long upload. The database enforces the limit itself. */
export function roomError(storage, size) {
  if (!storage || storage.limit === null || storage.used + size <= storage.limit) return null
  const left = Math.max(0, storage.limit - storage.used)
  return `Not enough space: this file is ${fmtBytes(size)} and you have ${fmtBytes(left)} left. Ask for more in Settings.`
}
