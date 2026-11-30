begin;

-- Existing workspaces keep their owner ID, revision and documents. New owners
-- use a capability link and do not require an auth.users row.
alter table public.study_workspaces drop constraint if exists study_workspaces_owner_id_fkey;
revoke all on public.study_workspaces from public, anon, authenticated;
revoke execute on function public.save_study_changes(uuid,bigint,jsonb,text[])
  from public, anon, authenticated;

create schema if not exists study_private;
revoke all on schema study_private from public, anon, authenticated;
create table if not exists study_private.account_links (
  owner_id uuid primary key,
  token_hash bytea not null unique,
  -- Only a verified session of a pre-existing email account can recover its
  -- original link during migration. New accounts only store a digest.
  legacy_token text
);
revoke all on study_private.account_links from public, anon, authenticated;

create or replace function public.create_study_link(candidate text, legacy_owner uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  token text := candidate;
  fingerprint bytea;
begin
  if candidate is null or candidate !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid link format';
  end if;
  fingerprint := sha256(convert_to(candidate, 'UTF8'));
  if legacy_owner is null then
    insert into study_private.account_links (owner_id, token_hash)
      values (gen_random_uuid(), fingerprint) on conflict (token_hash) do nothing;
    select owner_id into strict owner from study_private.account_links where token_hash = fingerprint;
  else
    if auth.uid() is distinct from legacy_owner then raise exception 'Active session required'; end if;
    insert into study_private.account_links (owner_id, token_hash, legacy_token)
      values (legacy_owner, fingerprint, candidate) on conflict (owner_id) do nothing;
    select owner_id, legacy_token into strict owner, token from study_private.account_links where owner_id = legacy_owner;
  end if;
  return jsonb_build_object('owner', owner, 'token', token);
end;
$$;

create or replace function public.read_study_link(link_token text, known_revision bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('owner', l.owner_id, 'revision', coalesce(w.revision, 0),
    'documents', case when coalesce(w.revision, 0) is distinct from known_revision
      then coalesce(w.documents, '{}'::jsonb) end)
  from study_private.account_links l left join public.study_workspaces w on w.owner_id = l.owner_id
  where length(link_token) = 64 and l.token_hash = sha256(convert_to(link_token, 'UTF8'));
$$;

create or replace function public.save_study_link(link_token text, expected_revision bigint, changes jsonb, removed text[])
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  next_revision bigint;
begin
  select owner_id into strict owner from study_private.account_links
    where length(link_token) = 64 and token_hash = sha256(convert_to(link_token, 'UTF8'));
  if jsonb_typeof(changes) is distinct from 'object' or removed is null or expected_revision is null or expected_revision < 0 then
    raise exception 'Invalid changes';
  end if;
  if expected_revision = 0 then
    insert into public.study_workspaces (owner_id, revision, documents)
      values (owner, 1, changes - removed)
      on conflict (owner_id) do nothing returning revision into next_revision;
  else
    update public.study_workspaces set documents = (documents || changes) - removed, revision = revision + 1
      where owner_id = owner and revision = expected_revision returning revision into next_revision;
  end if;
  return coalesce(next_revision, 0);
end;
$$;

revoke all on function public.create_study_link(text, uuid), public.read_study_link(text, bigint),
  public.save_study_link(text, bigint, jsonb, text[]) from public;
grant execute on function public.create_study_link(text, uuid), public.read_study_link(text, bigint),
  public.save_study_link(text, bigint, jsonb, text[]) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
