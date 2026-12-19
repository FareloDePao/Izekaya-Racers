/* IZAKAYA RACERS — as quatro pilotas, chibi low-poly (estilo Nintendo 64 com cabelo em mechas facetadas).
   Cabeça enorme com rosto liso e simples (só os traços dos olhos fechados), cabelo feito de várias lâminas sobrepostas
   com sombreamento chapado (facetas), boina/fone/presilhas, corpo pequeno, braços com cotovelo e mãos fechadas no volante.
   Cada piloto é uma malha de cabeça, uma de tronco e duas de braço (braço + antebraço com a mão). */
(() => {
  const { SM, ell, tube, rbox, fan, loft, add, sub, mul, nrm, mix, sh, cc, clamp, rotf, crs, circ } = window.M64;
  const D = Math.PI / 180;
  const SKIN = "#ffe4d6", EYE = "#150e1c", BLUSH = "#f4a9b0";

  // ---------- rosto ----------
  // cabeça: superelipsoide (redonda e levemente "quadrada", como os rostos do N64) + só os traços dos olhos
  const SK = { R: [.66, .6, .62], e1: .86, e2: .86 };
  const fz = (x, y) => { const a = Math.pow(Math.abs(y / SK.R[1]), 2 / SK.e1), rem = 1 - a; if (rem <= 0) return 0; const q = Math.pow(rem, SK.e1 / SK.e2) - Math.pow(Math.abs(x / SK.R[0]), 2 / SK.e2); return q <= 0 ? 0 : SK.R[2] * Math.pow(q, SK.e2 / 2); };
  function face(sm, o = {}) {
    const skin = o.skin || SKIN, ey = o.eyeY ?? -.12, ex = o.eyeX ?? .3, hl = o.eyeL ?? .16, tk = o.eyeR ?? .026;
    ell(sm, [0, 0, 0], SK.R, skin, { seg: 22, rings: 14, sq: [SK.e1, SK.e2], emis: .4 });
    for (const s of [-1, 1]) {                                                          // olhos fechados: traços horizontais
      const pts = [[s * (ex + hl), ey + .014], [s * (ex + hl * .35), ey - .004], [s * (ex - hl * .35), ey - .014], [s * (ex - hl), ey - .004]].map(([x, y]) => [x, y, fz(x, y) + .008]);
      tube(sm, pts, tk, EYE, { seg: 6, thin: .4, ref: [0, 0, 1], capS: .35, capE: .35 });
      if (o.blush) ell(sm, [s * .4, ey - .15, fz(s * .4, ey - .15) - .012], [.09, .05, .03], BLUSH, { seg: 9, rings: 5, rot: [0, s * .6, 0], emis: .1 });
    }
    if (o.smile) { const m = [[-.06, -.3], [0, -.322], [.06, -.3]].map(([x, y]) => [x, y, fz(x, y) + .008]); tube(sm, m, .012, "#c07884", { seg: 5, thin: .5, ref: [0, 0, 1], capS: .3, capE: .3 }); }
  }

  // ---------- calota de cabelo + lâminas (mechas) ----------
  // th: 0 = frente, + = lado +x (graus); ph: elevação (graus, 90 = topo)
  function capAt(cap, th, ph) {
    const [rx, ry, rz] = cap.r, c = cap.c, cp = Math.cos(ph), sp = Math.sin(ph), st = Math.sin(th), ct = Math.cos(th);
    return { p: [c[0] + rx * cp * st, c[1] + ry * sp, c[2] + rz * cp * ct], n: nrm([cp * st / rx, sp / ry, cp * ct / rz]), d: nrm([rx * sp * st, -ry * cp, rz * sp * ct]) };
  }
  // calota com borda inferior por meridiano: end(th) = elevação final (graus); col(p, ph) = cor
  function capMesh(sm, cap, end, col, o = {}) {
    const S = o.seg || 18, R = o.rings || 7, P = (i, j) => {
      const th = i / S * Math.PI * 2, e = end(th) * D, ph = (90 * D) + (e - 90 * D) * (j / R);
      return capAt(cap, th, ph).p;
    };
    for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) {
      const A = P(i, j), B = P(i + 1, j), C = P(i + 1, j + 1), Dd = P(i, j + 1), q = mul(add(add(A, B), add(C, Dd)), .25), cl = col(q, j / R);
      sm.tri(A, B, C, cl, o.emis ?? 0, cap.c); sm.tri(A, C, Dd, cl, o.emis ?? 0, cap.c);
    }
  }
  // uma mecha: lâmina achatada de 4 faces que afina até a ponta (as facetas ficam visíveis com o sombreamento chapado)
  function row(sm, cap, o) {
    const N = o.n, seed = o.seed || 0;
    for (let k = 0; k < N; k++) {
      const t = N === 1 ? .5 : k / (N - 1), th = (o.th0 + (o.th1 - o.th0) * t) * D, jit = Math.sin(k * 12.9898 + seed * 4.1);
      const ph = (o.ph + (o.phJ || 0) * jit) * D, L = o.len * (1 + (o.lenJ || 0) * Math.sin(k * 7.13 + seed)), w = o.w * (1 + (o.wJ || 0) * Math.sin(k * 3.7 + seed));
      const { p, n, d } = capAt(cap, th, ph), side = nrm(crs(d, n)), sw = (o.sway || 0) * Math.sin(k * 5.3 + seed * 2.1);
      const dir = nrm(add(add(add(d, mul(n, o.flare ?? .25)), mul(side, sw)), o.sweep ? mul(o.sweep, Math.cos(th * (o.sweepK ?? 1))) : [0, 0, 0]));
      const g = [0, -(o.droop ?? .2) * L, 0], bd = o.bend ?? .15, p0 = sub(p, mul(n, .07));
      const p1 = add(p0, add(mul(dir, L * .42), mul(n, bd * L * .12))), p2 = add(add(p0, add(mul(dir, L * .76), mul(n, bd * L * .34))), mul(g, .45)), p3 = add(add(p0, add(mul(dir, L), mul(n, bd * L * .62))), g);
      const cols = o.col, base = cols[k % cols.length], tp = o.tip ?? .12;
      tube(sm, [p0, p1, p2, p3], [w, w * .92, w * .6, w * tp], (i, kk) => (i === 2 ? sh(base, 1.12) : i === 0 ? sh(base, .86) : base), { seg: 4, thin: o.thin ?? .5, ref: n, capS: false, capE: .7, emis: o.emis ?? 0 });
    }
  }
  const rows = (sm, cap, list) => list.forEach((o, i) => { row(sm, cap, { seed: i + 1, ...o }); if (o.mirror) row(sm, cap, { seed: i + 9, ...o, th0: -o.th0, th1: -o.th1 }); });

  // ---------- boina: calota achatada com faixa ----------
  function beret(sm, o) {
    const N = o.seg || 14, [cx, cy, cz] = o.c, rx = o.rx, rz = o.rz, tilt = o.tilt || 0, tz = o.tz || 0, H = o.h, band = o.band, top = o.top, base = o.base, hi = o.hi, bandN = o.bandN || 1;
    const prof = o.prof || [[0, .8], [.1, .84], [.12, .9], [.3, 1.02], [.5, 1.02], [.68, .9], [.82, .66], [.92, .36], [.97, .14], [1, 0]];
    const rings = prof.map(([t, r]) => Array.from({ length: N }, (_, k) => { const a = k / N * Math.PI * 2; return [cx + Math.sin(a) * rx * r + tilt * t * H, cy + t * H, cz + Math.cos(a) * rz * r + tz * t * H]; }));
    loft(sm, rings, (i, j) => (i < bandN ? band : mix(cc(base), cc(hi), clamp((i - bandN) / 7, 0, 1) * (.8 + .2 * Math.sin(j * 2.3)))), { inside: [cx, cy + H * .35, cz], emis: -.05, capA: band, capB: hi });
    return rings;
  }

  // perfil de boina em cúpula: faixa (t < tb), abaulado até rMax e cúpula superelíptica (p controla o "quadrado" da cúpula)
  function domeProf(rb, rMax, tb = .2, t0 = .3, p = 2.4, n = 9) {
    const pr = [[0, rb], [tb * .5, rb + .01], [tb, rb + .03], [(tb + t0) / 2, (rb + rMax) / 2 + .01], [t0, rMax]];
    for (let k = 1; k <= n; k++) { const u = k / (n + 1) * .985, t = t0 + (1 - t0) * u; pr.push([t, rMax * Math.pow(1 - Math.pow(u, p), 1 / p)]); }
    pr.push([1, 0]);
    return pr;
  }
  // acessórios colados na calota: orientados pela normal da superfície
  const face3 = n => [-Math.asin(clamp(n[1], -1, 1)), Math.atan2(n[0], n[2])];
  function starAt(sm, cap, thD, phD, R, col, tilt = 0) {
    const { p, n } = capAt(cap, thD * D, phD * D), [rx, ry] = face3(n), T = rotf([rx, ry, tilt]), c = add(p, mul(n, .045)), pts = [], pi = [];
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, r = k % 2 ? R * .3 : R; pts.push(add(c, T([Math.cos(a) * r, Math.sin(a) * r, 0]))); pi.push(add(c, T([Math.cos(a) * r * .5, Math.sin(a) * r * .5, 0]))); }
    fan(sm, c, pts, col, -.4, add(c, mul(n, 1)));
    for (let k = 0; k < 8; k++) sm.tri(add(c, mul(n, -.03)), pts[(k + 1) % 8], pts[k], sh(col, .6), 0, add(c, mul(n, 1)));
    for (let k = 0; k < 8; k += 2) sm.tri(c, pi[(k + 1) % 8], pi[k], sh(col, .66), 0, add(c, mul(n, 1)));   // miolo escuro (estrela vazada)
  }
  function clipAt(sm, cap, thD, phD, s, col, tilt = .3, X = true, off = .05) {            // X (ou barra) de duas hastes
    const { p, n } = capAt(cap, thD * D, phD * D), [rx, ry] = face3(n), c = add(p, mul(n, off));
    for (const a of X ? [Math.PI / 4 + tilt, -Math.PI / 4 + tilt] : [tilt]) rbox(sm, c, [s, s * .27, .06], col, .02, { rot: [rx, ry, a], emis: -.3 });
  }
  const HAIRG = 1;   // grupo de suavização das mechas (chapado)
  const HATG = 2;    // chapéus: levemente facetados

  // ---------- cabeças ----------
  const HEAD = {
    lilly() {
      const sm = new SM(), cap = { c: [0, .12, -.1], r: [.9, .82, .86] }, H = "#ff93c0", Hd = "#e86aa4", Hl = "#ffbcd9", S = 36;
      face(sm, { smile: true });
      sm.grp = HAIRG;
      const jag = (th, a, k0) => { const k = th / (Math.PI * 2) * S; return a * Math.abs(((k + k0) % 2) - 1); };
      capMesh(sm, cap, th => { const a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th))) / D; return (a < 60 ? -2 : a < 100 ? -8 - (a - 60) * .4 : -24) - jag(th, a < 100 ? 8 : 12, 0); }, (q, t) => mix(cc(Hd), cc(H), clamp(.35 + t * .9, 0, 1)), { seg: S, rings: 7 });
      rows(sm, cap, [
        { th0: -62, th1: 62, n: 8, ph: 34, phJ: 5, len: .62, lenJ: .3, w: .27, flare: -.4, bend: .05, thin: .5, tip: .05, droop: .05, col: [H, Hl, H, Hd] },              // franja
        { th0: -52, th1: 52, n: 7, ph: 54, phJ: 4, len: .5, lenJ: .25, w: .28, flare: -.05, bend: .08, thin: .5, tip: .06, droop: .05, col: [Hl, H, Hd] },                 // franja de cima
        { th0: 72, th1: 86, n: 2, ph: -8, phJ: 4, len: .82, lenJ: .15, w: .25, flare: .2, bend: .05, thin: .5, tip: .05, droop: .2, col: [H, Hd], mirror: true },              // mechas junto ao rosto
        { th0: 92, th1: 112, n: 3, ph: 10, phJ: 8, len: .66, lenJ: .2, w: .3, flare: .95, bend: .05, thin: .5, tip: .06, droop: .1, col: [H, Hl, Hd], mirror: true },           // espetos para fora
        { th0: 112, th1: 248, n: 11, ph: 34, phJ: 5, len: .5, lenJ: .25, w: .34, flare: .55, bend: .1, thin: .55, tip: .06, droop: .12, col: [H, Hd, Hl] },
        { th0: 116, th1: 244, n: 10, ph: 4, phJ: 5, len: .52, lenJ: .25, w: .35, flare: .5, bend: .12, thin: .55, tip: .06, droop: .14, col: [Hd, H, Hl] },
        { th0: 124, th1: 236, n: 8, ph: -26, phJ: 4, len: .46, lenJ: .25, w: .33, flare: .3, bend: .14, thin: .55, tip: .06, droop: .16, col: [H, Hd] }
      ]);
      sm.grp = HATG;
      beret(sm, { c: [0, .34, -.1], rx: .98, rz: .94, h: .98, tilt: .03, band: "#2c232d", base: "#483a43", hi: "#65535f", seg: 16 });
      ell(sm, [.03, 1.33, -.1], [.07, .06, .07], "#2c232d", { seg: 7, rings: 4 });
      sm.grp = 0;
      rbox(sm, [-.46, .5, .82], [.28, .2, .07], "#d9d6e2", .03, { rot: [.1, -.5, 0], emis: -.8 }); rbox(sm, [-.47, .5, .86], [.15, .1, .05], "#2c232d", .02, { rot: [.1, -.5, 0] });   // fivela
      return sm;
    },
    sofi() {
      const sm = new SM(), cap = { c: [0, .12, -.1], r: [.9, .82, .86] }, H = "#563f66", Hd = "#433150", Hl = "#694d7c", BK = "#241c2d", S = 36;
      face(sm);
      sm.grp = HAIRG;
      const jag = (th, a) => a * Math.abs(((th / (Math.PI * 2) * S) % 2) - 1);
      capMesh(sm, cap, th => { const a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th))) / D; return (a < 62 ? -2 : a < 100 ? -10 - (a - 62) * .5 : -34) - jag(th, a < 100 ? 8 : 10); }, (q, t) => mix(cc(Hd), cc(H), clamp(.3 + t * .9, 0, 1)), { seg: S, rings: 7 });
      rows(sm, cap, [
        { th0: -60, th1: 60, n: 8, ph: 34, phJ: 4, len: .6, lenJ: .3, w: .27, flare: -.35, bend: .05, thin: .5, tip: .05, droop: .06, sweep: [.22, 0, 0], sweepK: 0, col: [H, Hl, H, Hd] },          // franja repicada
        { th0: -50, th1: 50, n: 6, ph: 52, phJ: 4, len: .5, lenJ: .25, w: .28, flare: -.05, bend: .08, thin: .5, tip: .06, droop: .05, col: [Hl, H, Hd] },
        { th0: 70, th1: 86, n: 3, ph: -6, phJ: 5, len: .92, lenJ: .12, w: .27, flare: .2, bend: .04, thin: .5, tip: .05, droop: .36, col: [H, Hd, Hl], mirror: true },                        // mechas dos lados (até o queixo/ombro)
        { th0: 108, th1: 252, n: 12, ph: 22, phJ: 5, len: .8, lenJ: .14, w: .36, flare: .32, bend: .06, thin: .55, tip: .05, droop: .3, col: [Hd, H, Hl] },                                // massa das costas
        { th0: 112, th1: 248, n: 10, ph: -14, phJ: 5, len: .82, lenJ: .14, w: .37, flare: .2, bend: .08, thin: .55, tip: .05, droop: .32, col: [H, Hd, Hl] },
        { th0: 120, th1: 240, n: 8, ph: -42, phJ: 4, len: .7, lenJ: .16, w: .36, flare: .12, bend: .1, thin: .55, tip: .05, droop: .34, col: [Hd, H] }
      ]);
      sm.grp = HATG;
      beret(sm, { c: [0, .3, -.1], rx: .98, rz: .94, h: .92, tilt: -.02, tz: -.1, band: "#241c2d", base: "#b8b2c8", hi: "#dad6e6", seg: 16, bandN: 3,
        prof: domeProf(.9, 1.06, .22, .32, 2.4, 9) });
      ell(sm, [-.02, 1.22, -.2], [.07, .06, .07], "#b8b2c8", { seg: 7, rings: 4 });
      sm.grp = 0;
      // laço preto (lado +x) com fitas
      for (const s of [-1, 1]) ell(sm, [.92, .6, -.08], [.13, .18, .07], BK, { seg: 9, rings: 5, rot: [0, 0, s * .75], emis: -.15 });
      ell(sm, [.92, .6, -.08], [.08, .08, .085], "#352b40", { seg: 7, rings: 4 });
      tube(sm, [[.9, .54, -.1], [1.04, .2, -.14], [1.1, -.14, -.1]], [.06, .08, .04], BK, { seg: 5, thin: .35, ref: [0, 0, 1] });
      tube(sm, [[.88, .54, -.1], [.9, .16, -.2], [.96, -.1, -.18]], [.06, .08, .04], BK, { seg: 5, thin: .35, ref: [0, 0, 1] });
      clipAt(sm, cap, 46, 6, .36, "#f4f0fb", .25, true, .17);                 // X branco sobre a franja (lado +x), abaixo da faixa da boina
      return sm;
    },
    yuki() {
      const sm = new SM(), cap = { c: [0, .12, -.1], r: [.9, .84, .88] }, H = "#473456", Hd = "#372943", Hl = "#573f69", LAV = "#bfaaf0", S = 36;
      face(sm, { skin: "#ffe0cd" });
      sm.grp = HAIRG;
      const jag = (th, a) => a * Math.abs(((th / (Math.PI * 2) * S) % 2) - 1);
      capMesh(sm, cap, th => { const a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th))) / D; return (a < 62 ? -2 : a < 100 ? -8 - (a - 62) * .4 : -22) - jag(th, a < 100 ? 8 : 11); }, (q, t) => mix(cc(Hd), cc(H), clamp(.35 + t * .9, 0, 1)), { seg: S, rings: 7 });
      rows(sm, cap, [
        { th0: -64, th1: 64, n: 9, ph: 34, phJ: 5, len: .6, lenJ: .32, w: .27, flare: -.4, bend: .05, thin: .5, tip: .05, droop: .05, sweep: [.26, 0, 0], sweepK: 0, col: [H, Hl, Hd, H] },
        { th0: -52, th1: 52, n: 7, ph: 54, phJ: 4, len: .5, lenJ: .25, w: .28, flare: -.05, bend: .08, thin: .5, tip: .06, droop: .05, col: [Hl, H, Hd] },
        { th0: 68, th1: 86, n: 3, ph: -8, phJ: 5, len: .78, lenJ: .18, w: .27, flare: .3, bend: .05, thin: .5, tip: .05, droop: .2, col: [Hd, H, Hl], mirror: true },
        { th0: 92, th1: 112, n: 3, ph: 8, phJ: 8, len: .66, lenJ: .2, w: .3, flare: .95, bend: .05, thin: .5, tip: .06, droop: .1, col: [H, Hl, Hd], mirror: true },
        { th0: 112, th1: 248, n: 11, ph: 34, phJ: 5, len: .5, lenJ: .25, w: .34, flare: .55, bend: .1, thin: .55, tip: .06, droop: .12, col: [H, Hd, Hl] },
        { th0: 116, th1: 244, n: 10, ph: 4, phJ: 5, len: .52, lenJ: .25, w: .35, flare: .5, bend: .12, thin: .55, tip: .06, droop: .14, col: [Hd, H, Hl] },
        { th0: 124, th1: 236, n: 8, ph: -26, phJ: 4, len: .46, lenJ: .25, w: .33, flare: .3, bend: .14, thin: .55, tip: .06, droop: .16, col: [H, Hd] }
      ]);
      sm.grp = 0;
      starAt(sm, cap, 58, 30, .4, LAV, .2);                                   // estrela de 4 pontas (lado +x)
      clipAt(sm, cap, -58, 34, .3, LAV, 0, false); clipAt(sm, cap, -54, 24, .3, LAV, 0, false);   // presilhas em "="
      return sm;
    },
    aeris() {
      const sm = new SM(), cap = { c: [0, .12, -.1], r: [.94, .86, .9] }, H = "#5ebcb3", Hd = "#49938c", Hl = "#73e5da", PU = "#3d2a70", PUd = "#281a4c", LAV = "#cfc2ff", S = 36;
      face(sm);
      sm.grp = HAIRG;
      const jag = (th, a) => a * Math.abs(((th / (Math.PI * 2) * S) % 2) - 1);
      capMesh(sm, cap, th => { const a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th))) / D; return (a < 62 ? -2 : a < 100 ? -12 - (a - 62) * .5 : -26) - jag(th, a < 100 ? 8 : 11); }, (q, t) => mix(cc(Hd), cc(H), clamp(.35 + t * .9, 0, 1)), { seg: S, rings: 7 });
      rows(sm, cap, [
        { th0: -64, th1: 64, n: 9, ph: 34, phJ: 5, len: .62, lenJ: .32, w: .27, flare: -.4, bend: .05, thin: .5, tip: .05, droop: .06, sweep: [-.3, 0, 0], sweepK: 0, col: [H, Hl, H, Hd] },
        { th0: -52, th1: 52, n: 7, ph: 54, phJ: 4, len: .5, lenJ: .25, w: .28, flare: -.05, bend: .08, thin: .5, tip: .06, droop: .05, col: [Hl, H, Hd] },
        { th0: 70, th1: 86, n: 3, ph: -8, phJ: 5, len: .86, lenJ: .14, w: .28, flare: .3, bend: .06, thin: .5, tip: .05, droop: .24, col: [H, Hd, Hl], mirror: true },
        { th0: 92, th1: 112, n: 3, ph: 8, phJ: 8, len: .7, lenJ: .2, w: .3, flare: .85, bend: .05, thin: .5, tip: .06, droop: .14, col: [H, Hl, Hd], mirror: true },
        { th0: 112, th1: 248, n: 11, ph: 32, phJ: 5, len: .62, lenJ: .25, w: .35, flare: .5, bend: .1, thin: .55, tip: .06, droop: .16, col: [H, Hd, Hl] },
        { th0: 116, th1: 244, n: 10, ph: 0, phJ: 5, len: .7, lenJ: .25, w: .36, flare: .42, bend: .12, thin: .55, tip: .06, droop: .2, col: [Hd, H, Hl] },
        { th0: 124, th1: 236, n: 8, ph: -28, phJ: 4, len: .62, lenJ: .25, w: .34, flare: .26, bend: .14, thin: .55, tip: .06, droop: .24, col: [H, Hd] }
      ]);
      sm.grp = 0;
      // fone de ouvido: arco por cima do cabelo + conchas grandes nas laterais com a letra "b"
      const arc = []; for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16; arc.push([Math.cos(a) * 1.0, -.02 + Math.sin(a) * 1.1, -.1]); }
      tube(sm, arc, .1, PU, { seg: 7, thin: .9, ref: [0, 0, 1], capS: .3, capE: .3, emis: -.1 });
      for (const s of [-1, 1]) {
        rbox(sm, [s * 1.0, -.04, -.08], [.32, .66, .58], PU, .12, { emis: -.1 });
        rbox(sm, [s * .86, -.04, -.08], [.12, .52, .48], PUd, .06);
        rbox(sm, [s * 1.165, -.02, -.08], [.04, .44, .36], LAV, .02, { emis: -.3 }); rbox(sm, [s * 1.185, -.02, -.08], [.04, .3, .22], PUd, .015);          // "b"
        rbox(sm, [s * 1.19, .08, -.08], [.04, .09, .22], LAV, .01, { emis: -.2 }); rbox(sm, [s * 1.19, -.12, -.08], [.04, .09, .22], LAV, .01, { emis: -.2 });
      }
      clipAt(sm, cap, 52, 26, .4, "#f1f6ff", .25);                            // X (lado +x)
      return sm;
    }
  };

  // ---------- corpo ----------
  const OUT = {
    lilly: { top: "#2a2330", trim: "#3a3140", sl1: "#2a2330", sl2: "#f2eef7", stripe: true, cuff: "#f2eef7", ring: .12 },
    sofi: { top: "#f1edf8", trim: "#2a2133", sl1: "#d8d3e2", sl2: "#f7f4fb", stripe: true, cuff: "#2a2133", ring: .11 },
    yuki: { top: "#402a68", trim: "#b9a8ee", sl1: "#402a68", sl2: "#402a68", cuff: "#b9a8ee", ring: .12 },
    aeris: { top: "#3d2a6c", trim: "#cbbcff", sl1: "#3d2a6c", sl2: "#3d2a6c", cuff: "#4c3a86", patch: "#cbbcff", ring: .12 }
  };
  function torso(id) {
    const o = OUT[id], sm = new SM();
    ell(sm, [0, 0, 0], [.46, .5, .34], (p) => (id === "lilly" ? (Math.floor((p[1] + 1) / .15) % 2 ? o.top : "#e8e3ee") : o.top), { seg: 14, rings: 9, emis: -.1 });
    ell(sm, [0, -.38, 0], [.5, .26, .38], sh(o.top, .86), { seg: 14, rings: 6 });
    for (const s of [-1, 1]) ell(sm, [s * .5, .26, 0], [.22, .22, .22], o.sl1, { seg: 10, rings: 7 });                      // ombros
    tube(sm, [[-.26, .5, .12], [0, .44, .24], [.26, .5, .12]], .09, o.trim, { seg: 6, thin: .8 });                          // gola
    ell(sm, [0, .48, -.02], [.34, .1, .28], o.trim, { seg: 10, rings: 4 });
    if (id === "sofi") { ell(sm, [0, .34, .3], [.11, .08, .06], "#2a2133", { seg: 8, rings: 5 }); for (const s of [-1, 1]) ell(sm, [s * .15, .32, .3], [.13, .09, .05], "#2a2133", { seg: 8, rings: 5, rot: [0, 0, s * .5] }); }
    if (id === "yuki") tube(sm, [[0, .46, .3], [0, -.3, .34]], .04, o.cuff, { seg: 5, thin: .5, ref: [0, 0, 1] });
    if (id === "aeris") { ell(sm, [0, .44, -.06], [.38, .2, .34], "#2c1d55", { seg: 10, rings: 5 }); tube(sm, [[0, .4, .3], [0, -.3, .34]], .04, "#a99be0", { seg: 5, thin: .5, ref: [0, 0, 1] }); }
    return sm;
  }
  // braço = manga (superior) + antebraço com mão; ambos pendem para -y a partir da articulação
  const LU = .4, LF = .4;
  function sleeve(sm, id, len, r0, r1, first) {
    const o = OUT[id], N = 6, pts = Array.from({ length: N + 1 }, (_, i) => [0, -len * i / N, 0]), rad = pts.map((_, i) => r0 + (r1 - r0) * i / N);
    tube(sm, pts, rad, (i, k) => (o.stripe ? (Math.floor((first ? i : i + N) * 1) % 2 ? o.sl2 : o.sl1) : o.sl1), { seg: 9, capS: false, capE: false, emis: -.1 });
  }
  function upper(id) {
    const o = OUT[id], sm = new SM();
    sleeve(sm, id, LU, .2, .185, true);
    ell(sm, [0, 0, 0], [.2, .2, .2], o.sl1, { seg: 10, rings: 7 });                                                   // ombro
    ell(sm, [0, -LU, 0], [.185, .185, .185], o.sl1, { seg: 10, rings: 7 });                                          // cotovelo
    if (o.patch) tube(sm, [[0, -.16, 0], [0, -.24, 0]], [.205, .205], o.patch, { seg: 9, capS: false, capE: false });
    return sm;
  }
  function fore(id) {
    const o = OUT[id], sm = new SM(), wr = LF - .14;
    sleeve(sm, id, wr, .185, .165, false);
    tube(sm, [[0, -wr + .05, 0], [0, -wr - .03, 0]], [.172, .172], o.cuff, { seg: 9, capS: false, capE: false });      // punho
    // mão fechada: palma + dedos enrolados + polegar
    ell(sm, [0, -LF + .02, .01], [.115, .105, .115], SKIN, { seg: 10, rings: 7, emis: .35 });
    ell(sm, [0, -LF - .03, .08], [.105, .07, .055], sh(SKIN, .95), { seg: 8, rings: 5, emis: .3 });
    ell(sm, [.065, -LF + .04, .09], [.045, .04, .07], SKIN, { seg: 7, rings: 5, rot: [.3, 0, 0], emis: .35 });
    return sm;
  }
  const post = (p, n, c) => { const k = .88 + .12 * clamp((p[1] + .9) / 1.7, 0, 1); return [c[0] * k, c[1] * k, c[2] * k]; };
  window.Models.CHAR_LP = {};
  for (const id of ["lilly", "sofi", "yuki", "aeris"]) window.Models.CHAR_LP[id] = gl => ({
    head: HEAD[id]().mesh(gl, 48, 1, post, { [HAIRG]: 10, [HATG]: 26 }), torso: torso(id).mesh(gl, 50), upper: upper(id).mesh(gl, 50), fore: fore(id).mesh(gl, 50), Lu: LU, Lf: LF
  });
})();
