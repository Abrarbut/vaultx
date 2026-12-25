# VaultX

A private place for documents, passwords, developer secrets, payment cards and notes.
React + Vite, Supabase (login, database, storage, functions), hosted on Cloudflare Pages.

## Run it

```sh
npm install
npm run dev     # needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env
npm test
npm run build
```

## Set up the database

Run the files in `supabase/sql` in number order in the Supabase SQL Editor. `phase8_monitor.sql` explains how to make
an account the admin.

## Functions

| Function | What it does | Secrets |
|---|---|---|
| `share-access` | Opens share links | none |
| `delete-account` | Deletes the signed-in user's account | none |
| `admin-files` | Lets the admin preview, warn about and delete files | `GMAIL_USER`, `GMAIL_APP_PASSWORD` |

## How access works

- Signing in opens everything. There is no separate vault password.
- Passwords, secrets, card details and note text are stored encrypted. The key is in `account_keys`, readable only by
  its owner. Whoever runs the database could technically read it, and the Privacy page says so.
- Uploaded files are not encrypted by the app. The admin can preview and remove them after the user accepts the notice.
  Every admin action is logged.
- People are signed out after 6 hours without use.
