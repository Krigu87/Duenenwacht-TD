// Dünenwacht – 3D Tower Defense (Three.js r170, Modelle: Kenney Tower Defense Kit, CC0)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HorizontalTiltShiftShader } from 'three/addons/shaders/HorizontalTiltShiftShader.js';
import { VerticalTiltShiftShader } from 'three/addons/shaders/VerticalTiltShiftShader.js';

const $ = (s) => document.querySelector(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem('dw_' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('dw_' + k, JSON.stringify(v)); } catch { /* egal */ } },
};
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- Spielfeld
const W = 9, H = 15, N = W * H, INF = 30000, CXI = (W - 1) / 2;
// Portal (oberste Reihe) und Festung (unterste Reihe); in den Leveln an anderen Spalten möglich
let SPAWN = CXI, BASE = (H - 1) * W + CXI;
function setSpawnBase(sx, bx) { SPAWN = sx; BASE = (H - 1) * W + bx; }
const GY = 0.2, PSC = 4.5, PY = GY * PSC, TS = 0.78;
// Plateau-Stufen: Oberkante je Stufe (0 = Sand). Höchstens 3 Stufen.
const MAXLV = 3, HL = [GY, PY, PY + 0.5, PY + 1.0];
const LV_RANGE = 0.15; // zusätzliche Reichweite je Stufe über Stufe 1
const DIRS = [[0, 1], [1, 0], [-1, 0], [0, -1]];
const ix = (i) => i % W, iz = (i) => (i / W) | 0;
const wx = (i) => ix(i) - (W - 1) / 2, wz = (i) => iz(i) - (H - 1) / 2;
const SVG_CR = '<svg class="i" viewBox="0 0 24 24"><path d="M12 2 4 9l8 13 8-13z"/></svg>';
const GEAR_SVG = (() => {
  const T = 8, R = 10.8, r = 8, s = Math.PI / T, pts = [];
  for (let k = 0; k < T; k++) { const a = k * 2 * s; for (const [ang, rad] of [[a - s * 0.55, r], [a - s * 0.32, R], [a + s * 0.32, R], [a + s * 0.55, r]]) pts.push(`${(12 + Math.cos(ang) * rad).toFixed(2)} ${(12 + Math.sin(ang) * rad).toFixed(2)}`); }
  return `<svg class="i" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M${pts.join('L')}Z M15.6 12A3.6 3.6 0 1 0 8.4 12A3.6 3.6 0 1 0 15.6 12Z"/></svg>`;
})();

const TOWERS = {
  speer: { name: 'Speerwerfer', short: 'Speer', cost: 50, dmg: 15, rate: 1.15, range: 3.1, air: true, ground: true, weapon: 'weapon-ballista', ws: 1.25, pieces: ['tower-square-bottom-a', 'tower-square-middle-a', 'tower-square-top-a'], desc: 'Schnell, trifft auch Flieger' },
  kanone: { name: 'Kanone', cost: 80, dmg: 30, rate: 0.6, range: 2.8, splash: 1.05, air: false, ground: true, weapon: 'weapon-cannon', ws: 1.25, pieces: ['tower-round-bottom-a', 'tower-round-middle-a', 'tower-round-top-a'], desc: 'Flächenschaden, nur Bodenziele' },
  gatling: { name: 'Gatling', cost: 100, dmg: 6.5, rate: 6, range: 2.35, air: true, ground: true, weapon: 'weapon-turret', ws: 1.3, pieces: ['tower-square-bottom-b', 'tower-square-middle-b', 'tower-square-top-b'], desc: 'Dauerfeuer auf kurze Distanz' },
  tesla: { name: 'Teslaturm', short: 'Tesla', cost: 130, dmg: 24, rate: 0.8, range: 2.6, chain: 3, air: true, ground: true, weapon: 'tower-round-crystals', ws: 0.7, pieces: ['tower-round-bottom-c', 'tower-round-middle-c', 'tower-round-top-c'], desc: 'Blitz springt auf mehrere Gegner' },
  sammler: { name: 'Sammler', cost: 75, yield: 25, eco: true, weapon: 'tower-round-crystals', ws: 0.8, pieces: ['tower-round-bottom-b', 'tower-round-middle-b', 'tower-round-top-b'], desc: 'Baut Kristalle ab, Ertrag nach jeder Welle' },
  // Neue Türme, werden in den Leveln freigeschaltet (unlock = Level-Nummer). Im freien Spiel gibt es sie nicht.
  frost: { name: 'Frostturm', short: 'Frost', cost: 90, dmg: 4, rate: 0.7, range: 2.2, slow: 0.45, slowT: 2, pulse: true, air: true, ground: true, weapon: 'tower-round-crystals', ws: 0.72, tex: 'frost', pieces: ['tower-round-bottom-a', 'tower-round-middle-a', 'tower-round-top-a'], desc: 'Bremst alle Ufos in Reichweite', unlock: 4 },
  saeure: { name: 'Säurewerfer', short: 'Säure', cost: 110, dmg: 10, rate: 0.9, range: 2.7, splash: 0.7, corrode: 2, air: false, ground: true, weapon: 'weapon-cannon', ws: 1.05, tex: 'saeure', pieces: ['tower-square-bottom-c', 'tower-square-middle-c', 'tower-square-top-c'], desc: 'Ätzt Panzerung weg, nur Bodenziele', unlock: 6 },
  radar: { name: 'Radarturm', short: 'Radar', cost: 70, dmg: 0, rate: 0, range: 3.3, reveal: true, air: true, ground: true, weapon: 'tower-round-roof-a', ws: 1, tex: 'radar', pieces: ['tower-round-bottom-b', 'tower-round-middle-b', 'tower-round-top-b'], desc: 'Enttarnt Schatten-Ufos, markierte Gegner nehmen mehr Schaden', unlock: 8 },
};
const COMBAT = ['speer', 'kanone', 'gatling', 'tesla', 'frost', 'saeure', 'radar'];
// Im freien Spiel und im Tutorial gibt es nur die ursprünglichen Türme, in den Leveln kommen neue dazu
const towerOk = (k) => !TOWERS[k].unlock || (G.level > 0 && G.level >= TOWERS[k].unlock);
const ENEMIES = {
  spaeher: { name: 'Späher', model: 'enemy-ufo-a', scale: 0.5, hp: 40, speed: 1.05, reward: 4, dmg: 1 },
  schwarm: { name: 'Schwärmer', model: 'enemy-ufo-b', scale: 0.36, hp: 15, speed: 1.75, reward: 2, dmg: 1 },
  panzer: { name: 'Panzer', model: 'enemy-ufo-c', scale: 0.66, hp: 170, speed: 0.6, reward: 10, dmg: 2, armor: 4 },
  jaeger: { name: 'Jäger', model: 'enemy-ufo-d', scale: 0.46, hp: 55, speed: 0.95, reward: 6, dmg: 1, air: true },
  mutter: { name: 'Mutterschiff', model: 'enemy-ufo-a-weapon', scale: 1.0, hp: 720, speed: 0.42, reward: 90, dmg: 6, armor: 5, boss: true },
  // Neue Gegner in den Leveln, jeweils mit einem passenden neuen Turm
  raser: { name: 'Raser', model: 'enemy-ufo-b', scale: 0.42, hp: 30, speed: 2.2, reward: 3, dmg: 1, tex: 'gelb' },
  koloss: { name: 'Koloss', model: 'enemy-ufo-c', scale: 0.84, hp: 340, speed: 0.48, reward: 16, dmg: 3, armor: 12, tex: 'stahl' },
  schatten: { name: 'Schatten', model: 'enemy-ufo-a', scale: 0.52, hp: 80, speed: 1.0, reward: 8, dmg: 1, stealth: true, tex: 'violett' },
  endboss: { name: 'Schlachtschiff', model: 'enemy-ufo-a-weapon', scale: 1.45, hp: 3200, speed: 0.3, reward: 250, dmg: 99, armor: 8, boss: true, final: true, spawns: { t: 'raser', c: 3, every: 7 }, tex: 'boss' },
};
const CMDRS = {
  vega: { name: 'Kommandantin Vega', em: 'V', col: '#ffc552', ab: 'Orbitalschlag', cd: 40, desc: 'Fähigkeit: Orbitalschlag auf ein Feld deiner Wahl, großer Flächenschaden.', passive: 'Passiv: Speerwerfer +20 % Schaden.' },
  brix: { name: 'Ingenieur Brix', em: 'B', col: '#62d891', ab: 'Überladung', cd: 45, desc: 'Fähigkeit: Überladung, alle Türme feuern 8 s doppelt so schnell.', passive: 'Passiv: Ausbauten 20 % günstiger.' },
  nox: { name: 'Kryo-Agentin Nox', em: 'N', col: '#8fd8ff', ab: 'Frostwelle', cd: 35, desc: 'Fähigkeit: Frostwelle, alle Gegner 6 s stark verlangsamt plus Schaden.', passive: 'Passiv: Teslablitze springen 1× weiter.' },
};
const CARDS = [
  { id: 'speer', tag: 'Speer', tc: 't-speer', t: 'Gehärtete Spitzen', d: 'Speerwerfer +30 % Schaden.', f: (m) => { m.dmg.speer *= 1.3; } },
  { id: 'kanone', tag: 'Kanone', tc: 't-kanone', t: 'Schwarzpulver', d: 'Kanonen +20 % Schaden und +25 % Explosionsradius.', f: (m) => { m.dmg.kanone *= 1.2; m.splash *= 1.25; } },
  { id: 'gat', tag: 'Gatling', tc: 't-gatling', t: 'Heißgelaufen', d: 'Gatlings feuern 25 % schneller.', f: (m) => { m.gatRate *= 1.25; } },
  { id: 'tesla', tag: 'Tesla', tc: 't-tesla', t: 'Hochspannung', d: 'Teslablitze springen auf einen weiteren Gegner.', f: (m) => { m.chain += 1; } },
  { id: 'slow', tag: 'Tesla', tc: 't-tesla', t: 'Lähmfeld', d: 'Teslablitze verlangsamen Gegner 1,5 s um 35 %.', f: (m) => { m.teslaSlow = true; }, once: true },
  { id: 'range', tag: 'Alle Türme', t: 'Weitsicht', d: 'Alle Türme +10 % Reichweite.', f: (m) => { m.range *= 1.1; } },
  { id: 'dmg', tag: 'Alle Türme', t: 'Kalibrierung', d: 'Alle Türme +12 % Schaden.', f: (m) => { m.dmgAll *= 1.12; } },
  { id: 'rate', tag: 'Alle Türme', t: 'Schnellladung', d: 'Alle Türme +10 % Feuerrate.', f: (m) => { m.rate *= 1.1; } },
  { id: 'pierce', tag: 'Alle Türme', t: 'Panzerbrechend', d: 'Treffer ignorieren 4 Punkte Panzerung.', f: (m) => { m.pierce += 4; } },
  { id: 'high', tag: 'Terrain', t: 'Höhenvorteil', d: 'Türme auf Plateaus: zusätzlich +15 % Reichweite und +15 % Schaden.', f: (m) => { m.pRange += 0.15; m.pDmg += 0.15; } },
  { id: 'tf', tag: 'Terrain', t: 'Sprengmeister', d: 'Sofort +4 Terraform-Ladungen.', f: () => { G.charges += 4; } },
  { id: 'cash', tag: 'Wirtschaft', tc: 't-eco', t: 'Kriegskasse', d: 'Sofort +150 Kristalle.', f: () => { addCr(150); } },
  { id: 'int', tag: 'Wirtschaft', tc: 't-eco', t: 'Zinsen', d: 'Nach jeder Welle +8 % deiner Kristalle (max. 60).', f: (m) => { m.interest += 0.08; } },
  { id: 'bounty', tag: 'Wirtschaft', tc: 't-eco', t: 'Kopfgeld', d: '+1 Kristall pro Abschuss.', f: (m) => { m.bounty += 1; } },
  { id: 'mine', tag: 'Wirtschaft', tc: 't-eco', t: 'Tiefbohrung', d: 'Sammler liefern 50 % mehr.', f: (m) => { m.mine *= 1.5; } },
  { id: 'repair', tag: 'Basis', tc: 't-base', t: 'Notreparatur', d: 'Die Basis erhält 6 Leben zurück.', f: () => { G.lives += 6; G.maxLives = Math.max(G.maxLives, G.lives); } },
  { id: 'cd', tag: 'Kommandant', t: 'Kurzer Draht', d: 'Die Fähigkeit lädt 30 % schneller.', f: (m) => { m.cd *= 0.7; } },
  { id: 'frost', tag: 'Frost', tc: 't-speer', tw: 'frost', t: 'Permafrost', d: 'Frosttürme bremsen 15 % stärker.', f: (m) => { m.frostX += 0.15; } },
  { id: 'acid', tag: 'Säure', tc: 't-speer', tw: 'saeure', t: 'Konzentrat', d: 'Säurewerfer ätzen 1 Panzerung mehr weg.', f: (m) => { m.corr += 1; } },
  { id: 'mark', tag: 'Radar', tc: 't-speer', tw: 'radar', t: 'Zielerfassung', d: 'Vom Radar markierte Gegner nehmen 10 % mehr Schaden.', f: (m) => { m.mark += 0.1; } },
];

// ---------------------------------------------------------------- Level (Land 1: Wüste)
// Jedes Level hat eine feste Karte (S Portal, B Festung, r Felsen, c Kristallader, 1/2 Plateau-Stufe, . Sand),
// eine feste Zahl Wellen und erlaubte Gegner. off macht die Gegner zäher (Welle n zählt wie Welle n + off).
const LEVELS = [
  { name: 'Erster Kontakt', waves: 8, off: 0, cr: 250, pool: ['spaeher', 'schwarm'], seed: 101, text: 'Die ersten Späher erkunden die Wüste. Bau deine ersten Türme.',
    map: ['....S....', '.........', '..r......', '.........', '......r..', '.c.......', '.........', '...r.....', '.......c.', '.........', '..1......', '.r....r..', '.........', '.........', '....B....'] },
  { name: 'Felsengasse', waves: 9, off: 0, cr: 260, pool: ['spaeher', 'schwarm', 'panzer'], intro: 'panzer', seed: 202, text: 'Neu: <b>Panzer</b>. Sie halten viel aus und kosten 2 Leben.',
    map: ['....S....', '.........', '.rr...rr.', '.........', '....r....', 'c........', '..r...r..', '.........', '....r...c', '.r.....r.', '....1....', '..r...r..', '.........', '.........', '....B....'] },
  { name: 'Hochebene', waves: 9, off: 1, cr: 280, pool: ['spaeher', 'schwarm', 'panzer', 'jaeger'], intro: 'jaeger', seed: 303, text: 'Neu: <b>Jäger</b>. Sie fliegen direkt zur Festung. Kanonen treffen sie nicht.',
    map: ['..S......', '.........', '...11....', '.........', '.r.....r.', '.....1...', 'c....1...', '.........', '..r...r..', '.......c.', '.11......', '.........', '....r....', '.........', '......B..'] },
  { name: 'Sandsturm', waves: 10, off: 2, cr: 300, pool: ['spaeher', 'schwarm', 'panzer', 'jaeger', 'raser'], intro: 'raser', seed: 404, text: 'Neu: <b>Raser</b>, sehr schnell. Neuer Turm: <b>Frostturm</b>, er bremst alle Ufos in seiner Nähe.',
    map: ['.......S.', '.........', 'rrrr.....', '.........', '.c...rrrr', '.........', '.rrr.....', '.........', '.....rrr.', 'c........', '..1......', '....r..r.', '.........', '.........', '..B......'] },
  { name: 'Das Mutterschiff', waves: 10, off: 2, cr: 320, pool: ['spaeher', 'schwarm', 'panzer', 'jaeger', 'raser'], boss: 'mutter', seed: 505, text: 'In der letzten Welle kommt ein <b>Mutterschiff</b>. Es hält enorm viel aus und kostet 6 Leben.',
    map: ['....S....', '.........', '.1.....1.', '.........', '...r.r...', '.c.....c.', '.........', 'r...1...r', '.........', '...r.r...', '.........', '.1.....1.', '.........', '.........', '....B....'] },
  { name: 'Stahlfeld', waves: 11, off: 3, cr: 340, pool: ['spaeher', 'schwarm', 'panzer', 'jaeger', 'raser', 'koloss'], intro: 'koloss', seed: 606, text: 'Neu: <b>Koloss</b> mit dicker Panzerung. Neuer Turm: <b>Säurewerfer</b>, er ätzt die Panzerung weg.',
    map: ['.S.......', '.........', '...r.....', '.r...r...', '.....r.c.', '..1......', '.........', 'r..r...r.', '....1....', '.c.......', '.....r...', '..r....r.', '.........', '.........', '.......B.'] },
  { name: 'Zwei Täler', waves: 12, off: 4, cr: 360, pool: ['spaeher', 'schwarm', 'panzer', 'jaeger', 'raser', 'koloss', 'mutter'], seed: 707, text: 'Alle bisherigen Gegner, mehr und zäher. Alle 5 Wellen ein Mutterschiff.',
    map: ['....S....', '.........', '.r..r..r.', '.r.....r.', '.r..c..r.', '.........', '...111...', '.........', '.r.....r.', '.r..r..r.', '.c.....c.', '.........', '..r...r..', '.........', '....B....'] },
  { name: 'Schattenschlucht', waves: 13, off: 3, cr: 420, pool: ['spaeher', 'schwarm', 'panzer', 'jaeger', 'raser', 'koloss', 'schatten', 'mutter'], intro: 'schatten', seed: 808, text: 'Neu: <b>Schatten</b>, getarnt. Türme sehen sie nur in der Nähe eines Radarturms. Neuer Turm: <b>Radarturm</b>.',
    map: ['......S..', '.........', '..rr.....', '.......r.', '.c.r.....', '.....1...', 'r........', '...r...r.', '.....c...', '.1.......', '....r....', '.r....r..', '.........', '.........', '...B.....'] },
  { name: 'Glutkessel', waves: 14, off: 3, cr: 450, pool: ['spaeher', 'schwarm', 'panzer', 'jaeger', 'raser', 'koloss', 'schatten', 'mutter'], seed: 909, text: 'Die letzte Prüfung vor dem Endgegner.',
    map: ['..S......', '.........', '....rr...', '.r.......', '...1...c.', '.....r...', '.c.r.....', '.......r.', '..r..1...', '.........', '.r...r...', '....c..r.', '..1......', '.........', '.....B...'] },
  { name: 'Letzte Bastion', waves: 15, off: 5, cr: 480, pool: ['spaeher', 'schwarm', 'panzer', 'jaeger', 'raser', 'koloss', 'schatten', 'mutter'], boss: 'endboss', seed: 1010, text: 'Das <b>Schlachtschiff</b> greift an. Erreicht es die Festung, ist alles verloren. Unterwegs setzt es Raser ab.',
    map: ['....S....', '.........', '.r.r.r.r.', '.........', '.c..1..c.', '.........', 'r.r...r.r', '.........', '...1.1...', '.........', '.r.....r.', '.c.....c.', '..r...r..', '.........', '....B....'] },
];
// Sterne: Leicht 1, Normal 2, Schwer 3. Für manche Level braucht man genug Sterne (mit allem auf Normal reicht es immer).
const STARS = { leicht: 1, normal: 2, schwer: 3 };
const GATE = { 6: 7, 10: 15 };
const prog = () => { const p = store.get('prog', {}); return Array.from({ length: LEVELS.length }, (_, k) => p.wueste?.[k] || 0); };
const starSum = () => prog().reduce((a, b) => a + b, 0);
const lvOpen = (n) => n === 1 || (prog()[n - 2] > 0 && starSum() >= (GATE[n] || 0));
const lvReach = (n) => n === 1 || prog()[n - 2] > 0; // Vorgänger geschafft (dann fehlen höchstens Sterne)
function setStars(n, st) { const p = store.get('prog', {}); const a = prog(); const old = a[n - 1]; a[n - 1] = Math.max(old, st); p.wueste = a; store.set('prog', p); return a[n - 1] > old; }

// Wellen eines Levels: wenige feste Regeln, damit man sie leicht anpassen kann
function levelWave(L, n) {
  const e = n + L.off, has = (t) => L.pool.includes(t), last = n === L.waves, g = [];
  if (L.intro && n === 2) { // Vorstellung des neuen Gegners
    const c = { panzer: 3, jaeger: 4, raser: 8, koloss: 2, schatten: 4 }[L.intro];
    return [{ t: 'spaeher', c: 5 + Math.round(e * 0.4), gap: 0.8 }, { t: L.intro, c, gap: L.intro === 'raser' ? 0.45 : 1.6, at: 3 }];
  }
  g.push({ t: 'spaeher', c: Math.round(6 + e * 0.55), gap: Math.max(0.38, 0.95 - e * 0.025) });
  if (has('schwarm') && n % 2 === 0) g.push({ t: 'schwarm', c: 6 + Math.round(e * 0.8), gap: 0.35, at: 3 });
  if (has('panzer') && n >= 3) g.push({ t: 'panzer', c: Math.max(1, Math.floor((e - 1) / 2.5)), gap: Math.max(1, 2.2 - e * 0.05), at: 4 });
  if (has('jaeger') && n >= 3 && n % 3 !== 1) g.push({ t: 'jaeger', c: 2 + Math.floor(e / 3), gap: 1, at: 6 });
  if (has('raser') && n >= 3 && n % 2 === 1) g.push({ t: 'raser', c: 4 + Math.round(e * 0.5), gap: 0.42, at: 5 });
  if (has('koloss') && n >= 3 && n % 2 === 0) g.push({ t: 'koloss', c: Math.max(1, Math.floor(e / 6)), gap: 3, at: 7 });
  if (has('schatten') && n >= 3 && n % 3 !== 0) g.push({ t: 'schatten', c: 2 + Math.floor(e / 3), gap: 1.1, at: 4 });
  if (has('mutter') && n % 5 === 0 && !(last && L.boss)) g.push({ t: 'mutter', c: 1, gap: 6, at: 9 });
  if (last && L.boss) g.push({ t: L.boss, c: 1, gap: 1, at: 10 });
  return g;
}
const LV = () => (G.level ? LEVELS[G.level - 1] : null);
const effWave = (n = G.wave) => n + (G.level ? LV().off : 0);

