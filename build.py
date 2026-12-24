"""MessUp build: python build.py [output.html]

Fills the menu + stores data into template.html and adds the security bits:
  * Content-Security-Policy with sha256 hashes of the app's own inline scripts (no 'unsafe-inline' for scripts)
  * Subresource Integrity hashes for the pinned CDN scripts (from sri.json)
"""
import base64, hashlib, json, os, re, sys
from urllib.parse import urlparse

here = os.path.dirname(os.path.abspath(__file__))
read = lambda n: open(os.path.join(here, n), encoding='utf-8').read()
menu = json.loads(read('menu-data.json'))
stores = json.loads(read('stores-data.json'))
sri = json.loads(read('sri.json')) if os.path.exists(os.path.join(here, 'sri.json')) else {}

def reader(name):
    return '\n'.join(l for l in read(name).split('\n') if 'module.exports' not in l)

def fill(t):
    t = t.replace('__READER__', reader('timetable-reader.js'))
    t = t.replace('__MENUREADER__', reader('menu-reader.js'))
    return t

def page(name):
    t = fill(read(name))
    t = t.replace('__MENU_DATA__', json.dumps(menu, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/'))
    t = t.replace('__STORES_DATA__', json.dumps(stores, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/'))
    t = t.replace('__SRI_TESSERACT__', sri.get('tesseract', '')).replace('__SRI_PDFJS__', sri.get('pdfjs', ''))
    # hash every inline <script> so only these exact scripts may run
    hashes = ["'sha256-" + base64.b64encode(hashlib.sha256(body.encode('utf-8')).digest()).decode() + "'"
              for body in re.findall(r'<script>(.*?)</script>', t, flags=re.S)]
    return t, hashes

# hosts the app talks to: Supabase project (+ optional AI scan function) from stores-data.json
backend = stores.get('backend', {}) or {}
connect = ["'self'", 'https://api.open-meteo.com', 'https://cdn.jsdelivr.net',
           'https://fonts.googleapis.com', 'https://fonts.gstatic.com']   # fonts: the offline cache (sw.js) fetches them
for key in ('supabaseUrl', 'scanUrl'):
    u = str(backend.get(key) or '')
    if u.startswith('https://'):
        origin = 'https://' + urlparse(u).netloc
        if origin not in connect:
            connect.append(origin)

def policy(hashes):
    return '; '.join([
        "default-src 'self'",
        "script-src 'self' " + ' '.join(hashes) + " https://cdn.jsdelivr.net 'wasm-unsafe-eval'",
        "worker-src 'self' blob: https://cdn.jsdelivr.net",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data: blob: https:",
        "connect-src " + ' '.join(connect),
        "manifest-src 'self'",
        "media-src 'none'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "upgrade-insecure-requests",
    ])

t, hashes = page('template.html')
ta, ahashes = page('admin-template.html')
t = t.replace('__CSP__', policy(hashes))
ta = ta.replace('__CSP__', policy(ahashes))
for x in (t, ta):
    assert '__' not in re.sub(r'__proto__', '', x.split('<body')[0]), 'unfilled placeholder in <head>'
csp = policy(hashes + ahashes)   # the server header must allow both pages' scripts

out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'index.html')
open(out, 'w', encoding='utf-8').write(t)
open(os.path.join(os.path.dirname(os.path.abspath(out)), 'admin.html'), 'w', encoding='utf-8').write(ta)
# service worker: stamp a build id so every published change shows up as an update on phones
outdir = os.path.dirname(os.path.abspath(out))
build_id = hashlib.sha256((t + ta).encode('utf-8')).hexdigest()[:10]
open(os.path.join(outdir, 'sw.js'), 'w', encoding='utf-8').write(read('sw.js').replace('__BUILD__', build_id))
# static files the site needs next to the pages
import shutil
for f in ('manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'sc-menu.png', 'sc-classes.png', 'sc-map.png', 'sc-lf.png'):
    if os.path.exists(f) and os.path.abspath(f) != os.path.abspath(os.path.join(outdir, f)):
        shutil.copyfile(f, os.path.join(outdir, f))
# same policy (plus anti-framing, which a <meta> tag can't do) for hosts that support a _headers file
open(os.path.join(os.path.dirname(os.path.abspath(out)), '_headers'), 'w', encoding='utf-8').write(
    "/*\n"
    "  Content-Security-Policy: " + csp + "; frame-ancestors 'none'\n"
    "  X-Frame-Options: DENY\n"
    "  X-Content-Type-Options: nosniff\n"
    "  Referrer-Policy: strict-origin-when-cross-origin\n"
    "  Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()\n"
    "  Strict-Transport-Security: max-age=31536000; includeSubDomains\n"
    "  Cross-Origin-Opener-Policy: same-origin\n"
    "/admin.html\n"
    "  X-Robots-Tag: noindex, nofollow\n"
    "  Cache-Control: no-store\n"
    "/sw.js\n"
    "  Cache-Control: no-cache\n"
)
print('built', out, '+ admin.html + sw.js (build', build_id + ') | inline scripts hashed:', len(hashes), '+', len(ahashes), '| SRI:', 'yes' if sri else 'MISSING')
