# Dünenwacht – Projektnotizen für Claude Code

3D-Tower-Defense im Browser mit Three.js r170. Die Stimmung ist an Tower Dominion (Steam) angelehnt, die Umsetzung ist aber eigenständig. Die 3D-Modelle stammen aus dem Kenney Tower Defense Kit 2.0 (CC0) und sind umgefärbt: Wüste, blaue Türme, rote UFOs.

## Zusammenarbeit mit Krigu

- Antworte auf Deutsch.
- Ändere nichts ohne Krigus ausdrückliches OK. Bei Unklarheiten lieber nachfragen.
- Größere Änderungen zuerst kurz beschreiben, dann umsetzen.
- Nach jeder Änderung das Spiel im Browser starten und prüfen, ob es ohne Fehler lädt.
- Nichts als erledigt melden, was nicht getestet ist.
- Kurz antworten. Lange Erklärungen sind für Krigu anstrengend.

## Ziel und Veröffentlichung

- Ziel ist eine Handy-App (iPhone und Android), umgesetzt wie bei Krigus Budgetkompass als installierbare Web-App: `manifest.webmanifest`, Service Worker `sw.js` (offline spielbar), App-Symbole `icon-*.png`. Der PC läuft über denselben Link mit, eine eigene PC-Version ist nicht geplant.
- App-Bilder: Krigus Quellbilder liegen in `art/` (`symbol-quelle.jpg` quadratisch, `startbild-quelle.jpg` Hochformat 9:16, beide mit Gemini gemacht, laut Krigu vorerst Beispielbilder). `python3 tools/make_images.py` erzeugt daraus `icon-*.png`, `startbild.jpg` (Ladebildschirm) und `splash/*.jpg` (iPhone-Startbilder, die passenden `<link rel="apple-touch-startup-image">` stehen in `index.html`). Neues Bild: Datei in `art/` ersetzen, Skript laufen lassen, danach `make_sw.py`. `art/` und `splash/` stehen nicht im Offline-Speicher.
- Nach jeder Änderung an Spieldateien `python3 tools/make_sw.py` ausführen. Das schreibt `sw.js` mit der Dateiliste und einer neuen Prüfsumme neu.
- Schriften liegen lokal in `fonts/` (SIL OFL), damit nichts von Google geladen wird.
- Online über GitHub Pages: https://krigu87.github.io/Duenenwacht-TD/ (Zweig `main`, Hauptordner; `.nojekyll` schaltet Jekyll ab).
- Lizenz: PolyForm Noncommercial 1.0.0, Urheber «Krigu87» (siehe `LICENSE` und README). Spielen und Teilen erlaubt, Verkaufen nicht.
- Ohne Werbung und ohne Kaufpreis. Falls es später in einen Store kommt, dann höchstens in den Google Play Store (einmalig 25 USD), nicht in den App Store (99 USD pro Jahr).

## Starten

ES-Module funktionieren nicht über `file://`, deshalb braucht es einen lokalen Webserver:

```bash
python3 -m http.server 8000
# dann http://localhost:8000 öffnen
```

- `?noauto` an der URL schaltet die automatische Grafikreduktion aus (praktisch für Tests).
- `window.__dw` ist ein Debug-Zugang in der Browser-Konsole (G = Spielzustand, startWave, spawnEnemy, openSheet, update, useAbility, startPlace, movePlace, confirmPlace, losClear, sellValue, findTarget, …).

## Aufbau

