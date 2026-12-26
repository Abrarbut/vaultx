import { Link } from "react-router-dom"
import { NOTICE } from "@/components/Notices"

const H = ({ children }) => <h2 className="text-base font-semibold">{children}</h2>

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6 text-sm">
      <h1 className="text-2xl font-semibold">Privacy</h1>

      <H>Your files can be checked</H>
      <p><strong>{NOTICE}</strong></p>
      <p>
        This covers everything in Documents, Media & Files and Archives, including ID card pictures. If a file is harmful
        or against the rules, the admin can warn you by email and inside VaultX, and can delete the file. Each time the
        admin opens a file, sends a warning or deletes a file, it is written to a log.
      </p>

      <H>What else the admin can see</H>
      <ul className="list-disc space-y-1 pl-5">
        <li>Your name, your email, when you joined, and when you last logged in or used VaultX.</li>
        <li>How many files, credentials, secrets, cards, notes and share links you have, your file types, how much storage you use, and any request for more storage.</li>
        <li>A log of your actions and their times, such as login, upload, download, share, edit and delete.</li>
      </ul>

      <H>Passwords, secrets, cards and notes</H>
      <p>
        Passwords, developer secrets, full card details and note text are stored encrypted, and the admin page cannot open
        them. The key is kept with your account so that signing in opens everything. This means whoever runs the VaultX
        database could technically access them. Names, note titles, website names, tags and the last four digits of a card
        are not encrypted.
      </p>

      <H>Your profile</H>
      <p>
        Your photo, phone, birthday, city, job and About me are optional. They are not encrypted. The admin page does not
        show them, but whoever runs the VaultX database could technically see them.
      </p>

      <H>Keep your login safe</H>
      <p>Anyone who can sign in as you can open everything you saved. Use a strong password and turn on two-factor authentication in Security Center.</p>

      <H>Deleting your data</H>
      <p>Deleting your account in Settings removes your profile, your files, your saved items, your activity log and your warnings. The admin's own log may keep your email and the names of files the admin acted on.</p>
      <p><Link to="/" className="underline">Back to VaultX</Link></p>
    </main>
  )
}
