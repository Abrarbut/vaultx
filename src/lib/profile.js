import { supabase } from "@/lib/supabase"

const SIZE = 256

export async function getProfile() {
  const { data, error } = await supabase.from("profiles").select("*").maybeSingle()
  if (error) throw error
  return data ?? {}
}

export async function saveProfile(userId, fields) {
  const { data, error } = await supabase.from("profiles").update(fields).eq("id", userId).select("*").single()
  if (error) throw error
  return data
}

/** False until supabase/sql/phase13_profile.sql has been run. */
export const hasDetails = (profile) => !!profile && "avatar" in profile

/** The largest centred square of a picture. */
export function centreSquare(width, height) {
  const side = Math.min(width, height)
  return { x: (width - side) / 2, y: (height - side) / 2, side }
}

/** Crops a picture to a small square JPEG. Redrawing it also drops hidden data such as the photo's location. */
export async function makeAvatar(file) {
  let img
  try { img = await createImageBitmap(file) } catch { throw new Error("This picture could not be opened. Try a JPG or PNG.") }
  const { x, y, side } = centreSquare(img.width, img.height)
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext("2d")
  ctx.fillStyle = "#fff" // JPEG has no transparency
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(img, x, y, side, side, 0, 0, SIZE, SIZE)
  img.close()
  return canvas.toDataURL("image/jpeg", 0.85)
}