function makeWave(n) {
  if (G.tut && n === 1) return [{ t: 'spaeher', c: 4, gap: 1.6 }]; // kurze Übungswelle
  if (G.level) return levelWave(LV(), n);
  if (n === 1) return [{ t: 'spaeher', c: 8, gap: 1.1 }];
  if (n === 2) return [{ t: 'spaeher', c: 10, gap: 0.9 }, { t: 'schwarm', c: 6, gap: 0.45, at: 6 }];
  if (n === 3) return [{ t: 'schwarm', c: 16, gap: 0.4 }, { t: 'spaeher', c: 6, gap: 0.8, at: 4 }];
  if (n === 4) return [{ t: 'spaeher', c: 9, gap: 0.8 }, { t: 'panzer', c: 3, gap: 2.2, at: 3 }];
  if (n === 5) return [{ t: 'spaeher', c: 8, gap: 0.7 }, { t: 'mutter', c: 1, gap: 1, at: 5 }];
  if (n === 6) return [{ t: 'jaeger', c: 6, gap: 1.2 }, { t: 'spaeher', c: 10, gap: 0.6, at: 2 }];
  const g = [{ t: 'spaeher', c: Math.round(8 + n * 0.6), gap: Math.max(0.35, 0.8 - n * 0.02) }];
  if (n % 2 === 1) g.push({ t: 'schwarm', c: 10 + n, gap: 0.3, at: 3 });
  const pz = Math.floor((n - 2) / 2); if (pz > 0) g.push({ t: 'panzer', c: pz, gap: Math.max(0.9, 2.2 - n * 0.06), at: 5 });
  if (n % 3 !== 1) g.push({ t: 'jaeger', c: 3 + Math.floor(n / 3), gap: 0.9, at: 7 });
  if (n % 5 === 0) g.push({ t: 'mutter', c: 1 + Math.floor(n / 12), gap: 6, at: 9 });
  return g;
}
const hpMul = (n) => 1 + 0.22 * (n - 1) + 0.017 * (n - 1) ** 2;
const DIFF = { leicht: { name: 'Leicht', hp: 0.72, cr: 80 }, normal: { name: 'Normal', hp: 1, cr: 0 }, schwer: { name: 'Schwer', hp: 1.3, cr: -40 } };

// ---------------------------------------------------------------- Renderer & Szene
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
const SKY = new THREE.Color('#eed3a6');
scene.background = SKY.clone();
scene.fog = new THREE.Fog(SKY, 26, 60);
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 220);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.12;
controls.screenSpacePanning = false;
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.minPolarAngle = 0.25; controls.maxPolarAngle = 1.12;
controls.rotateSpeed = 0.6; controls.panSpeed = 1.1;

const hemi = new THREE.HemisphereLight('#fff1dc', '#a87b52', 1.15);
const sun = new THREE.DirectionalLight('#ffe0b5', 2.1);
sun.position.set(-8, 15, 7);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 2, far: 45 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025;
scene.add(hemi, sun, sun.target);

const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.45, 0.92);
const tiltH = new ShaderPass(HorizontalTiltShiftShader), tiltV = new ShaderPass(VerticalTiltShiftShader);
tiltH.uniforms.r.value = 0.55; tiltV.uniforms.r.value = 0.55;
composer.addPass(new RenderPass(scene, camera));
composer.addPass(bloom); composer.addPass(tiltH); composer.addPass(tiltV);
composer.addPass(new OutputPass());

const QUAL = {
  hoch: { dpr: 2, shadow: 2048, post: true, tilt: true },
  mittel: { dpr: 1.5, shadow: 1024, post: true, tilt: false },
  niedrig: { dpr: 1, shadow: 1024, post: false, tilt: false },
};
const coarse = matchMedia('(pointer:coarse)').matches;
let quality = store.get('q', coarse ? 'mittel' : 'hoch');
if (!QUAL[quality]) quality = 'mittel';
function applyQuality() {
  const q = QUAL[quality];
  renderer.setPixelRatio(Math.min(q.dpr, window.devicePixelRatio || 1));
  if (sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  tiltH.enabled = tiltV.enabled = q.tilt;
  resize();
}
function render() { if (QUAL[quality].post) composer.render(); else renderer.render(scene, camera); }

// ---------------------------------------------------------------- Partikel & Effekte
const SPRITE = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.8)'); gr.addColorStop(0.65, 'rgba(255,255,255,.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const PS = [];
class PSystem {
  constructor(max, additive) {
    this.max = max; this.next = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.sz = new Float32Array(max); this.al = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.ttl = new Float32Array(max).fill(1);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max); this.a0 = new Float32Array(max); this.gr = new Float32Array(max); this.dr = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    const A = (arr, n) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', A(this.pos, 3)); geo.setAttribute('color', A(this.col, 3)); geo.setAttribute('size', A(this.sz, 1)); geo.setAttribute('alpha', A(this.al, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: SPRITE }, uScale: { value: 600 } },
      vertexShader: 'attribute float size;attribute float alpha;attribute vec3 color;varying vec3 vC;varying float vA;uniform float uScale;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=size*uScale/max(.1,-mv.z);vC=color;vA=alpha;}',
      fragmentShader: 'uniform sampler2D map;varying vec3 vC;varying float vA;void main(){vec4 t=texture2D(map,gl_PointCoord);gl_FragColor=vec4(vC*t.rgb,t.a*vA);if(gl_FragColor.a<.005)discard;}',
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = additive ? 3 : 2;
    scene.add(this.points); PS.push(this);
  }
  emit(x, y, z, vx, vy, vz, r, g, b, s0, s1, ttl, grav = 0, drag = 0, a0 = 1) {
    const i = this.next; this.next = (i + 1) % this.max; const k = i * 3;
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z; this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz;
    this.col[k] = r; this.col[k + 1] = g; this.col[k + 2] = b; this.s0[i] = s0; this.s1[i] = s1; this.life[i] = ttl; this.ttl[i] = ttl;
    this.gr[i] = grav; this.dr[i] = drag; this.a0[i] = a0;
  }
  update(dt) {
    const { pos, vel, life, ttl, sz, al } = this;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) { if (sz[i] !== 0) { sz[i] = 0; al[i] = 0; } continue; }
      life[i] -= dt; const t = 1 - Math.max(0, life[i]) / ttl[i]; const k = i * 3; const dmp = 1 / (1 + this.dr[i] * dt);
      vel[k] *= dmp; vel[k + 1] = vel[k + 1] * dmp - this.gr[i] * dt; vel[k + 2] *= dmp;
      pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
      if (pos[k + 1] < 0.21 && this.gr[i] > 0) { pos[k + 1] = 0.21; vel[k + 1] *= -0.3; }
      sz[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      al[i] = this.a0[i] * (1 - t) * Math.min(1, t * 12);
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.color.needsUpdate = a.size.needsUpdate = a.alpha.needsUpdate = true;
  }
}
const GLOW = new PSystem(2200, true);
const SMOKE = new PSystem(900, false);

const debrisGeo = new THREE.BoxGeometry(0.075, 0.075, 0.075);
const DEB = { max: 220, n: 0, im: null, p: [], v: [], r: [], life: [] };
DEB.im = new THREE.InstancedMesh(debrisGeo, new THREE.MeshStandardMaterial({ roughness: 0.6 }), DEB.max);
DEB.im.castShadow = true; DEB.im.frustumCulled = false; scene.add(DEB.im);
for (let i = 0; i < DEB.max; i++) { DEB.p.push(new THREE.Vector3()); DEB.v.push(new THREE.Vector3()); DEB.r.push(new THREE.Vector3()); DEB.life.push(0); DEB.im.setColorAt(i, new THREE.Color(1, 1, 1)); }
function debris(p, n, cols) {
  for (let k = 0; k < n; k++) {
    const i = DEB.n; DEB.n = (i + 1) % DEB.max;
    DEB.p[i].copy(p); DEB.v[i].set(rnd(-2, 2), rnd(1.5, 4), rnd(-2, 2)); DEB.r[i].set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); DEB.life[i] = rnd(0.9, 1.6);
    DEB.im.setColorAt(i, new THREE.Color(cols[(Math.random() * cols.length) | 0]));
  }
  DEB.im.instanceColor.needsUpdate = true;
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _c = new THREE.Color();
const YAX = new THREE.Vector3(0, 1, 0);
function updateDebris(dt) {
  for (let i = 0; i < DEB.max; i++) {
    if (DEB.life[i] <= 0) { _m4.makeScale(0, 0, 0); DEB.im.setMatrixAt(i, _m4); continue; }
    DEB.life[i] -= dt; const p = DEB.p[i], v = DEB.v[i];
    v.y -= 9 * dt; p.addScaledVector(v, dt);
    if (p.y < 0.24) { p.y = 0.24; v.y *= -0.35; v.x *= 0.6; v.z *= 0.6; }
    DEB.r[i].addScalar(dt * 4);
    _q.setFromEuler(_e.set(DEB.r[i].x, DEB.r[i].y, DEB.r[i].z));
    const s = Math.min(1, DEB.life[i] * 2); _s.set(s, s, s);
    _m4.compose(p, _q, _s); DEB.im.setMatrixAt(i, _m4);
  }
  DEB.im.instanceMatrix.needsUpdate = true;
}

const RINGS = [];
const ringGeo = new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2);
function ring(p, r0, r1, ttl, color, y = 0.25) {
  let o = RINGS.find((r) => r.life <= 0);
  if (!o) { if (RINGS.length > 24) return; const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.renderOrder = 4; scene.add(m); o = { m, life: 0 }; RINGS.push(o); }
  o.m.position.set(p.x, y, p.z); o.m.material.color.set(color).multiplyScalar(2); o.r0 = r0; o.r1 = r1; o.life = o.ttl = ttl; o.m.visible = true;
}
function updateRings(dt) {
  for (const o of RINGS) {
    if (o.life <= 0) { o.m.visible = false; continue; }
    o.life -= dt; const t = 1 - o.life / o.ttl; const r = o.r0 + (o.r1 - o.r0) * (1 - (1 - t) ** 3);
    o.m.scale.set(r, 1, r); o.m.material.opacity = (1 - t) * 0.9;
  }
}
const TEMP = [];
const boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 1.2, 2.3), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
const boltCore = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.8, 2.3), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
function bolt(a, b) {
  const pts = []; const n = 7; const d = _v.subVectors(b, a); const len = d.length();
  const side = _v2.set(-d.z, 0, d.x).normalize();
  for (let k = 0; k <= n; k++) {
    const p = a.clone().lerp(b, k / n);
    if (k > 0 && k < n) { p.addScaledVector(side, rnd(-0.2, 0.2) * Math.min(1, len / 2)); p.y += rnd(-0.15, 0.15); }
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1);
  for (const [r, m] of [[0.035, boltMat], [0.013, boltCore]]) {
    const g = new THREE.TubeGeometry(curve, 24, r, 4, false); const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 5; scene.add(mesh);
    TEMP.push({ m: mesh, life: 0.14, geo: g });
  }
}
const tracerGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
const tracerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.8, 1.2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
function tracer(a, b) {
  const m = new THREE.Mesh(tracerGeo, tracerMat); m.position.copy(a); m.lookAt(b); m.scale.set(0.03, 0.03, a.distanceTo(b)); scene.add(m);
  TEMP.push({ m, life: 0.05 });
}
const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.6, 1.4), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
function updateTemp(dt) {
  for (let k = TEMP.length - 1; k >= 0; k--) {
    const o = TEMP[k]; o.life -= dt;
    if (o.update) o.update(o, dt);
    if (o.life <= 0) { scene.remove(o.m); if (o.geo) o.geo.dispose(); if (o.disposeMat) o.m.material.dispose(); TEMP.splice(k, 1); }
  }
}
let shakeAmt = 0; const shakeOff = new THREE.Vector3();
const shake = (a) => { shakeAmt = Math.min(0.6, shakeAmt + a); };

function sparks(p, n, r, g, b, spd = 2, size = 0.14, ttl = 0.4) {
  for (let k = 0; k < n; k++) GLOW.emit(p.x, p.y, p.z, rnd(-1, 1) * spd, rnd(-0.3, 1.2) * spd, rnd(-1, 1) * spd, r, g, b, size, 0.02, ttl * rnd(0.6, 1.2), 3, 2);
}
function boom(p, s = 1, big = false) {
  GLOW.emit(p.x, p.y, p.z, 0, 0, 0, 5, 3.4, 1.8, 1.3 * s, 2.4 * s, 0.2, 0, 0);
  for (let k = 0; k < 16 * s; k++) {
    const a = rnd(0, Math.PI * 2), u = rnd(0.3, 1), sp = rnd(1.5, 3.5) * s;
    GLOW.emit(p.x, p.y, p.z, Math.cos(a) * sp * u, rnd(0.5, 3) * s, Math.sin(a) * sp * u, 4.2, rnd(1.6, 2.6), 0.6, rnd(0.18, 0.32) * s, 0.04, rnd(0.3, 0.6), 4, 1.5);
  }
  for (let k = 0; k < 7 * s; k++) SMOKE.emit(p.x + rnd(-0.2, 0.2), p.y, p.z + rnd(-0.2, 0.2), rnd(-0.6, 0.6), rnd(0.4, 1.1), rnd(-0.6, 0.6), 0.32, 0.27, 0.24, 0.35 * s, 1.3 * s, rnd(0.9, 1.6), -0.25, 1.6, 0.6);
  debris(p, Math.round(5 * s), ['#5a5f73', '#3d4152', '#d63a55', '#e9e3ef']);
  ring(p, 0.2, 1.5 * s, 0.4, '#ffb36b');
  shake(big ? 0.35 : 0.06 * s);
  sfx('boom');
}
function dust(p, n = 14, s = 1) {
  for (let k = 0; k < n; k++) { const a = rnd(0, 6.28); SMOKE.emit(p.x + Math.cos(a) * 0.4, p.y + 0.05, p.z + Math.sin(a) * 0.4, Math.cos(a) * rnd(0.6, 1.4), rnd(0.2, 0.8), Math.sin(a) * rnd(0.6, 1.4), 0.86, 0.72, 0.5, 0.3 * s, 0.9 * s, rnd(0.6, 1.1), 0, 2.4, 0.7); }
}

