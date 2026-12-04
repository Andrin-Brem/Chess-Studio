# Chess Studio – lokale Schachanalyse

Kostenlose Chrome-Erweiterung mit Stockfish 19 lite. PGN, Analyse und Edit-Einstellungen bleiben lokal im Browser. Es gibt keine bezahlten APIs und kein Hochladen der Partie.

Die Oberfläche verwendet ein dunkles Graphit-Farbschema; Brett und Figuren behalten gut unterscheidbare, kontrastreiche Farben.

© 2026 Andrin Brem. Chess Studio ist ein unabhängiges Projekt und nicht mit Chess.com verbunden.

## Funktionen

- Selbst gezeichnete Schwarz-Weiß-Figuren im runden, illustrierten Stil deiner Chess.com-Vorlage: klare dunkle Konturen, weiche Verläufe und ein deutlich erkennbarer Pferdekopf beim Springer
- Figuren werden beim Vorwärts-, Rückwärts- und Anspringen eines Zuges als durchgehende Animation über das Brett bewegt
- 50 schaltbare Effekte in fünf einklappbaren Gruppen. Ein Effekt-Klick spielt den aktuellen Zug direkt als Vorschau ab; Brillant-Effekte haben eine gekennzeichnete Demo-Vorschau, auch wenn der Zug keine Brillant-Einstufung hat
- Mehr Brettfarben und Figurenlooks: Classic Ivory/Ebony, Turnier-Staunton, Walnuss/Ahorn, Marmor, Kristall, Onyx-Goldkante und Minimal
- PNG-Bild oder lokales WebM-Video. Exportiert wird ausschließlich das Brett: ein ausgewählter Zug oder die ganze analysierte Partie. Quadrat, Querformat und Hochformat sind verfügbar.

## Installation

1. Entpacke `chess-studio-v4.0.0.zip` in einen Ordner.
2. Öffne Chrome unter `chrome://extensions` und aktiviere **Entwicklermodus**.
3. Entferne die ältere „Lokale Schachanalyse“/„Chess Studio V2“, damit du nicht versehentlich den alten Tab öffnest.
4. Klicke **Entpackte Erweiterung laden** und wähle den entpackten Ordner mit `manifest.json`, `engine`, `_locales` und `icons`.
5. Öffne über das neue Erweiterungssymbol **Chess Studio – lokale Schachanalyse** einen frischen Tab.
6. Füge die PGN einer beendeten Partie ein und klicke **Lokal analysieren**. Danach **✦ Edit Studio** öffnen.

Die PGN muss Standardnotation verwenden und ein Ergebnis (`1-0`, `0-1` oder `1/2-1/2`) am Ende der Zugliste oder im `[Result "..."]`-Kopf enthalten. PGNs mit `*`, Chess960 und eigene Startstellungen werden nicht unterstützt. Falls der Chess.com-Knopf fehlt, öffne die Erweiterung über das Symbol und füge die PGN selbst ein.

## Video und Bild erstellen

Im Edit Studio unter **Video-Export** wählst du **Ausgewählter Zug** oder **Ganzes Spiel**. Ein Spielvideo kann ungefähr eine Minute dauern, je nach Zugzahl und Bewegungsdauer; die Leiste zeigt den Fortschritt und **Export stoppen** beendet die Aufnahme. Chrome speichert das Video als `.webm`. Das Bild wird als PNG heruntergeladen. Der Rahmen enthält nur das Brett samt Zugzeichen, keine Analyse- oder Statistikfelder. Alle Renderings entstehen lokal.

Die Zugzeichen und Farben sind bewusst vertraut aufgebaut. Die Einstufung bleibt eine lokale Stockfish-Heuristik. Chess.com verwendet ein rating-basiertes Expected-Points-Modell; dieses Erweiterungsprojekt kennt das Chess.com-Rating und deren internes Modell nicht und kann deshalb anders einstufen. Die offiziellen Kategorien und Grenzen sind in [Chess.coms Erklärung zu Zugklassifizierungen](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc) beschrieben.

## Analyse und Bedienung

- Drei Suchtiefen (12, 14, 17) und Stopp-Schaltfläche
- Vor/zurück, Zugliste, Pfeiltasten, automatisches Abspielen, Tempo und Brett drehen
- Bewertung vor/nach dem Zug, Stockfish-Vorschlag und Zugverlust
- Gesamt-, Weiß- und Schwarzstatistik sowie Sprung zum nächsten kritischen Zug
- Der Zug-Badge zeigt das Einstufungssymbol am Zielfeld und im Banner

## Datenschutz, Chess.com und Lizenz

Der Chess.com-Knopf erkennt nur sichtbare Hinweise auf ein Partieende. Er liest keine Züge oder Brettdaten von der Seite aus. Du fügst die PGN selbst ein. Nutze kein Schachprogramm während einer laufenden Partie.

Die Erweiterung fordert keine Speicher-, Verlaufs- oder All-Webseiten-Berechtigungen an. Sie läuft nur auf Chess.com.

Die Store-Texte und Einreichungshinweise stehen in `CHROME-WEB-STORE-RELEASE-NOTES.md`; der Datenschutzhinweis liegt in `PRIVACY.md`. Für die Store-Einreichung müssen eine öffentliche HTTPS-Adresse für die Datenschutzseite und mindestens ein echter Screenshot der aktuellen Erweiterung ergänzt werden. Die Benutzeroberfläche ist derzeit auf Deutsch.

`engine/stockfish-19-lite-single.js` und `.wasm` stammen aus dem Stockfish.js-npm-Paket Version 19.0.1. Stockfish steht unter GPLv3; der Lizenztext liegt in `engine/STOCKFISH-LICENSE.txt`. Quellcode und Paket: [Stockfish.js](https://github.com/nmrugg/stockfish.js), [npm](https://www.npmjs.com/package/stockfish).
