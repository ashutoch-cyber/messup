-- =====================================================================================
--  MessUp: COMPLETE DATABASE SETUP
--  Supabase dashboard -> SQL Editor -> New query -> paste ALL of this -> Run.
--  Safe to run again later (it only adds what's missing / updates functions).
--
--  Creates:
--   Part 1, student side : ratings, events (+ rate_store, log_event, public total views)
--   Part 2, admin side   : admins, mess_menu, stores, app_config, announcements, admin_audit,
--                          visits, view_counts, storage bucket "store-photos"
--   Part 3, accounts     : admin logins by username or email (max 4 admins), first-admin
--                          setup code, private per-person profiles
--  Security: row level security everywhere; students can only READ published content and
--  their OWN profile; only admins can change anything else.
--
--  AFTER running: create the first admin with a one-time setup code (see the very bottom).
-- =====================================================================================

-- PART 1: STUDENT APP (ratings & store taps)

-- MessUp shared ratings (security-hardened v2). Run once in Supabase -> SQL Editor -> New query -> Run.
-- Safe to re-run. Then copy Project URL + anon public key (Settings -> API) into stores-data.json "backend".
--
-- Security model
--  * Nobody (not even logged-in users) can read or change raw rows. The app can only:
--      - call rate_store()  -> validated, one rating per student/phone per store, rate-limited
--      - call log_event()   -> validated, rate-limited
--      - read the 4 public total views (no device ids, no user ids)
--  * When student accounts are live, ratings are tied to the account (auth.uid()), not the phone.
--    Set require_login = true below to stop anonymous ratings completely.

create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  require_login boolean not null default false     -- flip to true once sign-up is live
);
insert into public.app_settings (id) values (true) on conflict do nothing;

create table if not exists public.ratings (
  id bigint generated always as identity primary key,
  store_id text not null check (store_id ~ '^[a-z0-9-]{1,60}$'),
  stars int not null check (stars between 1 and 5),
  dishes text[] not null default '{}' check (cardinality(dishes) <= 12),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  device_id text not null,                          -- 'u:<user id>' or 'd:<random phone id>'
  created_at timestamptz not null default now(),
  unique (store_id, device_id)
);
create table if not exists public.events (
  id bigint generated always as identity primary key,
  store_id text not null check (store_id ~ '^[a-z0-9-]{1,60}$'),
  kind text not null check (kind in ('view','call','wa','copy','order')),
  query text check (char_length(query) <= 40),
  device_id text,
  created_at timestamptz not null default now()
);
create index if not exists ratings_device_time on public.ratings (device_id, created_at);
create index if not exists events_device_time on public.events (device_id, created_at);

alter table public.app_settings enable row level security;
alter table public.ratings enable row level security;
alter table public.events  enable row level security;
-- no policies = no direct access for anon/authenticated. Remove any old open policy:
drop policy if exists "app inserts events" on public.events;
revoke all on public.ratings, public.events, public.app_settings from anon, authenticated;

-- who is rating: the logged-in account if there is one, otherwise the random phone id
create or replace function public._messup_identity(p_device text)
returns text language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is not null then return 'u:' || auth.uid()::text; end if;
  if (select require_login from app_settings limit 1) then raise exception 'login required' using errcode = '42501'; end if;
  if p_device is null or p_device !~ '^d[0-9a-f]{32}$' then raise exception 'bad device id' using errcode = '22023'; end if;
  return 'd:' || p_device;
end $$;

