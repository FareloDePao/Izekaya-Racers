(() => {
  // Sem menu de contexto (botão direito): ele roubava o foco/teclas e travava o jogo.
  const block = e => { e.preventDefault(); e.stopPropagation(); return false; };
  document.addEventListener("contextmenu", block, true);
  window.addEventListener("contextmenu", block, true);
  document.addEventListener("auxclick", e => { if (e.button !== 0) block(e); }, true);
  document.addEventListener("mousedown", e => { if (e.button === 2) block(e); }, true);
  document.addEventListener("dragstart", block, true);
  document.addEventListener("selectstart", e => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault(); }, true);

  // pétalas e leve paralaxe no cenário do menu
  (() => {
    const box = document.getElementById("petals"); if (!box) return;
    for (let i = 0; i < 16; i++) { const e = document.createElement("i"); e.style.cssText = `left:${(Math.random() * 100).toFixed(1)}%;--s:${8 + Math.random() * 10}px;--d:${9 + Math.random() * 9}s;--w:${(-Math.random() * 14).toFixed(1)}s;--x:${(-60 + Math.random() * 120).toFixed(0)}px`; box.appendChild(e); }
  })();
  const scene = document.querySelector(".scene");
  const game = document.getElementById("game");
  const loading = document.getElementById("loading-screen");
  const choice = document.getElementById("display-choice");
  const fullscreenButton = document.getElementById("choose-fullscreen");
  const windowButton = document.getElementById("choose-window");
  const choiceNote = document.getElementById("display-choice-note");
  let started = false;
  let choiceIndex = 0;

  const wait = ms => new Promise(resolve => window.setTimeout(resolve, ms));

  const loadBackground = () => new Promise(resolve => {
    const image = new Image();
    image.onload = async () => {
      try { if (image.decode) await image.decode(); } catch (_) {}
      scene.classList.add("is-loaded");
      resolve(true);
    };
    image.onerror = () => {
      console.error("IZAKAYA RACERS: não foi possível carregar o cenário.");
      resolve(false);
    };
    image.src = "assets/backgrounds/menu-background.png";
  });

  async function playIntro() {
    const minimumIntroMs = 2600;
    await wait(minimumIntroMs);
    loading.classList.add("is-dark");
    await wait(850);
    game.classList.add("intro-reveal");
    loading.classList.add("is-leaving");
    await wait(1100);
    loading.remove();
  }

  async function begin(mode) {
    if (started) return;
    started = true;
    fullscreenButton.disabled = true;
    windowButton.disabled = true;

    // Solicitação feita diretamente no clique, como exigido pelos navegadores.
    if (mode === "fullscreen") {
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } catch (error) {
        console.info("IZAKAYA RACERS: tela cheia não autorizada; continuando em modo janela.", error);
        choiceNote.textContent = "O navegador bloqueou a tela cheia. Continuando em modo janela…";
        await wait(900);
      }
    } else if (document.fullscreenElement && document.exitFullscreen) {
      try { await document.exitFullscreen(); } catch (_) {}
    }

    // A tela de créditos só começa depois da escolha do jogador.
    loading.classList.add("is-active");
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    choice.classList.add("is-closing");
    await wait(580);
    choice.remove();

    // O cenário carrega durante a tela branca de créditos e o pneu girando.
    await loadBackground();
    await playIntro();
  }

  const selectMode = mode => {
    if (started) return;
    fullscreenButton.classList.toggle("is-active", mode === "fullscreen");
    windowButton.classList.toggle("is-active", mode === "window");
    begin(mode);
  };

  const setChoice = index => {
    choiceIndex = (index + 2) % 2;
    fullscreenButton.classList.toggle("is-active", choiceIndex === 0);
    windowButton.classList.toggle("is-active", choiceIndex === 1);
    (choiceIndex === 0 ? fullscreenButton : windowButton).focus({ preventScroll: true });
  };
  const moveChoice = direction => setChoice(choiceIndex + direction);
  const confirmChoice = () => (choiceIndex === 0 ? fullscreenButton : windowButton).click();

  window.DisplayChoice = { move: moveChoice, confirm: confirmChoice, getIndex: () => choiceIndex };
  fullscreenButton.addEventListener("pointerenter", () => setChoice(0));
  windowButton.addEventListener("pointerenter", () => setChoice(1));
  fullscreenButton.addEventListener("click", () => selectMode("fullscreen"));
  windowButton.addEventListener("click", () => selectMode("window"));

  document.addEventListener("keydown", event => {
    if (started) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      setChoice(0);
    } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      setChoice(1);
    } else if (event.key === "Enter" && !event.repeat) {
      confirmChoice();
    }
  });

  // O padrão inicial de foco é tela cheia, sem iniciar automaticamente.
  fullscreenButton.focus({ preventScroll: true });
})();
