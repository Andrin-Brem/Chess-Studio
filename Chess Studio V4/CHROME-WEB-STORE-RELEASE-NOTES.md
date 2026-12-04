# Chess Studio – Store-Einreichung

## Deutsche Store-Texte

**Name:** Chess Studio – lokale Schachanalyse

**Kurzbeschreibung:** Analysiere beendete Schachpartien lokal mit Stockfish und erstelle Zugbilder oder Videos.

**Ausführliche Beschreibung:**

Chess Studio analysiert beendete Schachpartien direkt in deinem Browser. Füge eine PGN ein oder öffne das Analysefenster über das Erweiterungssymbol. Stockfish wertet die Züge lokal aus. Das Brett zeigt die Partie Schritt für Schritt mit Bewertung, Zugqualität, Statistiken und Einstufungen wie brillant, gut oder Fehler.

Im Edit Studio kannst du Züge animieren, Brettfarben und Figurenstile anpassen, Effekte einzeln ein- und ausschalten und das Brett als PNG oder WebM-Video exportieren. Wähle einen einzelnen Zug oder das ganze Spiel.

**Datenschutz:** PGN, Züge und Analyse bleiben auf deinem Gerät. Es gibt keine Konten, Werbung, Tracker oder Datenübertragung. Auf Chess.com zeigt die Erweiterung nur einen Link zum Analysefenster; sie liest keine Züge oder Brettstellung aus. Verwende Analysefunktionen nur für beendete Partien.

**Hinweis:** Chess Studio ist ein unabhängiges Projekt und steht in keiner Verbindung zu Chess.com. Die Zugklassifizierung ist eine lokale Annäherung und kann von anderen Analyseangeboten abweichen.

## English store text

**Name:** Chess Studio – Local Chess Analysis

**Short description:** Analyze completed chess games locally with Stockfish and create move images or videos.

**Full description:**

Chess Studio analyzes completed chess games in your browser. Paste a PGN or open the analysis page from the extension icon. Stockfish evaluates moves locally. Review the game move by move with evaluations, move quality, statistics, and labels such as brilliant, good, or mistake.

In Edit Studio, animate moves, customize board colors and piece styles, toggle effects individually, and export the board as a PNG image or WebM video. Export a single move or the full game.

**Privacy:** PGN, moves, and analysis stay on your device. There are no accounts, ads, trackers, or data uploads. On Chess.com, the extension only displays a link to the analysis page; it does not read moves or board positions. Use analysis features only for completed games.

**Note:** Chess Studio is an independent project and is not affiliated with Chess.com. Move classifications are local estimates and may differ from other analysis services.

## Developer Dashboard fields

- Single purpose: Analyze completed chess games supplied by the user as PGN locally in the browser, and provide move-by-move review and board-only media export.
- Category: Education (or the closest available chess/education category).
- Permissions: none declared. Explain that the content script is restricted to Chess.com and only provides a link; the extension itself opens its local analysis page.
- Data use: no user data collected, stored remotely, or shared. Keep all dashboard answers aligned with the implementation and this privacy notice.
- Privacy policy URL: host `PRIVACY.md` at a public HTTPS URL and paste that URL into the dashboard. A local file path is not a valid public policy URL.
- Support: add a working support contact and a public support URL before submission.
- Listing language: German is the in-product language. The manifest name and description have German and English locale strings; the full interface is currently German.

## Image assets and final upload

The extension ZIP contains the required 128×128 icon. The dashboard also requires at least one screenshot of the real, current extension UI (1280×800 or 640×400). Capture it in Chrome after loading this exact folder and analyzing a sample completed PGN. Do not submit a mockup as a product screenshot. Add up to five clear screenshots showing analysis, move navigation, and Edit Studio/export.

Upload `chess-studio-v4.0.0.zip` in the Chrome Web Store Developer Dashboard. It is a package for manual review and submission; it has not been uploaded or published.
