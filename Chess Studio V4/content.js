(() => {
  if (!/\/game\//i.test(location.pathname)) return;

  const completedPattern = /\b(game over|checkmate|resigned|resignation|draw|stalemate|timeout|time out|won by|game drawn|partie beendet|schachmatt|aufgegeben|remis|unentschieden|zeit abgelaufen|partie gewonnen)\b/i;
  let button;

  function addButtonIfGameIsOver() {
    if (button?.isConnected) return;
    const body = document.body;
    if (!body || !completedPattern.test(body.innerText || "")) return;
    button = document.createElement("button");
    button.type = "button";
    button.textContent = "Partie lokal analysieren";
    button.setAttribute("aria-label", "Diese beendete Partie lokal mit Stockfish analysieren");
    Object.assign(button.style, {
      position: "fixed", right: "18px", bottom: "18px", zIndex: "2147483647",
      padding: "12px 16px", border: "0", borderRadius: "10px", cursor: "pointer",
      color: "#111", background: "#f2f2f3", border: "1px solid #222", font: "600 14px system-ui",
      boxShadow: "0 3px 16px #0005"
    });
    button.addEventListener("click", () => chrome.runtime.sendMessage({ type: "open-review" }));
    body.append(button);
  }

  addButtonIfGameIsOver();
  let scanTimer;
  const observer = new MutationObserver(() => {
    if (scanTimer) return;
    scanTimer = setTimeout(() => { scanTimer = undefined; addButtonIfGameIsOver(); }, 500);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  setTimeout(() => observer.disconnect(), 30 * 60 * 1000);
})();
