# Dünenwacht

Ein 3D-Tower-Defense im Browser: Verteidige eine Wüstenfestung gegen 20 Wellen UFOs, forme das Gelände mit Plateaus, baue Türme und wähle nach jeder Welle eine Verbesserung.

## Starten

Im Projektordner einen lokalen Webserver starten und die Seite im Browser öffnen:

```bash
python3 -m http.server 8000
```

Dann `http://localhost:8000` aufrufen. Direkt per Doppelklick auf `index.html` funktioniert es nicht, weil Browser JavaScript-Module nur über einen Server laden.

## Steuerung

- Handy: ein Finger verschiebt die Karte, zwei Finger zoomen und drehen, Tippen wählt ein Feld.
- Rechner: linke Maustaste verschiebt, rechte dreht, Mausrad zoomt, Leertaste startet die nächste Welle, Esc schließt das Baumenü.

## Mitwirkende und Lizenzen

- 3D-Modelle: Kenney Tower Defense Kit 2.0, www.kenney.nl, Lizenz CC0 (siehe `models/KENNEY-LICENSE.txt`)
- Three.js r170, MIT-Lizenz (siehe `lib/THREE-LICENSE.txt`)