// Schwebende Texte (DOM)
const FT = [];
function floatText(p, txt, cls = '') {
  const el = document.createElement('div'); el.className = 'ft ' + cls; el.textContent = txt; $('#fx').append(el);
  FT.push({ el, p: p.clone(), life: 1.2, max: 1.2 });
  if (FT.length > 40) { const o = FT.shift(); o.el.remove(); }
}
function updateFloat(dt) {
  for (let k = FT.length - 1; k >= 0; k--) {
    const o = FT[k]; o.life -= dt; if (o.life <= 0) { o.el.remove(); FT.splice(k, 1); continue; }
    const t = 1 - o.life / o.max; _p.copy(o.p); _p.y += 0.6 + t * 0.9; _p.project(camera);
    const x = (_p.x * 0.5 + 0.5) * innerWidth, y = (-_p.y * 0.5 + 0.5) * innerHeight;
    o.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${0.8 + Math.min(1, t * 6) * 0.25})`;
    o.el.style.opacity = String(Math.min(1, o.life * 2.5));
  }
}
let toastT = 0;
function toast(t, dur = 1.8) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); toastT = dur; }

// ---------------------------------------------------------------- Ton (WebAudio-Synthese)
const SND = { ctx: null, out: null, noise: null, on: store.get('snd', true), vol: store.get('sndVol', 1), last: {} };
// Einstellungen: Musik (Lieder folgen noch), Vibration nur auf Geräten, die es können (Android; iPhone-Web-Apps nicht)
const SET = { musOn: store.get('musOn', true), musVol: store.get('musVol', 0.7), vib: store.get('vib', true) };
const canVib = coarse && typeof navigator.vibrate === 'function';
function vib(p) { if (canVib && SET.vib) try { navigator.vibrate(p); } catch { /* egal */ } }
function initAudio() {
  if (SND.ctx) { if (SND.ctx.state === 'suspended') SND.ctx.resume().catch(() => {}); if (!MUS.cur) musSync(); return; }
  try {
    const C = window.AudioContext || window.webkitAudioContext; SND.ctx = new C();
    SND.out = SND.ctx.createGain(); SND.out.gain.value = 0.3 * SND.vol;
    const comp = SND.ctx.createDynamicsCompressor(); SND.out.connect(comp); comp.connect(SND.ctx.destination);
    const b = SND.ctx.createBuffer(1, SND.ctx.sampleRate, SND.ctx.sampleRate); const d = b.getChannelData(0);
    for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
    SND.noise = b;
  } catch { SND.ctx = null; }
  musSync();
}
function tone(type, f0, f1, dur, vol, delay = 0) {
  const c = SND.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(SND.out); o.start(t); o.stop(t + dur + 0.02);
}
function noiz(dur, vol, type, f0, f1, delay = 0) {
  const c = SND.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = SND.noise; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(SND.out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function sfx(k) {
  if (!SND.ctx || !SND.on || SND.ctx.state !== 'running') return;
  const now = performance.now(); const gap = { gat: 75, shot: 70, zap: 90, boom: 70, coin: 60, cannon: 90, chill: 150, acid: 90, splat: 90 }[k] || 30;
  if (now - (SND.last[k] || 0) < gap) return; SND.last[k] = now;
  try {
    switch (k) {
      case 'shot': tone('triangle', 700, 180, 0.09, 0.12); noiz(0.05, 0.08, 'highpass', 3000, 1500); break;
      case 'cannon': tone('sine', 120, 40, 0.28, 0.35); noiz(0.18, 0.2, 'lowpass', 900, 150); break;
      case 'gat': noiz(0.035, 0.12, 'bandpass', 2400, 1800); tone('square', 180, 120, 0.03, 0.03); break;
      case 'zap': tone('sawtooth', rnd(900, 1300), 200, 0.13, 0.07); noiz(0.1, 0.07, 'highpass', 4000, 2000); break;
      case 'boom': noiz(0.45, 0.28, 'lowpass', 1400, 90); tone('sine', 70, 35, 0.35, 0.25); break;
      case 'build': tone('square', 320, 330, 0.06, 0.07); tone('square', 480, 490, 0.08, 0.07, 0.07); noiz(0.15, 0.08, 'lowpass', 600, 200); break;
      case 'up': [520, 660, 880].forEach((f, i) => tone('triangle', f, f * 1.01, 0.1, 0.1, i * 0.07)); break;
      case 'sell': tone('triangle', 660, 330, 0.18, 0.1); break;
      case 'ui': tone('sine', 660, 700, 0.05, 0.08); break;
      case 'coin': tone('sine', 1250, 1250, 0.05, 0.07); tone('sine', 1660, 1660, 0.08, 0.07, 0.05); break;
      case 'hurt': tone('square', 220, 110, 0.35, 0.12); tone('square', 230, 115, 0.35, 0.08, 0.02); break;
      case 'horn': tone('sawtooth', 196, 200, 0.5, 0.07); tone('sawtooth', 294, 298, 0.5, 0.05); tone('sawtooth', 392, 396, 0.7, 0.05, 0.45); break;
      case 'raise': noiz(0.5, 0.2, 'lowpass', 300, 120); tone('sine', 60, 90, 0.45, 0.15); break;
      case 'deny': tone('square', 180, 160, 0.12, 0.06); break;
      case 'orbital': tone('sawtooth', 200, 2000, 0.8, 0.05); break;
      case 'frost': noiz(0.8, 0.15, 'highpass', 6000, 1500); tone('sine', 1800, 600, 0.6, 0.05); break;
      case 'chill': tone('sine', 1500, 650, 0.2, 0.05); noiz(0.18, 0.05, 'highpass', 5000, 2500); break;
      case 'acid': tone('sine', 380, 220, 0.12, 0.08); break;
      case 'splat': noiz(0.16, 0.12, 'bandpass', 900, 300); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f, 0.25, 0.12, i * 0.12)); break;
    }
  } catch { /* Ton ist optional */ }
}

// ---------------------------------------------------------------- Musik (Krigus eigene Lieder im Ordner music/)
// Pro Stimmung eine Liste. Fehlt eine Liste, laufen die Menü-Lieder weiter. Läuft über WebAudio,
// weil das iPhone die Lautstärke normaler Audio-Elemente nicht ändern lässt.
const MUSIC = { menu: ['music/menu-1.mp3'], build: [], wave: [] };
const MUS = { want: 'menu', list: null, order: [], k: 0, cur: null, gain: null };
const musLevel = () => (SET.musOn ? SET.musVol * 0.8 : 0);
const musList = (m) => (MUSIC[m] && MUSIC[m].length ? MUSIC[m] : MUSIC.menu);
function musMood(m) { MUS.want = m; musSync(); }
function musFade(t, to, sec) { const g = t.g.gain, now = SND.ctx.currentTime; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(to, now + sec); }
function musStop(sec = 1.2) {
  const t = MUS.cur; MUS.cur = null; if (!t) return;
  musFade(t, 0, sec); setTimeout(() => { t.el.pause(); t.el.removeAttribute('src'); t.el.load(); t.node.disconnect(); t.g.disconnect(); }, sec * 1000 + 100);
}
function musNext() {
  const L = MUS.list; if (!L || !L.length) return;
  if (MUS.k >= MUS.order.length) { MUS.order = L.map((_, i) => i).sort(() => Math.random() - 0.5); MUS.k = 0; }
  const el = new Audio(L[MUS.order[MUS.k++]]); el.preload = 'auto';
  const t = { el, node: SND.ctx.createMediaElementSource(el), g: SND.ctx.createGain() };
  t.g.gain.value = 0; t.node.connect(t.g); t.g.connect(MUS.gain);
  el.addEventListener('ended', () => { if (MUS.cur === t) { MUS.cur = null; t.node.disconnect(); t.g.disconnect(); musNext(); } });
  el.play().then(() => musFade(t, 1, 1.5)).catch(() => { if (MUS.cur === t) MUS.cur = null; });
  MUS.cur = t;
}
// Spielt, was gerade gewünscht ist. Erst nach dem ersten Antippen möglich (Regel der Handys).
function musSync() {
  if (!SND.ctx || SND.ctx.state === 'closed') return;
  if (!MUS.gain) { MUS.gain = SND.ctx.createGain(); MUS.gain.connect(SND.ctx.destination); }
  MUS.gain.gain.setTargetAtTime(musLevel(), SND.ctx.currentTime, 0.1);
  const L = musList(MUS.want), on = SET.musOn && L.length > 0 && !document.hidden;
  if (!on) { if (MUS.cur) MUS.cur.el.pause(); return; }
  if (L !== MUS.list) { musStop(); MUS.list = L; MUS.order = []; MUS.k = 0; }
  if (!MUS.cur) musNext(); else if (MUS.cur.el.paused) MUS.cur.el.play().catch(() => {});
}
document.addEventListener('visibilitychange', musSync);
// Ton und Musik dürfen erst nach einer Berührung starten: beim ersten Tippen irgendwo einschalten
for (const ev of ['pointerup', 'keydown']) window.addEventListener(ev, () => initAudio(), { capture: true, passive: true });

// ---------------------------------------------------------------- Modelle laden
THREE.Cache.enabled = true;
const MODELS = ['tile', 'tile-straight', 'tile-corner-round', 'tile-end-round', 'tile-spawn-end', 'tile-rock', 'tile-crystal',
  'detail-rocks', 'detail-rocks-large', 'detail-tree', 'detail-tree-large', 'detail-crystal', 'detail-crystal-large', 'detail-dirt', 'detail-dirt-large',
  'tower-square-bottom-a', 'tower-square-middle-a', 'tower-square-top-a', 'tower-square-bottom-b', 'tower-square-middle-b', 'tower-square-top-b', 'tower-square-bottom-c', 'tower-square-middle-c', 'tower-square-top-c',
  'tower-round-bottom-a', 'tower-round-middle-a', 'tower-round-top-a', 'tower-round-bottom-b', 'tower-round-middle-b', 'tower-round-top-b', 'tower-round-bottom-c', 'tower-round-middle-c', 'tower-round-top-c',
  'tower-round-roof-a', 'tower-round-crystals',
  'weapon-ballista', 'weapon-cannon', 'weapon-turret', 'weapon-ammo-arrow', 'weapon-ammo-cannonball',
  'enemy-ufo-a', 'enemy-ufo-b', 'enemy-ufo-c', 'enemy-ufo-d', 'enemy-ufo-a-weapon', 'enemy-ufo-beam', 'selection-a', 'selection-b'];
const TPL = {}; const THUMB = {}; let MAT;
const texL = new THREE.TextureLoader();
function tex(n) { return new Promise((res, rej) => texL.load('models/Textures/' + n, (t) => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }, undefined, rej)); }
function matFor(n) {
  if (n.startsWith('tile') || n.startsWith('detail-dirt')) return MAT.desert;
  if (n.startsWith('tower') || n.startsWith('weapon') || n.startsWith('wood')) return MAT.tower;
  if (n.startsWith('enemy')) return MAT.enemy;
  return MAT.decor;
}
function prep(name, gltf) {
  const root = gltf.scene; root.updateMatrixWorld(true);
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    parts.push(g);
  });
  let geo = parts[0];
  if (parts.length > 1) geo = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p))) || parts[0];
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  TPL[name] = { geo, mat: matFor(name), box: geo.boundingBox, h: geo.boundingBox.max.y };
}
function mesh(name, mat) { const m = new THREE.Mesh(TPL[name].geo, mat || TPL[name].mat); m.castShadow = true; m.receiveShadow = true; return m; }

async function loadAll() {
  const EV = ['gelb', 'stahl', 'violett', 'boss'], TV = ['frost', 'saeure', 'radar'];
  const [desert, tower, enemy, base, ...vars] = await Promise.all(['desert.png', 'tower.png', 'enemy.png', 'colormap.png', ...EV.map((k) => `enemy-${k}.png`), ...TV.map((k) => `tower-${k}.png`)].map(tex));
  const mk = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0, ...o });
  const tm = (t) => mk(t, { roughness: 0.62, metalness: 0.12 }), em = (t) => mk(t, { roughness: 0.4, metalness: 0.25 });
  MAT = { desert: mk(desert), tower: tm(tower), enemy: em(enemy), decor: mk(base), ev: {}, tv: {} };
  EV.forEach((k, j) => { MAT.ev[k] = em(vars[j]); }); TV.forEach((k, j) => { MAT.tv[k] = tm(vars[EV.length + j]); });
  const loader = new GLTFLoader(); let done = 0;
  await Promise.all(MODELS.map((n) => loader.loadAsync('models/' + n + '.glb').then((g) => {
    prep(n, g); done++; $('#ldBar').style.width = (done / MODELS.length * 100).toFixed(0) + '%';
  })));
}

// ---------------------------------------------------------------- Umgebung (Dünen, Felswände)
function buildFloor() {
  const g = new THREE.PlaneGeometry(170, 170, 170, 170); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), z = p.getZ(k);
    const d = Math.hypot(Math.max(0, Math.abs(x) - (W / 2 + 4)), Math.max(0, Math.abs(z) - (H / 2 + 4)));
    const f = THREE.MathUtils.smoothstep(d, 0, 12);
    const y = f * (Math.sin(x * 0.3 + Math.sin(z * 0.2) * 2.2) * 0.8 + Math.sin(z * 0.25 + x * 0.11) * 0.7 + 0.7 + Math.sin(x * 0.9 + z * 0.7) * 0.12);
    p.setY(k, y - 0.005);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#e7c793', roughness: 1 }));
  m.receiveShadow = true; scene.add(m);
}
const INST = {};
function instLayer(name, cap) {
  const im = new THREE.InstancedMesh(TPL[name].geo, TPL[name].mat, cap);
  im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.setColorAt(0, new THREE.Color(1, 1, 1)); im.count = 0; scene.add(im); INST[name] = { im, n: 0 };
}
function put(name, x, y, z, rot = 0, sy = 1, sxz = 1, tint = 1) {
  const L = INST[name]; if (L.n >= L.im.instanceMatrix.count) return;
  _p.set(x, y, z); _q.setFromAxisAngle(YAX, rot); _s.set(sxz, sy, sxz); _m4.compose(_p, _q, _s);
  L.im.setMatrixAt(L.n, _m4); _c.setRGB(tint, tint * 0.99, tint * 0.97); L.im.setColorAt(L.n, _c); L.n++;
}

// ---------------------------------------------------------------- Spielzustand
let cells = [];
const G = {};
function freshState(cmd, diff = 'normal') {
  const m = { dmg: { speer: 1, kanone: 1, gatling: 1, tesla: 1 }, dmgAll: 1, range: 1, rate: 1, gatRate: 1, splash: 1, chain: 0, pierce: 0, pRange: 0.3, pDmg: 0, interest: 0, bounty: 0, mine: 1, cd: 1, upMul: 1, teslaSlow: false, plateauCost: 10, frostX: 0, corr: 0, mark: 0.1 };
  if (cmd === 'vega') m.dmg.speer *= 1.2;
  if (cmd === 'brix') m.upMul = 0.8;
  if (cmd === 'nox') m.chain += 1;
  return {
    state: 'build', cmd, diff, mods: m, crystals: 250 + DIFF[diff].cr, lives: 20, maxLives: 20, charges: 5, wave: 0, speed: G.speed || 1, paused: false,
    enemies: [], towers: [], shots: [], queue: [], waveT: 0, waveTotal: 0, kills: 0, sel: -1, arming: false,
    tut: false, level: 0, maxWave: 20, abilityCd: 0, overload: 0, frost: 0, dist: null, place: null, maxLv: 0, road: new Map(), roadList: [], rim: [], decor: [], usedCards: new Set(), endless: false, anims: [], seed: 0,
  };
}

// Wegfindung: Abstandsfeld zur Basis (BFS) – alle Bodengegner folgen dem gleichen Feld
const walkable = (i) => { const c = cells[i]; return (c.type === 'g' || c.type === 's' || c.type === 'b') && !c.tower; };
function bfs(block = -1) {
  const d = new Int32Array(N).fill(INF), q = new Int32Array(N); let h = 0, t = 0; d[BASE] = 0; q[t++] = BASE;
  while (h < t) {
    const i = q[h++], x = ix(i), z = iz(i);
    for (const [dx, dz] of DIRS) {
      const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const j = nz * W + nx; if (d[j] !== INF || j === block || !walkable(j)) continue;
      d[j] = d[i] + 1; q[t++] = j;
    }
  }
  return d;
}
function flowNext(i, dir, dist = G.dist) {
  const x = ix(i), z = iz(i); let best = -1, bs = 1e9;
  for (let k = 0; k < 4; k++) {
    const [dx, dz] = DIRS[k]; const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
    const j = nz * W + nx, dj = dist[j]; if (dj >= INF) continue;
    const s = dj * 10 + (dir && dx === dir[0] && dz === dir[1] ? 0 : 1 + k * 0.1);
    if (s < bs) { bs = s; best = j; }
  }
  return best;
}
// Route der Bodengegner vom Portal zur Festung für ein Abstandsfeld
function routeList(dist) {
  const list = [SPAWN]; let cur = SPAWN, dir = [0, 1], guard = 0;
  while (cur !== BASE && guard++ < N) { const nx = flowNext(cur, dir, dist); if (nx < 0) break; dir = [ix(nx) - ix(cur), iz(nx) - iz(cur)]; list.push(nx); cur = nx; }
  return list;
}
function computeRoad() {
  const list = routeList(G.dist);
  const road = new Map();
  for (let k = 1; k < list.length - 1; k++) { const i = list[k], p = list[k - 1], n = list[k + 1]; road.set(i, { a: [ix(p) - ix(i), iz(p) - iz(i)], b: [ix(n) - ix(i), iz(n) - iz(i)] }); }
  G.roadList = list; G.road = road;
}
function canBlock(i) {
  if (i === SPAWN || i === BASE) return false;
  for (const e of G.enemies) if (e.alive && !e.air && (e.i === i || e.to === i)) return false;
  const d = bfs(i); if (d[SPAWN] >= INF) return false;
  for (const e of G.enemies) if (e.alive && !e.air && e.to >= 0 && d[e.to] >= INF) return false;
  return true;
}
function terrainChanged(flashRoad = true) {
  const old = new Set(G.roadList);
  G.dist = bfs(); computeRoad(); rebuildTerrain(); rebuildPicks(); updateMaxLv(); terrainVer++;
  if (flashRoad) for (const i of G.roadList) if (!old.has(i)) for (let k = 0; k < 3; k++) GLOW.emit(wx(i) + rnd(-0.3, 0.3), GY + 0.05, wz(i) + rnd(-0.3, 0.3), 0, rnd(0.3, 0.8), 0, 0.6, 1.4, 2.6, 0.22, 0.05, rnd(0.5, 0.9));
}

// Sichtlinie: Ein Plateau, das höher ist als der Standplatz des Turms, verdeckt alles dahinter.
// Gilt nur für Bodenziele; Flieger sind über allen Plateaus und immer sichtbar.
function updateMaxLv() { let m = 0; for (const c of cells) if (c.type === 'p' && c.lv > m) m = c.lv; G.maxLv = m; }
const cellLv = (i) => (cells[i].type === 'p' ? cells[i].lv : 0);
function losClear(i, tx, tz, lv = cellLv(i)) {
  if (lv >= G.maxLv) return true;
  const ox = wx(i), oz = wz(i), dx = tx - ox, dz = tz - oz, L = Math.hypot(dx, dz), n = Math.ceil(L / 0.08);
  for (let k = 1; k <= n; k++) {
    const cx = Math.round(ox + dx * k / n + (W - 1) / 2), cz = Math.round(oz + dz * k / n + (H - 1) / 2);
    if (cx < 0 || cz < 0 || cx >= W || cz >= H) continue;
    const j = cz * W + cx; if (j === i) continue;
    if (cellLv(j) > lv) return false;
  }
  return true;
}

// Karte erzeugen (jeder Einsatz etwas anders)
function genMap(seed) {
  const R = mulberry32(seed);
  cells = Array.from({ length: N }, () => ({ type: 'g', tower: null, tint: 0.94 + R() * 0.1, rot: ((R() * 4) | 0) * Math.PI / 2, h: 1, lv: 0, paid: 0 }));
  cells[SPAWN].type = 's'; cells[BASE].type = 'b';
  const prot = (i) => { const x = ix(i), z = iz(i); return (z <= 1 || z >= H - 2) && Math.abs(x - CXI) <= 1; };
  const tryPlace = (i, type) => {
    if (prot(i) || cells[i].type !== 'g') return false;
    cells[i].type = type; if (bfs()[SPAWN] >= INF) { cells[i].type = 'g'; return false; }
    if (type === 'p') { cells[i].h = PSC; cells[i].lv = 1; } return true;
  };
  let n = 0; for (let t = 0; t < 400 && n < 12; t++) if (tryPlace((R() * N) | 0, 'r')) n++;
  n = 0; for (let t = 0; t < 400 && n < 4; t++) { const x = R() < 0.5 ? 1 + ((R() * 3) | 0) : W - 2 - ((R() * 3) | 0); const z = 3 + ((R() * (H - 6)) | 0); if (tryPlace(z * W + x, 'c')) n++; }
  for (let k = 0; k < 2; k++) {
    let x = 1 + ((R() * (W - 2)) | 0), z = 3 + ((R() * (H - 6)) | 0); const m = 2 + ((R() * 2) | 0);
    for (let j = 0; j < m; j++) { tryPlace(z * W + x, 'p'); if (R() < 0.5) x += R() < 0.5 ? 1 : -1; else z += R() < 0.5 ? 1 : -1; x = Math.max(0, Math.min(W - 1, x)); z = Math.max(2, Math.min(H - 3, z)); }
  }
  // Felswände rund ums Spielfeld
  G.rim = []; G.decor = [];
  for (let z = -4; z < H + 4; z++) for (let x = -4; x < W + 4; x++) {
    if (x >= 0 && x < W && z >= 0 && z < H) continue;
    const ring = Math.max(x < 0 ? -x : x >= W ? x - W + 1 : 0, z < 0 ? -z : z >= H ? z - H + 1 : 0);
    const gate = (z < 0 && Math.abs(x - ix(SPAWN)) <= 1) || (z >= H && Math.abs(x - ix(BASE)) <= 1);
    if (gate && ring <= 2) continue;
    const flat = ring === 1 && R() < 0.45;
    const base = [0, 1.6, 4.5, 7.5, 10][ring] || 10;
    const sy = flat ? 1 : Math.max(1, base + R() * (ring === 1 ? 2 : 4));
    G.rim.push({ x: x - (W - 1) / 2, z: z - (H - 1) / 2, sy, t: 0.88 + R() * 0.12, rot: ((R() * 4) | 0) * Math.PI / 2 });
    if (R() < 0.22) {
      const pick = ['detail-rocks', 'detail-rocks-large', 'detail-tree', 'detail-crystal', 'detail-dirt', 'detail-tree-large', 'detail-crystal-large'][(R() * 7) | 0];
      G.decor.push({ n: pick, x: x - (W - 1) / 2 + (R() - 0.5) * 0.4, y: sy * GY, z: z - (H - 1) / 2 + (R() - 0.5) * 0.4, rot: R() * 6.28, s: 0.8 + R() * 0.5 });
    }
  }
  for (let k = 0; k < 70; k++) {
    const a = R() * 6.28, r = 12 + R() * 22; const pick = ['detail-rocks-large', 'detail-rocks', 'detail-crystal-large', 'detail-tree-large', 'detail-dirt-large'][(R() * 5) | 0];
    G.decor.push({ n: pick, x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r * 1.2, rot: R() * 6.28, s: 1 + R() * 1.6, floor: true });
  }
}

const rotV = (v, a) => [Math.round(v[0] * Math.cos(a) + v[1] * Math.sin(a)), Math.round(-v[0] * Math.sin(a) + v[1] * Math.cos(a))];
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
function roadPiece(a, b) {
  if (a[0] === -b[0] && a[1] === -b[1]) return ['tile-straight', a[0] === 0 ? 0 : Math.PI / 2];
  for (let k = 0; k < 4; k++) { const ang = k * Math.PI / 2, s = rotV([0, 1], ang), e = rotV([1, 0], ang); if ((same(s, a) && same(e, b)) || (same(s, b) && same(e, a))) return ['tile-corner-round', ang]; }
  return ['tile', 0];
}
// Plateau als Säule aus Stufen: jede Stufe ein eigener Block, damit man die Höhe ablesen kann
function putColumn(x, z, rot, h, tint) {
  const top = GY * h; let base = 0;
  for (let k = 1; k <= MAXLV && base < top - 1e-4; k++) {
    const y1 = Math.min(top, HL[k]);
    put('tile', x, base, z, rot, (y1 - base) / GY, 1, tint * [0, 0.97, 1.02, 1.07][k]);
    base = y1;
  }
}
function rebuildTerrain() {
  for (const k in INST) INST[k].n = 0;
  for (let i = 0; i < N; i++) {
    const c = cells[i], x = wx(i), z = wz(i);
    if (c.type === 'p' || c.h > 1.001) putColumn(x, z, c.rot, c.h, c.tint);
    else if (c.type === 'r') put('tile-rock', x, 0, z, c.rot, 1, 1, c.tint);
    else if (c.type === 'c') put('tile-crystal', x, 0, z, c.rot, 1, 1, c.tint);
    else if (i === SPAWN) { const n = G.roadList[1] ?? SPAWN + W; put('tile-spawn-end', x, 0, z, Math.atan2(ix(n) - ix(i), iz(n) - iz(i)), 1, 1, 1); }
    else if (i === BASE) { const p = G.roadList[G.roadList.length - 2] ?? BASE - W; put('tile-end-round', x, 0, z, Math.atan2(ix(p) - ix(i), iz(p) - iz(i)), 1, 1, 1); }
    else if (G.road.has(i)) { const r = G.road.get(i); const [n, a] = roadPiece(r.a, r.b); put(n, x, 0, z, a, 1, 1, 1); }
    else put('tile', x, 0, z, c.rot, 1, 1, c.tint);
  }
  for (const r of G.rim) put('tile', r.x, 0, r.z, r.rot, r.sy, 1, r.t);
  for (const d of G.decor) put(d.n, d.x, d.y, d.z, d.rot, d.s, d.s, 1);
  for (const k in INST) { const L = INST[k]; L.im.count = L.n; L.im.instanceMatrix.needsUpdate = true; if (L.im.instanceColor) L.im.instanceColor.needsUpdate = true; }
}
const topY = (i) => (cells[i].type === 'p' ? HL[cells[i].lv] : GY);

// Unsichtbare Klick-Boxen pro Feld
const PICK = []; const pickMat = new THREE.MeshBasicMaterial({ visible: false }); const pickGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
function rebuildPicks() {
  if (!PICK.length) for (let i = 0; i < N; i++) { const m = new THREE.Mesh(pickGeo, pickMat); m.userData.i = i; m.position.set(wx(i), 0, wz(i)); scene.add(m); PICK.push(m); }
  for (let i = 0; i < N; i++) { const c = cells[i]; PICK[i].scale.y = Math.max(GY, GY * c.h) + (c.tower ? 1.3 : 0) + (i === BASE ? 1.5 : 0); }
}

// Spawn-Portal und Festung
let portal, fortress, flag;
const portalMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.5, 1.4), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
function buildLandmarks() {
  if (!portal) {
    portal = mesh('enemy-ufo-beam', portalMat); portal.castShadow = false; portal.scale.set(0.75, 1.7, 0.75); scene.add(portal);
    const fm = MAT.tower.clone(); fm.emissive = new THREE.Color(1, 0.15, 0.1); fm.emissiveIntensity = 0;
    fortress = new THREE.Group(); let y = 0;
    for (const p of ['tower-round-bottom-b', 'tower-round-middle-b', 'tower-round-top-b', 'tower-round-roof-a']) { const m = mesh(p, fm); m.position.y = y; fortress.add(m); y += TPL[p].h - 0.03; }
    fortress.scale.setScalar(1.02); fortress.userData.mat = fm; scene.add(fortress);
    for (const s of [-1, 1]) { const g = new THREE.Group(); let yy = 0; for (const p of ['tower-square-bottom-c', 'tower-square-top-c']) { const m = mesh(p); m.position.y = yy; g.add(m); yy += TPL[p].h - 0.03; } g.scale.setScalar(0.72); g.position.set(s * 1.25, GY, 0.85); fortress.add(g); g.position.y = 0; }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1), new THREE.MeshStandardMaterial({ color: '#d9d4cc' })); pole.position.set(0, y + 0.35, 0); pole.castShadow = true; fortress.add(pole);
    const fg = new THREE.PlaneGeometry(0.55, 0.32, 8, 1).translate(0.275, 0, 0);
    flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: '#3d8fe6', side: THREE.DoubleSide, roughness: 0.7 })); flag.position.set(0.02, y + 0.72, 0); flag.castShadow = true; fortress.add(flag);
    flag.userData.base = fg.attributes.position.array.slice();
  }
  portal.position.set(wx(SPAWN), GY, wz(SPAWN));
  fortress.position.set(wx(BASE), GY, wz(BASE));
}

// ---------------------------------------------------------------- Türme
const towerMat = (type) => (TOWERS[type].tex ? MAT.tv[TOWERS[type].tex] : MAT.tower);
const ORB_COL = { tesla: [1.6, 2.8, 4], sammler: [2.6, 1.4, 3.6], frost: [2.4, 3.2, 3.8] };
function towerModel(type, level, mat) {
  const d = TOWERS[type], g = new THREE.Group(); let y = 0; mat = mat || towerMat(type);
  for (const p of d.pieces.slice(0, level)) { const m = mesh(p, mat); m.position.y = y; g.add(m); y += TPL[p].h - 0.03; }
  const head = new THREE.Group(); head.position.y = y; g.add(head);
  const w = mesh(d.weapon, mat); w.scale.setScalar(d.ws); head.add(w);
  let orb = null, dish = null;
  if (ORB_COL[type]) {
    orb = new THREE.Mesh(new THREE.SphereGeometry(type === 'sammler' ? 0.1 : 0.13, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(...ORB_COL[type]) }));
    orb.position.y = TPL[d.weapon].h * d.ws + 0.12; head.add(orb);
  }
  if (type === 'radar') {
    dish = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 8, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.4, 0.8) }));
    dish.position.y = TPL[d.weapon].h * d.ws + 0.16; dish.rotation.x = Math.PI / 2 - 0.5; head.add(dish);
  }
  return { g, head, w, orb, dish, top: y };
}
function buildTowerVisual(t) {
  if (t.g) scene.remove(t.g);
  const m = towerModel(t.type, t.level, t.mat);
  Object.assign(t, m); t.g.scale.setScalar(TS); t.g.position.set(wx(t.i), topY(t.i), wz(t.i)); t.head.rotation.y = t.yaw; t.pop = 0.4; scene.add(t.g);
}
function tStats(t) {
  const d = TOWERS[t.type], L = t.level, m = G.mods, lv = cellLv(t.i), onP = lv > 0;
  return {
    range: d.range * (1 + 0.1 * (L - 1)) * m.range * (onP ? 1 + m.pRange + LV_RANGE * (lv - 1) : 1),
    dmg: d.dmg * (1 + 0.65 * (L - 1)) * m.dmgAll * (m.dmg[t.type] || 1) * (onP ? 1 + m.pDmg : 1),
    rate: d.rate * (1 + 0.12 * (L - 1)) * m.rate * (t.type === 'gatling' ? m.gatRate : 1) * (G.overload > 0 ? 2 : 1),
    splash: d.splash ? d.splash * m.splash * (1 + 0.1 * (L - 1)) : 0,
    chain: d.chain ? d.chain + (L - 1) + m.chain : 0, air: d.air, ground: d.ground,
    slow: d.slow ? Math.min(0.75, d.slow + 0.05 * (L - 1) + m.frostX) : 0,
    corrode: d.corrode ? d.corrode + (L - 1) + m.corr : 0,
  };
}
const upCost = (t) => Math.round(TOWERS[t.type].cost * [0, 0.9, 1.5][t.level] * G.mods.upMul);
const sammlerYield = (t) => Math.round(TOWERS.sammler.yield * (1 + 0.6 * (t.level - 1)) * G.mods.mine);
// Ziel: der Gegner in Reichweite, der der Festung am nächsten ist und den der Turm sehen kann
const _cand = [];
function findTarget(t, s) {
  const r2 = s.range * s.range; _cand.length = 0;
  for (const e of G.enemies) {
    if (!e.alive || e.spawnT > 0) continue; if (e.air ? !s.air : !s.ground) continue;
    if (e.stealth && !(e.revealT > 0)) continue; // getarnt: nur in der Nähe eines Radarturms sichtbar
    const dx = e.pos.x - t.g.position.x, dz = e.pos.z - t.g.position.z; if (dx * dx + dz * dz > r2) continue;
    _cand.push(e);
  }
  if (!_cand.length) return null;
  _cand.sort((a, b) => a.prog - b.prog);
  for (const e of _cand) if (e.air || losClear(t.i, e.pos.x, e.pos.z)) return e;
  return null;
}
function muzzle(t, out) { return t.head.localToWorld(out.set(0, 0.32 * TOWERS[t.type].ws, 0.32 * TOWERS[t.type].ws)); }
function fire(t, e, s) {
  t.recoil = 1; t.shots = (t.shots || 0) + 1;
  const mz = muzzle(t, new THREE.Vector3());
  if (t.type === 'speer') {
    const m = mesh('weapon-ammo-arrow'); m.castShadow = false; m.scale.setScalar(0.75); m.position.copy(mz); scene.add(m);
    G.shots.push({ k: 'arrow', m, pos: mz.clone(), tgt: e, last: e.pos.clone(), spd: 13, dmg: s.dmg, src: t });
    sfx('shot');
  } else if (t.type === 'kanone') {
    const T = THREE.MathUtils.clamp(mz.distanceTo(e.pos) / 5, 0.35, 0.8);
    const to = e.pos.clone().addScaledVector(e.vel, T); to.y = GY + 0.05;
    const m = mesh('weapon-ammo-cannonball'); m.scale.setScalar(0.8); m.position.copy(mz); scene.add(m);
    G.shots.push({ k: 'ball', m, from: mz, to, t: 0, T, dmg: s.dmg, splash: s.splash, src: t });
    for (let k = 0; k < 6; k++) SMOKE.emit(mz.x, mz.y, mz.z, rnd(-0.4, 0.4), rnd(0.2, 0.7), rnd(-0.4, 0.4), 0.8, 0.78, 0.74, 0.16, 0.55, rnd(0.5, 0.8), -0.1, 2, 0.7);
    GLOW.emit(mz.x, mz.y, mz.z, 0, 0, 0, 5, 3, 1.2, 0.5, 0.15, 0.1); sfx('cannon'); shake(0.02);
  } else if (t.type === 'saeure') {
    const T = THREE.MathUtils.clamp(mz.distanceTo(e.pos) / 4.5, 0.35, 0.8);
    const to = e.pos.clone().addScaledVector(e.vel, T); to.y = GY + 0.05;
    const m = new THREE.Mesh(acidGeo, acidMat); m.position.copy(mz); scene.add(m);
    G.shots.push({ k: 'ball', acid: true, m, from: mz, to, t: 0, T, dmg: s.dmg, splash: s.splash, corrode: s.corrode, src: t });
    GLOW.emit(mz.x, mz.y, mz.z, 0, 0, 0, 1, 3, 0.8, 0.35, 0.1, 0.12); sfx('acid');
  } else if (t.type === 'gatling') {
    const hp = e.pos.clone(); hp.y += 0.1; hp.x += rnd(-0.08, 0.08); hp.z += rnd(-0.08, 0.08);
    tracer(mz, hp); GLOW.emit(mz.x, mz.y, mz.z, 0, 0, 0, 5, 3.6, 1.6, 0.28, 0.1, 0.05);
    if (Math.random() < 0.5) sparks(hp, 2, 4, 2.6, 1, 1.5, 0.08, 0.25);
    hurt(e, s.dmg, t); sfx('gat');
  } else if (t.type === 'tesla') {
    const top = t.head.localToWorld(new THREE.Vector3(0, TPL[TOWERS.tesla.weapon].h * TOWERS.tesla.ws + 0.12, 0));
    const hit = [e]; let cur = e;
    for (let k = 1; k < s.chain; k++) {
      let nb = null, nd = 1.7 * 1.7;
      for (const o of G.enemies) { if (!o.alive || hit.includes(o) || o.spawnT > 0 || (o.stealth && !(o.revealT > 0))) continue; const d2 = o.pos.distanceToSquared(cur.pos); if (d2 < nd) { nd = d2; nb = o; } }
      if (!nb) break; hit.push(nb); cur = nb;
    }
    let a = top, dmg = s.dmg;
    for (const o of hit) {
      const b = o.pos.clone(); b.y += 0.08; bolt(a, b); sparks(b, 5, 1.4, 2.6, 4, 1.6, 0.12, 0.3);
      if (G.mods.teslaSlow) slowDown(o, 0.65, 1.5);
      hurt(o, dmg, t); dmg *= 0.85; a = b;
    }
    sfx('zap');
  }
}

const acidGeo = new THREE.SphereGeometry(0.09, 12, 8), acidMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 2.6, 0.5) });
// Verlangsamen: Der stärkste Effekt zählt, die Dauer wird verlängert
function slowDown(e, f, dur) { e.slowF = e.slowT > 0 ? Math.min(e.slowF, f) : f; e.slowT = Math.max(e.slowT, dur); }
// Frostturm: Kältepuls auf alle Ufos in Reichweite (Bodenziele nur bei freier Sicht)
function frostPulse(t, s) {
  const r2 = s.range * s.range, p = t.g.position; let n = 0;
  for (const e of G.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const dx = e.pos.x - p.x, dz = e.pos.z - p.z; if (dx * dx + dz * dz > r2) continue;
    if (!e.air && !losClear(t.i, e.pos.x, e.pos.z)) continue;
    slowDown(e, 1 - s.slow, TOWERS.frost.slowT); hurt(e, s.dmg, t); sparks(e.pos, 3, 2, 3, 3.6, 1, 0.1, 0.35); n++;
  }
  if (!n) return false;
  t.recoil = 1; ring(p, 0.3, s.range, 0.55, '#bfe8ff', topY(t.i) + 0.08); sfx('chill');
  return true;
}
// Radarturm: enttarnt und markiert Gegner in Reichweite
function radarScan(t, s) {
  const r2 = s.range * s.range, p = t.g.position;
  for (const e of G.enemies) { if (!e.alive) continue; const dx = e.pos.x - p.x, dz = e.pos.z - p.z; if (dx * dx + dz * dz <= r2) e.revealT = 0.3; }
}

// ---------------------------------------------------------------- Gegner
const hpBg = new THREE.MeshBasicMaterial({ color: '#1b1f2a', depthTest: false, transparent: true, opacity: 0.85 });
const hpFg = [new THREE.MeshBasicMaterial({ color: '#6be08f', depthTest: false }), new THREE.MeshBasicMaterial({ color: '#ffc552', depthTest: false }), new THREE.MeshBasicMaterial({ color: '#ff5f70', depthTest: false })];
const barGeo = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
// Panzerungsanzeige: Schild-Symbol und blaugraue Leiste über der Lebensleiste, schrumpft durch Säure, verschwindet wenn die Panzerung weg ist
const shieldGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, 0.1); s.lineTo(0.08, 0.072); s.lineTo(0.076, -0.01); s.quadraticCurveTo(0.064, -0.068, 0, -0.1); s.quadraticCurveTo(-0.064, -0.068, -0.076, -0.01); s.lineTo(-0.08, 0.072); s.closePath(); return new THREE.ShapeGeometry(s); })();
const armFg = new THREE.MeshBasicMaterial({ color: '#9ec4f2', depthTest: false }), armIco = new THREE.MeshBasicMaterial({ color: '#d6e6fa', depthTest: false });
const enemyMat = (type) => (ENEMIES[type].tex ? MAT.ev[ENEMIES[type].tex] : MAT.enemy);
function spawnEnemy(type, from = null) {
  const d = ENEMIES[type], mul = hpMul(effWave());
  const mat = enemyMat(type).clone(); mat.emissive = new THREE.Color(1, 1, 1); mat.emissiveIntensity = 0;
  if (d.stealth) { mat.transparent = true; mat.opacity = 0.3; }
  const m = mesh(d.model, mat); m.scale.setScalar(d.scale);
  const grp = new THREE.Group(); grp.add(m);
  const bar = new THREE.Group(); const bw = Math.max(0.45, d.scale * 0.9);
  const bg = new THREE.Mesh(barGeo, hpBg); bg.scale.set(bw + 0.05, 0.1, 1); bg.position.x = -bw / 2 - 0.02; bg.renderOrder = 10;
  const fg = new THREE.Mesh(barGeo, hpFg[0]); fg.scale.set(bw, 0.06, 1); fg.position.set(-bw / 2, 0, 0.001); fg.renderOrder = 11;
  bar.add(bg, fg); bar.position.y = d.scale * 0.9 + 0.2; bar.visible = false; grp.add(bar);
  let arm = null, afg = null;
  if (d.armor) {
    arm = new THREE.Group(); arm.position.y = 0.088;
    const abg = new THREE.Mesh(barGeo, hpBg); abg.scale.set(bw + 0.05, 0.075, 1); abg.position.x = -bw / 2 - 0.02; abg.renderOrder = 10;
    afg = new THREE.Mesh(barGeo, armFg); afg.scale.set(bw, 0.04, 1); afg.position.set(-bw / 2, 0, 0.001); afg.renderOrder = 11;
    const out = new THREE.Mesh(shieldGeo, hpBg); out.scale.setScalar(1.35); out.position.set(-bw / 2 - 0.13, -0.04, 0.002); out.renderOrder = 11;
    const ico = new THREE.Mesh(shieldGeo, armIco); ico.position.set(-bw / 2 - 0.13, -0.04, 0.003); ico.renderOrder = 12;
    arm.add(abg, afg, out, ico); bar.add(arm);
  }
  const e = {
    type, d, hp: d.hp * mul * DIFF[G.diff].hp * (G.endless ? 1.1 : 1), maxHp: d.hp * mul, armor: d.armor || 0, air: !!d.air, grp, m, mat, bar, fg, bw, arm, afg,
    pos: new THREE.Vector3(wx(SPAWN), d.air ? 2.1 : GY + 0.32, wz(SPAWN)), vel: new THREE.Vector3(), i: SPAWN, to: -1, dir: [0, 1],
    alive: true, flash: 0, slowT: 0, slowF: 1, spawnT: 0.45, phase: rnd(0, 6), prog: 999, stealth: !!d.stealth, revealT: 0, corr: 0,
  };
  e.maxHp = e.hp;
  if (from) { e.pos.set(from.pos.x + rnd(-0.15, 0.15), GY + 0.32, from.pos.z + rnd(-0.15, 0.15)); e.i = from.i; e.to = from.to; e.dir = from.dir.slice(); e.prog = from.prog; }
  else if (!e.air) e.to = flowNext(SPAWN, e.dir);
  if (d.final) { toast('Das Schlachtschiff ist da!', 2.6); shake(0.3); vib([80, 40, 80]); }
  grp.position.copy(e.pos); grp.scale.setScalar(0.01); scene.add(grp); G.enemies.push(e);
  for (let k = 0; k < 10; k++) GLOW.emit(e.pos.x, GY + 0.3, e.pos.z, rnd(-1, 1), rnd(0.5, 2.5), rnd(-1, 1), 3, 0.6, 2, 0.18, 0.03, 0.5, 1, 1);
}
function hurt(e, dmg, src) {
  if (!e.alive) return;
  const arm = Math.max(0, e.armor - e.corr - G.mods.pierce);
  if (e.revealT > 0) dmg *= 1 + G.mods.mark; // vom Radar markiert
  e.hp -= Math.max(dmg * 0.25, dmg - arm); e.flash = 0.1;
  if (e.hp <= 0) kill(e, src);
}
function kill(e, src) {
  e.alive = false; G.kills++; if (src) src.kills = (src.kills || 0) + 1;
  const rw = e.d.reward + G.mods.bounty; addCr(rw, false);
  boom(e.pos, e.d.boss ? 2.2 : 0.65 + e.d.scale * 0.7, !!e.d.boss);
  floatText(e.pos, '+' + rw); sfx('coin'); if (e.d.boss) vib(80);
  if (e.d.final) { toast('Das Schlachtschiff ist zerstört!', 2.6); shake(0.5); for (let k = 0; k < 4; k++) setTimeout(() => boom(e.pos.clone().add(new THREE.Vector3(rnd(-0.8, 0.8), 0.3, rnd(-0.8, 0.8))), 1.6, true), 150 + k * 180); }
  scene.remove(e.grp); e.mat.dispose();
}
function leak(e) {
  e.alive = false; scene.remove(e.grp); e.mat.dispose();
  const lost = Math.min(G.lives, e.d.dmg); G.lives -= lost;
  const bp = new THREE.Vector3(wx(BASE), 0.8, wz(BASE)); boom(bp, 1.1); fortress.userData.hit = 0.6;
  floatText(bp, '−' + lost, 'red'); sfx('hurt'); vib(e.d.dmg > 1 ? 140 : 70); shake(0.25); bumpChip('#cHp', true);
  if (G.lives <= 0) gameOver();
}
const _bp = new THREE.Vector3();
function updateEnemy(e, dt) {
  if (e.spawnT > 0) { e.spawnT -= dt; e.grp.scale.setScalar(Math.max(0.01, 1 - Math.max(0, e.spawnT) / 0.45)); }
  const sp = e.d.speed * (e.slowT > 0 ? e.slowF : 1) * (G.frost > 0 ? 0.35 : 1);
  if (e.slowT > 0) e.slowT -= dt;
  if (e.revealT > 0) e.revealT -= dt;
  if (e.d.spawns && G.state === 'wave' && e.spawnT <= 0) { // Schlachtschiff setzt unterwegs Raser ab
    e.spT = (e.spT ?? e.d.spawns.every * 0.6) - dt;
    if (e.spT <= 0) { e.spT = e.d.spawns.every; for (let k = 0; k < e.d.spawns.c; k++) spawnEnemy(e.d.spawns.t, e); ring(e.pos, 0.2, 1.2, 0.5, '#ffcf4a'); }
  }
  _v2.copy(e.pos);
  if (e.air) {
    _bp.set(wx(BASE), 1.7, wz(BASE)); const d = _v.subVectors(_bp, e.pos); const L = d.length();
    if (L < 0.25) { leak(e); return; }
    e.pos.addScaledVector(d.normalize(), Math.min(L, sp * dt));
    e.prog = L;
  } else {
    let step = sp * dt, guard = 0;
    while (step > 0 && guard++ < 4) {
      if (e.to < 0) { e.to = flowNext(e.i, e.dir); if (e.to < 0) break; }
      _bp.set(wx(e.to), e.pos.y, wz(e.to)); const d = _v.subVectors(_bp, e.pos); const L = Math.hypot(d.x, d.z);
      if (L <= step) {
        e.pos.x = _bp.x; e.pos.z = _bp.z; step -= L; e.dir = [ix(e.to) - ix(e.i), iz(e.to) - iz(e.i)]; e.i = e.to;
        if (e.i === BASE) { leak(e); return; }
        e.to = flowNext(e.i, e.dir);
      } else { e.pos.x += d.x / L * step; e.pos.z += d.z / L * step; step = 0; }
    }
    e.prog = (e.to >= 0 ? G.dist[e.to] : 0) + (e.to >= 0 ? Math.hypot(wx(e.to) - e.pos.x, wz(e.to) - e.pos.z) : 0);
  }
  e.vel.subVectors(e.pos, _v2).divideScalar(Math.max(1e-4, dt));
  e.phase += dt;
  e.grp.position.set(e.pos.x, e.pos.y + Math.sin(e.phase * 3) * 0.05, e.pos.z);
  e.m.rotation.y += dt * (e.d.boss ? 0.6 : 1.8);
  e.grp.rotation.z = THREE.MathUtils.lerp(e.grp.rotation.z, -e.vel.x * 0.12, 0.2);
  e.grp.rotation.x = THREE.MathUtils.lerp(e.grp.rotation.x, e.vel.z * 0.12, 0.2);
  if (e.flash > 0) e.flash -= dt;
  const fz = G.frost > 0 || e.slowT > 0, ac = e.corr > 0 && !fz;
  e.mat.emissive.setRGB(e.flash > 0 ? 1 : fz ? 0.3 : ac ? 0.35 : 1, e.flash > 0 ? 1 : fz ? 0.7 : 1, e.flash > 0 ? 1 : fz ? 1 : 0.3);
  e.mat.emissiveIntensity = e.flash > 0 ? 0.9 : fz ? 0.35 : ac ? 0.3 : 0;
  if (e.stealth) e.mat.opacity = e.revealT > 0 ? 1 : 0.3;
  const r = e.hp / e.maxHp, al = e.armor ? Math.max(0, e.armor - e.corr) / e.armor : 0;
  e.bar.visible = r < 0.999 || al > 0; e.fg.scale.x = Math.max(0.001, r * e.bw); e.fg.material = hpFg[r > 0.6 ? 0 : r > 0.3 ? 1 : 2];
  if (e.arm) {
    e.arm.visible = al > 0; e.afg.scale.x = Math.max(0.001, al * e.bw);
    if (al <= 0 && !e.broke) { e.broke = true; sparks(e.pos.clone().setY(e.pos.y + 0.2), 12, 2.2, 2.4, 2.8, 1.8, 0.1, 0.45); ring(e.pos, 0.1, 0.7, 0.35, '#9ec4f2'); } // Panzerung zerstört
  }
  e.bar.quaternion.copy(e.grp.quaternion).invert().multiply(camera.quaternion);
  if (e.d.boss && Math.random() < dt * 20) SMOKE.emit(e.pos.x, e.pos.y, e.pos.z, rnd(-0.2, 0.2), 0.3, rnd(-0.2, 0.2), 0.35, 0.3, 0.33, 0.25, 0.7, 0.9, 0, 1, 0.4);
}

// ---------------------------------------------------------------- Geschosse
function updateShots(dt) {
  for (let k = G.shots.length - 1; k >= 0; k--) {
    const s = G.shots[k]; let done = false;
    if (s.k === 'arrow') {
      if (s.tgt.alive) s.last.copy(s.tgt.pos);
      const aim = _v.copy(s.last); aim.y += 0.05; const d = _v2.subVectors(aim, s.pos); const L = d.length();
      if (L < s.spd * dt + 0.05) { if (s.tgt.alive) { hurt(s.tgt, s.dmg, s.src); sparks(aim, 4, 3, 2.4, 1.2, 1.4, 0.08, 0.25); } done = true; }
      else { s.pos.addScaledVector(d, s.spd * dt / L); s.m.position.copy(s.pos); s.m.lookAt(aim); }
    } else if (s.k === 'ball') {
      s.t += dt; const t = Math.min(1, s.t / s.T);
      s.m.position.lerpVectors(s.from, s.to, t); s.m.position.y += 1.1 * 4 * t * (1 - t);
      if (Math.random() < 0.6) SMOKE.emit(s.m.position.x, s.m.position.y, s.m.position.z, 0, 0.1, 0, 0.75, 0.72, 0.68, 0.08, 0.3, 0.45, 0, 1, 0.5);
      if (t >= 1) {
        for (const e of G.enemies) {
          if (!e.alive || e.air) continue; const dd = Math.hypot(e.pos.x - s.to.x, e.pos.z - s.to.z); if (dd >= s.splash) continue;
          if (s.acid && e.armor) e.corr = Math.min(e.armor, (e.corr || 0) + s.corrode);
          hurt(e, s.dmg * (1 - 0.45 * dd / s.splash), s.src);
        }
        const p = s.to.clone(); p.y = GY + 0.1;
        if (s.acid) {
          for (let j = 0; j < 12; j++) { const a = rnd(0, 6.28); GLOW.emit(p.x, p.y, p.z, Math.cos(a) * 1.4, rnd(0.6, 1.8), Math.sin(a) * 1.4, 1, 3, 0.7, 0.16, 0.03, 0.45, 4, 1); }
          ring(p, 0.1, s.splash, 0.35, '#7dff6b'); sfx('splat'); scene.remove(s.m); G.shots.splice(k, 1); continue;
        }
        GLOW.emit(p.x, p.y + 0.1, p.z, 0, 0, 0, 5, 3.2, 1.4, 1.2 * s.splash, 1.8 * s.splash, 0.18);
        for (let j = 0; j < 10; j++) { const a = rnd(0, 6.28); GLOW.emit(p.x, p.y, p.z, Math.cos(a) * 2.2, rnd(1, 3), Math.sin(a) * 2.2, 4, 2, 0.6, 0.2, 0.03, 0.4, 5, 1); }
        dust(p, 10, s.splash); ring(p, 0.1, s.splash, 0.3, '#ffb36b'); shake(0.03); sfx('boom');
        done = true;
      }
    }
    if (done) { scene.remove(s.m); G.shots.splice(k, 1); }
  }
}

// ---------------------------------------------------------------- Kommandanten-Fähigkeiten
function orbital(i) {
  G.arming = false; $('#ability').classList.remove('arm');
  const p = new THREE.Vector3(wx(i), GY, wz(i)); G.abilityCd = CMDRS.vega.cd * G.mods.cd;
  ring(p, 1.9, 1.7, 0.9, '#ff5f70'); ring(p, 0.2, 1.8, 0.9, '#ff5f70'); sfx('orbital');
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 18, 20, 1, true).translate(0, 9, 0), beamMat.clone());
  beam.position.copy(p); beam.scale.set(0.05, 1, 0.05); scene.add(beam);
  TEMP.push({
    m: beam, life: 1.35, geo: beam.geometry, disposeMat: true, hit: false,
    update(o) {
      const t = 1.35 - o.life;
      if (t < 0.85) { o.m.scale.set(0.05 + t * 0.1, 1, 0.05 + t * 0.1); o.m.material.opacity = 0.35; }
      else {
        if (!o.hit) {
          o.hit = true; const dmg = 260 * (1 + 0.28 * Math.max(0, effWave() - 1));
          for (const e of G.enemies) { if (!e.alive) continue; const dd = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); if (dd < 1.9) hurt(e, dmg * (1 - 0.4 * dd / 1.9), null); }
          boom(p.clone().setY(0.4), 2.4, true); ring(p, 0.3, 3.2, 0.6, '#ffd27a'); dust(p, 30, 2);
        }
        const k = (t - 0.85) / 0.5; o.m.scale.set(1.2 * (1 - k) + 0.05, 1, 1.2 * (1 - k) + 0.05); o.m.material.opacity = 1 - k;
      }
    },
  });
}
function useAbility() {
  initAudio();
  if (G.state !== 'wave' && G.state !== 'build') return;
  if (TUT.on && G.state !== 'wave') { toast('Die Fähigkeit kannst du gleich in der Welle ausprobieren'); sfx('deny'); return; }
  if (G.abilityCd > 0) { toast('Fähigkeit lädt noch …'); sfx('deny'); return; }
  if (G.cmd === 'vega') { G.arming = !G.arming; $('#ability').classList.toggle('arm', G.arming); if (G.arming) { closeSheet(); toast('Tippe auf das Zielfeld'); } return; }
  if (G.cmd === 'brix') {
    G.overload = 8; toast('Überladung! Alle Türme feuern doppelt so schnell');
    for (const t of G.towers) { sparks(t.g.position.clone().setY(1), 12, 1.4, 2.6, 4, 2, 0.16, 0.5); ring(t.g.position, 0.2, 0.9, 0.5, '#4aa3ff'); }
    sfx('up');
  }
  if (G.cmd === 'nox') {
    G.frost = 6; toast('Frostwelle!'); sfx('frost');
    ring(new THREE.Vector3(0, 0, 0), 0.5, 11, 1.1, '#8fd8ff'); ring(new THREE.Vector3(0, 0, 0), 0.2, 8, 0.9, '#c8f0ff');
    const dmg = 30 * Math.sqrt(hpMul(Math.max(1, effWave())));
    for (const e of G.enemies) if (e.alive) { hurt(e, dmg, null); sparks(e.pos, 8, 1.6, 2.6, 3.4, 1.4, 0.14, 0.6); }
  }
  G.abilityCd = CMDRS[G.cmd].cd * G.mods.cd;
}

// ---------------------------------------------------------------- Wellen
function startWave() {
  initAudio();
  if (G.state !== 'build') return;
  saveGame(); // Spielstand: Bauphase direkt vor dieser Welle
  G.wave++; G.state = 'wave'; G.queue = []; musMood('wave');
  for (const t of G.towers) t.fresh = 0; // ab jetzt gilt wieder die normale Rückerstattung
  for (const g of makeWave(G.wave)) { let t = 0.4 + (g.at || 0); for (let k = 0; k < g.c; k++) { G.queue.push({ type: g.t, at: t }); t += g.gap; } }
  G.queue.sort((a, b) => a.at - b.at); G.waveT = 0; G.waveTotal = G.queue.length;
  const types = new Set(G.queue.map((q) => q.type));
  sfx('horn'); toast(types.has('endboss') ? `Welle ${G.wave}: Das Schlachtschiff kommt!` : types.has('mutter') ? `Welle ${G.wave}: Ein Mutterschiff naht!` : `Welle ${G.wave}`); closeSheet(); updateHud();
}
function waveDone() {
  G.state = 'build'; musMood('build');
  const bonus = 15 + effWave() * 3; addCr(bonus); floatText(new THREE.Vector3(wx(BASE), 1.6, wz(BASE)), `+${bonus} Wellenbonus`, 'gold');
  for (const t of G.towers) if (t.type === 'sammler') { const y = sammlerYield(t); addCr(y, false); floatText(t.g.position.clone().setY(1.4), '+' + y); sparks(t.g.position.clone().setY(1.2), 14, 2.6, 1.4, 3.6, 2, 0.16, 0.6); }
  if (G.mods.interest > 0) { const z = Math.min(60, Math.floor(G.crystals * G.mods.interest)); if (z > 0) { addCr(z, false); toast(`Zinsen: +${z} Kristalle`); } }
  G.charges += 2; sfx('coin');
  updateHud();
  if (G.wave >= G.maxWave && !G.endless && !G.tut) { victory(); return; }
  G.cardsDue = true; setTimeout(showCards, 650);
}

// ---------------------------------------------------------------- Bauen / Auswahl / Bottom-Sheet
const sheet = $('#sheet');
let selMarker, hoverMarker, rangeRing, rangeVis, rangeBlk, edgeVis, edgeBlk, ghost = null, ghostMat;
function initMarkers() {
  selMarker = mesh('selection-a'); selMarker.castShadow = false; selMarker.visible = false; scene.add(selMarker);
  hoverMarker = mesh('selection-b'); hoverMarker.castShadow = false; hoverMarker.visible = false; hoverMarker.material = MAT.decor.clone(); hoverMarker.material.transparent = true; hoverMarker.material.opacity = 0.55; scene.add(hoverMarker);
  rangeRing = new THREE.Group();
  rangeVis = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#4aa3ff', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }));
  rangeBlk = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#ff3b4e', transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }));
  // Rand: blau, wo Bodenziele getroffen werden; rot gestrichelt, wo nur Flieger getroffen werden; offen, wo gar nichts getroffen wird
  edgeVis = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.4, 2.6), transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  edgeBlk = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.45, 0.55), transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  rangeRing.add(rangeVis, rangeBlk, edgeVis, edgeBlk); rangeRing.visible = false; rangeRing.renderOrder = 3; scene.add(rangeRing);
  ghostMat = MAT.tower.clone(); ghostMat.transparent = true; ghostMat.opacity = 0.6; ghostMat.depthWrite = false; ghostMat.emissiveIntensity = 0.55;
}
function placeMarker(m, i) { m.visible = i >= 0; if (i >= 0) m.position.set(wx(i), topY(i) + 0.015, wz(i)); }

// Reichweite am Boden anzeigen: blau = trifft, rot = von höheren Plateaus verdeckt (gilt nur für Bodenziele)
function setPolys(m, arr) { m.geometry.dispose(); m.geometry = new THREE.BufferGeometry(); m.geometry.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); }
let rangeKey = '', rangeBlocked = false, terrainVer = 0;
function showRange(i, r, air, los = true) {
  const lv = cellLv(i), key = [i, r.toFixed(3), lv, G.maxLv, terrainVer, !!air, los].join('|');
  rangeRing.visible = true; rangeRing.position.set(wx(i), GY + 0.03, wz(i));
  if (key === rangeKey) return rangeBlocked;
  rangeKey = key;
  const A = 96, dr = 0.1, steps = Math.max(1, Math.ceil(r / dr)), ox = wx(i), oz = wz(i), need = los && lv < G.maxLv, vis = [], blk = [], eVis = [], eBlk = [], ri = r * 0.97;
  for (let a = 0; a < A; a++) {
    const a0 = a / A * Math.PI * 2, a1 = (a + 1) / A * Math.PI * 2, am = (a + 0.5) / A * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), cm = Math.cos(am), sm = Math.sin(am);
    const emit = (k0, k1, v) => { const r0 = k0 * dr, r1 = Math.min(r, k1 * dr); (v ? vis : blk).push(c0 * r0, 0, s0 * r0, c0 * r1, 0, s0 * r1, c1 * r1, 0, s1 * r1, c0 * r0, 0, s0 * r0, c1 * r1, 0, s1 * r1, c1 * r0, 0, s1 * r0); };
    let start = 0, cur = null;
    for (let k = 0; k < steps; k++) {
      const rr = Math.min(r, (k + 0.5) * dr), v = !need || losClear(i, ox + cm * rr, oz + sm * rr, lv);
      if (cur === null) cur = v; else if (v !== cur) { emit(start, k, cur); start = k; cur = v; }
    }
    emit(start, steps, cur);
    const e = cur ? eVis : air && a % 2 === 0 ? eBlk : null;
    if (e) e.push(c0 * ri, 0, s0 * ri, c0 * r, 0, s0 * r, c1 * r, 0, s1 * r, c0 * ri, 0, s0 * ri, c1 * r, 0, s1 * r, c1 * ri, 0, s1 * ri);
  }
  setPolys(rangeVis, vis); setPolys(rangeBlk, blk); setPolys(edgeVis, eVis); setPolys(edgeBlk, eBlk); rangeBlocked = blk.length > 0;
  return rangeBlocked;
}

// Rückerstattung: alles, was seit dem letzten Wellenstart investiert wurde, gibt es voll zurück, der Rest zu 70 %
const blockedText = (d) => d.air
  ? 'Rot im Kreis: Dort verdecken höhere Plateaus die Sicht auf Bodenziele. Flieger trifft der Turm auch dort.'
  : 'Rot im Kreis: Dort verdecken höhere Plateaus die Sicht, der Turm trifft dort nichts.';
const sellValue = (t) => Math.round((t.invested - (t.fresh || 0)) * 0.7 + (t.fresh || 0));

const cellName = (c, i) => i === SPAWN ? 'Portal' : i === BASE ? 'Festung' : { g: 'Sandfeld', p: 'Plateau', r: 'Felsen', c: 'Kristallader' }[c.type];
const lvMarks = (n, of) => `<span class="lv">${Array.from({ length: of }, (_, k) => `<i class="${k < n ? 'f' : ''}"></i>`).join('')}</span>`;
const raiseCost = (i) => G.mods.plateauCost * (cells[i].tower ? cellLv(i) + 1 : 1); // mit Turm: 10, 20, 30
const plateauBonus = (lv) => Math.round((G.mods.pRange + LV_RANGE * (lv - 1)) * 100);
const f1 = (v) => v.toFixed(1).replace('.', ',');
const ICON_UP = '<svg viewBox="0 0 24 24"><path d="M1 22 8 11l4 6 3-4 8 9z" opacity=".55"/><path d="M12 1l6 7h-4v6h-4V8H6z"/></svg>';
const ICON_DN = '<svg viewBox="0 0 24 24"><path d="M1 22 8 11l4 6 3-4 8 9z" opacity=".55"/><path d="M12 15l6-7h-4V2h-4v6H6z"/></svg>';
// Werte eines Turms für das Baumenü (je nach Turm andere Angaben)
function statItems(type, s) {
  if (type === 'sammler') return [[`+${s.yield}`, 'Kristalle pro Welle']];
  if (type === 'frost') return [[`${Math.round(s.slow * 100)} %`, 'langsamer'], [`${f1(1 / s.rate)} s`, 'Puls alle'], [f1(s.range), 'Reichweite']];
  if (type === 'radar') return [[f1(s.range), 'Reichweite'], [`+${Math.round(G.mods.mark * 100)} %`, 'Schaden auf Markierte']];
  if (type === 'saeure') return [[Math.round(s.dmg), 'Schaden'], [`−${s.corrode}`, 'Panzerung je Treffer'], [f1(s.range), 'Reichweite']];
  return [[Math.round(s.dmg), 'Schaden'], [f1(s.rate), 'Schüsse/s'], [f1(s.range), 'Reichweite']];
}
const statRow = (arr) => `<div class="st">${arr.map(([v, l]) => `<div><b>${v}</b> ${l}</div>`).join('')}</div>`;
const crTag = (v, cls = 'cr') => `<span class="${cls}">${SVG_CR}${v}</span>`;
// Das Baumenü: eine schmale Leiste über Fähigkeit und Wellenknopf. Nur neu zeichnen, wenn sich etwas ändert.
let sheetHtml = '';
function setSheet(title, sub, html) {
  const h = `<div class="sh"><h3>${title}</h3><small>${sub}</small><button class="x" data-act="close" aria-label="Schließen">×</button></div>${html}`;
  sheet.classList.add('open');
  if (h === sheetHtml) return;
  const old = sheet.querySelector('.tbar'), sl = old ? old.scrollLeft : 0;
  sheet.innerHTML = sheetHtml = h;
  const b = sheet.querySelector('.tbar'); if (!b) return;
  b.scrollLeft = sl; const on = b.querySelector('.on');
  if (on && (on.offsetLeft < b.scrollLeft || on.offsetLeft + on.offsetWidth > b.scrollLeft + b.clientWidth)) b.scrollLeft = on.offsetLeft - 8;
  barMore(b);
}
const barMore = (b) => b.classList.toggle('more', b.scrollWidth - b.scrollLeft - b.clientWidth > 4);
sheet.addEventListener('scroll', (e) => { if (e.target.classList && e.target.classList.contains('tbar')) barMore(e.target); }, true);
function itemBtn(act, img, name, cost, o = {}) {
  return `<button class="it${o.on ? ' on' : ''}${o.poor ? ' poor' : ''}" data-act="${act}"${o.dis ? ' disabled' : ''}>${img ? `<img src="${img}" alt="">` : `<span class="ic">${o.icon}</span>`}<span class="n">${name}</span>${cost !== null ? crTag(cost, 'c') : `<span class="c sub">${o.sub || ''}</span>`}</button>`;
}
// Leiste mit allen Türmen (seitlich wischbar) und den Plateau-Knöpfen für Feld i; sel = gewählter Turm
function barHtml(i, sel) {
  const c = cells[i], lv = cellLv(i), cost = G.mods.plateauCost, poor = (k) => G.crystals < TOWERS[k].cost;
  let h = '<div class="tbar">';
  if (sel === 'sammler' || (!sel && c.type === 'c')) h += itemBtn('build:sammler', THUMB.sammler, 'Sammler', TOWERS.sammler.cost, { on: sel === 'sammler', poor: poor('sammler') });
  else {
    // Plateau-Knöpfe stehen immer vorne (links), danach die Türme
    if (!c.tower && c.type === 'g' && i !== SPAWN && i !== BASE) h += itemBtn('raise', null, 'Plateau', cost, { icon: ICON_UP, dis: !canBlock(i) || G.charges <= 0, poor: G.crystals < cost });
    if (!c.tower && c.type === 'p') {
      if (lv < MAXLV) h += itemBtn('raise', null, 'Erhöhen', cost, { icon: ICON_UP, dis: G.charges <= 0, poor: G.crystals < cost });
      h += c.paid > 0 ? itemBtn('lower', null, 'Absenken', `+${cost}`, { icon: ICON_DN }) : itemBtn('lower', null, 'Absenken', null, { icon: ICON_DN, sub: '1 Ladung', dis: G.charges <= 0 });
    }
    for (const k of COMBAT) if (towerOk(k)) h += itemBtn('build:' + k, THUMB[k], TOWERS[k].short || TOWERS[k].name, TOWERS[k].cost, { on: sel === k, poor: poor(k) });
  }
  return h + '</div>';
}
function fieldHead(i) {
  const c = cells[i], lv = cellLv(i);
  if (c.type === 'p') return [`Plateau${lvMarks(lv, MAXLV)}`, `Stufe ${lv}: Türme +${plateauBonus(lv)} % Reichweite`];
  if (c.type === 'c') return ['Kristallader', 'Hier geht nur ein Sammler'];
  return [cellName(c, i), 'Turm wählen oder Plateau bauen'];
}
function openSheet(i) {
  if (G.place) cancelPlace();
  G.sel = i; placeMarker(selMarker, i); rangeRing.visible = false;
  const c = cells[i], lv = cellLv(i);
  if (c.tower) {
    const t = c.tower, d = TOWERS[t.type];
    let html = `<div class="ds"><p class="dd">${d.desc}${lv > 0 ? ` · Plateau Stufe ${lv}: +${plateauBonus(lv)} % Reichweite` : ''}</p>`;
    if (d.eco) html += statRow(statItems('sammler', { yield: sammlerYield(t) }));
    else {
      const s = tStats(t), blocked = showRange(i, s.range, s.air, !d.reveal);
      html += statRow(statItems(t.type, s)); if (blocked) html += `<p class="hint warn">${blockedText(d)}</p>`;
    }
    const uc = t.level < 3 ? upCost(t) : 0, rc = raiseCost(i);
    const rb = lv < MAXLV ? `<button class="pl${G.crystals < rc ? ' poor' : ''}" data-act="raise"${G.charges <= 0 ? ' disabled' : ''}>${ICON_UP}${lv ? 'Erhöhen' : 'Plateau'} ${crTag(rc)}</button>` : '';
    html += `<div class="bt">${rb}${t.level < 3 ? `<button class="up${G.crystals < uc ? ' poor' : ''}" data-act="upgrade">Ausbauen ${crTag(uc)}</button>` : '<button class="up" disabled>Höchste Stufe</button>'}<button class="sl" data-act="sell">Verkaufen ${crTag(sellValue(t))}</button></div>`;
    const notes = [];
    if (t.fresh > 0) notes.push(t.fresh >= t.invested ? 'Bis zum Wellenstart gibt es alles zurück.' : 'Neue Ausbauten gibt es bis zum Wellenstart ganz zurück.');
    if (lv > 0 && lv < MAXLV) notes.push(`Mit Turm kostet Erhöhen mehr: ${rc} Kristalle.`);
    if (lv > 0) notes.push('Absenken geht nur ohne Turm.');
    if (notes.length) html += `<p class="hint">${notes.join(' ')}</p>`;
    setSheet(`${d.name}${lvMarks(t.level, 3)}`, d.eco ? '' : `${t.kills || 0} Abschüsse`, html + '</div>');
    return;
  }
  if (c.type === 'g' || c.type === 'p' || c.type === 'c') {
    const [title, sub] = fieldHead(i);
    let note = 'Tippe einen Turm an, um ihn anzusehen.', cls = '';
    if (c.type === 'g' && onRoute(i)) { note = 'Auf dem Weg darf kein Turm stehen. Ein Plateau leitet die Gegner um.'; cls = ' warn'; }
    else if (c.type === 'g' && !canBlock(i)) { note = 'Hier würde der Weg komplett blockiert.'; cls = ' warn'; }
    setSheet(title, sub, barHtml(i, null) + `<p class="hint${cls}">${note}</p>`);
    return;
  }
  const sub = c.type === 'r' ? 'Hier kann nichts gebaut werden.' : i === SPAWN ? 'Hier landen die Eindringlinge.' : `Deine Festung, noch ${G.lives} Leben.`;
  setSheet(cellName(c, i), sub, '');
}

// Türme dürfen nicht auf die aktuelle Route der Bodengegner, damit nur Plateaus den Weg umleiten
const onRoute = (i) => G.roadList.includes(i);
// Bauvorschau: Turm erst als Geist zeigen, mit Haken bestätigen, mit Kreuz abbrechen
function placeCheck(type, i) {
  const c = cells[i];
  if (i === SPAWN || i === BASE) return 'Hier kann nicht gebaut werden.';
  if (c.tower) return 'Auf diesem Feld steht schon ein Turm.';
  if (type === 'sammler') return c.type === 'c' ? '' : 'Ein Sammler braucht eine Kristallader.';
  if (c.type === 'r') return 'Auf Felsen kann nichts gebaut werden.';
  if (c.type === 'c') return 'Auf einer Kristallader geht nur ein Sammler.';
  if (c.type === 'g' && onRoute(i)) return 'Auf dem Weg darf kein Turm stehen. Umleiten geht nur mit Plateaus.';
  if (c.type === 'g' && !canBlock(i)) return 'Hier würde der Weg komplett blockiert.';
  return '';
}
function setGhost(type, i, ok) {
  if (!ghost || ghost.userData.type !== type) {
    if (ghost) scene.remove(ghost);
    const m = towerModel(type, 1, ghostMat); ghost = m.g; ghost.userData.type = type; m.head.rotation.y = Math.PI;
    ghost.scale.setScalar(TS); ghost.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.renderOrder = 4; } });
    scene.add(ghost);
  }
  ghost.visible = true; ghost.position.set(wx(i), topY(i), wz(i));
  ghostMat.emissive.setRGB(ok ? 0.25 : 1, ok ? 0.55 : 0.15, ok ? 1 : 0.2);
}
function startPlace(type, i) { G.place = { type, i: -1, why: '' }; movePlace(i); sfx('ui'); }
function movePlace(i) {
  const P = G.place, d = TOWERS[P.type]; P.i = i; P.why = placeCheck(P.type, i);
  G.sel = i; placeMarker(selMarker, i); setGhost(P.type, i, !P.why);
  P.blocked = false;
  if (!P.why && !d.eco) P.blocked = showRange(i, tStats({ type: P.type, level: 1, i }).range, d.air, !d.reveal); else rangeRing.visible = false;
  renderPlace();
}
function renderPlace() {
  const P = G.place, d = TOWERS[P.type], poor = G.crystals < d.cost, [title, sub] = fieldHead(P.i);
  const s = d.eco ? { yield: sammlerYield({ level: 1 }) } : tStats({ type: P.type, level: 1, i: P.i });
  let html = `<div class="ds"><p class="dt">${d.name} <small>· ${d.desc}</small></p>${statRow(statItems(P.type, s))}`;
  if (P.why) html += `<p class="hint bad">${P.why}</p>`; else if (P.blocked) html += `<p class="hint warn">${blockedText(d)}</p>`;
  html += `<div class="bt"><button class="yes${poor ? ' poor' : ''}" data-act="pok"${P.why ? ' disabled' : ''}>✓ Bauen ${crTag(d.cost)}</button><button class="no" data-act="pcancel" aria-label="Abbrechen">✕</button></div></div>`;
  setSheet(title, sub, barHtml(P.i, P.type) + html);
}
function cancelPlace() { G.place = null; if (ghost) ghost.visible = false; if (rangeRing) rangeRing.visible = false; }
function confirmPlace() {
  const P = G.place; if (!P) return;
  const i = P.i, type = P.type, d = TOWERS[type], c = cells[i];
  const why = placeCheck(type, i); if (why) { deny(why); movePlace(i); return; }
  if (G.crystals < d.cost) { deny('Zu wenig Kristalle'); return; }
  cancelPlace();
  addTower(type, i, { fresh: G.state === 'build' ? d.cost : 0 }); addCr(-d.cost);
  dust(new THREE.Vector3(wx(i), topY(i), wz(i)), 16); sfx('build'); vib(15);
  if (c.type === 'g') terrainChanged(); else rebuildPicks();
  openSheet(i); updateHud();
}
// Turm aufs Feld stellen (Bauen und Laden eines Spielstands)
function addTower(type, i, o = {}) {
  const d = TOWERS[type];
  const t = { type, level: o.level || 1, i, cd: 0.3, yaw: o.yaw ?? Math.PI, kills: o.kills || 0, invested: o.invested ?? d.cost, fresh: o.fresh || 0, recoil: 0, mat: towerMat(type).clone() };
  t.mat.emissive = new THREE.Color(0.2, 0.5, 1); t.mat.emissiveIntensity = 0;
  cells[i].tower = t; G.towers.push(t); buildTowerVisual(t);
  return t;
}
function closeSheet() { cancelPlace(); G.sel = -1; sheet.classList.remove('open'); sheetHtml = ''; if (selMarker) selMarker.visible = false; }
function refreshSheet() { if (G.sel >= 0 && sheet.classList.contains('open')) { if (G.place) renderPlace(); else openSheet(G.sel); } }
function setLevel(i, lv) {
  const c = cells[i]; c.lv = lv; c.type = lv > 0 ? 'p' : 'g';
  G.anims = G.anims.filter((a) => a.i !== i); G.anims.push({ i, from: c.h, to: HL[lv] / GY, t: 0 });
}
sheet.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act]'); if (!b || b.disabled) return; initAudio();
  const a = b.dataset.act, i = G.sel; if (!tutActOk(a)) return; if (a === 'close') { closeSheet(); return; }
  if (a === 'pok') { confirmPlace(); return; }
  if (a === 'pcancel') { const k = G.place ? G.place.i : i; cancelPlace(); sfx('ui'); if (k >= 0) openSheet(k); return; }
  if (i < 0) return; const c = cells[i], cost = a === 'raise' ? raiseCost(i) : G.mods.plateauCost;
  if (a.startsWith('build:')) {
    const type = a.slice(6);
    if (G.place) { // anderen Turm ansehen oder Auswahl aufheben
      if (G.place.type === type) { cancelPlace(); sfx('ui'); openSheet(i); } else { G.place.type = type; movePlace(G.place.i); sfx('ui'); }
      return;
    }
    if (c.tower) return;
    startPlace(type, i);
    return;
  }
  if (G.place) cancelPlace();
  if (a === 'raise') {
    const lv = cellLv(i); if (lv >= MAXLV) return;
    if (G.charges <= 0) { deny('Keine Terraform-Ladung mehr'); return; }
    if (G.crystals < cost) { deny('Zu wenig Kristalle'); return; }
    if (lv === 0 && !c.tower && !canBlock(i)) { deny('Das würde den Weg blockieren'); return; }
    setLevel(i, lv + 1); c.paid++; G.charges--; addCr(-cost);
    dust(new THREE.Vector3(wx(i), HL[lv], wz(i)), 22, 1.2); sfx('raise'); vib(20); shake(0.05); terrainChanged(); openSheet(i);
  } else if (a === 'lower') {
    const lv = cellLv(i); if (c.tower || lv <= 0) return;
    if (c.paid > 0) { c.paid--; G.charges++; addCr(cost, false); }
    else { if (G.charges <= 0) { deny('Keine Terraform-Ladung mehr'); return; } G.charges--; }
    setLevel(i, lv - 1);
    dust(new THREE.Vector3(wx(i), HL[lv], wz(i)), 18, 1.1); sfx('raise'); vib(20); terrainChanged(); openSheet(i);
  } else if (a === 'upgrade') {
    const t = c.tower; if (!t || t.level >= 3) return; const uc = upCost(t);
    if (G.crystals < uc) { deny('Zu wenig Kristalle'); return; }
    addCr(-uc); t.invested += uc; if (G.state === 'build') t.fresh = (t.fresh || 0) + uc;
    t.level++; buildTowerVisual(t); rebuildPicks();
    sparks(t.g.position.clone().setY(topY(i) + 0.8), 18, 1.4, 2.4, 4, 2, 0.16, 0.6); ring(t.g.position, 0.2, 1, 0.4, '#4aa3ff'); sfx('up'); vib(15); openSheet(i);
  } else if (a === 'sell') {
    const t = c.tower; if (!t) return; const back = sellValue(t);
    scene.remove(t.g); t.mat.dispose(); c.tower = null; G.towers.splice(G.towers.indexOf(t), 1); addCr(back);
    floatText(new THREE.Vector3(wx(i), topY(i) + 0.6, wz(i)), '+' + back); dust(new THREE.Vector3(wx(i), topY(i), wz(i)), 14); sfx('sell');
    if (c.type === 'g') terrainChanged(); else rebuildPicks();
    openSheet(i);
  }
  updateHud();
});
function deny(msg) { toast(msg); sfx('deny'); bumpChip('#cCr', true); }

// Eingabe: Tippen vs. Ziehen unterscheiden
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const pointers = new Map(); let tapStart = null;
function pick(x, y) { const r = canvas.getBoundingClientRect(); ndc.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(PICK, false); return h.length ? h[0].object.userData.i : -1; }
canvas.addEventListener('pointerdown', (e) => {
  initAudio(); pointers.set(e.pointerId, 1);
  tapStart = pointers.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId } : null;
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && !pointers.size && hoverMarker && (G.state === 'build' || G.state === 'wave')) { const i = pick(e.clientX, e.clientY); placeMarker(hoverMarker, i === G.sel ? -1 : i); }
});
const endPtr = (e) => {
  pointers.delete(e.pointerId);
  if (!tapStart || e.pointerId !== tapStart.id) return;
  const ok = Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) < 10 && performance.now() - tapStart.t < 550; tapStart = null;
  if (ok && e.type === 'pointerup') tap(e.clientX, e.clientY);
};
canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr);
canvas.addEventListener('pointerleave', () => { if (hoverMarker) hoverMarker.visible = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
function tap(x, y) {
  if (G.paused || !(G.state === 'build' || G.state === 'wave')) return;
  const i = pick(x, y);
  if (G.arming) { if (i >= 0) orbital(i); return; }
  if (!tutTapOk(i)) return;
  if (G.place) { if (i >= 0 && i !== G.place.i) { sfx('ui'); movePlace(i); } return; }
  if (i < 0 || i === G.sel) { closeSheet(); return; }
  sfx('ui'); openSheet(i);
}

// ---------------------------------------------------------------- HUD
const chip = (id) => $(id + ' span');
function addCr(n, bump = true) { G.crystals += n; if (bump && n > 0) bumpChip('#cCr'); updateHud(); }
function bumpChip(id, bad = false) { const el = $(id); const c = bad ? 'bad' : 'bump'; el.classList.remove(c); void el.offsetWidth; el.classList.add(c); }
let lastCr = -1;
function updateHud() {
  chip('#cCr').textContent = G.crystals; chip('#cHp').textContent = G.lives; chip('#cTf').textContent = G.charges;
  chip('#cWv').textContent = `${G.wave}/${G.endless ? '∞' : G.maxWave}`;
  const wb = $('#waveBtn');
  if (G.state === 'wave') {
    const left = G.queue.length + G.enemies.filter((e) => e.alive).length;
    wb.classList.add('running');
    const boss = G.enemies.find((e) => e.alive && e.d.final);
    wb.innerHTML = boss ? `<span class="t">${boss.d.name} · ${Math.ceil(boss.hp / boss.maxHp * 100)} %</span><span class="bar"><i style="width:${boss.hp / boss.maxHp * 100}%"></i></span>`
      : `<span class="t">Welle ${G.wave} · ${left} Gegner übrig</span><span class="bar"><i style="width:${(1 - left / Math.max(1, G.waveTotal)) * 100}%"></i></span>`;
  } else {
    wb.classList.remove('running');
    const counts = {}; for (const g of makeWave(G.wave + 1)) counts[g.t] = (counts[g.t] || 0) + g.c;
    wb.innerHTML = `<span class="t">Welle ${G.wave + 1} starten</span><span class="pv">${Object.entries(counts).map(([k, v]) => `<span title="${ENEMIES[k].name}"><img src="${THUMB['e_' + k] || ''}" alt="${ENEMIES[k].name}">${v}</span>`).join('')}</span>`;
  }
  if (lastCr !== G.crystals) { lastCr = G.crystals; refreshSheet(); }
}
function hudFrame() {
  const ab = $('#ability'); const cd = CMDRS[G.cmd]?.cd * G.mods?.cd || 1;
  ab.style.setProperty('--p', String(1 - Math.max(0, G.abilityCd) / cd));
  ab.classList.toggle('cool', G.abilityCd > 0);
}
// Kurze Erklärung beim Antippen der Anzeigen oben
const TIPS = {
  cCr: '<b>Kristalle</b>: dein Geld für Türme, Ausbauten und Plateaus. Es gibt sie für Abschüsse, nach jeder Welle und von Sammlern.',
  cHp: () => `<b>Leben der Festung</b>. Jedes Ufo, das die Festung erreicht, kostet Leben: meist 1, Panzer 2${G.level >= 6 ? ', Koloss 3' : ''}, Mutterschiff 6${G.level >= 10 ? '. Das Schlachtschiff kostet alle' : ''}. Bei 0 ist der Einsatz verloren.`,
  cTf: '<b>Terraform-Ladungen</b>: Jede Plateau-Stufe kostet 1 Ladung und 10 Kristalle. Nach jeder Welle gibt es 2 neue.',
  cWv: () => G.level ? `<b>Welle</b>: links die aktuelle Welle, rechts wie viele es in diesem Level gibt. Halte alle ${G.maxWave} durch, dann ist das Level geschafft.`
    : '<b>Welle</b>: links die aktuelle Welle, rechts wie viele es gibt. Halte alle 20 durch, danach geht es auf Wunsch endlos weiter.',
};
let tipT = 0;
function showTip(el, html) {
  const t = $('#tip'); t.innerHTML = html; t.classList.add('show'); tipT = 4.5;
  const r = el.getBoundingClientRect(), w = t.offsetWidth;
  t.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px'; t.style.top = (r.bottom + 8) + 'px';
}
const hideTip = () => { tipT = 0; $('#tip').classList.remove('show'); };
for (const id in TIPS) $('#' + id).addEventListener('click', (ev) => { initAudio(); if (tipT > 0 && $('#tip').dataset.id === id) { hideTip(); return; } $('#tip').dataset.id = id; showTip(ev.currentTarget, typeof TIPS[id] === 'function' ? TIPS[id]() : TIPS[id]); sfx('ui'); });
canvas.addEventListener('pointerdown', hideTip);
$('#waveBtn').addEventListener('click', () => { if (G.state === 'build' && tutWaveOk()) startWave(); });
$('#ability').addEventListener('click', useAbility);
$('#bSpeed').addEventListener('click', () => { G.speed = G.speed >= 3 ? 1 : G.speed + 1; $('#bSpeed b').textContent = G.speed + '×'; $('#bSpeed').classList.toggle('on', G.speed > 1); sfx('ui'); });
$('#bPause').addEventListener('click', () => { if (G.state === 'build' || G.state === 'wave') pauseMenu(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'wave' && !G.paused) pauseMenu(); if (document.hidden) saveGame(); });
window.addEventListener('pagehide', () => saveGame());
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (G.arming) { G.arming = false; $('#ability').classList.remove('arm'); } else if (G.place) { const k = G.place.i; cancelPlace(); openSheet(k); } else closeSheet(); }
  if (e.key === ' ' && G.state === 'build' && !$('#modal').classList.contains('open')) { e.preventDefault(); if (tutWaveOk()) startWave(); }
});

// ---------------------------------------------------------------- Menüs
const modal = $('#modal');
// openModal: Fenster über dem Spiel; openScreen: ganzer Bildschirm (Hauptmenü, Landkarte), dann ruht die 3D-Ansicht
function openModal(html, cls = '') { modal.className = 'open' + (cls ? ' ' + cls : ''); modal.innerHTML = `<div class="panel">${html}</div>`; modal.scrollTop = 0; }
function openScreen(cls, html) { modal.className = 'open scr ' + cls; modal.innerHTML = html; modal.scrollTop = 0; }
function closeModal() { modal.className = ''; modal.innerHTML = ''; }
const qualSeg = () => `<div class="seg" id="qseg">${Object.keys(QUAL).map((q) => `<button data-q="${q}" class="${q === quality ? 'on' : ''}">${q[0].toUpperCase() + q.slice(1)}</button>`).join('')}</div>`;
function bindQual() {
  modal.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
    quality = b.dataset.q; store.set('q', quality); applyQuality(); modal.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x === b));
  }));
}
const SVG_STAR = '<svg class="i" viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z"/></svg>';
const starsHtml = (n, of = 3) => `<span class="stars">${Array.from({ length: of }, (_, k) => SVG_STAR.replace('class="i"', `class="i${k < n ? ' f' : ''}"`)).join('')}</span>`;
const SVG_LOCK = '<svg class="i" viewBox="0 0 24 24"><path d="M7 10V7a5 5 0 0 1 10 0v3h1.5A1.5 1.5 0 0 1 20 11.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 20.5v-9A1.5 1.5 0 0 1 5.5 10zm2.5 0h5V7a2.5 2.5 0 0 0-5 0z"/></svg>';
const SVG_BACK = '<svg class="i" viewBox="0 0 24 24"><path d="M15.5 3.5 7 12l8.5 8.5 1.8-1.8L10.6 12l6.7-6.7z"/></svg>';
const saveLabel = (sv) => (sv.level ? `Level ${sv.level} · ${LEVELS[sv.level - 1].name} · Welle ${sv.wave + 1}` : `Freies Spiel · Welle ${sv.wave + 1}`);

// Hauptmenü: Startbild, Musik, Fortsetzen (wenn gespeichert), Spielen (Landkarte), Freies Spiel, Einstellungen
function mainMenu() {
  clearWorld(); tutHide();
  G.state = 'menu'; G.paused = false; musMood('menu');
  const sv = store.get('save', null);
  openScreen('main', `<div class="mm"><button class="ib gear" id="gear" aria-label="Einstellungen">${GEAR_SVG}</button>
  <h1>Dünenwacht</h1>
  <div class="mmb">
    ${sv ? `<button class="big" id="mCont">Fortsetzen<small>${saveLabel(sv)}</small></button>` : ''}
    <button class="${sv ? 'ghost' : 'big'}" id="mPlay">Spielen</button>
    <button class="ghost" id="mFree">Freies Spiel</button>
  </div>
  <p class="mmf">© 2026 Krigu87 · 3D-Modelle: Kenney.nl (CC0) · gebaut mit Three.js</p></div>`);
  if (sv) $('#mCont').addEventListener('click', () => { initAudio(); sfx('horn'); loadGame(sv); });
  $('#mPlay').addEventListener('click', () => { initAudio(); sfx('ui'); mapScreen(); });
  $('#mFree').addEventListener('click', () => { initAudio(); sfx('ui'); levelDialog(0); });
  $('#gear').addEventListener('click', () => { initAudio(); sfx('ui'); settingsMenu('start'); });
}

// Landkarte der Wüste: 10 Stationen an einem Weg, von unten nach oben
const MAP_PTS = [[50, 92], [24, 84], [31, 71.5], [64, 66], [80, 54], [53, 46], [22, 39], [31, 26.5], [67, 21], [50, 8]];
const MAP_ART = `<defs><linearGradient id="mgS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4dcaa"/><stop offset=".55" stop-color="#ecc98e"/><stop offset="1" stop-color="#dfae70"/></linearGradient></defs>
<rect width="100" height="160" fill="url(#mgS)"/>
<path d="M0 14C18 8 34 20 54 14S86 6 100 11V0H0z" fill="#c9a6c8" opacity=".35"/>
<path d="M0 34C22 26 40 40 62 33S88 26 100 30V44C80 40 64 48 42 44S12 40 0 46z" fill="#e6bd80" opacity=".55"/>
<path d="M0 70C16 64 30 74 50 69S84 60 100 66V78C82 74 66 82 46 78S14 74 0 80z" fill="#f6e0b4" opacity=".6"/>
<path d="M0 100C20 94 38 106 58 100S88 92 100 97V110C80 106 62 114 40 110S14 106 0 112z" fill="#e3b574" opacity=".5"/>
<path d="M0 134C18 128 36 140 56 134S88 126 100 131V160H0z" fill="#d9a466" opacity=".45"/>
<g fill="#b98757"><path d="M8 56l4-5 5 2 2 5H7z"/><path d="M84 32l3-4 4 1 2 4h-9z"/><path d="M88 118l4-6 5 3 1 4H87z"/><path d="M6 128l3-4 4 2 1 3H5z"/><path d="M60 100l3-3 4 2 1 2h-8z"/><path d="M40 12l3-4 4 2 1 3h-8z"/></g>
<g fill="#a77546"><path d="M12 58l4-3 2 4z"/><path d="M90 120l3-4 3 5z"/></g>
<g fill="#c890ff"><path d="M75 82l2-4 2 4-2 2z"/><path d="M14 100l1.6-3.2 1.6 3.2-1.6 1.6z"/><path d="M90 12l1.6-3 1.6 3-1.6 1.5z"/></g>
<g fill="#5f9a4e"><path d="M92 74h1.6v-7h-1.6zM90 70h1.2v-3H90zM94.4 69h1.2v-3h-1.2z"/><path d="M6 148h1.6v-7H6zM4 144h1.2v-3H4zM8.4 143h1.2v-3H8.4z"/><path d="M44 120h1.4v-6H44z"/></g>`;
function roadPath(pts) { // Catmull-Rom als kubische Bézier-Kurven
  const P = pts.map(([x, y]) => [x, y * 1.6]); let d = `M${P[0][0]} ${P[0][1]}`;
  for (let k = 0; k < P.length - 1; k++) {
    const p0 = P[k - 1] || P[k], p1 = P[k], p2 = P[k + 1], p3 = P[k + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1.map((v) => v.toFixed(1)).join(' ')} ${c2.map((v) => v.toFixed(1)).join(' ')} ${p2[0]} ${p2[1]}`;
  }
  return d;
}
function mapScreen(open = 0) {
  clearWorld(); G.state = 'menu'; musMood('menu');
  const st = prog(), sum = starSum();
  let reach = 1; while (reach < LEVELS.length && lvOpen(reach + 1)) reach++;
  const stations = LEVELS.map((L, k) => {
    const n = k + 1, ok = lvOpen(n), done = st[k] > 0, cls = done ? 'done' : ok ? 'next' : 'lock';
    const below = done ? starsHtml(st[k]) : !ok && lvReach(n) && GATE[n] ? `<span class="need">${SVG_STAR}${GATE[n]}</span>` : '';
    return `<button class="stn ${cls}${L.boss ? ' boss' : ''}" data-l="${n}" style="left:${MAP_PTS[k][0]}%;top:${MAP_PTS[k][1]}%" aria-label="Level ${n}">${ok ? `<b>${n}</b>` : SVG_LOCK}${below}</button>`;
  }).join('');
  openScreen('map', `<div class="mtop"><button class="ib" id="mBack" data-back aria-label="Zurück">${SVG_BACK}</button><h2>Wüste</h2><span class="msum">${SVG_STAR}${sum}/${LEVELS.length * 3}</span></div>
  <div class="mbox"><svg viewBox="0 0 100 160" preserveAspectRatio="none" aria-hidden="true">${MAP_ART}
  <path d="${roadPath(MAP_PTS)}" class="road"/><path d="${roadPath(MAP_PTS.slice(0, reach))}" class="road on"/><path d="${roadPath(MAP_PTS)}" class="roadc"/></svg>${stations}</div>
  <p class="mhint">Tippe auf ein Level. Leicht bringt 1 Stern, Normal 2, Schwer 3.</p>`);
  $('#mBack').addEventListener('click', () => { sfx('ui'); mainMenu(); });
  modal.querySelectorAll('.stn').forEach((b) => b.addEventListener('click', () => {
    const n = +b.dataset.l; initAudio();
    if (lvOpen(n)) { sfx('ui'); levelDialog(n); return; }
    sfx('deny');
    toast(!lvReach(n) ? `Schaffe zuerst Level ${n - 1}` : `Für Level ${n} brauchst du ${GATE[n]} Sterne, du hast ${sum}. Spiele frühere Level auf Normal oder Schwer.`, 3.2);
  }));
  modal.querySelector('.stn.next')?.scrollIntoView({ block: 'center' }); // im Querformat ist die Karte scrollbar
  if (open && lvOpen(open)) levelDialog(open);
}

