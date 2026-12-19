(() => {
  const screen = document.getElementById("character-screen");
  const slots = [...screen.querySelectorAll(".character-slot")];
  const status = screen.querySelector(".character-status");
  const continueBtn = document.getElementById("continue-button");
  const STATUS_IDLE = "SELECIONE PARA CONFIRMAR";
  let selected = 0;
  let confirmed = false;
  let focus = "grid"; // "grid" | "continue"
  let transitioning = false;
  window.GameState = window.GameState || {};
  const CHARACTERS = {
    lilly: { name: "LILLY", tagline: "A calma que acelera.", text: "Uma presença tranquila de cabelo rosa, boina escura e roupa listrada. Ela nunca parece ter pressa, mas é justamente quando ninguém espera que passa voando pela curva." },
    sofi: { name: "SOFI", tagline: "Elegância em alta rotação.", text: "De vestido preto, laço delicado e boina branca, Sofi corre como quem vai a um baile. Cada derrapagem é uma pose, e cada volta, uma apresentação." },
    yuki: { name: "YUKI", tagline: "Silêncio que corta a curva.", text: "Cabelo curto e escuro, grampo em forma de shuriken e quase nenhuma palavra. Yuki observa, espera o momento exato e ultrapassa sem fazer barulho." },
    aeris: { name: "AERIS", tagline: "Pé no fundo, cabeça nas nuvens.", text: "Cabelo curto, fones de ouvido sempre ligados e um ritmo só dela. Aeris deixa a trilha sonora ditar a velocidade, e o vento faz o resto." }
  };
  const nameEl = document.getElementById("character-name");
  const taglineEl = document.getElementById("character-tagline");
  const textEl = document.getElementById("character-description");
  const showInfo = () => {
    const c = CHARACTERS[slots[selected]?.dataset.character];
    if (!c) return;
    nameEl.textContent = c.name; taglineEl.textContent = c.tagline; textEl.textContent = c.text;
  };

  const busy = () => transitioning || !!window.ScreenTransition?.isBusy();
  const update = () => {
    slots.forEach((slot, index) => slot.classList.toggle("is-selected", index === selected && focus === "grid" || (confirmed && index === selected)));
    continueBtn.classList.toggle("is-selected", focus === "continue");
    screen.classList.toggle("has-confirmed", confirmed);
    showInfo();
  };
  const showContinue = visible => {
    continueBtn.classList.toggle("is-visible", visible);
    continueBtn.disabled = !visible;
    continueBtn.setAttribute("aria-hidden", visible ? "false" : "true");
    continueBtn.tabIndex = visible ? 0 : -1;
  };
  const setFocus = (target, sound = true) => {
    if (target === focus) return;
    focus = target; update();
    if (target === "continue") continueBtn.focus({ preventScroll: true }); else continueBtn.blur();
    if (sound) window.GameSettings?.playUiSound("move");
  };
  const reset = () => {
    selected = 0; confirmed = false; focus = "grid";
    status.textContent = STATUS_IDLE; showContinue(false); update();
  };

  const open = async () => {
    if (transitioning || screen.classList.contains("is-active")) return;
    transitioning = true;
    screen.setAttribute("aria-hidden", "false");
    screen.classList.add("is-active", "is-transitioning");
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    screen.classList.remove("is-transitioning");
    reset();
    transitioning = false;
    window.GameSettings?.playUiSound("confirm");
  };
  const close = async () => {
    if (transitioning || !screen.classList.contains("is-active")) return;
    transitioning = true;
    screen.classList.add("is-transitioning");
    await new Promise(resolve => setTimeout(resolve, 420));
    screen.classList.remove("is-active", "is-transitioning");
    screen.setAttribute("aria-hidden", "true");
    reset(); transitioning = false;
    window.GameSettings?.playUiSound("back");
  };
  // Usados pela transição para a SELEÇÃO DE MAPAS: ocultam/restauram sem perder o estado.
  const suspend = () => {
    screen.classList.add("no-anim"); screen.style.transition = "none";
    screen.classList.remove("is-active"); screen.setAttribute("aria-hidden", "true");
    void screen.offsetWidth; screen.style.transition = "";
  };
  const resume = () => {
    screen.style.transition = "none";
    screen.classList.add("is-active"); screen.setAttribute("aria-hidden", "false");
    void screen.offsetWidth; screen.style.transition = "";
    focus = confirmed ? "continue" : "grid"; update();
    if (focus === "continue") continueBtn.focus({ preventScroll: true });
  };

  const move = (dx, dy) => {
    if (!screen.classList.contains("is-active") || busy()) return false;
    if (focus === "continue") {
      if (dy < 0 || dx !== 0) setFocus("grid");
      return true;
    }
    if (confirmed && dy > 0 && selected < 4) { setFocus("continue"); return true; }
    const row = Math.floor(selected / 4), col = selected % 4;
    const target = Math.max(0, Math.min(1, row + dy)) * 4 + Math.max(0, Math.min(3, col + dx));
    if (target !== selected && slots[target]?.dataset.character) {
      selected = target; confirmed = false; showContinue(false); status.textContent = STATUS_IDLE;
      focus = "grid"; update(); window.GameSettings?.playUiSound("move");
    }
    return true;
  };
  const proceed = () => {
    if (!confirmed || !slots[selected]?.dataset.character) return; // exige personagem confirmada
    window.GameState.character = slots[selected].dataset.character;
    window.GameSettings?.playUiSound("confirm");
    window.MapSelect?.open();
  };
  const confirm = () => {
    if (!screen.classList.contains("is-active") || busy()) return false;
    if (focus === "continue") { proceed(); return true; }
    if (!slots[selected]?.dataset.character) return true;
    if (confirmed) { setFocus("continue"); return true; }     // Enter/A de novo leva ao botão
    confirmed = true;
    status.textContent = `${CHARACTERS[slots[selected].dataset.character].name} SELECIONADA`;
    showContinue(true); update();
    window.GameSettings?.playUiSound("confirm");
    return true;
  };
  // B / Esc: no botão, volta à grade mantendo Lilly; na grade, volta ao menu.
  const back = () => {
    if (!screen.classList.contains("is-active") || busy()) return;
    if (focus === "continue") { setFocus("grid"); return; }
    close();
  };

  slots.forEach((slot, index) => {
    slot.addEventListener("pointerenter", () => {
      if (!slot.dataset.character || busy() || confirmed) return; // confirmada: não troca só por passar o mouse
      selected = index; setFocus("grid", false); update();
    });
    slot.addEventListener("click", () => {
      if (!slot.dataset.character || busy()) return;
      if (confirmed && index === selected) { setFocus("continue"); return; }
      selected = index; confirmed = false; focus = "grid"; showContinue(false); update(); confirm();
    });
  });
  continueBtn.addEventListener("pointerenter", () => { if (confirmed && !busy()) setFocus("continue"); });
  continueBtn.addEventListener("click", () => { if (busy()) return; focus = "continue"; update(); proceed(); });

  window.CharacterSelect = {
    open, close, move, confirm, back, suspend, resume,
    exit: () => { suspend(); reset(); }, // volta ao menu principal depois de uma corrida
    isOpen: () => screen.classList.contains("is-active"),
    getSelected: () => selected,
    isConfirmed: () => confirmed
  };
})();
