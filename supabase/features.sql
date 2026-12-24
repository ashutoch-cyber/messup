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
