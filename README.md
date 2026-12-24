# MessUp 🍛

**The daily campus app for ITER students: today's mess menu, campus food stores, class attendance and more, with an admin panel for the mess committee.**

MessUp is a fast, animated web app (installable as a PWA) that shows what's being served in the hostel mess right now, helps students find and rate campus stores, and tracks class attendance with exact "can I skip?" maths. Admins publish the weekly menu from a photo, manage stores and announcements, and see real usage numbers.

![MessUp student app: today's menu, campus stores, attendance and avatar maker](docs/screenshots/student-app.png)

---

## Features

### For students (`index.html`)
- **Live mess menu**: what's being served now, a countdown to the next meal, the whole week, boys' and girls' hostel (girls' 4-week rotation handled automatically).
- **Campus stores**: menus, prices, opening hours, "open now", one-tap call / WhatsApp order.
- **Ratings & rankings**: rate after ordering; search "biryani" and the best-rated, most-ordered store is shown as *Best biryani nearby*.
- **Classes & attendance**: timetable, mark present/absent, overall %, how many classes you can safely skip, how many you need to reach 75%. Upload a **photo of your timetable** and it fills itself in (on-device OCR).
- **Accounts**: email sign-up/login with animations, password reset, optional Google sign-in. Each student's profile, theme, sounds, hostel, favourites and attendance are saved to **their own account** (only they can read it): signing out clears them from the phone, signing in on any phone brings them back.
- **Avatar maker**: boy/girl styles, hair, face, extras, colours; the avatar's mood changes with the time of day.
- **Dish of the week**: after a meal starts, rate each dish 👍 / 👎 (anonymous). The most-loved and least-liked dishes of the week show on the Today screen, ready to share.
- **MessUp Wrapped**: an end-of-semester recap, Spotify-Wrapped style: days on MessUp, meals checked, favourite dish, attendance, longest streak, go-to store and a fun persona. Saves as a 1080×1920 story image to post on Instagram.
- **Can I bunk?**: pick the days you want off and see every subject's attendance afterwards, with 75% warnings and whether you can still recover before the semester ends.
- **Stores map & nearest**: a map of campus stores (open now / late night), distance and walking time from your location or hostel, directions and one-tap WhatsApp.
- **Group order**: start a shared order for a store, send friends a link, everyone adds their own items, the delivery charge is split, friends pay you by UPI, and one combined order goes to the store on WhatsApp.
- **Streaks & badges**: a 🔥 day streak on the Today screen and 17 badges to unlock (🔥 7-day streak, 🛡️ Never below 75%, 🧑‍🍳 Food critic, 🦉 Night owl, 🔎 Good samaritan…), with a pop-up when a new one is earned.
- **Lost & found**: post "Lost: black water bottle near Block C" with a photo; anyone can browse, WhatsApp or call the poster, and posts disappear by themselves after 7 days. Posting needs an account; 3 reports hide a post.
- **Home-screen shortcuts**: long-press the MessUp icon for Menu, Classes, Map and Lost & found; on Android/desktop the icon shows a number when classes still need marking.
- **Polish**: 8 themes (Midnight Masala, Chai Latte, Pop Thali, Old Canteen, Mango Lassi, Pista Kulfi, Monsoon, Night Maggi), pull-to-refresh, live weather (rain animation when it's raining in Bhubaneswar), festival touches (Diwali, Christmas), optional tick sounds, works offline.

### For admins (`admin.html`)
- **Mess menu from a photo**: upload a photo, screenshot or PDF of the menu; the 7-day × 4-meal table fills itself in. Review the highlighted changes, then publish to every student.
- **Stores**: add, edit, hide or delete stores, upload photos, set hours, scan a printed menu card, and mark stores **⭐ Featured** (shown first: a paid spot).
- **Mess feedback**: this week's and last week's 👍 / 👎 for every mess dish, with the most loved and the ones that need work.
- **Store map pins**: paste a Google Maps link or tap "I'm at the store" so students see distance and the store on the map.
- **Dashboard**: students today, app opens, weekly/monthly active users, sign-ups, busiest hours, hostel and device split, top searches, per-store visits / calls / WhatsApp orders / ratings, change log, CSV export.
- **Announcements**: a banner in every student's app, for everyone or one hostel, until a date.
- **Lost & found moderation** (under Announcements): every post with who posted it and how many reports, hide / show / delete.
- **Settings**: meal timings, girls' week rotation, your password, and admins: up to **4**, each with a username (or email) and password.
- **4 themes** and layouts for phones, iPads and desktops.

| Dashboard | Menu from a photo | Themes |
|---|---|---|
| ![Admin dashboard](docs/screenshots/admin-dashboard.png) | ![Menu filled from a photo](docs/screenshots/admin-menu-scan.png) | ![Theme picker](docs/screenshots/admin-themes.png) |

---

## How it works

- **Front end:** plain HTML, CSS and JavaScript in two single-page files. No framework, no build tooling beyond one Python script.
- **Back end:** [Supabase](https://supabase.com): Postgres, Auth, Storage. All rules are enforced in the database with row-level security.
- **OCR:** [Tesseract.js](https://github.com/naptha/tesseract.js) runs in the browser; custom parsers turn the text into a menu grid, a timetable or a store menu.
- **Hosting:** any static host. Set up for Cloudflare Pages / Netlify (security headers in `_headers`).

### Admin access (hidden from students)
There is no admin button anywhere in the student app. Admins get in by:
- **Signing in on the app's normal login screen** with their admin **username** (e.g. `ashutosh`) and password; the app checks the database and opens the admin panel.
- **5 quick taps on the MessUp logo** on the sign-in screen, which opens the admin sign-in page.
- In a browser: `https://your-site/admin.html`.

Admins who use an email account also see **🛡️ Open admin panel** in their profile. Students who try any of these just get "wrong password" / "not an admin".

### Who can do what

| | Visitors & students | Admins |
|---|---|---|
| Read menu, stores, timings, announcements | ✅ | ✅ |
| Rate stores, log usage (validated, rate-limited functions) | ✅ | ✅ |
| Change menu, stores, settings, announcements, photos | ❌ | ✅ |
| See analytics and the change log | ❌ | ✅ |
| Add / remove admins (max 4) | ❌ | ✅ (the last admin can't be removed) |
| Read a person's profile, theme, attendance | Only their own | Only their own |

Every admin change is recorded in `admin_audit`. More in [SECURITY.md](SECURITY.md).

---

## Project structure

```
site/                    ← the built website: upload this folder to your host
  index.html             student app
  admin.html             admin panel
  _headers               security headers (CSP, HSTS, no framing…)
  sw.js, manifest.webmanifest, icon.svg

template.html            student app source
admin-template.html      admin panel source
timetable-reader.js      OCR → timetable parser (shared)
menu-reader.js           OCR → mess menu / store menu parser (shared)
menu-data.json           built-in mess menu (fallback before anything is published)
stores-data.json         sample stores + Supabase connection (URL + publishable key)
sri.json                 integrity hashes for the CDN scripts
build.py                 builds site/index.html + site/admin.html + _headers
gen_sql.py               combines the SQL files into supabase/SETUP-ALL.sql
sw.js, manifest.webmanifest, icon.svg   copied into site/ as they are

supabase/SETUP-ALL.sql   ← complete database setup (paste once into the SQL editor)
supabase-setup.sql       part 1: ratings & store events
supabase/admin.sql       part 2: admin panel tables, analytics, storage
supabase/accounts.sql    part 3: admin logins, 4-admin limit, first-admin setup, private profiles
supabase/scan_quota.sql  optional: daily limit for the AI timetable scan
supabase/functions/      optional: Edge Function for AI timetable scanning
attendance-schema.sql    optional: tables for syncing attendance (not used yet)
docs/                    changelog and screenshots
```

---

## Setup

### 1. Database (Supabase)
1. Create a Supabase project.
2. **SQL Editor → New query**: paste all of [`supabase/SETUP-ALL.sql`](supabase/SETUP-ALL.sql) and **Run**. It is safe to run again.
3. **Authentication → Sign In / Providers → Email**: keep *Confirm email* on, set *Email OTP length* to 6.
4. **Authentication → URL Configuration**: set *Site URL* to your website address and add `https://your-site/**` to *Redirect URLs*.
5. Recommended before launch: **Authentication → Emails → SMTP Settings**: add your own email sender (the built-in one only sends a few emails per hour). Then you can add `{{ .Token }}` to the email templates so students get a 6-digit code instead of a link.

### 2. Connect the app
Put your project URL and **publishable** key in `stores-data.json`:

```json
"backend": {
  "supabaseUrl": "https://YOUR-PROJECT.supabase.co",
  "supabaseAnonKey": "sb_publishable_...",
  "scanUrl": "",
  "googleAuth": false
}
```

The publishable key is meant to be public. **Never** put a `sb_secret_...` / service-role key in this repo or the app.

### 3. Build

```bash
python3 build.py site/index.html
cp sw.js manifest.webmanifest icon.svg site/
```

This writes `site/index.html`, `site/admin.html` and `site/_headers`, inlines the data, and computes the Content-Security-Policy hashes. If you change the SQL files, run `python3 gen_sql.py` to rebuild `supabase/SETUP-ALL.sql`.

### 4. Deploy (Cloudflare Pages)
1. Cloudflare dashboard → **Workers & Pages → Create application → Pages → Use direct upload**.
2. Name the project (your address becomes `https://NAME.pages.dev`) and drag in the **`site`** folder.
3. To update later: your project → **Create deployment** → drag `site` in again.

### 5. Create the first admin
1. In the SQL editor run `select messup_private.new_setup_code();`. It shows a one-time code (valid 48 hours).
2. Open `https://your-site/admin.html` (or tap the logo 5 times on the app's sign-in screen). It shows **First-time setup** because there is no admin yet.
3. Enter the code, choose your **username** and **password**. You're signed in.
4. Add up to 3 more admins in **Settings → Admins** (username or email + a password for them). If an email already has a MessUp account, it simply becomes an admin and keeps its own password.

In the admin panel, **Stores → Import the stores built into the app** gives you the sample stores (hidden) to edit and publish.

### Preview without a database
If `supabaseUrl` is empty, both pages run in **demo mode**: the student app works with built-in data, and the admin panel opens with any email, shows sample analytics (clearly marked), and saves changes only in that browser.

---

## Analytics: how students are counted
- Each phone gets a random id (no name, no email, no location). "Students today" = different phones that opened the app today (India time).
- An "open" is counted again only after 20+ minutes away. Screen counts are capped per phone.
- One student on two phones counts twice; clearing browser data counts as a new phone.

---

## Notes
- Built for ITER (SOA University) hostels; the menu data format follows [myiter.in](https://myiter.in/menu).
- Feature history: [docs/CHANGELOG.md](docs/CHANGELOG.md).
