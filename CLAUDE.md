# Dünenwacht – Projektnotizen für Claude Code

3D-Tower-Defense als installierbare Handy-App (Web-App) mit Three.js r170. Krigu will nicht, dass es «Browserspiel» genannt wird. Die Stimmung ist an Tower Dominion (Steam) angelehnt, die Umsetzung ist aber eigenständig. Die 3D-Modelle stammen aus dem Kenney Tower Defense Kit 2.0 (CC0) und sind umgefärbt: Wüste, blaue Türme, rote UFOs.

## Zusammenarbeit mit Krigu

- Antworte auf Deutsch.
- Ändere nichts ohne Krigus ausdrückliches OK. Bei Unklarheiten lieber nachfragen.
- Größere Änderungen zuerst kurz beschreiben, dann umsetzen.
- Nach jeder Änderung das Spiel im Browser starten und prüfen, ob es ohne Fehler lädt.
- Nichts als erledigt melden, was nicht getestet ist.
- Kurz antworten. Lange Erklärungen sind für Krigu anstrengend.

## Ziel und Veröffentlichung

- Ziel ist eine Handy-App (iPhone und Android), umgesetzt wie bei Krigus Budgetkompass als installierbare Web-App: `manifest.webmanifest`, Service Worker `sw.js` (offline spielbar), App-Symbole `icon-*.png`. Der PC läuft über denselben Link mit, eine eigene PC-Version ist nicht geplant.
- App-Bilder: Krigus Quellbilder liegen in `art/` (alle mit Gemini gemacht): `symbol-quelle.jpg` quadratisch, `startbild-quelle.jpg` Hochformat 9:16, beide seit 2026-12-10 mit allen vier Welten (Wüste, Wald, Eis, Lava), laut Krigu so fertig. Dazu je Welt ein Landkarten-Bild `karte-<welt>-quelle.jpg` (bisher nur `karte-wueste-quelle.jpg`, 1125 × 2000). `python3 tools/make_images.py` erzeugt daraus `icon-*.png`, `startbild.jpg` (Hauptmenü und Ladebildschirm), `karte-<welt>.jpg` (unbeschnitten) und `splash/*.jpg` (iPhone-Startbilder, die passenden `<link rel="apple-touch-startup-image">` stehen in `index.html`). Neues Bild: Datei in `art/` ersetzen, Skript laufen lassen, danach `make_sw.py`. `art/` und `splash/` stehen nicht im Offline-Speicher.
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

- `?noauto` an der URL schaltet die automatische Auflösungsreduktion aus (praktisch für Tests).
- `window.__dw` ist ein Debug-Zugang in der Browser-Konsole (G = Spielzustand, startWave, spawnEnemy, openSheet, update, useAbility, startPlace, movePlace, confirmPlace, losClear, sellValue, findTarget, LEVELS, levelWave, startGame, mainMenu, mapScreen, saveGame, loadGame, prog, setStars, …).
- Balance-Test: Ein Bot-Skript (Playwright) ruft `__dw.update()` direkt in einer Schleife auf (mit `G.paused = true`, damit `frame()` nicht mitsimuliert), baut mit `startPlace`/`confirmPlace`, erhöht Plateaus über den Knopf im Baumenü und wählt Karten per Klick.

## Aufbau

