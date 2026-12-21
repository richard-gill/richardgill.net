-- The People's Hot Dogs: fans send in their own hot dog photos; they only appear once approved.
-- Run once in Supabase → SQL Editor → New query → Run. Safe to re-run.
--
-- After running it, make yourself a moderator (see the bottom of this file).

-- ---------- submissions ----------
create table if not exists public.fan_submissions (
	id uuid primary key default gen_random_uuid(),
	created_at timestamptz not null default now(),
	status text not null default 'pending' check (status in ('pending', 'approved')),
	reviewed_at timestamptz,
	name text not null check (char_length(name) between 1 and 40),
	place text not null check (char_length(place) between 1 and 80),
	country text check (country is null or char_length(country) between 1 and 60),
	caption text check (caption is null or char_length(caption) <= 280),
	-- Rounded to about 1km by the site before saving.
	lat double precision check (lat is null or lat between -90 and 90),
	lng double precision check (lng is null or lng between -180 and 180),
	photo_path text not null unique check (photo_path ~ '^u/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'),
	width int not null check (width between 1 and 4000),
	height int not null check (height between 1 and 4000),
	consent boolean not null check (consent)
);
alter table public.fan_submissions enable row level security;

-- ---------- moderators ----------
-- Supabase Auth users listed here can see pending photos and approve or delete them.
create table if not exists public.moderators (
	user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.moderators enable row level security; -- no policies: nobody reads it directly

create or replace function public.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
	select exists (select 1 from public.moderators where user_id = auth.uid());
$$;
grant execute on function public.is_moderator() to anon, authenticated;

-- ---------- who can do what ----------
-- Visitors may add a submission (only the fields below; status always starts as 'pending')
-- and read approved ones (without the review fields).
revoke all on public.fan_submissions from anon, authenticated;
grant insert (name, place, country, caption, lat, lng, photo_path, width, height, consent)
	on public.fan_submissions to anon, authenticated;
grant select (id, created_at, name, place, country, caption, lat, lng, photo_path, width, height)
	on public.fan_submissions to anon;
grant select, delete on public.fan_submissions to authenticated;
grant update (status, reviewed_at) on public.fan_submissions to authenticated;

drop policy if exists "fans can submit" on public.fan_submissions;
create policy "fans can submit"
	on public.fan_submissions for insert
	to anon, authenticated
	with check (
		status = 'pending'
		and reviewed_at is null
		and created_at between now() - interval '5 minutes' and now() + interval '1 minute'
	);

drop policy if exists "everyone sees approved" on public.fan_submissions;
create policy "everyone sees approved"
	on public.fan_submissions for select
	to anon, authenticated
	using (status = 'approved' or public.is_moderator());

drop policy if exists "moderators review" on public.fan_submissions;
create policy "moderators review"
	on public.fan_submissions for update
	to authenticated
	using (public.is_moderator())
	with check (public.is_moderator());

drop policy if exists "moderators delete" on public.fan_submissions;
create policy "moderators delete"
	on public.fan_submissions for delete
	to authenticated
	using (public.is_moderator());

-- ---------- photo storage ----------
-- Public bucket, so approved photos load straight from Supabase. Pending photos have random
-- names that only appear in rows the public can't read, and the bucket can't be listed.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fan-photos', 'fan-photos', true, 3145728, array['image/jpeg'])
on conflict (id) do update
	set public = excluded.public,
	    file_size_limit = excluded.file_size_limit,
	    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "fans can upload photos" on storage.objects;
create policy "fans can upload photos"
	on storage.objects for insert
	to anon, authenticated
	with check (
		bucket_id = 'fan-photos'
		and name ~ '^u/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
	);

drop policy if exists "moderators can delete photos" on storage.objects;
create policy "moderators can delete photos"
	on storage.objects for delete
	to authenticated
	using (bucket_id = 'fan-photos' and public.is_moderator());

-- ---------- make yourself a moderator (once) ----------
-- 1. Supabase → Authentication → Users → Add user → Create new user:
--    your email and a strong password, with "Auto Confirm User" ticked.
-- 2. Run this, with your email:
--
--    insert into public.moderators (user_id)
--    select id from auth.users where email = 'you@example.com'
--    on conflict do nothing;
--
-- 3. Optional but sensible: Authentication → Sign In / Providers → turn off "Allow new users to sign up",
--    so the only accounts are the ones you create. (Other accounts can't moderate anyway.)
