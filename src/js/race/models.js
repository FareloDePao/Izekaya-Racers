/* IZAKAYA RACERS — modelos 3D procedurais: carro AE86 "chibi" e as quatro pilotas.
   Para adicionar um novo carro: registre uma função em Models.cars e aponte a personagem em Models.CHARACTERS[id].car. */
(() => {
  const { Builder, M, hex, shade } = window.Gfx;
  const SKIN = "#ffe3ef", SKIN_SHADE = "#f2b9d6", EYE = "#140a1f";

  // ---------- nó de cena ----------
  class Node {
    constructor(mesh = null) { this.mesh = mesh; this.p = [0,0,0]; this.r = [0,0,0]; this.s = 1; this.kids = []; this.m = M.ident(); this.opts = null; this.visible = true; }
    add(n) { this.kids.push(n); return n; }
    update(parent) {
      M.trs(this._l ||= new Float32Array(16), this.p, this.r[0], this.r[1], this.r[2], this.s);
      if (parent) M.mul(parent, this._l, this.m); else this.m.set(this._l);
      for (const k of this.kids) k.update(this.m);
    }
    render(g, flash = 0) {
      if (!this.visible) return;
      if (this.mesh) g.draw(this.mesh, this.m, flash ? { flash } : undefined);
      for (const k of this.kids) k.render(g, flash);
    }
  }

  // ---------- helpers de geometria ----------
  const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const norm = a => { const l = Math.hypot(...a) || 1; return [a[0]/l, a[1]/l, a[2]/l]; };
  // Espinho (pirâmide de 4 lados) saindo de "base" na direção "dir".
  function spike(b, base, dir, len, w, color, emis = 0) {
    const d = norm(dir); let u = cross(d, [0, 1, 0]); if (Math.hypot(...u) < .1) u = cross(d, [1, 0, 0]);
    u = norm(u); const v = norm(cross(d, u));
    const tip = [base[0]+d[0]*len, base[1]+d[1]*len, base[2]+d[2]*len];
    const c = [0,1,2,3].map(i => { const a = i * Math.PI / 2 + Math.PI / 4; return [base[0] + (u[0]*Math.cos(a) + v[0]*Math.sin(a))*w, base[1] + (u[1]*Math.cos(a) + v[1]*Math.sin(a))*w, base[2] + (u[2]*Math.cos(a) + v[2]*Math.sin(a))*w]; });
    const k = typeof color === "string" ? hex(color) : color;
    for (let i = 0; i < 4; i++) b.tri(c[i], c[(i+1)%4], tip, shade(k, .8 + .35 * ((i * 37 % 5) / 5)), emis);
  }
  // Cruz "X" (grampo) voltada para +Z; estrela ninja de 4 pontas.
  function xClip(b, x, y, z, s, color, rz = 0) {
    for (const a of [Math.PI / 4 + rz, -Math.PI / 4 + rz]) {
      const c = Math.cos(a), sn = Math.sin(a), hx = s, hy = s * .26;
      const P = (px, py) => [x + px * c - py * sn, y + px * sn + py * c, z];
      b.quad(P(-hx,-hy), P(hx,-hy), P(hx,hy), P(-hx,hy), color, .25);
    }
  }
  function shuriken(b, x, y, z, s, color) {
    const P = (a, r) => [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .3; b.tri(P(a - .45, s * .28), P(a, s), P(a + .45, s * .28), color, .3); b.tri(P(a - .45, s * .28), P(a + .45, s * .28), [x, y, z], shade(hex(color), .7), .3); }
  }

  // ---------- as quatro pilotas ----------
  const CHARACTERS = {
    lilly: { name: "LILLY", color: "#ff6fc3", hair: "#ff8fd0", hairDark: "#e873b8", jacket: "#2b1f38", jacket2: "#f1ecf7", hat: "#4a3a52", accent: "#ff6fc3", car: "ae86" },
    sofi:  { name: "SOFI",  color: "#e9e0ff", hair: "#4a2a63", hairDark: "#341c4a", jacket: "#f3ecff", jacket2: "#3a2250", hat: "#f4ecff", accent: "#cdb8ff", car: "challenger" },
    yuki:  { name: "YUKI",  color: "#8a6cff", hair: "#3a2257", hairDark: "#2a1740", jacket: "#2d1c48", jacket2: "#a78bff", hat: null, accent: "#8a6cff", car: "rx7" },
    aeris: { name: "AERIS", color: "#59c7ff", hair: "#5b9fd6", hairDark: "#447fb4", jacket: "#2a1b45", jacket2: "#8ab4ff", hat: null, accent: "#59c7ff", car: "wrx" }
  };

  function buildHead(id) {
    const c = CHARACTERS[id], b = new Builder();
    const hair = hex(c.hair), hd = hex(c.hairDark);
    // rosto: blob largo e achatado (cabeça "chibi" de bloco)
    b.blob(0, 0, 0.02, .66, .56, .6, SKIN, { seg: 9, rings: 5, jitter: .02 });
    b.box(0, -.22, .52, .62, .24, .12, SKIN_SHADE, { noTop: true });
    // olhos fechados (duas linhas)
    b.box(-.22, -.02, .6, .26, .05, .05, EYE); b.box(.22, -.02, .6, .26, .05, .05, EYE);
    // massa de cabelo atrás/em cima
    if (id === "lilly") {
      b.blob(0, .14, -.3, .84, .74, .64, hair, { seg: 9, rings: 5, jitter: .06, seed: 1 });
      b.box(0, .36, .5, 1.0, .2, .14, hd, {});
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; if (Math.sin(a) > .55) continue; spike(b, [Math.cos(a)*.74, -.02 + Math.sin(i*2.1)*.18, Math.sin(a)*.66 - .05], [Math.cos(a), -.25, Math.sin(a)*.6], .46, .17, i % 2 ? hair : hd); }
      // boina escura com fivela
      b.cyl(0, .5, -.06, .86, .8, .2, 10, c.hat); b.blob(0, .66, -.08, .9, .3, .86, c.hat, { seg: 10, rings: 3 });
      b.box(.28, .66, .8, .22, .16, .05, "#cfc8d8", { emis: .15 }); b.box(.28, .66, .83, .1, .08, .04, "#4a3a52");
      b.box(0, .94, -.08, .12, .12, .12, c.hat);
    } else if (id === "sofi") {
      b.blob(0, .14, -.3, .86, .76, .66, hair, { seg: 9, rings: 5, jitter: .05, seed: 2 });
      // cabelo longo caindo atrás e nos lados
      b.box(-.72, -.55, -.12, .3, 1.3, .8, hair, {}); b.box(.72, -.55, -.12, .3, 1.3, .8, hair, {});
      b.box(0, -.7, -.62, 1.5, 1.5, .34, hd, {});
      b.box(-.36, .22, .56, .6, .34, .1, hd, {}); b.box(.34, .2, .56, .5, .3, .1, hd, {}); // franja
      b.cyl(0, .5, -.05, .88, .84, .16, 10, c.hat); b.blob(0, .64, -.06, .92, .32, .88, c.hat, { seg: 10, rings: 3 });
      b.cyl(0, .5, -.05, .9, .9, .09, 10, "#3a2250", { noBottom: true });
      xClip(b, .5, .5, .6, .17, "#d8c6ff"); b.box(.72, .45, -.3, .24, .4, .1, "#3a2250", { ry: .3 });
    } else if (id === "yuki") {
      b.blob(0, .16, -.3, .84, .74, .64, hair, { seg: 8, rings: 5, jitter: .08, seed: 3 });
      b.box(0, .4, .52, 1.1, .3, .12, hd, {});
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + .3; if (Math.sin(a) > .55) continue; spike(b, [Math.cos(a)*.7, .05 + Math.sin(i*1.7)*.25, Math.sin(a)*.62 - .05], [Math.cos(a), -.1, Math.sin(a)*.6], .5, .18, i % 2 ? hair : hd); }
      spike(b, [-.3, .55, .5], [-.3, -.8, .5], .5, .2, hd); spike(b, [.12, .58, .52], [.4, -.7, .55], .55, .2, hair);
      shuriken(b, .46, .46, .66, .3, "#b9a2ff"); b.box(-.5, .3, .62, .3, .06, .05, "#b9a2ff", { emis: .3 }); b.box(-.5, .18, .62, .3, .06, .05, "#b9a2ff", { emis: .3 });
    } else { // aeris
      b.blob(0, .16, -.3, .86, .76, .64, hair, { seg: 9, rings: 5, jitter: .07, seed: 4 });
      b.box(0, .38, .52, 1.15, .3, .12, hd, {});
      for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2; if (Math.sin(a) > .55) continue; spike(b, [Math.cos(a)*.76, .0 + Math.sin(i*2.3)*.22, Math.sin(a)*.66 - .05], [Math.cos(a), -.2, Math.sin(a)*.6], .5, .18, i % 2 ? hair : hd); }
      spike(b, [-.1, .6, .5], [-.5, -.6, .5], .55, .2, hd);
      // fones de ouvido
      b.cyl(.72, -.12, -.02, .34, .34, .24, 8, "#2a1b45", {}); b.cyl(-.72, -.12, -.02, .34, .34, .24, 8, "#2a1b45", {});
      b.box(.84, -.02, -.02, .08, .14, .26, "#8ab4ff", { emis: .4 }); b.box(0, .78, -.06, 1.5, .12, .2, "#2a1b45", {});
      b.box(-.62, .44, -.06, .16, .7, .2, "#2a1b45", { ry: 0 }); b.box(.62, .44, -.06, .16, .7, .2, "#2a1b45", {});
      xClip(b, -.5, .52, .6, .17, "#bcd0ff");
    }
    return b;
  }

  function buildTorso(id) {
    const c = CHARACTERS[id], b = new Builder(), j = c.jacket, j2 = c.jacket2;
    if (id === "lilly") { // blusão listrado preto/branco
      for (let i = 0; i < 7; i++) b.box(0, -.34 + i * .13, 0, .96 - Math.abs(i - 3) * .02, .14, .66, i % 2 ? j : j2, { noTop: i < 6, noBottom: i > 0 });
    } else if (id === "sofi") {
      b.box(0, .02, 0, .84, .6, .6, j); b.box(0, .2, .32, .5, .3, .06, j2); b.box(0, .12, .35, .26, .16, .08, "#3a2250", {});
      b.box(0, -.4, 0, 1.0, .3, .74, "#3a2250"); b.box(0, -.52, 0, 1.08, .08, .8, "#d8c6ff");
    } else { // yuki & aeris: jaqueta com zíper e faixas
      b.box(0, -.12, 0, .95, .86, .66, j); b.box(0, -.1, .34, .1, .86, .04, j2, { emis: .2 });
      b.box(0, -.32, 0, 1.0, .1, .7, j2, { emis: .1 });
      if (id === "aeris") { b.tri([-.2,.05,.35],[.0,.05,.35],[-.1,.2,.35], j2, .4); }
      b.box(0, .34, -.02, .9, .24, .7, j, {});
    }
    return b;
  }
  function buildArm(id) {
    const c = CHARACTERS[id], b = new Builder();
    const sleeve = id === "sofi" ? c.jacket : c.jacket, band = id === "lilly" ? c.jacket2 : c.jacket2;
    b.box(0, -.22, 0, .26, .46, .26, id === "lilly" ? c.jacket : sleeve);
    b.box(0, -.12, 0, .28, .09, .28, band); b.box(0, -.34, 0, .28, .09, .28, band);
    b.box(0, -.52, 0, .2, .2, .2, SKIN);
    return b;
  }

  // ---------- carro AE86 (branco com faixa preta) ----------
  function wheelMesh(b, x, spinOut) {
    const n = 10, R = .38, W = .22, k = x > 0 ? 1 : -1;
    const P = (i, r, xx) => { const a = i / n * Math.PI * 2; return [xx, Math.sin(a) * r, Math.cos(a) * r]; };
    for (let i = 0; i < n; i++) {
      const j = i + 1, s = shade(hex("#1c1722"), .8 + (i % 2) * .25);
      b.quad(P(i, R, -W/2), P(i, R, W/2), P(j, R, W/2), P(j, R, -W/2), s);
      const o = k * W / 2;
      const rimC = i % 2 ? "#b8afc8" : "#8f86a2";
      if (k > 0) b.tri([o,0,0], P(j, R * .72, o), P(i, R * .72, o), rimC); else b.tri([o,0,0], P(i, R * .72, o), P(j, R * .72, o), rimC);
      if (k > 0) b.quad(P(i, R * .72, o), P(j, R * .72, o), P(j, R, o), P(i, R, o), "#2a2234"); else b.quad(P(j, R * .72, o), P(i, R * .72, o), P(i, R, o), P(j, R, o), "#2a2234");
    }
  }
  function buildCar(accentHex) {
    const g = new Builder(), WHITE = "#f6f2fa", BLACK = "#1f1a26", GLASS = "#2a3350", acc = accentHex || "#ff6fc3";
    // saia/inferior preta + faixa lateral
    g.box(0, .52, 0, 1.78, .34, 4.2, BLACK);
    g.box(0, .86, -.1, 1.8, .38, 3.9, WHITE);
    g.box(0, .74, 0, 1.84, .06, 3.0, acc, { emis: .35 });
    g.ctr = [0, 1.0, -.3]; // faces voltadas para fora do centro da cabine
    // capô inclinado
    const hy0 = 1.05, hy1 = .93, hz0 = .85, hz1 = 2.05, hw = .88;
    g.quad([-hw, hy0, hz0], [-hw, hy1, hz1], [hw, hy1, hz1], [hw, hy0, hz0], WHITE);
    g.quad([-hw, hy1, hz1], [-hw, .69, hz1 + .06], [hw, .69, hz1 + .06], [hw, hy1, hz1], WHITE);
    g.ctr = null;
    g.box(0, .9, -2.0, 1.7, .5, .24, WHITE); // traseira
    g.box(0, .66, 2.12, 1.76, .3, .16, BLACK); // para-choque
    g.box(0, .66, -2.12, 1.76, .3, .16, BLACK);
    // faróis (retráteis) e lanternas
    g.box(-.6, .98, 2.02, .48, .2, .12, "#fff6cf", { emis: .9 }); g.box(.6, .98, 2.02, .48, .2, .12, "#fff6cf", { emis: .9 });
    g.box(-.72, .6, 2.22, .26, .1, .06, "#ffb347", { emis: .8 }); g.box(.72, .6, 2.22, .26, .1, .06, "#ffb347", { emis: .8 });
    g.box(-.55, .9, -2.14, .6, .2, .05, "#ff3b45", { emis: .85 }); g.box(.55, .9, -2.14, .6, .2, .05, "#ff3b45", { emis: .85 });
    g.box(0, .62, 2.22, .5, .14, .04, "#e9e4ef"); g.box(0, .66, -2.22, .5, .14, .04, "#e9e4ef");
    g.box(0, 1.13, -2.05, 1.5, .06, .3, BLACK); // aerofólio pequeno
    // cabine (vidros) — trapézio
    g.ctr = [0, 1.2, -.3];
    const bz0 = -1.45, bz1 = .9, tz0 = -.95, tz1 = .3, by = 1.05, ty = 1.52, bw = .86, tw = .74;
    const V = (x, y, z) => [x, y, z];
    g.quad(V(-bw,by,bz1), V(-tw,ty,tz1), V(tw,ty,tz1), V(bw,by,bz1), GLASS, .12);            // para-brisa
    g.quad(V(bw,by,bz0), V(tw,ty,tz0), V(-tw,ty,tz0), V(-bw,by,bz0), GLASS, .1);              // vidro traseiro
    g.quad(V(bw,by,bz1), V(tw,ty,tz1), V(tw,ty,tz0), V(bw,by,bz0), GLASS, .1);                // lateral D
    g.quad(V(-bw,by,bz0), V(-tw,ty,tz0), V(-tw,ty,tz1), V(-bw,by,bz1), GLASS, .1);            // lateral E
    g.quad(V(-tw,ty,tz1), V(-tw,ty,tz0), V(tw,ty,tz0), V(tw,ty,tz1), WHITE);                  // teto
    // colunas brancas
    for (const sx of [-1, 1]) {
      g.quad(V(sx*bw,by,bz1), V(sx*tw,ty,tz1), V(sx*(tw+.02),ty,tz1-.12), V(sx*(bw+.02),by,bz1-.16), WHITE);
      g.quad(V(sx*bw,by,-.35), V(sx*tw,ty,-.35), V(sx*tw,ty,-.5), V(sx*bw,by,-.5), WHITE);
      g.quad(V(sx*bw,by,bz0), V(sx*tw,ty,tz0), V(sx*tw,ty,tz0+.14), V(sx*bw,by,bz0+.18), WHITE);
    }
    g.ctr = null;
    // retrovisores, maçanetas, escapamento
    g.box(-.98, 1.08, .75, .14, .12, .22, BLACK); g.box(.98, 1.08, .75, .14, .12, .22, BLACK);
    g.box(.5, .5, -2.18, .14, .14, .24, "#4a4452");
    // interior (assento e painel)
    const cab = new Builder();
    cab.box(0, 1.08, .55, 1.4, .28, .5, "#15101c"); cab.box(0, 1.0, -.4, .8, .3, .5, "#241a32"); cab.box(0, .98, -1.1, 1.4, .24, .4, "#15101c");
    const wheel = new Builder();
    wheel.box(0, 0, 0, .46, .06, .06, "#15101c"); wheel.box(0, 0, 0, .06, .46, .06, "#15101c");
    wheel.cyl(0, -.03, 0, .27, .27, .06, 8, "#15101c", { open: true });
    return { body: g, cab, wheel };
  }

  const cars = {
    ae86(gfx, id) {
      const gl = gfx.gl, c = CHARACTERS[id];
      const parts = buildCar(c.accent);
      const root = new Node();
      const body = root.add(new Node(parts.body.build(gl))); const cab = body.add(new Node(parts.cab.build(gl)));
      // rodas (mesh compartilhado por lado)
      const wm = {}; for (const sx of [-1, 1]) { const b = new Builder(); wheelMesh(b, sx); wm[sx] = b.build(gl); }
      const wheels = [[-1, 1.28], [1, 1.28], [-1, -1.3], [1, -1.3]].map(([sx, z], i) => { const n = body.add(new Node(wm[sx])); n.p = [sx * .94, .38, z]; n.front = i < 2; return n; });
      // sombra e brilho do assoalho são desenhados pelo renderizador da corrida
      // piloto
      const driver = body.add(new Node());
      driver.p = [0, 0, -.2];
      const torso = driver.add(new Node(buildTorso(id).build(gl))); torso.p = [0, 1.28, -.05];
      const head = driver.add(new Node(buildHead(id).build(gl))); head.p = [0, 2.1, .05]; head.s = 1.3;
      const am = buildArm(id).build(gl);
      const armL = torso.add(new Node(am)); armL.p = [-.56, .3, .02];
      const armR = torso.add(new Node(am)); armR.p = [.56, .3, .02];
      const sw = body.add(new Node(parts.wheel.build(gl))); sw.p = [0, 1.18, .5]; sw.r = [-1.0, 0, 0];
      return { root, body, driver, torso, head, armL, armR, wheels, sw, id };
    }
  };

  // Animação do piloto: dirigindo ou comemorando.
  // rotação na ordem do motor (Y · X · Z) e a sua inversa — usadas para pôr as mãos no volante
  const rotE = ([rx, ry, rz]) => {
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    const m = [cy*cz + sy*sx*sz, -cy*sz + sy*sx*cz, sy*cx, cx*sz, cx*cz, -sx, -sy*cz + cy*sx*sz, sy*sz + cy*sx*cz, cy*cx];
    return p => [m[0]*p[0] + m[1]*p[1] + m[2]*p[2], m[3]*p[0] + m[4]*p[1] + m[5]*p[2], m[6]*p[0] + m[7]*p[1] + m[8]*p[2]];
  };
  const rotInv = ([rx, ry, rz]) => {
    const A = rotE([0, 0, -rz]), B = rotE([-rx, 0, 0]), C = rotE([0, -ry, 0]);
    return p => A(B(C(p)));
  };
  const v3 = { add: (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]], sub, mul: (a, k) => [a[0]*k, a[1]*k, a[2]*k], dot: (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2], len: a => Math.hypot(a[0], a[1], a[2]), nrm: norm };
  // direção (no referencial do pai) → rotações X e Z do braço que pende para -y
  const aimArm = d => [Math.atan2(-d[2], -d[1]), 0, Math.asin(Math.max(-1, Math.min(1, d[0])))].map((v, i) => (i === 0 ? v : v));
  // IK de dois ossos: ombro S, alvo T, comprimentos Lu e Lf, "polo" indica para onde o cotovelo aponta
  function twoBone(S, T, Lu, Lf, pole) {
    let v = sub(T, S), d = v3.len(v); const max = Lu + Lf - .004, min = Math.abs(Lu - Lf) + .03;
    if (d > max) { T = v3.add(S, v3.mul(v, max / d)); v = sub(T, S); d = max; } else if (d < min) { d = min; }
    const u = v3.mul(v, 1 / (v3.len(v) || 1)), a = (Lu*Lu - Lf*Lf + d*d) / (2*d), h = Math.sqrt(Math.max(0, Lu*Lu - a*a));
    let q = sub(pole, v3.mul(u, v3.dot(pole, u))); if (v3.len(q) < 1e-4) q = [0, -1, 0]; q = norm(q);
    const E = v3.add(v3.add(S, v3.mul(u, a)), v3.mul(q, h));
    return { E, T };
  }
  function poseDriver(car, o) {
    const t = o.t || 0, steer = o.steer || 0, cel = o.celebrate || 0;
    // Cabeça: usa "cel", no ritmo de sempre. Braços e corpo: usam "kb", que sobe devagar e com partida suave (celebrateBody),
    // e balançam num ritmo bem mais lento e redondo (sem o "quique" seco do valor absoluto do seno).
    const cb = clamp01(o.celebrateBody ?? cel), kb = cb * cb * (3 - 2 * cb), wv = t * 3.6;
    const drive = 1 - cel, driveB = 1 - kb, rig = car.rig;
    car.sw.r = [-2.75, 0, -steer * 1.6 * driveB + Math.sin(wv) * .08 * kb];
    const bob = Math.sin(t * 8) * .05 * cel;
    car.torso.p = [0, (car.ty ?? 1.28) + kb * .35 + (1 - Math.cos(wv)) * .055 * kb, rig ? rig.tz : -.05];
    car.torso.r = [-.05 * driveB - o.pitch * .5, 0, -steer * .12 * driveB + Math.sin(t * 2.4) * .06 * kb];
    car.head.r = [(o.pitch || 0) * .6 + Math.sin(t * 7) * .06 * cel, -steer * .25 * drive + Math.sin(t * 4) * .25 * cel, -steer * .18 * drive + Math.sin(t * 5 + 1) * .12 * cel];
    car.head.p = [0, (car.hy ?? 2.14) + bob, car.hz ?? .05];
    if (!rig) {   // modelos antigos: braço reto
      const rise = -1.25 - (Math.PI - 1.25) * kb;
      car.armL.r = [rise + Math.sin(wv) * .25 * kb, 0, .12 * driveB - (.35 + Math.sin(wv) * .3) * kb];
      car.armR.r = [rise + Math.sin(wv + 2) * .25 * kb, 0, -.12 * driveB + (.35 + Math.sin(wv + 2) * .3) * kb];
      car.armL.r[0] -= steer * .3 * driveB; car.armR.r[0] += steer * .3 * driveB;
      return;
    }
    // braços com cotovelo: as mãos acompanham o aro do volante; ao comemorar, sobem acenando
    const Rt = rotE(car.torso.r), Rti = rotInv(car.torso.r), Rw = rotE(car.sw.r), wc = [0, rig.swY, rig.swZ - rig.dz];
    for (const side of [-1, 1]) {
      const arm = side < 0 ? car.armL : car.armR, fo = side < 0 ? car.foreL : car.foreR;
      const S = v3.add(car.torso.p, Rt([side * rig.sh[0], rig.sh[1], rig.sh[2]]));
      const g = rig.grip * D2R, hand = v3.add(wc, Rw([side * rig.swR * Math.cos(g), -rig.swR * Math.sin(g), .02]));
      const wave = [side * (.64 + Math.sin(wv + side) * .07), .36 + Math.sin(wv + side * 2) * .17, .05 + Math.sin(wv + side) * .04];   // braços em "V" para fora da cabeça (a cabeça é maior que o tronco), acenando devagar
      const T = [0, 1, 2].map(i => hand[i] + (v3.add(S, wave)[i] - hand[i]) * kb);
      const { E, T: T2 } = twoBone(S, T, rig.Lu, rig.Lf, [side * .9, -1, -.45]);
      const dU = norm(sub(E, S)), dF = norm(sub(T2, E));
      const ru = aimArm(Rti(dU)); arm.r = ru;
      const dFl = rotInv(ru)(Rti(dF)); fo.r = aimArm(dFl);
    }
  }
  const D2R = Math.PI / 180, clamp01 = v => Math.max(0, Math.min(1, v));

  window.Models = { Node, CHARACTERS, cars, poseDriver, ORDER: ["lilly", "sofi", "yuki", "aeris"] };
})();
