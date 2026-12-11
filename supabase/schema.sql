alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, public;

-- Profiles: one per user, filled from GitHub sign-in.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  avatar_url text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
grant select on public.profiles to anon, authenticated;
create policy "profiles: everyone reads" on public.profiles for select to anon, authenticated using (true);

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, avatar_url)
  values (new.id,
          coalesce(new.raw_user_meta_data ->> 'user_name', 'user-' || left(new.id::text, 8)),
          new.raw_user_meta_data ->> 'avatar_url')
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Projects: private to their owner.
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  created_at timestamptz not null default now()
);
create index projects_owner on public.projects (owner_id);
alter table public.projects enable row level security;
grant select, delete on public.projects to authenticated;
grant insert (name), update (name) on public.projects to authenticated;
create policy "projects: owner reads" on public.projects for select to authenticated using ((select auth.uid()) = owner_id);
create policy "projects: owner adds" on public.projects for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "projects: owner changes" on public.projects for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "projects: owner deletes" on public.projects for delete to authenticated using ((select auth.uid()) = owner_id);

-- Designs: the owner reads the table; everyone else reads the public_designs view.
create table public.designs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid default auth.uid() references public.profiles (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  summary text check (char_length(summary) <= 1000),
  prompt text check (char_length(prompt) <= 8000),
  engine text not null default 'freecad' check (engine in ('freecad', 'solidcraft', 'openscad')),
  kind text not null default 'prompt' check (kind in ('prompt', 'reverse')),
  image_path text check (char_length(image_path) <= 300),
  share_prompt boolean not null default false,
  share_image boolean not null default false,
  is_public boolean not null default false,
  is_example boolean not null default false,
  replicate_count integer not null default 0,
  created_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('simple', title || ' ' || coalesce(summary, '') || ' ' || case when share_prompt then coalesce(prompt, '') else '' end)
  ) stored
);
create index designs_owner on public.designs (owner_id);
create index designs_project on public.designs (project_id);
create index designs_public on public.designs (is_public, created_at desc);
create index designs_fts on public.designs using gin (fts);
alter table public.designs enable row level security;
grant select, delete on public.designs to authenticated;
grant insert (project_id, title, summary, prompt, engine, kind, image_path, share_prompt, share_image, is_public),
      update (project_id, title, summary, prompt, engine, kind, image_path, share_prompt, share_image, is_public)
  on public.designs to authenticated;
create policy "designs: owner reads" on public.designs for select to authenticated using ((select auth.uid()) = owner_id);
create policy "designs: owner adds" on public.designs for insert to authenticated
  with check ((select auth.uid()) = owner_id
              and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid())))
              and (image_path is null or image_path like (select auth.uid())::text || '/%'));
create policy "designs: owner changes" on public.designs for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id
              and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid())))
              and (image_path is null or image_path like (select auth.uid())::text || '/%'));
create policy "designs: owner deletes" on public.designs for delete to authenticated using ((select auth.uid()) = owner_id);

-- Is this design public? Used by rules that anon reaches, without granting anon the designs table.
create function public.design_is_public(p_design uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select d.is_public from public.designs d where d.id = p_design), false)
$$;
revoke execute on function public.design_is_public(uuid) from public;
grant execute on function public.design_is_public(uuid) to anon, authenticated;

-- Files of a design: skills, agents and models.
create table public.design_files (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null references public.designs (id) on delete cascade,
  owner_id uuid default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('skill', 'agent', 'model')),
  name text not null check (char_length(name) between 1 and 200),
  path text check (char_length(path) <= 400),
  size_bytes integer check (size_bytes >= 0),
  shared boolean not null default false,
  content text check (char_length(content) <= 20000),
  created_at timestamptz not null default now()
);
create index design_files_design on public.design_files (design_id);
create index design_files_owner on public.design_files (owner_id);
create index design_files_path on public.design_files (path);
alter table public.design_files enable row level security;
grant select on public.design_files to anon, authenticated;
grant delete on public.design_files to authenticated;
grant insert (design_id, kind, name, path, size_bytes, shared, content),
      update (name, path, size_bytes, shared, content)
  on public.design_files to authenticated;
create policy "files: owner, or shared on a public design" on public.design_files for select to anon, authenticated
  using ((select auth.uid()) = owner_id or (shared and public.design_is_public(design_id)));
create policy "files: owner adds to own design" on public.design_files for insert to authenticated
  with check ((select auth.uid()) = owner_id
              and exists (select 1 from public.designs d where d.id = design_id and d.owner_id = (select auth.uid()))
              and (path is null or path like (select auth.uid())::text || '/' || design_id::text || '/%'));
