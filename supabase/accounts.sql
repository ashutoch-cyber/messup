-- =====================================================================================
--  MessUp PART 3: ACCOUNTS
--   * admin logins by username (e.g. "ashutosh") or email, created by other admins
--   * at most 4 admins, enforced by the database
--   * first-admin setup with a one-time setup code (nobody else can grab admin first)
--   * profiles: each person's own settings (name, hostel, theme, avatar, favourites,
--     attendance) in their own row. Nobody else can read or change it.
--  Run AFTER parts 1 and 2. Safe to re-run.
-- =====================================================================================

create extension if not exists pgcrypto with schema extensions;
create schema if not exists messup_private;
revoke all on schema messup_private from public;
grant usage on schema messup_private to anon, authenticated;

-- ---------- admin usernames + the 4-admin limit ----------
alter table public.admins add column if not exists username text;
alter table public.admins add column if not exists name text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'admins_username_format') then
    alter table public.admins add constraint admins_username_format
      check (username is null or username ~ '^[a-z0-9][a-z0-9._-]{2,29}$');
  end if;
end $$;
create unique index if not exists admins_username_key on public.admins (username);

create or replace function messup_private.admin_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  lock table public.admins in share row exclusive mode;     -- two admins added at once can't both slip past the limit
  if (select count(*) from public.admins) >= 4 then
    raise exception 'max-admins' using errcode = 'P0001', hint = 'MessUp allows at most 4 admins';
  end if;
  return new;
end $$;
drop trigger if exists admin_cap on public.admins;
create trigger admin_cap before insert on public.admins for each row execute function messup_private.admin_cap();

-- usernames sign in with an internal address: ashutosh -> ashutosh@admin.messup.local
create or replace function messup_private.username_email(p_username text) returns text
language sql immutable set search_path = '' as $$ select lower(p_username) || '@admin.messup.local' $$;

-- creates a ready-to-use (already confirmed) email+password login
create or replace function messup_private.make_login(p_email text, p_password text, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change,
                          email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', lower(p_email),
          extensions.crypt(p_password, extensions.gen_salt('bf', 10)), now(),
          jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
          jsonb_build_object('full_name', coalesce(p_name, '')), now(), now(),
          '', '', '', '', '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text,
          jsonb_build_object('sub', uid::text, 'email', lower(p_email), 'email_verified', true),
          'email', now(), now(), now());
  return uid;
end $$;
revoke all on function messup_private.make_login(text, text, text) from public, anon, authenticated;
revoke all on function messup_private.admin_cap() from public, anon, authenticated;

create or replace function messup_private.password_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p is not null and char_length(p) between 8 and 72 and p ~ '[A-Za-z]' and p ~ '[0-9]'
$$;