- `index.html`: HUD, Bauleiste `#sheet`, Menüs, Hauptmenü, Landkarte und Level-Fenster (CSS und HTML) und die Import-Map für Three.js.
- `game.js`: die ganze Spiellogik, in Abschnitte gegliedert:
  - Daten: `TOWERS` (mit `short` für die Leiste, `tex` für umgefärbte Variante, `unlock` = ab welchem Level), `COMBAT`, `towerOk()`, `ENEMIES` (mit `tex`, `stealth`, `final`, `spawns`), `CMDRS` (Kommandanten), `CARDS` (Verbesserungskarten, `tw` = nur wenn dieser Turm verfügbar), `makeWave()`, `hpMul()`, `DIFF`, `BAL` (Balance-Stellschrauben der Level)
  - Level: `LEVELS` (10 Wüsten-Level: `name`, `waves`, `d` = Stärke `[erste Welle, letzte Welle]` für Anzahl und `hpMul`, `cr` = Startkristalle, `pool` = erlaubte Gegner, `intro` = neuer Gegner in Welle 2, `boss` in der letzten Welle, `seed`, `text`, `map` mit 15 Zeilen aus `S` Portal, `B` Festung, `r` Felsen, `c` Kristallader, `1`/`2` Plateau, `.` Sand), `levelWave(L, n)` (wenige feste Regeln), `lvE(L, n)` (Stärke steigt von `d[0]` bis `d[1]`), `effWave()` = `lvE` im Level, sonst die Wellennummer, `lvHp(L, n)` = `BAL.h0 · BAL.g^(n−1)` (zusätzlicher Lebenspunkte-Faktor pro Welle, Bosse nur hoch `BAL.boss`), `lvTough()` (Fähigkeiten der Kommandanten wachsen damit mit), `levelMap()`. Die Karten sind von Hand gebaut: Felswände und Plateau-Rücken mit Lücken auf wechselnden Seiten erzwingen den kurvigen Weg. Portal und Festung können je Level in einer anderen Spalte stehen: `SPAWN`/`BASE` sind `let`, gesetzt mit `setSpawnBase()`.
  - Sterne: `STARS` (Leicht 1, Normal 2, Schwer 3), `GATE = {6: 7, 10: 15}` (benötigte Sterne), `prog()`, `starSum()`, `lvOpen()`, `setStars()`; gespeichert in `dw_prog` als `{wueste: [10 Zahlen]}`.
  - Renderer, Szene, Licht. Keine Nachbearbeitung mehr (Bloom und Tilt-Shift entfernt, Wunsch von Krigu). `GFX` = Auflösung und Schattengröße; Stufe 0 ist Standard, bei unter 28 FPS geht es still eine Stufe herunter (`dw_gfx`). Keine Grafik-Einstellung.
  - Partikel und Effekte: `PSystem`, `debris`, `ring`, `bolt`, `tracer`, `boom`, `dust`
  - Ton: WebAudio-Synthese in `sfx()`, keine Audiodateien
  - Laden: `MODELS`, `prep()` (fügt die Teile eines Modells zusammen und weist Materialien zu)
  - Karte: `genMap()`, Feldtypen `g` Sand, `p` Plateau, `r` Felsen, `c` Kristallader, `s` Portal, `b` Festung; jedes Feld hat `lv` (Plateau-Stufe 0–3) und `paid` (selbst bezahlte Stufen); `bfs()` Abstandsfeld zur Festung, `flowNext()`, `routeList()`, `computeRoad()`, `rebuildTerrain()` und `putColumn()` (InstancedMesh, Plateaus als gestapelte Stufen), Höhen in `HL`
  - Sichtlinie: `losClear()` und `updateMaxLv()`
  - Türme: `towerModel()`, `towerMat()`, `tStats()` (auch `slow`, `corrode`), `findTarget()` (mit Sichtlinie, getarnte Gegner nur mit `revealT > 0`), `fire()`, `frostPulse()`, `radarScan()`, `slowDown()` (der stärkste Bremseffekt zählt)
  - Gegner: `spawnEnemy(type, from)` (`from` = Boss, der Raser absetzt; gepanzerte Gegner bekommen in `e.arm` eine Panzerungsanzeige: Schild `shieldGeo` und Leiste, Länge = (Panzerung − Säure) / Panzerung, verschwindet bei 0 mit kleinem Effekt), `updateEnemy()`, `hurt()` (Panzerung minus Säure `e.corr` minus Karte, Radar-Markierung `G.mods.mark`), `kill()`, `leak()`
  - Wellen: `startWave()` (speichert vorher), `waveDone()` (Sieg bei `G.maxWave`), `showCards()` (`G.cardsDue`, damit die Kartenwahl auch nach dem Laden kommt)
  - Menüs: `openModal()` (Fenster über dem Spiel), `openScreen()` (ganzer Bildschirm, `#modal.scr`, dann wird die 3D-Szene nicht gezeichnet), `mainMenu()`, `mapScreen()` (Bild `MAP_IMG` = `karte-wueste.jpg`, Stationen `MAP_PTS` in Prozent des Bildes auf den Haltepunkten; das Bild bleibt immer ganz sichtbar und unverzerrt, die Knöpfe werden auf kleinen Handys mit dem Bild kleiner, CSS `.mbox`/`.mimg` mit Container-Einheiten), `levelDialog(n)` (n = 0 freies Spiel), `startGame()`, `pauseMenu()`, `gameOver()`, `victory()` (Sterne)
  - Speichern: `saveGame()` (nur in der Bauphase, nicht im Tutorial; vor jeder Welle, beim Verlassen, bei `pagehide`), `loadGame()`, `clearSave()`; ein Speicherplatz `dw_save`. Bei Sieg oder Niederlage wird er gelöscht.
  - Einstellungen: `settingsMenu()` (Musik `SET.musOn`/`SET.musVol`, Geräusche `SND.on`/`SND.vol`, Vibration `SET.vib` über `vib()`, nur wenn `canVib`)
  - Musik: `MUSIC` (Listen `menu`, `build`, `wave` mit Pfaden in `music/`; bisher nur `music/menu-1.mp3` von Krigu, Metadaten entfernt), `musMood()`, `musSync()`. Läuft über WebAudio (Lautstärke auf dem iPhone), startet erst nach dem ersten Antippen. Fehlt eine Liste, laufen die Menü-Lieder weiter. Der Service Worker liefert Musik ohne Netz stückweise (Range) aus dem Speicher.
  - Info-Fenster: `TIPS` und `showTip()`, erscheinen beim Antippen der Anzeigen oben.
  - Zurück-Taste (Android): `armBack()` legt zwei Einträge im Verlauf an (nur nach einem Antippen, sonst überspringt Chrome sie), `handleBack()` schließt der Reihe nach Info-Fenster, Zielwahl, Fenster (Knopf mit `data-back`), Bauvorschau, Baumenü, sonst öffnet es die Pause.
  - Tutorial: `tutMap()` (feste Übungskarte), `TUT_STEPS` (Schritte mit Text, blinkenden Feldern `mk`, leuchtenden Knöpfen `hl`, erlaubten Feldern `tap` und Aktionen `act`), `tutStart()`, `tutTick()` (läuft jedes Bild), `tutFinish()`. `G.tut` markiert den Übungseinsatz (Übungswelle mit 4 Spähern). Gespeichert wird nur `dw_tutDone`.
  - Bauleiste: `setSheet()` (zeichnet nur neu, wenn sich das HTML ändert, und behält die Wischposition), `barHtml()` (alle freigeschalteten Türme nebeneinander, dazu Plateau/Erhöhen/Absenken; Plateau-Knöpfe stehen immer vorne links, Krigu fand wechselnde Seiten verwirrend), `statItems()`, `openSheet()`, Bauvorschau `startPlace()` / `movePlace()` / `renderPlace()` / `confirmPlace()` / `cancelPlace()`, `addTower()` (Bauen und Laden), Reichweitenanzeige `showRange()`, `sellValue()`, der Klick-Handler (build, pok, pcancel, raise, lower, upgrade, sell), HUD
  - Hauptschleife: `frame()` und `update()`
