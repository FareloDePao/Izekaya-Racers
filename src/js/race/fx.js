/* IZAKAYA RACERS — efeitos visuais da corrida: sombra macia, fumaça, faíscas e chamas.
   Este arquivo só monta geometria (triângulos com alfa por vértice, borda sempre transparente) num buffer dinâmico.
   Quem decide quando e onde cada efeito nasce é o race.js. */
(() => {
  const S = window.Gfx.STRIDE, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const sstep = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  // ---------- buffer de vértices (cresce sozinho) ----------
  class Buf {
    constructor(nv = 24000) { this.d = new Float32Array(nv * S); this.n = 0; }
    reset() { this.n = 0; }
    reserve(nv) {
      const need = this.n + nv * S;
      if (need > this.d.length) { const nd = new Float32Array(Math.max(need, Math.floor(this.d.length * 1.5))); nd.set(this.d.subarray(0, this.n)); this.d = nd; }
    }
    // normal fixa para cima: partículas e sombras não dependem da luz (a cor já vem pronta)
    v(x, y, z, r, g, b, a, e) {
      const d = this.d, n = this.n;
      d[n] = x; d[n + 1] = y; d[n + 2] = z; d[n + 3] = 0; d[n + 4] = 1; d[n + 5] = 0; d[n + 6] = r; d[n + 7] = g; d[n + 8] = b; d[n + 9] = a; d[n + 10] = e;
      this.n = n + 11;
    }
  }

  // ---------- disco macio voltado para a câmera ----------
  // Centro mais opaco, borda totalmente transparente: não existe contorno. É a base da fumaça, da poeira e do brilho do fogo.
  const TABS = {};
  const tab = seg => TABS[seg] || (TABS[seg] = { CA: Array.from({ length: seg }, (_, i) => Math.cos(i / seg * TAU)), SA: Array.from({ length: seg }, (_, i) => Math.sin(i / seg * TAU)), jx: new Float32Array(seg), jy: new Float32Array(seg) });
  // R e U: eixos "direita" e "cima" da câmera. rad: raio. rot: giro. seed: deixa o contorno levemente irregular. seg: lados (8 basta para fumaça).
  function puff(B, px, py, pz, R, U, rad, rot, c, a, em, seed, seg = 8) {
    const { CA, SA, jx, jy } = tab(seg); B.reserve(seg * 9);
    const c0 = Math.cos(rot), s0 = Math.sin(rot), cr = c[0], cg = c[1], cb = c[2], r1 = rad * .58, a1 = a * .72;
    for (let i = 0; i < seg; i++) {
      const j = 1 + .1 * Math.sin(i * 2.399 + seed * 7.13);
      jx[i] = (CA[i] * c0 - SA[i] * s0) * j; jy[i] = (SA[i] * c0 + CA[i] * s0) * j;
    }
    for (let i = 0; i < seg; i++) {
      const n = (i + 1) % seg;
      const ax = R[0] * jx[i] + U[0] * jy[i], ay = R[1] * jx[i] + U[1] * jy[i], az = R[2] * jx[i] + U[2] * jy[i];
      const bx = R[0] * jx[n] + U[0] * jy[n], by = R[1] * jx[n] + U[1] * jy[n], bz = R[2] * jx[n] + U[2] * jy[n];
      B.v(px, py, pz, cr, cg, cb, a, em); B.v(px + ax * r1, py + ay * r1, pz + az * r1, cr, cg, cb, a1, em); B.v(px + bx * r1, py + by * r1, pz + bz * r1, cr, cg, cb, a1, em);
      B.v(px + ax * r1, py + ay * r1, pz + az * r1, cr, cg, cb, a1, em); B.v(px + ax * rad, py + ay * rad, pz + az * rad, cr, cg, cb, 0, em); B.v(px + bx * rad, py + by * rad, pz + bz * rad, cr, cg, cb, 0, em);
      B.v(px + ax * r1, py + ay * r1, pz + az * r1, cr, cg, cb, a1, em); B.v(px + bx * rad, py + by * rad, pz + bz * rad, cr, cg, cb, 0, em); B.v(px + bx * r1, py + by * r1, pz + bz * r1, cr, cg, cb, a1, em);
    }
  }
  // brilho redondo e liso (3 anéis, 14 lados): para os clarões do fogo, onde um contorno poligonal apareceria
  const GR = [.3, .62, 1], GA = [.88, .42, 0];
  function glowDisc(B, px, py, pz, R, U, rad, c, a, em) {
    const seg = 14, { CA, SA } = tab(seg); B.reserve(seg * 15);
    const cr = c[0], cg = c[1], cb = c[2];
    const at = (i, k) => { const x = CA[i % seg] * rad * GR[k], y = SA[i % seg] * rad * GR[k]; return [px + R[0] * x + U[0] * y, py + R[1] * x + U[1] * y, pz + R[2] * x + U[2] * y]; };
    for (let i = 0; i < seg; i++) {
      const p0 = at(i, 0), p1 = at(i + 1, 0);
      B.v(px, py, pz, cr, cg, cb, a, em); B.v(p0[0], p0[1], p0[2], cr, cg, cb, a * GA[0], em); B.v(p1[0], p1[1], p1[2], cr, cg, cb, a * GA[0], em);
      for (let k = 0; k < 2; k++) {
        const q0 = at(i, k), q1 = at(i + 1, k), w0 = at(i, k + 1), w1 = at(i + 1, k + 1), a0 = a * GA[k], a1 = a * GA[k + 1];
        B.v(q0[0], q0[1], q0[2], cr, cg, cb, a0, em); B.v(w0[0], w0[1], w0[2], cr, cg, cb, a1, em); B.v(w1[0], w1[1], w1[2], cr, cg, cb, a1, em);
        B.v(q0[0], q0[1], q0[2], cr, cg, cb, a0, em); B.v(w1[0], w1[1], w1[2], cr, cg, cb, a1, em); B.v(q1[0], q1[1], q1[2], cr, cg, cb, a0, em);
      }
    }
  }

  // ---------- faísca em risco ----------
  // Losango fino e alongado na direção do movimento (d unitário), voltado para a câmera. A cabeça é mais viva e a cauda some.
  function streak(B, px, py, pz, dx, dy, dz, len, hw, eye, c, a, em, ct) {
    B.reserve(6);
    const vx = px - eye[0], vy = py - eye[1], vz = pz - eye[2];
    let sx = dy * vz - dz * vy, sy = dz * vx - dx * vz, sz = dx * vy - dy * vx;
    const l = Math.hypot(sx, sy, sz) || 1; sx *= hw / l; sy *= hw / l; sz *= hw / l;
    const tx = px - dx * len, ty = py - dy * len, tz = pz - dz * len, mx = px - dx * len * .28, my = py - dy * len * .28, mz = pz - dz * len * .28, t = ct || c;
    B.v(px, py, pz, c[0], c[1], c[2], a, em); B.v(mx + sx, my + sy, mz + sz, c[0], c[1], c[2], a * .85, em); B.v(mx - sx, my - sy, mz - sz, c[0], c[1], c[2], a * .85, em);
    B.v(mx + sx, my + sy, mz + sz, c[0], c[1], c[2], a * .85, em); B.v(tx, ty, tz, t[0], t[1], t[2], 0, em); B.v(mx - sx, my - sy, mz - sz, c[0], c[1], c[2], a * .85, em);
  }

  // ---------- fita macia ao longo de uma linha (jato de fogo) ----------
  // Cada ponto tem largura, alfa e cor. A seção tem 5 vértices (borda transparente, ombro, centro, ombro, borda):
  // o meio fica cheio e só a borda some, então a fita parece um corpo de fogo e não uma linha.
  const SH = [-1, -.62, 0, .62, 1], SA_ = [0, .86, 1, .86, 0];
  function ribbon(B, pts, wid, alp, cols, eye, em) {
    const n = pts.length; B.reserve((n - 1) * 24);
    const rows = [];
    for (let j = 0; j < n; j++) {
      const p = pts[j], q0 = pts[Math.max(0, j - 1)], q1 = pts[Math.min(n - 1, j + 1)];
      const tx = q1[0] - q0[0], ty = q1[1] - q0[1], tz = q1[2] - q0[2], vx = p[0] - eye[0], vy = p[1] - eye[1], vz = p[2] - eye[2];
      let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx;
      const l = Math.hypot(sx, sy, sz) || 1; sx *= wid[j] / l; sy *= wid[j] / l; sz *= wid[j] / l;
      rows.push(SH.map(h => [p[0] + sx * h, p[1] + sy * h, p[2] + sz * h]));
    }
    for (let j = 0; j < n - 1; j++) {
      const c0 = cols[j], c1 = cols[j + 1], a0 = alp[j], a1 = alp[j + 1], r0 = rows[j], r1 = rows[j + 1];
      for (let q = 0; q < 4; q++) {
        const p0 = r0[q], p1 = r0[q + 1], p2 = r1[q + 1], p3 = r1[q], aa = a0 * SA_[q], ab = a0 * SA_[q + 1], ac = a1 * SA_[q + 1], ad = a1 * SA_[q];
        B.v(p0[0], p0[1], p0[2], c0[0], c0[1], c0[2], aa, em); B.v(p1[0], p1[1], p1[2], c0[0], c0[1], c0[2], ab, em); B.v(p2[0], p2[1], p2[2], c1[0], c1[1], c1[2], ac, em);
        B.v(p0[0], p0[1], p0[2], c0[0], c0[1], c0[2], aa, em); B.v(p2[0], p2[1], p2[2], c1[0], c1[1], c1[2], ac, em); B.v(p3[0], p3[1], p3[2], c1[0], c1[1], c1[2], ad, em);
      }
    }
  }

  // ---------- fogo: cor do pavio (branco-amarelo) até a ponta (rosa), s de 0 a 1 ----------
  const FIRE = [[1, .96, .66], [1, .74, .24], [1, .4, .36], [.9, .24, .8]], FIRE_S = [0, .22, .6, 1];
  function fireCol(s, out = [0, 0, 0]) {
    s = clamp(s, 0, 1); let i = 0; while (i < 2 && s > FIRE_S[i + 1]) i++;
    const t = (s - FIRE_S[i]) / (FIRE_S[i + 1] - FIRE_S[i]), a = FIRE[i], b = FIRE[i + 1];
    out[0] = lerp(a[0], b[0], t); out[1] = lerp(a[1], b[1], t); out[2] = lerp(a[2], b[2], t); return out;
  }

  // Chama de escapamento (mistura normal com cores cheias: a pista é clara e luz somada lavaria tudo para branco).
  // o = { x,y,z: ponta do cano; ax,ay,az: direção do jato (unitário, para trás); eye; R,U: eixos da câmera;
  //   k: intensidade 0..1; pop: estouro de ignição 0..1; t: tempo; ph: fase própria do cano }
  const PS = [0, .14, .32, .55, .78, 1];
  function jet(o) {
    const { k, pop, t, ph, R, U } = o;
    // oscilação suave e contínua (nunca aleatória por quadro): o jato "respira" e a ponta balança
    const fl = 1 + .1 * Math.sin(t * 41 + ph) + .07 * Math.sin(t * 77 + ph * 1.7) + .04 * Math.sin(t * 23 + ph * .6);
    const L = (1.45 + 1.1 * k + .9 * pop) * fl * k, wk = (.88 + .32 * k) * (1 + .35 * pop), pts = [];
    for (let j = 0; j < PS.length; j++) {
      const s = PS[j], d = s * L, sw = s * (.6 + L * .25), w1 = Math.sin(t * 33 + ph + s * 7.5) * .05 * sw, w2 = Math.sin(t * 26 + ph * 1.3 + s * 6) * .04 * sw, rise = s * s * .16;
      pts.push([o.x + o.ax * d + U[0] * w1 + R[0] * w2, o.y + o.ay * d + U[1] * w1 + R[1] * w2 + rise, o.z + o.az * d + U[2] * w1 + R[2] * w2]);
    }
    return { pts, L, wk, fl };
  }
  function flame(B, o) {
    const { k, pop, t, ph, eye, R, U } = o, { pts, L, wk } = jet(o);
    // camada externa (laranja → rosa) e núcleo quente (amarelo-claro), mais curto e fino
    const cols = PS.map(s => fireCol(s)), cols2 = PS.slice(0, 5).map(s => fireCol(s * .42));
    ribbon(B, pts, [.1, .23, .29, .22, .12, 0].map(v => v * wk), [.85, .92, .82, .58, .28, 0].map(v => v * k), cols, eye, 1);
    ribbon(B, pts.slice(0, 5), [.06, .125, .14, .085, 0].map(v => v * wk), [1, 1, .85, .45, 0].map(v => v * k), cols2, eye, 1);
    // corpo macio: visto de trás, com o jato apontando para a câmera, a fita some e quem aparece é este brilho
    const body = [[.08, .3, .6], [.24, .38, .55], [.44, .36, .45], [.66, .3, .32], [.86, .2, .2]], tmp = [0, 0, 0];
    for (let j = 0; j < body.length; j++) {
      const s = body[j][0], rr = body[j][1] * (.8 + .3 * k) * (1 + .18 * pop) * (.92 + .08 * Math.sin(t * 37 + ph + j)), aa = Math.min(1, body[j][2] * k * (1 + .2 * pop));
      puff(B, o.x + o.ax * L * s, o.y + o.ay * L * s + s * s * .16, o.z + o.az * L * s, R, U, rr, 0, fireCol(s * 1.05, tmp), aa, 1, ph + j, 12);
    }
  }
  // clarão da ponta do cano (luz somada, bem pequeno): o único trecho aditivo
  function tipGlow(B, o) {
    const { k, pop, ph, R, U } = o, fl = 1 + .1 * Math.sin(o.t * 41 + ph);
    glowDisc(B, o.x + o.ax * .06, o.y + o.ay * .06, o.z + o.az * .06, R, U, .19 * (1 + .5 * pop) * fl, [1, .93, .7], Math.min(1, .7 * k), 1);
    glowDisc(B, o.x + o.ax * .1, o.y + o.ay * .1, o.z + o.az * .1, R, U, .42 * (1 + .3 * pop), [1, .5, .6], .2 * k, 1);
  }

  // ---------- sombra macia colada no chão ----------
  // Mancha de contorno "retângulo arredondado" (superelipse) que afina nas pontas, como a vista de cima de um carro.
  // Tem centro mais escuro e a borda some aos poucos (alfa 0 no último anel), sem corte seco.
  // o: cx,cz centro; fx,fz frente (unitário); A,B meia-extensão ao longo/através; n: quão quadrada (2 = elipse);
  //    tp: quanto afina nas pontas; t[]: raio relativo de cada anel (t[0] = 0 é o centro); al[]: alfa de cada anel;
  //    col; ground(x,z) → altura do chão; lift: folga acima do chão
  const OU = new Float32Array(64), OW = new Float32Array(64);
  function blob(B, o) {
    const segs = o.segs || 20, T = o.t, AL = o.al, R = T.length, e = 2 / (o.n || 3), lx = o.fz, lz = -o.fx, col = o.col;
    for (let i = 0; i < segs; i++) {
      const c = Math.cos(i / segs * TAU), s = Math.sin(i / segs * TAU);
      const u = Math.sign(c) * Math.pow(Math.abs(c), e), w = Math.sign(s) * Math.pow(Math.abs(s), e) * (1 - (o.tp || 0) * sstep((Math.abs(u) - .5) / .5));
      OU[i] = u * o.A; OW[i] = w * o.B;
    }
    const pos = (k, i) => {
      const u = T[k] * OU[i], w = T[k] * OW[i], x = o.cx + o.fx * u + lx * w, z = o.cz + o.fz * u + lz * w;
      return [x, o.ground(x, z) + o.lift, z];
    };
    B.reserve(segs * 3 + (R - 2) * segs * 6);
    const cy = o.ground(o.cx, o.cz) + o.lift;
    let prev = Array.from({ length: segs }, (_, i) => pos(1, i));
    for (let i = 0; i < segs; i++) {
      const n = (i + 1) % segs;
      B.v(o.cx, cy, o.cz, col[0], col[1], col[2], AL[0], 0); B.v(prev[i][0], prev[i][1], prev[i][2], col[0], col[1], col[2], AL[1], 0); B.v(prev[n][0], prev[n][1], prev[n][2], col[0], col[1], col[2], AL[1], 0);
    }
    for (let k = 2; k < R; k++) {
      const cur = Array.from({ length: segs }, (_, i) => pos(k, i)), a0 = AL[k - 1], a1 = AL[k];
      for (let i = 0; i < segs; i++) {
        const n = (i + 1) % segs, p0 = prev[i], p1 = prev[n], q0 = cur[i], q1 = cur[n];
        B.v(p0[0], p0[1], p0[2], col[0], col[1], col[2], a0, 0); B.v(q0[0], q0[1], q0[2], col[0], col[1], col[2], a1, 0); B.v(q1[0], q1[1], q1[2], col[0], col[1], col[2], a1, 0);
        B.v(p0[0], p0[1], p0[2], col[0], col[1], col[2], a0, 0); B.v(q1[0], q1[1], q1[2], col[0], col[1], col[2], a1, 0); B.v(p1[0], p1[1], p1[2], col[0], col[1], col[2], a0, 0);
      }
      prev = cur;
    }
  }

  window.RaceFX = { Buf, puff, streak, ribbon, flame, tipGlow, blob, fireCol, sstep };
})();
