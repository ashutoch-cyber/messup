# MessUp · ITER Mess Menu (web app)

Open `index.html` in a browser, or host this folder (GitHub Pages, Netlify, Vercel, Cloudflare Pages) to make it an installable app ("Add to Home Screen").

Files
- index.html — the whole app (menu data is built in, so it works offline)
- sw.js — offline cache (works only when served over http/https, not file://)
- manifest.webmanifest, icon.svg — install as an app
- template.html + menu-data.json — source; to update the menu, edit menu-data.json and rebuild:
  python -c "import json;d=json.load(open('menu-data.json'));t=open('template.html',encoding='utf-8').read();open('index.html','w',encoding='utf-8').write(t.replace('__MENU_DATA__',json.dumps(d,ensure_ascii=False,separators=(',',':'))))"

Live data: the app also tries https://myiter.in/__myiter/menu.json on load. The browser will usually block that from another domain (CORS), so the built-in data is used. If you host it on the same domain or add a small proxy, it picks up live changes automatically.

## Polish features (v2)
- Pull down at the top of the page (phone) or press R (computer) to refresh: ladle stirs the pot, menu + weather reload.
- Live Bhubaneswar weather in the top card (Open-Meteo, free, no key): rain, storm with lightning, clouds, haze, snow.
- Festivals switch on by themselves: Diwali (diyas + light garland + sparks, 3 days before to 2 after), Holi (colour powder), Christmas week Dec 20–26 (snow + santa hat), New Year Dec 31–Jan 1 (confetti).
- Tick sounds + vibration on taps and swipes; speaker button at the top turns them off (remembered).

Preview any effect by adding to the URL:
  index.html?season=diwali   (diwali | holi | christmas | xmasweek | newyear | none)
  index.html?wx=storm        (clear | cloud | fog | rain | storm | snow)
  e.g. index.html?season=diwali&wx=rain

## Themes (v3)
Tap the palette button (top right) to pick: Midnight Masala, Chai Latte, Pop Thali, Old Canteen.
Preview by URL: index.html?theme=pop  (dark | light | pop | canteen)

## Stores (v4)
The store icon in the bottom bar opens "Campus stores": search (also searches menu items), filters, open/closed status,
quick WhatsApp/Call buttons. Tap a store for its page: menu with prices, opening hours, Call / WhatsApp / copy number,
and a WhatsApp order builder (pick items -> name + room -> opens WhatsApp with the order typed out).

Adding real stores:
1. Edit stores-data.json (each store: name, tagline, emoji, colors, photo, tags, location, phone, whatsapp, delivery, hours, menu).
   - tags: food | drinks | snacks | late | stationery (these power the filter chips)
   - hours: {"daily": [["10:00","22:00"]], "sun": []}  ([] = closed; "19:00"-"03:00" = runs past midnight)
   - photo: put pictures in a "stores" folder and write "stores/name.jpg" (empty = auto art from emoji + colors)
   - whatsapp empty = no ordering, call only
2. Set "sample": false to hide the "sample stores" note.
3. Rebuild: python build.py   (writes index.html; build.py also rebuilds the mess menu)

## Ratings & rankings (v5)
- After a student taps WhatsApp / Call / copies a number / sends an order, MessUp asks "How was <store>?" when they
  come back to the app (or next time they open it, within 4 days). Stars + "what did you have?" dishes + quick tags.
  One rating per phone per store; re-rating updates it. Manual "Rate this store" button on every store page.
- Ranking: dish-level ratings (Bayesian average, so 1-2 ratings can't beat a well-rated store) + a small boost from
  how often students contact a store after searching that food. Search "biryani" -> #1 gets "🏆 Best biryani nearby".
- "Campus favourites" strip shows the best store for biryani, momos, maggi, chai, shakes, juice... (edit FAV_KEYS in template.html).

Sharing ratings between all students (needs a free Supabase project):
1. supabase.com -> New project.
2. SQL Editor -> paste supabase-setup.sql -> Run.
3. Settings -> API: copy Project URL and the anon public key into stores-data.json -> "backend".
4. python build.py, then host the folder.
Without step 3, ratings work but stay on each phone. Demo ratings show only while "sample" is true.

## Classes & attendance (v6)
New "Classes" tab (book icon). Add subjects + weekly timetable once, then tap ✓ Present / ✕ Absent / 🚫 Cancelled after each class.
- Per subject: % = attended ÷ total held (cancelled classes don't count). Labs can count as 2 or 3.
- Before a class: "Attend → 84.6% (+1.3) · Skip → 76.9% (−6.4)".
- Safe bunks = floor(attended ÷ 0.75 − total). Classes needed = ceil((0.75 × total − attended) ÷ 0.25).
- What-if slider, end-of-semester forecast (needs "last working day"), holidays, required % (65–85), extra classes,
  "Match with SOA portal" to correct counts, editable history, reminders for unmarked classes (badge on the tab),
  and a "Did you attend?" card on the Today screen.
- Data is saved on the phone now. attendance-schema.sql is ready for when you add the database + student login.

## Scan timetable from a photo (v7)
Classes tab -> "📸 Scan my timetable": pick a photo, screenshot or PDF. MessUp reads it on the phone (free, private):
1. straightens the picture, cleans it and erases the table lines
2. reads the text twice in two modes (Tesseract OCR) and combines the results
3. finds the day names, the time header and each cell, so it gets subject, room and merged lab cells (2-hour labs);
   it also uses a legend like "CSE3151: Database Management Systems" for real names, and works with days as rows or columns
4. shows a "Check your timetable" screen: rename subjects, fix times or subjects, remove wrong ones, then Replace/Add and save.
Tested: clean screenshot/PDF-style timetables 100% correct; a tilted, blurry phone photo 21 of 22 classes correct.
The reader needs internet the first time (it downloads about 4 MB from a public CDN). The logic is in timetable-reader.js (copy is inside index.html).

Optional AI reader for messy/handwritten photos: supabase/functions/scan-timetable (needs an Anthropic API key; small cost per scan).
Deploy it, put its URL in stores-data.json -> backend.scanUrl, rebuild. If it fails, the app falls back to the on-phone reader.

## Accounts: sign up / log in (v8)
First launch shows a welcome carousel -> Create account (2 steps: name/email/password, then hostel/branch/year/reg no)
or Log in, plus "Continue as guest". Avatar button in the header opens the profile (edit, change password, sign out).
Includes: live field checks, password strength meter, show/hide password, 6-digit email code screen (auto-advance,
paste, resend timer), forgot/reset password, optional Google sign-in, success animation. The hostel from the profile
is applied to the mess menu automatically.

PREVIEW MODE (now): no backend set, so the profile is kept on this phone only (no password stored).
GO LIVE with Supabase Auth (same project as ratings):
1. stores-data.json -> backend.supabaseUrl + supabaseAnonKey (already needed for ratings), run python build.py.
2. Supabase -> Authentication -> Providers -> Email: on. Keep "Confirm email" on.
3. Authentication -> Email Templates -> "Confirm signup", "Magic Link" and "Reset Password": add the code to the email,
   e.g.  <h2>Your MessUp code: {{ .Token }}</h2>   (the app asks for the 6-digit code).
4. Authentication -> URL Configuration -> Site URL = your hosted app URL (e.g. https://messup.netlify.app).
5. Google (optional): Authentication -> Providers -> Google (needs a Google Cloud OAuth client), then set
   backend.googleAuth = true and rebuild.
6. Free Supabase only sends a few emails per hour with its built-in mailer. Before launch, add your own SMTP
   (Authentication -> SMTP Settings, e.g. Resend/Brevo free tier) using the mail id you chose.

## Avatars (v9)
Sign-up step 3 "Pick your look" + Profile -> ✏️ Edit avatar: boy/girl hair styles (incl. hijab, braids), colours,
skin, expression, extras, outfit, background, 🎲 random. Drawn as SVG; blinks; mood follows the day.

## Security (v10), see SECURITY.md
- IMPORTANT: always run `python build.py` after editing. It fingerprints the scripts for the security policy;
  a hand-edited index.html will be blocked by the browser.
- Upload `_headers` together with index.html when hosting (Netlify / Cloudflare Pages).
- Re-run supabase-setup.sql (v2). For the AI scanner also run supabase/scan_quota.sql.

## Admin panel (v11): admin.html
A separate page for wardens / mess committee. Students can't open it, and the database blocks
students from changing anything even if they try to call it directly.

What admins can do:
- 🍛 Mess menu: upload a photo, screenshot or PDF of the new menu. It fills the 7-day × 4-meal table
  (tested: 100/100 dishes on a clean menu image). Check it, fix anything, press **Publish**: you see
  exactly what changes first. Students get it the next time they open the app or pull to refresh.
  Boys hostel = one weekly menu; girls hostel = Week 1–4 (plus "All weeks").
- 🏪 Stores: add / edit / delete, photo upload, opening hours (2 shifts per day), menu & prices
  (or 📸 scan the store's menu card), **Live** on/off (hide without deleting), **⭐ Featured** (shown first:
  sell this as a paid spot).
- 📢 Announcements: a banner at the top of the student app, for everyone or one hostel, until a date.
- ⚙️ Settings: meal timings, girls' week rotation, add/remove admins.
- 🎨 Themes: Control Room (dark), Daylight, Pop Thali, Old Canteen. Tap 🎨 on any page (or Settings);
  the choice is remembered on that device and switches with a circle-reveal animation.
- 📱 Works on every screen: phones get a bottom tab bar and pop-up sheets; iPads/tablets (portrait and landscape)
  get a slim icon sidebar; laptops/desktops get the full sidebar. Checked on 320px, iPhone SE, 360px Android,
  iPhone Pro Max, phone sideways, iPad mini/Air/Pro, laptop and 1920px desktop: nothing spills off the screen.
  Text boxes are 16px on touch screens so iPhones don't zoom in while typing; buttons are finger-sized;
  notch / home-bar safe areas are respected; chart tooltips work by tapping.
- 📊 Dashboard: students today (unique phones), app opens, weekly/monthly active, new users, sign-ins,
  busiest hours, hostel & device split, which features are used, top searches, per-store visits / calls /
  WhatsApp / orders / rating (a report to show store owners), change log, CSV export.

How the numbers are counted (so they stay honest):
- Each phone gets a random id (no name, no email). "Students today" = different phones that opened the app today
  (India time). An "open" is counted again only after 20+ minutes away.
- Screen counts are capped per phone; ratings and store taps already had their own anti-spam limits.
- One student on two phones counts as two; clearing browser data makes a "new" phone.

PREVIEW MODE (now, no database): admin.html opens with any email and shows SAMPLE analytics (clearly marked).
Changes are saved in that browser only, and the student app on the same computer shows them. Good for trying it.

GO LIVE (your project: ztufkilnbzumefngtgxp, already connected in stores-data.json):
1. supabase.com → your project → SQL Editor → New query → paste ALL of supabase/SETUP-ALL.sql → Run.
   (Tested on Postgres 16: runs cleanly, and running it again is safe.)
2. Authentication → Sign In / Providers → Email: keep "Confirm email" on, set Email OTP length = 6.
   Authentication → Emails → Templates: in "Confirm signup" and "Reset password" add the line
   Your MessUp code: {{ .Token }}      (the app asks for this 6-digit code)
   Authentication → URL Configuration → Site URL = the address where you host MessUp.
3. Upload index.html, admin.html, _headers, sw.js, manifest.webmanifest, icon.svg to your host.
4. Open the app, sign up with your email, enter the code.
5. SQL Editor, run once (your email):
   insert into public.admins (user_id, email) select id, email from auth.users where email = 'you@example.com';
6. Open https://your-site/admin.html → sign in → Stores → "Import the 7 stores built into the app",
   fix their details, switch them Live. Add other admins in Settings.
Note: Supabase's built-in email sender only sends a few emails per hour. Before launch, add your own SMTP
(Authentication → Emails → SMTP settings, e.g. Resend/Brevo free tier) or sign-ups will get stuck.

## New features (v12)
- Dish of the week: 👍/👎 for mess dishes once a meal has started (today or yesterday), weekly leaderboard on Today, results sheet with share; admin dashboard "Mess feedback" (this week / last week).
- MessUp Wrapped: semester recap stories (7 slides) from data kept on the phone (days opened, meals checked during meal times, dish votes, attendance, store visits), persona, 1080×1920 story image (share sheet or download). Banner appears in December, May–June and around the semester's last day.
- Can I bunk?: date range or quick picks, tap days to keep, per-subject before → after %, verdict, recovery before semester end, holidays respected.
- Stores: "📍 Nearest" filter, distance + walking time on cards, full-screen map (Leaflet + OpenStreetMap, loaded only when opened, SRI-pinned), set "my hostel" by tapping the map. Admin store form: map pin from a Google Maps link or the phone's location.
- Group order: shared order by link (unguessable 10-letter code, 24-hour life, max 15 people), each person edits only their own items, host-only lock / paid / remove / cancel (secret held on the host's phone), delivery split, UPI pay links, combined WhatsApp order with per-person packing.
- Database: supabase/features.sql (also part 4 of SETUP-ALL.sql): dish_votes, group_orders, group_order_members (no direct table access, functions only), log_view accepts the new screen names.

## New features (v13)
- Streaks & badges: day streak row on Today (tap for all badges), 17 badges from data already on the phone (streaks, meals checked, dish ratings, favourites, attendance marked, never below the target, 90%+, stores explored, late-night use, group orders, Lost & found help, Wrapped). New-badge pop-up (only the highest of a tier when several unlock together); badges row in the profile sheet and on the last Wrapped slide.
- Lost & found: board with All / Lost / Found tabs and search, photo (shrunk on the phone to ≤200 KB, thumbnail ≤30 KB), WhatsApp / Call buttons for Indian phone numbers, owner can mark "I got it back" (post then leaves within 2 days), reopen or delete; anyone can report once (3 reports hide it); posts expire after 7 days. Posting needs a signed-in account with a confirmed email; limits of 3 posts a day and 8 open posts. Card on the Today screen. Admin moderation table under Announcements.
- Home-screen shortcuts (web, no install): manifest shortcuts Menu / Classes / Map / Lost & found (long-press the icon), links ?go=today|classes|stores|map|lf|badges, and an app-icon number for classes still to mark (Badging API, where supported).
- Database: supabase/lostfound.sql (also part 5 of SETUP-ALL.sql): lost_found, lost_found_reports (functions only, no direct table access), log_view accepts badges, lostfound, lf_post, shortcut.
- 4 more student themes: Mango Lassi (light, sunny), Pista Kulfi (light, flat), Monsoon (dark teal with rain lines), Night Maggi (black with neon edges). Each has its own meal colours, picker preview, browser bar colour and Wrapped story colours; saved to the account like the others.
