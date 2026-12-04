const $ = (id) => document.getElementById(id);
const pgnInput = $("pgn");
const analyzeButton = $("analyze");
const stopButton = $("stop");
const depthInput = $("depth");
const statusEl = $("status");
const resultBox = $("results");
const progress = $("progress");
const importPanel = $("import-panel");
const editStudio = $("edit-studio");
const editModeButton = $("edit-mode-button");
const analysisModeButton = $("analysis-mode-button");
const studioPreview = $("studio-preview");
let worker;
let pendingSearch;
let stopped = false;
const EFFECT_GROUPS = [
  { name: "01 · Bewegung", effects: [
    ["motion-trail", "Zugspur", "Leuchtende Spur hinter der Figur"], ["motion-echo", "Figuren-Echo", "Kurzer Doppelgänger am Startfeld"], ["motion-squash", "Squash & Stretch", "Elastische Verformung beim Zug"], ["motion-bounce", "Feder-Landung", "Weiches Zurückfedern am Zielfeld"], ["motion-rotate", "Drehimpuls", "Drehung während des Zugs"], ["motion-flip", "Figuren-Flip", "3D-Drehung um die Hochachse"], ["motion-arc", "Bogenflug", "Figur hebt sich auf einer Kurve"], ["motion-warp", "Warp", "Kurzer Licht- und Geschwindigkeitsimpuls"], ["motion-impact", "Landungsring", "Ring pulsiert am Zielfeld"], ["motion-teleport", "Teleportblitz", "Kurzes Aus- und Einblenden"]
  ] },
  { name: "02 · Brillant-Momente", effects: [
    ["brilliant-aura", "Brillant-Aura", "Türkiser Schein um das Zugbanner"], ["brilliant-pulse", "Doppel-Puls", "Zwei sanfte Lichtpulse"], ["brilliant-stars", "Sternfunken", "Sterne am Banner"], ["brilliant-rays", "Lichtstrahlen", "Strahlen hinter dem Banner"], ["brilliant-ring", "Energie-Ring", "Leuchtender Außenring"], ["brilliant-flash", "Weißblitz", "Kurzer heller Auftakt"], ["brilliant-sweep", "Lichtlauf", "Glanz wandert über das Banner"], ["brilliant-confetti", "Funkenregen", "Kleine Partikel am Brillant-Zug"], ["brilliant-spotlight", "Spotlight", "Brett rückt hinter dem Zug zurück"], ["brilliant-scale", "Badge-Pop", "Zugzeichen springt weich hervor"]
  ] },
  { name: "03 · Brett & Fokus", effects: [
    ["board-last-glow", "Letzter Zug leuchtet", "Farbsaum auf Start- und Zielfeld"], ["board-from-to", "Start/Ziel-Puls", "Felder zeigen die Zugrichtung"], ["board-check", "Schach-Alarm", "Königsfeld leuchtet bei Schach"], ["board-eval-glow", "Bewertungsbalken-Glow", "Licht folgt der Brettbewertung"], ["board-vignette", "Brett-Vignette", "Ecken werden filmisch dunkler"], ["board-grid", "Linien-Overlay", "Feine Brettlinien werden sichtbar"], ["board-coordinates", "Koordinaten-Glow", "Feldkoordinaten leuchten"], ["board-shine", "Glanzstreifen", "Licht zieht über das Brett"], ["board-focus", "Zug-Fokus", "Andere Felder werden leicht abgedunkelt"], ["board-scanlines", "Scanlinien", "Dezente Monitorlinien über dem Brett"]
  ] },
  { name: "04 · Figuren-Look", effects: [
    ["piece-shadow", "Weicher Schlagschatten", "Figuren wirken leicht angehoben"], ["piece-gloss", "Lack-Glanz", "Helle Kante auf den Figuren"], ["piece-outline", "Doppelte Kontur", "Stärkere Umrandung für kleine Videos"], ["piece-bob", "Schweben", "Figuren schweben im Stand ganz leicht"], ["piece-hover", "Hover-Lift", "Mauszeiger hebt ein Feld an"], ["piece-aura", "Feld-Aura", "Schein auf der bewegten Figur"], ["piece-contrast", "Extra-Kontrast", "Konturen und Schatten werden klarer"], ["piece-rotation", "Idle-Drehung", "Leichte Drehung der aktiven Figur"], ["piece-scale", "Große Figuren", "Figuren füllen mehr vom Feld"], ["piece-color", "Farbreflex", "Farbiger Schimmer passend zur Palette"]
  ] },
  { name: "05 · Edit-Overlays", effects: [
    ["overlay-title", "Titelkarte", "Titel über dem Schachbrett"], ["overlay-lower-third", "Lower Third", "Zugtext am unteren Bildrand"], ["overlay-move-label", "Feldsymbol", "Einstufung direkt am Zielfeld"], ["overlay-quality-tag", "Qualitäts-Badge", "Großes Symbol im Zugbanner"], ["overlay-eval-chip", "Bewertungs-Chip", "Bewertung als Video-Overlay"], ["overlay-letterbox", "Cinema-Balken", "Schwarze Balken oben und unten"], ["overlay-cinema", "Film-Farblook", "Kontrast und Farblook fürs Video"], ["overlay-grain", "Film-Korn", "Dezentes analoges Korn"], ["overlay-light-leak", "Lichtleck", "Farbiger Lichtschein am Rand"], ["overlay-progress", "Zug-Fortschritt", "Fortschrittslinie der Partie"]
  ] }
];
const DEFAULT_EFFECTS = ["motion-trail", "motion-impact", "brilliant-aura", "brilliant-ring", "board-last-glow", "board-from-to", "piece-shadow", "piece-gloss", "overlay-quality-tag", "overlay-eval-chip", "overlay-progress"];
let activeReview;
let editPrefs = { effects: [...DEFAULT_EFFECTS], motion: "slide", rotation: "0", duration: 430, pieceStyle: "rounded", palette: "ocean", frame: "square" };

