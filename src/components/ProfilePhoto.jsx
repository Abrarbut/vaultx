import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export default function ProfilePhoto({ profile, email, className }) {
  return (
    <Avatar className={className}>
      {profile?.photo && <AvatarImage src={profile.photo} alt="" />}
      <AvatarFallback className="text-[length:inherit]">
        {(profile?.display_name?.trim()[0] ?? email?.[0] ?? "U").toUpperCase()}
      </AvatarFallback>
    </Avatar>
  )
}
