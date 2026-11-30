-- Run with psql against a disposable database after migrations 001 and 002.
begin;
set local role anon;
do $$
declare
  first_link jsonb := public.create_study_link(repeat('1', 64));
  other_link jsonb := public.create_study_link(repeat('2', 64));
begin
  assert first_link = public.create_study_link(repeat('1', 64));
  assert first_link->>'owner' <> other_link->>'owner';
  assert public.read_study_link(repeat('3', 64), null) is null;
  assert public.save_study_link(first_link->>'token', 0, '{"exam:one":1}', '{}') = 1;
  assert public.save_study_link(first_link->>'token', 0, '{"stale":1}', '{}') = 0;
  assert public.read_study_link(first_link->>'token', 0)->'documents' = '{"exam:one":1}';
  assert public.read_study_link(first_link->>'token', 1)->'documents' = 'null';
  assert public.read_study_link(other_link->>'token', null)->'documents' = '{}';
  assert public.save_study_link(first_link->>'token', 1, '{"attempt:one":2}', array['exam:one']) = 2;
  assert public.read_study_link(first_link->>'token', 0)->'documents' = '{"attempt:one":2}';
  assert not has_table_privilege(current_user, 'public.study_workspaces', 'select');
  assert not has_schema_privilege(current_user, 'study_private', 'usage');
  assert not has_function_privilege(current_user, 'public.save_study_changes(uuid,bigint,jsonb,text[])', 'execute');
  begin
    perform public.create_study_link(repeat('4', 64), gen_random_uuid());
    raise exception 'An anonymous caller claimed a legacy owner';
  exception when raise_exception then
    if sqlerrm <> 'Active session required' then raise; end if;
  end;
end;
$$;
reset role;
-- Seed a pre-existing revision and verify that two signed-in devices recover
-- one permanent link with all of its original documents and revision intact.
select set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
insert into public.study_workspaces values (auth.uid(), 7, '{"exam:old":42}');
set local role authenticated;
do $$
declare
  first_link jsonb := public.create_study_link(repeat('5', 64), auth.uid());
  second_link jsonb := public.create_study_link(repeat('6', 64), auth.uid());
  snapshot jsonb := public.read_study_link(second_link->>'token', null);
begin
  assert first_link = second_link;
  assert first_link->>'owner' = auth.uid()::text;
  assert snapshot->>'revision' = '7' and snapshot->'documents' = '{"exam:old":42}';
  assert public.read_study_link(repeat('6', 64), null) is null;
end;
$$;
rollback;
