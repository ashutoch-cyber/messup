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
