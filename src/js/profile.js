/* Perfil do jogador: carteira (¥) e estatísticas, salvos em localStorage e mostrados no menu inicial. */
(() => {
  const KEY_YEN = "izakaya-yen", KEY_STATS = "izakaya-stats";
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const fmt = n => Number(n || 0).toLocaleString("pt-BR");
  const fmtYen = n => Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // Nova economia (prêmios de ¥100–400): zera a carteira uma única vez neste navegador.
  try { if (localStorage.getItem("izakaya-econ") !== "2") { localStorage.setItem(KEY_YEN, "0"); localStorage.setItem("izakaya-econ", "2"); } } catch (_) {}
  const stats = () => Object.assign({ races: 0, wins: 0, podiums: 0, best: 0 }, read(KEY_STATS, {}));
  const yen = () => parseFloat(read(KEY_YEN, 0)) || 0;

  function render(animate) {
    const w = document.getElementById("wallet-amount"); if (!w) return;
    const s = stats(), target = yen();
    document.getElementById("stat-races").textContent = fmt(s.races);
    document.getElementById("stat-wins").textContent = fmt(s.wins);
    document.getElementById("stat-podiums").textContent = fmt(s.podiums);
    if (!animate) { w.textContent = fmtYen(target); w.dataset.v = target; return; }
    const from = parseFloat(w.dataset.v || "0") || 0, t0 = performance.now();
    const tick = () => { const k = Math.min(1, (performance.now() - t0) / 1100), e = 1 - Math.pow(1 - k, 3); w.textContent = fmtYen(from + (target - from) * e); if (k < 1) requestAnimationFrame(tick); else w.dataset.v = target; };
    requestAnimationFrame(tick);
  }
  // Chamado pela corrida quando o jogador termina (a carteira em si já é gravada por race.js).
  function record(place) {
    const s = stats(); s.races++; if (place === 1) s.wins++; if (place <= 3) s.podiums++; if (!s.best || place < s.best) s.best = place; write(KEY_STATS, s);
  }
  window.Profile = { render, record, yen, stats };
  render(false);
  document.addEventListener("race:exit", () => setTimeout(() => render(true), 900));
})();
