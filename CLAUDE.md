# Dünenwacht – Projektnotizen für Claude Code

3D-Tower-Defense im Browser mit Three.js r170. Die Stimmung ist an Tower Dominion (Steam) angelehnt, die Umsetzung ist aber eigenständig. Die 3D-Modelle stammen aus dem Kenney Tower Defense Kit 2.0 (CC0) und sind umgefärbt: Wüste, blaue Türme, rote UFOs.

## Zusammenarbeit mit Krigu

- Antworte auf Deutsch.
- Ändere nichts ohne Krigus ausdrückliches OK. Bei Unklarheiten lieber nachfragen.
- Größere Änderungen zuerst kurz beschreiben, dann umsetzen.
- Nach jeder Änderung das Spiel im Browser starten und prüfen, ob es ohne Fehler lädt.
- Nichts als erledigt melden, was nicht getestet ist.

## Starten

ES-Module funktionieren nicht über `file://`, deshalb braucht es einen lokalen Webserver:

```bash
python3 -m http.server 8000
# dann http://localhost:8000 öffnen
```

- `?noauto` an der URL schaltet die automatische Grafikreduktion aus (praktisch für Tests).
- `window.__dw` ist ein Debug-Zugang in der Browser-Konsole (G = Spielzustand, startWave, spawnEnemy, openSheet, update, useAbility, …).

## Aufbau

- `index.html`: HUD, Bottom-Sheet zum Bauen, Menüs (CSS und HTML) und die Import-Map für Three.js.
- `game.js`: die ganze Spiellogik, in Abschnitte gegliedert:
  - Daten: `TOWERS`, `ENEMIES`, `CMDRS` (Kommandanten), `CARDS` (Verbesserungskarten), `makeWave()`, `hpMul()`, `DIFF`
  - Renderer, Szene, Licht, Nachbearbeitung (Bloom, Tilt-Shift), Grafikstufen `QUAL`
  - Partikel und Effekte: `PSystem`, `debris`, `ring`, `bolt`, `tracer`, `boom`, `dust`
  - Ton: WebAudio-Synthese in `sfx()`, keine Audiodateien
  - Laden: `MODELS`, `prep()` (fügt die Teile eines Modells zusammen und weist Materialien zu)
  - Karte: `genMap()`, Feldtypen `g` Sand, `p` Plateau, `r` Felsen, `c` Kristallader, `s` Portal, `b` Festung; `bfs()` Abstandsfeld zur Festung, `flowNext()`, `computeRoad()`, `rebuildTerrain()` (InstancedMesh)
  - Türme: `towerModel()`, `tStats()`, `findTarget()`, `fire()`
  - Gegner: `spawnEnemy()`, `updateEnemy()`, `hurt()`, `kill()`, `leak()`
  - Wellen: `startWave()`, `waveDone()`, `showCards()`
  - Bedienung: `openSheet()` und der Klick-Handler darunter (build, raise, lower, upgrade, sell), HUD, Menüs
  - Hauptschleife: `frame()` und `update()`
- `lib/`: Three.js r170 (MIT-Lizenz) und die benötigten Zusatzmodule
- `models/`: GLB-Modelle; `Textures/desert.png`, `tower.png` und `enemy.png` sind umgefärbte Versionen von `colormap.png`
- `tools/recolor.py`: erzeugt die umgefärbten Texturen neu (braucht Pillow: `pip install pillow`)

## Spielregeln (Stand jetzt)

- Spielfeld 9 × 15 Felder, Portal oben, Festung unten.
- Bodengegner folgen dem kürzesten Weg zur Festung. Türme und Plateaus blockieren Felder, der Weg darf aber nie ganz versperrt werden.
- Plateau: kostet 1 Terraform-Ladung und 10 Kristalle, gibt Türmen darauf +30 % Reichweite. Pro Welle gibt es 2 Ladungen dazu. Abtragen erstattet beides.
- Türme: Speerwerfer 50, Kanone 80 (nur Bodenziele, Flächenschaden), Gatling 100, Teslaturm 130 (Kettenblitz). Stufe 2 und 3 kosten 90 % und 150 % des Grundpreises. Verkauf bringt 70 % zurück.
- Sammler (75) nur auf Kristalladern, bringt nach jeder Welle Kristalle.
- Gegner: Späher, Schwärmer, Panzer (mit Panzerung), Jäger (Flieger, fliegt direkt zur Festung), Mutterschiff (Boss alle 5 Wellen).
- Lebenspunkte der Gegner wachsen mit `hpMul(n) = 1 + 0.22·(n−1) + 0.017·(n−1)²`, dazu die Schwierigkeit Leicht, Normal oder Schwer.
- 20 Wellen, danach Endlosmodus. Nach jeder Welle wählt man 1 von 3 Verbesserungskarten.
- Kommandanten: Vega (Orbitalschlag), Brix (Überladung), Nox (Frostwelle), jeweils mit einem passiven Bonus.

## Offene Wünsche von Krigu (noch NICHT umsetzen, Krigu entscheidet)

- Turmbau: Beim Antippen eines Turms im Baumenü wird er sofort gebaut. Krigu möchte vorher den Radius sehen.
  - Option A: Bau erst nach Bestätigung mit Haken oder Kreuz.
  - Option B: Türme, die vor dem nächsten Wellenstart gebaut wurden, können zu 100 % zurückverkauft werden.
- Weitere Änderungen an den Spielregeln folgen.

## Bekannte Punkte

- Auf echten Handys ist die Leistung noch nicht getestet, getestet wurde nur mit Software-Rendering. Bei unter 28 FPS schaltet das Spiel die Grafik automatisch herunter.
- Die Balance wurde mit einem einfachen Bot geprüft: Wer den Weg nicht mit Plateaus verlängert, bekommt ab etwa Welle 14 Probleme.
- Für eine Veröffentlichung als claude.ai-Artifact müssen die `.glb`-Dateien in eine JavaScript-Datei (Base64) verpackt werden, weil der Artifact-Server keine `.glb` ausliefert.
