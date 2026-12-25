-- System Monitor (src/lib/monitor.js). Run before phase9 and phase10. Safe to re-run.
-- AFTER running this, make yourself the owner (use your VaultX login email):
--   insert into public.app_admins (user_id)
--   select id from auth.users where email = 'YOUR-VAULTX-LOGIN-EMAIL'
--   on conflict do nothing;

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists public.usage_snapshots (
  day date primary key,
  db_bytes bigint not null,
  storage_bytes bigint not null,
  file_count bigint not null,
  user_count bigint not null,
  downloads bigint not null
);
-- No policies on purpose: only the functions below can read or write these tables.
alter table public.app_admins enable row level security;
alter table public.usage_snapshots enable row level security;
revoke all on public.app_admins, public.usage_snapshots from anon, authenticated;

-- Owner check. An owner who enabled 2FA must also have passed it this session.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins a where a.user_id = auth.uid())
    and (
      coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = auth.uid() and f.status = 'verified'
      )
    );
$$;

create or replace function public.admin_usage()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'db_bytes', pg_catalog.pg_database_size(pg_catalog.current_database()),
    'storage_bytes', (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o),
    'active_30d', (select count(*) from auth.users u where u.last_sign_in_at > now() - interval '30 days'),
    'user_count', (select count(*) from auth.users),
    'file_count', (select count(*) from public.documents),
    'app_bytes', (select coalesce(sum(d.size_bytes), 0) from public.documents d),
    'downloads', (select coalesce(sum(d.download_count), 0) from public.documents d),
    'active_shares', (
      select count(*) from public.share_links s
      where s.revoked_at is null and s.expires_at > now()
    ),
    'per_user', (
      select coalesce(jsonb_agg(
        jsonb_build_object('user', left(t.user_id::text, 8), 'files', t.files, 'bytes', t.bytes)
        order by t.bytes desc), '[]'::jsonb)
      from (
        select d.user_id, count(*) as files, sum(d.size_bytes) as bytes
        from public.documents d group by d.user_id order by 3 desc limit 20
      ) t
    )
  );
end $$;

create or replace function public.admin_snapshot()
returns void language plpgsql security definer set search_path = '' as $$
declare u jsonb := public.admin_usage(); -- raises for anyone but the owner
begin
  insert into public.usage_snapshots as s
    (day, db_bytes, storage_bytes, file_count, user_count, downloads)
  values (
    current_date, (u ->> 'db_bytes')::bigint, (u ->> 'storage_bytes')::bigint,
    (u ->> 'file_count')::bigint, (u ->> 'user_count')::bigint, (u ->> 'downloads')::bigint
  )
  on conflict (day) do update set
    db_bytes = excluded.db_bytes, storage_bytes = excluded.storage_bytes,
    file_count = excluded.file_count, user_count = excluded.user_count,
    downloads = excluded.downloads;
end $$;

create or replace function public.admin_history()
returns setof public.usage_snapshots
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query select * from public.usage_snapshots s order by s.day desc limit 30;
end $$;

revoke all on function public.is_admin(), public.admin_usage(),
  public.admin_snapshot(), public.admin_history() from public, anon;
grant execute on function public.is_admin(), public.admin_usage(),
  public.admin_snapshot(), public.admin_history() to authenticated;

notify pgrst, 'reload schema';
