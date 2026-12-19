(() => {
  // Transição cinematográfica: escurece → carrega nova tela → clareia.
  const fade = document.getElementById("screen-fade");
  let busy = false;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const run = async (swap, { out = 750, hold = 220, inn = 850 } = {}) => {
    if (busy) return false;
    busy = true;
    try {
      const o = reduced() ? 0 : out, i = reduced() ? 0 : inn;
      fade.style.setProperty("--fade-ms", `${o}ms`);
      await frames();
      fade.classList.add("is-black");           // 1-3. escurece até praticamente preto
      await wait(o + 40);
      await swap();                             // 4. carrega a nova tela
      await wait(hold);
      fade.style.setProperty("--fade-ms", `${i}ms`);
      await frames();
      fade.classList.remove("is-black");        // 5. clareia
      await wait(i);
    } finally {
      busy = false;                             // 6. interação liberada
    }
    return true;
  };
  window.ScreenTransition = { run, isBusy: () => busy };
})();
