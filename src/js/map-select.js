(() => {
  const screen = document.getElementById("map-screen");
  const slots = [...screen.querySelectorAll(".map-slot")];
  const nameEl = document.getElementById("map-name");
  const descEl = document.getElementById("map-description");
  const BG = "assets/backgrounds/map-select-background.jpg";
  const MAPS = {
    toquio: { name: "CIDADE DE TÓQUIO", text: "Um circuito pelas ruas da vibrante cidade japonesa." },
    vilarejo: { name: "VILAREJO RURAL", text: "Casas de madeira, lanternas e um portal torii ao entardecer." },
    campos: { name: "CAMPOS DE ARROZ", text: "Curvas largas entre terraços, cerejeiras e montanhas rosadas." },
    aleatorio: { name: "ALEATÓRIO", text: "Deixe a sorte escolher um dos três mapas para você." }
  };
  const REAL_MAPS = ["toquio", "vilarejo", "campos"];
  let selected = 0;
  let locked = false;
  let status = null;
  const isOpen = () => screen.classList.contains("is-active");
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  const render = () => {
    slots.forEach((slot, i) => { slot.classList.toggle("is-selected", i === selected); slot.setAttribute("aria-selected", i === selected ? "true" : "false"); });
    const m = MAPS[slots[selected].dataset.map];
    nameEl.textContent = m.name; descEl.textContent = m.text;
    status?.remove(); status = null;
  };
  const select = (index, sound = true) => {
    if (locked || index === selected || index < 0 || index >= slots.length) return;
    selected = index; render();
    if (sound) window.GameSettings?.playUiSound("move");
  };
  const move = (dx) => { if (dx) select(Math.max(0, Math.min(slots.length - 1, selected + dx))); return true; };

  const announce = text => {
    status?.remove();
    status = document.createElement("span"); status.className = "status"; status.textContent = text;
    descEl.after(status);
  };
  const confirm = async () => {
    if (!isOpen() || locked || window.ScreenTransition?.isBusy()) return true;
    let key = slots[selected].dataset.map;
    window.GameSettings?.playUiSound("confirm");
    if (key === "aleatorio") {
      // Sorteio entre os 3 mapas, com breve animação percorrendo as opções.
      locked = true;
      const result = REAL_MAPS[Math.floor(Math.random() * REAL_MAPS.length)];
      const target = slots.findIndex(s => s.dataset.map === result);
      let i = selected;
      for (let step = 0; step < 9; step++) { i = (i + 1) % 3; selected = i; render(); await wait(90 + step * 18); }
      while (i !== target) { i = (i + 1) % 3; selected = i; render(); await wait(170); }
      key = result; locked = false;
      announce(`SORTEADO: ${MAPS[key].name}`);
    } else announce("MAPA CONFIRMADO");
    window.GameState.map = key;
    await wait(650); // deixa o resultado/seleção visível antes de escurecer
    // Escurece a tela, monta a corrida (pista 3D, pilotas e IA) e clareia já dentro da pista.
    locked = true;
    await window.ScreenTransition.run(async () => {
      document.dispatchEvent(new CustomEvent("mapselect:confirm", { detail: { ...window.GameState } }));
      if (window.Race) { await window.Race.start({ character: window.GameState.character, map: key }); hide(); }
      else await wait(500);
    }, { out: 900, hold: 350, inn: 900 });
    locked = false;
    return true;
  };

  slots.forEach((slot, i) => {
    slot.addEventListener("pointermove", () => select(i)); // só movimento real do mouse seleciona (cursor parado não rouba o foco)
    slot.addEventListener("click", () => { if (locked) return; select(i); confirm(); });
  });

  // Pré-carrega arte durante o preto da transição para que a tela já apareça pronta.
  let preloaded = null;
  const preload = () => preloaded ||= Promise.all([BG, ...slots.map(s => s.querySelector("img").src)].map(src => new Promise(resolve => {
    const img = new Image(); img.onload = async () => { try { await img.decode?.(); } catch (_) {} resolve(); }; img.onerror = resolve; img.src = src;
  })));
  const show = () => { screen.classList.add("is-active", "is-entering"); screen.setAttribute("aria-hidden", "false"); };
  const hide = () => { screen.classList.remove("is-active", "is-entering"); screen.setAttribute("aria-hidden", "true"); };

  const open = () => !window.GameState?.character ? false : window.ScreenTransition.run(async () => {
    await preload();
    window.CharacterSelect.suspend();
    selected = 0; locked = false; render();
    show();
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    screen.classList.remove("is-entering");   // dispara a entrada dos cartões enquanto a tela clareia
    document.dispatchEvent(new CustomEvent("mapselect:open", { detail: { ...window.GameState } }));
  }, { hold: 120 });
  const back = () => locked ? false : window.ScreenTransition.run(async () => {
    hide();
    window.CharacterSelect.resume();
    document.dispatchEvent(new Event("mapselect:close"));
  });

  window.MapSelect = { open, back, isOpen, move, confirm, hide };
})();