- `lib/`: Three.js r170 (MIT-Lizenz) und die benötigten Zusatzmodule
- `models/`: GLB-Modelle; `Textures/desert.png`, `tower.png` und `enemy.png` sind umgefärbte Versionen von `colormap.png`. Dazu Varianten für die neuen Türme (`tower-frost/-saeure/-radar.png`) und Gegner (`enemy-gelb/-stahl/-violett/-boss.png`), geladen in `MAT.tv` und `MAT.ev`.
- `tools/recolor.py`: erzeugt die umgefärbten Texturen neu (braucht Pillow: `pip install pillow`)

## Spielregeln (Stand jetzt)

- Hauptmenü: Fortsetzen (nur mit Speicherstand), Spielen (Landkarte), Freies Spiel, Zahnrad. Landkarte: Krigus Bild, 10 Stationen am Weg von der Burg (unten) hinauf zum Schlachtschiff (oben), Level 5 (Mutterschiff, Absturzkrater daneben) und 10 (Schlachtschiff) als Boss-Stationen. Vor dem Start ein Fenster mit Schwierigkeit (= Sterne) und Kommandant.
- Level (Stand 2026-12-10, Krigu testet noch): Wellen 12, 13, 15, 16, 18, 19, 21, 22, 24, 25. Wege (Länge in Feldern): 1 S-Form (26), 2 Zickzack (34), 3 Hochebene mit Plateau-Rücken (34), 4 Serpentine (39), 5 Mäander in Längsbahnen (40), 6 Zickzack mit Engstellen (31), 7 zwei gleich lange Täler (28, versperrt man eins, nehmen alle das andere), 8 Schlucht mit Wänden aus Stufe-2-Plateaus (29), 9 Kessel mit Hügelgruppen (33), 10 lange Serpentine (46). Neue Gegner und Türme: Level 2 Panzer, Level 3 Jäger, Level 4 Raser + Frostturm, Level 5 Mutterschiff als Boss, Level 6 Koloss + Säurewerfer, Level 7 Mutterschiff alle 5 Wellen, Level 8 Schatten + Radarturm, Level 10 Schlachtschiff (Endgegner, setzt alle 7 s 3 Raser ab, erreicht es die Festung, ist alles verloren).
- Balance-Prüfung mit Bot (2026-12-10, neue Karten und Wellen, `BAL = {h0: 1.8, g: 1.13, cnt: 1.3, boss: 0.3}`): Leicht alle geschafft. Normal mit Plateau-Umwegen alle 10 geschafft (meist ohne Verluste), Normal ohne Umwege 7 von 10 (verloren in späten Wellen). Schwer mit Umwegen 7 von 10 (Level 6–8 früh verloren). Die Ergebnisse streuen von Lauf zu Lauf stark (Karten, Reihenfolge). Erkenntnis: Was ein Spieler schafft, hängt vor allem von der Wellennummer ab (die Wirtschaft wächst mit jeder Welle), deshalb wächst `lvHp` pro Welle und nicht mit dem Anteil am Level. Stellschrauben: `BAL`, `d`, `cr` und `waves` pro Level, Anzahl in `levelWave()`.
- Spielstand: Version 2 seit den neuen Karten (`getSave()` verwirft alte Level-Spielstände, weil die Karten nicht mehr passen).
- Freies Spiel = der ursprüngliche Modus: Zufallskarte, nur die vier Grundtürme und die alten Gegner, 20 Wellen, danach endlos.
- Spielfeld 9 × 15 Felder, Portal oben, Festung unten. Im freien Spiel hat jede Karte 12 Felsen, 4 Kristalladern und 2 Gruppen natürlicher Plateaus (je 2–3 Felder, Stufe 1). In den Leveln sind die Karten fest. Felsen und Kristalladern lassen sich nicht verändern.
- Bodengegner folgen dem kürzesten Weg zur Festung (die markierte Route). Der Weg darf nie ganz versperrt werden.
- Umleiten geht nur mit Plateaus: Türme dürfen nicht auf ein Feld der aktuellen Route gebaut werden, neben die Route schon (auf Sand oder Plateaus). Ein Turm auf Sand blockiert sein Feld, ändert die aktuelle Route aber nie.
- Plateaus: bis zu 3 Stufen (Oberkanten 0.9 / 1.4 / 1.9). Jede Stufe kostet 1 Terraform-Ladung und 10 Kristalle. Start mit 5 Ladungen, pro Welle 2 dazu.
  - Absenken einer selbst gebauten Stufe erstattet Ladung und Kristalle. Natürliche Plateaus (von der Karte erzeugt, immer Stufe 1) abzusenken kostet 1 Ladung und bringt nichts zurück.
  - Steht ein Turm auf dem Feld, kann es trotzdem erhöht werden (Wunsch von Krigu 2026-12-10): `raiseCost()` = 10 × Zielstufe, also 10 / 20 / 30 Kristalle plus 1 Ladung. In der Turmansicht stehen Erhöhen und Absenken in einer eigenen Plateau-Zeile (`.plr`) über Ausbauen/Verkaufen, der Turm fährt mit dem Plateau hoch und runter. Absenken geht auch mit Turm (Krigu 2026-12-10), mit den gleichen Regeln wie ohne: selbst gebaute Stufe gibt 10 Kristalle und die Ladung zurück, natürliche Plateaus kosten 1 Ladung.
  - Türme auf Plateaus: Stufe 1 +30 % Reichweite, jede weitere Stufe +15 % (Stufe 2 +45 %, Stufe 3 +60 %). Die Karte „Höhenvorteil“ gibt zusätzlich +15 % Reichweite und Schaden auf jedem Plateau.
