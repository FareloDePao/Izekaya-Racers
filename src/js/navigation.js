(() => {
  const menuButtons = [...document.querySelectorAll(".menu-button")];
  let selected = 0;

  const overlayOpen = () => document.getElementById("overlay").classList.contains("is-open");
  const setSelected = (index, focus = false) => {
    selected = (index + menuButtons.length) % menuButtons.length;
    menuButtons.forEach((button, i) => {
      const active = i === selected;
      button.classList.toggle("is-selected", active);
      button.setAttribute("aria-current", active ? "true" : "false");
    });
    if (focus) menuButtons[selected].focus({ preventScroll: true });
    window.GameSettings?.playUiSound("move");
  };
  const move = direction => {
    if (window.MapSelect?.isOpen()) return window.MapSelect.move(0);
    if (window.CharacterSelect?.isOpen()) return window.CharacterSelect.move(0, direction);
    if (overlayOpen()) return window.MenuUI?.navigate(direction);
    setSelected(selected + direction);
  };
  const mapOpen = () => !!window.MapSelect?.isOpen();
  const confirm = () => {
    if (window.ScreenTransition?.isBusy()) return;
    if (mapOpen()) return window.MapSelect.confirm();
    if (window.CharacterSelect?.isOpen()) return window.CharacterSelect.confirm();
    if (overlayOpen()) return window.MenuUI?.confirm();
    menuButtons[selected]?.click();
  };
  const back = () => {
    if (window.ScreenTransition?.isBusy()) return;
    if (mapOpen()) return window.MapSelect.back();
    if (window.CharacterSelect?.isOpen()) return window.CharacterSelect.back();
    if (overlayOpen()) window.MenuUI?.back();
  };

  menuButtons.forEach((button, index) => {
    button.addEventListener("pointerenter", () => setSelected(index));
    button.addEventListener("focus", () => setSelected(index));
    button.addEventListener("click", () => setSelected(index));
  });
  document.addEventListener("keydown", event => {
    if (document.getElementById("display-choice")) return;
    if (window.Race?.isActive()) return; // durante a corrida quem trata as teclas é race.js
    if (window.ScreenTransition?.isBusy()) { event.preventDefault(); return; }
    if (window.MapSelect?.isOpen()) {
      if (["ArrowDown","ArrowUp","ArrowLeft","ArrowRight","Enter","Escape"].includes(event.key)) event.preventDefault();
      if (event.key === "ArrowLeft") window.MapSelect.move(-1);
      else if (event.key === "ArrowRight") window.MapSelect.move(1);
      else if (event.key === "Escape") back(); else if (event.key === "Enter" && !event.repeat) confirm();
      return;
    }
    if (window.CharacterSelect?.isOpen() && ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      const dx = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      const dy = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      window.CharacterSelect.move(dx, dy);
    } else if (window.CharacterSelect?.isOpen() && event.key === "Escape") {
      event.preventDefault(); back();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault(); move(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter" && !event.repeat && !overlayOpen()) {
      event.preventDefault(); confirm();
    }
  });

  window.MenuNavigation = { setSelected, move, confirm, back, getSelected: () => selected };
})();
