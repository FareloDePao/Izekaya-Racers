(() => {
  const overlay = document.getElementById("overlay");
  const title = document.getElementById("dialog-title");
  const content = document.getElementById("dialog-content");
  const back = document.getElementById("back-button");
  let previousFocus = null;

  let view = "options";
  // Tela cheia: API (fullscreenElement) ou F11 do navegador (janela ocupa o monitor inteiro).
  const isFull = () => !!document.fullscreenElement || window.matchMedia("(display-mode: fullscreen)").matches || (window.innerWidth >= screen.width - 1 && window.innerHeight >= screen.height - 1);
  const syncFullscreen = () => { const b = document.getElementById("fullscreen"); if (b && b.textContent !== "BLOQUEADO") b.textContent = isFull() ? "DESATIVAR" : "ATIVAR"; };
  document.addEventListener("fullscreenchange", syncFullscreen);
  window.addEventListener("resize", () => setTimeout(syncFullscreen, 120));
  const open = (heading, html) => {
    if (!overlay.classList.contains("is-open")) previousFocus = document.activeElement;
    title.textContent = heading;
    content.innerHTML = html;
    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");
    const firstControl = content.querySelector("input, select, button") || back;
    firstControl.focus({ preventScroll: true });
    window.GameSettings.playUiSound("confirm");
  };
  let closingExit = false;
  const close = () => {
    if (!overlay.classList.contains("is-open")) return;
    const wasExit = closingExit;
    view = "options";
    overlay.classList.remove("is-open");
    overlay.setAttribute("aria-hidden", "true");
    // Não reexibe VOLTAR durante o fade da confirmação de saída.
    if (!wasExit) back.hidden = false;
    window.GameSettings.playUiSound("back");
    if (previousFocus?.focus) previousFocus.focus({ preventScroll: true });
    if (wasExit) {
      const restore = () => {
        if (!overlay.classList.contains("is-open")) back.hidden = false;
        overlay.removeEventListener("transitionend", restore);
      };
      overlay.addEventListener("transitionend", restore);
      window.setTimeout(restore, 260);
    }
    closingExit = false;
  };
  const controls = () => {
    view = "controls";
    open("CONTROLES", `
      <div class="controls-list">
        <div class="control-row"><span class="keys"><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd><em>ou</em><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><span class="what">DIRIGIR</span></div>
        <div class="control-row"><span class="keys"><kbd class="wide">ESPAÇO</kbd></span><span class="what">DRIFT</span></div>
        <div class="control-row"><span class="keys"><kbd>TAB</kbd></span><span class="what">ZOOM NO MAPA</span></div>
        <div class="control-row"><span class="keys"><kbd>R</kbd></span><span class="what">OLHAR PARA TRÁS</span></div>
        <div class="control-row"><span class="keys"><kbd>ESC</kbd></span><span class="what">PAUSAR</span></div>
      </div>
    `);
  };
  const options = () => {
    const s = window.GameSettings;
    view = "options";
    open("OPÇÕES", `
      <label class="setting-row"><span>VOLUME DOS SONS</span><span class="setting-control"><input id="volume" type="range" min="0" max="100" step="1" value="${s.get("volume")}" aria-label="Volume dos sons"><output class="setting-value" id="volume-value">${s.get("volume")}%</output></span></label>
      <label class="setting-row"><span>QUALIDADE GRÁFICA</span><select id="quality" aria-label="Qualidade gráfica"><option value="baixa">BAIXA</option><option value="media">MÉDIA</option><option value="alta">ALTA</option></select></label>
      <label class="setting-row"><span>ANTISSERRILHADO</span><select id="aa" aria-label="Antisserrilhado das bordas"><option value="on">LIGADO (FXAA)</option><option value="off">DESLIGADO</option></select></label>
      <label class="setting-row"><span>ESCALA DA INTERFACE</span><select id="resolution" aria-label="Escala da interface"><option value="auto">AUTOMÁTICA</option><option value="1920x1080">GRANDE · 1920 × 1080</option><option value="1600x900">MÉDIA · 1600 × 900</option><option value="1366x768">COMPACTA · 1366 × 768</option></select></label>
      <div class="setting-row"><span>CONTROLES</span><button class="back-button" id="open-controls" type="button">VER</button></div>
      <div class="setting-row"><span>TELA CHEIA</span><button class="back-button" id="fullscreen" type="button">${isFull() ? "DESATIVAR" : "ATIVAR"}</button></div>
      <p class="setting-note">As preferências são salvas automaticamente neste navegador. A escala ajusta a interface; a resolução física do monitor é controlada pelo sistema operacional.</p>
    `);
    document.getElementById("open-controls").addEventListener("click", controls);
    document.getElementById("quality").value = s.get("quality");
    document.getElementById("aa").value = s.get("aa");
    document.getElementById("resolution").value = s.get("resolution");
    document.getElementById("volume").addEventListener("input", e => {
      s.set("volume", Number(e.target.value));
      document.getElementById("volume-value").textContent = `${e.target.value}%`;
    });
    document.getElementById("quality").addEventListener("change", e => s.set("quality", e.target.value));
    document.getElementById("aa").addEventListener("change", e => s.set("aa", e.target.value));
    document.getElementById("resolution").addEventListener("change", e => s.set("resolution", e.target.value));
    document.getElementById("fullscreen").addEventListener("click", async e => {
      const btn = e.currentTarget;
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else if (isFull()) { btn.textContent = "USE F11"; return; }   // tela cheia do navegador (F11): a página não consegue sair sozinha
        else await document.documentElement.requestFullscreen();
        window.GameSettings.playUiSound("confirm");
      } catch (error) {
        btn.textContent = "BLOQUEADO";
        btn.title = "O navegador não permitiu alternar a tela cheia.";
      }
    });
  };
  const show = action => {
    if (action === "play") {
      window.CharacterSelect?.open();
      return;
    }
    back.hidden = action === "exit";
    closingExit = action === "exit";
    if (action === "options") options();
    if (action === "exit") open("SAIR DO JOGO?", `
      <p class="message-copy">Deseja tentar fechar esta guia?</p>
      <div class="exit-actions">
        <button class="back-button" id="close-tab" type="button">FECHAR GUIA</button>
        <button class="back-button" id="cancel-exit" type="button">CANCELAR</button>
      </div>
    `);
    const closeTab = document.getElementById("close-tab");
    if (closeTab) closeTab.addEventListener("click", () => {
      window.close();
      window.setTimeout(() => {
        if (!window.closed) {
          title.textContent = "NAVEGADOR BLOQUEOU";
          content.innerHTML = '<p class="message-copy">Este navegador não permite que páginas fechem guias abertas manualmente. Feche esta guia pelo próprio navegador.</p><div class="exit-actions"><button class="back-button" id="close-failed-cancel" type="button">CANCELAR</button></div>';
          document.getElementById("close-failed-cancel").addEventListener("click", close);
          document.getElementById("close-failed-cancel").focus({ preventScroll: true });
        }
      }, 250);
    });
    document.getElementById("cancel-exit")?.addEventListener("click", close);
  };
  document.querySelectorAll(".menu-button").forEach(button => button.addEventListener("click", () => show(button.dataset.action)));
  const closeDialog = () => (view === "controls" ? options() : close());
  back.addEventListener("click", closeDialog);
  overlay.addEventListener("click", e => { if (e.target === overlay) closeDialog(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && overlay.classList.contains("is-open")) closeDialog();
    if (!overlay.classList.contains("is-open") || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
    const items = [...overlay.querySelectorAll("button, input, select")].filter(el => !el.disabled && !el.hidden && el.getClientRects().length);
    const index = items.indexOf(document.activeElement);
    if (index >= 0) {
      e.preventDefault();
      const next = (index + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items[next].focus();
    }
  });
  window.MenuUI = {
    back: closeDialog,
    open,
    close,
    navigate(direction) {
      if (!overlay.classList.contains("is-open")) return false;
      const items = [...overlay.querySelectorAll("button, input, select")].filter(el => !el.disabled && !el.hidden && el.getClientRects().length);
      let index = items.indexOf(document.activeElement);
      if (index < 0) index = 0;
      index = (index + direction + items.length) % items.length;
      items[index]?.focus();
      return true;
    },
    adjust(direction) {
      if (!overlay.classList.contains("is-open")) return false;
      const active = document.activeElement;
      if (active instanceof HTMLInputElement && active.type === "range") {
        const step = Number(active.step) || 1;
        active.value = String(Math.max(Number(active.min), Math.min(Number(active.max), Number(active.value) + direction * step)));
        active.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      }
      if (active instanceof HTMLSelectElement) {
        active.selectedIndex = (active.selectedIndex + direction + active.options.length) % active.options.length;
        active.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
      return false;
    },
    confirm() {
      if (!overlay.classList.contains("is-open")) return false;
      document.activeElement?.click?.();
      return true;
    }
  };
})();
