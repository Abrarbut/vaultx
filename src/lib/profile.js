import { supabase } from "@/lib/supabase"

const BUCKET = "vault"
const META = "vaultx_profile" // the optional details are kept with the login account, under this name
export const DETAIL_KEYS = ["phone", "birthday", "city", "job", "bio"]

const pickDetails = (from) => Object.fromEntries(DETAIL_KEYS.map((k) => [k, from?.[k] ?? ""]))

async function photoUrl(path) {
  if (!path) return null
  const { data } = await supabase.storage.from(BUCKET).download(path)
  return data ? URL.createObjectURL(data) : null // without a photo the first letter is shown
}

export async function getProfile() {
  const [account, row] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("profiles").select("display_name").maybeSingle(),
  ])
  if (account.error) throw account.error
  if (row.error) throw row.error
  const saved = account.data.user.user_metadata?.[META]
  const photo_path = saved?.photo_path ?? null
  return { display_name: row.data?.display_name ?? "", ...pickDetails(saved), photo_path, photo: await photoUrl(photo_path) }
}

/** newPhoto: a picture to use, null to remove the current one, or undefined to leave it alone. */
export async function saveProfile(userId, profile, form, newPhoto) {
  const oldPath = profile.photo_path
  let path = newPhoto === null ? null : oldPath
  if (newPhoto) {
    path = `${userId}/profile-${crypto.randomUUID()}.jpg`
    const { error } = await supabase.storage.from(BUCKET).upload(path, newPhoto, { contentType: "image/jpeg" })
    if (error) throw new Error(`The photo was not saved: ${error.message}`)
  }
  const trimmed = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()]))
  const details = pickDetails(trimmed)
  const saveAll = async () => {
    const name = await supabase.from("profiles").update({ display_name: trimmed.display_name }).eq("id", userId)
    if (name.error) throw name.error
    const { error } = await supabase.auth.updateUser({ data: { [META]: { ...details, photo_path: path } } })
    if (error) throw error
  }
  try { await saveAll() } catch (e) {
    if (newPhoto) await supabase.storage.from(BUCKET).remove([path])
    throw e
  }
  if (oldPath && oldPath !== path) await supabase.storage.from(BUCKET).remove([oldPath])
  return {
    display_name: trimmed.display_name, ...details, photo_path: path,
    photo: newPhoto ? URL.createObjectURL(newPhoto) : path ? profile.photo : null,
  }
}
