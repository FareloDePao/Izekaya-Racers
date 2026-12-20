/* IZAKAYA RACERS — tela cheia que não fecha com o ESC.
   O navegador sai da tela cheia sozinho quando o ESC é apertado. No Chrome e no Edge a página pode pedir o controle
   dessa tecla (Keyboard Lock) enquanto está em tela cheia: o ESC passa a chegar ao jogo (voltar / pausar) e a tela
   cheia continua. Para sair, use o botão TELA CHEIA nas Opções (ou F11, se a tela cheia foi aberta por F11).
   Limites do navegador: segurando o ESC por cerca de 2 segundos ele ainda sai da tela cheia (trava de segurança que
   nenhuma página consegue desligar), e o Firefox e o Safari não oferecem o Keyboard Lock. */
(() => {
  const kb = navigator.keyboard;
  if (!kb || typeof kb.lock !== "function") return;
  const sync = () => {
    try {
      if (document.fullscreenElement) { const p = kb.lock(["Escape"]); if (p && p.catch) p.catch(() => {}); }
      else if (typeof kb.unlock === "function") kb.unlock();
    } catch (_) {}
  };
  document.addEventListener("fullscreenchange", sync);
  sync();
})();