- `index.html`: HUD, Bottom-Sheet zum Bauen, Menüs (CSS und HTML) und die Import-Map für Three.js.
- `game.js`: die ganze Spiellogik, in Abschnitte gegliedert:
  - Daten: `TOWERS`, `ENEMIES`, `CMDRS` (Kommandanten), `CARDS` (Verbesserungskarten), `makeWave()`, `hpMul()`, `DIFF`
  - Renderer, Szene, Licht, Nachbearbeitung (Bloom, Tilt-Shift), Grafikstufen `QUAL`
  - Partikel und Effekte: `PSystem`, `debris`, `ring`, `bolt`, `tracer`, `boom`, `dust`
  - Ton: WebAudio-Synthese in `sfx()`, keine Audiodateien
  - Laden: `MODELS`, `prep()` (fügt die Teile eines Modells zusammen und weist Materialien zu)
  - Karte: `genMap()`, Feldtypen `g` Sand, `p` Plateau, `r` Felsen, `c` Kristallader, `s` Portal, `b` Festung; jedes Feld hat `lv` (Plateau-Stufe 0–3) und `paid` (selbst bezahlte Stufen); `bfs()` Abstandsfeld zur Festung, `flowNext()`, `routeList()`, `computeRoad()`, `rebuildTerrain()` und `putColumn()` (InstancedMesh, Plateaus als gestapelte Stufen), Höhen in `HL`
  - Sichtlinie: `losClear()` und `updateMaxLv()`
  - Türme: `towerModel()`, `tStats()`, `findTarget()` (mit Sichtlinie), `fire()`
  - Gegner: `spawnEnemy()`, `updateEnemy()`, `hurt()`, `kill()`, `leak()`
  - Wellen: `startWave()`, `waveDone()`, `showCards()`
  - Einstellungen: `settingsMenu()` (Musik `SET.musOn`/`SET.musVol`, Geräusche `SND.on`/`SND.vol`, Vibration `SET.vib` über `vib()`, nur wenn `canVib`)
  - Musik: `MUSIC` (Listen `menu`, `build`, `wave` mit Pfaden in `music/`; bisher nur `music/menu-1.mp3` von Krigu, Metadaten entfernt), `musMood()`, `musSync()`. Läuft über WebAudio (Lautstärke auf dem iPhone), startet erst nach dem ersten Antippen. Fehlt eine Liste, laufen die Menü-Lieder weiter. Der Service Worker liefert Musik ohne Netz stückweise (Range) aus dem Speicher.
  - Info-Fenster: `TIPS` und `showTip()`, erscheinen beim Antippen der Anzeigen oben.
  - Zurück-Taste (Android): `armBack()` legt zwei Einträge im Verlauf an (nur nach einem Antippen, sonst überspringt Chrome sie), `handleBack()` schließt der Reihe nach Info-Fenster, Zielwahl, Fenster (Knopf mit `data-back`), Bauvorschau, Baumenü, sonst öffnet es die Pause.
  - Tutorial: `tutMap()` (feste Übungskarte), `TUT_STEPS` (Schritte mit Text, blinkenden Feldern `mk`, leuchtenden Knöpfen `hl`, erlaubten Feldern `tap` und Aktionen `act`), `tutStart()`, `tutTick()` (läuft jedes Bild), `tutFinish()`. `G.tut` markiert den Übungseinsatz (Übungswelle mit 4 Spähern). Gespeichert wird nur `dw_tutDone`.
  - Bedienung: `openSheet()`, Bauvorschau `startPlace()` / `movePlace()` / `renderPlace()` / `confirmPlace()` / `cancelPlace()`, Reichweitenanzeige `showRange()`, `sellValue()`, der Klick-Handler (build, pok, pcancel, raise, lower, upgrade, sell), HUD, Menüs
  - Hauptschleife: `frame()` und `update()`
- `lib/`: Three.js r170 (MIT-Lizenz) und die benötigten Zusatzmodule
- `models/`: GLB-Modelle; `Textures/desert.png`, `tower.png` und `enemy.png` sind umgefärbte Versionen von `colormap.png`
- `tools/recolor.py`: erzeugt die umgefärbten Texturen neu (braucht Pillow: `pip install pillow`)

## Spielregeln (Stand jetzt)

- Spielfeld 9 × 15 Felder, Portal oben, Festung unten. Jede Karte hat 12 Felsen, 4 Kristalladern und 2 Gruppen natürlicher Plateaus (je 2–3 Felder, Stufe 1). Felsen und Kristalladern lassen sich nicht verändern.
- Bodengegner folgen dem kürzesten Weg zur Festung (die markierte Route). Der Weg darf nie ganz versperrt werden.
- Umleiten geht nur mit Plateaus: Türme dürfen nicht auf ein Feld der aktuellen Route gebaut werden, neben die Route schon (auf Sand oder Plateaus). Ein Turm auf Sand blockiert sein Feld, ändert die aktuelle Route aber nie.
- Plateaus: bis zu 3 Stufen (Oberkanten 0.9 / 1.4 / 1.9). Jede Stufe kostet 1 Terraform-Ladung und 10 Kristalle. Start mit 5 Ladungen, pro Welle 2 dazu.
  - Absenken einer selbst gebauten Stufe erstattet Ladung und Kristalle. Natürliche Plateaus (von der Karte erzeugt, immer Stufe 1) abzusenken kostet 1 Ladung und bringt nichts zurück.
  - Steht ein Turm auf dem Feld, kann es weder erhöht noch abgesenkt werden.
  - Türme auf Plateaus: Stufe 1 +30 % Reichweite, jede weitere Stufe +15 % (Stufe 2 +45 %, Stufe 3 +60 %). Die Karte „Höhenvorteil“ gibt zusätzlich +15 % Reichweite und Schaden auf jedem Plateau.