function setStatus(text) { statusEl.textContent = text; }
function showMessage(text, isError = false) {
  const item = document.createElement("div");
  item.className = `notice${isError ? " error" : ""}`;
  item.textContent = text;
  resultBox.replaceChildren(item);
}
function waitForUci(token) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Stockfish hat nicht geantwortet: ${token}`)), 15000);
    const listener = (event) => {
      if (String(event.data).trim() === token) {
        clearTimeout(timeout);
        worker.removeEventListener("message", listener);
        resolve();
      }
    };
    worker.addEventListener("message", listener);
  });
}
async function startEngine() {
  if (worker) return;
  worker = new Worker(chrome.runtime.getURL("engine/stockfish-19-lite-single.js"));
  worker.addEventListener("message", (event) => {
    const line = String(event.data).trim();
    if (!pendingSearch) return;
    if (line.startsWith("info ")) {
      const depthMatch = line.match(/\bdepth (\d+)/);
      const scoreMatch = line.match(/\bscore (cp|mate) (-?\d+)/);
      const pvMatch = line.match(/\bpv (.+)$/);
      if (scoreMatch && (!depthMatch || Number(depthMatch[1]) >= (pendingSearch.depth || 0))) {
        pendingSearch.depth = Number(depthMatch?.[1] || 0);
        pendingSearch.score = { kind: scoreMatch[1], value: Number(scoreMatch[2]) };
        pendingSearch.pv = pvMatch?.[1] || "";
      }
    } else if (line.startsWith("bestmove ")) {
      const current = pendingSearch;
      pendingSearch = undefined;
      current.resolve({ bestmove: line.split(/\s+/)[1], score: current.score, pv: current.pv || "" });
    }
  });
  worker.postMessage("uci");
  await waitForUci("uciok");
  worker.postMessage("setoption name Hash value 32");
  worker.postMessage("isready");
  await waitForUci("readyok");
}
function search(movesSoFar, depth) {
  return new Promise((resolve, reject) => {
    pendingSearch = { resolve, reject, depth: 0, score: undefined, pv: "" };
    worker.postMessage(`position startpos${movesSoFar.length ? ` moves ${movesSoFar.join(" ")}` : ""}`);
    worker.postMessage(`go depth ${depth}`);
  });
}

function parsePgn(raw) {
  let text = raw.replace(/\r/g, "").replace(/[½]\s*[-–]\s*[½]/g, "1/2-1/2");
  if (/\[\s*SetUp\s+"1"\s*\]/i.test(text) || /\[\s*Variant\s+"(?!Standard)/i.test(text)) {
    throw new Error("Diese Version unterstützt normale Partien ab der Standard-Ausgangsstellung. Chess960 und eigene Startstellungen werden nicht unterstützt.");
  }
  const headerResult = text.match(/^\s*\[\s*Result\s+"(1-0|0-1|1\/2-1\/2|\*)"\s*\]\s*$/im)?.[1];
  text = text.replace(/^\s*\[[^\]]*\]\s*$/gm, " ");
  text = text.replace(/\{[^}]*\}/g, " ").replace(/;[^\n]*/g, " ");
  let noVars = "", level = 0;
  for (const char of text) {
    if (char === "(") { level++; continue; }
    if (char === ")") { if (level) level--; continue; }
    if (!level) noVars += char;
  }
  if (level) throw new Error("Die PGN enthält eine nicht geschlossene Zugvariante in Klammern.");
  const tokens = noVars.replace(/\b\d+\.(?:\.\.)?/g, " ").replace(/\$\d+/g, " ").replace(/(?:1-0|0-1|1\/2-1\/2|\*)/g, " $& ").split(/\s+/).filter(Boolean);
  const tailResult = tokens.at(-1);
  const validResults = ["1-0", "0-1", "1/2-1/2"];
  const result = validResults.includes(tailResult) ? tailResult : validResults.includes(headerResult) ? headerResult : null;
  if (!result || (validResults.includes(headerResult) && validResults.includes(tailResult) && headerResult !== tailResult)) {
    throw new Error("Nur beendete Partien können analysiert werden. In dieser PGN fehlt ein Endergebnis (1-0, 0-1 oder 1/2-1/2) in der Zugliste oder im [Result]-Kopf. Endet sie mit *, kopiere die PGN erneut aus dem Teilen-/Download-Menü der beendeten Partie.");
  }
  const sans = tokens.filter(t => !validResults.includes(t) && t !== "*").filter(t => !/^\d+\./.test(t) && !/^e\.p\.$/i.test(t));
  if (!sans.length) throw new Error("In dieser PGN wurden keine Züge gefunden.");
  return { sans, result };
}
const files = "abcdefgh";
const initialBoard = () => {
  const b = Array(64).fill(null);
  const back = "RNBQKBNR";
  for (let f = 0; f < 8; f++) {
    b[f] = { type: back[f], color: "b" };
    b[8 + f] = { type: "P", color: "b" };
    b[48 + f] = { type: "P", color: "w" };
    b[56 + f] = { type: back[f], color: "w" };
  }
  return b;
};
const sq = (name) => (8 - Number(name[1])) * 8 + files.indexOf(name[0]);
function pathClear(board, from, to) {
  const fr = Math.floor(from / 8), ff = from % 8, tr = Math.floor(to / 8), tf = to % 8;
  const dr = Math.sign(tr - fr), df = Math.sign(tf - ff);
  let r = fr + dr, f = ff + df;
  while (r !== tr || f !== tf) {
    if (board[r * 8 + f]) return false;
    r += dr; f += df;
  }
  return true;
}
function canReach(board, from, to, piece, capture, epSquare) {
  const fr = Math.floor(from / 8), ff = from % 8, tr = Math.floor(to / 8), tf = to % 8;
  const dr = tr - fr, df = tf - ff;
  const destination = board[to];
  if (destination?.color === piece.color) return false;
  if (piece.type === "P") {
    const forward = piece.color === "w" ? -1 : 1;
    if (capture) return Math.abs(df) === 1 && dr === forward && (!!destination || to === epSquare);
    if (df !== 0 || destination) return false;
    if (dr === forward) return true;
    return dr === 2 * forward && fr === (piece.color === "w" ? 6 : 1) && !board[from + 8 * forward];
  }
  if (piece.type === "N") return (Math.abs(dr) === 2 && Math.abs(df) === 1) || (Math.abs(dr) === 1 && Math.abs(df) === 2);
  if (piece.type === "K") return Math.max(Math.abs(dr), Math.abs(df)) === 1;
  if (piece.type === "B" && Math.abs(dr) !== Math.abs(df)) return false;
  if (piece.type === "R" && dr !== 0 && df !== 0) return false;
  if (piece.type === "Q" && dr !== 0 && df !== 0 && Math.abs(dr) !== Math.abs(df)) return false;
  return pathClear(board, from, to);
}
function leavesKingInCheck(board, from, to, color, epSquare, capture) {
  const next = board.map(piece => piece ? { ...piece } : null);
  if (capture && to === epSquare && !next[to]) next[to + (color === "w" ? 8 : -8)] = null;
  next[to] = next[from]; next[from] = null;
  const king = next.findIndex(piece => piece?.type === "K" && piece.color === color);
  if (king < 0) return true;
  for (let i = 0; i < 64; i++) {
    const piece = next[i];
    if (piece && piece.color !== color && canReach(next, i, king, piece, true, -1)) return true;
  }
  return false;
}
function sanToUci(san, board, color, epSquare) {
  let s = san.replace(/[!?]+/g, "").replace(/[+#]+$/g, "").replace(/e\.p\.$/i, "");
  if (/^O-O(-O)?$/i.test(s)) {
    const rank = color === "w" ? 7 : 0;
    const kingFrom = rank * 8 + 4;
    const queenSide = s.toLowerCase().includes("o-o-o");
    const kingTo = rank * 8 + (queenSide ? 2 : 6);
    const rookFrom = rank * 8 + (queenSide ? 0 : 7);
    const rookTo = rank * 8 + (queenSide ? 3 : 5);
    board[kingTo] = board[kingFrom]; board[kingFrom] = null;
    board[rookTo] = board[rookFrom]; board[rookFrom] = null;
    return `${files[kingFrom % 8]}${8-rank}${files[kingTo % 8]}${8-rank}`;
  }
  const promotion = s.match(/=([QRBN])/i)?.[1]?.toLowerCase() || "";
  sanToUci.lastWasPawn = false;
  s = s.replace(/=[QRBN]/i, "");
  const targetMatch = s.match(/([a-h][1-8])$/);
  if (!targetMatch) throw new Error(`Der Zug „${san}“ konnte nicht gelesen werden.`);
  const target = sq(targetMatch[1]);
  const prefix = s.slice(0, targetMatch.index).replace(/x/i, "");
  const capture = /x/i.test(s);
  const pieceChar = /^[KQRBN]/.test(prefix) ? prefix[0] : "P";
  const disambig = pieceChar === "P" ? prefix.replace(/^x/, "") : prefix.slice(1);
  const candidates = [];
  for (let from = 0; from < 64; from++) {
    const piece = board[from];
    if (!piece || piece.color !== color || piece.type !== pieceChar) continue;
    const name = `${files[from % 8]}${8 - Math.floor(from / 8)}`;
    if (disambig && ![...disambig].every(ch => name.includes(ch))) continue;
    if (canReach(board, from, target, piece, capture, epSquare) && !leavesKingInCheck(board, from, target, color, epSquare, capture)) candidates.push(from);
  }
  if (candidates.length !== 1) throw new Error(`Der Zug „${san}“ konnte nicht eindeutig zugeordnet werden. Prüfe, ob die PGN die übliche algebraische Notation und die Standard-Ausgangsstellung verwendet.`);
  const from = candidates[0];
  sanToUci.lastWasPawn = board[from].type === "P";
  const fromName = `${files[from % 8]}${8 - Math.floor(from / 8)}`;
  const toName = targetMatch[1];
  if (board[from].type === "P" && Math.floor(target / 8) * 8 + target % 8 === epSquare && !board[target] && capture) {
    board[target + (color === "w" ? 8 : -8)] = null;
  }
  board[target] = { type: promotion ? promotion.toUpperCase() : board[from].type, color };
  board[from] = null;
  return `${fromName}${toName}${promotion}`;
}
function convertMoves(sans) {
  const board = initialBoard(), uci = [], details = [];
  let color = "w", epSquare = -1;
  for (const rawSan of sans) {
    const san = rawSan.replace(/\u2026/g, "");
    const before = [...uci];
    const boardBefore = board.map(piece => piece ? { ...piece } : null);
    const move = sanToUci(san, board, color, epSquare);
    const from = sq(move.slice(0, 2)), to = sq(move.slice(2, 4));
    epSquare = sanToUci.lastWasPawn && Math.abs(Math.floor(to / 8) - Math.floor(from / 8)) === 2 ? (from + to) / 2 : -1;
    const boardAfter = board.map(piece => piece ? { ...piece } : null);
    details.push({ san, uci: move, before, color, from, to, boardBefore, boardAfter });
    uci.push(move);
    color = color === "w" ? "b" : "w";
  }
  return details;
}
function scoreToWhite(score, color) {
  if (!score) return 0;
  const perspective = color === "w" ? 1 : -1;
  if (score.kind === "mate") return Math.sign(score.value || 1) * (10000 - Math.min(Math.abs(score.value), 999) * 10) * perspective;
  return score.value / 100 * perspective;
}
function formatWhiteEval(value) {
  if (Math.abs(value) > 9000) return value > 0 ? "Weiß hat ein erzwungenes Matt" : "Schwarz hat ein erzwungenes Matt";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}`;
}
function moveNumber(ply) { return `${Math.floor(ply / 2) + 1}${ply % 2 ? "…" : "."}`; }
function material(board, color) {
  const value = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
  return board.reduce((sum, piece) => sum + (piece?.color === color ? value[piece.type] : 0), 0);
}
function uciToSan(uci, board) {
  const from = sq(uci.slice(0, 2)), to = sq(uci.slice(2, 4));
  const piece = board[from];
  if (!piece) return uci;
  if (piece.type === "K" && Math.abs(to % 8 - from % 8) === 2) return to % 8 < from % 8 ? "O-O-O" : "O-O";
  const capture = !!board[to] || (piece.type === "P" && from % 8 !== to % 8);
  const target = `${files[to % 8]}${8 - Math.floor(to / 8)}`;
  const prefix = piece.type === "P" ? (capture ? files[from % 8] : "") : piece.type;
  const promotion = uci[4] ? `=${uci[4].toUpperCase()}` : "";
  return `${prefix}${capture ? "x" : ""}${target}${promotion}`;
}
let pieceSvgId = 0;
const pieceShapes = {
  P: '<circle cx="50" cy="22" r="13"/><path d="M43 36 Q50 40 57 36 L59 43 Q60 49 65 56 C69 62 75 68 75 76 L25 76 C25 68 31 62 35 56 Q40 48 41 43Z"/><path d="M27 77 Q50 71 73 77 L78 84 Q50 92 22 84Z"/>',
  N: '<path d="M22 84 C23 76 29 69 39 64 C31 61 25 56 23 49 C21 42 25 36 32 32 L33 18 L42 27 C46 22 51 20 56 20 L57 11 L65 25 C74 29 80 38 80 48 C80 57 76 63 68 68 L67 72 C76 75 80 79 80 84Z"/>',
  B: '<circle cx="50" cy="18" r="6"/><path d="M45 25 C43 32 43 37 39 44 L31 58 C28 64 32 69 39 71 L61 71 C68 69 72 64 69 58 L61 44 C57 37 57 32 55 25Z"/><path d="M34 76 Q50 71 66 76 L75 84 Q50 92 25 84Z"/>',
  R: '<path d="M27 19 L38 19 L38 27 L44 27 L44 19 L56 19 L56 27 L62 27 L62 19 L74 19 L73 37 L68 42 L68 72 L32 72 L32 42 L28 37Z"/><path d="M32 48 Q50 53 68 48 L68 72 L32 72Z"/><path d="M31 77 Q50 71 69 77 L76 84 Q50 92 24 84Z"/>',
  Q: '<path d="M27 34 L38 47 L39 34 L50 47 L61 34 L62 47 L73 34 L68 71 L32 71Z"/><circle cx="27" cy="27" r="6"/><circle cx="39" cy="26" r="6"/><circle cx="50" cy="17" r="7"/><circle cx="61" cy="26" r="6"/><circle cx="73" cy="27" r="6"/><path d="M32 76 Q50 71 68 76 L76 84 Q50 92 24 84Z"/>',
  K: '<path d="M50 8 L50 30 M41 17 L59 17" fill="none" stroke-width="5"/><path d="M42 34 Q50 29 58 34 L66 47 L66 72 L34 72 L34 47Z"/><path d="M33 77 Q50 71 67 77 L76 84 Q50 92 24 84Z"/>'
};
const pieceDetails = {
  P: '<path d="M39 38 Q50 42 61 38"/><path d="M35 70 Q50 66 65 70"/><ellipse cx="45" cy="18" rx="5" ry="3" fill="#fff" stroke="none" opacity=".45"/>',
  N: '<path d="M34 42 Q39 39 44 42"/><circle cx="42" cy="37" r="2.2" fill="#17191c" stroke="none"/><path d="M26 51 Q31 53 36 51 M46 28 Q57 27 64 35 M62 36 Q70 44 68 53 M58 61 Q53 66 47 68"/><path d="M40 82 Q53 79 67 82"/>',
  B: '<path d="M45 14 Q50 18 55 14"/><path d="M44 25 L55 34 L45 44 L55 53"/><path d="M41 61 Q50 64 59 61"/><path d="M39 81 Q50 78 61 81"/>',
  R: '<path d="M34 31 L66 31 M37 39 L63 39 M36 55 Q50 59 64 55 M38 64 L62 64"/><path d="M34 81 Q50 78 66 81"/>',
  Q: '<path d="M33 43 L41 50 L43 39 L50 49 L57 39 L59 50 L67 43"/><path d="M39 63 Q50 67 61 63 M37 81 Q50 78 63 81"/>',
  K: '<path d="M45 14 L50 19 L55 14"/><path d="M39 47 Q50 43 61 47 M38 61 L62 61 M37 81 Q50 78 63 81"/>'
};
function createChessPiece(piece, squareIndex) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const id = `chess-piece-${++pieceSvgId}`;
  svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("aria-hidden", "true");
  svg.classList.add("piece", piece.color === "w" ? "white-piece" : "black-piece");
  svg.dataset.square = String(squareIndex);
  const white = piece.color === "w";
  let top = white ? "#fffdf5" : "#777b85", bottom = white ? "#c9c7bf" : "#20222a";
  let middle = white ? "#f0eee6" : "#444751", stroke = white ? "#56534d" : "#0e1016", detail = white ? "#9d9a90" : "#a5a8b0";
  if (editPrefs.pieceStyle === "classic") { top = white ? "#fff" : "#60636a"; middle = white ? "#f4f4f0" : "#303238"; bottom = white ? "#d8d8d2" : "#111216"; stroke = white ? "#565650" : "#090a0d"; }
  if (editPrefs.pieceStyle === "wood") { top = white ? "#fff1d3" : "#9a6037"; middle = white ? "#ddc39c" : "#704126"; bottom = white ? "#aa8b62" : "#321d15"; stroke = white ? "#70583a" : "#21130d"; detail = white ? "#f7e3bd" : "#c19063"; }
  if (editPrefs.pieceStyle === "marble") { top = white ? "#fffefa" : "#60636b"; middle = white ? "#e8e7e2" : "#363942"; bottom = white ? "#b9bec4" : "#161920"; detail = white ? "#878d92" : "#aeb4bc"; }
  if (editPrefs.pieceStyle === "glass") { top = white ? "#ffffff" : "#697984"; middle = white ? "#cbe6e8" : "#34444e"; bottom = white ? "#83aab0" : "#121c24"; detail = white ? "#ffffff" : "#b8e2ea"; }
  if (editPrefs.pieceStyle === "gold") { top = white ? "#fff9e9" : "#6f6650"; middle = white ? "#ddd0a6" : "#36332b"; bottom = white ? "#9e8c5c" : "#151512"; stroke = white ? "#6e5926" : "#10100d"; detail = "#e3ca79"; }
  svg.innerHTML = `<defs><linearGradient id="${id}-fill" x1="0" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".46" stop-color="${middle}"/><stop offset="1" stop-color="${bottom}"/></linearGradient><linearGradient id="${id}-shine" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".48"/><stop offset=".5" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient></defs><g fill="url(#${id}-fill)" stroke="${stroke}" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round">${pieceShapes[piece.type]}</g><g fill="url(#${id}-shine)" stroke="none">${pieceShapes[piece.type]}</g><g fill="none" stroke="${detail}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" opacity=".82">${pieceDetails[piece.type]}</g>`;
  return svg;
}
function expectedPoints(evalPawns) {
  const bounded = Math.max(-20, Math.min(20, evalPawns));
  return 1 / (1 + Math.exp(-bounded / 2));
}
function pieceIsOffered(board, target, side) {
  const targetPiece = board[target];
  if (!targetPiece || targetPiece.color !== side || !["N", "B", "R", "Q"].includes(targetPiece.type)) return false;
  for (let from = 0; from < 64; from++) {
    const attacker = board[from];
    if (attacker && attacker.color !== side && canReach(board, from, target, attacker, true, -1) && !leavesKingInCheck(board, from, target, attacker.color, -1, true)) return true;
  }
  return false;
}
function classify(row) {
  const isEnginePick = row.uci.toLowerCase() === row.bestmove.toLowerCase();
  const beforePlayer = row.color === "w" ? row.beforeWhite : -row.beforeWhite;
  const afterPlayer = row.color === "w" ? row.afterWhite : -row.afterWhite;
  const beforePoints = expectedPoints(beforePlayer), afterPoints = expectedPoints(afterPlayer);
  const loss = Math.max(0, beforePoints - afterPoints);
  const nearlyBest = isEnginePick || loss <= 0.02;
  const goodPieceSacrifice = pieceIsOffered(row.boardAfter, row.to, row.color);
  if (nearlyBest && goodPieceSacrifice && afterPoints >= 0.35 && beforePoints < 0.90) return { name: "Brillant", symbol: "◆", loss, className: "brilliant" };
  if (isEnginePick && loss <= 0.005) return { name: "Bester Zug", symbol: "★", loss, className: "best" };
  if (loss < 0.02) return { name: "Sehr gut", symbol: "!", loss, className: "excellent" };
  if (loss < 0.05) return { name: "Gut", symbol: "✓", loss, className: "good" };
  if (loss < 0.10) return { name: "Ungenauigkeit", symbol: "?!", loss, className: "inaccuracy" };
  if (loss < 0.20) return { name: "Fehler", symbol: "?", loss, className: "mistake" };
  return { name: "Patzer", symbol: "??", loss, className: "blunder" };
}
function renderReview(rows, moves, gameResult, depth) {
  const summary = document.createElement("div"); summary.className = "notice";
  summary.textContent = "Beendete Partie (" + gameResult + "). Stockfish sucht mit Tiefe " + depth + ". Die Einstufung nutzt den geschätzten Verlust an erwarteten Punkten und ist eine lokale Annäherung.";
  const stats = document.createElement("section"); stats.className = "stats-panel";
  const statsHead = document.createElement("div"); statsHead.className = "stats-heading"; statsHead.textContent = "Spielerstatistik";
  const statsTabs = document.createElement("div"); statsTabs.className = "stats-tabs"; statsTabs.setAttribute("role", "tablist");
  const tabs = [["all", "Gesamt"], ["w", "Weiß"], ["b", "Schwarz"]].map(([key,label]) => {
    const tab = document.createElement("button"); tab.className = "stats-tab" + (key === "all" ? " active" : ""); tab.textContent = label; tab.dataset.side = key; tab.setAttribute("role", "tab"); tab.setAttribute("aria-selected", key === "all" ? "true" : "false"); statsTabs.append(tab); return tab;
  });
  const statsCards = document.createElement("div"); statsCards.className = "review-top";
  const layout = document.createElement("div"); layout.className = "review-layout";
  const boardPanel = document.createElement("section"); boardPanel.className = "board-panel";
  const boardWrap = document.createElement("div"); boardWrap.className = "board-wrap";
  const evalScale = document.createElement("div"); evalScale.className = "eval-scale";
  const evalWhite = document.createElement("div"); evalWhite.className = "eval-white"; evalScale.append(evalWhite);
  const evalLabel = document.createElement("div"); evalLabel.className = "eval-label"; evalLabel.id = "eval-label";
  const board = document.createElement("div"); board.className = "chessboard"; board.setAttribute("role", "img"); board.setAttribute("aria-label", "Schachbrettstellung");
  boardWrap.append(evalScale, board, evalLabel);
  const nav = document.createElement("div"); nav.className = "board-nav";
  const first = document.createElement("button"); first.className = "toolbar-button"; first.textContent = "|◀"; first.title = "Ausgangsstellung";
  const prev = document.createElement("button"); prev.className = "toolbar-button"; prev.textContent = "←"; prev.title = "Vorheriger Zug";
  const next = document.createElement("button"); next.className = "toolbar-button"; next.textContent = "→"; next.title = "Nächster Zug";
  const last = document.createElement("button"); last.className = "toolbar-button"; last.textContent = "▶|"; last.title = "Schlussstellung";
  const autoplay = document.createElement("button"); autoplay.className = "toolbar-button"; autoplay.textContent = "▶ Abspielen";
  const flip = document.createElement("button"); flip.className = "toolbar-button"; flip.textContent = "⇅ Brett drehen";
  const speed = document.createElement("select"); speed.className = "speed-select"; speed.setAttribute("aria-label", "Wiedergabetempo");
  [[1200, "0,5×"], [850, "1×"], [480, "2×"]].forEach(([value,label]) => { const option = document.createElement("option"); option.value = String(value); option.textContent = label; if (value === 850) option.selected = true; speed.append(option); });
  const positionLabel = document.createElement("span"); positionLabel.id = "position-label";
  nav.append(first, prev, next, last, autoplay, speed, flip, positionLabel);

  const insight = document.createElement("section"); insight.className = "insight-panel";
  const moveHead = document.createElement("div"); moveHead.className = "move-head"; moveHead.textContent = "Zuganalyse";
  const currentMove = document.createElement("div"); currentMove.id = "current-move"; currentMove.textContent = "Ausgangsstellung";
  const badge = document.createElement("div"); badge.id = "grade-badge"; badge.className = "classification"; badge.textContent = "Bereit";
  const moveBanner = document.createElement("div"); moveBanner.className = "move-banner";
  moveBanner.append(badge, currentMove);
  boardPanel.append(moveBanner, boardWrap, nav);
  const beforeLine = document.createElement("div"); beforeLine.className = "insight-line";
  const beforeCaption = document.createElement("span"); beforeCaption.textContent = "Stellung vor dem Zug";
  const beforeValue = document.createElement("strong"); beforeValue.id = "before-eval"; beforeValue.textContent = "—"; beforeLine.append(beforeCaption, beforeValue);
  const afterLine = document.createElement("div"); afterLine.className = "insight-line";
  const afterCaption = document.createElement("span"); afterCaption.textContent = "Stellung nach dem Zug";
  const afterValue = document.createElement("strong"); afterValue.id = "after-eval"; afterValue.textContent = "—"; afterLine.append(afterCaption, afterValue);
  const engineLine = document.createElement("div"); engineLine.className = "insight-line";
  const engineCaption = document.createElement("span"); engineCaption.textContent = "Stockfishs Vorschlag vor diesem Zug";
  const engineValue = document.createElement("strong"); engineValue.id = "engine-pick"; engineValue.textContent = "—"; engineLine.append(engineCaption, engineValue);
  const lossLine = document.createElement("div"); lossLine.className = "insight-line";
  const lossCaption = document.createElement("span"); lossCaption.textContent = "Verlust an erwarteten Punkten";
  const lossValue = document.createElement("strong"); lossValue.id = "eval-loss"; lossValue.textContent = "—"; lossLine.append(lossCaption, lossValue);
  const critical = document.createElement("button"); critical.className = "critical-button"; critical.textContent = "Nächster kritischer Zug";
  const note = document.createElement("div"); note.className = "rating-note";
  note.textContent = "Brillant folgt einer chess.com-ähnlichen Idee: ein bester oder fast bester Zug, der eine gute Figurenopfer-Idee enthält, ohne die Stellung zu ruinieren. Das Modell ist eine Annäherung und kann abweichen.";
  insight.append(moveHead, beforeLine, afterLine, engineLine, lossLine, critical, note);
  layout.append(boardPanel, insight);
  const movesPanel = document.createElement("section"); movesPanel.className = "moves-panel";
  const movesTitle = document.createElement("strong"); movesTitle.textContent = "Partiezüge · Klicke einen Zug, um dorthin zu springen (← → zum Blättern)";
  const moveList = document.createElement("div"); moveList.className = "move-list";
  const moveChips = [];
  let activeSide = "all";
  rows.forEach((row, i) => {
    const chip = document.createElement("button"); chip.className = `move-chip ${row.grade.className}`;
    chip.dataset.ply = String(i + 1);
    const number = document.createElement("span"); number.className = "move-no"; number.textContent = moveNumber(i);
    const san = document.createElement("span"); san.textContent = row.san;
    const symbol = document.createElement("span"); symbol.className = "symbol"; symbol.textContent = row.grade.symbol;
    chip.append(number, san, symbol); chip.addEventListener("click", () => setPosition(i + 1)); moveList.append(chip); moveChips.push({ chip, row });
  });
  movesPanel.append(movesTitle, moveList);
  stats.append(statsHead, statsTabs, statsCards);
  function drawStats() {
    const selected = rows.filter(row => activeSide === "all" || row.color === activeSide);
    const mean = selected.length ? selected.reduce((sum, row) => sum + row.grade.loss, 0) / selected.length : 0;
    const values = [["Züge", selected.length], ["Ø Erwartungspunktverlust", (mean * 100).toFixed(1) + "%"], ["Beste Züge", selected.filter(row => ["Bester Zug", "Brillant"].includes(row.grade.name)).length], ["Ungenauigkeiten", selected.filter(row => row.grade.name === "Ungenauigkeit").length], ["Fehler & Patzer", selected.filter(row => ["Fehler", "Patzer"].includes(row.grade.name)).length]];
    statsCards.replaceChildren(...values.map(([label,value]) => { const card = document.createElement("div"); card.className = "stat-card"; const strong = document.createElement("strong"); strong.textContent = value; const caption = document.createElement("span"); caption.textContent = label; card.append(strong,caption); return card; }));
    moveChips.forEach(({chip,row}) => { chip.hidden = activeSide !== "all" && row.color !== activeSide; });
    tabs.forEach(tab => { const active = tab.dataset.side === activeSide; tab.classList.toggle("active",active); tab.setAttribute("aria-selected", active ? "true" : "false"); });
  }
  tabs.forEach(tab => tab.addEventListener("click", () => {
    activeSide = tab.dataset.side; drawStats();
    if (activeSide !== "all" && positionIndex > 0 && rows[positionIndex - 1]?.color !== activeSide) {
      const firstForSide = rows.findIndex(row => row.color === activeSide);
      if (firstForSide >= 0) setPosition(firstForSide + 1);
    }
  }));
  drawStats();
  resultBox.replaceChildren(summary, stats, layout, movesPanel);
  activeReview = { summary, stats, layout, movesPanel, rows, moves, gameResult };
  editModeButton.disabled = false;
  let positionIndex = 0, flipped = false, timer, renderedIndex = null;
  activeReview.getPosition = () => positionIndex;
  function drawBoard() {
    for (const animation of board._pieceAnimations || []) animation.cancel();
    board._pieceAnimations = [];
    board.querySelectorAll(".piece-flight,.move-trail,.piece-echo,.landing-ring,.quality-spark").forEach(node => node.remove());
    const previousIndex = renderedIndex;
    const previousState = previousIndex === null ? null : previousIndex === 0 ? moves[0].boardBefore : moves[previousIndex - 1].boardAfter;
    const previousRects = new Map(Array.from(board.querySelectorAll(".piece"), piece => [Number(piece.dataset.square), piece.getBoundingClientRect()]));
    const boardRect = board.getBoundingClientRect();
    const state = positionIndex === 0 ? moves[0].boardBefore : moves[positionIndex - 1].boardAfter;
    const current = positionIndex ? rows[positionIndex - 1] : null;
    const from = current?.from, to = current?.to;
    board.replaceChildren();
    for (let vr = 0; vr < 8; vr++) for (let vc = 0; vc < 8; vc++) {
      const r = flipped ? 7 - vr : vr, f = flipped ? 7 - vc : vc, index = r * 8 + f;
      const square = document.createElement("div"); square.className = `square ${(r + f) % 2 ? "dark" : "light"}`; square.dataset.index = String(index);
      if (index === from || index === to) square.classList.add("last-move");
      if (index === from) square.classList.add("origin-square");
      if (index === to) square.classList.add("target-square");
      if (current && /[+#]/.test(current.san) && state[index]?.type === "K" && state[index]?.color !== current.color) square.classList.add("in-check");
      const file = files[f], rank = 8 - r;
      square.dataset.coordinate = vr === 7 ? file : vc === 0 ? String(rank) : "";
      const piece = state[index];
      if (piece) square.append(createChessPiece(piece, index));
      if (current && index === to) { const marker = document.createElement("span"); marker.className = `square-quality ${current.grade.className}`; marker.textContent = current.grade.symbol; marker.setAttribute("aria-label", current.grade.name); square.append(marker); }
      square.setAttribute("aria-label", `${file}${rank}${piece ? ` ${piece.color === "w" ? "weiß" : "schwarz"} ${piece.type}` : " leer"}`);
      board.append(square);
    }
    const score = positionIndex === 0 ? rows[0].beforeWhite : rows[positionIndex - 1].afterWhite;
    const delta = previousIndex === null ? 0 : positionIndex - previousIndex;
    if (Math.abs(delta) === 1 && previousState) {
      const moved = delta > 0 ? rows[positionIndex - 1] : rows[previousIndex - 1];
      const fromSquare = delta > 0 ? moved.from : moved.to;
      const toSquare = delta > 0 ? moved.to : moved.from;
      const animate = (from, to) => {
        const oldPieceData = previousState?.[from];
        const oldRect = previousRects.get(from);
        const destinationSquare = board.querySelector(`.square[data-index="${to}"]`);
        const landingPiece = destinationSquare?.querySelector(".piece");
        if (!oldPieceData || !oldRect || !landingPiece || !destinationSquare) return;
        const rect = landingPiece.getBoundingClientRect();
        const dx = oldRect.left - rect.left, dy = oldRect.top - rect.top;
        const duration = Number(editPrefs.duration) || 430;
        let motion = editPrefs.motion || "slide";
        let rotation = editPrefs.rotation === "random" ? (Math.random() < .5 ? -360 : 360) : Number(editPrefs.rotation || 0);
        if (effectEnabled("motion-rotate") && rotation === 0) rotation = 360;
        const start = "translate(0,0) rotate(0deg) scale(1)";
        const end = `translate(${-dx}px,${-dy}px) rotate(${rotation}deg) scale(1)`;
        const lift = Math.min(72, Math.max(26, Math.hypot(dx, dy) * .19));
        const flying = createChessPiece(oldPieceData, from);
        flying.classList.add("piece-flight", "moving");
        flying.style.left = `${oldRect.left - boardRect.left - board.clientLeft}px`; flying.style.top = `${oldRect.top - boardRect.top - board.clientTop}px`;
        flying.style.width = `${oldRect.width}px`; flying.style.height = `${oldRect.height}px`;
        landingPiece.style.visibility = "hidden";
        board.append(flying);
        let midTransform = `translate(${-dx / 2}px,${-dy / 2}px) rotate(${rotation / 2}deg) scale(1.08)`;
        if (motion === "arc" || effectEnabled("motion-arc")) midTransform = `translate(${-dx / 2}px,${-dy / 2 - lift}px) rotate(${rotation / 2}deg) scale(1.12)`;
        else if (motion === "bounce" || effectEnabled("motion-bounce")) midTransform = `translate(${-dx / 2}px,${-dy / 2}px) rotate(${rotation / 2}deg) scale(1.14, .88)`;
        else if (motion === "spin") midTransform = `translate(${-dx / 2}px,${-dy / 2}px) rotate(${180 + rotation / 2}deg) scale(1.12)`;
        if (motion === "flip" || effectEnabled("motion-flip")) midTransform += " rotateY(180deg)";
        if (motion === "warp" || effectEnabled("motion-warp")) midTransform += " scaleX(.72) scaleY(1.18)";
        if (motion === "fade" || effectEnabled("motion-teleport")) midTransform += " scale(.82)";
        if (effectEnabled("motion-squash")) midTransform += " scale(1.18,.78)";
        const frames = [{ transform: start, opacity: 1, offset: 0 }, { transform: midTransform, opacity: motion === "fade" ? .7 : 1, offset: .52 }, { transform: end, opacity: 1, offset: 1 }];
        if (effectEnabled("motion-teleport")) frames[1].opacity = .82;
        const animation = flying.animate(frames, { duration, easing: motion === "bounce" || effectEnabled("motion-bounce") ? "cubic-bezier(.25,1.65,.5,1)" : "cubic-bezier(.2,.75,.25,1)", fill: "forwards" });
        board._pieceAnimations.push(animation);
        const cleanup = () => { flying.remove(); landingPiece.style.visibility = ""; };
        animation.onfinish = cleanup; animation.oncancel = cleanup;
        if (effectEnabled("motion-echo")) {
          const echo = createChessPiece(oldPieceData, from); echo.classList.add("piece-echo");
          echo.style.left = `${oldRect.left - boardRect.left}px`; echo.style.top = `${oldRect.top - boardRect.top}px`; echo.style.width = `${oldRect.width}px`; echo.style.height = `${oldRect.height}px`; board.append(echo); setTimeout(() => echo.remove(), duration);
        }
        if (effectEnabled("motion-trail")) {
          const trail = document.createElement("i"); trail.className = "move-trail";
          trail.style.left = `${oldRect.left + oldRect.width / 2 - boardRect.left}px`; trail.style.top = `${oldRect.top + oldRect.height / 2 - boardRect.top}px`;
          trail.style.width = `${Math.hypot(dx, dy)}px`; trail.style.transform = `rotate(${Math.atan2(-dy, -dx)}rad)`; board.append(trail); setTimeout(() => trail.remove(), duration);
        }
        if (effectEnabled("motion-impact")) {
          const cell = destinationSquare, ring = document.createElement("i");
          if (cell) { ring.className = "landing-ring"; cell.append(ring); setTimeout(() => ring.remove(), duration + 250); }
        }
      };
      animate(fromSquare, toSquare);
      if (moved.boardBefore[moved.from]?.type === "K" && Math.abs(moved.to % 8 - moved.from % 8) === 2) {
        const rankStart = Math.floor(moved.from / 8), queenSide = moved.to % 8 < moved.from % 8;
        animate(rankStart * 8 + (queenSide ? 0 : 7), rankStart * 8 + (queenSide ? 3 : 5));
      }
      const captureSquare = moved.to;
      if (moved.san.includes("x") && delta > 0 && previousState[captureSquare]) {
        const oldCaptured = previousState[captureSquare], oldRect = previousRects.get(captureSquare);
        if (oldRect) {
          const ghost = document.createElement("div"); ghost.className = "capture-ghost"; ghost.append(createChessPiece(oldCaptured, captureSquare));
          ghost.style.left = `${oldRect.left - boardRect.left}px`; ghost.style.top = `${oldRect.top - boardRect.top}px`; ghost.style.width = `${oldRect.width}px`; ghost.style.height = `${oldRect.height}px`; board.append(ghost);
          requestAnimationFrame(() => ghost.classList.add("fade-out")); setTimeout(() => ghost.remove(), 460);
        }
      }
      if (moved.san.includes("x") && delta < 0) {
        const restored = board.querySelector(`.piece[data-square="${captureSquare}"]`);
        if (restored) { restored.classList.add("piece-appear"); requestAnimationFrame(() => restored.classList.remove("piece-appear")); }
      }
    }
    renderedIndex = positionIndex;
    const bounded = Math.max(-4, Math.min(4, score));
    evalWhite.style.height = `${Math.max(5, Math.min(95, 50 + bounded * 11))}%`;
    evalLabel.textContent = formatWhiteEval(score);
    positionLabel.textContent = `${positionIndex} / ${rows.length} Halbzüge`;
    const editTitle = $("edit-title-overlay"), editLower = $("edit-lower-overlay"), editMove = $("edit-move-overlay"), editEval = $("edit-eval-overlay"), editProgress = $("edit-progress-fill");
    if (editTitle) editTitle.textContent = current ? `${moveNumber(positionIndex - 1)}  ${current.san}` : "PARTIE ANALYSE";
    if (editLower) editLower.textContent = current ? `${current.grade.symbol}  ${current.grade.name}  ·  ${formatWhiteEval(current.afterWhite)}` : "Lokale Partieanalyse";
    if (editMove) editMove.textContent = current ? `${current.grade.symbol}  ${current.grade.name}` : "AUSGANGSSTELLUNG";
    if (editEval) editEval.textContent = formatWhiteEval(score);
    if (editProgress) editProgress.style.width = `${Math.round(positionIndex / rows.length * 100)}%`;
    currentMove.textContent = current ? `${moveNumber(positionIndex - 1)} ${current.san}` : "Ausgangsstellung";
    badge.textContent = current ? current.grade.name : "Ausgangsstellung";
    badge.className = `classification${current?.grade.className ? ` ${current.grade.className}` : ""}`;
    moveBanner.className = `move-banner${current?.grade.className === "brilliant" ? " brilliant" : ""}`;
    beforeValue.textContent = current ? formatWhiteEval(current.beforeWhite) : "—";
    afterValue.textContent = current ? formatWhiteEval(current.afterWhite) : "—";
    engineValue.textContent = current ? uciToSan(current.bestmove, current.boardBefore) : "—";
    lossValue.textContent = current ? `${(current.grade.loss * 100).toFixed(1)} %` : "—";
    for (const chip of moveList.querySelectorAll(".move-chip")) chip.classList.toggle("selected", Number(chip.dataset.ply) === positionIndex);
    prev.disabled = positionIndex === 0; first.disabled = positionIndex === 0;
    next.disabled = positionIndex === rows.length; last.disabled = positionIndex === rows.length;
  }
  let previewToken = 0;
  activeReview.refreshBoard = drawBoard;
  activeReview.previewMove = (effectId) => {
    if (!rows.length) return;
    const target = positionIndex > 0 ? positionIndex : 1;
    const row = rows[target - 1];
    const brilliantDemo = !!effectId?.startsWith("brilliant-") && row.grade.className !== "brilliant";
    studioPreview.classList.toggle("effect-demo-brilliant", brilliantDemo);
    const hint = $("preview-hint");
    if (hint) hint.textContent = brilliantDemo ? "Demo-Vorschau · Brillant-Effekt" : "Ein Zug wird mit deinen Effekten abgespielt";
    const token = ++previewToken;
    positionIndex = target - 1; renderedIndex = null; drawBoard();
    requestAnimationFrame(() => { if (token !== previewToken) return; positionIndex = target; drawBoard(); });
  };
  function setPosition(index) {
    const token = ++previewToken;
    const target = Math.max(0, Math.min(rows.length, index));
    const diff = target - positionIndex;
    if (Math.abs(diff) > 1) {
      const seekStart = diff > 0 ? target - 1 : target + 1;
      positionIndex = Math.max(0, Math.min(rows.length, seekStart)); renderedIndex = null; drawBoard();
      requestAnimationFrame(() => { if (token !== previewToken) return; positionIndex = target; drawBoard(); });
    } else { positionIndex = target; drawBoard(); }
  }
  let playDelay = Number(speed.value);
  const advance = () => { if (positionIndex >= rows.length) { clearInterval(timer); timer = undefined; autoplay.textContent = "▶ Abspielen"; } else setPosition(positionIndex + 1); };
  speed.addEventListener("change", () => { playDelay = Number(speed.value); if (timer) { clearInterval(timer); timer = setInterval(advance, playDelay); } });
  first.addEventListener("click", () => setPosition(0)); prev.addEventListener("click", () => setPosition(positionIndex - 1));
  next.addEventListener("click", () => setPosition(positionIndex + 1)); last.addEventListener("click", () => setPosition(rows.length));
  flip.addEventListener("click", () => { flipped = !flipped; drawBoard(); });
  autoplay.addEventListener("click", () => {
    if (timer) { clearInterval(timer); timer = undefined; autoplay.textContent = "▶ Abspielen"; return; }
    autoplay.textContent = "Ⅱ Pause";
    if (positionIndex >= rows.length) setPosition(0);
    timer = setInterval(advance, playDelay);
  });
  critical.addEventListener("click", () => {
    const found = rows.findIndex((row, i) => i + 1 > positionIndex && ["Ungenauigkeit", "Fehler", "Patzer"].includes(row.grade.name));
    if (found >= 0) setPosition(found + 1);
  });
  document.onkeydown = (event) => {
    if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
    if (event.key === "ArrowLeft") { event.preventDefault(); setPosition(positionIndex - 1); }
    if (event.key === "ArrowRight") { event.preventDefault(); setPosition(positionIndex + 1); }
  };
  drawBoard();
}
analyzeButton.addEventListener("click", async () => {
  analyzeButton.disabled = true; stopButton.disabled = false; stopped = false;
  activeReview = undefined; editModeButton.disabled = true;
  resultBox.replaceChildren(); progress.style.width = "0%";
  try {
    const parsed = parsePgn(pgnInput.value);
    const moves = convertMoves(parsed.sans);
    await startEngine();
    const rows = [];
    for (let i = 0; i < moves.length; i++) {
      if (stopped) break;
      setStatus(`Analysiere ${i + 1} von ${moves.length}…`);
      const result = await search(moves[i].before, Number(depthInput.value));
      rows.push({ ...moves[i], bestmove: result.bestmove, pv: result.pv, score: result.score, beforeWhite: scoreToWhite(result.score, moves[i].color) });
      progress.style.width = `${Math.round((i + 1) / moves.length * 90)}%`;
    }
    if (rows.length) {
      setStatus("Bewerte die Schlussstellung…");
      const finalMoves = moves.slice(0, rows.length).map(move => move.uci);
      const finalTurn = rows.length % 2 ? "b" : "w";
      const finalResult = await search(finalMoves, Number(depthInput.value));
      const finalWhite = scoreToWhite(finalResult.score, finalTurn);
      rows.forEach((row, i) => {
        row.afterWhite = i + 1 < rows.length ? rows[i + 1].beforeWhite : finalWhite;
        row.bestSan = uciToSan(row.bestmove, row.boardBefore);
        row.grade = classify(row);
      });
      renderReview(rows, moves, parsed.result, Number(depthInput.value));
    }
    progress.style.width = stopped ? progress.style.width : "100%";
    setStatus(stopped ? `Nach ${rows.length} Zügen angehalten` : "Analyse fertig · mit ← → durchgehen");
  } catch (error) {
    showMessage(error?.message || "Die Analyse konnte nicht gestartet werden.", true);
    setStatus("Analyse fehlgeschlagen");
  } finally {
    analyzeButton.disabled = false; stopButton.disabled = true;
  }
});
stopButton.addEventListener("click", () => {
  stopped = true;
  if (worker && pendingSearch) worker.postMessage("stop");
  setStatus("Stoppe nach dieser Stellung …");
});

function effectEnabled(id) { return document.body.classList.contains("edit-mode-active") && !!studioPreview?.classList.contains(`fx-${id}`); }
function persistEditPrefs() {
  try { localStorage.setItem("localChessEditPrefs", JSON.stringify(editPrefs)); } catch (_) { /* Preferences stay active for this tab. */ }
}
function applyEditPrefs() {
  for (const group of EFFECT_GROUPS) for (const [id] of group.effects) studioPreview.classList.toggle(`fx-${id}`, editPrefs.effects.includes(id));
  studioPreview.dataset.motion = editPrefs.motion;
  studioPreview.dataset.palette = editPrefs.palette;
  studioPreview.dataset.pieceStyle = editPrefs.pieceStyle;
  studioPreview.dataset.frame = editPrefs.frame;
  $("motion-style").value = editPrefs.motion;
  $("rotation-style").value = editPrefs.rotation;
  $("move-duration").value = editPrefs.duration;
  $("duration-label").textContent = `${editPrefs.duration} ms`;
  $("piece-style").value = editPrefs.pieceStyle;
  $("board-palette").value = editPrefs.palette;
  $("frame-format").value = editPrefs.frame;
  const active = editPrefs.effects.length;
  $("active-effect-count").textContent = `${active} / 50 aktiv`;
  document.querySelectorAll("input[data-effect]").forEach(input => { input.checked = editPrefs.effects.includes(input.dataset.effect); });
  persistEditPrefs();
}
function buildEffectControls() {
  const root = $("effect-groups"); root.replaceChildren();
  let swatchIndex = 0;
  for (const group of EFFECT_GROUPS) {
    const section = document.createElement("details"); section.className = "effect-group";
    const summary = document.createElement("summary"); summary.className = "effect-group-heading";
    const title = document.createElement("strong"); title.textContent = group.name.replace(/^\d+\s*[·.-]\s*/, "");
    const count = document.createElement("span"); count.textContent = `${group.effects.length} Effekte`;
    summary.append(title, count);
    const items = document.createElement("div"); items.className = "effect-items";
    for (const [id, name, description] of group.effects) {
      const label = document.createElement("label"); label.className = "effect-item"; label.dataset.search = `${name} ${description}`.toLowerCase();
      const input = document.createElement("input"); input.type = "checkbox"; input.dataset.effect = id; input.checked = editPrefs.effects.includes(id);
      input.addEventListener("change", () => { editPrefs.effects = Array.from(document.querySelectorAll("input[data-effect]:checked"), item => item.dataset.effect); applyEditPrefs(); activeReview?.previewMove?.(id); });
      const copy = document.createElement("span"); copy.className = "effect-copy";
      const strong = document.createElement("strong"); strong.textContent = name;
      const small = document.createElement("small"); small.textContent = description;
      const demo = document.createElement("i"); demo.className = `effect-swatch swatch-${id} swatch-shape-${swatchIndex % 8}`; demo.style.setProperty("--swatch-hue", `${(swatchIndex * 41) % 360}deg`); swatchIndex++; demo.setAttribute("aria-hidden", "true");
      copy.append(strong, small); label.append(input, demo, copy); items.append(label);
    }
    section.append(summary, items); root.append(section);
  }
  $("effect-search").addEventListener("input", event => {
    const needle = event.target.value.trim().toLowerCase();
    document.querySelectorAll(".effect-item").forEach(item => { item.hidden = !!needle && !item.dataset.search.includes(needle); });
    document.querySelectorAll(".effect-group").forEach(group => { group.hidden = !group.querySelector(".effect-item:not([hidden])"); if (needle && !group.hidden) group.open = true; });
  });
}
function setEffectPreset(name) {
  if (name === "all") editPrefs.effects = EFFECT_GROUPS.flatMap(group => group.effects.map(([id]) => id));
  else if (name === "off") editPrefs.effects = [];
  else if (name === "default") editPrefs.effects = [...DEFAULT_EFFECTS];
  else if (name === "clean") editPrefs.effects = ["board-last-glow", "board-from-to", "piece-shadow", "overlay-move-label", "overlay-quality-tag"];
  else if (name === "cinema") editPrefs.effects = ["motion-trail", "motion-arc", "motion-impact", "brilliant-aura", "brilliant-rays", "brilliant-ring", "board-vignette", "board-shine", "piece-shadow", "piece-gloss", "overlay-title", "overlay-lower-third", "overlay-letterbox", "overlay-cinema", "overlay-light-leak", "overlay-progress"];
  else if (name === "brilliant") editPrefs.effects = ["motion-trail", "motion-bounce", "motion-impact", "brilliant-aura", "brilliant-pulse", "brilliant-stars", "brilliant-rays", "brilliant-ring", "brilliant-flash", "brilliant-sweep", "brilliant-confetti", "brilliant-spotlight", "brilliant-scale", "board-last-glow", "board-from-to", "piece-shadow", "piece-aura", "overlay-quality-tag", "overlay-move-label", "overlay-eval-chip"];
  applyEditPrefs();
  activeReview?.previewMove?.();
}
function setWorkspaceMode(mode) {
  if (mode === "edit" && !activeReview) { setStatus("Erst eine beendete Partie analysieren."); return; }
  const editing = mode === "edit";
  if (editing) {
    studioPreview.append(activeReview.layout, activeReview.movesPanel);
    editStudio.hidden = false; resultBox.hidden = true; importPanel.hidden = true;
    document.body.classList.add("edit-mode-active");
    applyEditPrefs();
  } else {
    if (activeReview) resultBox.append(activeReview.layout, activeReview.movesPanel);
    editStudio.hidden = true; resultBox.hidden = false; importPanel.hidden = false;
    document.body.classList.remove("edit-mode-active");
  }
  analysisModeButton.classList.toggle("active", !editing);
  editModeButton.classList.toggle("active", editing);
}
const canvasPieceImages = new Map();
function canvasPieceImage(piece) {
  const key = `${editPrefs.pieceStyle}-${piece.color}${piece.type}`;
  if (canvasPieceImages.has(key)) return canvasPieceImages.get(key);
  const image = new Image();
  const white = piece.color === "w";
  let top = white ? "#fffdf6" : "#777b85", middle = white ? "#f1eee5" : "#383b43", bottom = white ? "#c7c4bb" : "#17191e";
  if (editPrefs.pieceStyle === "wood") { top = white ? "#fff1d3" : "#9a6037"; middle = white ? "#ddc39c" : "#704126"; bottom = white ? "#aa8b62" : "#321d15"; }
  if (editPrefs.pieceStyle === "marble") { top = white ? "#fffefa" : "#60636b"; middle = white ? "#e8e7e2" : "#363942"; bottom = white ? "#b9bec4" : "#161920"; }
  if (editPrefs.pieceStyle === "glass") { top = white ? "#ffffff" : "#697984"; middle = white ? "#cbe6e8" : "#34444e"; bottom = white ? "#83aab0" : "#121c24"; }
  if (editPrefs.pieceStyle === "gold") { top = white ? "#fff9e9" : "#6f6650"; middle = white ? "#ddd0a6" : "#36332b"; bottom = white ? "#9e8c5c" : "#151512"; }
  const stroke = white ? "#56534d" : "#090a0d", detail = white ? "#9d9a90" : "#c1c4c9";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" color="${detail}"><defs><linearGradient id="g" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="${top}"/><stop offset=".46" stop-color="${middle}"/><stop offset="1" stop-color="${bottom}"/></linearGradient><linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".48"/><stop offset=".5" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient></defs><g fill="url(#g)" stroke="${stroke}" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round">${pieceShapes[piece.type]}</g><g fill="url(#s)" stroke="none">${pieceShapes[piece.type]}</g><g fill="none" stroke="${detail}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" opacity=".82">${pieceDetails[piece.type]}</g></svg>`;
  const promise = new Promise((resolve, reject) => { image.onload = () => resolve(image); image.onerror = reject; image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
  canvasPieceImages.set(key, promise);
  return promise;
}
function paletteColors() {
  return ({ ocean: ["#eeeed2", "#769656"], forest: ["#eef0d8", "#607d47"], violet: ["#eeeaf2", "#81758e"], sand: ["#f3e8d3", "#b59b74"], classic: ["#f0d9b5", "#b58863"], blue: ["#dce6ed", "#54758a"], rose: ["#f2e9e6", "#b78e8b"], mono: ["#eee", "#777"] })[editPrefs.palette] || ["#eeeed2", "#769656"];
}
function gradeColor(grade) {
  return ({ brilliant: "#26b7ad", best: "#82b74b", excellent: "#8cbf55", good: "#a4bd57", inaccuracy: "#e0bd42", mistake: "#e88c39", blunder: "#d6534e" })[grade?.className] || "#79808a";
}
function drawQualityIcon(ctx, grade, x, y, size) {
  if (!grade) return;
  const color = gradeColor(grade), cx = x + size / 2, cy = y + size / 2;
  ctx.save(); ctx.shadowColor = `${color}aa`; ctx.shadowBlur = size * .18;
  ctx.fillStyle = color; ctx.beginPath();
  if (grade.className === "brilliant") {
    ctx.moveTo(cx, y); ctx.lineTo(x + size, cy); ctx.lineTo(cx, y + size); ctx.lineTo(x, cy); ctx.closePath();
  } else if (grade.className === "best") {
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, radius = i % 2 ? size * .22 : size * .48; const px = cx + Math.cos(a) * radius, py = cy + Math.sin(a) * radius; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.closePath();
  } else { ctx.arc(cx, cy, size * .46, 0, Math.PI * 2); }
  ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `900 ${size * .58}px system-ui`;
  const symbol = grade.className === "brilliant" ? "✦" : grade.className === "best" ? "✓" : grade.className === "inaccuracy" ? "?" : grade.className === "blunder" ? "×" : grade.className === "mistake" ? "!" : "✓";
  ctx.fillText(symbol, cx, cy + size * .025); ctx.restore();
}
async function drawBoardFrame(ctx, boardState, options = {}) {
  const { moving, secondaryMove, progress = 0, grade, showBadge = true } = options;
  const width = ctx.canvas.width, height = ctx.canvas.height, boardSize = Math.min(width, height) * .94;
  const left = (width - boardSize) / 2, top = (height - boardSize) / 2, cell = boardSize / 8;
  ctx.clearRect(0, 0, width, height); ctx.fillStyle = "#20231f"; ctx.fillRect(0, 0, width, height);
  const [light, dark] = paletteColors();
  for (let index = 0; index < 64; index++) {
    const row = Math.floor(index / 8), file = index % 8, x = left + file * cell, y = top + row * cell;
    ctx.fillStyle = ((row + file) % 2) ? dark : light; ctx.fillRect(x, y, cell + .5, cell + .5);
    if (grade?.className === "brilliant" && editPrefs.effects.includes("brilliant-spotlight") && moving && index !== moving.from && index !== moving.to) { ctx.fillStyle = "#18201766"; ctx.fillRect(x, y, cell + .5, cell + .5); }
    if ((row + file) % 2 === 0) { ctx.fillStyle = dark; ctx.font = `600 ${cell * .095}px system-ui`; ctx.textAlign = "left"; ctx.textBaseline = "bottom"; ctx.fillText(files[file], x + cell * .035, y + cell * .98); ctx.textAlign = "right"; ctx.textBaseline = "top"; ctx.fillText(String(8 - row), x + cell * .965, y + cell * .025); }
  }
  if (moving && editPrefs.effects.includes("board-from-to")) {
    const ax = left + (moving.from % 8 + .5) * cell, ay = top + (Math.floor(moving.from / 8) + .5) * cell;
    const bx = left + (moving.to % 8 + .5) * cell, by = top + (Math.floor(moving.to / 8) + .5) * cell;
    ctx.save(); ctx.strokeStyle = "#ffffffcc"; ctx.fillStyle = "#ffffffcc"; ctx.lineWidth = cell * .035; ctx.setLineDash([cell * .12, cell * .07]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]); ctx.translate(bx, by); ctx.rotate(Math.atan2(by - ay, bx - ax)); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-cell * .13, -cell * .08); ctx.lineTo(-cell * .13, cell * .08); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  if (moving && editPrefs.effects.includes("board-grid")) { ctx.save(); ctx.strokeStyle = "#ffffff40"; ctx.lineWidth = Math.max(1, cell * .008); for (let n = 1; n < 8; n++) { ctx.beginPath(); ctx.moveTo(left + n * cell, top); ctx.lineTo(left + n * cell, top + boardSize); ctx.stroke(); ctx.beginPath(); ctx.moveTo(left, top + n * cell); ctx.lineTo(left + boardSize, top + n * cell); ctx.stroke(); } ctx.restore(); }
  if (moving && editPrefs.effects.includes("board-last-glow")) {
    for (const square of [moving.from, moving.to]) { const x = left + (square % 8) * cell, y = top + Math.floor(square / 8) * cell; ctx.fillStyle = "#f2d76c88"; ctx.fillRect(x, y, cell, cell); }
  }
  for (let index = 0; index < 64; index++) {
    const piece = boardState[index]; if (!piece || (moving && index === moving.from) || (secondaryMove && index === secondaryMove.from)) continue;
    if (moving && progress >= .75 && (index === moving.captureSquare || (index === moving.to && piece.color !== boardState[moving.from]?.color))) continue;
    const image = await canvasPieceImage(piece), x = left + (index % 8) * cell, y = top + Math.floor(index / 8) * cell;
    ctx.save(); if (editPrefs.effects.includes("piece-shadow")) { ctx.shadowColor = "#0008"; ctx.shadowBlur = cell * .08; ctx.shadowOffsetY = cell * .035; }
    const scale = editPrefs.effects.includes("piece-scale") ? .94 : .84, margin = cell * (1 - scale) / 2;
    ctx.drawImage(image, x + margin, y + margin, cell * scale, cell * scale); ctx.restore();
  }
  if (moving) {
    const piece = boardState[moving.from];
    if (piece) {
      const image = await canvasPieceImage(piece), t = Math.max(0, Math.min(1, progress));
      const fromX = left + (moving.from % 8 + .5) * cell, fromY = top + (Math.floor(moving.from / 8) + .5) * cell;
      const toX = left + (moving.to % 8 + .5) * cell, toY = top + (Math.floor(moving.to / 8) + .5) * cell;
      let eased = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      let lift = editPrefs.motion === "arc" || editPrefs.effects.includes("motion-arc") ? Math.sin(Math.PI * t) * cell * .55 : editPrefs.motion === "bounce" || editPrefs.effects.includes("motion-bounce") ? Math.sin(Math.PI * t) * cell * .18 : 0;
      if (editPrefs.effects.includes("piece-bob")) lift += Math.sin(Math.PI * t * 4) * cell * .035;
      const cx = fromX + (toX - fromX) * eased, cy = fromY + (toY - fromY) * eased - lift;
      const angle = (editPrefs.rotation === "random" ? Math.PI * 2 * t : Number(editPrefs.rotation || 0) * Math.PI / 180 * t) + (editPrefs.effects.includes("motion-rotate") || editPrefs.effects.includes("piece-rotation") ? Math.PI * 2 * t : 0);
      if (editPrefs.effects.includes("motion-trail")) { ctx.save(); ctx.globalAlpha = .2; ctx.strokeStyle = "#fff"; ctx.lineWidth = cell * .13; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(cx, cy); ctx.stroke(); ctx.restore(); }
      for (let echo = 2; echo >= 1; echo--) if (editPrefs.effects.includes("motion-echo")) { const et = Math.max(0, t - echo * .12), ex = fromX + (toX - fromX) * et, ey = top + (Math.floor(moving.from / 8) + .5) * cell + (toY - fromY) * et; ctx.save(); ctx.globalAlpha = .11 * (3 - echo); ctx.drawImage(image, ex - cell * .38, ey - cell * .38, cell * .76, cell * .76); ctx.restore(); }
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
      let sx = editPrefs.effects.includes("motion-flip") ? Math.cos(Math.PI * t) : 1, sy = editPrefs.effects.includes("motion-squash") ? 1 + .22 * Math.sin(Math.PI * t) : 1;
      if (editPrefs.effects.includes("motion-warp")) { sx *= 1 + .55 * Math.sin(Math.PI * t); sy *= 1 - .22 * Math.sin(Math.PI * t); }
      if (editPrefs.effects.includes("piece-aura") || (grade?.className === "brilliant" && editPrefs.effects.includes("brilliant-aura"))) { ctx.shadowColor = grade?.className === "brilliant" ? "#38d8cf" : "#f8dd71"; ctx.shadowBlur = cell * .25; }
      if (editPrefs.effects.includes("piece-color")) { ctx.shadowColor = ({ ocean: "#72b8a8", forest: "#86ad60", violet: "#9478b7", sand: "#c2a069", classic: "#ba9869", blue: "#77a4c1", rose: "#c78992", mono: "#fff" })[editPrefs.palette] || "#82a973"; ctx.shadowBlur = cell * .13; }
      if (editPrefs.effects.includes("motion-teleport")) ctx.globalAlpha = .72 + .28 * Math.abs(Math.cos(Math.PI * t));
      const figureScale = editPrefs.effects.includes("piece-scale") || (grade?.className === "brilliant" && editPrefs.effects.includes("brilliant-scale")) ? 1.08 : 1;
      ctx.drawImage(image, -cell * .42 * sx * figureScale, -cell * .42 * sy * figureScale, cell * .84 * sx * figureScale, cell * .84 * sy * figureScale);
      if (editPrefs.effects.includes("piece-gloss")) { ctx.globalAlpha = .45; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(-cell * .12, -cell * .2, cell * .09, cell * .24, -.4, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      if (editPrefs.effects.includes("motion-impact") && t > .76) { ctx.save(); ctx.globalAlpha = 1 - t; ctx.strokeStyle = "#fff"; ctx.lineWidth = cell * .025; ctx.beginPath(); ctx.arc(toX, toY, cell * (.28 + .55 * t), 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
      if (grade?.className === "brilliant") {
        const pulse = Math.sin(Math.PI * t), on = id => editPrefs.effects.includes(`brilliant-${id}`);
        if (on("ring") || on("pulse")) { ctx.save(); ctx.globalAlpha = .75 * pulse; ctx.strokeStyle = on("ring") ? "#e2c757" : "#37bdb1"; ctx.lineWidth = cell * (on("pulse") ? .04 : .025); ctx.beginPath(); ctx.arc(cx, cy, cell * (.48 + .32 * pulse), 0, Math.PI * 2); ctx.stroke(); if (on("pulse")) { ctx.beginPath(); ctx.arc(cx, cy, cell * (.3 + .58 * pulse), 0, Math.PI * 2); ctx.stroke(); } ctx.restore(); }
        if (on("stars")) { ctx.save(); ctx.fillStyle = "#fff2ad"; ctx.font = `900 ${cell * .18}px system-ui`; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + t * .6, r = cell * (.58 + .12 * pulse); ctx.fillText("✦", cx + Math.cos(a) * r, cy + Math.sin(a) * r); } ctx.restore(); }
        if (on("rays")) { ctx.save(); ctx.globalAlpha = .35 * pulse; ctx.strokeStyle = "#f1d879"; ctx.lineWidth = cell * .018; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * cell * .53, cy + Math.sin(a) * cell * .53); ctx.lineTo(cx + Math.cos(a) * cell * (.9 + .18 * pulse), cy + Math.sin(a) * cell * (.9 + .18 * pulse)); ctx.stroke(); } ctx.restore(); }
        if (on("confetti")) { ctx.save(); const colors = ["#e2c354", "#51bbb1", "#f08c70", "#fff1ae"]; for (let i = 0; i < 14; i++) { const a = i * 2.4, r = cell * (.5 + ((i * 7 % 11) / 11) * .55) * pulse; ctx.fillStyle = colors[i % colors.length]; ctx.save(); ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.rotate(a); ctx.fillRect(-cell * .025, -cell * .045, cell * .05, cell * .09); ctx.restore(); } ctx.restore(); }
        if (on("sweep")) { ctx.save(); ctx.globalAlpha = .65 * pulse; ctx.strokeStyle = "#fff5bd"; ctx.lineWidth = cell * .045; ctx.beginPath(); ctx.moveTo(left, cy + cell * .65); ctx.lineTo(left + boardSize * t, cy - cell * .65); ctx.stroke(); ctx.restore(); }
        if (on("flash") && t < .14) { ctx.save(); ctx.globalAlpha = (1 - t / .14) * .25; ctx.fillStyle = "#fff"; ctx.fillRect(left, top, boardSize, boardSize); ctx.restore(); }
      }
    }
  }
  if (moving && editPrefs.effects.includes("board-vignette")) { const g = ctx.createRadialGradient(left + boardSize / 2, top + boardSize / 2, boardSize * .2, left + boardSize / 2, top + boardSize / 2, boardSize * .7); g.addColorStop(0, "#0000"); g.addColorStop(1, "#10170f66"); ctx.fillStyle = g; ctx.fillRect(left, top, boardSize, boardSize); }
  if (moving && editPrefs.effects.includes("board-scanlines")) { ctx.save(); ctx.strokeStyle = "#19231822"; ctx.lineWidth = 1; for (let y = top; y < top + boardSize; y += Math.max(4, cell * .08)) { ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(left + boardSize, y); ctx.stroke(); } ctx.restore(); }
  if (moving && editPrefs.effects.includes("board-shine")) { ctx.save(); const shineX = left + boardSize * ((progress * 1.8) % 1); const g = ctx.createLinearGradient(shineX - cell, top, shineX + cell, top + boardSize); g.addColorStop(0, "#fff0"); g.addColorStop(.5, "#fff5"); g.addColorStop(1, "#fff0"); ctx.fillStyle = g; ctx.fillRect(left, top, boardSize, boardSize); ctx.restore(); }
  if (secondaryMove) {
    const piece = boardState[secondaryMove.from];
    if (piece) {
      const image = await canvasPieceImage(piece), t = Math.max(0, Math.min(1, progress));
      const sx = left + (secondaryMove.from % 8 + .5) * cell, sy = top + (Math.floor(secondaryMove.from / 8) + .5) * cell;
      const ex = left + (secondaryMove.to % 8 + .5) * cell, ey = top + (Math.floor(secondaryMove.to / 8) + .5) * cell;
      const eased = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      ctx.drawImage(image, sx + (ex - sx) * eased - cell * .4, sy + (ey - sy) * eased - cell * .4, cell * .8, cell * .8);
    }
  }
  if (moving && showBadge && grade) {
    const x = left + (moving.to % 8) * cell + cell * .62, y = top + Math.floor(moving.to / 8) * cell + cell * .04;
    drawQualityIcon(ctx, grade, x, y, cell * .32);
  }
  ctx.strokeStyle = "#161a17"; ctx.lineWidth = Math.max(2, boardSize * .004); ctx.strokeRect(left, top, boardSize, boardSize);
}
function capturedSquareFor(row) {
  if (!row.san.includes("x")) return null;
  return row.boardBefore[row.to] ? row.to : Math.floor(row.from / 8) * 8 + row.to % 8;
}
function castleRookMove(row) {
  if (row.boardBefore[row.from]?.type !== "K" || Math.abs(row.to % 8 - row.from % 8) !== 2) return null;
  const rank = Math.floor(row.from / 8), queenSide = row.to % 8 < row.from % 8;
  return { from: rank * 8 + (queenSide ? 0 : 7), to: rank * 8 + (queenSide ? 3 : 5) };
}
function exportScopeMoves() {
  if (!activeReview) return [];
  if ($("export-scope").value === "game") return activeReview.rows;
  const position = activeReview.getPosition?.() || 0, index = Math.max(0, Math.min(activeReview.rows.length - 1, position ? position - 1 : 0));
  return activeReview.rows[index] ? [activeReview.rows[index]] : [];
}
async function exportEditFrame() {
  const row = exportScopeMoves()[0], canvas = document.createElement("canvas");
  if (!row) return;
  const dimensions = editPrefs.frame === "vertical" ? [1080,1920] : editPrefs.frame === "square" ? [1200,1200] : [1920,1080];
  canvas.width = dimensions[0]; canvas.height = dimensions[1];
  await drawBoardFrame(canvas.getContext("2d"), row.boardBefore, { moving: { from: row.from, to: row.to, captureSquare: capturedSquareFor(row) }, secondaryMove: castleRookMove(row), progress: 1, grade: row.grade });
  canvas.toBlob(blob => { if (!blob) return; const url = URL.createObjectURL(blob), link = document.createElement("a"); link.href = url; link.download = `schachzug-${activeReview.rows.indexOf(row) + 1}.png`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1500); }, "image/png");
}
let cancelVideoExport = false;
async function exportEditVideo() {
  if (!activeReview || typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) { $("video-export-status").textContent = "Videoexport nicht verfügbar"; return; }
  const rows = exportScopeMoves(); if (!rows.length) return;
  const button = $("export-video"), stop = $("cancel-video-export"), status = $("video-export-status"), progress = $("video-export-progress");
  const duration = Number($("export-motion-duration").value), fps = 30, holdMs = 260, canvas = document.createElement("canvas");
  const dimensions = editPrefs.frame === "vertical" ? [720,1280] : editPrefs.frame === "square" ? [960,960] : [1280,720];
  canvas.width = dimensions[0]; canvas.height = dimensions[1];
  const stream = canvas.captureStream(fps), mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(type => MediaRecorder.isTypeSupported(type));
  if (!mimeType) { stream.getTracks().forEach(track => track.stop()); status.textContent = "Dieser Chrome-Browser kann kein WebM speichern."; return; }
  await drawBoardFrame(canvas.getContext("2d"), rows[0].boardBefore);
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 }), chunks = [];
  cancelVideoExport = false; progress.style.width = "0%"; button.disabled = true; stop.hidden = false; status.textContent = `Erstelle ${rows.length === 1 ? "Zugvideo" : "Spielvideo"} …`;
  const finished = new Promise(resolve => { recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); }; recorder.onstop = resolve; });
  recorder.start(1000);
  const frameWait = () => new Promise(resolve => setTimeout(resolve, 1000 / fps));
  try {
    await frameWait();
    for (let i = 0; i < rows.length && !cancelVideoExport; i++) {
      const row = rows[i], before = row.boardBefore;
      const holdFrames = Math.round(holdMs * fps / 1000), moveFrames = Math.max(6, Math.round(duration * fps / 1000));
      for (let f = 0; f < holdFrames && !cancelVideoExport; f++) { await drawBoardFrame(canvas.getContext("2d"), before); await frameWait(); }
      for (let f = 0; f <= moveFrames && !cancelVideoExport; f++) { await drawBoardFrame(canvas.getContext("2d"), before, { moving: { from: row.from, to: row.to, captureSquare: capturedSquareFor(row) }, secondaryMove: castleRookMove(row), progress: f / moveFrames, grade: row.grade }); await frameWait(); }
      const next = rows[i + 1]?.boardBefore || row.boardAfter;
      const endFrames = Math.round(holdMs * fps / 1000);
      for (let f = 0; f < endFrames && !cancelVideoExport; f++) { await drawBoardFrame(canvas.getContext("2d"), next, { moving: { from: row.from, to: row.to, captureSquare: capturedSquareFor(row) }, progress: 1, grade: row.grade }); await frameWait(); }
      progress.style.width = `${Math.round((i + 1) / rows.length * 100)}%`;
      status.textContent = `Video: ${i + 1} / ${rows.length} Züge`;
    }
  } catch (error) {
    status.textContent = `Export abgebrochen: ${error?.message || "unbekannter Fehler"}`;
    chunks.length = 0;
  } finally {
    recorder.stop(); await finished; stream.getTracks().forEach(track => track.stop()); button.disabled = false; stop.hidden = true;
  }
  if (chunks.length) {
    const url = URL.createObjectURL(new Blob(chunks, { type: mimeType })), link = document.createElement("a"); link.href = url; link.download = rows.length === 1 ? `schachzug-${rows[0].ply || 1}.webm` : "schachpartie-edit.webm"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    status.textContent = cancelVideoExport ? "Export gestoppt · Video gespeichert" : "Fertig · WebM heruntergeladen";
  }
}

