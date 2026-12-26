
import { Link } from "react-router-dom"
import { NOTICE } from "@/components/Notices"

const H = ({ children }) => (
  <h2 className="text-base font-semibold">{children}</h2>
)

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6 text-sm">
      <h1 className="text-2xl font-semibold">Privacy</h1>

      <H>Your account information</H>
      <p>
        The admin can see your Gmail address, account name, registration
        date, last login time and basic account activity. This information
        helps maintain and secure VaultX.
      </p>

      <H>Activity logs</H>
      <p>
        VaultX records account activities such as login, logout, file
        upload, download, sharing, editing and deletion, along with
        their dates and times. The admin can review these logs for
        security and system management.
      </p>

      <H>Your personal files are private</H>
      <p>
        Your personal files, photos, documents, ID card pictures,
        archives and media are private. The admin cannot browse
        or view their contents through the admin dashboard.
      </p>

      <H>Passwords, secrets, cards and notes</H>
      <p>
        Your saved passwords, developer secrets, full card details
        and private note contents are encrypted. The admin cannot
        view or read these personal details through VaultX.
      </p>

      <H>What the admin cannot see</H>
      <ul className="list-disc space-y-1 pl-5">
        <li>Your passwords and saved credentials.</li>
        <li>Your private notes and their contents.</li>
        <li>Your full payment card details.</li>
        <li>Your developer secrets and API keys.</li>
        <li>Your personal documents, photos and ID card images.</li>
        <li>Your private files and their contents.</li>
      </ul>

      <H>Keep your account safe</H>
      <p>
        Anyone who can sign in as you may access your saved information.
        Use a strong password and enable two-factor authentication
        in Security Center.
      </p>

      <H>Deleting your data</H>
      <p>
        Deleting your account in Settings removes your account
        information, personal files, saved items and activity logs,
        subject to any records required for security or legal purposes.
      </p>

      <p>
        <Link to="/" className="underline">
          Back to VaultX
        </Link>
      </p>
    </main>
  )
}
