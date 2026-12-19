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

  let gfx = null, track = null, racers = [], player = null, cam = null, parts = [], dyn = null;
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

  function setupRace() {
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
    for (const p of T.pads) { let di = Math.abs(tmp2.i - p.i); di = Math.min(di, T.N - di); if (di * T.step < p.len / 2 + 2 && Math.abs(tmp2.d - p.lat) < p.w && !r.padHit?.[p.i]) { (r.padHit ||= {})[p.i] = true; r.boost = Math.max(r.boost, 1.3); r.vF = Math.max(r.vF, 0) + 3; r.vx += fx2 * 3; r.vz += fz2 * 3; if (r.isPlayer) { toast("TURBO!", "#ff4fc3"); shake = Math.max(shake, .25); } } else if (di * T.step > 40 && r.padHit?.[p.i]) r.padHit[p.i] = false; }
    // altura, inclinação
    const g = groundAt(r.x, r.z, r.hint);
    const L = 2, f1 = groundAt(r.x + fx2 * L, r.z + fz2 * L, r.hint), b1 = groundAt(r.x - fx2 * L, r.z - fz2 * L, r.hint), l1 = groundAt(r.x - rx2 * 1.2, r.z - rz2 * 1.2, r.hint), r1 = groundAt(r.x + rx2 * 1.2, r.z + rz2 * 1.2, r.hint);
    r.y = damp(r.y, g, 22, dt);
    r.pitch = damp(r.pitch, -Math.atan2(f1 - b1, L * 2), 12, dt);
    r.roll = damp(r.roll, Math.atan2(l1 - r1, 2.4), 12, dt);
    r.hop += r.hopV * dt; r.hopV -= 22 * dt; if (r.hop < 0) { r.hop = 0; r.hopV = 0; }
    r.spin += r.vF * dt / (.42 * CAR_SCALE);
    // efeitos
    const sp = Math.abs(r.vF);
    if (r.drift && sp > 20) { const lv = r.driftLv, col = lv ? DRIFT_LV[lv - 1].c : "#ffffff"; for (const sx of [-1, 1]) if (Math.random() < .7) sparks(r.x - fx2 * 1.5 + rx2 * sx * .95, r.y + .25, r.z - fz2 * 1.5 + rz2 * sx * .95, 1, col, 1); }
    if (r.boost > 0) flame(r);
    if (r.off && sp > 8 && Math.random() < .6) dust(r);
    if (r.drift && Math.random() < .35) dust(r, true);
  }
  function endDrift(r, silent) {
    if (r.drift && !silent && r.driftLv > 0) { const L = DRIFT_LV[r.driftLv - 1]; r.boost = Math.max(r.boost, L.boost); r.vF += 4; r.vx += Math.sin(r.h) * 4; r.vz += Math.cos(r.h) * 4; r.hopV = 3; if (r.isPlayer) { toast(L.name, L.c); driftBoosts++; shake = Math.max(shake, .3); } }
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

  // ---------- partículas ----------
  const PMAX = 1400;
  function spawn(p) { if (parts.length < PMAX) parts.push(p); }
  const hexc = c => { const n = parseInt(c.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  function sparks(x, y, z, n, col, up = 0) { const c = hexc(col); for (let i = 0; i < n; i++) spawn({ x, y, z, vx: (Math.random() - .5) * 7, vy: 2 + Math.random() * 5 + up * 2, vz: (Math.random() - .5) * 7, life: .35 + Math.random() * .3, max: .65, size: .22 + Math.random() * .16, c, em: 1, g: 16, a: 1 }); }
  function dust(r, white) { const c = white ? [.9, .85, 1] : [.62, .5, .42]; spawn({ x: r.x - Math.sin(r.h) * 2, y: r.y + .4, z: r.z - Math.cos(r.h) * 2, vx: (Math.random() - .5) * 3 - r.vx * .1, vy: 1 + Math.random() * 1.5, vz: (Math.random() - .5) * 3 - r.vz * .1, life: .7, max: .7, size: .35 + Math.random() * .3, c, em: .2, g: -.5, a: .32, grow: 1.1 }); }
  function flame(r) { const fx = Math.sin(r.h), fz = Math.cos(r.h); for (const sx of [-1, 1]) { const rx = -fz, rz = fx; spawn({ x: r.x - fx * 2.5 + rx * .5 * sx * 1, y: r.y + .6, z: r.z - fz * 2.5 + rz * .5 * sx, vx: -fx * 14 + r.vx * .5, vy: .3, vz: -fz * 14 + r.vz * .5, life: .22, max: .22, size: .3, c: Math.random() < .5 ? [1, .55, .2] : [1, .3, .85], em: 1, g: 0, a: 1, grow: -1.5 }); } }
  const CONF = ["#ff4fc3", "#ffd84f", "#4fe8ff", "#a46bff", "#ffffff", "#ff9fd0"];
  function confetti(r, n) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, c = hexc(CONF[(Math.random() * CONF.length) | 0]); spawn({ x: r.x + Math.cos(a) * (4 + Math.random() * 5), y: r.y + 9 + Math.random() * 6, z: r.z + Math.sin(a) * (4 + Math.random() * 5), vx: r.vx * .85 + (Math.random() - .5) * 4, vy: -1 - Math.random() * 3, vz: r.vz * .85 + (Math.random() - .5) * 4, life: 3.2, max: 3.2, size: .13 + Math.random() * .11, c, em: .9, g: 2.2, a: 1, flutter: Math.random() * 6 }); } }
  function updateParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.flutter) { p.x += Math.sin(clock * 5 + p.flutter) * .06; p.z += Math.cos(clock * 4 + p.flutter) * .06; } if (p.grow) p.size = Math.max(.05, p.size + p.grow * dt); }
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
  function render() {
    const M = gfx.M, scale = ({ baixa: .55, media: .78, alta: 1 })[window.GameSettings?.get("quality")] ?? 1;
    const asp = gfx.resize(Math.min(window.devicePixelRatio || 1, 1.5) * scale);
    const c = cam, sh = shake * .35, ex = c.x + (Math.random() - .5) * sh, ey = c.y + (Math.random() - .5) * sh, ez = c.z + (Math.random() - .5) * sh;
    const view = M.lookAt([ex, ey, ez], [c.lx, c.ly, c.lz]), proj = M.persp(c.fov * Math.PI / 180, asp, .6, 5200), vp = M.mul(proj, view);
    gfx.env = track.env; gfx.begin(vp);
    const skyM = M.ident(); skyM[12] = ex; skyM[13] = ey - 40; skyM[14] = ez; gfx.draw(track.skyMesh, skyM, { noFog: true, noCull: true });
    const fxv = c.lx - ex, fzv = c.lz - ez, fl = Math.hypot(fxv, fzv) || 1, hfov = Math.atan(Math.tan(c.fov * Math.PI / 360) * asp), far = track.env.fogR[1] + 140;
    for (const ch of track.chunks) {
      const dx = ch.cx - ex, dz = ch.cz - ez, d = Math.hypot(dx, dz); if (d > far + 190) continue;
      if (d > 300) { const cosA = (dx * fxv + dz * fzv) / (d * fl), ang = Math.acos(clamp(cosA, -1, 1)); if (ang > hfov + Math.asin(Math.min(1, 200 / d)) + .1) continue; }
      gfx.draw(ch);
    }
    // carros
    for (const r of racers) {
      const car = r.car, cel = r.celebrate;
      const lean = clamp(r.vR / 40, -.3, .3) * .6, tilt = r.drift ? -r.drift * .06 : 0;
      car.root.p = [r.x, r.y + r.hop * .5 + .02, r.z];
      car.root.r = [r.pitch, r.h + (r.drift ? r.drift * -.03 : 0), r.roll + lean + tilt];
      for (const w of car.wheels) { w.r = [r.spin, w.front ? -r.steer * .42 + (r.drift ? -r.drift * .1 : 0) : 0, 0]; }
      window.Models.poseDriver(car, { t: clock + r.hint * .13, steer: r.steer, pitch: clamp(-r.pitch, -.3, .3) + (r.boost > 0 ? .1 : 0), celebrate: cel });
      car.root.update(null); gfx.setTint(CAR_TINT); car.root.render(gfx, r.boost > 0 ? .06 : 0); gfx.setTint(null);
    }
    drawDynamic(view);
  }
  function drawDynamic(view) {
    const S = window.Gfx.STRIDE, need = (parts.length + racers.length * 8) * 6 * S;
    if (!dyn || dyn.length < need) dyn = new Float32Array(Math.max(need, PMAX * 6 * S));
    let n = 0; const d = dyn;
    const rxv = [view[0], view[4], view[8]], ryv = [view[1], view[5], view[9]];
    const v = (x, y, z, c, a, em) => { d[n++] = x; d[n++] = y; d[n++] = z; d[n++] = 0; d[n++] = 1; d[n++] = 0; d[n++] = c[0]; d[n++] = c[1]; d[n++] = c[2]; d[n++] = a; d[n++] = em; };
    // sombras: malha 4x2 que acompanha o relevo (altura do chão em cada ponto), para não sumir em ladeiras
    for (const r of racers) {
      const fx = Math.sin(r.h), fz = Math.cos(r.h), rx = -fz, rz = fx, hl = 2.45, hwid = 1.35, c = [.08, .03, .16];
      const air = clamp((r.hop || 0) * .5, 0, 1.2), al = .4 * (1 - clamp(air / 1.5, 0, .6));
      const P = [];
      for (let i = 0; i <= 4; i++) { const row = []; for (let j = 0; j <= 2; j++) {
        const a = -hl + i * hl * .5, bq = (j - 1) * hwid, x = r.x + fx * a + rx * bq, z = r.z + fz * a + rz * bq;
        row.push([x, groundAt(x, z, r.hint) + .16, z]); } P.push(row); }
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
        const A = P[i][j], B = P[i][j + 1], C = P[i + 1][j + 1], D = P[i + 1][j];
        for (const q of [A, B, C, A, C, D]) v(q[0], q[1], q[2], c, al, 0);
      }
    }
    for (const p of parts) {
      const t = p.life / p.max, a = p.a * Math.min(1, t * 2.2), s = p.size;
      const ax = rxv[0] * s, ay = rxv[1] * s, az = rxv[2] * s, bx = ryv[0] * s, by = ryv[1] * s, bz = ryv[2] * s;
      const q = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
      for (const [u, w] of q) v(p.x + ax * u + bx * w, p.y + ay * u + by * w, p.z + az * u + bz * w, p.c, a, p.em);
    }
    gfx.drawDynamic(d, n / S);
  }

  // ---------- ranking ----------
  function updateRanks() {
    const list = [...racers].sort((a, b) => (a.finished && b.finished) ? a.finishTime - b.finishTime : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog);
    list.forEach((r, i) => { r.place = i + 1; }); return list;
  }

  // ---------- HUD ----------
  const H = { pos: $("hud-pos"), lap: $("hud-lap"), time: $("hud-time"), best: $("hud-best"), speed: $("hud-speed"), drift: $("hud-drift-fill"), center: $("hud-center"), toast: $("hud-toast"), hud: $("race-hud"), keys: $("hud-keys"), total: $("hud-total") };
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
  function hudReset() { H.center.textContent = ""; H.center.className = "hud-center"; H.toast.className = "hud-toast"; H.best.textContent = ""; H.hud.classList.remove("is-hidden"); }
  function toast(text, color = "#ff4fc3") { H.toast.textContent = text; H.toast.style.setProperty("--c", color); H.toast.classList.remove("is-on"); void H.toast.offsetWidth; H.toast.classList.add("is-on"); toastT = 1.4; }
  function bigText(text, cls) { H.center.textContent = text; H.center.className = "hud-center " + (cls || ""); void H.center.offsetWidth; H.center.classList.add("is-pop"); }
  function updateHud() {
    const r = player, total = racers.length, lap = clamp(Math.floor(r.prog / track.length) + 1, 1, LAPS);
    H.pos.textContent = r.place; H.lap.textContent = `${lap}/${LAPS}`; H.time.textContent = fmt(raceTime);
    H.speed.textContent = Math.min(CAR.dispMax, Math.round(Math.abs(r.vF) / CAR.dispRef * CAR.dispMax));
    const lv = r.drift ? (r.driftLv ? DRIFT_LV[r.driftLv - 1].c : "#ffffff") : "transparent";
    const goal = r.driftLv >= 3 ? 1 : r.driftLv === 2 ? .66 + (r.driftT - DRIFT_LV[1].t) / (DRIFT_LV[2].t - DRIFT_LV[1].t) * .34 : r.driftLv === 1 ? .33 + (r.driftT - DRIFT_LV[0].t) / (DRIFT_LV[1].t - DRIFT_LV[0].t) * .33 : r.driftT / DRIFT_LV[0].t * .33;
    H.drift.style.width = (r.drift ? clamp(goal, 0, 1) * 100 : r.boost > 0 ? clamp(r.boost, 0, 1) * 100 : 0) + "%"; H.drift.style.background = r.drift ? lv : "#ff9be0";
    H.total.textContent = total;
    if (toastT > 0 && (toastT -= 1 / 60) <= 0) H.toast.classList.remove("is-on");
    const wrong = phase === "racing" && !r.finished && r.tdot < -.3 && Math.abs(r.vF) > 6;
    wrongT = wrong ? wrongT + 1 / 60 : 0; $("hud-wrong").classList.toggle("is-on", wrongT > .8);
    $("hud-map-box").classList.toggle("is-zoom", !!keys.Tab);
    drawMinimap();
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
      if (phaseT >= 2.85) { phase = "racing"; phaseT = 0; raceTime = 0; bigText("GO!", "go"); beep("confirm"); if (goBoost && player) { player.boost = 1.1; toast("LARGADA PERFEITA!", "#ffd84f"); } racers.forEach(r => { r.lapStart = 0; }); setTimeout(() => { if (H.center.textContent === "GO!") H.center.textContent = ""; }, 900); }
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
      r.celebrate = r.finished && r.isPlayer ? damp(r.celebrate, 1, 5, dt) : r.finished ? damp(r.celebrate, .6, 3, dt) : 0;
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
    const rawDt = Math.min(.1, (now - last) / 1000 || 0); last = now;
    if (!paused) { acc += rawDt; let n = 0; while (acc >= STEP && n++ < 5) { update(STEP); acc -= STEP; } if (n >= 5) acc = 0; updateCamera(rawDt, rawDt); }
    render(); if (!paused && phase !== "idle") updateHud();
  }

  // ---------- entrada ----------
  const GAME_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "ShiftRight", "Enter", "Escape", "KeyR", "Tab"]);
  document.addEventListener("keydown", e => {
    if (!active) return;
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
  function ensureGfx() { if (!gfx) { gfx = window.Gfx.create(canvas); if (!gfx) throw new Error("WebGL indisponível"); } }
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
    setupRace(); updateCamera(.016, .016); render();
    $("race-loading").classList.remove("is-on");
    last = performance.now(); acc = 0; cancelAnimationFrame(loopId); loopId = requestAnimationFrame(frame);
    return true;
  }
  function stop() { active = false; cancelAnimationFrame(loopId); screen.classList.remove("is-active"); screen.setAttribute("aria-hidden", "true"); setUi(null); phase = "idle"; keys = {}; $("race-finish").classList.remove("is-on"); $("race-pause").classList.remove("is-on"); parts = [];
    for (const id of ["race-finish", "race-pause"]) { const e = $(id); e.style.transition = "none"; e.classList.remove("is-on"); e.setAttribute("aria-hidden", "true"); void e.offsetWidth; e.style.transition = ""; } }

  async function restart() {
    if (window.ScreenTransition?.isBusy()) return;
    paused = false; $("race-pause").classList.remove("is-on"); setUi(null);
    await window.ScreenTransition.run(async () => {
      $("race-finish").classList.remove("is-on"); $("race-finish").setAttribute("aria-hidden", "true");
      setupRace(); updateCamera(.016, .016); last = performance.now(); acc = 0;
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

  window.Race = { start, stop, restart, exitToMenu, isActive: () => active, state: () => ({ phase, player, racers, track }), _debug: { get racers() { return racers; }, get cam() { return cam; }, get track() { return track; }, get phase() { return phase; }, setPhase(p) { phase = p; } } };
})();
