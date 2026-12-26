import { useRef, useState } from "react"
import { useNavigate, useOutletContext } from "react-router-dom"
import { toast } from "sonner"
import { Camera, Crop, Trash2 } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import { DETAIL_KEYS, saveProfile } from "@/lib/profile"
import { loadPicture } from "@/lib/photo"
import PhotoEditor from "@/components/PhotoEditor"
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
  const navigate = useNavigate()
  const picker = useRef(null)
  const [busy, setBusy] = useState(false)
  const [photo, setPhoto] = useState(null) // { blob, url, picture } chosen here; { blob: null } means remove
  const [editing, setEditing] = useState(null) // the full picture, while the editor is open
  const [form, setForm] = useState(() =>
    Object.fromEntries(["display_name", ...DETAIL_KEYS].map((k) => [k, profile[k]])))
  const edit = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const shown = photo ? photo.url : profile.photo
  const pick = () => picker.current.click()

  const choose = async (e) => {
    const file = e.target.files[0]
    e.target.value = ""
    if (!file) return
    try { setEditing(await loadPicture(file)) } catch (err) { toast.error(err.message) }
  }
  // A photo chosen just now is edited from the full picture; a saved one only from what was saved.
  const editAgain = async () => {
    try { setEditing(photo?.picture ?? await loadPicture(shown)) } catch (err) { toast.error(err.message) }
  }

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      setProfile(await saveProfile(user.id, profile, form, photo?.blob))
      toast.success("Profile saved")
      navigate("/settings")
    } catch (err) { toast.error(err.message); setBusy(false) }
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Your details</CardTitle></CardHeader>
      <CardContent className="text-sm">
        <form onSubmit={save} className="space-y-5">
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={pick} disabled={busy} aria-label={shown ? "Choose another photo" : "Choose a photo"}
              className="relative rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              <ProfilePhoto profile={{ ...profile, photo: shown }} email={user?.email} className="size-24 text-3xl" />
              <span className="absolute right-0 bottom-0 z-10 grid size-8 place-items-center rounded-full border-2 border-card bg-primary text-primary-foreground">
                <Camera className="h-4 w-4" />
              </span>
            </button>
            <div className="min-w-0 flex-1 space-y-2">
              <p className="truncate text-muted-foreground">{user?.email}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={busy} onClick={pick}>
                  {shown ? "Change photo" : "Add photo"}
                </Button>
                {shown && (
                  <Button type="button" variant="outline" disabled={busy} onClick={editAgain}>
                    <Crop className="mr-1 h-4 w-4" />Crop & filters
                  </Button>
                )}
                {shown && (
                  <Button type="button" variant="ghost" disabled={busy} onClick={() => setPhoto({ blob: null, url: null })}>
                    <Trash2 className="mr-1 h-4 w-4" />Remove
                  </Button>
                )}
              </div>
              {photo && <p className="text-muted-foreground">Press Save profile to keep this change.</p>}
              {/* Naming the types makes iPhones hand over a JPG instead of their own HEIC format */}
              <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Profile photo" onChange={choose} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="display_name">Name</Label>
            <Input id="display_name" autoComplete="name" maxLength={100} value={form.display_name} onChange={edit("display_name")} />
          </div>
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
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>{busy ? "Saving..." : "Save profile"}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => navigate("/settings")}>Cancel</Button>
          </div>
        </form>
        <PhotoEditor picture={editing} onCancel={() => setEditing(null)}
          onDone={(blob) => {
            setPhoto({ blob, url: URL.createObjectURL(blob), picture: editing })
            setEditing(null)
          }} />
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
