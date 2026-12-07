-- MessUp: Classes & Attendance (for later, when you add the database + student login)
-- Run in Supabase -> SQL Editor. Uses Supabase Auth: every row belongs to the logged-in student (auth.uid()).
-- The app already stores data on the phone in exactly this shape, so syncing is a direct copy.

create table if not exists public.att_settings (
  user_id      uuid primary key default auth.uid() references auth.users on delete cascade,
  required_pct int  not null default 75 check (required_pct between 1 and 99),
  sem_start    date,
  sem_end      date,
  holidays     date[] not null default '{}',
  updated_at   timestamptz not null default now()
);

create table if not exists public.subjects (
  id         text primary key,                         -- same id the app makes (e.g. s_abc123)
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null check (char_length(name) <= 60),
  short_name text,
  code       text,
  teacher    text,
  type       text not null default 'theory' check (type in ('theory','lab')),
  color      text,
  base_attended int not null default 0,                -- "Match with SOA portal" baseline
  base_total    int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.timetable_slots (
  id         text primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  subject_id text not null references public.subjects(id) on delete cascade,
  weekday    int  not null check (weekday between 0 and 6),   -- 0 = Sunday
  start_time time not null,
  end_time   time not null check (end_time > start_time),
  room       text,
  weight     int  not null default 1 check (weight between 1 and 3)   -- a 2-hour lab can count as 2
);

create table if not exists public.attendance_records (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  class_date date not null,
  slot_key   text not null,                 -- timetable slot id, or 'x…' for an extra class
  subject_id text not null references public.subjects(id) on delete cascade,
  status     char(1) not null check (status in ('P','A','C')),   -- Present / Absent / Cancelled
  weight     int  not null default 1,
  marked_at  timestamptz not null default now(),
  primary key (user_id, class_date, slot_key)
);

-- privacy: each student sees and edits only their own rows
alter table public.att_settings       enable row level security;
alter table public.subjects           enable row level security;
alter table public.timetable_slots    enable row level security;
alter table public.attendance_records enable row level security;

create policy "own settings" on public.att_settings       for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own subjects" on public.subjects           for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own slots"    on public.timetable_slots    for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own records"  on public.attendance_records for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- handy: per-subject totals, calculated by the database
create or replace view public.my_subject_attendance with (security_invoker = on) as
  select s.id as subject_id, s.name,
         s.base_attended + coalesce(sum(r.weight) filter (where r.status = 'P'), 0)            as attended,
         s.base_total    + coalesce(sum(r.weight) filter (where r.status in ('P','A')), 0)     as total
  from public.subjects s
  left join public.attendance_records r on r.subject_id = s.id and r.user_id = s.user_id
  where s.user_id = auth.uid()
  group by s.id, s.name, s.base_attended, s.base_total;
