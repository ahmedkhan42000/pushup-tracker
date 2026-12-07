-- Pushup Tracker: cloud sync for the widget, reminders and backups.
-- Paste this whole file into Supabase → SQL Editor → Run. Safe to run again.
--
-- How access works: the app makes a random secret "sync key" (a UUID, 122 random
-- bits). Only someone who knows that key can read or write its row. The table
-- itself is locked: anon users can't select/insert/update it directly, only call
-- the three functions below, which always require the key.

create table if not exists public.pt_status (
  key        uuid primary key,
  data       jsonb not null,          -- small summary: today's total, target, streak…
  backup     jsonb,                   -- full app backup (optional)
  updated_at timestamptz not null default now()
);

alter table public.pt_status enable row level security;
-- No policies on purpose: direct table access is denied for everyone except the functions.
revoke all on public.pt_status from anon, authenticated;

-- Save the summary (and optionally a full backup) for a key.
create or replace function public.pt_put_status(p_key uuid, p_data jsonb, p_backup jsonb default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if jsonb_typeof(p_data) <> 'object' or pg_column_size(p_data) > 16384 then
    raise exception 'invalid status';
  end if;
  if p_backup is not null and (jsonb_typeof(p_backup) <> 'object' or pg_column_size(p_backup) > 5 * 1024 * 1024) then
    raise exception 'invalid backup';
  end if;
  -- This project is for one person: refuse to create endless new keys if the public key leaks.
  if not exists (select 1 from pt_status where key = p_key) and (select count(*) from pt_status) >= 20 then
    raise exception 'too many sync keys';
  end if;

  insert into pt_status (key, data, backup, updated_at)
  values (p_key, p_data, p_backup, now())
  on conflict (key) do update
    set data = excluded.data,
        backup = coalesce(excluded.backup, pt_status.backup),
        updated_at = now();
end;
$$;

-- Read the summary (used by the widget and the reminder script).
create or replace function public.pt_get_status(p_key uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('data', data, 'updated_at', updated_at)
  from pt_status where key = p_key;
$$;

-- Read the full backup (used by "Restore from cloud" on a new phone).
create or replace function public.pt_get_backup(p_key uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select backup from pt_status where key = p_key;
$$;

revoke all on function public.pt_put_status(uuid, jsonb, jsonb) from public;
revoke all on function public.pt_get_status(uuid) from public;
revoke all on function public.pt_get_backup(uuid) from public;
grant execute on function public.pt_put_status(uuid, jsonb, jsonb) to anon;
grant execute on function public.pt_get_status(uuid) to anon;
grant execute on function public.pt_get_backup(uuid) to anon;