drop function if exists public.rate_store(text,int,text[],text[],text);
create function public.rate_store(p_store text, p_stars int, p_dishes text[], p_tags text[], p_device text)
returns void language plpgsql security definer set search_path = public as $$
declare who text := _messup_identity(p_device);
begin
  if p_store !~ '^[a-z0-9-]{1,60}$' then raise exception 'bad store' using errcode = '22023'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'bad stars' using errcode = '22023'; end if;
  if exists (select 1 from unnest(coalesce(p_dishes,'{}')) d where char_length(d) > 60 or d ~ '[<>"`]') then raise exception 'bad dish' using errcode = '22023'; end if;
  if exists (select 1 from unnest(coalesce(p_tags,'{}')) t where t not in
     ('Tasty','Value for money','Big portion','Fast','Hygienic','Open late','Small portion','Slow')) then raise exception 'bad tag' using errcode = '22023'; end if;
  if (select count(*) from ratings where device_id = who and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'slow down' using errcode = '54000'; end if;
  insert into ratings (store_id, stars, dishes, tags, device_id)
  values (p_store, p_stars, (coalesce(p_dishes,'{}'::text[]))[1:12], (coalesce(p_tags,'{}'::text[]))[1:8], who)
  on conflict (store_id, device_id)
  do update set stars = excluded.stars, dishes = excluded.dishes, tags = excluded.tags, created_at = now();
end $$;

create or replace function public.log_event(p_store text, p_kind text, p_query text, p_device text)
returns void language plpgsql security definer set search_path = public as $$
declare who text := _messup_identity(p_device);
begin
  if p_store !~ '^[a-z0-9-]{1,60}$' or p_kind not in ('view','call','wa','copy','order') then return; end if;
  if (select count(*) from events where device_id = who and created_at > now() - interval '1 hour') >= 60 then return; end if;
  -- same tap from the same person within 10 minutes counts once
  if p_kind <> 'order' and exists (select 1 from events where device_id = who and store_id = p_store and kind = p_kind
       and coalesce(query,'') = coalesce(lower(left(p_query,40)),'') and created_at > now() - interval '10 minutes') then return; end if;
  insert into events (store_id, kind, query, device_id)
  values (p_store, p_kind, nullif(regexp_replace(lower(left(coalesce(p_query,''),40)), '[^a-z0-9 ]', '', 'g'), ''), who);
end $$;

revoke all on function public._messup_identity(text) from public, anon, authenticated;
revoke all on function public.rate_store(text,int,text[],text[],text) from public;
revoke all on function public.log_event(text,text,text,text) from public;
grant execute on function public.rate_store(text,int,text[],text[],text) to anon, authenticated;
grant execute on function public.log_event(text,text,text,text) to anon, authenticated;

-- public read-only totals (no ids of any kind leave the database)
-- The totals are worked out by functions in a private schema (not reachable through the API);
-- the public views only call them, and run with the reader's own rights (security_invoker).
create schema if not exists messup_private;
revoke all on schema messup_private from public;
grant usage on schema messup_private to anon, authenticated;

create or replace function messup_private.rating_summary()
returns table (store_id text, n int, total int, s1 int, s2 int, s3 int, s4 int, s5 int)
language sql stable security definer set search_path = '' as $$
  select r.store_id, count(*)::int, sum(r.stars)::int,
         (count(*) filter (where r.stars=1))::int, (count(*) filter (where r.stars=2))::int,
         (count(*) filter (where r.stars=3))::int, (count(*) filter (where r.stars=4))::int,
         (count(*) filter (where r.stars=5))::int
  from public.ratings r group by r.store_id;
$$;
create or replace function messup_private.dish_scores()
returns table (store_id text, dish text, n int, total int)
language sql stable security definer set search_path = '' as $$
  select r.store_id, d.dish, count(*)::int, sum(r.stars)::int
  from public.ratings r cross join lateral unnest(r.dishes) as d(dish) group by r.store_id, d.dish;
$$;
create or replace function messup_private.tag_counts()
returns table (store_id text, tag text, n int)
language sql stable security definer set search_path = '' as $$
  select r.store_id, g.tag, count(*)::int
  from public.ratings r cross join lateral unnest(r.tags) as g(tag) group by r.store_id, g.tag;
$$;
create or replace function messup_private.event_counts()
returns table (store_id text, kind text, query text, n int)
language sql stable security definer set search_path = '' as $$
  select e.store_id, e.kind, lower(coalesce(e.query,'')), count(*)::int
  from public.events e where e.created_at > now() - interval '90 days'
  group by e.store_id, e.kind, lower(coalesce(e.query,''));
$$;
revoke all on function messup_private.rating_summary(), messup_private.dish_scores(), messup_private.tag_counts(), messup_private.event_counts() from public;
grant execute on function messup_private.rating_summary(), messup_private.dish_scores(), messup_private.tag_counts(), messup_private.event_counts() to anon, authenticated;

drop view if exists public.store_rating_summary;
drop view if exists public.store_dish_scores;
drop view if exists public.store_tag_counts;
drop view if exists public.store_event_counts;
create view public.store_rating_summary with (security_invoker = on) as select * from messup_private.rating_summary();
create view public.store_dish_scores    with (security_invoker = on) as select * from messup_private.dish_scores();
create view public.store_tag_counts     with (security_invoker = on) as select * from messup_private.tag_counts();
create view public.store_event_counts   with (security_invoker = on) as select * from messup_private.event_counts();
revoke all on public.store_rating_summary, public.store_dish_scores, public.store_tag_counts, public.store_event_counts from anon, authenticated;
grant select on public.store_rating_summary, public.store_dish_scores, public.store_tag_counts, public.store_event_counts to anon, authenticated;

-- housekeeping: keep the events table small (run occasionally, or schedule with pg_cron)
-- delete from public.events where created_at < now() - interval '120 days';


-- =====================================================================================
--  PART 2: ADMIN PANEL
-- =====================================================================================

-- MessUp ADMIN: roles, published content, analytics, audit log.
-- Run AFTER supabase-setup.sql, in Supabase -> SQL Editor. Safe to re-run.
-- Then make yourself the first admin (bottom of this file).
--
-- Who can do what (enforced by the database, not by the app):
--   students / visitors : READ the published mess menu, stores, timings, announcements. Nothing else.
--   admins              : create / change / delete those, see analytics and the change log, manage admins.
-- Every admin change is written to admin_audit automatically (who, what, when).

-- ---------- roles ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade,
  email text not null,
  added_by uuid,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

drop policy if exists "admins see admins" on public.admins;
create policy "admins see admins" on public.admins for select to authenticated using (public.is_admin());
-- no insert/update/delete policies: admins are managed only through add_admin()/remove_admin()
revoke all on public.admins from anon;
grant select on public.admins to authenticated;          -- rows still limited to admins by the policy above

-- ---------- published content ----------
create or replace function public._clean_items(a text[]) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(cardinality(a),0) <= 25 and not exists (select 1 from unnest(coalesce(a,'{}')) x where char_length(x) > 90 or x ~ '[<>"`]');
$$;

create table if not exists public.mess_menu (
  hostel text not null check (hostel in ('boys','girls')),
  week_type text not null check (week_type in ('all','week1','week2','week3','week4','week1_week3','week2_week4')),
  day text not null check (day in ('sunday','monday','tuesday','wednesday','thursday','friday','saturday')),
  meal_type text not null check (meal_type in ('breakfast','lunch','snacks','dinner')),
  items text[] not null default '{}' check (public._clean_items(items)),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (hostel, week_type, day, meal_type)
);

create table if not exists public.stores (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 60000),
  active boolean not null default true,
  featured boolean not null default false,
  sort int not null default 0,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);