// Fenster vor dem Start: Schwierigkeit (= Sterne) und Kommandant wählen. n = 0 ist das freie Spiel.
function levelDialog(n) {
  const L = n ? LEVELS[n - 1] : null, st = n ? prog()[n - 1] : 0, sv = store.get('save', null), best = store.get('best', 0);
  let cmd = store.get('cmd', 'vega'); if (!CMDRS[cmd]) cmd = 'vega';
  let diff = store.get('diff', 'normal'); if (!DIFF[diff]) diff = 'normal';
  const nt = n ? COMBAT.filter((k) => TOWERS[k].unlock === n) : [];
  modal.querySelector('.dlg')?.remove();
  modal.insertAdjacentHTML('beforeend', `<div class="dlg"><div class="panel">
  <h2>${n ? `Level ${n} · ${L.name}` : 'Freies Spiel'}</h2>
  <p>${n ? L.text : 'Jedes Mal eine neue Zufallskarte mit den ursprünglichen Türmen und Gegnern. 20 Wellen, danach auf Wunsch endlos.'}</p>
  ${nt.length ? `<div class="newt">${nt.map((k) => `<img src="${THUMB[k]}" alt=""><span><b>Neuer Turm: ${TOWERS[k].name}</b>${TOWERS[k].desc}</span>`).join('')}</div>` : ''}
  <p class="small lvinfo">${n ? `${L.waves} Wellen · ${st ? `Bisher ${starsHtml(st)}` : 'Noch nicht geschafft'}` : best ? `Bester Einsatz: Welle ${best}` : ''}</p>
  <div class="lbl">Schwierigkeit</div>
  <div class="seg dseg">${Object.entries(DIFF).map(([k, v]) => `<button data-d="${k}" class="${k === diff ? 'on' : ''}">${v.name}${n ? starsHtml(STARS[k], STARS[k]) : ''}</button>`).join('')}</div>
  <div class="lbl">Kommandant</div>
  <div class="cmds">${Object.entries(CMDRS).map(([k, c]) => `<button class="cmdb${k === cmd ? ' sel' : ''}" data-c="${k}"><span class="em" style="background:${c.col}">${c.em}</span>${c.name.split(' ').pop()}</button>`).join('')}</div>
  <p class="small cmdtxt" id="cmdTxt"></p>
  ${sv ? '<p class="small warn">Dein gespeichertes Spiel wird dabei ersetzt.</p>' : ''}
  <div class="row"><button class="big" id="lvGo">Start</button><button class="ghost" id="lvBack" data-back="2">Zurück</button></div></div></div>`);
  const D = modal.querySelector('.dlg');
  const showCmd = () => { const c = CMDRS[cmd]; $('#cmdTxt').textContent = `${c.name}. ${c.desc} ${c.passive}`; };
  showCmd();
  D.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { cmd = b.dataset.c; store.set('cmd', cmd); D.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('sel', x === b)); showCmd(); sfx('ui'); }));
  D.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => { diff = b.dataset.d; store.set('diff', diff); D.querySelectorAll('[data-d]').forEach((x) => x.classList.toggle('on', x === b)); sfx('ui'); }));
  $('#lvBack').addEventListener('click', () => { sfx('ui'); D.remove(); });
  $('#lvGo').addEventListener('click', () => {
    initAudio(); store.set('cmd', cmd); store.set('diff', diff);
    if (!store.get('tutDone', false)) { tutStart(cmd, diff, { level: n }); return; } // beim allerersten Spiel zuerst das Tutorial
    startGame(n, cmd, diff);
  });
}
function startGame(n, cmd, diff) {
  newGame(cmd, diff, false, n); sfx('horn');
  if (n) toast(`Level ${n} · ${LEVELS[n - 1].name}`, 2.6);
  saveGame();
}

