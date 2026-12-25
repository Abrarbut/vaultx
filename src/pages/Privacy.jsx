import { Link } from "react-router-dom"

const H = ({ children }) => <h2 className="pt-2 text-lg font-semibold">{children}</h2>

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl space-y-3 p-6 text-sm leading-6">
      <h1 className="text-2xl font-semibold">Privacy</h1>
      <H>What the VaultX admin can see in the admin page</H>
      <ul className="list-disc space-y-1 pl-5">
        <li>Your email, when you joined, and when you last logged in or used VaultX.</li>
        <li>How many files, credentials, secrets, cards, notes and share links you have, and how much storage you use.</li>
        <li>A log of your actions and their times, such as login, upload, download, share, edit and delete.</li>
      </ul>
      <p>The admin page does not show file names, note titles or the contents of anything you store.</p>
      <H>What is encrypted</H>
      <p>
        Passwords, developer secrets, full card details, payment card photos and note text are encrypted in your browser with your
        master password. VaultX cannot read them or recover them for you.
      </p>
      <H>What is not encrypted this way</H>
      <p>
        Uploaded files (including scanned ID cards), file names, note titles, and labels such as website names, tags and the last four digits of
        a card are not encrypted with your master password. They are kept private by access rules, but whoever runs
        the VaultX database could technically access them.
      </p>
      <H>Deleting your data</H>
      <p>Deleting your account in Settings removes your files, your saved items and your activity log.</p>
      <p><Link to="/" className="underline">Back to VaultX</Link></p>
    </main>
  )
}
