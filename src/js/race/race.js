/* IZAKAYA RACERS — corrida: física arcade com drift, IA, voltas, câmera e fim de prova. */
(() => {
  const $ = id => document.getElementById(id);
  const screen = $("race-screen"), canvas = $("race-canvas"), mapCv = $("hud-map");
  const TAU = Math.PI * 2, LAPS = 3, STEP = 1 / 60;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const wrapPI = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  const sstep = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
  const ord = n => `${n}º`;
  const fmt = t => { if (!isFinite(t)) return "--:--.--"; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? "0" : ""}${s.toFixed(2)}`; };

  // ---------- parâmetros do carro ----------
  const CAR_SCALE = .82;   // os modelos são feitos com roda de raio .42; esta escala ajusta ao tamanho de pista
  const CAR = { vmax: 96, boostAdd: 28, accel: 34, brake: 78, reverse: -18, turn: 2.35, gripNormal: 10, gripDrift: 4, offroad: .55, radius: 2.3, dispMax: 170, dispRef: 124 };
  const DRIFT_LV = [{ t: .85, c: "#5ad0ff", boost: .75, name: "TURBO AZUL" }, { t: 1.9, c: "#ffa13a", boost: 1.25, name: "TURBO LARANJA" }, { t: 3.1, c: "#ff4fd8", boost: 1.9, name: "TURBO ROSA" }];
  // Prêmio por colocação (valores "quebrados", em ¥): 1º 300–400, 2º 200–300, 3º 100–200, 4º abaixo de 100
  const REWARD_RANGE = [[300, 400], [200, 300], [100, 200], [10, 99.99]];
  const yen2 = n => Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rollReward = place => { const [a, b] = REWARD_RANGE[Math.min(place - 1, 3)]; return Math.round((a + Math.random() * (b - a)) * 100) / 100; };

  let gfx = null, track = null, racers = [], player = null, cam = null, parts = [];
  let phase = "idle", clock = 0, raceTime = 0, phaseT = 0, active = false, paused = false, loopId = 0, last = 0, acc = 0;
  let cfg = { character: "lilly", map: "toquio" }, finishOrder = [], keys = {}, uiMode = null, uiIndex = 0, toastT = 0, wrongT = 0, goBoost = false;
  let vlimit = null, wallet = 0, mapBase = null, bestLap = Infinity, driftBoosts = 0, finishT = 0, shake = 0;
  const tmp = {}, tmp2 = {};

  try { wallet = parseFloat(localStorage.getItem("izakaya-yen") || "0") || 0; } catch (_) {}
  const saveWallet = () => { try { localStorage.setItem("izakaya-yen", String(wallet)); } catch (_) {} };

  // ---------- pilotos ----------
  function makeRacer(id, isPlayer, slot) {
    const def = window.Models.CHARACTERS[id], car = window.Models.cars[def.car](gfx, id); car.root.s = CAR_SCALE;
    const p = track.grid(slot);
    const r = { id, def, car, isPlayer, ai: !isPlayer, x: p.x, z: p.z, y: p.y, h: p.h, vx: 0, vz: 0, vF: 0, vR: 0, steer: 0, steerIn: 0, pitch: 0, roll: 0, spin: 0, hop: 0, hopV: 0,
      drift: 0, driftT: 0, driftLv: 0, boost: 0, hint: p.i, s: 0, lapsDone: 0, prog: 0, finished: false, finishTime: 0, lapStart: 0, laps: [], place: slot + 1, off: false,
      skill: .985 + Math.random() * .04, lane: (Math.random() - .5) * hw() * .7, laneT: 0, input: { th: 0, br: 0, st: 0, dr: false }, drPrev: false, celebrate: 0, auto: false, nameT: 0, boostPads: new Set(), roll2: 0 };
    track.nearest(r.x, r.z, tmp, -1); r.s = tmp.s; r.lapsDone = r.s > track.length / 2 ? -1 : 0; r.prog = r.lapsDone * track.length + r.s; r.hint = tmp.i; r.lapIdx = 0;
    return r;
  }
  const hw = () => track.hw;

  // libera as malhas (memória da placa de vídeo) dos carros da corrida anterior
  function disposeCar(car) { const walk = n => { if (n.mesh) gfx.dispose(n.mesh); n.kids.forEach(walk); }; walk(car.root); }
  function setupRace() {
    for (const r of racers) disposeCar(r.car);
    const others = window.Models.ORDER.filter(c => c !== cfg.character).sort(() => Math.random() - .5).slice(0, 3);
    const slots = [0, 1, 2, 3].sort(() => Math.random() - .5);
    racers = [makeRacer(cfg.character, true, slots[0]), ...others.map((c, i) => makeRacer(c, false, slots[i + 1]))];
    player = racers[0]; finishOrder = []; parts = []; bestLap = Infinity; driftBoosts = 0; shake = 0; goBoost = false; wrongT = 0;
    racers.forEach((r, i) => { r.car.root.p = [r.x, r.y, r.z]; });
    cam = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, fov: 62, h: player.h, init: false, orbit: 0 };
    phase = "intro"; phaseT = 0; raceTime = 0; clock = 0;
    updateRanks(); hudReset();
  }

  // ---------- física ----------
  function groundAt(x, z, hint) { return track.groundY(x, z, hint); }
  function stepRacer(r, dt) {
    const T = track, inp = r.input, fx = Math.sin(r.h), fz = Math.cos(r.h), rx = -fz, rz = fx;
    r.vF = r.vx * fx + r.vz * fz; r.vR = r.vx * rx + r.vz * rz;
    T.nearest(r.x, r.z, tmp2, r.hint); r.hint = tmp2.i;
    const d = tmp2.d, onRoad = Math.abs(d) < T.hw; r.off = !onRoad;
    // progresso/voltas
    const ps = r.s; r.s = tmp2.s;
    if (ps > T.length * .75 && r.s < T.length * .25) r.lapsDone++; else if (ps < T.length * .25 && r.s > T.length * .75) r.lapsDone--;
    r.prog = r.lapsDone * T.length + r.s;
    r.roadD = d; r.tdot = fx * tmp2.tx + fz * tmp2.tz;

    // arrancada com direção: drift
    const steer = clamp(inp.st, -1, 1);
    r.steer = damp(r.steer, steer, 12, dt);
    if (inp.dr && !r.drPrev && !r.drift && r.vF > 30 && Math.abs(steer) > .15 && !r.off) { r.drift = steer > 0 ? 1 : -1; r.driftT = 0; r.driftLv = 0; r.hopV = 5.5; if (r.isPlayer) beep("move"); }
    r.drPrev = inp.dr;
    if (r.drift && (!inp.dr || r.vF < 22)) endDrift(r);
    let vmax = CAR.vmax * (r.ai ? r.skill * (r.rb || 1) : 1) * (r.auto ? .66 : 1);
    if (r.boost > 0) { vmax += CAR.boostAdd; r.boost -= dt; }
    if (r.off) vmax *= CAR.offroad;
    // aceleração
    let a = 0;
    if (inp.th > 0 && !r.finishedStop) a = (CAR.accel * (1 - Math.pow(clamp(r.vF / vmax, 0, 1), 1.7)) + 3) * inp.th * (r.boost > 0 ? 1.8 : 1);
    if (inp.br > 0) a = r.vF > 1 ? -CAR.brake * inp.br : (r.vF > CAR.reverse ? -14 * inp.br : 0);
    if (!inp.th && !inp.br) a = -Math.sign(r.vF) * Math.min(Math.abs(r.vF) / dt, 7);
    if (r.vF > vmax) a = -Math.min(18, (r.vF - vmax) / dt * .5);
    if (r.off && r.vF > vmax) a -= 14;
    // curvar custa velocidade: quanto mais volante e mais rápido, maior o arrasto (o velocímetro oscila nas curvas)
    if (r.vF > 0) a -= Math.abs(r.steer) * (r.drift ? 7 : 26) * clamp(r.vF / CAR.vmax, 0, 1.1);
    // giro
    const sf = clamp(Math.abs(r.vF) / 10, 0, 1) * (1 - .34 * clamp(Math.abs(r.vF) / CAR.vmax, 0, 1)), dirv = r.vF >= 0 ? 1 : -1;
    let yaw;
    if (r.drift) {
      r.driftT += dt * (1 + .55 * Math.abs(steer) * (steer * r.drift > 0 ? 1 : .4));
      const lv = r.driftT > DRIFT_LV[2].t ? 3 : r.driftT > DRIFT_LV[1].t ? 2 : r.driftT > DRIFT_LV[0].t ? 1 : 0;
      if (lv > r.driftLv) { r.driftLv = lv; if (r.isPlayer) beep("confirm"); }
      // drift leve: giro moderado, controlável pela direção, sem perder velocidade
      const into = steer * r.drift;
      yaw = -r.drift * CAR.turn * (.52 + .26 * into) * sf;
      vmax *= 1.04;
    } else yaw = -r.steer * CAR.turn * sf * dirv;
    const catchK = r.ai ? clamp((r.rb || 1) - 1, 0, .6) : 0;     // rival em modo elástico: mais aderência e giro
    yaw *= 1 + catchK * 1.1;
    r.h += yaw * dt;
    // atrito lateral e integração
    const fx2 = Math.sin(r.h), fz2 = Math.cos(r.h), rx2 = -fz2, rz2 = fx2;
    let vF = r.vx * fx2 + r.vz * fz2, vR = r.vx * rx2 + r.vz * rz2;
    const vR0 = vR;
    vR *= Math.exp(-((r.drift ? CAR.gripDrift : CAR.gripNormal) + catchK * 22) * dt) * (r.off ? .97 : 1);
    // parte da velocidade lateral dissipada volta para frente (mantém o embalo em curvas e drifts)
    if (!r.off && vF > 0) vF += (Math.abs(vR0) - Math.abs(vR)) * (r.drift ? .5 : .25);
    vF += a * dt;
    r.vx = fx2 * vF + rx2 * vR; r.vz = fz2 * vF + rz2 * vR; r.vF = vF; r.vR = vR;
    r.x += r.vx * dt; r.z += r.vz * dt;
    // parede (cerca)
    T.nearest(r.x, r.z, tmp2, r.hint);
    const lim = T.hw + 12.8;
    if (Math.abs(tmp2.d) > lim) {
      const sd = Math.sign(tmp2.d), nx = -tmp2.tz * sd, nz = tmp2.tx * sd;   // normal que aponta para fora
      r.x -= nx * (Math.abs(tmp2.d) - lim); r.z -= nz * (Math.abs(tmp2.d) - lim);
      const vo = r.vx * nx + r.vz * nz;
      if (vo > 0) { r.vx -= nx * vo * 1.45; r.vz -= nz * vo * 1.45; const sp = Math.hypot(r.vx, r.vz), k = Math.max(.82, 1 - vo * .012); r.vx *= k; r.vz *= k;
        if (r.isPlayer && vo > 6) { shake = Math.max(shake, clamp(vo / 30, .2, .8)); sparks(r.x + nx * 1.1, r.y + 1, r.z + nz * 1.1, 8, "#ffd070"); }
        const toward = Math.atan2(tmp2.tx, tmp2.tz); r.h += wrapPI(toward - r.h) * .06; if (r.drift) endDrift(r, true); }
    }
    // faixas de turbo
    for (const p of T.pads) { let di = Math.abs(tmp2.i - p.i); di = Math.min(di, T.N - di); if (di * T.step < p.len / 2 + 2 && Math.abs(tmp2.d - p.lat) < p.w && !r.padHit?.[p.i]) { (r.padHit ||= {})[p.i] = true; if (1.3 >= r.boost) r.boostLv = 0; r.boost = Math.max(r.boost, 1.3); r.vF = Math.max(r.vF, 0) + 3; r.vx += fx2 * 3; r.vz += fz2 * 3; if (r.isPlayer) { toast("TURBO!", "#ff4fc3"); shake = Math.max(shake, .25); } } else if (di * T.step > 40 && r.padHit?.[p.i]) r.padHit[p.i] = false; }
    // altura, inclinação
    const g = groundAt(r.x, r.z, r.hint);
    const L = 2, f1 = groundAt(r.x + fx2 * L, r.z + fz2 * L, r.hint), b1 = groundAt(r.x - fx2 * L, r.z - fz2 * L, r.hint), l1 = groundAt(r.x - rx2 * 1.2, r.z - rz2 * 1.2, r.hint), r1 = groundAt(r.x + rx2 * 1.2, r.z + rz2 * 1.2, r.hint);
    r.y = damp(r.y, g, 22, dt);
    r.pitch = damp(r.pitch, -Math.atan2(f1 - b1, L * 2), 12, dt);
    r.roll = damp(r.roll, Math.atan2(l1 - r1, 2.4), 12, dt);
    r.hop += r.hopV * dt; r.hopV -= 22 * dt; if (r.hop < 0) { r.hop = 0; r.hopV = 0; }
    r.spin += r.vF * dt / (.42 * CAR_SCALE);
    // efeitos (fumaça nas rodas, faíscas do drift, chamas dos escapamentos)
    emitFx(r, dt);
  }
  function endDrift(r, silent) {
    if (r.drift && !silent && r.driftLv > 0) { const L = DRIFT_LV[r.driftLv - 1]; if (L.boost >= r.boost) r.boostLv = r.driftLv; r.boost = Math.max(r.boost, L.boost); r.vF += 4; r.vx += Math.sin(r.h) * 4; r.vz += Math.cos(r.h) * 4; r.hopV = 3; if (r.isPlayer) { toast(L.name, L.c); driftBoosts++; shake = Math.max(shake, .3); } }
    r.drift = 0; r.driftT = 0; r.driftLv = 0;
  }

  // ---------- IA ----------
  function buildSpeedProfile() {
    const T = track, n = T.N, v = new Float32Array(n), A_LAT = 84;
    for (let i = 0; i < n; i++) v[i] = Math.min(CAR.vmax + 6, Math.sqrt(A_LAT / Math.max(Math.abs(T.K[i]), 1e-5)));
    for (let pass = 0; pass < 3; pass++) for (let i = n - 1; i >= 0; i--) { const j = (i + 1) % n; v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * 26 * T.step)); }
    vlimit = v; buildCorners();
  }
  // Análise da pista: divide em curvas (trechos contínuos com curvatura acima do limiar).
  let corners = [];
  function buildCorners() {
    const T = track, N = T.N, thr = 1 / 190; corners = [];
    let start = 0; while (start < N && Math.abs(T.K[start]) > thr) start++; if (start >= N) start = 0;
    let cur = null, gap = 0;
    const push = c => { const span = (c.i1 - c.i0 + N) % N; c.span = span; c.len = (span + 1) * T.step; c.dir = Math.sign(c.sum) || 1; c.angle = Math.abs(c.sum) * T.step; c.kabs = Math.abs(c.kmax); if (c.len > 12) corners.push(c); };
    for (let n = 0; n < N; n++) {
      const i = (start + n) % N, k = T.K[i];
      if (Math.abs(k) > thr) { if (!cur) cur = { i0: i, i1: i, sum: 0, kmax: 0 }; cur.i1 = i; cur.sum += k; if (Math.abs(k) > Math.abs(cur.kmax)) cur.kmax = k; gap = 0; }
      else if (cur && ++gap > 10) { push(cur); cur = null; }
    }
    if (cur) push(cur);
    // adequação ao drift: curva longa o bastante, com ângulo relevante e raio nem apertado demais nem aberto demais
    for (const c of corners) c.driftable = c.len >= 28 && c.angle >= .4 && c.kabs >= 1 / 200 && c.kabs <= 1 / 58;
  }
  // próxima curva à frente (ou a que o carro está atravessando)
  function nextCorner(r) {
    const T = track, N = T.N; let best = null, bd = 1e9;
    for (const c of corners) {
      const rel = (r.hint - c.i0 + N) % N;
      let dStart, dEnd;
      if (rel <= c.span) { dStart = 0; dEnd = (c.span - rel) * T.step; } else { dStart = ((c.i0 - r.hint + N) % N) * T.step; dEnd = dStart + c.len; }
      if (dStart < bd) { bd = dStart; best = { c, dStart, dEnd }; }
    }
    return best;
  }
  function aiThink(r, dt) {
    const T = track, inp = r.input;
    // linha de corrida: conhece a pista — abre na entrada da curva, fecha no ápice (K>0 = esquerda; lateral negativa = esquerda)
    if (r.laneBias === undefined) r.laneBias = (Math.random() - .5) * T.hw * .2;
    {
      const ii = r.hint; let kN = 0, kF = 0;
      for (let d = 0; d <= 36; d += 6) { const kk = T.K[(ii + Math.round(d / T.step)) % T.N]; if (Math.abs(kk) > Math.abs(kN)) kN = kk; }
      for (let d = 42; d <= 120; d += 8) { const kk = T.K[(ii + Math.round(d / T.step)) % T.N]; if (Math.abs(kk) > Math.abs(kF)) kF = kk; }
      let line = r.laneBias * .5;
      if (Math.abs(kN) > 1 / 280) line = -Math.sign(kN) * T.hw * .2 * clamp(Math.abs(kN) * 120, .2, 1);
      else if (Math.abs(kF) > 1 / 260) line = Math.sign(kF) * T.hw * .1 * clamp(Math.abs(kF) * 120, .2, 1);
      r.laneTarget = r.auto ? 0 : line;
    }
    // desvia de carros à frente
    let avoid = 0;
    for (const o of racers) { if (o === r) continue; let ds = o.s - r.s; if (ds < -T.length / 2) ds += T.length; if (ds > T.length / 2) ds -= T.length; if (ds > 0 && ds < 24 + r.vF * .25) { const dl = (o.roadD || 0) - (r.roadD || 0); if (Math.abs(dl) < 4.5) avoid += (dl > 0 ? -1 : 1) * (1 - ds / 40) * 7; } }
    // defesa: se o jogador está colado atrás, fecha a linha dele
    let tl = r.laneTarget + avoid;
    if (!r.auto && player && !player.finished) { let dp = r.s - player.s; if (dp < -T.length / 2) dp += T.length; if (dp > T.length / 2) dp -= T.length; if (dp > 2 && dp < 28 && Math.abs((player.roadD || 0) - (r.roadD || 0)) < 9) tl = tl * .25 + (player.roadD || 0) * .75; }
    r.lane = damp(r.lane || 0, clamp(tl, -T.hw * .5, T.hw * .5), r.vF > 20 && tl !== r.laneTarget + avoid ? 2.4 : 1.4, dt);
    const kLook = Math.min(1, Math.abs(T.K[(r.hint + 6) % T.N]) * 90), look = clamp((10 + Math.abs(r.vF) * .36) * (1 - .35 * kLook), 12, 40), tgt = T.posAt(r.s + look, r.lane);
    const des = Math.atan2(tgt.x - r.x, tgt.z - r.z), err = wrapPI(des - r.h);
    inp.st = clamp(-err * 2.4, -1, 1);
    const i0 = r.hint, ahead = Math.round(clamp(r.vF * .35, 8, 26) / T.step);
    const vl = vlimit[(i0 + ahead) % T.N], rbk = r.rb || 1;
    let want = vl >= CAR.vmax + 5.5 ? vl * r.skill * rbk : vl * r.skill * (1 + (rbk - 1) * .8); if (r.drift) want *= 1.12; if (r.auto) want = 40;
    inp.th = r.vF < want ? 1 : 0; inp.br = r.vF > want + 3 ? clamp((r.vF - want) / 18, .3, 1) : 0;
    // drift profissional: analisa a próxima curva da pista, entra no ponto certo, controla o ângulo e solta na saída
    if (r.auto) { inp.dr = false; return; }
    const nc = nextCorner(r), borderLim = T.hw * .55;
    if (!r.drift) {
      inp.dr = false; r.dHold = 0; r.dDir = undefined;
      if (nc && nc.c.driftable && r.vF > 46 && !r.off && Math.abs(r.roadD) < T.hw * .4) {
        const turnIn = clamp(r.vF * .22, 8, 20);                       // ponto de entrada: um pouco antes do início da curva
        if (nc.dStart <= turnIn && nc.dEnd > 18) { inp.dr = true; inp.st = -nc.c.dir * .95; r.aiDrift = true; }
      }
    } else {
      const left = nc ? nc.dEnd : 0, exitD = clamp(r.vF * .13, 6, 13);   // solta um pouco antes do fim, para alinhar o carro e ganhar o mini-turbo
      r.dHold = (r.dHold || 0) + dt;
      if (r.dDir === undefined) r.dDir = nc ? nc.c.dir : (r.drift > 0 ? -1 : 1);
      // mantém o drift enquanto a estrada continuar curvando para o mesmo lado (olha ~35 m à frente)
      let kAhead = 0; for (let d = 0; d <= exitD + 24; d += 6) kAhead = Math.max(kAhead, T.K[(i0 + Math.round(d / T.step)) % T.N] * r.dDir);
      const lost = r.off || Math.abs(r.roadD) > borderLim || r.vF < 34;
      inp.dr = !(lost || (kAhead < 1 / 320 && r.dHold > .6));
      // controle do ângulo de derrapagem: segue o caminho (perseguição) com viés para dentro da curva
      const dir = r.dDir;
      const kk = Math.abs(T.K[(i0 + 4) % T.N]);
      const base = -dir * clamp(.3 + kk * 70, .3, .9);
      inp.st = clamp(base * .6 + inp.st * .55, -1, 1);
      // se estiver abrindo demais em direção à borda externa, fecha o volante; se estiver cruzando para dentro, alivia
      const out = (r.roadD || 0) * dir;            // >0: lado externo da curva (K>0 = esquerda; lateral negativa = esquerda)
      if (out > T.hw * .3) inp.st = clamp(inp.st - dir * .3, -1, 1);
      else if (out < -T.hw * .3) inp.st = clamp(inp.st + dir * .3, -1, 1);
    }
  }

  // ---------- jogador ----------
  function playerInput() {
    const i = player.input, k = keys;
    const l = k.ArrowLeft || k.KeyA, rr = k.ArrowRight || k.KeyD;
    i.st = (rr ? 1 : 0) - (l ? 1 : 0); i.th = (k.ArrowUp || k.KeyW) ? 1 : 0; i.br = (k.ArrowDown || k.KeyS) ? 1 : 0; i.dr = !!(k.ShiftLeft || k.ShiftRight || k.Space);
  }

  // ---------- desempenho: qualidade automática ----------
  // Se o FPS cair, o jogo reduz sozinho a quantidade de efeitos e depois a resolução da imagem; se sobrar folga, volta aos poucos.
  // Em PCs que seguram 60 FPS o visual fica completo o tempo todo. O nível fica guardado no navegador, então a próxima corrida já começa ajustada.
  const GOV_LV = [[1, 1], [1, .88], [.85, .78], [.7, .7], [.55, .62], [.4, .55]];   // [densidade dos efeitos, escala da resolução]
  const GOV = { on: true, lvl: 0, acc: 0, n: 0, bad: 0, good: 0, skip: 90, upAt: 0, lock: 12000, lastUp: -1e9, fps: 60, show: false, shown: 0 };
  let FXQ = 1, RESQ = 1;
  const govApply = () => { const L = GOV_LV[GOV.lvl]; FXQ = L[0]; RESQ = L[1]; };
  const govSave = () => { try { localStorage.setItem("izakaya-perf2", String(GOV.lvl)); } catch (_) {} };
  try { const v = parseInt(localStorage.getItem("izakaya-perf2") || "0", 10); if (v > 0 && v < GOV_LV.length) GOV.lvl = v; } catch (_) {}
  govApply();
  function govSample(ms, now) {
    const G = GOV; G.fps += (1000 / Math.max(ms, 1) - G.fps) * .1;   // média suave, só para o contador
    if (!G.on) return;
    if (G.skip > 0) { G.skip--; return; }
    if (ms > 250) return;                                             // engasgo pontual (carregamento, janela em segundo plano): não conta
    G.acc += ms; if (++G.n < 20) return;
    const avg = G.acc / G.n; G.acc = 0; G.n = 0;
    if (avg > 40) { G.bad += 2; G.good = 0; }                          // abaixo de ~25 FPS: desce já na primeira janela
    else if (avg > 23) { G.bad++; G.good = 0; }                        // abaixo de ~43 FPS: desce se durar duas janelas
    else if (avg < 18.5) { G.good++; G.bad = 0; }                      // segura 60 FPS: pode subir de volta depois de um tempo
    else { G.bad = 0; G.good = 0; }
    if (G.bad >= 2 && G.lvl < GOV_LV.length - 1) {
      if (now - G.lastUp < 10000) G.lock = Math.min(120000, G.lock * 2);   // caiu logo depois de subir: espera mais para tentar de novo
      G.lvl++; G.bad = G.good = 0; G.skip = 24; G.upAt = now + G.lock; govApply(); govSave();
    } else if (G.good >= 8 && G.lvl > 0 && now >= G.upAt) {
      G.lvl--; G.bad = G.good = 0; G.skip = 24; G.lastUp = now; govApply(); govSave();
    }
  }
  // contador opcional (tecla F3): quadros por segundo e nível da qualidade automática
  let fpsEl = null;
  function fpsToggle() { if (!fpsEl) { fpsEl = document.createElement("div"); fpsEl.className = "fps-meter"; screen.appendChild(fpsEl); } GOV.show = !GOV.show; fpsEl.style.display = GOV.show ? "block" : "none"; GOV.shown = 0; }
  function fpsUpdate(now) {
    if (!GOV.show || now - GOV.shown <= 400) return;
    GOV.shown = now; const i = gfx && gfx.info;
    fpsEl.textContent = `${Math.round(GOV.fps)} FPS · Q${GOV.lvl + 1}/${GOV_LV.length} · ${canvas.width}×${canvas.height} · ${gfx && gfx.post && gfx.ppOk ? "FXAA" : "sem AA"}`
      + (i && i.renderer ? ` · ${i.renderer.replace(/^ANGLE \((.*)\)$/, "$1").replace(/\(0x[0-9a-f]+\)/gi, "").replace(/Direct3D11.*$/, "D3D11").replace(/\s+/g, " ").slice(0, 52)}` : "") + (i && i.software ? " · SEM ACELERAÇÃO DE VÍDEO" : "");
  }
  // aviso único se o navegador estiver desenhando por software: nenhum ajuste do jogo compensa isso, a solução é ligar a aceleração de hardware
  let warned = false;
  function warnSoftware() {
    if (warned || !gfx || !gfx.info.software) return; warned = true;
    const w = document.createElement("div"); w.className = "perf-warn";
    w.textContent = "O navegador está desenhando sem placa de vídeo. Ative em Configurações → Sistema → “Usar aceleração gráfica quando disponível” e reinicie o navegador.";
    screen.appendChild(w); setTimeout(() => w.remove(), 12000);
  }

  // ---------- partículas ----------
  const PMAX = 1800;
  function spawn(p) { if (parts.length < PMAX) parts.push(p); }
  const hexc = c => { const n = parseInt(c.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const rnd = (a, b) => a + Math.random() * (b - a);
  // faíscas de batida (parede e outros carros): quadradinhos brilhantes, como sempre foram
  function sparks(x, y, z, n, col, up = 0) { const c = hexc(col); for (let i = 0; i < n; i++) spawn({ x, y, z, vx: (Math.random() - .5) * 7, vy: 2 + Math.random() * 5 + up * 2, vz: (Math.random() - .5) * 7, life: .35 + Math.random() * .3, max: .65, size: .22 + Math.random() * .16, c, em: 1, g: 16, a: 1 }); }
  const CONF = ["#ff4fc3", "#ffd84f", "#4fe8ff", "#a46bff", "#ffffff", "#ff9fd0"];
  function confetti(r, n) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, c = hexc(CONF[(Math.random() * CONF.length) | 0]); spawn({ x: r.x + Math.cos(a) * (4 + Math.random() * 5), y: r.y + 9 + Math.random() * 6, z: r.z + Math.sin(a) * (4 + Math.random() * 5), vx: r.vx * .85 + (Math.random() - .5) * 4, vy: -1 - Math.random() * 3, vz: r.vz * .85 + (Math.random() - .5) * 4, life: 3.2, max: 3.2, size: .13 + Math.random() * .11, c, em: .9, g: 2.2, a: 1, flutter: Math.random() * 6 }); } }
  function updateParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life -= dt;
      if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      if (p.drag) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy *= Math.exp(-p.drag * .4 * dt); }
      if (p.swirl) { const an = p.swirl * dt, c = Math.cos(an), s = Math.sin(an), tx = p.tx; p.tx = tx * c - p.tz * s; p.tz = tx * s + p.tz * c; }   // turbulência: o redemoinho gira devagar
      p.vy -= p.g * dt; p.x += (p.vx + (p.tx || 0)) * dt; p.y += p.vy * dt; p.z += (p.vz + (p.tz || 0)) * dt;
      if (p.spin) p.rot += p.spin * dt;
      if (p.flutter) { p.x += Math.sin(clock * 5 + p.flutter) * .06; p.z += Math.cos(clock * 4 + p.flutter) * .06; }
      if (p.grow) p.size = Math.max(.05, p.size + p.grow * dt);
    }
  }

  // ---------- pose do carro no mundo ----------
  // A mesma pose desenha o modelo e posiciona os efeitos (rodas, escapamentos): nada fica solto do carro.
  function carPose(r) {
    const lean = clamp(r.vR / 40, -.3, .3) * .6, tilt = r.drift ? -r.drift * .06 : 0;
    return { p: [r.x, r.y + r.hop * .5 + .02, r.z], r: [r.pitch, r.h + (r.drift ? r.drift * -.03 : 0), r.roll + lean + tilt] };
  }
  const poseM = new Float32Array(16);
  const carMatrix = (r, out = poseM) => { const q = carPose(r); return gfx.M.trs(out, q.p, q.r[0], q.r[1], q.r[2], CAR_SCALE); };
  const xf = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

  // ---------- efeitos que nascem nas rodas e nos escapamentos ----------
  // Tudo sai de pontos reais do carro (contato de cada pneu traseiro, ponta de cada escapamento) na pose do momento,
  // em ritmo fixo por segundo (acumulador) e espalhado entre a posição anterior e a atual, então forma rastro contínuo
  // em qualquer velocidade ou taxa de quadros.
  function emitRate(arr, i, rate, dt, fn) {
    const a0 = arr[i] || 0, add = rate * dt, n = Math.floor(a0 + add);
    for (let q = 1; q <= n; q++) fn(add > 0 ? clamp((q - a0) / add, 0, 1) : 1);
    arr[i] = a0 + add - n;
  }
  const SMOKE = { c0: [.96, .94, 1], c1: [.64, .61, .78] }, DIRT = { c0: [.7, .57, .45], c1: [.5, .42, .38] };
  function puffP(x, y, z, vx, vy, vz, o) {
    spawn({ k: "puff", x, y, z, vx, vy, vz, life: o.life, max: o.life, s0: o.s0, s1: o.s1, a: o.a, c0: o.c0, c1: o.c1, em: o.em, rot: Math.random() * TAU, spin: rnd(-.9, .9), seed: Math.random(), drag: o.drag, g: o.g,
      swirl: rnd(-1.2, 1.2), tx: rnd(-1, 1) * o.turb, tz: rnd(-1, 1) * o.turb });
  }
  const DRIFT_RGB = DRIFT_LV.map(L => hexc(L.c)), WHITE = [1, 1, 1];
  function emitFx(r, dt) {
    if (dt <= 0 || !r.car) return;
    const FX = window.RaceFX, F = r.fx || (r.fx = { smoke: [0, 0], spark: [0, 0], dirt: [0, 0], trail: [0, 0], ember: [0, 0], prev: null, prevTip: [], k: 0, pop: 0, bPrev: 0, flame: 0, pal: FX.PALS.gold.map(c => c.slice()) });
    const car = r.car, m = carMatrix(r), sp = Math.abs(r.vF), is = 1 / CAR_SCALE;
    const fw = [m[8] * is, m[9] * is, m[10] * is], lf = [m[0] * is, m[1] * is, m[2] * is];   // frente e esquerda do carro, no mundo
    // qualidade automática: com menos partículas, cada uma sai um pouco maior e mais densa, para a nuvem não ficar rala
    const fq = FXQ, big = 1 + (1 - fq) * .35, den = 1 + (1 - fq) * .25;
    // ---- rodas traseiras: o ponto de contato real de cada pneu ----
    const rw = [car.wheels[2], car.wheels[3]], cur = rw.map(w => xf(m, w.p[0], .03, w.p[2]));
    let prev = F.prev; if (!prev || Math.hypot(prev[0][0] - cur[0][0], prev[0][2] - cur[0][2]) > 6) prev = cur; F.prev = cur;
    const drifting = !!r.drift && sp > 10, dirty = r.off && sp > 8;
    const spd = clamp(sp / 85, 0, 1), slip = clamp(Math.abs(r.vR) / 15, 0, 1), power = (.5 + .5 * slip) * (.55 + .45 * spd);   // mais derrapagem e velocidade = mais fumaça
    const lv = r.driftLv, scol = lv ? DRIFT_RGB[lv - 1] : WHITE;
    for (let i = 0; i < 2; i++) {
      const side = rw[i].p[0] > 0 ? 1 : -1, A = cur[i], Bp = prev[i], ox = lf[0] * side, oz = lf[2] * side, ol = Math.hypot(ox, oz) || 1, nx = ox / ol, nz = oz / ol;   // (nx,nz): para fora do carro
      const at = f => [lerp(Bp[0], A[0], f), lerp(Bp[1], A[1], f), lerp(Bp[2], A[2], f)];
      if (drifting) {
        // fumaça: as duas rodas traseiras sempre juntas; herda parte da velocidade do carro e se abre para fora
        emitRate(F.smoke, i, (14 + 22 * power) * fq, dt, f => {
          const q = at(f), k = rnd(.36, .55), pw = .8 + .4 * power;
          puffP(q[0] + rnd(-.08, .08), q[1] + .12, q[2] + rnd(-.08, .08), r.vx * k + nx * rnd(.7, 2.6) - fw[0] * rnd(.2, 1.4), rnd(.6, 1.8), r.vz * k + nz * rnd(.7, 2.6) - fw[2] * rnd(.2, 1.4),
            { life: rnd(.7, 1.05), s0: rnd(.3, .44) * pw * big, s1: rnd(1.1, 1.65) * pw * big, a: .56 * (.6 + .4 * power) * den, c0: SMOKE.c0, c1: SMOKE.c1, em: .4, drag: 1.3, g: -.7, turb: 1.0 });
        });
        // faíscas na cor do nível do drift, em risco, saindo do pneu
        emitRate(F.spark, i, (lv ? 30 : 13) * (.6 + .4 * spd) * fq, dt, f => {
          const q = at(f), up = rnd(1.6, 4.6), back = rnd(2.5, 7.5), out = rnd(1.2, 4.6), cvx = r.vx * .8, cvz = r.vz * .8, l = rnd(.26, .5);
          spawn({ k: "streak", x: q[0], y: q[1] + .08, z: q[2], vx: cvx - fw[0] * back + nx * out, vy: up, vz: cvz - fw[2] * back + nz * out, cvx, cvz, life: l, max: l, size: rnd(.05, .085), c: scol, g: 14, a: 1, em: 1 });
        });
      } else { F.smoke[i] = 0; F.spark[i] = 0; }
      if (dirty) {
        emitRate(F.dirt, i, 15 * clamp(sp / 80, .35, 1) * fq, dt, f => {
          const q = at(f), k = rnd(.25, .4);
          puffP(q[0] + rnd(-.1, .1), q[1] + .1, q[2] + rnd(-.1, .1), r.vx * k + nx * rnd(.4, 1.8), rnd(1, 2.2), r.vz * k + nz * rnd(.4, 1.8),
            { life: rnd(.7, 1.1), s0: rnd(.34, .5) * big, s1: rnd(1.4, 2.1) * big, a: .36 * den, c0: DIRT.c0, c1: DIRT.c1, em: .25, drag: 1.5, g: -.2, turb: .8 });
        });
      } else F.dirt[i] = 0;
    }
    // ---- turbo: chama e brasas saem de cada escapamento real do carro (car.exhaust) ----
    if (r.boost > F.bPrev + .05) F.pop = 1;                                   // turbo novo (faixa ou fim de drift): estouro de ignição
    F.bPrev = r.boost;
    F.flame = r.boost > 0 ? Math.min(1, F.flame + dt * 8) : Math.max(0, F.flame - dt * 6);   // acende rápido e apaga suave
    F.pop = Math.max(0, F.pop - dt * 3);
    F.k = F.flame * Math.min(1, .3 + r.boost / .45);
    // cor do turbo: segue o nível do turbo ativo (azul, laranja, rosa; dourado nas faixas e na largada) e troca suave se o nível mudar com a chama acesa
    const tp = FX.PAL_LV[r.boostLv || 0], pk = F.flame < .02 ? 1 : 1 - Math.exp(-14 * dt);
    for (let j = 0; j < 4; j++) for (let c = 0; c < 3; c++) F.pal[j][c] += (tp[j][c] - F.pal[j][c]) * pk;
    const ex = car.exhaust || [];
    for (let i = 0; i < ex.length; i++) {
      const tip = xf(m, ex[i][0], ex[i][1], ex[i][2]), pt = F.prevTip[i] && Math.hypot(F.prevTip[i][0] - tip[0], F.prevTip[i][2] - tip[2]) < 6 ? F.prevTip[i] : tip; F.prevTip[i] = tip;
      if (F.k < .04) { F.trail[i] = F.ember[i] = 0; continue; }
      const ax = -fw[0], ay = -fw[1], az = -fw[2], cvx = r.vx * .85, cvz = r.vz * .85, at = f => [lerp(pt[0], tip[0], f), lerp(pt[1], tip[1], f), lerp(pt[2], tip[2], f)];
      // rastro de brilho que fica para trás do jato (cores do nível: meio e ponta da paleta)
      emitRate(F.trail, i, 110 * F.k * fq, dt, f => {
        const q = at(f), l = rnd(.2, .3);
        spawn({ k: "glow", x: q[0] + ax * .3, y: q[1] + ay * .3, z: q[2] + az * .3, vx: cvx + ax * rnd(2, 5) + rnd(-.4, .4), vy: rnd(.2, 1), vz: cvz + az * rnd(2, 5) + rnd(-.4, .4), life: l, max: l, s0: rnd(.26, .36) * big, s1: .08, a: .5 * F.k * den, c0: tp[1], c1: tp[3], rot: Math.random() * TAU, seed: Math.random(), g: -.4 });
      });
      // brasas: risquinhos incandescentes jogados para trás
      emitRate(F.ember, i, 24 * F.k * fq, dt, f => {
        const q = at(f), l = rnd(.28, .55);
        spawn({ k: "streak", add: true, x: q[0] + ax * .1, y: q[1] + ay * .1, z: q[2] + az * .1, vx: cvx + ax * rnd(5, 13) + lf[0] * rnd(-2.2, 2.2), vy: rnd(-.4, 2.4), vz: cvz + az * rnd(5, 13) + lf[2] * rnd(-2.2, 2.2), cvx, cvz, life: l, max: l, size: rnd(.04, .07), c: Math.random() < .65 ? tp[1] : tp[3], g: 7, a: 1, em: 1 });
      });
    }
  }

  // ---------- câmera ----------
  function updateCamera(dt, rawDt) {
    const c = cam, r = player, fx = Math.sin(r.h), fz = Math.cos(r.h), sp = Math.hypot(r.vx, r.vz);
    let tx, ty, tz, lx, ly, lz, fov = 60 + clamp(sp / CAR.vmax, 0, 1.3) * 12 + (r.boost > 0 ? 8 : 0), k = 7;
    if (phase === "intro") {
      const t = phaseT / 3.4, ang = lerp(2.4, 0, sstep(t)) , R = lerp(15, 8.8, sstep(t));
      tx = r.x + Math.sin(r.h + ang) * R; tz = r.z + Math.cos(r.h + ang) * R; ty = r.y + lerp(3.2, 4.3, sstep(t));
      lx = r.x; ly = r.y + 2.4; lz = r.z; k = 99; fov = 56;
      if (t >= 1) { tx = r.x - fx * 8.8; tz = r.z - fz * 8.8; ty = r.y + 4.3; }
    } else if (phase === "finished" || (r.finished && phase !== "countdown")) {
      c.orbit += rawDt * .35; const ang = Math.sin(c.orbit) * .5, dist = 9.5;
      const ca = (sp > 3 ? Math.atan2(r.vx, r.vz) : r.h) + ang;
      tx = r.x + Math.sin(ca) * dist; tz = r.z + Math.cos(ca) * dist; ty = r.y + 3.6 + Math.sin(c.orbit * .8) * .4;
      lx = r.x; ly = r.y + 2.4; lz = r.z; k = 5; fov = 52;
    } else {
      // câmera de perseguição: segue uma mistura da direção do carro com a direção do movimento (suaviza o drift)
      const vh = sp > 6 ? Math.atan2(r.vx, r.vz) : r.h, target = r.h + wrapPI(vh - r.h) * .55;
      c.h = c.init ? c.h + wrapPI(target - c.h) * (1 - Math.exp(-4.5 * dt)) : target;
      c.back = damp(c.back || 0, keys.KeyR && phase === "racing" ? 1 : 0, 9, dt);   // R: olhar para trás
      const hb = c.h + Math.PI * c.back;
      const dist = 8.8 + c.back * 4.2, hgt = 4.3 + c.back * .6;
      tx = r.x - Math.sin(hb) * dist; tz = r.z - Math.cos(hb) * dist; ty = r.y + hgt;
      lx = r.x + Math.sin(hb) * 10; lz = r.z + Math.cos(hb) * 10; ly = r.y + 2.2;
      if (c.back > .02) k = 12;
      if (phase === "countdown" && !c.init) k = 99;
    }
    // A suavização é aplicada ao DESLOCAMENTO em relação ao carro (e não à posição absoluta): assim a distância
    // da câmera é a mesma em qualquer velocidade, sem "esticar" quando o carro acelera.
    const ox = tx - r.x, oy = ty - r.y, oz = tz - r.z;
    if (!c.init || k >= 99) { c.ox = ox; c.oy = oy; c.oz = oz; c.init = true; }
    else { c.ox = damp(c.ox, ox, k, dt); c.oy = damp(c.oy, oy, k, dt); c.oz = damp(c.oz, oz, k, dt); }
    c.x = r.x + c.ox; c.y = r.y + c.oy; c.z = r.z + c.oz;
    const gy = track.groundY(c.x, c.z, r.hint) + 1.6; if (c.y < gy) c.y = gy;
    const lox = lx - r.x, loy = ly - r.y, loz = lz - r.z;
    if (c.lox === undefined || k >= 99) { c.lox = lox; c.loy = loy; c.loz = loz; }
    else { c.lox = damp(c.lox, lox, 14, dt); c.loy = damp(c.loy, loy, 14, dt); c.loz = damp(c.loz, loz, 14, dt); }
    c.lx = r.x + c.lox; c.ly = r.y + c.loy; c.lz = r.z + c.loz;
    c.fov = damp(c.fov || fov, fov, 3, dt);
    shake = Math.max(0, shake - rawDt * 1.6);
  }

  // ---------- desenho ----------
  const CAR_TINT = [.88, .87, .92];
  // Teto de pixels desenhados por qualidade: monitores grandes (1440p, 4K) e telas de alta densidade não pagam por pixels que o navegador
  // só esticaria; a imagem fica do tamanho de uma tela Full HD e o FXAA cuida das bordas.
  const PIX_MAX = { baixa: .8e6, media: 1.4e6, alta: 2.3e6 }, byDist = (a, b) => a._d - b._d, vch = [];
  function render() {
    const M = gfx.M, quality = window.GameSettings?.get("quality"), scale = ({ baixa: .55, media: .78, alta: 1 })[quality] ?? 1;
    gfx.post = window.GameSettings?.get("aa") !== "off";
    const asp = gfx.resize(Math.min(window.devicePixelRatio || 1, 1.5) * scale * RESQ, PIX_MAX[quality] || PIX_MAX.alta);
    const c = cam, sh = shake * .35, ex = c.x + (Math.random() - .5) * sh, ey = c.y + (Math.random() - .5) * sh, ez = c.z + (Math.random() - .5) * sh;
    const view = M.lookAt([ex, ey, ez], [c.lx, c.ly, c.lz]), proj = M.persp(c.fov * Math.PI / 180, asp, .6, 5200), vp = M.mul(proj, view);
    const eyeP = [ex, ey, ez], vis = frustum(view, proj, eyeP);
    gfx.env = track.env; gfx.begin(vp, eyeP);
    const fxv = c.lx - ex, fzv = c.lz - ez, fl = Math.hypot(fxv, fzv) || 1, hfov = Math.atan(Math.tan(c.fov * Math.PI / 360) * asp), far = track.env.fogR[1] + 140;
    vch.length = 0;
    for (const ch of track.chunks) {
      const dx = ch.cx - ex, dz = ch.cz - ez, d = Math.hypot(dx, dz); if (d > far + 190) continue;
      if (d > 300) { const cosA = (dx * fxv + dz * fzv) / (d * fl), ang = Math.acos(clamp(cosA, -1, 1)); if (ang > hfov + Math.asin(Math.min(1, 200 / d)) + .1) continue; }
      ch._d = d; vch.push(ch);
    }
    vch.sort(byDist);                                    // de perto para longe: o que está na frente já cobre o que vem atrás (menos pixels pintados à toa)
    for (const ch of vch) gfx.draw(ch);
    const skyM = M.ident(); skyM[12] = ex; skyM[13] = ey - 40; skyM[14] = ez; gfx.draw(track.skyMesh, skyM, { noFog: true, noCull: true, sky: true });   // céu por último: só pinta o que o cenário não cobriu
    // carros
    for (const r of racers) {
      if (!r.isPlayer && !vis(r.x, r.y + 1, r.z, 5.5)) continue;   // carro fora do quadro: nem monta a pose nem desenha
      const car = r.car, cel = r.celebrate;
      const q = carPose(r);
      car.root.p = q.p; car.root.r = q.r;
      for (const w of car.wheels) { w.r = [r.spin, w.front ? -r.steer * .42 + (r.drift ? -r.drift * .1 : 0) : 0, 0]; }
      window.Models.poseDriver(car, { t: clock + r.hint * .13, steer: r.steer, pitch: clamp(-r.pitch, -.3, .3) + (r.boost > 0 ? .1 : 0), celebrate: cel, celebrateBody: r.celBody || 0 });
      car.root.update(null); gfx.setTint(CAR_TINT); car.root.render(gfx, r.boost > 0 ? .06 : 0); gfx.setTint(null);
    }
    drawDynamic(view, eyeP, proj, vis);
    gfx.end();                                           // FXAA: passa a imagem pronta para o canvas
  }
  // sombra macia: três camadas coladas no chão, todas com borda que some aos poucos
  //  1) sombra projetada pelo sol (grande e leve, deslocada para longe do sol)
  //  2) sombra de contato, que segue o contorno da pegada do carro e é mais escura junto da lataria
  //  3) uma mancha sob cada pneu, para o carro "pesar" no asfalto
  // A altura vem de uma grade de amostras do terreno sob o carro (interpolada), então a sombra acompanha rampas e curvas inclinadas.
  // Com a qualidade automática baixa, a sombra projetada e as manchas dos pneus saem primeiro (a de contato fica sempre).
  const SHADOW_C = [.08, .03, .16], gSamp = new Float32Array(7 * 3);
  const T_CAST = [0, .35, .6, .8, 1], T_CONT = [0, .5, .72, .87, 1], T_TIRE = [0, .55, .85, 1];
  const A_CAST = [.36, .29, .15, .045, 0], A_CONT = [.62, .62, .39, .11, 0], A_TIRE = [.42, .3, .07, 0], alC = new Float32Array(5), alK = new Float32Array(5), alT = new Float32Array(4);
  const scaled = (src, dst, k) => { for (let i = 0; i < src.length; i++) dst[i] = src[i] * k; return dst; };
  function shadowOf(B, r, eye, vis) {
    const dx0 = r.x - eye[0], dz0 = r.z - eye[2]; if (dx0 * dx0 + dz0 * dz0 > 350 * 350 || !vis(r.x, r.y, r.z, 6)) return;
    const FX = window.RaceFX, car = r.car, ft = car.foot, K = CAR_SCALE, col = SHADOW_C;
    const hl = (ft.z1 - ft.z0) / 2 * K, zc = (ft.z1 + ft.z0) / 2 * K, hw = ft.x1 * K;
    const yaw = r.h + (r.drift ? r.drift * -.03 : 0), fx = Math.sin(yaw), fz = Math.cos(yaw), lx = fz, lz = -fx;
    const air = clamp((r.hop || 0) * .5 / 1.2, 0, 1), dim = 1 - .55 * air, grow = 1 + .3 * air;       // no ar: mais fraca e mais espalhada
    const ox = r.x + fx * zc, oz = r.z + fz * zc, NU = 7, NW = 3, gu = hl + 2.2, gw = hw + 1.6;
    for (let a = 0; a < NU; a++) for (let b = 0; b < NW; b++) {
      const u = (a / (NU - 1) * 2 - 1) * gu, w = (b / (NW - 1) * 2 - 1) * gw;
      gSamp[a * NW + b] = groundAt(ox + fx * u + lx * w, oz + fz * u + lz * w, r.hint);
    }
    const ground = (x, z) => {
      const dx = x - ox, dz = z - oz, u = clamp((dx * fx + dz * fz) / gu * .5 + .5, 0, 1) * (NU - 1), w = clamp((dx * lx + dz * lz) / gw * .5 + .5, 0, 1) * (NW - 1);
      const a = Math.min(NU - 2, Math.floor(u)), b = Math.min(NW - 2, Math.floor(w)), fu = u - a, fw = w - b;
      return lerp(lerp(gSamp[a * NW + b], gSamp[a * NW + b + 1], fw), lerp(gSamp[(a + 1) * NW + b], gSamp[(a + 1) * NW + b + 1], fw), fu);
    };
    // o sol define para onde a sombra projetada cai (limitado, para não ficar comprida demais)
    const sun = track.env.sun, sl = Math.hypot(sun[0], sun[1], sun[2]) || 1, sy = Math.max(.3, sun[1] / sl);
    let cx = -sun[0] / sl / sy * .8, cz = -sun[2] / sl / sy * .8; const cl = Math.hypot(cx, cz); if (cl > 1.1) { cx *= 1.1 / cl; cz *= 1.1 / cl; }
    if (FXQ > .5) FX.blob(B, { cx: ox + cx, cz: oz + cz, fx, fz, A: (hl * .95 + .4) * grow, B: (hw * .9 + .4) * grow, n: 2.8, tp: .3, t: T_CAST, al: scaled(A_CAST, alC, dim), col, ground, lift: .11 });
    FX.blob(B, { cx: ox + cx * .3, cz: oz + cz * .3, fx, fz, A: (hl + .7) * grow, B: (hw + .5) * grow, n: 3.4, tp: .26, t: T_CONT, al: scaled(A_CONT, alK, dim), col, ground, lift: .125 });
    if (FXQ > .35) {
      scaled(A_TIRE, alT, dim);
      for (const w of car.wheels) {
        const wx = r.x + fx * w.p[2] * K + lx * w.p[0] * K, wz = r.z + fz * w.p[2] * K + lz * w.p[0] * K;
        FX.blob(B, { cx: wx, cz: wz, fx, fz, A: (car.wheelR + .12) * K * grow, B: (car.wheelW / 2 + .1) * K * grow, n: 2.4, tp: 0, t: T_TIRE, al: alT, col, ground, lift: .135, segs: 12 });
      }
    }
  }

  // Teste de visibilidade (esfera contra o campo de visão da câmera): o que está atrás ou fora do quadro nem é montado nem enviado à placa de vídeo.
  function frustum(view, proj, eye) {
    const rx = view[0], ry = view[4], rz = view[8], ux = view[1], uy = view[5], uz = view[9], fx = -view[2], fy = -view[6], fz = -view[10], tx = 1 / proj[0], ty = 1 / proj[5], ex = eye[0], ey = eye[1], ez = eye[2];
    return (x, y, z, rad) => {
      const dx = x - ex, dy = y - ey, dz = z - ez, d = dx * fx + dy * fy + dz * fz;
      if (d < -rad || d > 5200) return false;
      const dd = d > 0 ? d : 0;
      return Math.abs(dx * rx + dy * ry + dz * rz) <= dd * tx + rad * 1.2 && Math.abs(dx * ux + dy * uy + dz * uz) <= dd * ty + rad * 1.2;
    };
  }

  // Desenho dos efeitos, em passadas (cada uma é uma chamada de desenho):
  //   sombras → fumaça e poeira (sprites, de trás para frente) → confete e faíscas de batida → faíscas coloridas e brasas
  //   → rastro de brilho (sprites) → fitas do fogo → corpo do fogo (sprites) → clarão da ponta do cano (sprites, luz somada).
  // A fumaça nunca cobre mais que uma fração da tela (partículas coladas na lente são encolhidas) e partículas quase invisíveis
  // ou fora do quadro são puladas: é o que mais pesa na placa de vídeo, e quase não aparece.
  const fxBuf = new window.RaceFX.Buf(), sprBuf = new window.RaceFX.Spr(), softList = [], jobs = [], TMPC = [0, 0, 0], LIT = [1, 1, 1];
  const QC = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
  function drawDynamic(view, eye, proj, vis) {
    const FX = window.RaceFX, B = fxBuf, Sp = sprBuf, S = window.Gfx.STRIDE, SPR = window.Gfx.SPR; B.reset(); Sp.reset(); jobs.length = 0;
    const R = [view[0], view[4], view[8]], U = [view[1], view[5], view[9]], Fw = [-view[2], -view[6], -view[10]], tanX = 1 / proj[0], tanY = 1 / proj[5];
    const ex = eye[0], ey = eye[1], ez = eye[2];
    let sb = 0, ss = 0;
    const cutM = o => { if (B.n > sb) jobs.push({ m: 1, a: sb, b: B.n, o }); sb = B.n; };
    const cutS = o => { if (Sp.n > ss) jobs.push({ m: 0, a: ss, b: Sp.n, o }); ss = Sp.n; };
    const near = (x, y, z, d) => { const dx = x - ex, dy = y - ey, dz = z - ez; return dx * dx + dy * dy + dz * dz < d * d; };
    // luz que o shader principal aplicaria numa superfície voltada para cima: os sprites já saem iluminados
    const env = track.env, sl = Math.hypot(env.sun[0], env.sun[1], env.sun[2]) || 1, sunY = Math.max(env.sun[1] / sl, 0);
    for (let i = 0; i < 3; i++) LIT[i] = env.sky[i] + env.sunC[i] * sunY;
    // 1) sombras
    for (const r of racers) shadowOf(B, r, eye, vis);
    cutM({ offset: 1.5 });
    // 2) fumaça e poeira
    softList.length = 0;
    for (const p of parts) {
      if (p.k !== "puff") continue;
      const dx = p.x - ex, dy = p.y - ey, dz = p.z - ez, dep = dx * Fw[0] + dy * Fw[1] + dz * Fw[2];
      if (dep < .7 || dep > 260) continue;                                   // atrás da câmera ou longe demais
      const u = 1 - p.life / p.max, dd = dx * dx + dy * dy + dz * dz;
      const aRaw = p.a * (.35 + .65 * FX.sstep(u / .05)) * Math.pow(1 - u, 1.5) * FX.sstep((Math.sqrt(dd) - 2.4) / 3.2);
      const a = aRaw * FX.sstep((aRaw - .02) / .05);                         // a cauda bem fraca some suave, sem corte seco
      if (a < .01) continue;                                                 // quase invisível: não vale o custo de preencher pixels
      const rad = Math.min(lerp(p.s0, p.s1, 1 - Math.pow(1 - u, 3)), .32 * dep * tanY);   // no máximo ~32% da meia altura da tela
      if (Math.abs(dx * R[0] + dy * R[1] + dz * R[2]) > (dep * tanX + rad) * 1.1 || Math.abs(dx * U[0] + dy * U[1] + dz * U[2]) > dep * tanY + rad) continue;   // fora do quadro
      p._d = dd; p._r = rad; p._a = a; softList.push(p);
    }
    softList.sort((a, b) => b._d - a._d);
    for (const p of softList) {
      const k = FX.sstep(1 - p.life / p.max), em = p.em, c0 = p.c0, c1 = p.c1, m0 = LIT[0] * (1 - em) + 1.25 * em, m1 = LIT[1] * (1 - em) + 1.25 * em, m2 = LIT[2] * (1 - em) + 1.25 * em;
      Sp.add(p.x, p.y, p.z, p._r, p.rot, p.seed, lerp(c0[0], c1[0], k) * m0, lerp(c0[1], c1[1], k) * m1, lerp(c0[2], c1[2], k) * m2, p._a);
    }
    cutS({ R, U });
    // 3) partículas quadradas de sempre (confete, faíscas de batida)
    for (const p of parts) if (!p.k && vis(p.x, p.y, p.z, 1)) {
      const t = p.life / p.max, a = p.a * Math.min(1, t * 2.2), s = p.size;
      const ax = R[0] * s, ay = R[1] * s, az = R[2] * s, bx = U[0] * s, by = U[1] * s, bz = U[2] * s;
      B.reserve(6);
      for (let q = 0; q < 12; q += 2) { const u = QC[q], w = QC[q + 1]; B.v(p.x + ax * u + bx * w, p.y + ay * u + by * w, p.z + az * u + bz * w, p.c[0], p.c[1], p.c[2], a, p.em); }
    }
    cutM();
    // 4) faíscas do drift (cor do nível do turbo) e brasas do turbo, por cima da fumaça
    for (const p of parts) {
      if (p.k !== "streak" || !near(p.x, p.y, p.z, 200) || !vis(p.x, p.y, p.z, 1.5)) continue;
      const t = p.life / p.max, rx = p.vx - p.cvx, ry = p.vy, rz = p.vz - p.cvz, sp = Math.hypot(rx, ry, rz); if (sp < .01) continue;
      const white = p.add ? 0 : .5 * t;
      TMPC[0] = lerp(p.c[0], 1, white); TMPC[1] = lerp(p.c[1], 1, white); TMPC[2] = lerp(p.c[2], 1, white);
      FX.streak(B, p.x, p.y, p.z, rx / sp, ry / sp, rz / sp, clamp(sp * .07, .14, .8) * (.5 + .5 * t), p.size * (.55 + .45 * t), eye, TMPC, p.a * Math.min(1, t * 3), p.em, p.add ? null : p.c);
    }
    cutM();
    // 5) rastro de brilho do turbo (sprites; cores do nível do turbo)
    for (const p of parts) {
      if (p.k !== "glow" || !near(p.x, p.y, p.z, 160)) continue;
      const u = 1 - p.life / p.max, rad = lerp(p.s0, p.s1, u);
      if (!vis(p.x, p.y, p.z, rad)) continue;
      const a = p.a * Math.pow(1 - u, 1.2) * Math.min(1, u / .06 + .3); if (a < .01) continue;
      Sp.add(p.x, p.y, p.z, rad, p.rot, p.seed, lerp(p.c0[0], p.c1[0], u) * 1.25, lerp(p.c0[1], p.c1[1], u) * 1.25, lerp(p.c0[2], p.c1[2], u) * 1.25, a);
    }
    cutS({ R, U });
    // 6) chamas presas a cada escapamento real do carro: fitas (malha) e corpo macio (sprites)
    const fires = [];
    for (const r of racers) {
      const F = r.fx; if (!F || F.k < .03 || !near(r.x, r.y, r.z, 130) || !vis(r.x, r.y, r.z, 6)) continue;
      const m = r.car.root.m, is = 1 / CAR_SCALE, ax = -m[8] * is, ay = -m[9] * is, az = -m[10] * is;
      (r.car.exhaust || []).forEach((e, i) => {
        const t = xf(m, e[0], e[1], e[2]), o = { x: t[0], y: t[1], z: t[2], ax, ay, az, eye, R, U, k: F.k, pop: F.pop, t: clock, ph: i * 2.1 + r.hint * .37, pal: F.pal };
        FX.flame(B, Sp, o); fires.push(o);
      });
    }
    cutM(); cutS({ R, U });
    // 7) clarão da ponta de cada cano (luz somada)
    for (const o of fires) FX.tipGlow(Sp, o);
    cutS({ R, U, additive: true, glow: true });
    for (const j of jobs) {
      if (j.m) gfx.drawDynamic(B.d.subarray(j.a, j.b), (j.b - j.a) / S, j.o);
      else gfx.drawSprites(Sp.d.subarray(j.a * 4 * SPR, j.b * 4 * SPR), j.b - j.a, j.o);
    }
  }

  // ---------- ranking ----------
  function updateRanks() {
    const list = [...racers].sort((a, b) => (a.finished && b.finished) ? a.finishTime - b.finishTime : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog);
    list.forEach((r, i) => { r.place = i + 1; }); return list;
  }

  // ---------- HUD ----------
  const H = { pos: $("hud-pos"), lap: $("hud-lap"), time: $("hud-time"), best: $("hud-best"), speed: $("hud-speed"), drift: $("hud-drift-fill"), center: $("hud-center"), toast: $("hud-toast"), hud: $("race-hud"), keys: $("hud-keys"), total: $("hud-total"), wrong: $("hud-wrong"), mapBox: $("hud-map-box") };
  let mapBg = null;
  function buildMinimap() {
    const T = track, cv = mapCv, ctx = cv.getContext("2d"), S = cv.width, K = S / 240, b = T.bounds, sc = (S - 24 * K) / Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    const ox = (S - (b.maxX - b.minX) * sc) / 2, oy = (S - (b.maxZ - b.minZ) * sc) / 2;
    T.mm = (x, z) => [ox + (b.maxX - x) * sc, oy + (z - b.minZ) * sc];   // espelhado em X para casar com a visão de trás do carro
    const off = document.createElement("canvas"); off.width = off.height = S; const o = off.getContext("2d");
    o.lineCap = "round"; o.lineJoin = "round";
    const path = () => { o.beginPath(); for (let i = 0; i <= T.N; i += 3) { const p = T.mm(T.X[i % T.N], T.Z[i % T.N]); i ? o.lineTo(p[0], p[1]) : o.moveTo(p[0], p[1]); } o.closePath(); };
    o.strokeStyle = "#12072a"; o.lineWidth = 9 * K; path(); o.stroke(); o.strokeStyle = "#f7f2ff"; o.lineWidth = 5.5 * K; path(); o.stroke(); o.strokeStyle = "#7c4bd6"; o.lineWidth = 3 * K; path(); o.stroke();
    const s0 = T.mm(T.X[0], T.Z[0]); o.fillStyle = "#fff"; o.fillRect(s0[0] - 5 * K, s0[1] - 2 * K, 10 * K, 4 * K);
    mapBg = off;
  }
  function drawMinimap() {
    const ctx = mapCv.getContext("2d"); ctx.clearRect(0, 0, mapCv.width, mapCv.height); if (mapBg) ctx.drawImage(mapBg, 0, 0);
    for (const r of [...racers].reverse()) { const p = track.mm(r.x, r.z); ctx.beginPath(); ctx.arc(p[0], p[1], (r.isPlayer ? 6 : 4.5) * mapCv.width / 240, 0, TAU); ctx.fillStyle = r.def.color; ctx.fill(); ctx.lineWidth = (r.isPlayer ? 2.5 : 1.5) * mapCv.width / 240; ctx.strokeStyle = r.isPlayer ? "#fff" : "#1a0a33"; ctx.stroke(); }
  }
  function hudReset() { for (const k in hc) delete hc[k]; H.center.textContent = ""; H.center.className = "hud-center"; H.toast.className = "hud-toast"; H.best.textContent = ""; H.hud.classList.remove("is-hidden"); }
  function toast(text, color = "#ff4fc3") { H.toast.textContent = text; H.toast.style.setProperty("--c", color); H.toast.classList.remove("is-on"); void H.toast.offsetWidth; H.toast.classList.add("is-on"); toastT = 1.4; }
  function bigText(text, cls) { H.center.textContent = text; H.center.className = "hud-center " + (cls || ""); void H.center.offsetWidth; H.center.classList.add("is-pop"); }
  // O HUD só escreve no DOM quando o valor muda (cada escrita obriga o navegador a recalcular estilo e pintar); tempo e minimapa a 30 Hz.
  const hc = {}; let hudTick = 0;
  const setT = (k, el, v) => { if (hc[k] !== v) { hc[k] = v; el.textContent = v; } };
  const setC = (k, el, on) => { if (hc[k] !== on) { hc[k] = on; el.classList.toggle(k === "w" ? "is-on" : "is-zoom", on); } };
  function updateHud() {
    const r = player, total = racers.length, lap = clamp(Math.floor(r.prog / track.length) + 1, 1, LAPS); hudTick++;
    setT("pos", H.pos, r.place); setT("lap", H.lap, `${lap}/${LAPS}`); if ((hudTick & 1) === 0) setT("time", H.time, fmt(raceTime));
    setT("speed", H.speed, Math.min(CAR.dispMax, Math.round(Math.abs(r.vF) / CAR.dispRef * CAR.dispMax)));
    const lv = r.drift ? (r.driftLv ? DRIFT_LV[r.driftLv - 1].c : "#ffffff") : "transparent";
    const goal = r.driftLv >= 3 ? 1 : r.driftLv === 2 ? .66 + (r.driftT - DRIFT_LV[1].t) / (DRIFT_LV[2].t - DRIFT_LV[1].t) * .34 : r.driftLv === 1 ? .33 + (r.driftT - DRIFT_LV[0].t) / (DRIFT_LV[1].t - DRIFT_LV[0].t) * .33 : r.driftT / DRIFT_LV[0].t * .33;
    const dw = (r.drift ? clamp(goal, 0, 1) * 100 : r.boost > 0 ? clamp(r.boost, 0, 1) * 100 : 0).toFixed(1) + "%", dbg = r.drift ? lv : "#ff9be0";
    if (hc.dw !== dw) { hc.dw = dw; H.drift.style.width = dw; } if (hc.dbg !== dbg) { hc.dbg = dbg; H.drift.style.background = dbg; }
    setT("total", H.total, total);
    if (toastT > 0 && (toastT -= 1 / 60) <= 0) H.toast.classList.remove("is-on");
    const wrong = phase === "racing" && !r.finished && r.tdot < -.3 && Math.abs(r.vF) > 6;
    wrongT = wrong ? wrongT + 1 / 60 : 0; setC("w", H.wrong, wrongT > .8);
    setC("z", H.mapBox, !!keys.Tab);
    if ((hudTick & 1) === 0) drawMinimap();
  }

  // ---------- botões (fim de prova/pausa) ----------
  function setUi(mode, index = 0) { uiMode = mode; uiIndex = index; refreshUi(); }
  const uiButtons = () => uiMode === "finish" ? [$("fin-again"), $("fin-continue")] : uiMode === "pause" ? [$("pause-resume"), $("pause-restart"), $("pause-quit")] : [];
  function refreshUi() { uiButtons().forEach((b, i) => b.classList.toggle("is-selected", i === uiIndex)); }
  function uiMove(d) { const n = uiButtons().length; if (!n) return; uiIndex = (uiIndex + d + n) % n; refreshUi(); beep("move"); }
  function uiConfirm() { uiButtons()[uiIndex]?.click(); }
  function beep(k) { window.GameSettings?.playUiSound(k); }

  // ---------- fim de corrida ----------
  function finishRacer(r) {
    r.finished = true; r.finishTime = raceTime; finishOrder.push(r); updateRanks();
    if (r.isPlayer) {
      r.auto = true; r.ai = true; r.rb = 1; r.laneTarget = 0; phase = "finished"; finishT = 0; cam.orbit = 0;
      bigText("", ""); showFinishUi(); beep("confirm");
    }
  }
  function rewardFor(place) { return [[`${ord(place)} LUGAR`, rollReward(place)]]; }
  function showFinishUi() {
    const place = finishOrder.indexOf(player) + 1, name = window.Tracks.THEMES[cfg.map].name, lines = rewardFor(place), total = lines.reduce((s, l) => s + l[1], 0);
    $("fin-kicker").textContent = place === 1 ? "CORRIDA FINALIZADA" : "CORRIDA FINALIZADA";
    $("fin-title").textContent = place === 1 ? "VITÓRIA!" : place === 4 ? "NA PRÓXIMA!" : "BOA CORRIDA!";
    $("fin-sub").textContent = `${ord(place)} LUGAR  •  ${name}  •  ${fmt(player.finishTime)}`;
    $("fin-title").dataset.place = place;
    $("fin-lines").innerHTML = lines.map(l => `<li><span>${l[0]}</span><b>¥ ${yen2(l[1])}</b></li>`).join("");
    wallet = Math.round((wallet + total) * 100) / 100; saveWallet(); window.Profile?.record(place);
    $("fin-wallet").textContent = `CARTEIRA  ¥ ${yen2(wallet)}`;
    const el = $("fin-total"); el.textContent = "¥ 0,00";
    const t0 = performance.now(); const tick = () => { const k = clamp((performance.now() - t0 - 1100) / 1500, 0, 1); el.textContent = "¥ " + yen2(total * (1 - Math.pow(1 - k, 3))); if (k < 1 && active) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    renderStandings();
    H.hud.classList.add("is-hidden");
    $("race-finish").classList.add("is-on"); $("race-finish").setAttribute("aria-hidden", "false");
    setUi("finish", 1);
  }
  function renderStandings() {
    const list = updateRanks();
    $("fin-list").innerHTML = list.map((r, i) => `<li class="${r.isPlayer ? "me" : ""}"><em>${i + 1}</em><i style="background:${r.def.color}"></i><span>${r.def.name}</span><b>${r.finished ? fmt(r.finishTime) : "EM PISTA"}</b></li>`).join("");
  }

  // ---------- laço principal ----------
  function update(dt) {
    clock += dt; phaseT += dt;
    if (phase === "intro") { if (phaseT > 3.4) { phase = "countdown"; phaseT = 0; bigText("3", "n3"); beep("move"); } }
    else if (phase === "countdown") {
      const n = 3 - Math.floor(phaseT / .95); if (n >= 1 && H.center.textContent !== String(n)) { bigText(String(n), "n" + n); beep("move"); }
      if (keys.ArrowUp || keys.KeyW) { if (phaseT > 2.4 && !goBoost) goBoost = true; }
      if (phaseT >= 2.85) { phase = "racing"; phaseT = 0; raceTime = 0; bigText("GO!", "go"); beep("confirm"); if (goBoost && player) { player.boost = 1.1; player.boostLv = 0; toast("LARGADA PERFEITA!", "#ffd84f"); } racers.forEach(r => { r.lapStart = 0; }); setTimeout(() => { if (H.center.textContent === "GO!") H.center.textContent = ""; }, 900); }
    } else if (phase === "racing" || phase === "finished") { raceTime += dt; }
    const go = phase === "racing" || phase === "finished";
    // efeito elástico (jogos antigos): se o jogador abre vantagem, o rival ganha velocidade anormal até alcançá-lo;
    // ao alcançar ou ultrapassar, volta ao ritmo normal.
    for (const r of racers) if (r.ai && !r.auto) {
      const gap = player.prog - r.prog;
      if (!r.catching && gap > 80) r.catching = true; else if (r.catching && gap < 6) r.catching = false;
      const target = r.catching ? 1.16 + clamp((gap - 40) / 240, 0, 1) * .4 : 1;
      r.rb = damp(r.rb ?? 1, target, r.catching ? 2.5 : 1.5, dt);
    }
    if (phase === "racing" || phase === "finished") if (!player.auto) playerInput();
    for (const r of racers) {
      if (!go) { r.input.th = 0; r.input.br = 1; r.input.st = 0; r.input.dr = false; }
      else if (r.ai) aiThink(r, dt);
      stepRacer(r, go ? dt : dt * 0);
      if (!go) { r.vx = r.vz = 0; r.vF = 0; }
      r.celebrate = r.finished && r.isPlayer ? damp(r.celebrate, 1, 5, dt) : r.finished ? damp(r.celebrate, .6, 3, dt) : 0;   // cabeça (ritmo original)
      r.celBody = r.finished && r.isPlayer ? damp(r.celBody || 0, 1, 2.1, dt) : r.finished ? damp(r.celBody || 0, .6, 1.6, dt) : 0;   // braços e corpo: mais devagar
      // volta completa
      if (go && !r.finished) {
        const lapNow = Math.floor(r.prog / track.length);
        if (lapNow > (r.lapIdx ?? 0)) { const lt = raceTime - r.lapStart; r.laps.push(lt); r.lapStart = raceTime; r.lapIdx = lapNow; if (r.isPlayer && lapNow < LAPS) { if (lt < bestLap) { bestLap = lt; } toast(`VOLTA ${lapNow + 1}/${LAPS}  •  ${fmt(lt)}`, "#8ad8ff"); H.best.textContent = `MELHOR ${fmt(bestLap)}`; if (lapNow === LAPS - 1) setTimeout(() => toast("ÚLTIMA VOLTA!", "#ffd84f"), 1600); } if (r.isPlayer && lapNow >= LAPS) bestLap = Math.min(bestLap, lt); }
        if (r.prog >= LAPS * track.length) finishRacer(r);
      }
    }
    // colisões simples entre carros
    for (let i = 0; i < racers.length; i++) for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = CAR.radius * 2;
      if (d < m && d > .001) { const nx = dx / d, nz = dz / d, o = (m - d) / 2; a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
        const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (rv < 0) { const k = rv * .6; a.vx += nx * k; a.vz += nz * k; b.vx -= nx * k; b.vz -= nz * k; if ((a.isPlayer || b.isPlayer) && -rv > 4) { shake = Math.max(shake, .25); sparks((a.x + b.x) / 2, a.y + 1, (a.z + b.z) / 2, 6, "#ffffff"); } } }
    }
    if (phase === "finished") { finishT += dt; if (Math.random() < .55) confetti(player, 3); if (Math.floor(finishT * 2) !== Math.floor((finishT - dt) * 2)) renderStandings(); }
    updateParts(dt); if (phase !== "finished") updateRanks();
  }

  function frame(now) {
    if (!active) return; loopId = requestAnimationFrame(frame);
    const ms = now - last, rawDt = Math.min(.1, ms / 1000 || 0); last = now;
    if (!paused) { acc += rawDt; let n = 0; while (acc >= STEP && n++ < 5) { update(STEP); acc -= STEP; } if (n >= 5) acc = 0; updateCamera(rawDt, rawDt); if (phase !== "idle") govSample(ms, now); }
    render(); if (!paused && phase !== "idle") updateHud();
    fpsUpdate(now);
  }

  // ---------- entrada ----------
  const GAME_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "ShiftRight", "Enter", "Escape", "KeyR", "Tab"]);
  document.addEventListener("keydown", e => {
    if (!active) return;
    if (e.code === "F3") { e.preventDefault(); if (!e.repeat) fpsToggle(); return; }
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (window.ScreenTransition?.isBusy()) return;
    if (uiMode) {
      if (e.code === "ArrowLeft" || e.code === "ArrowUp") uiMove(-1); else if (e.code === "ArrowRight" || e.code === "ArrowDown") uiMove(1);
      else if ((e.code === "Enter" || e.code === "Space") && !e.repeat) uiConfirm();
      else if (e.code === "Escape" && uiMode === "pause" && !e.repeat) resume();
      return;
    }
    keys[e.code] = true;
    if (e.code === "Escape" && !e.repeat && (phase === "racing" || phase === "countdown")) pause();
  }, true);
  document.addEventListener("keyup", e => { if (active) { keys[e.code] = false; if (GAME_KEYS.has(e.code)) e.preventDefault(); } }, true);
  window.addEventListener("blur", () => { keys = {}; if (active && (phase === "racing") && !uiMode) pause(); });

  function pause() { paused = true; $("race-pause").classList.add("is-on"); setUi("pause", 0); beep("confirm"); }
  function resume() { paused = false; $("race-pause").classList.remove("is-on"); setUi(null); last = performance.now(); keys = {}; beep("back"); }

  // ---------- ciclo de vida ----------
  function ensureGfx() { if (!gfx) { gfx = window.Gfx.create(canvas, { aa: false }); if (!gfx) throw new Error("WebGL indisponível"); } }
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  async function loadTrack(map) {
    const bar = $("race-loading-bar"), pct = v => { bar.style.width = Math.round(v * 100) + "%"; };
    $("race-loading-name").textContent = window.Tracks.THEMES[map].name; pct(.02); $("race-loading").classList.add("is-on");
    await nextFrame();
    if (track && track.key === map) { pct(1); return; }
    if (track) track.dispose();
    track = window.Tracks.build(gfx, map, pct); buildSpeedProfile(); buildMinimap();
    await nextFrame();
  }
  async function start({ character, map } = {}) {
    cfg = { character: character || "lilly", map: map || "toquio" };
    try { ensureGfx(); } catch (err) { console.error(err); alert("Não foi possível iniciar o modo 3D (WebGL)."); return false; }
    screen.classList.add("is-active"); screen.setAttribute("aria-hidden", "false"); active = true; paused = false; keys = {}; setUi(null);
    $("race-finish").classList.remove("is-on"); $("race-pause").classList.remove("is-on"); $("race-finish").setAttribute("aria-hidden", "true");
    await loadTrack(cfg.map);
    setupRace(); updateCamera(.016, .016); render(); warnSoftware();
    $("race-loading").classList.remove("is-on");
    last = performance.now(); acc = 0; GOV.skip = 60; GOV.acc = GOV.n = GOV.bad = GOV.good = 0; cancelAnimationFrame(loopId); loopId = requestAnimationFrame(frame);
    return true;
  }
  function stop() { active = false; cancelAnimationFrame(loopId); screen.classList.remove("is-active"); screen.setAttribute("aria-hidden", "true"); setUi(null); phase = "idle"; keys = {}; $("race-finish").classList.remove("is-on"); $("race-pause").classList.remove("is-on"); parts = [];
    for (const id of ["race-finish", "race-pause"]) { const e = $(id); e.style.transition = "none"; e.classList.remove("is-on"); e.setAttribute("aria-hidden", "true"); void e.offsetWidth; e.style.transition = ""; } }

  async function restart() {
    if (window.ScreenTransition?.isBusy()) return;
    paused = false; $("race-pause").classList.remove("is-on"); setUi(null);
    await window.ScreenTransition.run(async () => {
      $("race-finish").classList.remove("is-on"); $("race-finish").setAttribute("aria-hidden", "true");
      setupRace(); updateCamera(.016, .016); last = performance.now(); acc = 0; GOV.skip = 60; GOV.acc = GOV.n = GOV.bad = GOV.good = 0;
    }, { out: 650, hold: 150, inn: 700 });
  }
  async function exitToMenu() {
    if (window.ScreenTransition?.isBusy()) return;
    paused = false; setUi(null);
    await window.ScreenTransition.run(async () => {
      stop(); window.MapSelect?.hide(); window.CharacterSelect?.exit();
      document.dispatchEvent(new Event("race:exit"));
    }, { out: 750, hold: 250, inn: 900 });
  }

  $("fin-again").addEventListener("click", () => { beep("confirm"); restart(); });
  $("fin-continue").addEventListener("click", () => { beep("confirm"); exitToMenu(); });
  $("pause-resume").addEventListener("click", resume);
  $("pause-restart").addEventListener("click", () => restart());
  $("pause-quit").addEventListener("click", () => exitToMenu());
  for (const id of ["fin-again", "fin-continue", "pause-resume", "pause-restart", "pause-quit"]) $(id).addEventListener("pointerenter", () => { const i = uiButtons().indexOf($(id)); if (i >= 0 && i !== uiIndex) { uiIndex = i; refreshUi(); beep("move"); } });

  window.Race = { start, stop, restart, exitToMenu, isActive: () => active, state: () => ({ phase, player, racers, track }), _debug: { get racers() { return racers; }, get cam() { return cam; }, get track() { return track; }, get phase() { return phase; }, get parts() { return parts; }, get gov() { return GOV; }, govSample, render: () => render(), get gfx() { return gfx; }, get fxq() { return FXQ; }, get resq() { return RESQ; }, setGov(on, lvl) { GOV.on = !!on; if (lvl != null) { GOV.lvl = lvl; govApply(); } }, setPhase(p) { phase = p; } } };
})();