// Spielstand: vor jeder Welle und beim Verlassen in der Bauphase. Ein Speicherplatz.
function saveGame() {
  if (G.tut || G.state !== 'build' || !G.cmd) return;
  store.set('save', {
    v: 1, level: G.level, seed: G.seed, cmd: G.cmd, diff: G.diff, wave: G.wave, crystals: G.crystals, lives: G.lives, maxLives: G.maxLives, charges: G.charges,
    kills: G.kills, endless: G.endless, mods: G.mods, used: [...G.usedCards], cardsDue: !!G.cardsDue,
    cells: cells.map((c) => c.type + c.lv + c.paid).join(','), towers: G.towers.map((t) => [t.type, t.level, t.i, t.kills || 0, t.invested, t.fresh || 0]),
  });
}
const clearSave = () => store.set('save', null);
function loadGame(sv) {
  try {
    newGame(sv.cmd, sv.diff, false, sv.level, sv.seed);
    Object.assign(G, { wave: sv.wave, crystals: sv.crystals, lives: sv.lives, maxLives: sv.maxLives, charges: sv.charges, kills: sv.kills, endless: sv.endless, mods: sv.mods, usedCards: new Set(sv.used), cardsDue: sv.cardsDue });
    sv.cells.split(',').forEach((code, i) => { const c = cells[i]; c.type = code[0]; c.lv = +code[1]; c.paid = +code[2]; c.h = c.type === 'p' ? HL[c.lv] / GY : 1; });
    for (const [type, level, i, kills, invested, fresh] of sv.towers) addTower(type, i, { level, kills, invested, fresh });
    terrainChanged(false); updateHud();
    toast(`${saveLabel(sv)}`, 2.4);
    if (sv.cardsDue) setTimeout(showCards, 500);
  } catch (err) { console.error(err); clearSave(); toast('Spielstand konnte nicht geladen werden'); mainMenu(); }
}

