-- Daily quota for the optional AI timetable scanner. Run once in Supabase -> SQL Editor.
-- Each signed-in student may use the AI scanner a few times per day (change the 5 below).
create table if not exists public.scan_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null default (now() at time zone 'Asia/Kolkata')::date,
  n int not null default 0,
  primary key (user_id, day)
);
alter table public.scan_usage enable row level security;   -- no policies: only the function below touches it
revoke all on public.scan_usage from anon, authenticated;

create or replace function public.use_scan_quota()
returns boolean language plpgsql security definer set search_path = public as $$
declare used int;
begin
  if auth.uid() is null then return false; end if;
  insert into scan_usage (user_id) values (auth.uid()) on conflict (user_id, day) do nothing;
  update scan_usage set n = n + 1
   where user_id = auth.uid() and day = (now() at time zone 'Asia/Kolkata')::date and n < 5
   returning n into used;
  return used is not null;
end $$;
revoke all on function public.use_scan_quota() from public, anon;
grant execute on function public.use_scan_quota() to authenticated;