- Sichtlinie: Ein Plateau, das höher ist als der Standplatz eines Turms, verdeckt alles dahinter. Das gilt nur für Bodenziele, Flieger sind immer sichtbar. Gleich hohe oder tiefere Felder verdecken nichts.
- Reichweitenanzeige (Kreis am Boden): blaue Fläche und blauer Rand = trifft; rote Fläche = Bodenziele verdeckt. Der Rand ist dort rot gestrichelt, wenn der Turm Flieger treffen kann, und offen bei der Kanone (trifft dort nichts).
- Turmbau mit Vorschau: Feld antippen, in der Leiste einen Turm wählen, dann erscheint ein halbdurchsichtiger Turm mit Reichweite und darunter Beschreibung und Werte. Ein anderer Turm in der Leiste wechselt die Vorschau, derselbe nochmal hebt sie auf. Antippen eines anderen Feldes verschiebt die Vorschau. Gebaut und bezahlt wird erst mit «✓ Bauen», das Kreuz bricht ab.
- Türme: Speerwerfer 50, Kanone 80 (nur Bodenziele, Flächenschaden), Gatling 100, Teslaturm 130 (Kettenblitz). Nur in Leveln: Frostturm 90 (Kältepuls, bremst alle Ufos in Reichweite um 45 %, ab Level 4), Säurewerfer 110 (Bodenziele, ätzt 2 Panzerung pro Treffer weg, ab Level 6), Radarturm 70 (kein Schaden, enttarnt Schatten und markiert Gegner für +10 % Schaden, ab Level 8). Stufe 2 und 3 kosten 90 % und 150 % des Grundpreises.
- Verkauf: Alles, was in der laufenden Bauphase (seit dem letzten Wellenstart) in einen Turm investiert wurde, gibt es zu 100 % zurück, den Rest zu 70 %. Wer während einer Welle baut, bekommt 70 %.
- Festung: 20 Leben. Gegner greifen nicht an, sondern kosten Leben, wenn sie die Festung erreichen (Mutterschiff 6, Koloss 3, Panzer 2, Schlachtschiff alle, alle anderen 1).
- Sammler (75) nur auf Kristalladern, bringt nach jeder Welle Kristalle.
- Gegner: Späher, Schwärmer, Panzer (mit Panzerung), Jäger (Flieger, fliegt direkt zur Festung), Mutterschiff (Boss alle 5 Wellen). Nur in Leveln: Raser (sehr schnell), Koloss (Panzerung 12), Schatten (getarnt, nur in Radar-Reichweite treffbar), Schlachtschiff (Endgegner).
- Lebenspunkte der Gegner wachsen mit `hpMul(e) = 1 + 0.22·(e−1) + 0.017·(e−1)²`, in Leveln mal `lvHp`, dazu die Schwierigkeit: Leicht 72 % Lebenspunkte und +80 Startkristalle, Normal 100 %, Schwer 130 % und −40 Kristalle.
- Level: feste Wellenzahl. Freies Spiel: 20 Wellen, danach Endlosmodus. Nach jeder Welle wählt man 1 von 3 Verbesserungskarten.
- Kommandanten: Vega (Orbitalschlag), Brix (Überladung), Nox (Frostwelle), jeweils mit einem passiven Bonus.
- Tutorial: Beim allerersten Start (Level oder freies Spiel) kommt ein Tutorial auf einer festen Übungskarte (20 kurze Schritte, rund 2 Minuten, inklusive Leben der Festung und der Fähigkeit des gewählten Kommandanten, die man in der Übungswelle ausprobiert). Während des Tutorials ist nur der gerade erklärte Schritt erlaubt. «Überspringen» oder «Los geht’s» startet danach das gewählte Level (`TUT.after`). Wiederholen über das Zahnrad im Hauptmenü, dann geht es danach zurück ins Hauptmenü.
- Einstellungen: Zahnrad im Hauptmenü, «Einstellungen» im Pausenmenü (Ton, Musik, Vibration, Tutorial). Keine Grafik-Auswahl mehr (Krigu 2026-12-10: eine Grafik, so scharf wie möglich, nichts Grelles).
- Pausenmenü: Weiter, Einstellungen, Zum Hauptmenü (in der Bauphase wird gespeichert; während einer Welle mit Rückfrage durch zweites Antippen, die Welle geht verloren).