function pauseMenu() {
  G.paused = true; closeSheet();
  openModal(`<h2>Pause</h2><p>${G.level ? `Level ${G.level} · ` : G.tut ? 'Tutorial · ' : ''}Welle ${G.wave} · ${G.kills} Abschüsse · ${G.towers.length} Türme</p>
  <div class="stack"><button class="big" id="resume" data-back>Weiter</button><button class="ghost" id="pSet">Einstellungen</button><button class="ghost" id="restart">Zum Hauptmenü</button></div>
  ${G.tut ? '' : '<p class="small">Gespeichert wird vor jeder Welle. Im Hauptmenü geht es mit «Fortsetzen» weiter.</p>'}`);
  $('#pSet').addEventListener('click', () => { initAudio(); sfx('ui'); settingsMenu('pause'); });
  $('#resume').addEventListener('click', () => { G.paused = false; closeModal(); });
  $('#restart').addEventListener('click', (ev) => {
    const b = ev.currentTarget;
    if (G.state === 'wave' && !G.tut && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Die laufende Welle geht verloren. Nochmal tippen'; b.style.color = '#ffb3bb'; sfx('ui'); return; }
    saveGame(); mainMenu();
  });
}
// Einstellungen (Zahnrad): Musik und Geräusche getrennt, Vibration nur wo möglich, Tutorial nochmal
function settingsMenu(from) {
  const pct = (v) => Math.round(v * 100);
  const tg = (id, on) => `<button class="tg${on ? ' on' : ''}" id="${id}" aria-pressed="${on}">${on ? 'An' : 'Aus'}</button>`;
  openModal(`<h2>Einstellungen</h2><div class="set">
  <div class="srow"><b>Musik</b>${tg('sMus', SET.musOn)}<input type="range" min="0" max="100" step="5" value="${pct(SET.musVol)}" id="sMusV" aria-label="Lautstärke Musik"></div>
  ${MUSIC.menu.length ? '' : '<p class="small shint">Noch keine Lieder eingebaut.</p>'}
  <div class="srow"><b>Geräusche</b>${tg('sSnd', SND.on)}<input type="range" min="0" max="100" step="5" value="${pct(SND.vol)}" id="sSndV" aria-label="Lautstärke Geräusche"></div>
  ${canVib ? `<div class="srow"><b>Vibration</b>${tg('sVib', SET.vib)}</div>` : ''}
  <div class="srow"><b>Grafik</b>${qualSeg()}</div>
  <p class="small shint">Hoch: mit Leuchten und Miniatur-Unschärfe. Niedrig: schärfer, schont den Akku. Ruckelt es, stellt das Spiel selbst herunter.</p>
  ${from === 'start' ? '<div class="srow"><b>Tutorial</b><button class="ghost" id="sTut">Nochmal spielen</button></div>' : ''}
  </div><div class="row"><button class="big" id="sBack" data-back>Zurück</button></div>`, from === 'start' ? 'scr mainbg' : '');
  bindQual();
  const flip = (id, get, set) => $(id).addEventListener('click', (ev) => { const v = !get(); set(v); const b = ev.currentTarget; b.classList.toggle('on', v); b.textContent = v ? 'An' : 'Aus'; b.setAttribute('aria-pressed', v); sfx('ui'); });
  flip('#sMus', () => SET.musOn, (v) => { SET.musOn = v; store.set('musOn', v); musSync(); });
  flip('#sSnd', () => SND.on, (v) => { SND.on = v; store.set('snd', v); });
  if (canVib) flip('#sVib', () => SET.vib, (v) => { SET.vib = v; store.set('vib', v); vib(30); });
  $('#sMusV').addEventListener('input', (ev) => { SET.musVol = ev.target.value / 100; store.set('musVol', SET.musVol); musSync(); });
  $('#sSndV').addEventListener('input', (ev) => { SND.vol = ev.target.value / 100; store.set('sndVol', SND.vol); if (SND.out) SND.out.gain.value = 0.3 * SND.vol; sfx('ui'); });
  if (from === 'start') $('#sTut').addEventListener('click', () => { initAudio(); tutStart(store.get('cmd', 'vega'), store.get('diff', 'normal'), null); });
  $('#sBack').addEventListener('click', () => { sfx('ui'); if (from === 'pause') pauseMenu(); else mainMenu(); });
}
function showCards() {
  if (G.state !== 'build') return;
  G.state = 'cards'; closeSheet();
  const pool = CARDS.filter((c) => !(c.once && G.usedCards.has(c.id)) && (!c.tw || towerOk(c.tw)));
  const hand = []; while (hand.length < 3 && pool.length) hand.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
  G.cardsDue = true;
  openModal(`<h2>Welle ${G.wave} gehalten</h2><p>${G.tut ? 'Nach jeder Welle wählst du <b>1 von 3 Karten</b>. Die Verbesserung gilt für den ganzen Einsatz.' : 'Wähle eine Verbesserung für den Rest des Einsatzes.'}</p>
  <div class="cards">${hand.map((c) => `<button class="card" data-id="${c.id}"><span class="tag ${c.tc || ''}">${c.tag}</span><b>${c.t}</b><span>${c.d}</span></button>`).join('')}</div>`);
  modal.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => {
    const c = CARDS.find((x) => x.id === b.dataset.id); c.f(G.mods); G.usedCards.add(c.id); sfx('up');
    closeModal(); G.state = 'build'; G.cardsDue = false; updateHud(); saveGame();
  }));
}
function endStats() { return `<div class="statline"><div><b>${G.wave}</b><span>Wellen</span></div><div><b>${G.kills}</b><span>Abschüsse</span></div><div><b>${G.towers.length}</b><span>Türme</span></div></div>`; }
function gameOver() {
  if (G.state === 'over') return;
  G.state = 'over'; clearSave(); closeSheet();
  if (!G.level) store.set('best', Math.max(store.get('best', 0), G.wave - 1));
  shake(0.6); boom(new THREE.Vector3(wx(BASE), 1, wz(BASE)), 2.5, true); vib([120, 60, 240]);
  setTimeout(() => {
    if (G.level) {
      openModal(`<h2>Die Festung ist gefallen</h2><p>Level ${G.level} · ${LV().name}: ${G.wave - 1} von ${G.maxWave} Wellen gehalten.</p>${endStats()}<div class="row"><button class="big" id="again">Nochmal</button><button class="ghost" id="toMap" data-back>Zur Karte</button></div>`);
      $('#again').addEventListener('click', () => { initAudio(); startGame(G.level, G.cmd, G.diff); });
      $('#toMap').addEventListener('click', () => { sfx('ui'); mapScreen(); });
    } else {
      openModal(`<h2>Die Festung ist gefallen</h2><p>Du hast ${G.wave - 1} Wellen gehalten. Jedes freie Spiel erzeugt eine neue Karte.</p>${endStats()}<div class="row"><button class="big" id="again" data-back>Zum Hauptmenü</button></div>`);
      $('#again').addEventListener('click', () => mainMenu());
    }
  }, 1200);
}
function victory() {
  G.state = 'won'; clearSave(); sfx('win');
  for (let k = 0; k < 6; k++) setTimeout(() => sparks(new THREE.Vector3(wx(BASE) + rnd(-1, 1), 2.5, wz(BASE) + rnd(-1, 1)), 30, rnd(1, 4), rnd(1, 4), rnd(1, 4), 3, 0.2, 1.2), k * 250);
  if (!G.level) {
    store.set('best', Math.max(store.get('best', 0), 20));
    openModal(`<h2>Sieg! Die Dünen sind sicher.</h2><p>Alle 20 Wellen abgewehrt. Willst du sehen, wie lange du im Endlosmodus durchhältst?</p>${endStats()}<div class="row"><button class="big" id="endless">Endlos weiterspielen</button><button class="ghost" id="again">Zum Hauptmenü</button></div>`);
    $('#endless').addEventListener('click', () => { G.endless = true; closeModal(); G.state = 'build'; showCards(); updateHud(); });
    $('#again').addEventListener('click', () => mainMenu());
    return;
  }
  const n = G.level, st = STARS[G.diff], better = setStars(n, st), next = n < LEVELS.length ? n + 1 : 0, go = next && lvOpen(next);
  const nt = next ? COMBAT.filter((k) => TOWERS[k].unlock === next) : [];
  const info = !next ? 'Du hast die Wüste befreit! Weitere Länder folgen.'
    : go ? `Level ${next} ist frei${nt.length ? `, dort gibt es den neuen ${TOWERS[nt[0]].name}` : ''}.`
      : `Für Level ${next} brauchst du ${GATE[next]} Sterne, du hast ${starSum()}. Spiele frühere Level auf Normal oder Schwer.`;
  openModal(`<h2>Level ${n} geschafft!</h2><div class="bigstars">${starsHtml(st)}</div><p>${better ? 'Neuer Bestwert. ' : ''}${info}</p>${endStats()}
  <div class="row">${go ? `<button class="big" id="nextLv">Weiter zu Level ${next}</button>` : ''}<button class="${go ? 'ghost' : 'big'}" id="toMap" data-back>Zur Karte</button><button class="ghost" id="again">Nochmal</button></div>`);
  if (go) $('#nextLv').addEventListener('click', () => { sfx('ui'); mapScreen(next); });
  $('#toMap').addEventListener('click', () => { sfx('ui'); mapScreen(); });
  $('#again').addEventListener('click', () => { initAudio(); startGame(n, G.cmd, G.diff); });
}

