# Dünenwacht

Ein 3D-Tower-Defense als App fürs Handy: Verteidige eine Wüstenfestung gegen Wellen von UFOs. Forme das Gelände mit Plateaus, baue Türme und wähle nach jeder Welle eine Verbesserung. 10 Level mit Sternen, ein Endgegner und ein freies Spiel. Ein Prototyp, gebaut mit Three.js.

**Online spielen:** https://krigu87.github.io/Duenenwacht-TD/ (gedacht fürs Handy, läuft aber auch am PC)

## Als App installieren

Dünenwacht lässt sich wie eine App auf den Startbildschirm legen und läuft danach im Vollbild, auch ohne Internet.

- **Android (Chrome):** Seite öffnen → Menü ⋮ → «App installieren» oder «Zum Startbildschirm hinzufügen»
- **iPhone (Safari):** Seite öffnen → Teilen-Symbol → «Zum Home-Bildschirm»

## Lokal starten

Im Projektordner einen lokalen Webserver starten und die Seite im Browser öffnen:

```bash
python3 -m http.server 8000
```

Dann `http://localhost:8000` aufrufen. Ein Doppelklick auf `index.html` funktioniert nicht, weil Browser JavaScript-Module nur über einen Server laden.

## Steuerung

- **Handy:** Ein Finger verschiebt die Karte, zwei Finger zoomen und drehen, Tippen wählt ein Feld. Wer eine Anzeige oben antippt (Kristalle, Leben, Ladungen, Welle), bekommt eine kurze Erklärung.
- **Rechner:** Die linke Maustaste verschiebt, die rechte dreht, das Mausrad zoomt. Die Leertaste startet die nächste Welle, Esc bricht die Bauvorschau ab oder schließt das Baumenü.

## Spielregeln in Kürze

- **Hauptmenü:** «Fortsetzen» (nur wenn ein Spiel gespeichert ist), «Spielen» (Landkarte mit den Leveln), «Freies Spiel» und das Zahnrad für die Einstellungen.
- **Level:** Die Wüste hat 10 Level an einem Weg. Jedes Level hat eine feste Karte mit einem eigenen, kurvigen Weg (S-Form, Zickzack, Mäander, zwei Täler, Schlucht …) und eine feste Zahl Wellen (12 bis 25). Die Gegner werden mit jeder Welle zäher. Level 5 endet mit einem Mutterschiff, Level 10 mit dem Endgegner «Schlachtschiff».
- **Schwierigkeit:** Leicht: Gegner haben 72 % der Lebenspunkte, 80 Kristalle mehr zum Start. Normal: Grundwerte. Schwer: 130 % Lebenspunkte, 40 Kristalle weniger.
- **Sterne:** Ein geschafftes Level bringt auf Leicht 1 Stern, auf Normal 2, auf Schwer 3. Level 6 braucht insgesamt 7 Sterne, Level 10 braucht 15. Wer alles auf Normal schafft, hat immer genug.
- **Freies Spiel:** der ursprüngliche Modus. Jedes Mal eine neue Zufallskarte, nur die vier Grundtürme und die ursprünglichen Gegner, 20 Wellen, danach auf Wunsch endlos.
- **Speichern:** Vor jeder Welle und beim Verlassen in der Bauphase wird automatisch gespeichert (ein Speicherplatz). Wer während einer Welle ins Hauptmenü geht, verliert die laufende Welle.
- **Tutorial:** Beim allerersten Spiel führt ein kurzes Tutorial auf einer festen Übungskarte durch alle Grundregeln, danach startet das gewählte Level. Es lässt sich überspringen und über das Zahnrad im Hauptmenü wiederholen.
- **Einstellungen:** Zahnrad im Hauptmenü oder «Einstellungen» in der Pause. Musik und Geräusche getrennt mit Lautstärke, Vibration (nur auf Android, iPhone-Web-Apps können nicht vibrieren). Grafikstufen gibt es keine: Das Spiel läuft immer in voller Schärfe und schaltet nur bei starkem Ruckeln still eine Stufe herunter.
- **Zurück-Taste (Android):** schließt Fenster und Menüs, im Spiel öffnet sie die Pause. Die App wird damit nicht mehr verlassen.
- **Bauen:** Feld antippen. Unten erscheint eine Leiste mit allen verfügbaren Türmen (seitlich wischbar) und den Plateau-Knöpfen. Ein Turm in der Leiste zeigt eine Vorschau mit Reichweite, Beschreibung und Werten. Die Vorschau lässt sich durch Antippen anderer Felder verschieben, gebaut wird erst mit «✓ Bauen».
- **Verkaufen:** Bis zum Start der nächsten Welle gibt es alles zurück, was man in dieser Bauphase in einen Turm gesteckt hat. Danach gibt es 70 %.
- **Weg der Gegner:** Bodengegner nehmen den kürzesten Weg zur Festung. Türme dürfen nicht auf diesen Weg gebaut werden. Umleiten kann man ihn nur mit Plateaus, ganz versperren lässt er sich nie.
- **Plateaus:** Bis zu 3 Stufen, jede kostet eine Terraform-Ladung und 10 Kristalle. Steht schon ein Turm darauf, kostet Erhöhen 10, 20 und 30 Kristalle (Stufe 1, 2, 3), der Turm bleibt stehen. Absenken geht auch mit Turm, zu den gleichen Bedingungen wie ohne. Türme darauf schießen weiter (Stufe 1 +30 %, Stufe 2 +45 %, Stufe 3 +60 %). In der Bauleiste stehen die Plateau-Knöpfe immer links.
- **Sicht:** Ein höheres Plateau verdeckt Türmen auf tieferen Feldern die Sicht auf Bodenziele. Die Reichweitenanzeige zeigt diese Bereiche rot. Flieger sind immer sichtbar.
- **Türme:** Speerwerfer, Kanone (nur Bodenziele, Flächenschaden), Gatling, Teslaturm (Kettenblitz) und der Sammler, der auf Kristalladern Kristalle abbaut. In den Leveln kommen dazu: Frostturm ab Level 4 (bremst alle Ufos in Reichweite), Säurewerfer ab Level 6 (ätzt Panzerung weg) und Radarturm ab Level 8 (enttarnt Schatten, markierte Gegner nehmen mehr Schaden).
- **Gegner:** Gepanzerte Gegner zeigen über der Lebensleiste ein Schild und eine blaue Panzerungsleiste. Säure lässt sie schrumpfen, ist die Panzerung weg, verschwindet sie. Späher, Schwärmer, Panzer (gepanzert), Jäger (fliegen) und Mutterschiff. In den Leveln neu: Raser (sehr schnell), Koloss (dicke Panzerung), Schatten (getarnt, nur in Radarnähe sichtbar) und das Schlachtschiff, das unterwegs Raser absetzt.
- **Festung:** 20 Leben. Jeder Gegner, der sie erreicht, kostet Leben (Mutterschiff 6, Koloss 3, Panzer 2, alle anderen 1). Erreicht das Schlachtschiff die Festung, ist das Level verloren.
- **Kommandanten:** Vega (Orbitalschlag), Brix (Überladung) oder Nox (Frostwelle), jeweils mit einem passiven Bonus.
- Nach jeder Welle wählt man 1 von 3 Verbesserungskarten.

