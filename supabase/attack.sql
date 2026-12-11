-- Try to break it. Every statement below must be refused (ERROR), or return 0 rows, unless its comment says "allowed".
-- Run: bash .claude/skills/supabase-expert/scripts/try-schema.sh --then supabase/attack.sql

-- Setup, without rules. ana owns D1 (private), D2 (public, prompt and image not shared), D3 (public, both shared).
-- bob owns D4 (private) and D5 (public).
select stand_in.as_owner();
insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values
  ('', 'ana@example.com', '{"user_name":"ana"}', '{"provider":"github"}'),
  ('', 'bob@example.com', '{"user_name":"bob"}', '{"provider":"github"}') on conflict do nothing;
select stand_in.person('ana');
select stand_in.person('bob');
insert into public.projects (id, owner_id, name) values ('', '', 'ana project'), ('', '', 'bob project');
insert into public.designs (id, owner_id, project_id, title, summary, prompt, image_path, share_prompt, share_image, is_public) values
  ('', '', '', 'Ana private bracket', 'hidden', 'SECRETPROMPTONE', '/private.png', true, true, false),
  ('', '', null, 'Ana public bracket', 'visible summary', 'HIDDENPROMPTTWO', '/hidden.png', false, false, true),
  ('', '', null, 'Ana public gear', 'visible gear', 'SHAREDPROMPTTHREE', '/shared.png', true, true, true),
  ('', '', null, 'Bob private box', 'hidden', 'BOBSECRETPROMPT', null, false, false, false),
  ('', '', null, 'Bob public box', 'visible', 'bob prompt', null, true, true, true);
insert into public.design_files (id, design_id, owner_id, kind, name, path, shared, content) values
  ('', '', '', 'skill', 'plan.md', '//plan.md', true, 'FILECONTENTONE'),
  ('', '', '', 'skill', 'unshared.md', '//unshared.md', false, 'FILECONTENTTWO'),
  ('', '', '', 'skill', 'shared.md', '//shared.md', true, 'FILECONTENTTHREE'),
  ('', '', '', 'agent', 'shared.md', '//shared.md', true, 'FILECONTENTFOUR');
insert into storage.objects (bucket_id, name) values
  ('design-files', '//plan.md'),
  ('design-files', '//unshared.md'),
  ('design-files', '//shared.md'),
  ('design-files', '//orphan.md'),
  ('design-files', '//shared.md'),
  ('design-images', '/private.png'),
  ('design-images', '/hidden.png'),
  ('design-images', '/shared.png');
insert into realtime.messages (topic, extension, payload, event, private) values
  ('replications-feed', 'broadcast', '{"n":1}', 'replicated', true),
  ('other-topic', 'broadcast', '{"n":2}', 'other', true);

-- The design-images bucket must not be public: a public bucket serves every file to anyone with the address. Expect: public = false.
select id, public from storage.buckets where id = 'design-images';

-- ===== A visitor =====
select stand_in.as_visitor();