- Sichtlinie: Ein Plateau, das höher ist als der Standplatz eines Turms, verdeckt alles dahinter. Das gilt nur für Bodenziele, Flieger sind immer sichtbar. Gleich hohe oder tiefere Felder verdecken nichts.
- Reichweitenanzeige (Kreis am Boden): blaue Fläche und blauer Rand = trifft; rote Fläche = Bodenziele verdeckt. Der Rand ist dort rot gestrichelt, wenn der Turm Flieger treffen kann, und offen bei der Kanone (trifft dort nichts).
- Turmbau mit Vorschau: Turm im Baumenü wählen, dann erscheint ein halbdurchsichtiger Turm mit Reichweite. Antippen eines anderen Feldes verschiebt die Vorschau. Gebaut und bezahlt wird erst mit dem Haken, das Kreuz bricht ab.
- Türme: Speerwerfer 50, Kanone 80 (nur Bodenziele, Flächenschaden), Gatling 100, Teslaturm 130 (Kettenblitz). Stufe 2 und 3 kosten 90 % und 150 % des Grundpreises.
- Verkauf: Alles, was in der laufenden Bauphase (seit dem letzten Wellenstart) in einen Turm investiert wurde, gibt es zu 100 % zurück, den Rest zu 70 %. Wer während einer Welle baut, bekommt 70 %.
- Festung: 20 Leben. Gegner greifen nicht an, sondern kosten Leben, wenn sie die Festung erreichen (Mutterschiff 6, Panzer 2, alle anderen 1).
- Sammler (75) nur auf Kristalladern, bringt nach jeder Welle Kristalle.
- Gegner: Späher, Schwärmer, Panzer (mit Panzerung), Jäger (Flieger, fliegt direkt zur Festung), Mutterschiff (Boss alle 5 Wellen).
- Lebenspunkte der Gegner wachsen mit `hpMul(n) = 1 + 0.22·(n−1) + 0.017·(n−1)²`, dazu die Schwierigkeit Leicht, Normal oder Schwer.
- 20 Wellen, danach Endlosmodus. Nach jeder Welle wählt man 1 von 3 Verbesserungskarten.
- Kommandanten: Vega (Orbitalschlag), Brix (Überladung), Nox (Frostwelle), jeweils mit einem passiven Bonus.
- Tutorial: Beim ersten «Einsatz starten» kommt ein Tutorial auf einer festen Übungskarte (20 kurze Schritte, rund 2 Minuten, inklusive Leben der Festung und der Fähigkeit des gewählten Kommandanten, die man in der Übungswelle ausprobiert). Während des Tutorials ist nur der gerade erklärte Schritt erlaubt. «Überspringen» oder «Los geht’s» startet direkt den richtigen Einsatz. Wiederholen über das Zahnrad im Startmenü.
- Einstellungen: Zahnrad im Startmenü, «Einstellungen» im Pausenmenü. Die Grafik-Auswahl steht nur noch dort (Krigu: vorerst so lassen, «Niedrig» sieht für ihn fast besser aus als «Hoch»).
- Pausenmenü: Weiter, Einstellungen, Einsatz beenden (mit Rückfrage durch zweites Antippen).

## Offene Wünsche von Krigu (noch NICHT umsetzen, Krigu entscheidet)

- Festung eventuell mit Lebenspunkten (HP) statt 20 Leben. Noch nicht entschieden.
- Reichweite eventuell als leuchtende oder umrandete Felder statt als Kreis anzeigen. Geschmackssache, vorerst bleibt der Kreis.
- Baumenü kleiner machen (Krigus Wunsch vom 2026-12-09, das Bottom-Sheet verdeckt auf dem Handy fast das ganze Spielfeld). Vorschlag: schmale Leiste über Fähigkeit und Wellenknopf mit allen Türmen nebeneinander (seitlich wischbar), nach der Wahl eine kurze Zeile mit Beschreibung, Werten und ✓/✕, bei bestehenden Türmen Ausbauen/Verkaufen. Noch nicht freigegeben.
- Hintergrundmusik: Krigu macht eigene Lieder mit Suno (bezahltes Abo), Retro-Spielmusik, kein Elektro. Weitere Lieder (auch für Bauphase und Welle) folgen.
- Klassisches Hauptmenü (Wunsch vom 2026-12-09): Startbild als Hintergrund, Menümusik, Knöpfe wie Spiel fortsetzen (braucht Speicherstand), Neues Spiel, Einstellungen. «Spiel beenden» geht in einer Web-App nicht per Knopf. Noch nicht freigegeben.
- Grafik: Krigu ist unsicher, ob Grafikstufen nötig sind; «Hoch» wirkt durch Leuchten (Bloom) und Miniatur-Unschärfe (Tilt-Shift) dunstiger als «Niedrig». Vorerst bleibt es so.
- Verschiedene Level oder Kartentypen. Bisher erzeugt jeder Einsatz eine zufällige Karte.
- Graben unter Sandniveau ist ausdrücklich nicht gewünscht.
- Weitere Änderungen an den Spielregeln folgen.

## Bekannte Punkte

- Auf echten Handys ist die Leistung noch nicht getestet, getestet wurde nur mit Software-Rendering. Bei unter 28 FPS schaltet das Spiel die Grafik automatisch herunter.
- Die Balance wurde mit einem einfachen Bot geprüft: Wer den Weg nicht mit Plateaus verlängert, bekommt ab etwa Welle 14 Probleme. Das war vor den Plateau-Stufen, der Sichtlinie, dem Bauverbot auf der Route und den zusätzlichen Felsen; seither nicht neu geprüft.
- Für eine Veröffentlichung als claude.ai-Artifact müssen die `.glb`-Dateien in eine JavaScript-Datei (Base64) verpackt werden, weil der Artifact-Server keine `.glb` ausliefert.