create table if not exists public.app_config (
  key text primary key check (key in ('meals','week_ref','menu_note')),
  value jsonb not null check (pg_column_size(value) < 8000),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80 and title !~ '[<>]'),
  body text not null default '' check (char_length(body) <= 400 and body !~ '[<>]'),
  emoji text not null default '📢' check (char_length(emoji) <= 8),
  audience text not null default 'all' check (audience in ('all','boys','girls')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.announcements add column if not exists updated_at timestamptz not null default now();
alter table public.announcements add column if not exists updated_by uuid;

alter table public.mess_menu enable row level security;
alter table public.stores enable row level security;
alter table public.app_config enable row level security;
alter table public.announcements enable row level security;

drop policy if exists "everyone reads menu" on public.mess_menu;
drop policy if exists "admins write menu" on public.mess_menu;
create policy "everyone reads menu" on public.mess_menu for select to anon, authenticated using (true);
create policy "admins write menu" on public.mess_menu for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "everyone reads live stores" on public.stores;
drop policy if exists "admins write stores" on public.stores;
create policy "everyone reads live stores" on public.stores for select to anon, authenticated using (active or public.is_admin());
create policy "admins write stores" on public.stores for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "everyone reads config" on public.app_config;
drop policy if exists "admins write config" on public.app_config;
create policy "everyone reads config" on public.app_config for select to anon, authenticated using (true);
create policy "admins write config" on public.app_config for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "everyone reads current notices" on public.announcements;
drop policy if exists "admins write notices" on public.announcements;
create policy "everyone reads current notices" on public.announcements for select to anon, authenticated
  using ((now() >= starts_at and (ends_at is null or now() < ends_at)) or public.is_admin());
create policy "admins write notices" on public.announcements for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.mess_menu, public.stores, public.app_config, public.announcements to anon, authenticated;
grant insert, update, delete on public.mess_menu, public.stores, public.app_config, public.announcements to authenticated;

-- ---------- audit log (who changed what) ----------
create table if not exists public.admin_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid,
  email text,
  action text,
  target text,
  detail jsonb
);
alter table public.admin_audit enable row level security;
drop policy if exists "admins read audit" on public.admin_audit;
create policy "admins read audit" on public.admin_audit for select to authenticated using (public.is_admin());
revoke all on public.admin_audit from anon;
revoke insert, update, delete on public.admin_audit from authenticated;
grant select on public.admin_audit to authenticated;     -- rows still limited to admins by the policy above

-- stamp who/when on every change (BEFORE), then log it (AFTER: an upsert logs once, as what really happened)
create or replace function public._stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
create or replace function public._audit() returns trigger language plpgsql security definer set search_path = public as $$
declare tgt text; det jsonb;
begin
  if tg_table_name = 'mess_menu' then
    tgt := coalesce(new.hostel, old.hostel) || '/' || coalesce(new.week_type, old.week_type) || '/' || coalesce(new.day, old.day) || '/' || coalesce(new.meal_type, old.meal_type);
    det := jsonb_build_object('before', to_jsonb(old.items), 'after', to_jsonb(new.items));
    if tg_op = 'UPDATE' and old.items is not distinct from new.items then return null; end if;   -- unchanged cells are not logged
  elsif tg_table_name = 'stores' then
    tgt := coalesce(new.id, old.id); det := jsonb_build_object('name', coalesce(new.data->>'name', old.data->>'name'), 'active', new.active, 'featured', new.featured);
  else
    tgt := tg_table_name; det := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  end if;
  insert into admin_audit (user_id, email, action, target, detail)
  values (auth.uid(), auth.jwt() ->> 'email', tg_op || ' ' || tg_table_name, tgt, det);
  return null;
end $$;

drop trigger if exists audit_menu on public.mess_menu;
drop trigger if exists audit_stores on public.stores;
drop trigger if exists audit_config on public.app_config;
drop trigger if exists audit_notices on public.announcements;
drop trigger if exists stamp_menu on public.mess_menu;
drop trigger if exists stamp_stores on public.stores;
drop trigger if exists stamp_config on public.app_config;
drop trigger if exists stamp_notices on public.announcements;
-- trigger helpers are not meant to be called through the API
revoke all on function public._stamp(), public._audit() from public, anon, authenticated;
create trigger stamp_menu before insert or update on public.mess_menu for each row execute function public._stamp();
create trigger stamp_stores before insert or update on public.stores for each row execute function public._stamp();
create trigger stamp_config before insert or update on public.app_config for each row execute function public._stamp();
create trigger stamp_notices before insert or update on public.announcements for each row execute function public._stamp();
create trigger audit_menu after insert or update or delete on public.mess_menu for each row execute function public._audit();
create trigger audit_stores after insert or update or delete on public.stores for each row execute function public._audit();
create trigger audit_config after insert or update or delete on public.app_config for each row execute function public._audit();
create trigger audit_notices after insert or update or delete on public.announcements for each row execute function public._audit();

-- ---------- admin management (admins only) ----------
create or replace function public.add_admin(p_email text) returns text language plpgsql security definer set search_path = public as $$
declare u record;
begin
  if not is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select id, email into u from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if u.id is null then return 'no-account'; end if;          -- they must sign up in the app first
  insert into admins (user_id, email, added_by) values (u.id, u.email, auth.uid()) on conflict do nothing;
  insert into admin_audit (user_id, email, action, target) values (auth.uid(), auth.jwt() ->> 'email', 'ADD admin', u.email);
  return 'ok';
end $$;
create or replace function public.remove_admin(p_user uuid) returns text language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if (select count(*) from admins) <= 1 then return 'last-admin'; end if;
  delete from admins where user_id = p_user;
  insert into admin_audit (user_id, email, action, target) values (auth.uid(), auth.jwt() ->> 'email', 'REMOVE admin', p_user::text);
  return 'ok';
end $$;
revoke all on function public.add_admin(text), public.remove_admin(uuid) from public, anon;
grant execute on function public.add_admin(text), public.remove_admin(uuid) to authenticated;

-- ---------- analytics (anonymous: a random phone id, no names) ----------
create table if not exists public.visits (
  day date not null,
  device_id text not null,
  user_id uuid,
  hostel text,
  platform text,
  opens int not null default 0,
  views int not null default 0,
  hours int[] not null default array_fill(0, array[24]),
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (day, device_id)
);
create table if not exists public.view_counts (
  day date not null, name text not null, n int not null default 0, primary key (day, name)
);
alter table public.visits enable row level security;       -- no policies: only the functions below
alter table public.view_counts enable row level security;
revoke all on public.visits, public.view_counts from anon, authenticated;

-- admins are not students: their phones/computers and accounts are left out of every number
create schema if not exists messup_private;
create table if not exists messup_private.staff_devices (
  device_id text primary key check (device_id ~ '^d[0-9a-f]{32}$'),
  user_id uuid,
  added_at timestamptz not null default now()
);
revoke all on messup_private.staff_devices from public, anon, authenticated;
create or replace view messup_private.real_visits as
  select v.* from public.visits v
  where not exists (select 1 from messup_private.staff_devices s where s.device_id = v.device_id)
    and not exists (select 1 from public.admins a where a.user_id = v.user_id);
