-- Admin page (src/pages/Admin.jsx). Run after phase8, phase9 and phase10. Safe to re-run.
-- Records WHAT KIND of action happened and when. Never file names, titles or contents.

create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  module text not null,
  created_at timestamptz not null default now()
);
create index if not exists activity_log_created_idx on public.activity_log (created_at desc);
create index if not exists activity_log_user_idx on public.activity_log (user_id, created_at desc);
-- No policies on purpose: only the functions below can read or write this table.
alter table public.activity_log enable row level security;
revoke all on public.activity_log from anon, authenticated;

create or replace function public.log_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  n jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  o jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  uid uuid := coalesce(n ->> 'user_id', o ->> 'user_id')::uuid;
  act text;
begin
  if tg_op = 'INSERT' then
    act := case tg_table_name when 'documents' then 'upload' else 'create' end;
  elsif tg_op = 'DELETE' then
    act := 'delete';
  elsif tg_table_name = 'documents' then
    act := case when n -> 'download_count' is distinct from o -> 'download_count' then 'download'
      when n -> 'name' is distinct from o -> 'name'
        or n -> 'folder_id' is distinct from o -> 'folder_id'
        or n -> 'description' is distinct from o -> 'description' then 'edit' end;
  elsif tg_table_name = 'share_links' then
    act := case when n -> 'revoked_at' is distinct from o -> 'revoked_at' then 'revoke'
      when n -> 'access_count' is distinct from o -> 'access_count' then 'link opened' end;
  elsif n -> 'payload' is distinct from o -> 'payload' then
    act := 'edit';
  end if;

  -- The user row is already gone while an account is being deleted: log nothing then.
  if act is not null and exists (select 1 from auth.users u where u.id = uid) then
    insert into public.activity_log (user_id, action, module) values (uid, act, tg_argv[0]);
  end if;
  return null;
exception when others then
  raise warning 'activity log: %', sqlerrm; -- logging must never block the user
  return null;
end $$;

create or replace function public.log_login()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.activity_log (user_id, action, module) values (new.user_id, 'login', 'account');
  return null;
exception when others then
  raise warning 'login log: %', sqlerrm; -- logging must never block a login
  return null;
end $$;
revoke all on function public.log_activity(), public.log_login() from public, anon, authenticated;

do $$
declare r record;
begin
  for r in select * from (values
    ('documents', 'documents'), ('credentials', 'credentials'), ('developer_secrets', 'secrets'),
    ('payment_cards', 'cards'), ('secure_notes', 'notes'), ('share_links', 'sharing'),
    ('backup_metadata', 'backup')
  ) as v(tbl, module) loop
    execute format('drop trigger if exists log_activity on public.%I', r.tbl);
    execute format(
      'create trigger log_activity after insert or update or delete on public.%I for each row execute function public.log_activity(%L)',
      r.tbl, r.module);
  end loop;
end $$;

drop trigger if exists vaultx_log_login on auth.sessions;
create trigger vaultx_log_login after insert on auth.sessions
  for each row execute function public.log_login();

-- People stay signed in for days, so also count one visit per user per day.
create or replace function public.record_visit()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  if not exists (
    select 1 from public.activity_log a
    where a.user_id = auth.uid() and a.action = 'visit' and a.created_at >= date_trunc('day', now())
  ) then
    insert into public.activity_log (user_id, action, module) values (auth.uid(), 'visit', 'account');
  end if;
end $$;

create or replace function public.admin_overview(tz text default 'UTC')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone tz)::date;
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'users', (select count(*) from auth.users),
    'new_30d', (select count(*) from auth.users u where u.created_at > now() - interval '30 days'),
    'daily', (
      select jsonb_agg(jsonb_build_object('period', to_char(d.day, 'YYYY-MM-DD'),
        'logins', coalesce(s.logins, 0), 'active', coalesce(s.active, 0)) order by d.day)
      from (select today - g as day from generate_series(0, 29) g) d
      left join (
        select (a.created_at at time zone tz)::date as day,
          count(*) filter (where a.action = 'login') as logins,
          count(distinct a.user_id) filter (where a.action <> 'link opened') as active
        from public.activity_log a where a.created_at > now() - interval '32 days' group by 1
      ) s on s.day = d.day
    ),
    'monthly', (
      select jsonb_agg(jsonb_build_object('period', to_char(m.mon, 'YYYY-MM'),
        'logins', coalesce(s.logins, 0), 'active', coalesce(s.active, 0)) order by m.mon)
      from (select (date_trunc('month', today::timestamp) - make_interval(months => g))::date as mon
            from generate_series(0, 11) g) m
      left join (
        select date_trunc('month', a.created_at at time zone tz)::date as mon,
          count(*) filter (where a.action = 'login') as logins,
          count(distinct a.user_id) filter (where a.action <> 'link opened') as active
        from public.activity_log a where a.created_at > now() - interval '13 months' group by 1
      ) s on s.mon = m.mon
    )
  );
end $$;

create or replace function public.admin_users()
returns table (
  email text, created_at timestamptz, last_sign_in_at timestamptz, last_active_at timestamptz,
  logins_30d bigint, documents bigint, storage_bytes bigint, credentials bigint,
  secrets bigint, cards bigint, notes bigint, shares bigint
) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query select u.email::text, u.created_at, u.last_sign_in_at,
    (select max(a.created_at) from public.activity_log a where a.user_id = u.id and a.action <> 'link opened'),
    (select count(*) from public.activity_log a
      where a.user_id = u.id and a.action = 'login' and a.created_at > now() - interval '30 days'),
    (select count(*) from public.documents t where t.user_id = u.id),
    (select coalesce(sum(t.size_bytes), 0)::bigint from public.documents t where t.user_id = u.id),
    (select count(*) from public.credentials t where t.user_id = u.id),
    (select count(*) from public.developer_secrets t where t.user_id = u.id),
    (select count(*) from public.payment_cards t where t.user_id = u.id),
    (select count(*) from public.secure_notes t where t.user_id = u.id),
    (select count(*) from public.share_links t where t.user_id = u.id)
  from auth.users u order by u.last_sign_in_at desc nulls last limit 500;
end $$;

create or replace function public.admin_activity()
returns table (created_at timestamptz, email text, action text, module text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query select a.created_at, u.email::text, a.action, a.module
    from public.activity_log a join auth.users u on u.id = a.user_id
    order by a.created_at desc, a.id desc limit 200;
end $$;

revoke all on function public.record_visit(), public.admin_overview(text), public.admin_users(),
  public.admin_activity() from public, anon;
grant execute on function public.record_visit(), public.admin_overview(text), public.admin_users(),
  public.admin_activity() to authenticated;

notify pgrst, 'reload schema';
