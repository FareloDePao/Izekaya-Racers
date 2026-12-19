/* IZAKAYA RACERS — construção visual das três pistas: terreno, asfalto, cercas, cenário e céu. */
(() => {
  const { Builder, hex, shade } = window.Gfx;
  const TAU = Math.PI * 2;
  const rngf = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const sstep = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const hash2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vnoise = (x, z) => { const ix = Math.floor(x), iz = Math.floor(z), fx = sstep(x - ix), fz = sstep(z - iz);
    const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; };
  const fbm = (x, z) => vnoise(x, z) * .55 + vnoise(x * 2.1, z * 2.1) * .3 + vnoise(x * 4.3, z * 4.3) * .15;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const H = hex;

  // ---------- paletas e identidade de cada mapa ----------
  const THEMES = {
    toquio: {
      name: "CIDADE DE TÓQUIO", night: true,
      env: { sun: [.3, .75, -.4], sunC: [.55, .42, .8], sky: [.62, .5, .92], gnd: [.34, .24, .52], fog: H("#4a2380"), fogR: [160, 950] },
      sky: { top: H("#12062e"), mid: H("#4a1a8c"), hor: H("#ff58b8"), below: H("#3a1a70") },
      mount: ["#3a1e6e", "#5a2a92"], road: "#35304a", roadB: "#3d3754", shoulder: "#5a4e78", ground: "#2c1c4c",
      rail: "#c6bfe6", railGlow: "#6af0ff", rate: 1
    },
    vilarejo: {
      name: "VILAREJO RURAL", night: false,
      env: { sun: [-.5, .35, .6], sunC: [1.0, .62, .5], sky: [.72, .56, .86], gnd: [.38, .3, .46], fog: H("#d878b8"), fogR: [200, 1000] },
      sky: { top: H("#4a2a98"), mid: H("#b85ac0"), hor: H("#ffa07a"), below: H("#c868a8") },
      mount: ["#5a3a98", "#7a4aa8"], road: "#6e5a64", roadB: "#76616b", shoulder: "#8a6a58", ground: "#3f7a52",
      rail: "#8a5636", railGlow: "#ffb066", rate: 1
    },
    campos: {
      name: "CAMPOS DE ARROZ", night: false,
      env: { sun: [.3, .85, .35], sunC: [1.0, .88, .8], sky: [.78, .8, 1.0], gnd: [.46, .46, .5], fog: H("#f2b4e0"), fogR: [260, 1150] },
      sky: { top: H("#5a8ee0"), mid: H("#a8b8f0"), hor: H("#ffcce8"), below: H("#f0b4dc") },
      mount: ["#9a74c4", "#c08ad0"], road: "#7c7480", roadB: "#857c8a", shoulder: "#a58a6a", ground: "#6fb85a",
      rail: "#c49a5e", railGlow: "#ffffff", rate: 1
    }
  };

  const PINKS = ["#ff9fd0", "#ffb8e0", "#ff86c4", "#ffc9e8"];

  function build(gfx, key, report = () => {}) {
    const gl = gfx.gl, TL = window.TrackLayout, T = TL.prepare(key), th = THEMES[key], rnd = rngf(key.length * 9973 + 17);
    const { N, step, hw, X, Y, Z, TX, TZ, TH, K } = T;
    T.theme = th; T.name = th.name; T.env = th.env;
    const tmp = {}, q = {};
    const FENCE = hw + 13, SHOULDER = hw + 6;

    // ---------- relevo ----------
    const baseH = (x, z) => {
      if (key === "toquio") return (fbm(x / 400, z / 400) - .5) * 6;
      if (key === "vilarejo") return (fbm(x / 260, z / 260) - .5) * 26 + 2;
      return (fbm(x / 340, z / 340) - .5) * 20 + Math.sin(x / 180) * 3;
    };
    T.groundY = (x, z, hint = -1) => {
      T.nearest(x, z, q, hint); const d = Math.abs(q.d);
      if (d <= SHOULDER) return q.y;
      return baseH(x, z) + (q.y - baseH(x, z)) * (1 - sstep((d - SHOULDER) / 80));
    };
    const terrainH = (x, z) => {
      T.nearest(x, z, q); const d = Math.abs(q.d);
      if (d <= SHOULDER) return q.y - (d < hw + 3 ? .6 : .6 * (1 - (d - hw - 3) / 3));
      return baseH(x, z) + (q.y - baseH(x, z)) * (1 - sstep((d - SHOULDER) / 80));
    };

    // ---------- chunks ----------
    const CH = 260, chunks = new Map();
    const B = (x, z) => { const k = Math.floor(x / CH) + "," + Math.floor(z / CH); let c = chunks.get(k); if (!c) { c = { b: new Builder(), cx: (Math.floor(x / CH) + .5) * CH, cz: (Math.floor(z / CH) + .5) * CH }; chunks.set(k, c); } return c.b; };
    const up = (b, fn) => { b.up = true; fn(); b.up = false; };
    const offsetPt = (i, lat, y = 0) => [X[i] - TZ[i] * lat, Y[i] + y, Z[i] + TX[i] * lat];
    const wi = i => (i + N) % N;

    // ---------- distância mínima à pista (para o cenário) ----------
    const farFromTrack = (x, z, m) => { T.nearest(x, z, q); return q.dist > m; };

    // ---------- TERRENO ----------
    const PAD = 520, CS = 20;
    const x0 = Math.floor((T.bounds.minX - PAD) / CS) * CS, z0 = Math.floor((T.bounds.minZ - PAD) / CS) * CS;
    const nx = Math.ceil((T.bounds.maxX + PAD - x0) / CS), nz = Math.ceil((T.bounds.maxZ + PAD - z0) / CS);
    const hts = new Float32Array((nx + 1) * (nz + 1)), dists = new Float32Array((nx + 1) * (nz + 1));
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * CS, z = z0 + j * CS; hts[j * (nx + 1) + i] = terrainH(x, z); dists[j * (nx + 1) + i] = q.dist;
    }
    report(.25);
    const gc = hex(th.ground);
    const tcol = (x, z, h, d) => {
      const n = fbm(x / 60, z / 60);
      if (d < hw + 16) { const c = hex(th.shoulder); return shade(c, .86 + n * .3); }
      if (key === "toquio") {
        const bx = Math.floor(x / 160), bz = Math.floor(z / 160), lx = ((x % 160) + 160) % 160, lz = ((z % 160) + 160) % 160;
        if (lx < 14 || lz < 14) return shade(hex("#241640"), .9 + n * .3); // ruas laterais
        const v = hash2(bx, bz); return shade(mix(hex("#3b2a66"), hex("#52387e"), v), .9 + n * .25);
      }
      if (key === "vilarejo") { const g = mix(hex("#3b7552"), hex("#6aa05a"), fbm(x / 140 + 9, z / 140)); return shade(g, .85 + n * .3); }
      // campos: terraços de arroz em faixas seguindo curvas de nível + espelhos d'água
      const t = Math.floor(h / 3.2), cell = hash2(Math.floor(x / 70) + t * 7, Math.floor(z / 70) - t * 3);
      let c = cell < .18 ? hex("#ff9ccf") : cell < .55 ? hex("#74c25c") : cell < .8 ? hex("#9bd668") : hex("#5eaa58");
      if (h > 9) c = mix(c, hex("#b79d78"), .4); return shade(c, .88 + n * .24);
    };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const xa = x0 + i * CS, za = z0 + j * CS, ia = j * (nx + 1) + i, ib = ia + 1, ic = ia + nx + 2, id = ia + nx + 1;
      const hA = hts[ia], hB = hts[ib], hC = hts[ic], hD = hts[id];
      const b = B(xa + CS / 2, za + CS / 2); b.up = true;
      const dd = Math.min(dists[ia], dists[ib], dists[ic], dists[id]), c = tcol(xa + CS / 2, za + CS / 2, (hA + hC) / 2, dd);
      const A = [xa, hA, za], Bp = [xa + CS, hB, za], C = [xa + CS, hC, za + CS], D = [xa, hD, za + CS];
      if (((i + j) & 1) === 0) { b.tri(A, D, C, c); b.tri(A, C, Bp, shade(c, 1.05)); } else { b.tri(A, D, Bp, c); b.tri(Bp, D, C, shade(c, 1.05)); }
      b.up = false;
    }
    report(.45);

    // ---------- ASFALTO ----------
    const roadC = hex(th.road), roadC2 = hex(th.roadB), lineC = "#f4efff";
    for (let i = 0; i < N; i++) {
      const e = wi(i + 1), b = B(X[i], Z[i]); b.up = true;
      const L0 = offsetPt(i, -hw, .03), R0 = offsetPt(i, hw, .03), L1 = offsetPt(e, -hw, .03), R1 = offsetPt(e, hw, .03);
      b.quad(L0, R0, R1, L1, Math.floor(i / 3) % 2 ? roadC : roadC2);
      const line = (lat, w, color, emis = 0, dy = .06) => b.quad(offsetPt(i, lat - w, dy), offsetPt(i, lat + w, dy), offsetPt(e, lat + w, dy), offsetPt(e, lat - w, dy), color, emis);
      line(-hw + 1.2, .35, lineC); line(hw - 1.2, .35, lineC);
      if (Math.floor(i / 4) % 2 === 0) { line(-hw / 2, .18, "#e8dcff"); line(hw / 2, .18, "#e8dcff"); }
      // zebrado (curbs) nas curvas fechadas
      if (Math.abs(K[i]) > 1 / 190) {
        const inner = K[i] > 0 ? -1 : 1, col = Math.floor(i / 2) % 2 ? "#ff4b6a" : "#f7f2ff";
        const a = offsetPt(i, inner * (hw), .08), a2 = offsetPt(i, inner * (hw + 1.8), .08), c = offsetPt(e, inner * (hw), .08), c2 = offsetPt(e, inner * (hw + 1.8), .08);
        b.quad(a, a2, c2, c, col);
      }
      b.up = false;
    }
    // faixa de largada quadriculada (sample 0..1)
    { const b = B(X[0], Z[0]); b.up = true;
      for (let k = 0; k < 16; k++) for (let r = 0; r < 2; r++) {
        const l0 = -hw + k * (2 * hw / 16), l1 = l0 + 2 * hw / 16, i0 = r === 0 ? wi(-1) : 0, i1 = r === 0 ? 0 : 1;
        b.quad(offsetPt(i0, l0, .1), offsetPt(i0, l1, .1), offsetPt(i1, l1, .1), offsetPt(i1, l0, .1), (k + r) % 2 ? "#f7f2ff" : "#141018");
      }
      b.up = false;
    }
    report(.6);

    // ---------- CERCAS laterais (limite da pista) ----------
    const railC = hex(th.rail);
    for (let i = 0; i < N; i++) for (const sd of [-1, 1]) {
      const e = wi(i + 1), b = B(X[i], Z[i]), o = sd * FENCE;
      const p0 = offsetPt(i, o), p1 = offsetPt(e, o);
      const away = offsetPt(i, o + sd * 8, 0); b.ctr = away; // faces voltadas para a pista
      const bot0 = [p0[0], p0[1] + .35, p0[2]], bot1 = [p1[0], p1[1] + .35, p1[2]], top0 = [p0[0], p0[1] + 1.15, p0[2]], top1 = [p1[0], p1[1] + 1.15, p1[2]];
      b.quad(bot0, bot1, top1, top0, shade(railC, .95 + (Math.floor(i / 2) % 2) * .08), key === "toquio" ? .08 : 0);
      b.ctr = null;
      b.up = true; { const w = [sd * .0, 0, 0]; b.quad([top0[0] - TZ[i] * 0, top0[1], top0[2]], [top1[0], top1[1], top1[2]], [top1[0] + TZ[e] * sd * .5, top1[1], top1[2] - TX[e] * sd * .5], [top0[0] + TZ[i] * sd * .5, top0[1], top0[2] - TX[i] * sd * .5], railC); } b.up = false;
      if (th.railGlow && key === "toquio") { b.ctr = away; b.quad([top0[0], top0[1] - .05, top0[2]], [top1[0], top1[1] - .05, top1[2]], [top1[0], top1[1] + .22, top1[2]], [top0[0], top0[1] + .22, top0[2]], Math.floor(i / 6) % 2 ? "#6af0ff" : "#ff6ac8", .9); b.ctr = null; }
      if (i % 3 === 0) b.box(p0[0], p0[1] + .7, p0[2], .5, 1.5, .5, shade(railC, .7), { ry: TH[i] });
    }
    report(.7);

    // ---------- helpers de cenário ----------
    const sakura = (b, x, z, s = 1, seed = 0) => {
      const y = T.groundY(x, z), r = rnd; const h = (6 + r() * 4) * s;
      b.cyl(x, y, z, .9 * s, .55 * s, h, 5, "#5a3a3a");
      for (let k = 0; k < 4; k++) { const a = r() * TAU, d = r() * 3.5 * s; b.blob(x + Math.cos(a) * d, y + h + r() * 3 * s, z + Math.sin(a) * d, (4.5 + r() * 2) * s, (3.4 + r()) * s, (4.5 + r() * 2) * s, PINKS[(r() * 4) | 0], { seg: 6, rings: 3, jitter: .15, seed: seed + k }); }
    };
    const pine = (b, x, z, s = 1) => { const y = T.groundY(x, z), h = (9 + rnd() * 6) * s; b.cyl(x, y, z, .6 * s, .5 * s, 3 * s, 5, "#4a3028");
      for (let k = 0; k < 3; k++) b.cyl(x, y + 2.5 * s + k * h * .25, z, (4.2 - k * 1.1) * s, 0, h * .42, 6, k % 2 ? "#2f6a4a" : "#3a7a54"); };
    const lantern = (b, x, z, emis = .95) => { const y = T.groundY(x, z); b.cyl(x, y, z, .25, .2, 4.2, 5, "#2d2040"); b.box(x, y + 4.7, z, 1.1, 1.3, 1.1, "#ff9a63", { emis }); b.box(x, y + 5.5, z, 1.5, .25, 1.5, "#3a2850"); };
    const lamp = (b, x, z, ry, col = "#ffe9c0") => { const y = T.groundY(x, z); b.cyl(x, y, z, .22, .16, 9, 5, "#3b3058"); b.box(x + Math.sin(ry) * 1.4, y + 9.1, z + Math.cos(ry) * 1.4, .8, .35, 2.6, col, { emis: 1, ry }); };
    const torii = (b, i, wide = hw + 6, h = 15) => {
      const ry = TH[i], c = [X[i], Y[i], Z[i]], fx = Math.sin(ry), fz = Math.cos(ry), rx = -fz, rz = fx;
      for (const sd of [-1, 1]) b.cyl(c[0] + rx * wide * sd, c[1] - .6, c[2] + rz * wide * sd, 1.25, 1.05, h, 8, "#d4303f");
      b.box(c[0], c[1] + h - 2.6, c[2], wide * 2 + 3, 1.0, 1.0, "#c42838", { ry }); // nuki
      b.box(c[0], c[1] + h + .6, c[2], wide * 2 + 8, 1.6, 2.2, "#16101e", { ry }); b.box(c[0], c[1] + h + 1.8, c[2], wide * 2 + 5, .5, 2.6, "#d4303f", { ry });
      b.box(c[0], c[1] + h - 4, c[2], 2.2, 3.2, .6, "#e8c060", { ry, emis: .4 });
    };

    // ---------- CENÁRIO (por mapa) ----------
    const SPACING = key === "toquio" ? 36 : 44;
    const sideItems = [];
    for (let i = 0; i < N; i += Math.round(SPACING / step)) for (const sd of [-1, 1]) sideItems.push([i, sd]);
    const place = (i, sd, minOff, maxOff) => { const off = sd * (FENCE + minOff + rnd() * (maxOff - minOff)); const p = offsetPt(i, off); return { x: p[0], z: p[2], ry: TH[i], off }; };

    // pontos de referência: acha o ponto interno mais longe da pista
    let landmark = { x: 0, z: 0, d: 0 };
    for (let gx = T.bounds.minX; gx <= T.bounds.maxX; gx += 60) for (let gz = T.bounds.minZ; gz <= T.bounds.maxZ; gz += 60) { T.nearest(gx, gz, q); if (q.dist > landmark.d) landmark = { x: gx, z: gz, d: q.dist }; }
    T.landmark = landmark;

    if (key === "toquio") {
      // arranha-céus alinhados à pista, janelas emissivas, letreiros neon
      const NEON = ["#ff4fc3", "#4fe8ff", "#ffd84f", "#a46bff", "#ff6a6a"], WIN = ["#ffe7a8", "#ffc6f0", "#a8f0ff", "#ffd9a0"];
      for (const [i, sd] of sideItems) {
        const p = place(i, sd, 8, 38), w = 22 + rnd() * 26, d = 22 + rnd() * 26, h = 30 + rnd() * rnd() * 190;
        if (!farFromTrack(p.x, p.z, FENCE + 6 + Math.max(w, d) * .55)) continue;
        const b = B(p.x, p.z), y = T.groundY(p.x, p.z) - 2, ry = p.ry, c = Math.cos(ry), s = Math.sin(ry);
        const base = ["#2a2046", "#352858", "#2e2250", "#3c2d62"][(rnd() * 4) | 0];
        b.box(p.x, y + h / 2, p.z, w, h + 2, d, base, { ry, noBottom: true });
        b.box(p.x, y + h + 2.6, p.z, w * .7, 3, d * .7, shade(hex(base), 1.2), { ry });
        if (rnd() < .5) b.box(p.x, y + h + 8, p.z, .6, 10, .6, "#ff4a6a", { ry, emis: .9 });
        const P = (lx, yy, lz) => [p.x + lx * c + lz * s, yy, p.z - lx * s + lz * c];
        const rows = Math.min(14, Math.floor(h / 9)), wc = WIN[(rnd() * 4) | 0];
        // janelas emissivas nas quatro faces (painéis finos orientados para fora)
        for (const face of [0, 1, 2, 3]) {
          const along = face < 2 ? w : d, depth = face < 2 ? d : w, cols = Math.max(1, Math.floor(along / 6)), sgn = face % 2 ? -1 : 1;
          for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
            if (rnd() < .42) continue;
            const u0 = -along / 2 + 2 + k * (along - 4) / cols, u1 = u0 + (along - 4) / cols - 1.2, yy = y + 6 + r * 9, o = sgn * (depth / 2 + .1);
            const A = face < 2 ? P(u0, yy, o) : P(o, yy, u0), Bq = face < 2 ? P(u1, yy, o) : P(o, yy, u1);
            b.ctr = [p.x, yy, p.z];
            b.quad(A, Bq, [Bq[0], yy + 3.2, Bq[2]], [A[0], yy + 3.2, A[2]], wc, .95);
            b.ctr = null;
          }
        }
        if (rnd() < .45 && h > 50) { const nc = NEON[(rnd() * 5) | 0], face = (rnd() < .5 ? 1 : -1); b.box(p.x + s * face * (d / 2 + .6), y + 14 + rnd() * 25, p.z + c * face * (d / 2 + .6), 1.2, 12 + rnd() * 10, 4, nc, { ry, emis: 1 }); }
      }
      for (let i = 0; i < N; i += Math.round(70 / step)) for (const sd of [-1, 1]) { const o = sd * (FENCE + 3), p = offsetPt(i, o); lamp(B(p[0], p[2]), p[0], p[2], TH[i] + (sd > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.PI, "#ffd2f0"); }
      for (let i = 400 / step; i < N; i += Math.round(900 / step)) torii(B(X[wi(Math.floor(i))], Z[wi(Math.floor(i))]), wi(Math.floor(i)));
      // Torre de Tóquio
      { const b = B(landmark.x, landmark.z), y = T.groundY(landmark.x, landmark.z) - 3, lx = landmark.x, lz = landmark.z;
        const seg = (y0, h, r0, r1, c) => b.cyl(lx, y + y0, lz, r0, r1, h, 4, c, { rot: Math.PI / 4, emis: .35 });
        seg(0, 70, 46, 28, "#ff5a3c"); seg(70, 60, 28, 16, "#f6f0ff"); seg(130, 40, 16, 12, "#ff5a3c");
        b.box(lx, y + 175, lz, 38, 10, 38, "#ff6a46", { emis: .5 }); b.box(lx, y + 186, lz, 24, 5, 24, "#f6f0ff", { emis: .6 });
        seg(190, 70, 9, 3.5, "#ff5a3c"); seg(260, 40, 3.5, .5, "#f6f0ff"); b.box(lx, y + 304, lz, 1.2, 1.2, 1.2, "#ff2a4a", { emis: 1 });
      }
      for (const [i, sd] of sideItems) if (rnd() < .22) { const p = place(i, sd, 3, 7); if (farFromTrack(p.x, p.z, FENCE + 1.5)) sakura(B(p.x, p.z), p.x, p.z, .8); }
    } else if (key === "vilarejo") {
      const WALL = ["#8c6a58", "#a07a62", "#7a5a52"], ROOF = ["#3a3560", "#2f2a52", "#4a3a68"];
      for (const [i, sd] of sideItems) {
        const p = place(i, sd, 6, 40), t = rnd();
        if (t < .42) { // casa de madeira com telhado
          const w = 11 + rnd() * 8, d = 9 + rnd() * 6, hgt = 5 + rnd() * 2;
          if (!farFromTrack(p.x, p.z, FENCE + 4 + w * .7)) continue;
          const b = B(p.x, p.z), y = T.groundY(p.x, p.z) - .5, ry = p.ry + (sd > 0 ? Math.PI : 0);
          b.box(p.x, y + hgt / 2, p.z, w, hgt, d, WALL[(rnd() * 3) | 0], { ry, noBottom: true });
          const c = Math.cos(ry), s = Math.sin(ry);
          b.cyl(p.x, y + hgt, p.z, Math.max(w, d) * .78, 0, 5.2, 4, ROOF[(rnd() * 3) | 0], { rot: Math.PI / 4 + ry });
          b.ctr = [p.x, y + 3, p.z];
          const P = (lx, yy, lz) => [p.x + lx * c + lz * s, yy, p.z - lx * s + lz * c];
          for (const k of [-1, 1]) b.quad(P(k * w * .2 - 1, y + 2, d / 2 + .08), P(k * w * .2 + 1, y + 2, d / 2 + .08), P(k * w * .2 + 1, y + 4, d / 2 + .08), P(k * w * .2 - 1, y + 4, d / 2 + .08), "#ffcf7a", .95);
          b.ctr = null;
          b.box(p.x + s * (d / 2 + 1.2), y + .6, p.z + c * (d / 2 + 1.2), w * .9, .4, 1.8, "#6a4a3a", { ry }); // varanda
        } else if (t < .66) { if (farFromTrack(p.x, p.z, FENCE + 3)) pine(B(p.x, p.z), p.x, p.z, .9 + rnd() * .5); }
        else if (t < .82) { if (farFromTrack(p.x, p.z, FENCE + 2)) sakura(B(p.x, p.z), p.x, p.z, .9 + rnd() * .5); }
        else if (farFromTrack(p.x, p.z, FENCE + 2)) { const y = T.groundY(p.x, p.z); B(p.x, p.z).cyl(p.x, y, p.z, 2.2, 1.4, 3.6, 7, "#d9b45a"); }
      }
      for (let i = 0; i < N; i += Math.round(34 / step)) for (const sd of [-1, 1]) { const p = offsetPt(i, sd * (FENCE + 2)); lantern(B(p[0], p[2]), p[0], p[2]); }
      for (let i = 250 / step; i < N; i += Math.round(520 / step)) torii(B(X[wi(Math.floor(i))], Z[wi(Math.floor(i))]), wi(Math.floor(i)), hw + 6, 16);
      // pagode
      { const b = B(landmark.x, landmark.z), lx = landmark.x, lz = landmark.z, y = T.groundY(lx, lz) - 1;
        b.cyl(lx, y, lz, 30, 24, 6, 8, "#5a4a70");
        for (let k = 0; k < 5; k++) { const s = 1 - k * .14; b.cyl(lx, y + 6 + k * 18, lz, 17 * s, 15 * s, 11, 4, "#8c3a48", { rot: Math.PI / 4 }); b.cyl(lx, y + 17 + k * 18, lz, 29 * s, 8 * s, 6, 4, "#2f2a52", { rot: Math.PI / 4 }); b.box(lx, y + 12 + k * 18, lz, 7 * s, 4, 17.5 * s, "#ffcf7a", { emis: .9 }); }
        b.cyl(lx, y + 96, lz, .8, 0, 22, 5, "#ffd86a", { emis: .6 });
      }
    } else { // campos
      for (const [i, sd] of sideItems) {
        const p = place(i, sd, 5, 60), t = rnd();
        if (t < .3) { if (farFromTrack(p.x, p.z, FENCE + 3)) sakura(B(p.x, p.z), p.x, p.z, 1 + rnd() * .8); }
        else if (t < .5) { if (farFromTrack(p.x, p.z, FENCE + 2)) { const b = B(p.x, p.z), y = T.groundY(p.x, p.z); for (let k = 0; k < 4; k++) { const dx = (rnd() - .5) * 6, dz = (rnd() - .5) * 6, h = 10 + rnd() * 8; b.cyl(p.x + dx, y, p.z + dz, .35, .25, h, 5, "#7fb36a"); b.cyl(p.x + dx, y + h * .8, p.z + dz, .6, .1, 2, 5, "#9fd07a"); } } }
        else if (t < .62) { const w = 8 + rnd() * 3; if (farFromTrack(p.x, p.z, FENCE + 4 + w)) { const b = B(p.x, p.z), y = T.groundY(p.x, p.z) - .4, ry = p.ry; b.box(p.x, y + 2.5, p.z, w, 5, w * .8, "#c9a27a", { ry, noBottom: true }); b.cyl(p.x, y + 5, p.z, w * .85, 0, 4.2, 4, "#8a4a5a", { rot: Math.PI / 4 + ry }); b.box(p.x + Math.sin(ry) * (w * .4 + .1), y + 2.6, p.z + Math.cos(ry) * (w * .4 + .1), 2, 2, .3, "#ffcf7a", { ry, emis: .9 }); } }
        else if (t < .72 && farFromTrack(p.x, p.z, FENCE + 2)) { const y = T.groundY(p.x, p.z), b = B(p.x, p.z); b.cyl(p.x, y, p.z, .12, .12, 5, 4, "#6a4a3a"); b.box(p.x, y + 4.4, p.z, 3, .2, .2, "#6a4a3a"); b.box(p.x, y + 3.2, p.z, 1.2, 2, .8, "#d8a45a"); b.blob(p.x, y + 5.7, p.z, .9, .9, .9, "#e8c878", { seg: 5, rings: 3 }); }
        else if (farFromTrack(p.x, p.z, FENCE + 2)) pine(B(p.x, p.z), p.x, p.z, .9);
      }
      for (let i = 0; i < N; i += Math.round(60 / step)) for (const sd of [-1, 1]) { const p = offsetPt(i, sd * (FENCE + 2)); if (rnd() < .5) lantern(B(p[0], p[2]), p[0], p[2], .8); }
      for (let i = 300 / step; i < N; i += Math.round(1000 / step)) torii(B(X[wi(Math.floor(i))], Z[wi(Math.floor(i))]), wi(Math.floor(i)), hw + 6, 17);
      // grande cerejeira no centro + moinho
      { const b = B(landmark.x, landmark.z), lx = landmark.x, lz = landmark.z, y = T.groundY(lx, lz);
        b.cyl(lx, y - 2, lz, 7, 3.5, 40, 6, "#5a3a3a");
        for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; b.blob(lx + Math.cos(a) * 20, y + 40 + (k % 3) * 6, lz + Math.sin(a) * 20, 22, 14, 22, PINKS[k % 4], { seg: 7, rings: 4, jitter: .15, seed: k }); }
        b.blob(lx, y + 60, lz, 30, 18, 30, PINKS[1], { seg: 8, rings: 4, jitter: .15 });
      }
    }
    report(.82);

    // ---------- PÓRTICO DE LARGADA ----------
    { const b = B(X[0], Z[0]), ry = TH[0], fx = Math.sin(ry), fz = Math.cos(ry), rx = -fz, rz = fx, wide = hw + 3;
      for (const sd of [-1, 1]) b.box(X[0] + rx * wide * sd, Y[0] + 6, Z[0] + rz * wide * sd, 2, 12, 2.4, "#241a3c", { ry });
      b.box(X[0], Y[0] + 12.4, Z[0], wide * 2 + 4, 3.4, 2.6, "#241a3c", { ry });
      for (let k = 0; k < 14; k++) { const u = (k - 6.5) * (wide * 2 / 14); b.box(X[0] + rx * u, Y[0] + 12.4, Z[0] + rz * u, wide * 2 / 14 - .1, 2.6, 2.7, k % 2 ? "#f7f2ff" : "#ff4fb8", { ry, emis: .9 }); }
    }

    // ---------- FAIXAS DE TURBO ----------
    T.pads = [];
    { const want = key === "toquio" ? 9 : key === "vilarejo" ? 8 : 9, per = Math.floor(N / want);
      for (let k = 0; k < want; k++) {
        let i = Math.floor(k * per + per * .45); for (let g = 0; g < 80 && Math.abs(K[wi(i)]) > 1 / 700; g++) i++;
        i = wi(i); if (Math.abs(i - 0) < 60 || Math.abs(i - N) < 60) continue;
        const lat = (k % 3 - 1) * (hw * .45); T.pads.push({ i, lat, len: 14, w: 5.4 });
        const b = B(X[i], Z[i]); b.up = true; const l = 14 / step / 2;
        for (let c = 0; c < 3; c++) { const i0 = wi(i + Math.round((-1 + c * .8) * l)), i1 = wi(i + Math.round((-1 + c * .8 + .6) * l));
          const A = offsetPt(i0, lat - 4.6, .12), Bq = offsetPt(i0, lat + 4.6, .12), C = offsetPt(i1, lat, .12);
          b.tri(A, Bq, [C[0], C[1], C[2]], "#ff4fc3", 1); }
        const i0 = wi(i - Math.round(l)), i1 = wi(i + Math.round(l));
        b.quad(offsetPt(i0, lat - 5.4, .1), offsetPt(i0, lat + 5.4, .1), offsetPt(i1, lat + 5.4, .1), offsetPt(i1, lat - 5.4, .1), "#3a1a6a", .6);
        b.up = false;
      } }
    report(.9);

    // ---------- CÉU ----------
    const sb = new Builder(), sk = th.sky, R = 3600, r2 = rngf(777);
    const dir = (az, el, r) => [Math.cos(el) * Math.sin(az) * r, Math.sin(el) * r, Math.cos(el) * Math.cos(az) * r];
    const skyCol = el => el < 0 ? mix(sk.hor, sk.below, Math.min(1, -el * 8)) : el < .25 ? mix(sk.hor, sk.mid, sstep(el / .25)) : mix(sk.mid, sk.top, sstep((el - .25) / .9));
    const SEG = 20, ELS = [-.35, -.04, .0, .08, .22, .45, .8, 1.25, 1.571];
    for (let r = 0; r < ELS.length - 1; r++) for (let i = 0; i < SEG; i++) {
      const a0 = i / SEG * TAU, a1 = (i + 1) / SEG * TAU;
      const A = dir(a0, ELS[r], R), Bq = dir(a1, ELS[r], R), C = dir(a1, ELS[r + 1], R), D = dir(a0, ELS[r + 1], R);
      const c0 = skyCol(ELS[r]), c1 = skyCol(ELS[r + 1]);
      sb.tri(A, Bq, C, mix(c0, c1, .5), 1); sb.tri(A, C, D, mix(c0, c1, .5), 1);
    }
    // sol/lua, estrelas, nuvens, montanhas
    const sunEl = key === "toquio" ? .55 : key === "vilarejo" ? .1 : .7, sunAz = key === "vilarejo" ? -.8 : .6;
    const disc = (az, el, rad, color, n = 14, em = 1, R2 = 3450) => { const c = dir(az, el, R2); const f = norm3(c), u = norm3(cross3(f, [0, 1, 0])), v = cross3(f, u);
      for (let i = 0; i < n; i++) { const a = i / n * TAU, b2 = (i + 1) / n * TAU; const p = (t) => [c[0] + (u[0] * Math.cos(t) + v[0] * Math.sin(t)) * rad, c[1] + (u[1] * Math.cos(t) + v[1] * Math.sin(t)) * rad, c[2] + (u[2] * Math.cos(t) + v[2] * Math.sin(t)) * rad]; sb.tri(c, p(a), p(b2), color, em); } };
    if (key === "toquio") { disc(sunAz, sunEl, 260, "#ffe6f6", 18); disc(sunAz, sunEl, 340, "#ff9ad8", 18, .6, 3460); for (let i = 0; i < 160; i++) disc(r2() * TAU, .25 + r2() * 1.3, 7 + r2() * 9, "#ffffff", 4, 1, 3440); }
    else if (key === "vilarejo") { disc(sunAz, sunEl, 330, "#fff0b0", 20); disc(sunAz, sunEl, 560, "#ffa070", 20, .8, 3460); disc(sunAz, sunEl, 900, "#ff7aa8", 20, .5, 3470); }
    else { disc(sunAz, sunEl, 190, "#ffffff", 18); disc(sunAz, sunEl, 320, "#fff0d0", 18, .8, 3460); }
    if (!th.night) for (let i = 0; i < 22; i++) { const az = r2() * TAU, el = .12 + r2() * .5, c = dir(az, el, 3200); for (let k = 0; k < 4; k++) sb.blob(c[0] + (r2() - .5) * 420, c[1] + (r2() - .5) * 40, c[2] + (r2() - .5) * 420, 220 + r2() * 160, 40 + r2() * 30, 160 + r2() * 90, key === "vilarejo" ? "#ffc0d8" : "#ffffff", { seg: 6, rings: 3, emis: .85, seed: i }); }
    function norm3(a) { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
    // cordilheira em dois anéis
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 34; i++) {
      const az = (i + r2() * .6) / 34 * TAU, dist = ring ? 2900 : 2500, w = (ring ? 620 : 520) + r2() * 360, h = (ring ? 300 : 230) + r2() * (key === "campos" ? 420 : 300);
      const cx = Math.sin(az) * dist, cz = Math.cos(az) * dist, c = hex(th.mount[ring]); sb.ctr = [cx, 0, cz];
      sb.cyl(cx, -60, cz, w, w * .08, h + 60, 6, shade(c, .8 + r2() * .35), { rot: r2() * 3, emis: .55 });
      if (key !== "toquio" && ring === 1) sb.cyl(cx, h * .72, cz, w * .2, 0, h * .35 - 60 + 60, 6, "#fff2fa", { emis: .8, rot: 0 });
      sb.ctr = null;
    }
    report(.97);

    // ---------- finalização ----------
    T.chunks = [...chunks.values()].map(c => { const m = c.b.build(gl); m.cx = c.cx; m.cz = c.cz; return m; });
    T.skyMesh = sb.build(gl);
    T.tris = T.chunks.reduce((s, c) => s + c.tris, 0);
    // grade de largada: 4 posições escalonadas atrás da linha
    T.grid = k => { const row = k >> 1, col = k & 1, p = T.posAt(-(10 + row * 12), (col ? 1 : -1) * 5.5); return p; };
    T.dispose = () => { T.chunks.forEach(c => gfx.dispose(c)); gfx.dispose(T.skyMesh); };
    report(1);
    return T;
  }

  window.Tracks = { build, THEMES };
})();