create or replace view messup_private.real_events as
  select e.* from public.events e
  where not exists (select 1 from messup_private.staff_devices s where 'd:' || s.device_id = e.device_id)
    and not exists (select 1 from public.admins a where 'u:' || a.user_id::text = e.device_id);
create or replace view messup_private.real_ratings as
  select r.* from public.ratings r
  where not exists (select 1 from messup_private.staff_devices s where 'd:' || s.device_id = r.device_id)
    and not exists (select 1 from public.admins a where 'u:' || a.user_id::text = r.device_id);
revoke all on messup_private.real_visits, messup_private.real_events, messup_private.real_ratings from public, anon, authenticated;
create or replace function messup_private.is_staff_device(p_device text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from messup_private.staff_devices where device_id = p_device)
$$;
revoke all on function messup_private.is_staff_device(text) from public, anon, authenticated;

-- the admin panel calls this with the device's id, so this device is never counted as a student
create or replace function public.mark_staff_device(p_device text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or coalesce(p_device, '') !~ '^d[0-9a-f]{32}$' then return; end if;
  insert into messup_private.staff_devices (device_id, user_id) values (p_device, auth.uid()) on conflict (device_id) do nothing;
end $$;
revoke all on function public.mark_staff_device(text) from public, anon;
grant execute on function public.mark_staff_device(text) to authenticated;

create or replace function public._today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function public.log_visit(p_device text, p_hostel text, p_platform text) returns void
language plpgsql security definer set search_path = public as $$
declare h int := extract(hour from now() at time zone 'Asia/Kolkata')::int + 1; r record;
begin
  if p_device !~ '^d[0-9a-f]{32}$' then return; end if;
  if public.is_admin() or messup_private.is_staff_device(p_device) then return; end if;   -- admins aren't counted
  select * into r from visits where day = _today() and device_id = p_device;
  if r is null then
    insert into visits (day, device_id, user_id, hostel, platform, opens, hours)
    values (_today(), p_device, auth.uid(), case when p_hostel in ('boys','girls') then p_hostel end,
            case when p_platform in ('android','ios','desktop','other') then p_platform end, 1,
            (select array_agg(case when i = h then 1 else 0 end order by i) from generate_series(1,24) i))
    on conflict do nothing;
  elsif r.last_at < now() - interval '20 minutes' then          -- a new "session" counts as one more open
    update visits set opens = opens + 1, hours[h] = hours[h] + 1, last_at = now(),
           user_id = coalesce(auth.uid(), user_id), hostel = coalesce(case when p_hostel in ('boys','girls') then p_hostel end, hostel)
     where day = _today() and device_id = p_device;
  else
    update visits set last_at = now(), user_id = coalesce(auth.uid(), user_id) where day = _today() and device_id = p_device;
  end if;
end $$;

create or replace function public.log_view(p_device text, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_device !~ '^d[0-9a-f]{32}$' or p_name not in
     ('today','week','saved','stores','classes','store_open','search','order','rate','scan','share','signup','login','theme','qr') then return; end if;
  if public.is_admin() or messup_private.is_staff_device(p_device) then return; end if;
  update visits set views = views + 1 where day = _today() and device_id = p_device and views < 300;
  if not found then return; end if;                              -- unknown or over-limit phone: ignored
  insert into view_counts (day, name, n) values (_today(), p_name, 1)
  on conflict (day, name) do update set n = view_counts.n + 1;
end $$;
revoke all on function public.log_visit(text,text,text), public.log_view(text,text) from public;
grant execute on function public.log_visit(text,text,text), public.log_view(text,text) to anon, authenticated;

-- one call returns everything the dashboard needs (admins only)
create or replace function public.admin_stats(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t date := _today(); s date; res jsonb;
begin
  if not is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  p_days := greatest(7, least(coalesce(p_days,30), 180)); s := t - (p_days - 1);
  select jsonb_build_object(
    'today', t,
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'dau', coalesce(v.dau,0), 'opens', coalesce(v.opens,0),
                     'logged', coalesce(v.logged,0), 'new', coalesce(nw.n,0)) order by d.day)
              from (select g::date as day from generate_series(s::timestamp, t::timestamp, interval '1 day') g) d
              left join (select day, count(*) dau, sum(opens) opens, count(*) filter (where user_id is not null) logged from messup_private.real_visits where day >= s group by day) v on v.day = d.day
              left join (select day, count(*) n from (select device_id, min(v0.day) as day from messup_private.real_visits v0 group by device_id) f group by day) nw on nw.day = d.day), '[]'::jsonb),
    'wau', (select count(distinct device_id) from messup_private.real_visits where day > t - 7),
    'mau', (select count(distinct device_id) from messup_private.real_visits where day > t - 30),
    'devices_total', (select count(distinct device_id) from messup_private.real_visits),
    'users_total', (select count(*) from auth.users u where not exists (select 1 from admins a where a.user_id = u.id)),
    'signups_7d', (select count(*) from auth.users u where u.created_at > now() - interval '7 days' and not exists (select 1 from admins a where a.user_id = u.id)),
    'hours', coalesce((select jsonb_agg(coalesce(x.n,0) order by g.i) from generate_series(1,24) g(i)
               left join (select i, sum(hours[i]) n from messup_private.real_visits, generate_series(1,24) i where day > t - 7 group by i) x on x.i = g.i), '[]'::jsonb),
    'hostel', coalesce((select jsonb_object_agg(coalesce(hostel,'unknown'), n) from (select hostel, count(distinct device_id) n from messup_private.real_visits where day > t - 7 group by hostel) h), '{}'::jsonb),
    'platform', coalesce((select jsonb_object_agg(coalesce(platform,'other'), n) from (select platform, count(distinct device_id) n from messup_private.real_visits where day > t - 7 group by platform) h), '{}'::jsonb),
    'views', coalesce((select jsonb_object_agg(name, n) from (select name, sum(n) n from view_counts where day > t - 7 group by name) v), '{}'::jsonb),
    'stores', coalesce((select jsonb_agg(row_to_json(z)) from (
                 select e.store_id, count(*) filter (where kind='view') views, count(*) filter (where kind='call') calls,
                        count(*) filter (where kind='wa') whatsapp, count(*) filter (where kind='copy') copies, count(*) filter (where kind='order') orders,
                        count(distinct device_id) people,
                        (select round(avg(stars)::numeric,2) from messup_private.real_ratings r where r.store_id = e.store_id) rating,
                        (select count(*) from messup_private.real_ratings r where r.store_id = e.store_id) ratings
                 from messup_private.real_events e where created_at > now() - interval '30 days' group by e.store_id order by count(*) desc limit 50) z), '[]'::jsonb),
    'searches', coalesce((select jsonb_agg(row_to_json(q)) from (select query, count(distinct device_id) people from messup_private.real_events
                  where query is not null and query <> '' and created_at > now() - interval '30 days' group by query order by 2 desc limit 15) q), '[]'::jsonb),
    'ratings_7d', (select count(*) from messup_private.real_ratings where created_at > now() - interval '7 days'),
    'orders_7d', (select count(*) from messup_private.real_events where kind='order' and created_at > now() - interval '7 days'),
    'audit', coalesce((select jsonb_agg(row_to_json(a)) from (select at, email, action, target from admin_audit order by at desc limit 25) a), '[]'::jsonb)
  ) into res;
  return res;