// ---------------------------------------------------------------- Tutorial (erstes Spiel, feste Übungskarte)
// Kurze Führung durch alle Grundregeln. Jederzeit überspringbar, über die Einstellungen wiederholbar.
const cxz = (x, z) => z * W + x;
const TA = cxz(5, 6), TB = cxz(4, 8), TC = cxz(6, 6), TK = cxz(2, 6), TR = cxz(3, 4), TW = cxz(4, 4);
function tutMap() {
  genMap(777); // Ränder und Deko wie gewohnt, das Spielfeld selbst ist fest
  for (const c of cells) if (c.type !== 's' && c.type !== 'b') { c.type = 'g'; c.lv = 0; c.h = 1; c.paid = 0; }
  const set = (x, z, t) => { const c = cells[cxz(x, z)]; c.type = t; if (t === 'p') { c.lv = 1; c.h = PSC; } };
  for (const [x, z] of [[3, 4], [7, 3], [1, 8], [7, 12], [2, 2]]) set(x, z, 'r');
  for (const [x, z] of [[2, 6], [7, 9]]) set(x, z, 'c');
  for (const [x, z] of [[6, 6], [2, 11], [2, 12]]) set(x, z, 'p');
}
const sheetOn = (i) => G.sel === i && sheet.classList.contains('open');
const TUT_STEPS = [
  { view: () => ({ t: 'Willkommen! Die Ufos kommen aus dem <b>Portal</b> oben und folgen dem leuchtenden Weg zu deiner <b>Festung</b> unten. Jedes Ufo, das ankommt, kostet Leben.', mk: [SPAWN, BASE], next: true, mid: true }) },
  { view: () => ({ t: 'Das <b>Herz</b> oben zeigt die Leben deiner Festung. Jedes Ufo, das ankommt, kostet Leben (Panzer 2, Mutterschiff 6). Bei 0 ist der Einsatz verloren.', hl: '#cHp', next: true }) },
  { view: () => ({ t: 'Daneben: <b>Kristalle</b> sind dein Geld, <b>Ladungen</b> brauchst du für Plateaus, rechts steht die <b>Welle</b>. Tippst du eine Anzeige an, erklärt sie sich kurz.', hl: '#cCr,#cTf,#cWv', next: true }) },
  {
    tap: [TA], act: ['build:speer', 'pok'], done: () => !!cells[TA].tower,
    view: () => G.place && G.place.i === TA && G.place.type === 'speer' ? { t: 'Der Kreis zeigt die <b>Reichweite</b>, unten stehen die Werte. Tippe auf <b>✓ Bauen</b>.', hl: '[data-act="pok"]' }
      : sheetOn(TA) ? { t: 'Unten siehst du alle Türme. Tippe auf den <b>Speer</b>: Dann siehst du, was er kann.', hl: '[data-act="build:speer"]' }
        : { t: 'Bau deinen ersten Turm: Tippe auf das blinkende Feld neben dem Weg.', mk: [TA] },
  },
  { enter: () => closeSheet(), view: () => ({ t: 'Wichtig: Auf den <b>Weg</b> darf kein Turm. Auf <b>Felsen</b> und <b>Kristalladern</b> auch nicht.', mk: [TW, TR, TK], next: true }) },
  {
    tap: [TB], act: ['raise'], done: () => cells[TB].type === 'p',
    view: () => sheetOn(TB) ? { t: 'Tippe vorne in der Leiste auf <b>Plateau</b>. Das kostet 1 Terraform-Ladung und 10 Kristalle.', hl: '[data-act="raise"]' }
      : { t: 'Den Weg änderst du mit <b>Plateaus</b>. Tippe auf das blinkende Feld auf dem Weg.', mk: [TB] },
  },
  { enter: () => closeSheet(), view: () => ({ t: 'Siehst du? Die Ufos nehmen jetzt einen <b>Umweg</b>. Ein längerer Weg gibt deinen Türmen mehr Zeit. Ganz versperren lässt sich der Weg aber nie.', next: true }) },
  {
    tap: [TB], act: ['raise'], done: () => cellLv(TB) >= 2,
    view: () => sheetOn(TB) ? { t: 'Tippe auf <b>Erhöhen</b>. Bis Stufe 3 ist möglich.', hl: '[data-act="raise"]' }
      : { t: 'Plateaus kann man erhöhen. Tippe nochmal auf dein Plateau.', mk: [TB] },
  },
  { view: () => ({ t: 'Türme auf Plateaus schießen <b>weiter</b>: Stufe 1 +30 %, Stufe 2 +45 %, Stufe 3 +60 %. Aber höhere Plateaus <b>verdecken</b> tiefer stehenden Türmen die Sicht.', next: true }) },
  { enter: () => tutRange(TA), view: () => ({ t: '<b>Rot</b> im Kreis heißt: Dort sieht dein Turm keine Bodengegner, weil ein höheres Plateau im Weg ist. Flieger trifft er trotzdem.', next: true }) },
  {
    tap: [TC], act: ['lower'], done: () => cells[TC].type === 'g',
    view: () => sheetOn(TC) ? { t: 'Tippe auf <b>Absenken</b>. Natürliche Plateaus kosten dafür 1 Ladung, selbst gebaute geben Ladung und Kristalle zurück.', hl: '[data-act="lower"]' }
      : { t: 'Plateaus kann man auch <b>absenken</b>. Tippe auf das blinkende Plateau neben deinem Turm.', mk: [TC] },
  },
  { enter: () => tutRange(TA), view: () => ({ t: 'Rechts hat dein Turm jetzt wieder freie Sicht.', next: true }) },
  { enter: () => closeSheet(), view: () => ({ t: 'Kristalle gibt es für Abschüsse und nach jeder Welle. Auf <b>Kristalladern</b> baust du einen <b>Sammler</b>: Er bringt nach jeder Welle extra Kristalle.', mk: [TK, cxz(7, 9)], next: true }) },
  { enter: () => openSheet(TA), view: () => ({ t: 'Tippe auf einen Turm, um ihn <b>auszubauen</b> oder zu <b>verkaufen</b>. Vor dem Wellenstart gibt es beim Verkauf alles zurück, danach 70 %.', hl: '[data-act="upgrade"],[data-act="sell"]', next: true }) },
  { enter: () => closeSheet(), view: () => ({ t: `Unten links ist die Fähigkeit deines Kommandanten: <b>${CMDRS[G.cmd].ab}</b>. ${TUT_AB[G.cmd]} Danach lädt sie sich eine Weile auf.`, hl: '#ability', next: true }) },
  { view: () => ({ t: 'Oben rechts stellst du das <b>Tempo</b> um (1×, 2×, 3×). Daneben ist die <b>Pause</b> mit den Einstellungen.', hl: '#bSpeed,#bPause', next: true }) },
  { wave: true, done: () => G.state !== 'build', view: () => ({ t: 'Bereit? Tippe auf <b>Welle starten</b>.', hl: '#waveBtn' }) },
  {
    done: () => G.state === 'cards',
    view: () => G.arming ? { t: 'Tippe jetzt auf ein Feld bei den Ufos.' }
      : G.abilityCd > 0 || G.overload > 0 || G.frost > 0 ? { t: 'Gut! Der goldene Ring zeigt, wann die Fähigkeit wieder bereit ist. Dein Turm schießt von selbst.' }
        : { t: `Dein Turm schießt von selbst. Probier jetzt deine Fähigkeit aus: Tippe unten links auf <b>${CMDRS[G.cmd].ab}</b>.`, hl: '#ability' },
  },
  { done: () => G.state === 'build', view: () => ({ hide: true, hl: '#modal .card' }) },
  { view: () => ({ t: 'Geschafft! In jedem Level hältst du alle Wellen durch, bevor die Festung alle Leben verliert. Ein Finger verschiebt die Karte, zwei Finger zoomen und drehen.', next: true, btn: 'Los geht’s' }) },
];
const TUT_AB = {
  vega: 'Tippe sie an und dann auf ein Feld: Ein Strahl aus dem All trifft dort alle Ufos mit großem Schaden.',
  brix: 'Alle Türme feuern 8 Sekunden lang doppelt so schnell.',
  nox: 'Alle Ufos werden 6 Sekunden stark verlangsamt und nehmen Schaden.',
};
// Reichweite eines Turms zeigen, ohne das Baumenü zu öffnen (damit man im Tutorial das Spielfeld sieht)
function tutRange(i) { closeSheet(); const t = cells[i].tower; if (!t) return; placeMarker(selMarker, i); const st = tStats(t); showRange(i, st.range, st.air); }
const TUT = { on: false, k: 0, cmd: 'vega', diff: 'normal', after: null, v: {}, key: '', mk: [], hl: [], mat: null };
// after: { level: n } startet danach das Level n (0 = freies Spiel), null führt zurück ins Hauptmenü
function tutStart(cmd, diff, after = null) {
  newGame(cmd, diff, true);
  Object.assign(TUT, { on: true, cmd, diff, after }); $('#toast').classList.remove('show'); toastT = 0;
  document.body.classList.add('tut'); $('#tut').hidden = false; tutGo(0); sfx('horn');
}
function tutGo(k) {
  if (k >= TUT_STEPS.length) { tutFinish(); return; }
  TUT.k = k; TUT.key = ''; const s = TUT_STEPS[k]; if (s.enter) s.enter(); tutTick(0);
}
function tutFinish() { store.set('tutDone', true); const { cmd, diff, after } = TUT; tutHide(); if (after) startGame(after.level, cmd, diff); else mainMenu(); }
function tutHide() {
  TUT.on = false; document.body.classList.remove('tut'); const el = $('#tut'); if (el) el.hidden = true;
  for (const m of TUT.mk) m.visible = false; for (const e of TUT.hl) e.classList.remove('thl'); TUT.hl = [];
}
function tutMarker() {
  if (!TUT.mat) TUT.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.1, 0.45), transparent: true, opacity: 0.9, depthWrite: false });
  const g = new THREE.Group(), f = mesh('selection-a', TUT.mat), a = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.5, 4).rotateX(Math.PI), TUT.mat);
  f.castShadow = a.castShadow = false; f.receiveShadow = false; f.renderOrder = a.renderOrder = 5;
  g.add(f, a); g.userData.a = a; g.userData.f = f; scene.add(g); return g;
}
function tutTick(time) {
  const s = TUT_STEPS[TUT.k];
  if (s.done && s.done()) { tutGo(TUT.k + 1); return; }
  const v = TUT.v = s.view(), el = $('#tut');
  const key = TUT.k + '|' + (v.t || '') + '|' + !!v.next + '|' + !!v.hide;
  if (key !== TUT.key) {
    TUT.key = key; el.classList.toggle('off', !!v.hide); el.classList.toggle('mid', !!v.mid);
    $('#tutT').innerHTML = v.t || ''; $('#tutN').textContent = `${TUT.k + 1}/${TUT_STEPS.length}`;
    const nb = $('#tutNext'); nb.hidden = !v.next; nb.textContent = v.btn || 'Weiter';
    requestAnimationFrame(() => document.documentElement.style.setProperty('--tutB', Math.round(el.getBoundingClientRect().bottom + 8) + 'px'));
  }
  // blinkende Felder
  const mk = v.mk || [];
  while (TUT.mk.length < mk.length) TUT.mk.push(tutMarker());
  TUT.mk.forEach((m, k) => {
    const i = mk[k]; m.visible = i !== undefined; if (!m.visible) return;
    const ay = i === BASE ? 3.1 : i === SPAWN ? 2.2 : cells[i].tower ? 1.9 : 0.95;
    m.position.set(wx(i), topY(i) + 0.02, wz(i)); m.userData.f.scale.setScalar(1 + Math.sin(time * 6) * 0.07);
    m.userData.a.position.y = ay + Math.sin(time * 4) * 0.12;
  });
  if (TUT.mat) TUT.mat.opacity = 0.55 + Math.abs(Math.sin(time * 3)) * 0.4;
  // leuchtende Knöpfe (das Bottom-Sheet wird oft neu gezeichnet, deshalb jedes Bild prüfen)
  const now = v.hl ? [...document.querySelectorAll(v.hl)] : [];
  for (const e of TUT.hl) if (!now.includes(e)) e.classList.remove('thl');
  for (const e of now) if (!e.classList.contains('thl')) e.classList.add('thl');
  TUT.hl = now;
}
function tutNudge() { toast(TUT.v.next ? 'Tippe auf «Weiter»' : TUT.v.mk ? 'Tippe auf das blinkende Feld' : 'Folge dem Hinweis oben'); sfx('deny'); }
const tutTapOk = (i) => { if (!TUT.on) return true; const s = TUT_STEPS[TUT.k]; if (s.tap && s.tap.includes(i)) return true; tutNudge(); return false; };
const tutActOk = (a) => { if (!TUT.on || a === 'close' || a === 'pcancel') return true; const s = TUT_STEPS[TUT.k]; if (s.act && s.act.includes(a)) return true; tutNudge(); return false; };
const tutWaveOk = () => { if (!TUT.on || TUT_STEPS[TUT.k].wave) return true; tutNudge(); return false; };
$('#tutNext').addEventListener('click', () => { initAudio(); sfx('ui'); if (TUT.k === TUT_STEPS.length - 1) tutFinish(); else tutGo(TUT.k + 1); });
$('#tutSkip').addEventListener('click', () => { initAudio(); tutFinish(); });

