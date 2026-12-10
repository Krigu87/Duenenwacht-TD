// Dünenwacht Service Worker: macht die App nach dem ersten Start offline spielbar.
// Erzeugt von tools/make_sw.py, nicht von Hand bearbeiten.
const CACHE = 'duenenwacht-f10a8bb89b41';
const FILES = ['./',
  './game.js',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-192.png',
  './icon-maskable-512.png',
  './index.html',
  './manifest.webmanifest',
  './startbild.jpg',
  './fonts/barlow-400-latin.woff2',
  './fonts/barlow-500-latin.woff2',
  './fonts/barlow-600-latin.woff2',
  './fonts/chakrapetch-600-latin.woff2',
  './fonts/chakrapetch-700-latin.woff2',
  './lib/three.module.min.js',
  './lib/jsm/controls/OrbitControls.js',
  './lib/jsm/loaders/GLTFLoader.js',
  './lib/jsm/postprocessing/EffectComposer.js',
  './lib/jsm/postprocessing/MaskPass.js',
  './lib/jsm/postprocessing/OutputPass.js',
  './lib/jsm/postprocessing/Pass.js',
  './lib/jsm/postprocessing/RenderPass.js',
  './lib/jsm/postprocessing/ShaderPass.js',
  './lib/jsm/postprocessing/UnrealBloomPass.js',
  './lib/jsm/shaders/CopyShader.js',
  './lib/jsm/shaders/HorizontalTiltShiftShader.js',
  './lib/jsm/shaders/LuminosityHighPassShader.js',
  './lib/jsm/shaders/OutputShader.js',
  './lib/jsm/shaders/VerticalTiltShiftShader.js',
  './lib/jsm/utils/BufferGeometryUtils.js',
  './models/detail-crystal-large.glb',
  './models/detail-crystal.glb',
  './models/detail-dirt-large.glb',
  './models/detail-dirt.glb',
  './models/detail-rocks-large.glb',
  './models/detail-rocks.glb',
  './models/detail-tree-large.glb',
  './models/detail-tree.glb',
  './models/enemy-ufo-a-weapon.glb',
  './models/enemy-ufo-a.glb',
  './models/enemy-ufo-b.glb',
  './models/enemy-ufo-beam.glb',
  './models/enemy-ufo-c.glb',
  './models/enemy-ufo-d.glb',
  './models/selection-a.glb',
  './models/selection-b.glb',
  './models/tile-corner-round.glb',
  './models/tile-crystal.glb',
  './models/tile-end-round.glb',
  './models/tile-rock.glb',
  './models/tile-spawn-end.glb',
  './models/tile-straight.glb',
  './models/tile.glb',
  './models/tower-round-bottom-a.glb',
  './models/tower-round-bottom-b.glb',
  './models/tower-round-bottom-c.glb',
  './models/tower-round-crystals.glb',
  './models/tower-round-middle-a.glb',
  './models/tower-round-middle-b.glb',
  './models/tower-round-middle-c.glb',
  './models/tower-round-roof-a.glb',
  './models/tower-round-top-a.glb',
  './models/tower-round-top-b.glb',
  './models/tower-round-top-c.glb',
  './models/tower-square-bottom-a.glb',
  './models/tower-square-bottom-b.glb',
  './models/tower-square-bottom-c.glb',
  './models/tower-square-middle-a.glb',
  './models/tower-square-middle-b.glb',
  './models/tower-square-middle-c.glb',
  './models/tower-square-top-a.glb',
  './models/tower-square-top-b.glb',
  './models/tower-square-top-c.glb',
  './models/weapon-ammo-arrow.glb',
  './models/weapon-ammo-cannonball.glb',
  './models/weapon-ballista.glb',
  './models/weapon-cannon.glb',
  './models/weapon-turret.glb',
  './models/Textures/colormap.png',
  './models/Textures/desert.png',
  './models/Textures/enemy-boss.png',
  './models/Textures/enemy-gelb.png',
  './models/Textures/enemy-stahl.png',
  './models/Textures/enemy-violett.png',
  './models/Textures/enemy.png',
  './models/Textures/tower-frost.png',
  './models/Textures/tower-radar.png',
  './models/Textures/tower-saeure.png',
  './models/Textures/tower.png',
  './music/menu-1.mp3'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('duenenwacht-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Musik wird in Stücken geladen (Range-Anfragen). Ohne Netz das verlangte Stück aus dem Speicher schneiden.
async function ranged(req) {
  try { return await fetch(req); } catch {
    const hit = await caches.match(req.url, { ignoreSearch: true }); if (!hit) return Response.error();
    const buf = await hit.arrayBuffer(), n = buf.byteLength, m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
    const a = m && m[1] ? +m[1] : 0, b = m && m[2] ? Math.min(+m[2], n - 1) : n - 1;
    return new Response(buf.slice(a, b + 1), { status: 206, headers: { 'Content-Range': `bytes ${a}-${b}/${n}`, 'Content-Length': String(b - a + 1), 'Content-Type': hit.headers.get('Content-Type') || 'audio/mpeg', 'Accept-Ranges': 'bytes' } });
  }
}

// Zuerst aus dem Netz (damit Updates ankommen), ohne Netz aus dem Speicher.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.headers.has('range')) { e.respondWith(ranged(e.request)); return; }
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.status === 200) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
  );
});