## Offene Wünsche von Krigu (noch NICHT umsetzen, Krigu entscheidet)

- Festung eventuell mit Lebenspunkten (HP) statt 20 Leben. Noch nicht entschieden.
- Reichweite eventuell als leuchtende oder umrandete Felder statt als Kreis anzeigen. Geschmackssache, vorerst bleibt der Kreis.
- Baumenü: Die Leiste ist seit 2026-12-10 umgesetzt (Krigu: «könnte wieder etwas zu groß sein, wir versuchen es»). Rückmeldung abwarten.
- Hintergrundmusik: Krigu macht eigene Lieder mit Suno (bezahltes Abo), Retro-Spielmusik, kein Elektro. Weitere Lieder (auch für Bauphase und Welle) folgen.
- Hauptmenü, Landkarte, Level, Sterne und Speicherstand sind seit 2026-12-10 umgesetzt. Krigu testet. Offen: ob «Freies Spiel» bleiben soll.
- Weitere Länder (Wald, Eis, Feuer) mit je 10 Leveln, eventuell mit eigenen Gegnern und Türmen; danach Länderauswahl im Hauptmenü. Später.
- Bestwerte und Statistiken: eventuell später.
- Die Knöpfe für Fähigkeit und Welle gefallen Krigu optisch nicht. Später überarbeiten.
- Grafik (2026-12-10 umgesetzt): nur noch eine Grafik in voller Schärfe, ohne Bloom und Tilt-Shift. Wegpunkte, Portal und Leuchteffekte sind gedämpft (Wegpunkte und Portal normal statt additiv gemischt, Partikel mit `uGain`).
- Rückmeldung 2026-12-10 zu den Leveln: Runden zu schnell und zu einfach, Weg zu gerade. Umgesetzt: 12–25 Wellen, mehr und zähere Gegner, feste kurvige Wege pro Level, mehr Plateaus. Krigu testet. Offen: ob die Schwierigkeitsstufen sich stärker unterscheiden sollen (gefragt).
- Tutorial: Krigu will es erst ganz am Schluss anpassen, bis dahin so lassen.
- Landkarten-Bild: Wüste ist eingebaut (2026-12-10). Für weitere Welten macht Krigu je ein Bild mit Gemini im gleichen Stil und Format (9:16, 10 Haltepunkte, Burg unten, Endgegner oben); dann `MAP_PTS` je Welt neu ausmessen.
- Offen (Idee von Krigu, 2026-12-10): Musik pro Welt und eventuell eine Auswahl der Musikrichtung (Rock, Jazz …) in den Einstellungen, alles instrumental mit Suno. Noch nicht entschieden.
- Offen: Das Schlachtschiff im Spiel farblich an das dunkle UFO auf der Landkarte angleichen (angeboten, nicht gemacht).
- Graben unter Sandniveau ist ausdrücklich nicht gewünscht.
- Weitere Änderungen an den Spielregeln folgen.

## Bekannte Punkte

- Auf echten Handys ist die Leistung noch nicht getestet, getestet wurde nur mit Software-Rendering. Bei unter 28 FPS schaltet das Spiel die Grafik automatisch herunter.
- Die Balance der Level wurde am 2026-12-10 mit einem einfachen Bot geprüft (siehe Spielregeln). Das freie Spiel wurde seit den Plateau-Stufen, der Sichtlinie und dem Bauverbot auf der Route nicht neu geprüft.
- Für eine Veröffentlichung als claude.ai-Artifact müssen die `.glb`-Dateien in eine JavaScript-Datei (Base64) verpackt werden, weil der Artifact-Server keine `.glb` ausliefert.