function setupStudioUI() {
  try {
    const saved = JSON.parse(localStorage.getItem("localChessEditPrefs") || "null");
    if (saved) editPrefs = { ...editPrefs, ...saved, frame: ["wide", "vertical", "square"].includes(saved.frame) ? saved.frame : "square", duration: Math.max(120, Math.min(1600, Number(saved.duration) || 430)), effects: Array.isArray(saved.effects) ? saved.effects.filter(id => EFFECT_GROUPS.some(group => group.effects.some(effect => effect[0] === id))) : [...DEFAULT_EFFECTS] };
  } catch (_) { /* Use built-in defaults. */ }
  buildEffectControls(); applyEditPrefs();
  $("motion-style").addEventListener("change", event => { editPrefs.motion = event.target.value; studioPreview.dataset.motion = editPrefs.motion; persistEditPrefs(); });
  $("rotation-style").addEventListener("change", event => { editPrefs.rotation = event.target.value; persistEditPrefs(); });
  $("move-duration").addEventListener("input", event => { editPrefs.duration = Number(event.target.value); $("duration-label").textContent = `${editPrefs.duration} ms`; persistEditPrefs(); });
  $("piece-style").addEventListener("change", event => { editPrefs.pieceStyle = event.target.value; studioPreview.dataset.pieceStyle = editPrefs.pieceStyle; persistEditPrefs(); activeReview?.refreshBoard?.(); });
  $("board-palette").addEventListener("change", event => { editPrefs.palette = event.target.value; studioPreview.dataset.palette = editPrefs.palette; persistEditPrefs(); });
  $("frame-format").addEventListener("change", event => { editPrefs.frame = event.target.value; studioPreview.dataset.frame = editPrefs.frame; persistEditPrefs(); });
  $("effects-all-on").addEventListener("click", () => setEffectPreset("all"));
  $("effects-all-off").addEventListener("click", () => setEffectPreset("off"));
  $("effects-reset").addEventListener("click", () => setEffectPreset("default"));
  $("preset-clean").addEventListener("click", () => setEffectPreset("clean"));
  $("preset-cinematic").addEventListener("click", () => setEffectPreset("cinema"));
  $("preset-brilliant").addEventListener("click", () => setEffectPreset("brilliant"));
  $("export-frame").addEventListener("click", exportEditFrame);
  $("export-video").addEventListener("click", exportEditVideo);
  $("cancel-video-export").addEventListener("click", () => { cancelVideoExport = true; $("video-export-status").textContent = "Stoppe nach diesem Bild …"; });
  $("export-motion-duration").addEventListener("input", event => { $("export-duration-label").textContent = `${event.target.value} ms`; });
  $("preview-current-move").addEventListener("click", () => activeReview?.previewMove?.());
  editModeButton.addEventListener("click", () => setWorkspaceMode("edit"));
  analysisModeButton.addEventListener("click", () => setWorkspaceMode("analysis"));
}


setupStudioUI();



