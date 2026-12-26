-- Storage limits: 50 MB for each user, and more only when the admin grants it. The admin has no limit.
-- Run after phase12. Safe to re-run. Deletes nothing: people already over their limit keep their files
-- but cannot upload more.

create table if not exists public.storage_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  limit_bytes bigint not null check (limit_bytes > 0),
  updated_at timestamptz not null default now()
);
-- One row per user: their latest request.
create table if not exists public.storage_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  wanted_bytes bigint not null check (wanted_bytes > 0),
  note text check (char_length(note) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.storage_limits enable row level security;
alter table public.storage_requests enable row level security;
-- No policies on purpose: only the functions below can read or write these tables.
revoke all on public.storage_limits, public.storage_requests from anon, authenticated;

-- ---------- Internal helpers (nobody can call these from the app) ----------
-- Counts the real files, not the sizes the app reports.
create or replace function public.vault_bytes(uid uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint from storage.objects o
  where o.bucket_id = 'vault' and starts_with(o.name, uid::text || '/');
$$;
-- null means no limit
create or replace function public.storage_limit(uid uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.app_admins a where a.user_id = uid) then null
    else coalesce((select l.limit_bytes from public.storage_limits l where l.user_id = uid), 50 * 1024 * 1024) end;
$$;
revoke all on function public.vault_bytes(uuid), public.storage_limit(uuid) from public, anon, authenticated;

-- ---------- Enforcement ----------
-- 1. Nothing can be uploaded once the space is full.
create or replace function public.can_store()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.vault_bytes(auth.uid()) < public.storage_limit(auth.uid()), true);
$$;
revoke all on function public.can_store() from public, anon;
grant execute on function public.can_store() to authenticated;

drop policy if exists storage_limit_insert on storage.objects;
drop policy if exists storage_limit_update on storage.objects;
create policy storage_limit_insert on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'vault' or (select public.can_store()));
create policy storage_limit_update on storage.objects as restrictive for update to authenticated
  using (true) with check (bucket_id <> 'vault' or (select public.can_store()));

-- 2. The file that would go over the limit is refused. The size is only known after the upload, so this runs when
--    the file is recorded; the app then removes the upload.
create or replace function public.check_storage_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.vault_bytes(new.user_id) > public.storage_limit(new.user_id) then
    raise exception 'Not enough storage space. Ask for more in Settings.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.check_storage_limit() from public, anon, authenticated;
drop trigger if exists check_storage_limit on public.documents;
create trigger check_storage_limit before insert on public.documents
  for each row execute function public.check_storage_limit();

-- ---------- For users ----------
create or replace function public.my_storage()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'used', public.vault_bytes(auth.uid()),
    'limit', public.storage_limit(auth.uid()),
    'request', (select jsonb_build_object('wanted', r.wanted_bytes, 'status', r.status,
        'created_at', r.created_at, 'decided_at', r.decided_at)
      from public.storage_requests r where r.user_id = auth.uid()))
  where auth.uid() is not null;
$$;

create or replace function public.request_storage(wanted_mb integer, note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare wanted bigint := wanted_mb::bigint * 1024 * 1024;
begin
  if auth.uid() is null or not public.mfa_ok() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if public.storage_limit(auth.uid()) is null then
    raise exception 'Your account has no storage limit' using errcode = 'P0001';
  end if;
  if wanted is null or wanted <= public.storage_limit(auth.uid()) or wanted_mb > 10240 then
    raise exception 'Choose more than you have now' using errcode = 'P0001';
  end if;
  insert into public.storage_requests as r (user_id, wanted_bytes, note)
  values (auth.uid(), wanted, nullif(left(trim(request_storage.note), 300), ''))
  on conflict (user_id) do update set wanted_bytes = excluded.wanted_bytes, note = excluded.note,
    status = 'pending', created_at = now(), decided_at = null;
end $$;

-- ---------- For the admin ----------
create or replace function public.admin_storage()
returns table (id uuid, name text, email text, used_bytes bigint, limit_bytes bigint,
  wanted_bytes bigint, note text, requested_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query select u.id, p.display_name, u.email::text, public.vault_bytes(u.id), public.storage_limit(u.id),
      r.wanted_bytes, r.note, r.created_at
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.storage_requests r on r.user_id = u.id and r.status = 'pending'
    order by r.created_at nulls last, u.email limit 500;
end $$;

create or replace function public.admin_storage_waiting()
returns bigint language sql stable security definer set search_path = '' as $$
  select case when public.is_admin()
    then (select count(*) from public.storage_requests r where r.status = 'pending') else 0 end;
$$;

-- Sets any limit the admin likes. This also approves a waiting request.
create or replace function public.admin_set_storage(uid uuid, new_mb integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if new_mb is null or new_mb < 1 or new_mb > 1048576 then
    raise exception 'Enter a size in MB, 1 or more' using errcode = 'P0001';
  end if;
  insert into public.storage_limits as l (user_id, limit_bytes) values (uid, new_mb::bigint * 1024 * 1024)
  on conflict (user_id) do update set limit_bytes = excluded.limit_bytes, updated_at = now();
  update public.storage_requests r set status = 'approved', decided_at = now()
    where r.user_id = uid and r.status = 'pending';
end $$;

create or replace function public.admin_decline_storage(uid uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.storage_requests r set status = 'declined', decided_at = now()
    where r.user_id = uid and r.status = 'pending';
end $$;

revoke all on function public.my_storage(), public.request_storage(integer, text), public.admin_storage(),
  public.admin_storage_waiting(), public.admin_set_storage(uuid, integer), public.admin_decline_storage(uuid)
  from public, anon;
grant execute on function public.my_storage(), public.request_storage(integer, text), public.admin_storage(),
  public.admin_storage_waiting(), public.admin_set_storage(uuid, integer), public.admin_decline_storage(uuid)
  to authenticated;

notify pgrst, 'reload schema';