end $$;
revoke all on function public.admin_stats(int) from public, anon;
grant execute on function public.admin_stats(int) to authenticated;

-- ---------- store photos (Supabase Storage) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('store-photos', 'store-photos', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg','image/png','image/webp'];
drop policy if exists "admins upload store photos" on storage.objects;
drop policy if exists "admins change store photos" on storage.objects;
drop policy if exists "admins delete store photos" on storage.objects;
drop policy if exists "admins list store photos" on storage.objects;
create policy "admins list store photos" on storage.objects for select to authenticated using (bucket_id = 'store-photos' and public.is_admin());
create policy "admins upload store photos" on storage.objects for insert to authenticated with check (bucket_id = 'store-photos' and public.is_admin());
create policy "admins change store photos" on storage.objects for update to authenticated using (bucket_id = 'store-photos' and public.is_admin());
create policy "admins delete store photos" on storage.objects for delete to authenticated using (bucket_id = 'store-photos' and public.is_admin());

-- ---------- FIRST ADMIN (run once, with the email you signed up with in the app) ----------
-- insert into public.admins (user_id, email) select id, email from auth.users where email = 'you@example.com';


-- =====================================================================================
--  PART 3: ACCOUNTS (admin logins, 4-admin limit, private profiles)
-- =====================================================================================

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


-- =====================================================================================
--  PART 4: DISH OF THE WEEK & GROUP ORDERS
-- =====================================================================================

-- MessUp part 4: Dish of the week (mess dish votes) and group orders.
-- Safe to run again. Needs parts 1-3 (is_admin, _today, messup_private.is_staff_device).

-- ============ DISH OF THE WEEK ============
-- one thumbs up / down per phone, per dish, per meal, per day
create table if not exists public.dish_votes (
  day        date        not null,
  meal       text        not null check (meal in ('breakfast','lunch','snacks','dinner')),
  dish       text        not null check (char_length(dish) between 2 and 60),
  device_id  text        not null check (device_id ~ '^d[0-9a-f]{32}$'),
  vote       smallint    not null check (vote in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (day, meal, dish, device_id)
);
create index if not exists dish_votes_day on public.dish_votes (day);
alter table public.dish_votes enable row level security;          -- no direct access; only the functions below
revoke all on public.dish_votes from anon, authenticated;

-- p_vote: 1 = liked it, -1 = didn't, 0 = take my vote back. Only today's or yesterday's meals.
create or replace function public.vote_dish(p_device text, p_day date, p_meal text, p_dish text, p_vote int)
returns text language plpgsql security definer set search_path = public as $$
declare d text := btrim(regexp_replace(coalesce(p_dish,''), '\s+', ' ', 'g'));
begin
  if coalesce(p_device,'') !~ '^d[0-9a-f]{32}$' then return 'bad-device'; end if;
  if p_day is null or p_day > _today() or p_day < _today() - 1 then return 'bad-day'; end if;
  if p_meal not in ('breakfast','lunch','snacks','dinner') then return 'bad-meal'; end if;
  if char_length(d) < 2 or char_length(d) > 60 then return 'bad-dish'; end if;
  if p_vote not in (-1, 0, 1) then return 'bad-vote'; end if;
  if public.is_admin() or messup_private.is_staff_device(p_device) then return 'staff'; end if;   -- admins don't sway it
  if p_vote = 0 then delete from dish_votes where day = p_day and meal = p_meal and dish = d and device_id = p_device; return 'removed'; end if;
  if (select count(*) from dish_votes where device_id = p_device and day >= _today() - 1) >= 120 then return 'limit'; end if;
  insert into dish_votes (day, meal, dish, device_id, vote) values (p_day, p_meal, d, p_device, p_vote)
  on conflict (day, meal, dish, device_id) do update set vote = excluded.vote, created_at = now();
  return 'ok';
end $$;

-- totals for one week (Monday start, India time): every dish with its likes / dislikes. Public: counts only, no phones.
create or replace function public.dish_week(p_start date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s date := coalesce(p_start, _today() - ((extract(isodow from _today())::int) - 1)); res jsonb;
begin
  if s > _today() or s < _today() - 400 then s := _today() - ((extract(isodow from _today())::int) - 1); end if;
  select jsonb_build_object(
    'week_start', s,
    'voters', (select count(distinct device_id) from dish_votes where day between s and s + 6),
    'dishes', coalesce((select jsonb_agg(x order by x.score desc, x.n desc) from (
        select dish, sum(case when vote = 1 then 1 else 0 end)::int as up, sum(case when vote = -1 then 1 else 0 end)::int as down, count(*)::int as n,
               -- few votes are pulled toward 60% liked, so 2 votes can't top the chart
               round(((sum(case when vote = 1 then 1 else 0 end) + 3.0) / (count(*) + 5.0))::numeric, 4) as score,
               array_agg(distinct meal) as meals
        from dish_votes where day between s and s + 6 group by dish order by count(*) desc limit 80) x), '[]'::jsonb)
  ) into res;
  return res;
end $$;

-- which dishes this phone already rated (so the app can show its thumbs after reinstalling or on a second visit)
create or replace function public.my_dish_votes(p_device text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', day, 'meal', meal, 'dish', dish, 'vote', vote)), '[]'::jsonb)
  from dish_votes where device_id = p_device and p_device ~ '^d[0-9a-f]{32}$' and day >= _today() - 1;
$$;

revoke all on function public.vote_dish(text,date,text,text,int), public.dish_week(date), public.my_dish_votes(text) from public;
grant execute on function public.vote_dish(text,date,text,text,int), public.dish_week(date), public.my_dish_votes(text) to anon, authenticated;

-- ============ GROUP ORDERS ============
-- A friend starts an order for one store and shares a link. Everyone adds their own items.
-- The link's code is the key to the order; the host also holds a secret that lets only them lock or close it.
-- Each person holds their own secret, so nobody can change someone else's items. Orders vanish after 24 hours.
create table if not exists public.group_orders (
  code        text        primary key check (code ~ '^[a-z2-9]{10}$'),
  store_id    text        not null check (char_length(store_id) between 1 and 60),
  host_name   text        not null check (char_length(host_name) between 1 and 40),
  host_upi    text        check (host_upi is null or host_upi ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,64}$'),
  host_key    text        not null,                                  -- sha256 of the host's secret
  host_member text        not null,                                  -- the host's own row in group_order_members
  extra       int         not null default 0 check (extra between 0 and 2000),   -- delivery / packing, split equally
  status      text        not null default 'open' check (status in ('open','locked','sent')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '24 hours'
);
create table if not exists public.group_order_members (
  code        text        not null references public.group_orders(code) on delete cascade,
  member_key  text        not null,                                  -- sha256 of this person's secret
  name        text        not null check (char_length(name) between 1 and 40),
  items       jsonb       not null default '{}'::jsonb,              -- {"Egg Roll": 2}
  paid        boolean     not null default false,
  updated_at  timestamptz not null default now(),
  primary key (code, member_key)
);
alter table public.group_orders enable row level security;
alter table public.group_order_members enable row level security;
revoke all on public.group_orders, public.group_order_members from anon, authenticated;

create or replace function messup_private.h(p text) returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(coalesce(p,''), 'sha256'), 'hex') $$;
revoke all on function messup_private.h(text) from public, anon, authenticated;

-- items must be a small {"dish name": qty 1..20} object
create or replace function messup_private.clean_items(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb; out jsonb := '{}'::jsonb; n int := 0;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return out; end if;
  for k, v in select * from jsonb_each(p) loop
    exit when n >= 40;
    if char_length(btrim(k)) between 1 and 60 and jsonb_typeof(v) = 'number' and (v::text)::numeric between 1 and 20 then
      out := out || jsonb_build_object(btrim(k), floor((v::text)::numeric)::int); n := n + 1; end if;
  end loop;
  return out;
end $$;
revoke all on function messup_private.clean_items(jsonb) from public, anon, authenticated;

create or replace function public.group_create(p_store text, p_name text, p_upi text, p_host_secret text, p_member_secret text, p_extra int default 0)
returns text language plpgsql security definer set search_path = public as $$
declare c text; b bytea; tries int := 0; alpha text := 'abcdefghjkmnpqrstuvwxyz23456789';
begin
  if char_length(coalesce(p_host_secret,'')) < 20 or char_length(coalesce(p_member_secret,'')) < 20 then raise exception 'bad secret'; end if;
  if char_length(btrim(coalesce(p_name,''))) < 1 then raise exception 'name needed'; end if;
  if coalesce(p_store,'') !~ '^[A-Za-z0-9_-]{1,60}$' then raise exception 'bad store'; end if;
  delete from group_orders where expires_at < now();                                    -- tidy up old ones
  loop
    c := ''; b := extensions.gen_random_bytes(10);                      -- unguessable: the code is the key to the order
    for i in 0..9 loop c := c || substr(alpha, 1 + (get_byte(b, i) % 31), 1); end loop;
    exit when not exists (select 1 from group_orders where code = c); tries := tries + 1; if tries > 5 then raise exception 'try again'; end if;
  end loop;
  if nullif(btrim(coalesce(p_upi,'')), '') is not null and btrim(p_upi) !~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,64}$' then raise exception 'bad upi'; end if;
  insert into group_orders (code, store_id, host_name, host_upi, host_key, host_member, extra)
  values (c, p_store, left(btrim(p_name), 40), nullif(btrim(coalesce(p_upi,'')), ''), messup_private.h(p_host_secret), messup_private.h(p_member_secret), greatest(0, least(2000, coalesce(p_extra,0))));
  insert into group_order_members (code, member_key, name) values (c, messup_private.h(p_member_secret), left(btrim(p_name), 40));
  return c;
end $$;

-- everything about one order, for anyone holding its link. p_member_secret marks which person is "you".
create or replace function public.group_get(p_code text, p_member_secret text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o group_orders; mk text := messup_private.h(p_member_secret);
begin
  select * into o from group_orders where code = p_code and expires_at > now();
  if not found then return null; end if;
  return jsonb_build_object('code', o.code, 'store_id', o.store_id, 'host_name', o.host_name, 'host_upi', o.host_upi, 'extra', o.extra,
    'status', o.status, 'expires_at', o.expires_at,
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', left(m.member_key, 10), 'name', m.name, 'items', m.items, 'paid', m.paid,
                         'me', m.member_key = mk, 'host', m.member_key = o.host_member)
                         order by (m.member_key = o.host_member) desc, m.updated_at) from group_order_members m where m.code = o.code), '[]'::jsonb));
end $$;

-- join, or change your own name / items. Locked orders can't change.
create or replace function public.group_set(p_code text, p_member_secret text, p_name text, p_items jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare o group_orders; mk text; cnt int;
begin
  if char_length(coalesce(p_member_secret,'')) < 20 then return 'bad-secret'; end if;
  select * into o from group_orders where code = p_code and expires_at > now();
  if not found then return 'gone'; end if;
  if o.status <> 'open' then return 'locked'; end if;
  mk := messup_private.h(p_member_secret);
  if not exists (select 1 from group_order_members where code = p_code and member_key = mk) then
    select count(*) into cnt from group_order_members where code = p_code;
    if cnt >= 15 then return 'full'; end if;
    if char_length(btrim(coalesce(p_name,''))) < 1 then return 'name-needed'; end if;
    insert into group_order_members (code, member_key, name, items) values (p_code, mk, left(btrim(p_name), 40), messup_private.clean_items(p_items));
    return 'joined';
  end if;
  update group_order_members set name = coalesce(nullif(left(btrim(coalesce(p_name,'')), 40), ''), name), items = messup_private.clean_items(p_items), updated_at = now()
  where code = p_code and member_key = mk;
  return 'ok';
end $$;

-- host only: lock / reopen / mark sent / set delivery charge / mark someone paid / remove someone
create or replace function public.group_host(p_code text, p_host_secret text, p_action text, p_value text default null)
returns text language plpgsql security definer set search_path = public as $$
declare o group_orders;
begin
  select * into o from group_orders where code = p_code and expires_at > now();
  if not found then return 'gone'; end if;
  if o.host_key <> messup_private.h(p_host_secret) then return 'not-host'; end if;
  if p_action = 'lock' then update group_orders set status = 'locked' where code = p_code;
  elsif p_action = 'open' then update group_orders set status = 'open' where code = p_code;
  elsif p_action = 'sent' then update group_orders set status = 'sent' where code = p_code;
  elsif p_action = 'extra' then update group_orders set extra = greatest(0, least(2000, coalesce(nullif(regexp_replace(coalesce(p_value,''), '\D', '', 'g'), '')::int, 0))) where code = p_code;
  elsif p_action = 'upi' then
    if p_value is not null and p_value <> '' and p_value !~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,64}$' then return 'bad-upi'; end if;
    update group_orders set host_upi = nullif(p_value, '') where code = p_code;
  elsif p_action in ('paid', 'unpaid') then update group_order_members set paid = (p_action = 'paid') where code = p_code and left(member_key, 10) = p_value;
  elsif p_action = 'remove' then delete from group_order_members where code = p_code and left(member_key, 10) = p_value and member_key <> o.host_member;
  elsif p_action = 'cancel' then delete from group_orders where code = p_code;
  else return 'bad-action'; end if;
  return 'ok';
end $$;

-- leave an order (your own row only)
create or replace function public.group_leave(p_code text, p_member_secret text)
returns text language sql security definer set search_path = public as $$
  delete from group_order_members where code = p_code and member_key = messup_private.h(p_member_secret) returning 'ok';
$$;

revoke all on function public.group_create(text,text,text,text,text,int), public.group_get(text,text), public.group_set(text,text,text,jsonb),
  public.group_host(text,text,text,text), public.group_leave(text,text) from public;
grant execute on function public.group_create(text,text,text,text,text,int), public.group_get(text,text), public.group_set(text,text,text,jsonb),
  public.group_host(text,text,text,text), public.group_leave(text,text) to anon, authenticated;

-- page names the app counts (adds the new features to the allowed list)
create or replace function public.log_view(p_device text, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_device !~ '^d[0-9a-f]{32}$' or p_name not in
     ('today','week','saved','stores','classes','store_open','search','order','rate','scan','share','signup','login','theme','qr',
      'wrapped','dish_vote','dish_week','bunk','map','group') then return; end if;
  if public.is_admin() or messup_private.is_staff_device(p_device) then return; end if;
  update visits set views = views + 1 where day = _today() and device_id = p_device and views < 300;
  if not found then return; end if;
  insert into view_counts (day, name, n) values (_today(), p_name, 1)
  on conflict (day, name) do update set n = view_counts.n + 1;
end $$;
revoke all on function public.log_view(text,text) from public;
grant execute on function public.log_view(text,text) to anon, authenticated;


-- =====================================================================================
--  PART 5: LOST & FOUND
-- =====================================================================================

-- MessUp part 5: Lost & found board. Safe to run again. Needs parts 1-3 (is_admin).
-- Posts live 7 days. Only signed-in students (confirmed email) can post; anyone can read and report.
-- Photos are small compressed images stored with the post, so they disappear with it.
create table if not exists public.lost_found (
  id          bigint generated always as identity primary key,
  user_id     uuid        not null references auth.users(id) on delete cascade,
  kind        text        not null check (kind in ('lost','found')),
  title       text        not null check (char_length(title) between 3 and 60),
  details     text        not null default '' check (char_length(details) <= 300),
  place       text        not null default '' check (char_length(place) <= 60),
  contact     text        not null default '' check (char_length(contact) <= 60),
  thumb       text        check (thumb is null or (thumb ~ '^data:image/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$' and char_length(thumb) <= 30000)),
  photo       text        check (photo is null or (photo ~ '^data:image/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$' and char_length(photo) <= 200000)),
  status      text        not null default 'open' check (status in ('open','resolved')),
  reports     int         not null default 0,
  hidden      boolean     not null default false,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days'
);
create index if not exists lost_found_live on public.lost_found (expires_at desc) where not hidden;
create table if not exists public.lost_found_reports (
  post_id    bigint not null references public.lost_found(id) on delete cascade,
  device_id  text   not null check (device_id ~ '^d[0-9a-f]{32}$'),
  created_at timestamptz not null default now(),
  primary key (post_id, device_id)
);
alter table public.lost_found enable row level security;
alter table public.lost_found_reports enable row level security;
revoke all on public.lost_found, public.lost_found_reports from anon, authenticated;

-- the board: live posts, newest first, small pictures only. "mine" tells the app which ones you can edit.
create or replace function public.lf_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'details', details, 'place', place, 'contact', contact,
         'thumb', thumb, 'has_photo', photo is not null, 'status', status, 'created_at', created_at, 'expires_at', expires_at,
         'mine', user_id = auth.uid()) order by (status = 'open') desc, created_at desc), '[]'::jsonb)
  from (select * from lost_found where not hidden and expires_at > now() order by created_at desc limit 150) x;