## Projektaufbau

- `index.html`: Oberfläche (HUD, Baumenü, Menüs) und Import-Map für Three.js
- `game.js`: die gesamte Spiellogik, auch die Level (`LEVELS`)
- `models/`: 3D-Modelle (GLB) und umgefärbte Texturen
- `lib/`: Three.js r170 und benötigte Zusatzmodule
- `fonts/`: Schriften Barlow und Chakra Petch
- `manifest.webmanifest`, `sw.js`, `icon-*.png`: App-Einstellungen, Offline-Speicher und App-Symbole
- `startbild.jpg`, `splash/`: Hauptmenü, Ladebildschirm und iPhone-Startbilder
- `karte-wueste.jpg`: Bild der Landkarte
- `music/`: Musik (MP3)
- `art/`: Quellbilder für App-Symbol, Startbild und Landkarten
- `tools/make_images.py`: erzeugt aus `art/` die App-Symbole, `startbild.jpg`, die Landkarten-Bilder und die iPhone-Startbilder (braucht Pillow)
- `tools/make_sw.py`: erzeugt `sw.js` neu (nach jeder Änderung an Spieldateien ausführen)
- `tools/recolor.py`: erzeugt die umgefärbten Texturen neu (braucht Pillow)

## Lizenz

© 2026 Krigu87. Der eigene Code und das Spieldesign von Dünenwacht stehen unter der **PolyForm Noncommercial License 1.0.0** (siehe `LICENSE`). Kurz gesagt: Spielen, Weitergeben und Verändern für nicht-kommerzielle Zwecke ist erlaubt, Verkaufen und jede andere kommerzielle Nutzung nicht. Rechtlich gilt der englische Lizenztext.

Fremde Bestandteile behalten ihre eigenen Lizenzen:

- 3D-Modelle: Kenney Tower Defense Kit 2.0, www.kenney.nl, CC0 (siehe `models/KENNEY-LICENSE.txt`)
- Three.js r170, MIT-Lizenz (siehe `lib/THREE-LICENSE.txt`)
- Schriften Barlow und Chakra Petch, SIL Open Font License 1.1 (siehe `fonts/`)
