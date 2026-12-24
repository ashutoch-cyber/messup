# Combines the SQL files into supabase/SETUP-ALL.sql (one paste-and-run setup).
# Run after changing supabase-setup.sql, supabase/admin.sql or supabase/accounts.sql.
LINE = "-- " + "=" * 85 + "\n"

HEAD = LINE + """--  MessUp: COMPLETE DATABASE SETUP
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
""" + LINE + "\n"

def part(title):
    return "\n\n" + LINE + "--  " + title + "\n" + LINE + "\n"

TAIL = part("FIRST ADMIN") + """-- 1. Run this line on its own. It shows a one-time setup code (valid 48 hours):
--      select messup_private.new_setup_code();
-- 2. Open https://your-site/admin.html (or, in the app, tap the MessUp logo 5 times on the
--    welcome screen). Choose "First-time setup", enter the code, your username and a password.
-- 3. Sign in with that username and password. Add up to 3 more admins in Settings.
--
-- Check:  select username, email, added_at from public.admins;
"""

a = open('supabase-setup.sql').read()
b = open('supabase/admin.sql').read()
c = open('supabase/accounts.sql').read()
f = open('supabase/features.sql').read()
lf = open('supabase/lostfound.sql').read()
out = HEAD + "-- PART 1: STUDENT APP (ratings & store taps)\n\n" + a \
    + part("PART 2: ADMIN PANEL") + b \
    + part("PART 3: ACCOUNTS (admin logins, 4-admin limit, private profiles)") + c \
    + part("PART 4: DISH OF THE WEEK & GROUP ORDERS") + f \
    + part("PART 5: LOST & FOUND") + lf + TAIL
open('supabase/SETUP-ALL.sql', 'w').write(out)
print('wrote supabase/SETUP-ALL.sql', len(out.splitlines()), 'lines')
