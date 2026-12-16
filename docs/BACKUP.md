# VaultX backup routine

## Weekly
1. Sign in (also keeps the free Supabase project from pausing).
2. Backup and Recovery: download the data backup, then the files backup.
3. Store both off-site (not only on this computer). Keep the backup password in a password manager.

## Database dump (full copy, run monthly)
Get the Session pooler connection string from Supabase Dashboard > Connect.
    pg_dump "<connection-string>" --schema=public -F c -f vaultx-db.dump
Dumps contain encrypted payloads but readable metadata (names, tags, URLs). Store them encrypted.

## Restore test (run every few months)
1. Create a temporary Supabase project, run all the project's SQL files in order, including phase9_backup.sql.
2. Register an account, open Backup and Recovery, restore the data backup, then the files zip.
3. Reload, unlock with the master password, and open a credential and a note.
4. Delete the temporary project.

## Do not lose
Master password, recovery code, backup password, 2FA secret.
