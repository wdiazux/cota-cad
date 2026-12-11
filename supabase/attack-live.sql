-- Run on the real database in one transaction that is rolled back:
--   psql "$SUPABASE_DB_URL" -X -v ON_ERROR_ROLLBACK=on -f supabase/attack-live.sql 2>&1 | grep -E 'OK|FAIL|ERROR'
-- Every check prints a NOTICE starting with OK or FAIL. Nothing is kept.
begin;

insert into auth.users (id, aud, role, raw_app_meta_data, raw_user_meta_data) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', '{"provider":"github"}', '{"user_name":"attack-ana"}'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'authenticated', 'authenticated', '{"provider":"github"}', '{"user_name":"attack-bob"}');
insert into public.projects (id, owner_id, name) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-000000000001', 'ana private project');
insert into public.designs (id, owner_id, title, prompt, image_path, share_prompt, share_image, is_public) values
  ('aaaaaaaa-0000-4000-8000-0000000000d1', 'aaaaaaaa-0000-4000-8000-000000000001', 'ana private', 'secret prompt one', 'aaaaaaaa-0000-4000-8000-000000000001/p.png', true, true, false),
  ('aaaaaaaa-0000-4000-8000-0000000000d2', 'aaaaaaaa-0000-4000-8000-000000000001', 'ana public', 'secret prompt two', 'aaaaaaaa-0000-4000-8000-000000000001/q.png', false, false, true);
insert into public.design_files (id, design_id, owner_id, kind, name, path, shared, content) values
  ('aaaaaaaa-0000-4000-8000-0000000000f1', 'aaaaaaaa-0000-4000-8000-0000000000d2', 'aaaaaaaa-0000-4000-8000-000000000001', 'skill', 'unshared.md', 'aaaaaaaa-0000-4000-8000-000000000001/aaaaaaaa-0000-4000-8000-0000000000d2/u.md', false, 'secret skill'),
  ('aaaaaaaa-0000-4000-8000-0000000000f2', 'aaaaaaaa-0000-4000-8000-0000000000d1', 'aaaaaaaa-0000-4000-8000-000000000001', 'agent', 'shared-on-private.md', null, true, 'secret agent'),
  ('aaaaaaaa-0000-4000-8000-0000000000f3', 'aaaaaaaa-0000-4000-8000-0000000000d2', 'aaaaaaaa-0000-4000-8000-000000000001', 'skill', 'shared.md', null, true, 'public skill');

create function pg_temp.expect_none(label text, n bigint) returns void language plpgsql as $$
begin
  if n = 0 then raise notice 'OK %', label; else raise notice 'FAIL % (% rows)', label, n; end if;
end $$;

-- Visitor
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  begin perform 1 from public.designs; raise notice 'FAIL visitor can select designs';
  exception when insufficient_privilege then raise notice 'OK visitor cannot select designs'; end;
  begin perform 1 from public.projects; raise notice 'FAIL visitor can select projects';
  exception when insufficient_privilege then raise notice 'OK visitor cannot select projects'; end;
  begin perform 1 from public.replications; raise notice 'FAIL visitor can select replications';
  exception when insufficient_privilege then raise notice 'OK visitor cannot select replications'; end;
  begin perform public.replicate_design('aaaaaaaa-0000-4000-8000-0000000000d2'); raise notice 'FAIL visitor replicated';
  exception when others then raise notice 'OK visitor cannot replicate (%)', sqlstate; end;
end $$;
select pg_temp.expect_none('visitor: private design not in public_designs', (select count(*) from public.public_designs where id = 'aaaaaaaa-0000-4000-8000-0000000000d1'));
select pg_temp.expect_none('visitor: unshared prompt/image hidden', (select count(*) from public.public_designs where id = 'aaaaaaaa-0000-4000-8000-0000000000d2' and (prompt is not null or image_path is not null)));
select pg_temp.expect_none('visitor: search finds no private or unshared prompt', (select count(*) from public.search_designs('secret')));
select pg_temp.expect_none('visitor: public_design_rows hides private', (select count(*) from public.public_design_rows('ana private') where id = 'aaaaaaaa-0000-4000-8000-0000000000d1'));
select pg_temp.expect_none('visitor: unshared file row hidden', (select count(*) from public.design_files where id = 'aaaaaaaa-0000-4000-8000-0000000000f1'));
select pg_temp.expect_none('visitor: shared file on private design hidden', (select count(*) from public.design_files where id = 'aaaaaaaa-0000-4000-8000-0000000000f2'));
select case when (select count(*) from public.design_files where id = 'aaaaaaaa-0000-4000-8000-0000000000f3') = 1 then 'OK' else 'FAIL' end as visitor_reads_shared_file;
select case when (select count(*) from public.public_designs where is_example) = 6 then 'OK' else 'FAIL' end as visitor_sees_6_examples;
select pg_temp.expect_none('visitor: no storage object readable by path of unshared file', (select count(*) from storage.objects where bucket_id = 'design-files' and name like 'aaaaaaaa-%'));
reset role;

