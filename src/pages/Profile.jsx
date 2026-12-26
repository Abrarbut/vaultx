import { useRef, useState } from "react"
import { useOutletContext } from "react-router-dom"
import { toast } from "sonner"
import { Camera, Trash2 } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import { hasDetails, makeAvatar, saveProfile } from "@/lib/profile"
import ProfilePhoto from "@/components/ProfilePhoto"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

const DETAILS = [
  { key: "phone", label: "Phone", type: "tel", max: 30, autoComplete: "tel" },
  { key: "birthday", label: "Birthday", type: "date", autoComplete: "bday" },
  { key: "city", label: "City", max: 100, autoComplete: "address-level2" },
  { key: "job", label: "Job", max: 100, autoComplete: "organization-title" },
]

function ProfileForm({ profile, setProfile }) {
  const { user } = useAuth()
  const details = hasDetails(profile)
  const picker = useRef(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState(() =>
    Object.fromEntries(["display_name", "bio", ...DETAILS.map((d) => d.key)].map((k) => [k, profile[k] ?? ""])))
  const edit = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const save = async (makeFields, done) => {
    setBusy(true)
    try {
      setProfile(await saveProfile(user.id, await makeFields()))
      toast.success(done)
    } catch (e) { toast.error(e.message) }
    setBusy(false)
  }

  const saveForm = (e) => {
    e.preventDefault()
    const { display_name, ...rest } = form
    const optional = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v.trim() || null]))
    save(() => ({ display_name: display_name.trim(), ...(details ? optional : {}) }), "Profile saved")
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Your details</CardTitle></CardHeader>
      <CardContent className="space-y-5 text-sm">
        <div className="flex flex-wrap items-center gap-4">
          <ProfilePhoto profile={profile} email={user?.email} className="size-24 text-3xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="truncate font-medium">{profile.display_name || user?.email}</p>
            <p className="truncate text-muted-foreground">{user?.email}</p>
            {details && (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => picker.current.click()}>
                  <Camera className="mr-1 h-4 w-4" />{profile.avatar ? "Change photo" : "Add photo"}
                </Button>
                {profile.avatar && (
                  <Button type="button" variant="ghost" size="sm" disabled={busy}
                    onClick={() => save(() => ({ avatar: null }), "Photo removed")}>
                    <Trash2 className="mr-1 h-4 w-4" />Remove
                  </Button>
                )}
                <input ref={picker} type="file" accept="image/*" hidden aria-label="Profile photo"
                  onChange={(e) => {
                    const file = e.target.files[0]
                    e.target.value = ""
                    if (file) save(async () => ({ avatar: await makeAvatar(file) }), "Photo saved")
                  }} />
              </div>
            )}
          </div>
        </div>

        <form onSubmit={saveForm} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="display_name">Name</Label>
            <Input id="display_name" autoComplete="name" maxLength={100} value={form.display_name} onChange={edit("display_name")} />
          </div>
          {details && (
            <>
              <p className="text-muted-foreground">Everything below is optional.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                {DETAILS.map(({ key, label, type = "text", max, autoComplete }) => (
                  <div key={key} className="space-y-2">
                    <Label htmlFor={key}>{label}</Label>
                    <Input id={key} type={type} maxLength={max} autoComplete={autoComplete} value={form[key]} onChange={edit(key)} />
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <Label htmlFor="bio">About me</Label>
                <Textarea id="bio" maxLength={500} value={form.bio} onChange={edit("bio")} />
              </div>
            </>
          )}
          <Button type="submit" disabled={busy}>{busy ? "Saving..." : "Save profile"}</Button>
        </form>
      </CardContent>
    </Card>
  )
}

export default function Profile() {
  const { profile, setProfile, loadProfile, profileFailed } = useOutletContext()
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Profile</h1>
      {profile ? <ProfileForm profile={profile} setProfile={setProfile} />
        : profileFailed ? (
          <div className="space-y-3 text-sm">
            <p className="text-muted-foreground">Could not load your profile. Check your internet connection.</p>
            <Button onClick={loadProfile}>Try again</Button>
          </div>
        ) : <p role="status" className="text-sm text-muted-foreground">Loading...</p>}
    </div>
  )
}
