-- Share-link password brute-force protection
alter table public.share_links
  add column if not exists failed_attempts integer not null default 0,
  add column if not exists locked_until timestamptz;

-- Enforce 2FA in the database for users who enabled it
create or replace function public.mfa_ok()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = auth.uid() and f.status = 'verified'
    );
$$;
revoke all on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','folders','documents','tags','document_tags','share_links',
    'vault_settings','credentials','developer_secrets','payment_cards',
    'secure_notes','backup_metadata'
  ] loop
    execute format('drop policy if exists "mfa_required" on public.%I', t);
    execute format(
      'create policy "mfa_required" on public.%I as restrictive for all to authenticated using ((select public.mfa_ok())) with check ((select public.mfa_ok()))',
      t);
  end loop;
end $$;

drop policy if exists "mfa_required_vault" on storage.objects;
create policy "mfa_required_vault" on storage.objects
  as restrictive for all to authenticated
  using (bucket_id <> 'vault' or (select public.mfa_ok()))
  with check (bucket_id <> 'vault' or (select public.mfa_ok()));

-- ROLLBACK (only if something breaks):
-- drop policy "mfa_required_vault" on storage.objects;
-- do $$ declare t text; begin
--   foreach t in array array['profiles','folders','documents','tags','document_tags','share_links','vault_settings','credentials','developer_secrets','payment_cards','secure_notes','backup_metadata']
--   loop execute format('drop policy if exists "mfa_required" on public.%I', t); end loop;
-- end $$;