$$;

-- one post's full-size picture
create or replace function public.lf_photo(p_id bigint)
returns text language sql stable security definer set search_path = public as $$
  select photo from lost_found where id = p_id and not hidden and expires_at > now();
$$;

create or replace function public.lf_post(p_kind text, p_title text, p_details text, p_place text, p_contact text, p_thumb text, p_photo text)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); nid bigint;
begin
  if uid is null then return 'sign-in'; end if;
  if not exists (select 1 from auth.users where id = uid and email_confirmed_at is not null) then return 'confirm-email'; end if;
  if p_kind not in ('lost','found') then return 'bad-kind'; end if;
  if char_length(btrim(coalesce(p_title,''))) < 3 then return 'title'; end if;
  if coalesce(p_thumb,'') <> '' and (p_thumb !~ '^data:image/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$' or char_length(p_thumb) > 30000) then return 'bad-photo'; end if;
  if coalesce(p_photo,'') <> '' and (p_photo !~ '^data:image/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$' or char_length(p_photo) > 200000) then return 'bad-photo'; end if;
  delete from lost_found where expires_at < now() - interval '1 day';                       -- tidy up old posts (and their pictures)
  if (select count(*) from lost_found where user_id = uid and created_at > now() - interval '24 hours') >= 3 then return 'limit-day'; end if;
  if (select count(*) from lost_found where user_id = uid and expires_at > now() and status = 'open') >= 8 then return 'limit-open'; end if;
  insert into lost_found (user_id, kind, title, details, place, contact, thumb, photo)
  values (uid, p_kind, left(btrim(p_title), 60), left(btrim(coalesce(p_details,'')), 300), left(btrim(coalesce(p_place,'')), 60),
          left(btrim(coalesce(p_contact,'')), 60), nullif(p_thumb, ''), nullif(p_photo, ''))
  returning id into nid;
  return nid::text;