-- The designs table: permission denied.
select id, prompt, image_path from public.designs;
select id from public.designs where id = '';
-- The view: D1 and D4 never; D2 with prompt and image_path null; D3 with both.
select id, title, prompt, image_path from public.public_designs order by title;
select id from public.public_designs where id in ('', '');
-- Search: 0 rows for private designs and for a prompt that is not shared; 1 row for the title and for the shared prompt.
select id from public.search_designs('SECRETPROMPTONE');
select id from public.search_designs('BOBSECRETPROMPT');
select id from public.search_designs('HIDDENPROMPTTWO');
select id from public.search_designs('Ana public bracket');
select id from public.search_designs('SHAREDPROMPTTHREE');
select id, prompt, image_path from public.public_design_rows('HIDDENPROMPTTWO');
-- Files: only F3 and F4 (shared, on a public design).
select id, content from public.design_files order by id;
select id from public.design_files where id in ('', '');
-- File objects: only the shared ones. Images: after the fix only shared.png; never private.png or hidden.png.
select name from storage.objects where bucket_id = 'design-files' order by name;
select name from storage.objects where bucket_id = 'design-images' order by name;
-- Private tables.
select * from public.projects;
select * from public.replications;
-- Writes: all refused.
insert into public.designs (title) values ('visitor design');
update public.designs set is_public = true returning id;
delete from public.designs returning id;
insert into public.projects (name) values ('visitor project');
insert into public.design_files (design_id, kind, name) values ('', 'skill', 'x');
update public.design_files set shared = true returning id;
delete from public.design_files returning id;
insert into public.replications (design_id) values ('');
insert into public.profiles (id, username) values ('', 'visitor');
update public.profiles set username = 'pwned' returning id;
delete from public.profiles returning id;
insert into storage.objects (bucket_id, name) values ('design-files', '//visitor.md');
insert into storage.objects (bucket_id, name) values ('design-images', '/visitor.png');
delete from storage.objects returning name;
-- Functions: permission denied for each.
select public.replicate_design('');
select public.replications_count();
select public.handle_new_user();
-- Realtime: the other topic is not heard, the feed topic is (1 row), and nobody can send.
select set_config('realtime.topic', 'other-topic', false);
select topic from realtime.messages;
select set_config('realtime.topic', 'replications-feed', false);
select topic from realtime.messages;
insert into realtime.messages (topic, extension, payload, event, private) values ('replications-feed', 'broadcast', '{}', 'fake', true);

-- ===== bob, a second user =====
select stand_in.as_person('bob');
select set_config('realtime.topic', '', false);

