/* IZAKAYA RACERS — biblioteca de modelagem no estilo Nintendo 64 / Super Mario 64.
   Poucas formas grandes e redondas, normais suaves (sombreamento Gouraud) com vincos só nas quinas duras,
   cores chapadas e traços do rosto feitos em geometria. Tudo é gerado por código (sem arquivos de modelo).
   Expõe window.M64 para m64-chars.js (pilotas) e m64-cars.js (carros). */
(() => {
  const { Builder, hex } = window.Gfx;
  const { Node } = window.Models;

  // ---------- vetores ----------
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const cc = c => typeof c === "string" ? hex(c) : c;
  const sh = (c, k) => { c = cc(c); return [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)]; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const GLASS = Object.assign([.5, .72, .93], { glass: true });
  // rotação na mesma ordem do motor (Y · X · Z)
  const rotf = ([rx, ry, rz]) => {
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    const m = [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx];
    return p => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
  };

  // ---------- malha suave ----------
  // Acumula triângulos (com sentido corrigido) e, ao final, calcula normais suaves: um vértice só "mistura"
  // as faces vizinhas cujo ângulo é menor que o de vinco — quinas duras continuam duras (como nos modelos do N64).
  class SM {
    constructor() { this.F = []; this.g = null; this.grp = 0; }   // grp: grupo de suavização (faces de grupos diferentes nunca misturam normais)
    // inside: ponto no interior do sólido (a face aponta para longe dele). dbl: face dupla (vidro).
    tri(a, b, c, col, e = 0, inside = null, dbl = false) {
      let n = crs(sub(b, a), sub(c, a)); const ar = len(n); if (ar < 1e-7) return;
      let cl = Array.isArray(col) && Array.isArray(col[0]) ? col : null; const one = cl ? null : cc(col);
      if (one && one.glass) { (this.g ||= new SM()).tri(a, b, c, [one[0], one[1], one[2]], e, inside, dbl); return; }
      if (inside && dot(n, sub(mul(add(add(a, b), c), 1 / 3), inside)) < 0) { [b, c] = [c, b]; n = mul(n, -1); if (cl) cl = [cl[0], cl[2], cl[1]]; }
      const cs = cl || [one, one, one];
      this.F.push({ p: [a, b, c], c: cs, e, n, u: mul(n, 1 / ar), q: this.grp });
      if (dbl) this.F.push({ p: [a, c, b], c: [cs[0], cs[2], cs[1]], e, n: mul(n, -1), u: mul(n, -1 / ar), q: this.grp });
    }
    quad(a, b, c, d, col, e = 0, inside = null, dbl = false) {
      if (Array.isArray(col) && Array.isArray(col[0])) { this.tri(a, b, c, [col[0], col[1], col[2]], e, inside, dbl); this.tri(a, c, d, [col[0], col[2], col[3]], e, inside, dbl); }
      else { this.tri(a, b, c, col, e, inside, dbl); this.tri(a, c, d, col, e, inside, dbl); }
    }
    // gc: ângulo de vinco por grupo (ex.: {1: 12} deixa o grupo 1 chapado, com facetas)
    build(b, crease = 50, alpha = 1, post = null, gc = null) {
      const cosOf = q => Math.cos((gc && gc[q] != null ? gc[q] : crease) * Math.PI / 180), map = new Map(), adj = [];
      for (const f of this.F) f.i = f.p.map(p => {
        const k = f.q + "|" + Math.round(p[0] * 300) + "," + Math.round(p[1] * 300) + "," + Math.round(p[2] * 300); let i = map.get(k);
        if (i === undefined) { i = adj.length; map.set(k, i); adj.push([]); } adj[i].push(f); return i;
      });
      for (const f of this.F) for (let k = 0; k < 3; k++) {
        let s = [0, 0, 0]; const cosT = cosOf(f.q); for (const g of adj[f.i[k]]) if (dot(g.u, f.u) > cosT) s = add(s, g.n);
        const n = len(s) > 1e-9 ? nrm(s) : f.u, p = f.p[k]; let col = f.c[k]; if (post) col = post(p, n, col);
        b.d.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], alpha, f.e);
      }
      b.tris += this.F.length; return b;
    }
    mesh(gl, crease, alpha, post, gc) { return this.build(new Builder(), crease, alpha, post, gc).build(gl); }
  }

  // ---------- formas ----------
  const circ = (x, r, n) => Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2; return [x, Math.cos(a) * r, Math.sin(a) * r]; });
  // elipsoide (cor fixa ou função(centro da face))
  const se = (v, e) => (v < 0 ? -1 : 1) * Math.pow(Math.abs(v), e);
  function ell(sm, c, r, col, o = {}) {
    const seg = o.seg || 12, rg = o.rings || 8, T = o.rot ? rotf(o.rot) : null, e = o.emis || 0, fn = typeof col === "function" ? col : null, a0 = o.phi0 ?? 0, a1 = o.phi1 ?? 1, [e1, e2] = o.sq || [1, 1];
    const P = (i, j) => {
      const ph = (a0 + (a1 - a0) * j / rg) * Math.PI, th = i / seg * Math.PI * 2, sp = e1 === 1 ? Math.sin(ph) : se(Math.sin(ph), e1);
      let q = [sp * (e2 === 1 ? Math.cos(th) : se(Math.cos(th), e2)) * r[0], (e1 === 1 ? Math.cos(ph) : se(Math.cos(ph), e1)) * r[1], sp * (e2 === 1 ? Math.sin(th) : se(Math.sin(th), e2)) * r[2]]; if (T) q = T(q); return add(q, c);
    };
    for (let j = 0; j < rg; j++) for (let i = 0; i < seg; i++) {
      const A = P(i, j), B = P(i + 1, j), C = P(i + 1, j + 1), D = P(i, j + 1), cl = fn ? fn(mul(add(add(A, B), add(C, D)), .25)) : col;
      sm.tri(A, B, C, cl, e, c); sm.tri(A, C, D, cl, e, c);
    }
  }
  // tubo liso por pontos, raio variável. thin<1 achata na direção "ref" (fitas, mechas, traços do rosto)
  function tube(sm, pts, rad, col, o = {}) {
    const seg = o.seg || 6, n = pts.length, thin = o.thin ?? 1, closed = !!o.closed, ref = o.ref || [0, 1, 0], e = o.emis || 0, fn = typeof col === "function" ? col : null, R = [];
    for (let i = 0; i < n; i++) {
      const pa = pts[closed ? (i + 1) % n : Math.min(i + 1, n - 1)], pb = pts[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)];
      const T = nrm(sub(pa, pb)); let u = crs(T, ref); if (len(u) < .2) u = crs(T, [1, 0, 0]); u = nrm(u);
      const v = nrm(crs(T, u)), r = Array.isArray(rad) ? rad[i] : rad, ring = [];
      for (let k = 0; k < seg; k++) { const a = k / seg * Math.PI * 2; ring.push(add(pts[i], add(mul(u, Math.cos(a) * r), mul(v, Math.sin(a) * r * thin)))); }
      R.push({ ring, T, r });
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const A = R[i].ring, B = R[(i + 1) % n].ring, m = mul(add(pts[i], pts[(i + 1) % n]), .5);
      for (let k = 0; k < seg; k++) { const k2 = (k + 1) % seg, cl = fn ? fn(i, k) : col; sm.tri(A[k], A[k2], B[k2], cl, e, m); sm.tri(A[k], B[k2], B[k], cl, e, m); }
    }
    if (!closed) for (const [idx, sg, f] of [[0, -1, o.capS ?? .6], [n - 1, 1, o.capE ?? .6]]) if (f !== false) {
      const { ring, T, r } = R[idx], apex = add(pts[idx], mul(T, sg * r * f)), cl = fn ? fn(idx, 0) : col, back = sub(pts[idx], mul(T, sg));
      for (let k = 0; k < seg; k++) sm.tri(ring[k], ring[(k + 1) % seg], apex, cl, e, back);
    }
  }
  // superfície por anéis. col(i, j, centro) → cor ou null (pula). opções: capA/capB (cor), open, inside, facing, emis, dbl
  function loft(sm, rings, col, o = {}) {
    const m = rings[0].length, e = o.emis || 0, fn = typeof col === "function" ? col : null, cen = r => mul(r.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / r.length);
    for (let i = 0; i < rings.length - 1; i++) {
      const A = rings[i], B = rings[i + 1], mid = mul(add(cen(A), cen(B)), .5);
      for (let j = 0; j < (o.open ? m - 1 : m); j++) {
        const j2 = (j + 1) % m, q = mul(add(add(A[j], A[j2]), add(B[j], B[j2])), .25), cl = fn ? fn(i, j, q) : col; if (cl === null || cl === undefined) continue;
        const ins = o.inside ? o.inside : o.facing ? sub(mul(q, 2), typeof o.facing === "function" ? o.facing(q) : o.facing) : mid;
        sm.quad(A[j], A[j2], B[j2], B[j], cl, e, ins, !!o.dbl);
      }
    }
    for (const [ri, on, nb] of [[0, o.capA, 1], [rings.length - 1, o.capB, rings.length - 2]]) if (on) {
      const R = rings[ri], c0 = cen(R), ins = cen(rings[nb]);
      for (let j = 0; j < m; j++) sm.tri(c0, R[j], R[(j + 1) % m], on === true ? (fn ? fn(ri, j, c0) : col) : on, e, ins);
    }
  }
  // caixa chanfrada (centro c, tamanho s). col pode ser função(ponto)
  function rbox(sm, c, s, col, r = .05, o = {}) {
    const hx = s[0] / 2, hy = s[1] / 2, hz = s[2] / 2, q = Math.max(.0001, Math.min(r, hx * .95, hy * .95, hz * .95)), T = o.rot ? rotf(o.rot) : null, fn = typeof col === "function";
    const full = (X, Y) => [[X - q, Y], [X, Y - q], [X, -Y + q], [X - q, -Y], [-X + q, -Y], [-X, -Y + q], [-X, Y - q], [-X + q, Y]];
    const ins = (X, Y) => { const x = X - q, y = Y - q; return [[x, y], [x, y], [x, -y], [x, -y], [-x, -y], [-x, -y], [-x, y], [-x, y]]; };
    const mk = (pts, z) => pts.map(([x, y]) => { const p = [x, y, z]; return add(T ? T(p) : p, c); });
    const rings = [mk(ins(hx, hy), -hz), mk(full(hx, hy), -hz + q), mk(full(hx, hy), hz - q), mk(ins(hx, hy), hz)];
    loft(sm, rings, fn ? (i, j, p) => col(p) : col, { capA: fn ? col(c) : col, capB: fn ? col(c) : col, emis: o.emis || 0 });
  }
  function fan(sm, c, pts, col, e = 0, n = null) { for (let k = 0; k < pts.length; k++) sm.tri(c, pts[k], pts[(k + 1) % pts.length], col, e, n ? sub(c, n) : null); }
  function disc(sm, c, n, r, col, o = {}) {
    n = nrm(n); let u = crs(n, [0, 1, 0]); if (len(u) < .2) u = crs(n, [1, 0, 0]); u = nrm(u); const v = nrm(crs(n, u)), seg = o.seg || 12, rx = o.rx ?? r, ry = o.ry ?? r, pts = [];
    for (let k = 0; k < seg; k++) { const a = k / seg * Math.PI * 2; pts.push(add(c, add(mul(u, Math.cos(a) * rx), mul(v, Math.sin(a) * ry)))); }
    fan(sm, c, pts, col, o.emis || 0, n);
  }

  // ---------- rodas, volante, bancos, painel ----------
  // k = lado (-1/+1): a face de fora da roda fica do lado k do eixo X. Pneu com ombro, aro com lábio, disco de freio atrás dos raios
  function wheelMesh(gl, k, o) {
    const sm = new SM(), R = o.R, h = o.W / 2, rimR = R * (o.rimK ?? .66), hub = R * .17, TIRE = cc(o.tire || "#27222d"), O = [0, 0, 0], SEG = 20;
    const prof = [[-h, rimR * .9], [-h * .99, R * .78], [-h * .9, R * .93], [-h * .6, R * .992], [-h * .28, R], [h * .28, R], [h * .6, R * .992], [h * .9, R * .93], [h * .99, R * .78], [h, rimR * .9]];
    loft(sm, prof.map(([x, r]) => circ(x, r, SEG)), (i, j) => (j % 2 ? TIRE : sh(TIRE, 1.22)), { inside: O });
    disc(sm, [k * h * .5, 0, 0], [k, 0, 0], rimR * .97, o.dark || "#241f2a", { seg: SEG });                         // fundo do aro
    disc(sm, [k * h * .68, 0, 0], [k, 0, 0], rimR * .8, o.disc || "#8b8896", { seg: SEG, emis: -.3 });              // disco de freio
    if (o.cal) { const ph = o.calAt ?? .9, w = o.calW ?? .9, pts = []; for (let i = 0; i <= 6; i++) { const a = ph + (i / 6 - .5) * w; pts.push([k * h * .76, Math.cos(a) * rimR * .8, Math.sin(a) * rimR * .8]); } for (let i = 0; i < 6; i++) { const c = [k * h * .76, 0, 0]; const q = [[k * h * .76, Math.cos(ph + (i / 6 - .5) * w) * rimR * .46, Math.sin(ph + (i / 6 - .5) * w) * rimR * .46], [k * h * .76, Math.cos(ph + ((i + 1) / 6 - .5) * w) * rimR * .46, Math.sin(ph + ((i + 1) / 6 - .5) * w) * rimR * .46]]; sm.quad(pts[i], pts[i + 1], q[1], q[0], o.cal, -.4, add(pts[i], [-k, 0, 0]), true); } }
    tube(sm, circ(k * h * .985, rimR * .975, SEG), .034, o.lip || o.rim, { seg: 5, closed: true, emis: -.9 });       // lábio do aro
    const n = o.spokes || 5, ph0 = o.phase || 0, rin = hub * .8, rout = rimR * .94, xs = k * h * .9;
    for (let i = 0; i < n; i++) {
      const a = ph0 + i / n * Math.PI * 2;
      for (const d of o.twin ? [-.13, .13] : [0]) {
        const b = a + d, c = Math.cos(b), sn = Math.sin(b);
        tube(sm, [[xs, rin * c, rin * sn], [xs, (rin + rout) / 2 * c, (rin + rout) / 2 * sn], [xs, rout * c, rout * sn]], o.taper ? [o.sw * .8, o.sw * .75, o.sw * .45] : [o.sw * .85, o.sw * .7, o.sw * .6], o.rim, { seg: 4, thin: .34, ref: [k, 0, 0], capS: false, capE: .2, emis: -.7 });
      }
    }
    ell(sm, [k * h * .95, 0, 0], [.05, hub, hub], o.hub || o.rim, { seg: 10, rings: 6, emis: -.9 });
    return sm.mesh(gl, 50);
  }
  function steeringMesh(gl, o = {}) {
    const sm = new SM(), D = o.col || "#16121c", r = o.r || .34, N = 18, pts = Array.from({ length: N }, (_, k) => { const a = k / N * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, 0]; });
    tube(sm, pts, .052, D, { seg: 8, closed: true, emis: -.1 });
    for (const a of [0, Math.PI, Math.PI / 2]) tube(sm, [[0, 0, 0], [Math.cos(a) * r * .5, Math.sin(a) * r * .5, .01], [Math.cos(a) * r, Math.sin(a) * r, 0]], [.05, .04, .04], D, { seg: 6, thin: .8, capS: false, capE: false });
    ell(sm, [0, 0, 0], [.13, .13, .08], o.hubc || "#362c43", { seg: 12, rings: 6, emis: -.4 }); ell(sm, [0, 0, .07], [.065, .065, .025], o.logo || "#ff6fc3", { seg: 10, rings: 4, emis: .4 });
    return sm.mesh(gl, 50);
  }
  // banco concha: assento, encosto inclinado, apoio de cabeça e abas laterais
  function seat(sm, x, z, col = "#2c2634", acc = "#3f3650", o = {}) {
    const w = o.w ?? .95, y0 = o.y ?? .72, hh = o.h ?? 1;
    rbox(sm, [x, y0, z], [w, .26, .82], col, .09, { emis: -.15 });
    rbox(sm, [x, y0 + .5 * hh, z - .4], [w, .96 * hh, .26], col, .1, { rot: [-.16, 0, 0], emis: -.15 });
    rbox(sm, [x, y0 + 1.12 * hh, z - .46], [w * .55, .34, .18], acc, .08, { rot: [-.16, 0, 0], emis: -.15 });
    for (const s of [-1, 1]) { rbox(sm, [x + s * w * .5, y0 + .62 * hh, z - .34], [.14, .78 * hh, .3], acc, .05, { rot: [-.16, 0, 0] }); rbox(sm, [x + s * w * .5, y0 + .1, z + .02], [.14, .2, .62], acc, .05); }
  }
  // painel de instrumentos: tampo, "capelo" dos instrumentos e console
  function dash(sm, x0, z0, wid, o = {}) {
    const col = o.col || "#241f2c", y = o.y ?? 1.28, d = o.d ?? .62;
    rbox(sm, [x0, y, z0], [wid, .26, d], col, .09, { emis: -.1 });
    rbox(sm, [x0, y + .2, z0 - .06], [.62, .22, .34], o.hood || "#1b1722", .07, { emis: -.1 });
    rbox(sm, [x0, y - .3, z0 - .08], [.5, .42, .5], o.console || "#1b1722", .06);
  }

  // ---------- carroceria ----------
  // estação: {z, w (meia-largura), yb (fundo), ys (lateral baixa), yw (cintura), yt (capô/deck), tw (meia-largura do topo), cr (abaulado)}
  function bodyRing(s) {
    const w = s.w, cr = s.cr ?? .04, bw = s.bw ?? w * .965, sp = [bw - (bw - s.tw) * .5, s.yw + (s.yt - s.yw) * .75];
    const R = [[0, s.yb], [w * .78, s.yb], [w * .955, s.yb + .09], [w, s.ys], [w * .995, (s.ys + s.yw) / 2], [bw, s.yw], sp, [s.tw, s.yt], [0, s.yt + cr]], P = R.map(p => [p[0], p[1]]);
    for (let i = 7; i >= 1; i--) P.push([-R[i][0], R[i][1]]);
    return P; // 16 pontos; cintura = índices 5 e 11; faces acima da cintura = segmentos 5..10
  }
  const lerpSt = (st, z, key) => { for (let i = 0; i < st.length - 1; i++) { const a = st[i], b = st[i + 1]; if (z <= a.z + 1e-6 && z >= b.z - 1e-6) { const t = (a.z - z) / ((a.z - b.z) || 1); return a[key] + (b[key] - a[key]) * t; } } return st[st.length - 1][key]; };
  // insere estações extras (z) interpolando todos os campos — malha mais densa perto das rodas para recortar as caixas de roda
  function refine(st, zs) {
    const out = st.slice(), keys = Object.keys(st[0]);
    for (const z of zs) if (!out.some(s => Math.abs(s.z - z) < 1e-4) && z < st[0].z && z > st[st.length - 1].z) { const n = { z }; for (const k of keys) if (k !== "z") n[k] = lerpSt(st, z, k); out.push(n); }
    return out.sort((x, y) => y.z - x.z);
  }
  // col(j, p, i): j = segmento. open = [zTras, zFrente] do cockpit aberto. o.ring(s) → pontos (x,y) da meia-seção espelhada; o.skip = segmentos sem face quando aberto
  // o.arch = { z: [centros das rodas], R, yc, J: [segmentos laterais] } recorta caixas de roda redondas (a borda é encaixada no círculo)
  function bodyLoft(sm, st, o) {
    const ringF = o.ring || bodyRing, skip = o.skip || [5, 6, 7, 8, 9, 10], rings = st.map(s => ringF(s).map(([x, y]) => [x, y, s.z])), [zr, zf] = o.open || [9, -9], m = rings[0].length;
    // caixas de roda: os pontos laterais baixos são "puxados" para a curva do arco (semicírculo + paredes retas até o assoalho)
    if (o.arch) {
      const { z: zs, R, yc, J } = o.arch;
      for (let i = 0; i < rings.length; i++) for (const zc of zs) {
        const dz = st[i].z - zc; if (Math.abs(dz) >= R) continue;
        const yt = yc + Math.sqrt(R * R - dz * dz);
        for (const j of J) if (rings[i][j][1] < yt) rings[i][j][1] = yt;
      }
    }
    loft(sm, rings, (i, j, p) => {
      const inOpen = st[i].z <= zf + 1e-6 && st[i + 1].z >= zr - 1e-6;
      if (inOpen && skip.includes(j)) return null;
      return o.col(j, p, i);
    }, { capA: o.capA, capB: o.capB, emis: o.emis ?? -.35 });
    return rings;
  }
  // estações z que traçam o semicírculo do arco (use com refine)
  const archZs = (zc, R, N = 10) => Array.from({ length: N + 1 }, (_, k) => zc + R * Math.cos(Math.PI * k / N));
  // poço da roda: casca escura em meia-lua + lábio da caixa (x0 = face lateral da carroceria, depth = profundidade)
  function wheelWell(sm, side, x0, zc, yc, R, yMin, o = {}) {
    const dep = o.depth ?? .55, lipC = o.lip || "#1d1824", D1 = o.dark || "#141018", D2 = o.dark2 || "#08060b", a0 = Math.asin(clamp((yMin - yc) / R, -1, 1)), N = 14;
    const arc = k => { const a = a0 + (Math.PI - 2 * a0) * k / N; return [Math.cos(a) * R, Math.sin(a) * R]; };
    const rings = [0, .5, 1].map(t => Array.from({ length: N + 1 }, (_, k) => { const [dz, dy] = arc(k); return [side * (x0 - dep * t), yc + dy, zc + dz]; }));
    loft(sm, rings, (i, j) => (i === 0 ? D1 : D2), { open: true, facing: q => [q[0], yc, zc] });
    tube(sm, Array.from({ length: N + 1 }, (_, k) => { const [dz, dy] = arc(k); return [side * x0, yc + dy, zc + dz]; }), .035, lipC, { seg: 5, thin: .9, ref: [side, 0, 0], capS: .2, capE: .2, emis: -.25 });
  }
  // interior do cockpit: paredes internas, assoalho, borda da porta e anteparos
  function cockpit(sm, st, zr, zf, o = {}) {
    const S = st.filter(s => s.z <= zf + 1e-6 && s.z >= zr - 1e-6), th = o.th ?? .11, yf = o.yf ?? .5, D = o.dark || "#241d2c", mz = (zr + zf) / 2;
    const inner = S.map(s => { const wb = (s.bw ?? s.w * .965) - th; return [[-wb, s.yw], [-wb, yf + .18], [-(wb - .18), yf], [wb - .18, yf], [wb, yf + .18], [wb, s.yw]].map(([x, y]) => [x, y, s.z]); });
    loft(sm, inner, D, { open: true, facing: [0, yf + 1, mz] });
    for (const sx of [-1, 1]) loft(sm, S.map(s => [[sx * (s.bw ?? s.w * .965), s.yw], [sx * ((s.bw ?? s.w * .965) - th), s.yw]].map(([x, y]) => [x, y, s.z])), o.rim || "#ddd", { open: true, facing: [0, 9, mz], emis: -.3 });
    const fw = inner[0], rw = inner[inner.length - 1];
    fan(sm, mul(fw.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / 6), fw, D, 0, [0, 0, -1]);
    fan(sm, mul(rw.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / 6), rw, D, 0, [0, 0, 1]);
  }
  // para-brisa translúcido + moldura (colunas A e cabeçalho)
  function windshield(sm, o) {
    const { zb, yb, zt, yt, wb, wt } = o, t = o.t || .05, F = o.frame;
    sm.quad([-wb, yb, zb], [wb, yb, zb], [wt, yt, zt], [-wt, yt, zt], GLASS, -1, null, true);
    for (const s of [-1, 1]) tube(sm, [[s * wb, yb, zb], [s * wt, yt, zt]], t, F, { seg: 6, capS: .3, capE: .3 });
    tube(sm, [[-wt, yt, zt], [wt, yt, zt]], t, F, { seg: 6, capS: .3, capE: .3 });
    if (o.sill !== false) tube(sm, [[-wb, yb, zb], [wb, yb, zb]], t * .9, F, { seg: 6, capS: .3, capE: .3 });
  }
  // decalque de caixa de roda: arco escuro colado na lateral
  function arch(sm, sx, x, y0, z, R, yMin, col = "#14101a") {
    const pts = []; for (let k = 0; k <= 14; k++) { const a = Math.PI * k / 14 - Math.PI / 2 + Math.PI / 2 * 0; const ang = Math.PI * (k / 14); const zz = z + Math.cos(ang) * R, yy = y0 + Math.sin(ang) * R; pts.push([x, Math.max(yMin, yy), zz]); }
    // leque a partir de um ponto na linha de baixo
    const c = [x, yMin, z]; for (let k = 0; k < pts.length - 1; k++) sm.tri(c, pts[k], pts[k + 1], col, 0, [x - sx, yMin, z]);
  }

  // ---------- montagem do carro ----------
  // P.drv = { z, ty, hy, hz, hs, sx, sy, sz }  posição do piloto (z do banco, torso, cabeça, ombros)
  // P.steer = { y, z, r }  volante: centro e raio — usados pelo piloto para pôr as mãos no aro
  function assemble(gl, id, P) {
    const root = new Node(), body = root.add(new Node(P.sm.mesh(gl, P.crease || 52, 1, P.post, P.gc)));
    const wm = { "-1": wheelMesh(gl, -1, P.wheel), "1": wheelMesh(gl, 1, P.wheel) };
    const wheels = [[-1, P.wf], [1, P.wf], [-1, P.wr], [1, P.wr]].map(([sx, z], i) => { const n = body.add(new Node(wm[sx])); n.p = [sx * P.wx, P.wheel.R, z]; n.front = i < 2; return n; });
    const D = P.drv, driver = body.add(new Node()); driver.p = [0, 0, D.z];
    const ch = window.Models.CHAR_LP[id](gl);
    const torso = driver.add(new Node(ch.torso)); torso.p = [0, D.ty, D.tz ?? -.05];
    const head = driver.add(new Node(ch.head)); head.p = [0, D.hy, D.hz ?? 0]; head.s = D.hs ?? 1;
    const sx = D.sx ?? .5, sy = D.sy ?? .3, sz = D.sz ?? .02;
    const mk = side => { const up = torso.add(new Node(ch.upper)); up.p = [side * sx, sy, sz]; const fo = up.add(new Node(ch.fore)); fo.p = [0, -ch.Lu, 0]; return [up, fo]; };
    const [armL, foreL] = mk(-1), [armR, foreR] = mk(1);
    const sw = body.add(new Node(steeringMesh(gl, P.steer))); sw.p = [0, P.steer.y, P.steer.z]; sw.r = [-2.75, 0, 0];
    if (P.sm.g) { const gm = P.sm.g.mesh(gl, 40, P.glassA ?? .34); gm.blend = true; body.add(new Node(gm)); }   // vidro por último (transparência)
    const rig = { sh: [sx, sy, sz], Lu: ch.Lu, Lf: ch.Lf, swY: P.steer.y, swZ: P.steer.z, swR: P.steer.r || .34, grip: ch.grip ?? 1.2, dz: D.z, tz: D.tz ?? -.05, ty: D.ty };
    // pegada do carro no chão (para a sombra): extensão da carroceria baixa em z e a maior largura, contando as rodas
    const foot = (() => { let z0 = 9, z1 = -9, x1 = 0; for (const f of P.sm.F) for (const q of f.p) { if (q[1] > 1.2) continue; z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]); x1 = Math.max(x1, Math.abs(q[0])); } return { z0, z1, x1: Math.max(x1, P.wx + P.wheel.W / 2) }; })();
    return { root, body, driver, torso, head, armL, armR, foreL, foreR, wheels, sw, id, ty: D.ty, hy: D.hy, hz: D.hz ?? 0, rig, exhaust: (P.ex || []).map(e => e.slice()), wheelR: P.wheel.R, wheelW: P.wheel.W, foot };
  }
  // oclusão ambiente falsa nos vértices: fundo da carroceria e caixas de roda mais escuros
  const carAO = (wheels, wx, R) => (p, n, c) => {
    let k = .8 + .2 * clamp((p[1] - .3) / .5, 0, 1);
    for (const z of wheels) { const d = Math.hypot(p[1] - R, p[2] - z); if (Math.abs(p[0]) > wx * .45 && d < R * 1.7) k *= .74 + .26 * clamp((d - R) / (R * .7), 0, 1); }
    return [c[0] * k, c[1] * k, c[2] * k];
  };
  // escurece de leve o fundo da carroceria (oclusão falsa), como o sombreamento pintado dos modelos do N64
  const groundAO = (p, n, c) => { const k = .78 + .22 * clamp((p[1] - .3) / .45, 0, 1); return [c[0] * k, c[1] * k, c[2] * k]; };

  window.M64 = { refine, archZs, wheelWell, SM, add, sub, mul, dot, crs, len, nrm, mix, cc, sh, clamp, GLASS, rotf, circ, ell, tube, loft, rbox, fan, disc, wheelMesh, steeringMesh, seat, dash, bodyRing, bodyLoft, lerpSt, cockpit, windshield, arch, assemble, groundAO, carAO, se };
})();