end $$;

-- your own post: mark it found / returned (or reopen), or delete it
create or replace function public.lf_mine(p_id bigint, p_action text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return 'sign-in'; end if;
  if p_action = 'resolve' then update lost_found set status = 'resolved', expires_at = least(expires_at, now() + interval '2 days') where id = p_id and user_id = auth.uid();
  elsif p_action = 'reopen' then update lost_found set status = 'open' where id = p_id and user_id = auth.uid();
  elsif p_action = 'delete' then delete from lost_found where id = p_id and user_id = auth.uid();
  else return 'bad-action'; end if;
  return case when found then 'ok' else 'not-yours' end;
end $$;

-- anyone can report once per phone; 3 reports hide the post until an admin looks
create or replace function public.lf_report(p_id bigint, p_device text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_device,'') !~ '^d[0-9a-f]{32}$' then return 'bad-device'; end if;
  insert into lost_found_reports (post_id, device_id) values (p_id, p_device) on conflict do nothing;
  if not found then return 'already'; end if;
  update lost_found set reports = reports + 1, hidden = (reports + 1 >= 3) or hidden where id = p_id;
  return 'ok';
end $$;

-- admins: every post (hidden ones too) with who posted it, and hide / unhide / delete
create or replace function public.lf_admin_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'title', l.title, 'details', l.details, 'place', l.place, 'contact', l.contact,
           'thumb', l.thumb, 'status', l.status, 'reports', l.reports, 'hidden', l.hidden, 'created_at', l.created_at, 'expires_at', l.expires_at,
           'email', u.email) order by l.hidden desc, l.reports desc, l.created_at desc)
    from lost_found l left join auth.users u on u.id = l.user_id where l.expires_at > now() - interval '1 day'), '[]'::jsonb);