-- ---------- add an admin (admins only) ----------
-- p_login: an email, or a username (letters, numbers, . _ -). Returns:
--   'created'      new login made with this password
--   'promoted'     that email already had a MessUp account: it became admin, its own password still applies
--   'already-admin', 'max-admins', 'bad-login', 'weak-password'
create or replace function public.create_admin_account(p_login text, p_password text, p_name text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_login text := lower(trim(coalesce(p_login, ''))); v_email text; v_user text; v_id uuid; v_name text := left(regexp_replace(coalesce(p_name, ''), '[<>]', '', 'g'), 60);
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if (select count(*) from public.admins) >= 4 then return 'max-admins'; end if;
  if position('@' in v_login) > 0 then
    if v_login !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or char_length(v_login) > 120 then return 'bad-login'; end if;
    v_email := v_login;
  else
    if v_login !~ '^[a-z0-9][a-z0-9._-]{2,29}$' then return 'bad-login'; end if;
    v_user := v_login; v_email := messup_private.username_email(v_login);
  end if;
  select id into v_id from auth.users where lower(email) = v_email limit 1;
  if v_id is not null then
    if exists (select 1 from public.admins where user_id = v_id) then return 'already-admin'; end if;
    insert into public.admins (user_id, email, username, name, added_by) values (v_id, v_email, v_user, nullif(v_name, ''), auth.uid());
    insert into public.admin_audit (user_id, email, action, target) values (auth.uid(), auth.jwt() ->> 'email', 'ADD admin (existing account)', coalesce(v_user, v_email));
    return 'promoted';
  end if;
  if not messup_private.password_ok(p_password) then return 'weak-password'; end if;
  v_id := messup_private.make_login(v_email, p_password, v_name);
  insert into public.admins (user_id, email, username, name, added_by) values (v_id, v_email, v_user, nullif(v_name, ''), auth.uid());
  insert into public.admin_audit (user_id, email, action, target) values (auth.uid(), auth.jwt() ->> 'email', 'ADD admin', coalesce(v_user, v_email));
  return 'created';
end $$;
revoke all on function public.create_admin_account(text, text, text) from public, anon;
grant execute on function public.create_admin_account(text, text, text) to authenticated;

-- remove admin rights; a username-only login (made just for the admin panel) is deleted completely
create or replace function public.remove_admin(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_mail text; v_name text;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if (select count(*) from public.admins) <= 1 then return 'last-admin'; end if;
  select email, coalesce(username, email) into v_mail, v_name from public.admins where user_id = p_user;
  if v_mail is null then return 'not-admin'; end if;
  delete from public.admins where user_id = p_user;
  if v_mail like '%@admin.messup.local' then delete from auth.users where id = p_user; end if;
  insert into public.admin_audit (user_id, email, action, target) values (auth.uid(), auth.jwt() ->> 'email', 'REMOVE admin', v_name);
  return 'ok';
end $$;
revoke all on function public.remove_admin(uuid) from public, anon;
grant execute on function public.remove_admin(uuid) to authenticated;

-- ---------- first admin: one-time setup code ----------
create table if not exists messup_private.setup_codes (
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0
);
revoke all on messup_private.setup_codes from public, anon, authenticated;

-- run in the SQL editor:  select messup_private.new_setup_code();   -> shows a code once, valid 48 hours
create or replace function messup_private.new_setup_code() returns text
language plpgsql security definer set search_path = '' as $$
declare raw text := upper(translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/=0O1IL', 'XYZ9P2JK'));
        code text := substr(raw, 1, 4) || '-' || substr(raw, 5, 4) || '-' || substr(raw, 9, 4);
begin
  delete from messup_private.setup_codes where true;   -- Supabase API refuses DELETE without WHERE
  insert into messup_private.setup_codes (code_hash, expires_at) values (extensions.crypt(code, extensions.gen_salt('bf', 8)), now() + interval '48 hours');
  return code;
end $$;
revoke all on function messup_private.new_setup_code() from public, anon, authenticated;

-- true only while MessUp has no admin yet (the admin page then shows "first-time setup")
create or replace function public.admin_setup_needed() returns boolean
language sql stable security definer set search_path = '' as $$ select not exists (select 1 from public.admins) $$;
revoke all on function public.admin_setup_needed() from public;
grant execute on function public.admin_setup_needed() to anon, authenticated;

create or replace function public.claim_first_admin(p_code text, p_username text, p_password text, p_name text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare r record; v_user text := lower(trim(coalesce(p_username, ''))); v_id uuid;
begin
  lock table public.admins in share row exclusive mode;
  if exists (select 1 from public.admins) then return 'already-set-up'; end if;
  select * into r from messup_private.setup_codes where expires_at > now() limit 1;
  if not found then return 'no-code'; end if;
  if r.attempts >= 10 then return 'locked'; end if;
  if extensions.crypt(upper(trim(coalesce(p_code, ''))), r.code_hash) <> r.code_hash then
    update messup_private.setup_codes set attempts = attempts + 1 where true;
    return 'bad-code';
  end if;
  if v_user !~ '^[a-z0-9][a-z0-9._-]{2,29}$' then return 'bad-login'; end if;
  if not messup_private.password_ok(p_password) then return 'weak-password'; end if;
  if exists (select 1 from auth.users where lower(email) = messup_private.username_email(v_user)) then return 'taken'; end if;
  v_id := messup_private.make_login(messup_private.username_email(v_user), p_password, left(coalesce(p_name, v_user), 60));
  insert into public.admins (user_id, email, username, name) values (v_id, messup_private.username_email(v_user), v_user, left(coalesce(p_name, v_user), 60));
  delete from messup_private.setup_codes where true;   -- Supabase API refuses DELETE without WHERE
  insert into public.admin_audit (user_id, email, action, target) values (v_id, messup_private.username_email(v_user), 'FIRST ADMIN set up', v_user);
  return 'ok';
end $$;
revoke all on function public.claim_first_admin(text, text, text, text) from public;
grant execute on function public.claim_first_admin(text, text, text, text) to anon, authenticated;

-- ---------- profiles: each person's own settings, private to them ----------
create table if not exists public.profiles (
  user_id     uuid primary key default auth.uid() references auth.users on delete cascade,
  name        text check (name is null or (char_length(name) <= 60 and name !~ '[<>]')),
  hostel      text check (hostel is null or hostel in ('boys', 'girls')),
  branch      text check (branch is null or (char_length(branch) <= 30 and branch !~ '[<>]')),
  year        text check (year is null or year in ('', '1st', '2nd', '3rd', '4th')),
  reg         text check (reg is null or reg ~ '^[0-9A-Za-z]{0,14}$'),
  avatar      jsonb check (avatar is null or (jsonb_typeof(avatar) = 'object' and pg_column_size(avatar) < 4000)),
  theme       text check (theme is null or theme ~ '^[a-z0-9-]{1,20}$'),
  admin_theme text check (admin_theme is null or admin_theme ~ '^[a-z0-9-]{1,20}$'),
  prefs       jsonb not null default '{}'::jsonb check (jsonb_typeof(prefs) = 'object' and pg_column_size(prefs) < 4000),
  favs        jsonb not null default '[]'::jsonb check (jsonb_typeof(favs) = 'array' and pg_column_size(favs) < 20000),
  att         jsonb check (att is null or (jsonb_typeof(att) = 'object' and pg_column_size(att) < 400000)),
  updated_at  timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "own profile: read" on public.profiles;
drop policy if exists "own profile: add" on public.profiles;
drop policy if exists "own profile: change" on public.profiles;
drop policy if exists "own profile: delete" on public.profiles;
create policy "own profile: read"   on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy "own profile: add"    on public.profiles for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own profile: change" on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own profile: delete" on public.profiles for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.profiles from anon;
grant select, insert, update, delete on public.profiles to authenticated;
