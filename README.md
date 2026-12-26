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

## Install as an app

The Install app button (login page and Settings) adds the site to a phone or computer. iPhones and some browsers have no
install popup, so it shows steps instead. `public/sw.js` only shows an offline message; it stores nothing.

### Android APK

`android/` is a small app that opens the live site full screen in Chrome, so website updates need no new APK. Build it with
`ANDROID_HOME` and a JDK 21 set, from `android/`: `gradle assembleRelease`, then copy
`app/build/outputs/apk/release/app-release.apk` to `public/VaultX.apk`. Raise `versionCode` for each new APK.

The signing key is in `~/vaultx-signing`, not in this repository. Keep a private backup: without it, installed apps cannot be
updated. `public/.well-known/assetlinks.json` holds its fingerprint; if they stop matching, the app shows an address bar.

## How access works

- Signing in opens everything. There is no separate vault password.
- Passwords, secrets, card details and note text are stored encrypted. The key is in `account_keys`, readable only by
  its owner. Whoever runs the database could technically read it, and the Privacy page says so.
- Uploaded files are not encrypted by the app. The admin can preview and remove them after the user accepts the notice.
  Every admin action is logged.
- People are signed out after 6 hours without use.
