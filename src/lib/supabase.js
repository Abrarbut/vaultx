import { createClient } from "@supabase/supabase-js"

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
)


// Set VITE_GOOGLE_LOGIN=true once the Google provider is enabled in Supabase Auth.
export const GOOGLE_LOGIN = import.meta.env.VITE_GOOGLE_LOGIN === "true"
