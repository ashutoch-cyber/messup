# MessUp: security notes

## What the app does to protect students

| Risk | Protection |
|---|---|
| Malicious text shown on screen (XSS) from names, store data, ratings, scanned timetables, saved data | Every value placed in the page is escaped; colours, image links, avatar parts, profile and attendance data are checked against strict allow-lists when loaded (tested by planting script in all saved data: nothing ran) |
| Injected or tampered scripts | Content-Security-Policy: only the app's own 2 scripts (by SHA-256 fingerprint) + the pinned CDN may run; no `eval`; no inline event handlers |
| Hacked CDN | Tesseract and PDF.js are pinned to exact versions and checked with Subresource Integrity (`sri.json`) |
| Clickjacking / sniffing / referrer leaks | `_headers`: `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, strict referrer, HSTS, Permissions-Policy |
| Fake login links ("login CSRF") | Tokens in the URL are only accepted right after you start Google sign-in yourself, or from Supabase email links; anything else is ignored and wiped |
| Weak passwords | 8+ characters, strength check, common-password list, can't contain your name/email |
| Shared phones | A different account signing in starts clean; "Sign out & erase my data" removes everything personal |
| Fake ratings / ranking spam | One rating per account (or per random phone id), server-side validation, 20 ratings/hour and 60 events/hour limits, repeated taps within 10 min count once |
| Database access | Row Level Security on every table; the app can only call 2 checked functions and read totals (no ids leave the DB); attendance is visible only to its owner |
| AI scanner cost abuse | Signed-in students only, 5 scans/day each, only your website may call it, image size/type limits, AI output validated |
| Offline cache | Only the app's own files and fonts are cached; nothing with a login token, no API responses |
| Passwords | Never stored by the app. Preview mode stores no password at all |

## Admin panel
- Who is an admin is decided only by the `admins` table in the database. The panel asks the database
  (`is_admin()`) after login; the page itself grants nothing. Every write to menu, stores, settings, notices
  and store photos is checked by database rules (RLS) against that table, so a student calling the API
  directly gets "permission denied" (tested).
- Admins can only be added or removed by another admin (`add_admin` / `remove_admin`), and the last admin
  can't be removed.
- Every change is recorded in `admin_audit` (who, when, what, before/after) and shown on the dashboard.
- The admin login lives only in that browser tab and signs out after 30 minutes of no activity; 5 wrong
  attempts lock the form for 5 minutes (Supabase also rate-limits logins).
- admin.html is not indexed by search engines, not cached offline, and has the same strict script policy.
- Published menu items, store details and notices are cleaned again inside the student app before showing
  (tested with planted script/HTML: nothing runs).
- Usage stats store a random phone id, hostel and device type only: no names, emails or locations.
  Only admins can read them, and only as totals.
- Use a strong, unique password for admin accounts.

## Admin logins and personal data
- There is no visible admin entrance in the student app. Admin accounts sign in with a username on the
  normal login screen (or via 5 taps on the logo); the database decides whether the account is an admin.
- The first admin can only be created with a one-time setup code that only the database owner can make
  (`select messup_private.new_setup_code();`), valid 48 hours, locked after 10 wrong tries.
- New admin logins can only be created by an existing admin (`create_admin_account`). Passwords need
  8+ characters with letters and numbers and are stored only as bcrypt hashes by Supabase Auth.
- At most 4 admins, enforced by a database trigger (not just the page).
- `profiles` holds each person's settings (theme, hostel, avatar, favourites, attendance). Row level
  security lets a person read and change only their own row; visitors can't read it at all.
- Signing out of a real account removes that person's data and theme from the device.

## Before you launch (checklist)
1. Host on **HTTPS** with the `_headers` file (Netlify / Cloudflare Pages read it automatically). GitHub Pages can't set headers; the `<meta>` policy still works there, but anti-framing does not.
2. Run `supabase-setup.sql` (v2). Re-run it if you ran the old version, because it removes the old open insert rule.
3. Once sign-up is live, set `require_login = true`:  `update app_settings set require_login = true;`
4. Supabase -> Authentication:
   - Email: confirm email ON, minimum password length 8, **leaked-password protection ON**
   - Turn on **CAPTCHA** (Cloudflare Turnstile is free) to stop bot sign-ups
   - URL Configuration: Site URL and Redirect URLs = only your real app address
   - Rate limits: keep the defaults or lower them
5. Never put the **service_role** key in the app or in `stores-data.json`; only the anon key belongs there.
6. AI scanner (optional): set `ALLOWED_ORIGIN` to your app's address and run `supabase/scan_quota.sql`.
7. Every time you edit `template.html` or the data files, run `python build.py`. It recomputes the script fingerprints; without it, the browser will block the app.

## Known limits
- A student with many phones could still give a store a few extra ratings in preview/anonymous mode. Turning on `require_login` ties ratings to verified accounts.
- Login tokens live in the browser's storage (standard for web apps). The security policy is what keeps other scripts from reading them.
- The Tesseract worker and PDF.js worker files come from the pinned CDN without SRI (browsers don't support SRI for workers). Self-host them for full control.