create policy "files: owner changes" on public.design_files for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id
              and (path is null or path like (select auth.uid())::text || '/' || design_id::text || '/%'));
create policy "files: owner deletes" on public.design_files for delete to authenticated using ((select auth.uid()) = owner_id);

-- Public designs, with the prompt and the image only when their owner shared them.
create function public.public_design_rows(q text default null)
returns table (
  id uuid, owner_id uuid, username text, avatar_url text, title text, summary text, prompt text,
  engine text, kind text, image_path text, is_example boolean, replicate_count integer, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select d.id, d.owner_id, p.username, p.avatar_url, d.title, d.summary,
         case when d.share_prompt then d.prompt end,
         d.engine, d.kind,
         case when d.share_image then d.image_path end,
         d.is_example, d.replicate_count, d.created_at
  from public.designs d
  left join public.profiles p on p.id = d.owner_id
  where d.is_public
    and (q is null or btrim(q) = '' or d.fts @@ websearch_to_tsquery('simple', q))
  order by d.created_at desc
$$;
revoke execute on function public.public_design_rows(text) from public;
grant execute on function public.public_design_rows(text) to anon, authenticated;

create view public.public_designs with (security_invoker = true) as
  select * from public.public_design_rows(null);
grant select on public.public_designs to anon, authenticated;

create function public.search_designs(q text) returns setof public.public_designs
language sql stable security invoker set search_path = '' as $$
  select * from public.public_design_rows(q)
$$;
revoke execute on function public.search_designs(text) from public;
grant execute on function public.search_designs(text) to anon, authenticated;

-- Replications: one per user and design; the count on the design follows.
create table public.replications (
  design_id uuid not null references public.designs (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (design_id, user_id)
);
create index replications_user on public.replications (user_id);
alter table public.replications enable row level security;
grant select on public.replications to authenticated;
grant insert (design_id) on public.replications to authenticated;
create policy "replications: own rows" on public.replications for select to authenticated using ((select auth.uid()) = user_id);
create policy "replications: add own on a public design" on public.replications for insert to authenticated
  with check ((select auth.uid()) = user_id and public.design_is_public(design_id));

create function public.replications_count() returns trigger language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.designs set replicate_count = replicate_count + 1 where id = new.design_id returning replicate_count into n;
  perform realtime.send(jsonb_build_object('design_id', new.design_id, 'replicate_count', n), 'replicated', 'replications-feed', true);
  return null;
end $$;
revoke execute on function public.replications_count() from public, anon, authenticated;
create trigger replications_count after insert on public.replications for each row execute function public.replications_count();

create function public.replicate_design(p_design uuid) returns integer
language plpgsql volatile security invoker set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if not public.design_is_public(p_design) then
    raise exception 'design not found' using errcode = 'P0002';
  end if;
  insert into public.replications (design_id) values (p_design) on conflict do nothing;
  return (select v.replicate_count from public.public_designs v where v.id = p_design);
end $$;
revoke execute on function public.replicate_design(uuid) from public, anon;
grant execute on function public.replicate_design(uuid) to authenticated;

-- Realtime: everyone, signed out too, hears the public counter feed.
create policy "replications-feed: everyone listens" on realtime.messages for select to anon, authenticated
  using ((select realtime.topic()) = 'replications-feed' and realtime.messages.extension = 'broadcast');

-- Storage: concept images (public bucket) and design files (private, readable when the row is).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('design-images', 'design-images', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('design-files', 'design-files', false, 20971520, null);

create policy "design-images: owner adds" on storage.objects for insert to authenticated
  with check (bucket_id = 'design-images' and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text);
create policy "design-images: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'design-images' and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text);
create policy "design-images: owner replaces" on storage.objects for update to authenticated
  using (bucket_id = 'design-images' and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'design-images' and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text);
create policy "design-images: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'design-images' and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text);

create policy "design-files: owner adds to own design" on storage.objects for insert to authenticated
  with check (bucket_id = 'design-files'
              and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text
              and exists (select 1 from public.designs d
                          where d.id::text = (storage.foldername(storage.objects.name))[2] and d.owner_id = (select auth.uid())));
create policy "design-files: readable when its row is" on storage.objects for select to anon, authenticated
  using (bucket_id = 'design-files'
         and ((storage.foldername(storage.objects.name))[1] = (select auth.uid())::text
              or exists (select 1 from public.design_files f where f.path = storage.objects.name)));
create policy "design-files: owner replaces" on storage.objects for update to authenticated
  using (bucket_id = 'design-files' and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'design-files' and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text);
create policy "design-files: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'design-files' and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text);
