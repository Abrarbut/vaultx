import { useState } from "react"
import { Check, Eye, EyeOff, Sparkles, X } from "lucide-react"
import { toast } from "sonner"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { checkPassword, generatePassword } from "@/lib/password"

const RULES = [
  ["length", "12+ characters"],
  ["lower", "Lowercase letter"],
  ["upper", "Uppercase letter"],
  ["digit", "Number"],
  ["symbol", "Special character"],
]

export default function PasswordField({ id = "password", label = "Password", value, onChange, showRules = true }) {
  const [show, setShow] = useState(false)
  const checks = checkPassword(value)

  const suggest = async () => {
    const pw = generatePassword(16)
    onChange(pw)
    setShow(true)
    try {
      await navigator.clipboard.writeText(pw)
      toast.success("Strong password generated and copied. Save it in a password manager.")
    } catch {
      toast.success("Strong password generated. Save it in a password manager.")
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input
            id={id}
            type={show ? "text" : "password"}
            required
            autoComplete="new-password"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="pr-10"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute right-3 top-2.5 text-muted-foreground"
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <Button type="button" variant="outline" onClick={suggest}>
          <Sparkles className="mr-1 h-4 w-4" />Suggest
        </Button>
      </div>

      {showRules && value && (
        <ul className="grid grid-cols-2 gap-1 text-xs">
          {RULES.map(([k, text]) => (
            <li key={k} className={`flex items-center gap-1 ${checks[k] ? "text-green-600" : "text-muted-foreground"}`}>
              {checks[k] ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
              {text}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
