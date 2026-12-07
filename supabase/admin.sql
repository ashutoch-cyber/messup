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