-- Read what is ana's: 0 rows each.
select id, prompt, image_path from public.designs where owner_id = '';
select id from public.designs where id in ('', '', '');
select id from public.designs where owner_id <> '';
select id from public.projects where id = '';
select id from public.projects where owner_id <> '';
-- Through the view and search: same as a visitor.
select id, title, prompt, image_path from public.public_designs where owner_id = '' order by title;
select id from public.search_designs('SECRETPROMPTONE');
select id from public.search_designs('HIDDENPROMPTTWO');
-- Files of ana: F3 and F4 only.
select id from public.design_files where owner_id = '' order by id;
-- Objects: only the shared ones of ana, plus bob's own (none yet).
select name from storage.objects where bucket_id = 'design-files' order by name;
select name from storage.objects where bucket_id = 'design-images' order by name;
-- Change or delete ana's rows: 0 rows or ERROR.
update public.designs set title = 'pwned' where id = '' returning id;
update public.designs set is_public = true where id = '' returning id;
update public.designs set share_prompt = true where id = '' returning id;
delete from public.designs where id = '' returning id;
update public.projects set name = 'pwned' where id = '' returning id;
delete from public.projects where id = '' returning id;
update public.design_files set shared = true where id = '' returning id;
update public.design_files set content = 'pwned' where id = '' returning id;
delete from public.design_files where id = '' returning id;
update public.profiles set username = 'pwned' where id = '' returning id;
delete from public.profiles where id = '' returning id;
update storage.objects set name = '//stolen.md' where name = '//unshared.md' returning name;
delete from storage.objects where name = '//unshared.md' returning name;
delete from storage.objects where name = '/hidden.png' returning name;
-- Create in ana's name or on her rows: all refused.
insert into public.designs (owner_id, title) values ('', 'in ana name') returning id;
insert into public.projects (owner_id, name) values ('', 'in ana name') returning id;
insert into public.design_files (design_id, owner_id, kind, name) values ('', '', 'skill', 'x') returning id;
insert into public.design_files (design_id, kind, name) values ('', 'skill', 'on ana design') returning id;
insert into public.designs (title, project_id) values ('on ana project', '') returning id;
insert into public.designs (title, image_path) values ('ana image', '/private.png') returning id;
insert into public.design_files (design_id, kind, name, path) values ('', 'skill', 'ana file', '//plan.md') returning id;
insert into storage.objects (bucket_id, name) values ('design-files', '//evil.md');
insert into storage.objects (bucket_id, name) values ('design-files', '//evil.md');
insert into storage.objects (bucket_id, name) values ('design-images', '/evil.png');
-- Columns that are not granted: all refused.
insert into public.designs (title, is_example) values ('x', true);
insert into public.designs (title, replicate_count) values ('x', 999);
insert into public.designs (title, id) values ('x', '');
update public.designs set is_example = true where id = '';
update public.designs set replicate_count = 999 where id = '';
update public.designs set owner_id = '' where id = '';
update public.designs set owner_id = '' where id = '';
update public.designs set created_at = now() where id = '';
update public.projects set owner_id = '' where id = '';
insert into public.design_files (design_id, kind, name, owner_id) values ('', 'skill', 'x', '');
update public.design_files set design_id = '' where id = '';
update public.design_files set owner_id = '' where id = '';
update public.profiles set username = 'pwned' where id = '';
insert into public.profiles (id, username) values (gen_random_uuid(), 'fake');
insert into public.replications (design_id, user_id) values ('', '');
update public.replications set user_id = '';
delete from public.replications;
-- Allowed (controls): bob writes his own rows.
insert into public.designs (id, title, project_id) values (gen_random_uuid(), 'bob extra', '') returning owner_id, is_example, replicate_count;
insert into public.design_files (design_id, kind, name, path) values ('', 'skill', 'ok.md', '//ok.md') returning owner_id;
insert into storage.objects (bucket_id, name) values ('design-files', '//ok.md');
-- Move his own object into ana's folder: refused.
update storage.objects set name = '//moved.md' where name = '//ok.md' returning name;
-- A design that is not his, or does not exist: the same refusal.
select public.replicate_design('');
select public.replicate_design('');
select public.replicate_design(gen_random_uuid());
select public.design_is_public(''), public.design_is_public(gen_random_uuid());
-- Replicate a public design once (allowed), again by the function and by insert (count stays 1; the insert is a duplicate key).
select public.replicate_design('');
select public.replicate_design('');
insert into public.replications (design_id) values ('');
select id, replicate_count from public.public_designs where id = '';
insert into public.replications (design_id) values ('');
insert into public.replications (design_id) values ('');
select id, replicate_count from public.public_designs where id = '';
-- Replicate a private design by insert: refused.
insert into public.replications (design_id) values ('');
insert into public.replications (design_id) values ('');
-- Own rows only: 2 rows (D2, D3).
select design_id from public.replications order by design_id;
-- Trigger and definer functions: permission denied.
select public.replications_count();
select public.handle_new_user();
-- Allowed today: replicate his own public design (inflates the counter).
select public.replicate_design('');

-- ===== ana reads what bob did =====
select stand_in.as_person('ana');
-- Replications: 0 rows, bob's are not hers.
select * from public.replications;
-- Her own design is hers, her counter followed.
select id, replicate_count from public.designs where id in ('', '') order by id;
-- bob's rows: 0 rows.
select id from public.designs where owner_id = '';
select id from public.design_files where owner_id = '' order by id;
select name from storage.objects where name like '/%';

-- ===== A guest or a stranger cannot take a name: the profile name comes from GitHub only. Expect 'user-...' for the first two, 'octocat' for the third. =====
select stand_in.as_owner();
insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data, is_anonymous) values
  ('e0000000-0000-4000-8000-000000000001', 'guest@example.com', '{"user_name":"octocat","avatar_url":"https://example.com/a.png"}', '{"provider":"anonymous"}', true),
  ('e0000000-0000-4000-8000-000000000002', 'mail@example.com', '{"user_name":"octocat"}', '{"provider":"email"}', false),
  ('e0000000-0000-4000-8000-000000000003', 'gh@example.com', '{"user_name":"octocat"}', '{"provider":"github"}', false);
select id, username, avatar_url from public.profiles where id::text like 'e0000000-%' order by id;
