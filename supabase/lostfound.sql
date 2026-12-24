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
