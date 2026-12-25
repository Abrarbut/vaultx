-- Login-only access, file moderation for the admin, and two rule fixes.
-- Run after phase11. Safe to re-run. Deletes no user data.

-- ---------- 1. Encryption key kept with the account (no separate vault password) ----------
create table if not exists public.account_keys (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  key text not null check (char_length(key) = 44),
  old_key text check (char_length(old_key) = 44), -- opens items saved with the former master password
  created_at timestamptz not null default now()
);
alter table public.account_keys enable row level security;
revoke all on public.account_keys from anon, authenticated;
-- The key itself can never be changed from the app: that would make saved items unreadable.
grant select, insert, update (old_key) on public.account_keys to authenticated;
drop policy if exists account_keys_select_own on public.account_keys;
drop policy if exists account_keys_insert_own on public.account_keys;
drop policy if exists account_keys_update_own on public.account_keys;
drop policy if exists mfa_required on public.account_keys;
create policy account_keys_select_own on public.account_keys for select to authenticated using (user_id = auth.uid());
create policy account_keys_insert_own on public.account_keys for insert to authenticated with check (user_id = auth.uid());
create policy account_keys_update_own on public.account_keys for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy mfa_required on public.account_keys as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));

-- ---------- 2. Rule fixes ----------
-- Folders inside folders were always refused: the rule compared the parent with itself.
create or replace function public.owns_folder(fid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.folders f where f.id = fid and f.user_id = auth.uid());
$$;
revoke all on function public.owns_folder(uuid) from public, anon;
grant execute on function public.owns_folder(uuid) to authenticated;
alter policy folders_insert_own on public.folders
  with check (user_id = auth.uid() and (parent_id is null or public.owns_folder(parent_id)));
alter policy folders_update_own on public.folders using (user_id = auth.uid())
  with check (user_id = auth.uid() and (parent_id is null or public.owns_folder(parent_id)));

-- A file record may only point into its owner's own storage folder.
drop policy if exists documents_own_path_insert on public.documents;
drop policy if exists documents_own_path_update on public.documents;
create policy documents_own_path_insert on public.documents as restrictive for insert to authenticated
  with check (starts_with(storage_path, auth.uid()::text || '/'));
create policy documents_own_path_update on public.documents as restrictive for update to authenticated
  using (true) with check (starts_with(storage_path, auth.uid()::text || '/'));

-- ---------- 3. Notice, warnings and the admin's own log ----------
create table if not exists public.notice_acceptance (
  user_id uuid primary key references auth.users(id) on delete cascade,
  accepted_at timestamptz not null default now()
);
create table if not exists public.admin_warnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid,
  file_name text,
  kind text not null check (kind in ('warning', 'removed')),
  message text not null check (char_length(message) between 1 and 2000),
  email_sent boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists admin_warnings_user_idx on public.admin_warnings (user_id, created_at desc);
create table if not exists public.admin_audit (
  id bigint generated always as identity primary key,
  admin_id uuid references auth.users(id) on delete set null,
  user_email text,
  action text not null check (action in ('preview', 'warning', 'delete')),
  file_name text,
  created_at timestamptz not null default now()
);
alter table public.notice_acceptance enable row level security;
alter table public.admin_warnings enable row level security;
alter table public.admin_audit enable row level security;
-- No policies on purpose: only the functions below and the admin-files function use these tables.
revoke all on public.notice_acceptance, public.admin_warnings, public.admin_audit from anon, authenticated;
grant all on public.notice_acceptance, public.admin_warnings, public.admin_audit to service_role;

create or replace function public.my_notices()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'accepted', exists (select 1 from public.notice_acceptance n where n.user_id = auth.uid()),
    'warnings', coalesce((
      select jsonb_agg(jsonb_build_object('id', w.id, 'kind', w.kind, 'file_name', w.file_name,
        'message', w.message, 'created_at', w.created_at) order by w.created_at desc)
      from public.admin_warnings w where w.user_id = auth.uid() and w.read_at is null), '[]'::jsonb));
$$;
create or replace function public.accept_notice()
returns void language sql security definer set search_path = '' as $$
  insert into public.notice_acceptance (user_id) select auth.uid() where auth.uid() is not null
  on conflict do nothing;
$$;
create or replace function public.read_warning(warning_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.admin_warnings set read_at = now() where id = warning_id and user_id = auth.uid();
$$;

-- ---------- 4. Admin lists ----------
drop function if exists public.admin_users();
create function public.admin_users()
returns table (
  id uuid, name text, email text, created_at timestamptz, last_sign_in_at timestamptz, last_active_at timestamptz,
  logins_30d bigint, documents bigint, file_types jsonb, storage_bytes bigint, credentials bigint,
  secrets bigint, cards bigint, notes bigint, shares bigint, accepted boolean, warnings bigint
) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query select u.id, p.display_name, u.email::text, u.created_at, u.last_sign_in_at,
    (select max(a.created_at) from public.activity_log a where a.user_id = u.id and a.action <> 'link opened'),
    (select count(*) from public.activity_log a
      where a.user_id = u.id and a.action = 'login' and a.created_at > now() - interval '30 days'),
    (select count(*) from public.documents t where t.user_id = u.id),
    (select coalesce(jsonb_object_agg(x.ext, x.n), '{}'::jsonb) from (
      select coalesce(lower(substring(t.name from '\.([A-Za-z0-9]{1,8})$')), 'other') as ext, count(*) as n
      from public.documents t where t.user_id = u.id group by 1) x),
    (select coalesce(sum(t.size_bytes), 0)::bigint from public.documents t where t.user_id = u.id),
    (select count(*) from public.credentials t where t.user_id = u.id),
    (select count(*) from public.developer_secrets t where t.user_id = u.id),
    (select count(*) from public.payment_cards t where t.user_id = u.id),
    (select count(*) from public.secure_notes t where t.user_id = u.id),
    (select count(*) from public.share_links t where t.user_id = u.id),
    exists (select 1 from public.notice_acceptance n where n.user_id = u.id),
    (select count(*) from public.admin_warnings w where w.user_id = u.id)
  from auth.users u left join public.profiles p on p.id = u.id
  order by u.last_sign_in_at desc nulls last limit 500;
end $$;

-- File names stay hidden until that user has accepted the notice.
create or replace function public.admin_files(uid uuid)
returns table (
  id uuid, name text, file_type text, size_bytes bigint, created_at timestamptz,
  accepted boolean, last_warned_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
declare ok boolean := exists (select 1 from public.notice_acceptance n where n.user_id = uid);
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query select d.id, case when ok then d.name end,
    coalesce(lower(substring(d.name from '\.([A-Za-z0-9]{1,8})$')), 'other'), d.size_bytes, d.created_at, ok,
    (select max(w.created_at) from public.admin_warnings w where w.document_id = d.id)
  from public.documents d where d.user_id = uid order by d.created_at desc limit 1000;
end $$;

create or replace function public.admin_audit_list()
returns table (created_at timestamptz, admin_email text, user_email text, action text, file_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query select l.created_at, u.email::text, l.user_email, l.action, l.file_name
    from public.admin_audit l left join auth.users u on u.id = l.admin_id order by l.id desc limit 200;
end $$;

revoke all on function public.my_notices(), public.accept_notice(), public.read_warning(uuid),
  public.admin_users(), public.admin_files(uuid), public.admin_audit_list() from public, anon;
grant execute on function public.my_notices(), public.accept_notice(), public.read_warning(uuid),
  public.admin_users(), public.admin_files(uuid), public.admin_audit_list() to authenticated;

notify pgrst, 'reload schema';