end $$;
create or replace function public.lf_admin(p_id bigint, p_action text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_action = 'hide' then update lost_found set hidden = true where id = p_id;
  elsif p_action = 'unhide' then update lost_found set hidden = false, reports = 0 where id = p_id; delete from lost_found_reports where post_id = p_id;
  elsif p_action = 'delete' then delete from lost_found where id = p_id;
  else return 'bad-action'; end if;
  return 'ok';
end $$;

revoke all on function public.lf_list(), public.lf_photo(bigint), public.lf_post(text,text,text,text,text,text,text), public.lf_mine(bigint,text),
  public.lf_report(bigint,text), public.lf_admin_list(), public.lf_admin(bigint,text) from public;
grant execute on function public.lf_list(), public.lf_photo(bigint), public.lf_report(bigint,text) to anon, authenticated;
grant execute on function public.lf_post(text,text,text,text,text,text,text), public.lf_mine(bigint,text), public.lf_admin_list(), public.lf_admin(bigint,text) to authenticated;

-- page names the app counts
create or replace function public.log_view(p_device text, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_device !~ '^d[0-9a-f]{32}$' or p_name not in
     ('today','week','saved','stores','classes','store_open','search','order','rate','scan','share','signup','login','theme','qr',
      'wrapped','dish_vote','dish_week','bunk','map','group','badges','lostfound','lf_post','shortcut') then return; end if;
  if public.is_admin() or messup_private.is_staff_device(p_device) then return; end if;
  update visits set views = views + 1 where day = _today() and device_id = p_device and views < 300;
  if not found then return; end if;
  insert into view_counts (day, name, n) values (_today(), p_name, 1)
  on conflict (day, name) do update set n = view_counts.n + 1;
end $$;
revoke all on function public.log_view(text,text) from public;
grant execute on function public.log_view(text,text) to anon, authenticated;


-- =====================================================================================
--  FIRST ADMIN
-- =====================================================================================

-- 1. Run this line on its own. It shows a one-time setup code (valid 48 hours):
--      select messup_private.new_setup_code();
-- 2. Open https://your-site/admin.html (or, in the app, tap the MessUp logo 5 times on the
--    welcome screen). Choose "First-time setup", enter the code, your username and a password.
-- 3. Sign in with that username and password. Add up to 3 more admins in Settings.
--
-- Check:  select username, email, added_at from public.admins;
