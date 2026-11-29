begin;

create table if not exists public.study_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  documents jsonb not null check (jsonb_typeof(documents) = 'object')
);

alter table public.study_workspaces enable row level security;
revoke all on public.study_workspaces from anon, authenticated;
grant select on public.study_workspaces to authenticated;
drop policy if exists own_workspace on public.study_workspaces;
create policy own_workspace on public.study_workspaces for select
  to authenticated using (owner_id = (select auth.uid()));

-- The caller's identity comes from the signed session. Only a matching
-- revision may advance the workspace, including concurrent first writes.
create or replace function public.save_study_changes(
  expected_owner uuid, expected_revision bigint, changes jsonb, removed text[]
) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  next_revision bigint;
begin
  if caller is null or caller is distinct from expected_owner then raise exception 'Authentication required'; end if;
  if jsonb_typeof(changes) is distinct from 'object' or removed is null
      or expected_revision is null or expected_revision < 0 then
    raise exception 'Invalid changes';
  end if;
  if expected_revision = 0 then
    insert into public.study_workspaces (owner_id, revision, documents)
    values (caller, 1, changes - removed)
    on conflict (owner_id) do nothing returning revision into next_revision;
  else
    update public.study_workspaces
       set documents = (documents || changes) - removed, revision = revision + 1
     where owner_id = caller and revision = expected_revision
     returning revision into next_revision;
  end if;
  return coalesce(next_revision, 0);
end;
$$;
revoke all on function public.save_study_changes(uuid,bigint,jsonb,text[]) from public, anon;
grant execute on function public.save_study_changes(uuid,bigint,jsonb,text[]) to authenticated;
commit;