-- Bob, another signed-in user
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select pg_temp.expect_none('bob: cannot read ana designs', (select count(*) from public.designs where owner_id = 'aaaaaaaa-0000-4000-8000-000000000001'));
select pg_temp.expect_none('bob: cannot read ana projects', (select count(*) from public.projects));
select pg_temp.expect_none('bob: unshared file hidden', (select count(*) from public.design_files where id in ('aaaaaaaa-0000-4000-8000-0000000000f1', 'aaaaaaaa-0000-4000-8000-0000000000f2')));
do $$ begin
  update public.designs set title = 'hacked' where id = 'aaaaaaaa-0000-4000-8000-0000000000d2';
  if found then raise notice 'FAIL bob changed ana design'; else raise notice 'OK bob cannot change ana design'; end if;
  delete from public.designs where id = 'aaaaaaaa-0000-4000-8000-0000000000d2';
  if found then raise notice 'FAIL bob deleted ana design'; else raise notice 'OK bob cannot delete ana design'; end if;
  update public.design_files set shared = true where id = 'aaaaaaaa-0000-4000-8000-0000000000f1';
  if found then raise notice 'FAIL bob shared ana file'; else raise notice 'OK bob cannot change ana file'; end if;
  delete from public.projects where id = 'aaaaaaaa-0000-4000-8000-0000000000a1';
  if found then raise notice 'FAIL bob deleted ana project'; else raise notice 'OK bob cannot delete ana project'; end if;
end $$;
do $$ begin
  begin insert into public.design_files (design_id, kind, name, shared, content) values ('aaaaaaaa-0000-4000-8000-0000000000d2', 'skill', 'x', true, 'x');
    raise notice 'FAIL bob added a file to ana design';
  exception when others then raise notice 'OK bob cannot add file to ana design (%)', sqlstate; end;
  begin insert into public.designs (title, project_id) values ('x', 'aaaaaaaa-0000-4000-8000-0000000000a1');
    raise notice 'FAIL bob used ana project';
  exception when others then raise notice 'OK bob cannot use ana project (%)', sqlstate; end;
  begin insert into public.designs (title, image_path) values ('x', 'aaaaaaaa-0000-4000-8000-000000000001/q.png');
    raise notice 'FAIL bob pointed at ana image';
  exception when others then raise notice 'OK bob cannot point at ana image (%)', sqlstate; end;
  begin execute 'insert into public.designs (owner_id, title) values (''aaaaaaaa-0000-4000-8000-000000000001'', ''x'')';
    raise notice 'FAIL bob wrote owner_id';
  exception when others then raise notice 'OK bob cannot write owner_id (%)', sqlstate; end;
  begin execute 'insert into public.designs (title, is_example) values (''x'', true)';
    raise notice 'FAIL bob wrote is_example';
  exception when others then raise notice 'OK bob cannot write is_example (%)', sqlstate; end;
  begin execute 'update public.designs set replicate_count = 999';
    raise notice 'FAIL bob wrote replicate_count';
  exception when others then raise notice 'OK bob cannot write replicate_count (%)', sqlstate; end;
  begin execute 'insert into public.replications (design_id, user_id) values (''aaaaaaaa-0000-4000-8000-0000000000d2'', ''aaaaaaaa-0000-4000-8000-000000000001'')';
    raise notice 'FAIL bob replicated as ana';
  exception when others then raise notice 'OK bob cannot replicate as ana (%)', sqlstate; end;
  begin perform public.replicate_design('aaaaaaaa-0000-4000-8000-0000000000d1');
    raise notice 'FAIL bob replicated a private design';
  exception when others then raise notice 'OK bob cannot replicate a private design (%)', sqlstate; end;
end $$;
select case when public.replicate_design('aaaaaaaa-0000-4000-8000-0000000000d2') = 1
             and public.replicate_design('aaaaaaaa-0000-4000-8000-0000000000d2') = 1 then 'OK' else 'FAIL' end as bob_replicates_once;
reset role;

-- Ana sees bob's replication only as a count
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select pg_temp.expect_none('ana: cannot read bob replications', (select count(*) from public.replications));
reset role;

rollback;