// ---------------------------------------------------------------- Zurück-Taste (Android)
// Die Zurück-Taste soll die App nicht schließen. Zwei Einträge im Verlauf fangen sie ab:
// Sie schließt Fenster und Menüs, im Spiel öffnet sie die Pause.
function armBack() { const d = (history.state && history.state.dw) || 0; for (let k = d + 1; k <= 2; k++) history.pushState({ dw: k }, ''); }
function handleBack() {
  if (tipT > 0) { hideTip(); return; }
  if (G.arming) { G.arming = false; $('#ability').classList.remove('arm'); return; }
  if (modal.classList.contains('open')) { const b = modal.querySelector('[data-back="2"]') || modal.querySelector('[data-back]'); if (b) b.click(); return; }
  if (G.place) { const k = G.place.i; cancelPlace(); openSheet(k); return; }
  if (sheet.classList.contains('open')) { closeSheet(); return; }
  if ((G.state === 'build' || G.state === 'wave') && !G.paused) pauseMenu();
}
window.addEventListener('popstate', () => { handleBack(); armBack(); });
window.addEventListener('pointerup', armBack, { capture: true, passive: true });

// ---------------------------------------------------------------- Spielstart
function clearWorld() {
  for (const e of G.enemies || []) { scene.remove(e.grp); e.mat.dispose(); }
  for (const t of G.towers || []) { scene.remove(t.g); t.mat.dispose(); }
  for (const s of G.shots || []) scene.remove(s.m);
  G.enemies = []; G.towers = []; G.shots = []; G.queue = [];
  closeSheet();
}
// Feste Karte eines Levels: Ränder und Deko aus dem Seed, das Spielfeld aus der Vorlage
function levelMap(L) {
  let sx = CXI, bx = CXI; L.map.forEach((r, z) => [...r].forEach((ch, x) => { if (ch === 'S') sx = x; if (ch === 'B') bx = x; }));
  setSpawnBase(sx, bx); genMap(L.seed);
  L.map.forEach((r, z) => [...r].forEach((ch, x) => {
    const c = cells[z * W + x]; c.lv = 0; c.h = 1; c.paid = 0; c.type = { '.': 'g', r: 'r', c: 'c', 1: 'p', 2: 'p', S: 's', B: 'b' }[ch];
    if (c.type === 'p') { c.lv = +ch; c.h = HL[c.lv] / GY; }
  }));
}
function newGame(cmd, diff, tut = false, level = 0, seed = null) {
  clearWorld();
  Object.assign(G, freshState(cmd, diff)); G.tut = tut; G.level = level; G.maxWave = level ? LEVELS[level - 1].waves : tut ? 1 : 20;
  if (level) { const L = LEVELS[level - 1]; levelMap(L); G.seed = L.seed; G.crystals = L.cr + DIFF[diff].cr; }
  else { setSpawnBase(CXI, CXI); if (tut) tutMap(); else { G.seed = seed ?? (Math.random() * 1e9) | 0; genMap(G.seed); } }
  G.dist = bfs(); computeRoad(); rebuildTerrain(); rebuildPicks(); updateMaxLv(); terrainVer++; buildLandmarks();
  const c = CMDRS[cmd]; $('#ability .em').textContent = c.em; $('#ability .em').style.background = c.col; $('#ability small').textContent = c.ab;
  closeModal(); updateHud(); fitCamera();
  if (!tut && !level) toast('Tippe auf ein Feld, um zu bauen', 2.6);
  musMood('build');
}
function fitCamera() {
  const aspect = innerWidth / innerHeight, polar = aspect < 0.8 ? 0.62 : 0.74;
  camera.fov = aspect < 0.8 ? 38 : 32; camera.updateProjectionMatrix();
  const vf = camera.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * aspect);
  const halfW = W / 2 + (aspect < 0.8 ? 0.15 : 0.6), halfD = H / 2 + 0.6;
  const dW = halfW / Math.tan(hf / 2) + halfD * Math.sin(polar) * 0.6;
  const dH = (halfD * Math.cos(polar) + 1.1) / Math.tan(vf / 2) + halfD * Math.sin(polar) * 0.45;
  const dist = Math.max(dW, dH);
  controls.target.set(0, 0, aspect < 1 ? 0.5 : 0.2);
  camera.position.set(0, Math.cos(polar) * dist, Math.sin(polar) * dist).add(controls.target);
  controls.minDistance = 5; controls.maxDistance = Math.max(18, dist * 1.35);
  controls.update(); resize();
}
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const pr = renderer.getPixelRatio(); tiltH.uniforms.h.value = 1.4 / (w * pr); tiltV.uniforms.v.value = 1.4 / (h * pr);
  for (const ps of PS) ps.mat.uniforms.uScale.value = h * pr / (2 * Math.tan(camera.fov * Math.PI / 360));
}
let resizeT = 0;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { resize(); if (G.state === 'build' && G.wave === 0) fitCamera(); }, 120); });

// Miniaturbilder der Türme und Gegner für die Menüs
function makeThumbs() {
  let r;
  try { r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { return; }
  r.setPixelRatio(1); r.setSize(128, 128); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
  const s = new THREE.Scene(); s.add(new THREE.HemisphereLight('#fff6e8', '#8a6a50', 1.7)); const dl = new THREE.DirectionalLight('#fff', 2.3); dl.position.set(-2, 4, 3); s.add(dl);
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  const shot = (obj) => {
    s.add(obj); const b = new THREE.Box3().setFromObject(obj), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()).length();
    cam.position.set(c.x + sz * 0.78, c.y + sz * 0.62, c.z + sz * 1.2); cam.lookAt(c); r.render(s, cam);
    const url = r.domElement.toDataURL('image/png'); s.remove(obj); return url;
  };
  for (const k in TOWERS) { const m = towerModel(k, 2); m.head.rotation.y = 0.6; THUMB[k] = shot(m.g); }
  for (const k in ENEMIES) THUMB['e_' + k] = shot(mesh(ENEMIES[k].model));
  r.dispose(); try { r.forceContextLoss(); } catch { /* egal */ }
}

// ---------------------------------------------------------------- Hauptschleife
const pathDots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.07, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 2.2, 3.6), transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }), 60);
pathDots.frustumCulled = false; pathDots.renderOrder = 3; scene.add(pathDots);
function updatePathDots(time) {
  const L = G.roadList; let n = 0;
  if ((G.state === 'build' || G.state === 'cards') && L && L.length > 1) {
    const total = L.length - 1, sp = 0.55, off = (time * 1.6) % sp;
    for (let s = off; s < total && n < 60; s += sp) {
      const k = Math.floor(s), f = s - k, a = L[k], b = L[k + 1];
      _p.set(wx(a) + (wx(b) - wx(a)) * f, GY + 0.02, wz(a) + (wz(b) - wz(a)) * f);
      const fade = Math.min(1, s / 1.2, (total - s) / 1.2); _s.setScalar(Math.max(0.01, fade)); _m4.compose(_p, _q.identity(), _s); pathDots.setMatrixAt(n++, _m4);
    }
  }
  pathDots.count = n; pathDots.instanceMatrix.needsUpdate = true;
}
function update(dt) {
  if (G.state === 'wave') {
    G.waveT += dt;
    while (G.queue.length && G.queue[0].at <= G.waveT) spawnEnemy(G.queue.shift().type);
  }
  for (const e of G.enemies) if (e.alive) updateEnemy(e, dt);
  if (G.enemies.some((e) => !e.alive)) G.enemies = G.enemies.filter((e) => e.alive);
  for (const t of G.towers) {
    t.recoil = Math.max(0, (t.recoil || 0) - dt * 7);
    const d = TOWERS[t.type];
    if (d.eco) { if (Math.random() < dt * 3) GLOW.emit(t.g.position.x + rnd(-0.2, 0.2), topY(t.i) + 0.3, t.g.position.z + rnd(-0.2, 0.2), 0, rnd(0.4, 1), 0, 2.4, 1.2, 3.4, 0.1, 0.02, 0.9); continue; }
    const s = tStats(t); t.cd -= dt;
    if (d.reveal) { radarScan(t, s); t.yaw += dt * 1.4; continue; }
    if (d.pulse) { if (t.cd <= 0 && frostPulse(t, s)) t.cd = 1 / s.rate; continue; }
    const e = findTarget(t, s);
    if (e) {
      const ang = Math.atan2(e.pos.x - t.g.position.x, e.pos.z - t.g.position.z);
      let d = ang - t.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); t.yaw += d * Math.min(1, dt * 14);
      if (t.cd <= 0 && Math.abs(d) < 0.6) { fire(t, e, s); t.cd = 1 / s.rate; }
    } else if (t.type === 'tesla') t.yaw += dt * 0.5;
  }
  updateShots(dt);
  if (G.abilityCd > 0) G.abilityCd -= dt;
  if (G.overload > 0) G.overload -= dt;
  if (G.frost > 0) G.frost -= dt;
  if (G.state === 'wave' && !G.queue.length && !G.enemies.length) waveDone();
}
let last = performance.now(), time = 0, hudT = 0, fpsN = 0, fpsT = 0, lowStreak = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
  const running = !G.paused && (G.state === 'wave' || G.state === 'build');
  const sim = running ? dt * G.speed : 0;
  let rem = sim; while (rem > 1e-6) { const s = Math.min(rem, 1 / 45); update(s); rem -= s; }
  const fxdt = G.paused ? 0 : dt * (running ? G.speed : 1);
  for (const p of PS) p.update(fxdt); updateDebris(fxdt); updateRings(fxdt); updateTemp(fxdt);
  // Plateau-Animationen
  if (G.anims && G.anims.length) {
    for (const a of G.anims) { a.t = Math.min(1, a.t + dt * 2.4); const k = 1 - (1 - a.t) ** 3; const c = cells[a.i]; c.h = a.from + (a.to - a.from) * k; if (c.tower) c.tower.g.position.y = c.h * GY; }
    G.anims = G.anims.filter((a) => a.t < 1); rebuildTerrain(); if (!G.anims.length) rebuildPicks();
  }
  // Türme animieren
  for (const t of G.towers || []) {
    if (t.pop > 0) { t.pop -= dt; const k = Math.max(0, t.pop) / 0.4; t.g.scale.setScalar(TS * (1 + Math.sin(k * Math.PI) * 0.12)); }
    t.head.rotation.y = t.yaw; t.w.position.z = -t.recoil * 0.08;
    t.mat.emissiveIntensity = G.overload > 0 ? 0.35 + Math.sin(time * 12) * 0.15 : 0;
    if (t.dish) t.dish.rotation.z = time * 2.2;
    if (t.orb) { t.orb.scale.setScalar(1 + Math.sin(time * 5 + t.i) * 0.15); t.orb.position.y = TPL[TOWERS[t.type].weapon].h * TOWERS[t.type].ws + 0.12 + Math.sin(time * 2 + t.i) * 0.03; }
  }
  if (portal) {
    portal.material.opacity = 0.4 + Math.sin(time * 3) * 0.15; portal.rotation.y += dt * 0.6;
    if (Math.random() < dt * 14) { const a = rnd(0, 6.28); GLOW.emit(wx(SPAWN) + Math.cos(a) * 0.32, GY + 0.05, wz(SPAWN) + Math.sin(a) * 0.32, -Math.sin(a) * 0.4, rnd(0.6, 1.6), Math.cos(a) * 0.4, 2.6, 0.5, 1.6, 0.12, 0.02, 0.9); }
    const fm = fortress.userData.mat; fortress.userData.hit = Math.max(0, (fortress.userData.hit || 0) - dt); fm.emissiveIntensity = fortress.userData.hit * 1.4;
    const pa = flag.geometry.attributes.position, b = flag.userData.base;
    for (let k = 0; k < pa.count; k++) { const x = b[k * 3]; pa.setZ(k, Math.sin(time * 5 + x * 9) * 0.05 * x * 2.5); }
    pa.needsUpdate = true;
  }
  if (selMarker && selMarker.visible) selMarker.scale.setScalar(1 + Math.sin(time * 5) * 0.04);
  updatePathDots(time);
  // Kamera
  camera.position.sub(shakeOff);
  controls.update();
  const tg = controls.target; const cx = THREE.MathUtils.clamp(tg.x, -W / 2, W / 2), cz = THREE.MathUtils.clamp(tg.z, -H / 2, H / 2);
  if (cx !== tg.x || cz !== tg.z) { camera.position.x += cx - tg.x; camera.position.z += cz - tg.z; tg.x = cx; tg.z = cz; }
  const camD = camera.position.distanceTo(tg); scene.fog.near = camD + 6; scene.fog.far = camD + 38;
  shakeAmt = Math.max(0, shakeAmt - dt * 1.6);
  shakeOff.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(shakeAmt * shakeAmt * 0.6);
  camera.position.add(shakeOff);
  updateFloat(dt);
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('#toast').classList.remove('show'); }
  if (tipT > 0) { tipT -= dt; if (tipT <= 0) hideTip(); }
  hudT -= dt; if (hudT <= 0 && G.state === 'wave') { hudT = 0.25; updateHud(); }
  if (G.cmd) hudFrame();
  if (TUT.on) tutTick(time);
  if (!modal.classList.contains('scr')) render(); // Hauptmenü und Landkarte decken alles ab
  // automatische Grafikanpassung bei Ruckeln
  fpsN++; fpsT += dt;
  if (fpsT > 2.5) {
    const fps = fpsN / fpsT; fpsN = 0; fpsT = 0;
    if (running && fps < 28 && quality !== 'niedrig' && !location.search.includes('noauto')) { lowStreak++; if (lowStreak >= 2) { quality = quality === 'hoch' ? 'mittel' : 'niedrig'; store.set('q', quality); applyQuality(); toast('Grafik reduziert für flüssigeres Spiel'); lowStreak = 0; } } else lowStreak = 0;
  }
}

// ---------------------------------------------------------------- Los geht's
(async () => {
  try {
    await loadAll();
    $('#ldTxt').textContent = 'Baue die Wüste …';
    buildFloor();
    const caps = { tile: 820 };
    for (const n of ['tile', 'tile-straight', 'tile-corner-round', 'tile-end-round', 'tile-spawn-end', 'tile-rock', 'tile-crystal', 'detail-rocks', 'detail-rocks-large', 'detail-tree', 'detail-tree-large', 'detail-crystal', 'detail-crystal-large', 'detail-dirt', 'detail-dirt-large']) instLayer(n, caps[n] || 140);
    initMarkers(); makeThumbs();
    Object.assign(G, freshState('vega'));
    G.seed = 12345; genMap(G.seed); G.dist = bfs(); computeRoad(); rebuildTerrain(); rebuildPicks(); updateMaxLv(); terrainVer++; buildLandmarks();
    applyQuality(); fitCamera();
    requestAnimationFrame((t) => { last = t; frame(t); });
    mainMenu();
    $('#loading').style.opacity = '0'; setTimeout(() => $('#loading').remove(), 600);
  } catch (err) {
    console.error(err); $('#loading').classList.add('err'); $('#ldTxt').textContent = 'Laden fehlgeschlagen: ' + (err && err.message ? err.message : err);
  }
})();
window.__dw = { update, waveDone, showCards, G, startWave, spawnEnemy, openSheet, cells: () => cells, TOWERS, useAbility, orbital, canBlock, camera, controls, scene, render, startPlace, movePlace, confirmPlace, cancelPlace, losClear, tStats, sellValue, findTarget, terrainChanged, tap, pick, TUT, tutStart, tutGo, settingsMenu, cxz, MUSIC, MUS, musSync, SND, handleBack, LEVELS, levelWave, makeWave, startGame, mainMenu, mapScreen, levelDialog, saveGame, loadGame, victory, gameOver, prog, setStars, ENEMIES, hurt, effWave };
