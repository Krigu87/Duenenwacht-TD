"""Erzeugt sw.js neu: Liste aller Spieldateien für den Offline-Speicher der App.

Nach jeder Änderung an Spieldateien ausführen:  python3 tools/make_sw.py
Der Name des Speichers enthält eine Prüfsumme, damit alte Versionen auf dem Handy aufgeräumt werden.
"""
import hashlib
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {'.git', 'tools', '.github', '.claude', 'art', 'splash'}  # art: Quellbilder, splash: holt das iPhone selbst
SKIP_FILES = {'sw.js', '.nojekyll', 'LICENSE', '.gitignore'}
SKIP_EXT = {'.md', '.txt', '.py'}

files = []
for d, dirs, names in os.walk(ROOT):
    dirs[:] = sorted(x for x in dirs if x not in SKIP_DIRS)
    for n in sorted(names):
        if n in SKIP_FILES or os.path.splitext(n)[1] in SKIP_EXT:
            continue
        files.append(os.path.relpath(os.path.join(d, n), ROOT).replace(os.sep, '/'))

h = hashlib.sha256()
for f in files:
    h.update(f.encode())
    with open(os.path.join(ROOT, f), 'rb') as fh:
        h.update(fh.read())

lst = ',\n  '.join("'./" + f + "'" for f in files)
sw = f"""// Dünenwacht Service Worker: macht die App nach dem ersten Start offline spielbar.
// Erzeugt von tools/make_sw.py, nicht von Hand bearbeiten.
const CACHE = 'duenenwacht-{h.hexdigest()[:12]}';
const FILES = ['./',
  {lst}];

self.addEventListener('install', (e) => {{
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
}});

self.addEventListener('activate', (e) => {{
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('duenenwacht-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
}});

// Musik wird in Stücken geladen (Range-Anfragen). Ohne Netz das verlangte Stück aus dem Speicher schneiden.
async function ranged(req) {{
  try {{ return await fetch(req); }} catch {{
    const hit = await caches.match(req.url, {{ ignoreSearch: true }}); if (!hit) return Response.error();
    const buf = await hit.arrayBuffer(), n = buf.byteLength, m = /bytes=(\\d*)-(\\d*)/.exec(req.headers.get('range') || '');
    const a = m && m[1] ? +m[1] : 0, b = m && m[2] ? Math.min(+m[2], n - 1) : n - 1;
    return new Response(buf.slice(a, b + 1), {{ status: 206, headers: {{ 'Content-Range': `bytes ${{a}}-${{b}}/${{n}}`, 'Content-Length': String(b - a + 1), 'Content-Type': hit.headers.get('Content-Type') || 'audio/mpeg', 'Accept-Ranges': 'bytes' }} }});
  }}
}}

// Zuerst aus dem Netz (damit Updates ankommen), ohne Netz aus dem Speicher.
self.addEventListener('fetch', (e) => {{
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.headers.has('range')) {{ e.respondWith(ranged(e.request)); return; }}
  e.respondWith(
    fetch(e.request)
      .then((res) => {{
        if (res.status === 200) {{ const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }}
        return res;
      }})
      .catch(() => caches.match(e.request, {{ ignoreSearch: true }}).then((r) => r || caches.match('./index.html')))
  );
}});
"""
with open(os.path.join(ROOT, 'sw.js'), 'w', encoding='utf-8') as fh:
    fh.write(sw)
print(f'sw.js geschrieben: {len(files)} Dateien, Speicher {h.hexdigest()[:12]}')
