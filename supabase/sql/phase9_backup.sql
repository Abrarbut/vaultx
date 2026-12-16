create table public.backup_metadata (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('data','files')),
  encrypted boolean not null default false,
  item_counts jsonb not null default '{}'::jsonb,
  size_bytes bigint not null default 0,
  created_at timestamptz not null default now()
);
create index backup_metadata_user_idx on public.backup_metadata(user_id);
alter table public.backup_metadata enable row level security;
create policy "backup_select_own" on public.backup_metadata
  for select to authenticated using (user_id = auth.uid());
create policy "backup_insert_own" on public.backup_metadata
  for insert to authenticated with check (user_id = auth.uid());
create policy "backup_delete_own" on public.backup_metadata
  for delete to authenticated using (user_id = auth.uid());
