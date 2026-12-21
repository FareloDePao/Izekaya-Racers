/* IZAKAYA RACERS — efeitos visuais da corrida: sombra macia, fumaça, faíscas e chamas.
   Este arquivo só monta geometria num buffer dinâmico. Quem decide quando e onde cada efeito nasce é o race.js.
   Dois tipos de geometria:
   - malha comum (Buf): triângulos com alfa por vértice (sombras, faíscas em risco, fitas de fogo);
   - sprites macios (Spr): 4 vértices por partícula, e o disco com borda suave é calculado na placa de vídeo (gfx.js, drawSprites).
     Fumaça, poeira, rastro de brilho, corpo do fogo e clarão da ponta do cano usam sprites: a mesma aparência com ~25x menos vértices. */
(() => {
  const S = window.Gfx.STRIDE, SP = window.Gfx.SPR, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const sstep = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  // ---------- buffer de vértices de malha (cresce sozinho) ----------
  class Buf {
    constructor(nv = 12000) { this.d = new Float32Array(nv * S); this.n = 0; }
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

  // ---------- buffer de sprites macios ----------
  // add(): centro, raio no mundo, giro, semente (deixa o contorno levemente irregular), cor já iluminada e alfa do centro.
  const CK = [-1.1, -1.1, 1.1, -1.1, 1.1, 1.1, -1.1, 1.1];
  class Spr {
    constructor(nq = 3000) { this.d = new Float32Array(nq * 4 * SP); this.n = 0; }
    reset() { this.n = 0; }
    add(x, y, z, rad, rot, seed, r, g, b, a) {
      let d = this.d, o = this.n * 4 * SP;
      if (o + 4 * SP > d.length) { const nd = new Float32Array(d.length * 2); nd.set(d); this.d = d = nd; }
      for (let q = 0; q < 8; q += 2) {
        d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = CK[q]; d[o + 4] = CK[q + 1]; d[o + 5] = rad; d[o + 6] = rot; d[o + 7] = seed; d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = a;
        o += SP;
      }
      this.n++;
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
  const SH = [-1, -.62, 0, .62, 1], SA_ = [0, .86, 1, .86, 0], ROWS = new Float32Array(16 * 5 * 3);
  function ribbon(B, pts, wid, alp, cols, eye, em) {
    const n = pts.length; B.reserve((n - 1) * 24);
    for (let j = 0; j < n; j++) {
      const p = pts[j], q0 = pts[j > 0 ? j - 1 : 0], q1 = pts[j < n - 1 ? j + 1 : n - 1];
      const tx = q1[0] - q0[0], ty = q1[1] - q0[1], tz = q1[2] - q0[2], vx = p[0] - eye[0], vy = p[1] - eye[1], vz = p[2] - eye[2];
      let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx;
      const l = Math.hypot(sx, sy, sz) || 1; sx *= wid[j] / l; sy *= wid[j] / l; sz *= wid[j] / l;
      for (let h = 0; h < 5; h++) { const o = (j * 5 + h) * 3; ROWS[o] = p[0] + sx * SH[h]; ROWS[o + 1] = p[1] + sy * SH[h]; ROWS[o + 2] = p[2] + sz * SH[h]; }
    }
    for (let j = 0; j < n - 1; j++) {
      const c0 = cols[j], c1 = cols[j + 1], a0 = alp[j], a1 = alp[j + 1];
      for (let q = 0; q < 4; q++) {
        const o0 = (j * 5 + q) * 3, o1 = (j * 5 + q + 1) * 3, o2 = ((j + 1) * 5 + q + 1) * 3, o3 = ((j + 1) * 5 + q) * 3, aa = a0 * SA_[q], ab = a0 * SA_[q + 1], ac = a1 * SA_[q + 1], ad = a1 * SA_[q];
        B.v(ROWS[o0], ROWS[o0 + 1], ROWS[o0 + 2], c0[0], c0[1], c0[2], aa, em); B.v(ROWS[o1], ROWS[o1 + 1], ROWS[o1 + 2], c0[0], c0[1], c0[2], ab, em); B.v(ROWS[o2], ROWS[o2 + 1], ROWS[o2 + 2], c1[0], c1[1], c1[2], ac, em);
        B.v(ROWS[o0], ROWS[o0 + 1], ROWS[o0 + 2], c0[0], c0[1], c0[2], aa, em); B.v(ROWS[o2], ROWS[o2 + 1], ROWS[o2 + 2], c1[0], c1[1], c1[2], ac, em); B.v(ROWS[o3], ROWS[o3 + 1], ROWS[o3 + 2], c1[0], c1[1], c1[2], ad, em);
      }
    }
  }

  // ---------- fogo: paletas por nível do turbo ----------
  // Cada paleta vai do pavio quente (s = 0) até a ponta (s = 1). O nível do turbo escolhe a paleta:
  //  gold = faixa de turbo e largada perfeita (o fogo de sempre) · blue/orange/pink = turbo do drift, nas mesmas cores do medidor.
  const FIRE_S = [0, .22, .6, 1];
  const PALS = {
    gold:   [[1, .96, .66], [1, .74, .24], [1, .4, .36], [.9, .24, .8]],
    blue:   [[.88, .98, 1], [.36, .82, 1], [.18, .48, 1], [.46, .3, .95]],
    orange: [[1, .9, .52], [1, .56, .1], [1, .3, .07], [.78, .1, .14]],
    pink:   [[1, .93, .98], [1, .46, .9], [.95, .22, .8], [.6, .2, .92]]
  };
  const PAL_LV = [PALS.gold, PALS.blue, PALS.orange, PALS.pink];   // índice = nível do turbo (0 = sem nível)
  function fireCol(s, out, pal) {
    s = clamp(s, 0, 1); let i = 0; while (i < 2 && s > FIRE_S[i + 1]) i++;
    const t = (s - FIRE_S[i]) / (FIRE_S[i + 1] - FIRE_S[i]), a = pal[i], b = pal[i + 1];
    out[0] = lerp(a[0], b[0], t); out[1] = lerp(a[1], b[1], t); out[2] = lerp(a[2], b[2], t); return out;
  }

  // Chama de escapamento (mistura normal com cores cheias: a pista é clara e luz somada lavaria tudo para branco).
  // o = { x,y,z: ponta do cano; ax,ay,az: direção do jato (unitário, para trás); eye; R,U: eixos da câmera; pal: paleta atual;
  //   k: intensidade 0..1; pop: estouro de ignição 0..1; t: tempo; ph: fase própria do cano }
  const PS = [0, .14, .32, .55, .78, 1], W1 = [.1, .23, .29, .22, .12, 0], A1 = [.85, .92, .82, .58, .28, 0], W2 = [.06, .125, .14, .085, 0], A2 = [1, 1, .85, .45, 0];
  const COLS = Array.from({ length: 6 }, () => [0, 0, 0]), COLS2 = Array.from({ length: 5 }, () => [0, 0, 0]), WID = new Array(6), ALP = new Array(6), WID2 = new Array(5), ALP2 = new Array(5), TMP = [0, 0, 0];
  const BODY = [[.08, .3, .6], [.24, .38, .55], [.44, .36, .45], [.66, .3, .32], [.86, .2, .2]];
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
  // fitas em B (malha) e corpo macio em Sp (sprites)
  function flame(B, Sp, o) {
    const { k, pop, t, ph, eye, pal } = o, { pts, L, wk } = jet(o);
    // camada externa (cor do nível, do pavio claro à ponta) e núcleo quente, mais curto e fino
    for (let j = 0; j < 6; j++) { fireCol(PS[j], COLS[j], pal); WID[j] = W1[j] * wk; ALP[j] = A1[j] * k; }
    for (let j = 0; j < 5; j++) { fireCol(PS[j] * .42, COLS2[j], pal); WID2[j] = W2[j] * wk; ALP2[j] = A2[j] * k; }
    ribbon(B, pts, WID, ALP, COLS, eye, 1);
    ribbon(B, pts.slice(0, 5), WID2, ALP2, COLS2, eye, 1);
    // corpo macio: visto de trás, com o jato apontando para a câmera, a fita some e quem aparece é este brilho
    for (let j = 0; j < BODY.length; j++) {
      const s = BODY[j][0], rr = BODY[j][1] * (.8 + .3 * k) * (1 + .18 * pop) * (.92 + .08 * Math.sin(t * 37 + ph + j)), aa = Math.min(1, BODY[j][2] * k * (1 + .2 * pop));
      fireCol(s * 1.05, TMP, pal);
      Sp.add(o.x + o.ax * L * s, o.y + o.ay * L * s + s * s * .16, o.z + o.az * L * s, rr, 0, ph + j, TMP[0] * 1.25, TMP[1] * 1.25, TMP[2] * 1.25, aa);
    }
  }
  // clarão da ponta do cano (luz somada, bem pequeno): o único trecho aditivo. Sprites com perfil de brilho (glow).
  function tipGlow(Sp, o) {
    const { k, pop, ph, pal } = o, fl = 1 + .1 * Math.sin(o.t * 41 + ph), h = pal[0], m = pal[2];
    Sp.add(o.x + o.ax * .06, o.y + o.ay * .06, o.z + o.az * .06, .19 * (1 + .5 * pop) * fl, 0, 0, lerp(h[0], 1, .4) * 1.25, lerp(h[1], 1, .4) * 1.25, lerp(h[2], 1, .4) * 1.25, Math.min(1, .7 * k));
    Sp.add(o.x + o.ax * .1, o.y + o.ay * .1, o.z + o.az * .1, .42 * (1 + .3 * pop), 0, 0, m[0] * 1.25, m[1] * 1.25, m[2] * 1.25, .2 * k);
  }

  // ---------- sombra macia colada no chão ----------
  // Mancha de contorno "retângulo arredondado" (superelipse) que afina nas pontas, como a vista de cima de um carro.
  // Tem centro mais escuro e a borda some aos poucos (alfa 0 no último anel), sem corte seco.
  // o: cx,cz centro; fx,fz frente (unitário); A,B meia-extensão ao longo/através; n: quão quadrada (2 = elipse);
  //    tp: quanto afina nas pontas; t[]: raio relativo de cada anel (t[0] = 0 é o centro); al[]: alfa de cada anel;
  //    col; ground(x,z) → altura do chão; lift: folga acima do chão
  const OU = new Float32Array(64), OW = new Float32Array(64), RA = new Float32Array(64 * 3), RB = new Float32Array(64 * 3);
  function ringPts(o, k, segs, out) {
    const T = o.t[k], lx = o.fz, lz = -o.fx;
    for (let i = 0; i < segs; i++) {
      const u = T * OU[i], w = T * OW[i], x = o.cx + o.fx * u + lx * w, z = o.cz + o.fz * u + lz * w;
      out[i * 3] = x; out[i * 3 + 1] = o.ground(x, z) + o.lift; out[i * 3 + 2] = z;
    }
  }
  function blob(B, o) {
    const segs = o.segs || 20, AL = o.al, R = o.t.length, e = 2 / (o.n || 3), col = o.col, cr = col[0], cg = col[1], cb = col[2];
    for (let i = 0; i < segs; i++) {
      const c = Math.cos(i / segs * TAU), s = Math.sin(i / segs * TAU);
      const u = Math.sign(c) * Math.pow(Math.abs(c), e), w = Math.sign(s) * Math.pow(Math.abs(s), e) * (1 - (o.tp || 0) * sstep((Math.abs(u) - .5) / .5));
      OU[i] = u * o.A; OW[i] = w * o.B;
    }
    B.reserve(segs * 3 + (R - 2) * segs * 6);
    const cy = o.ground(o.cx, o.cz) + o.lift;
    let prev = RA, cur = RB; ringPts(o, 1, segs, prev);
    for (let i = 0; i < segs; i++) {
      const p = i * 3, n = ((i + 1) % segs) * 3;
      B.v(o.cx, cy, o.cz, cr, cg, cb, AL[0], 0); B.v(prev[p], prev[p + 1], prev[p + 2], cr, cg, cb, AL[1], 0); B.v(prev[n], prev[n + 1], prev[n + 2], cr, cg, cb, AL[1], 0);
    }
    for (let k = 2; k < R; k++) {
      ringPts(o, k, segs, cur); const a0 = AL[k - 1], a1 = AL[k];
      for (let i = 0; i < segs; i++) {
        const p = i * 3, n = ((i + 1) % segs) * 3;
        B.v(prev[p], prev[p + 1], prev[p + 2], cr, cg, cb, a0, 0); B.v(cur[p], cur[p + 1], cur[p + 2], cr, cg, cb, a1, 0); B.v(cur[n], cur[n + 1], cur[n + 2], cr, cg, cb, a1, 0);
        B.v(prev[p], prev[p + 1], prev[p + 2], cr, cg, cb, a0, 0); B.v(cur[n], cur[n + 1], cur[n + 2], cr, cg, cb, a1, 0); B.v(prev[n], prev[n + 1], prev[n + 2], cr, cg, cb, a0, 0);
      }
      const t = prev; prev = cur; cur = t;
    }
  }

  window.RaceFX = { Buf, Spr, streak, ribbon, flame, tipGlow, blob, fireCol, PALS, PAL_LV, sstep };
})();
