/* IZAKAYA RACERS — os quatro carros no estilo Nintendo 64 (ver m64.js).
   Cada carro é uma carroceria feita por seções (lofting) com poucas facetas grandes e normais suaves, caixas de roda
   recortadas, vidros translúcidos com brilho, rodas com disco de freio e interior (banco, painel, volante).
   Medidas tiradas das artes de referência: roda Ø .84, AE86 com ~6 diâmetros de comprimento e ~3,4 de largura.
   Registra Models.cars.{ae86, challenger, rx7, wrx}. */
(() => {
  const M = window.M64, { SM, rbox, ell, tube, loft, fan, disc, bodyLoft, cockpit, windshield, seat, refine, archZs, wheelWell, assemble, carAO, GLASS, add, mul, sh, clamp, circ, lerpSt } = M;

  // ---------- utilidades comuns ----------
  // seção transversal: pts(s) → meia-seção [x,y] do centro de baixo ao centro de cima; b = índice da cintura
  function mkRing(Mh, b, pts) {
    const ring = s => { const R = pts(s), P = R.map(p => [p[0], p[1]]); for (let i = R.length - 2; i >= 1; i--) P.push([-R[i][0], R[i][1]]); return P; };
    const skip = []; for (let j = b; j <= 2 * Mh - 3 - b; j++) skip.push(j);
    const J = []; for (let h = 2; h < b; h++) { J.push(h); J.push(2 * Mh - 2 - h); }
    const hj = j => (j <= Mh - 2 ? j : 2 * Mh - 3 - j);          // segmento → segmento equivalente do lado +x
    return { ring, skip, J, hj };
  }
  // tabela de estações: [z, w, yb, yw, yt, tw, bw, cr]
  const stations = rows => rows.map(([z, w, yb, yw, yt, tw, bw, cr]) => ({ z, w, yb, yw, yt, tw, bw, cr: cr ?? .04, ys: yb + .2 }));
  // faixa vertical fina na lateral (portas, frisos): caixa rasa colada à lateral em x = ±X
  const sideStrip = (sm, X, y, z, h, d, col, t = .016) => { for (const s of [-1, 1]) rbox(sm, [s * X, y, z], [t, h, d], col, t * .4, { emis: -.1 }); };
  // espelho retrovisor: haste + caixa
  function mirror(sm, s, x, y, z, col, o = {}) {
    const w = o.w ?? .26, h = o.h ?? .19, d = o.d ?? .13;
    tube(sm, [[s * (x - .3), y - .1, z + .08], [s * (x - .12), y - .02, z + .02]], .035, col, { seg: 5, capS: .3, capE: .3 });
    rbox(sm, [s * x, y, z], [w, h, d], col, .05, { emis: -.35 });
    rbox(sm, [s * x, y, z - d * .5 - .004], [w * .86, h * .82, .012], sh(col, 1.6), .01, { emis: -.8 });
  }
  // farol/lanterna: moldura + lente (a lente é autoiluminada)
  function lamp(sm, x, y, z, w, h, d, frame, lens, e = .6, r = .05) {
    rbox(sm, [x, y, z], [w, h, d], frame, r, { emis: -.25 });
    rbox(sm, [x, y, z + d / 2 + .004], [w * .78, h * .8, .03], lens, r * .5, { emis: e });
  }
  // x da lateral num dado y (a parte de cima da lateral entra em direção ao centro: "tumblehome")
  const sideX = (y, w, bw, yw, y0 = .93) => (y <= y0 ? w : w + (bw - w) * clamp((y - y0) / (yw - y0), 0, 1));
  // fio fino de junta de porta que acompanha a lateral (de y0 até a cintura)
  function doorLine(sm, z, w, bw, yw, col, y0 = .66, r = .011) {
    for (const s of [-1, 1]) tube(sm, [[s * (w + .006), y0, z], [s * (w + .006), .93, z], [s * (sideX(1.12, w, bw, yw) + .006), 1.12, z], [s * (bw + .006), yw - .01, z]], r, col, { seg: 4, capS: .3, capE: .3, emis: -.05 });
  }

  // ======================================================================== AE86 Trueno (Lilly)
  function ae86(gfx, id) {
    const gl = gfx.gl, sm = new SM(), WH = "#e3e0ec", BK = "#2a2430", DK = "#17131d", INT = "#2a2230", CR = "#cfcad9", GL = "#1d2a40";
    const yh = z => 1.0 + .2422 * (2.46 - z);                         // linha do capô (borda dianteira 1.0 → cowl 1.39 em z=.85)
    const ST = stations([
      [2.46, 1.00, .36, .92, .99, .72, .96, .02], [2.43, 1.20, .28, .94, 1.0, .84, 1.12, .03], [2.37, 1.34, .24, .96, 1.01, .94, 1.24, .04],
      [2.25, 1.41, .22, .99, 1.04, 1.0, 1.31, .05], [2.0, 1.42, .22, yh(2.0) - .06, yh(2.0), 1.02, 1.34, .05], [1.5, 1.42, .22, yh(1.5) - .06, yh(1.5), 1.03, 1.33, .05],
      [1.0, 1.42, .22, 1.3, yh(1.0), 1.02, 1.28, .05], [.85, 1.42, .22, 1.33, 1.39, 1.0, 1.25, .04],
      [.5, 1.42, .22, 1.33, 1.38, .98, 1.25, .03], [-.68, 1.42, .22, 1.33, 1.36, .96, 1.25, .03], [-1.3, 1.42, .22, 1.34, 1.35, .96, 1.24, .03], [-2.0, 1.42, .22, 1.35, 1.4, .98, 1.22, .03],
      [-2.14, 1.42, .24, 1.36, 1.46, 1.0, 1.22, .03], [-2.35, 1.42, .24, 1.36, 1.48, .98, 1.22, .03], [-2.5, 1.38, .26, 1.34, 1.48, .94, 1.2, .03],
      [-2.56, 1.3, .3, 1.3, 1.47, .86, 1.14, .02], [-2.59, 1.14, .36, 1.26, 1.45, .74, 1.06, .02]]);
    const ZW = [1.365, -1.365], AR = .56, st = refine(ST, [...archZs(ZW[0], AR, 10), ...archZs(ZW[1], AR, 10)]);
    const b = 10, Mh = 14, rg = mkRing(Mh, b, s => {
      const w = s.w, xin = Math.min(.86, w * .78), bw = s.bw, c = y => Math.min(y, s.yw - .03), mx = w + (bw - w) * .55, my = c(.93) + (s.yw - c(.93)) * .55, sp = [bw - (bw - s.tw) * .5, s.yw + (s.yt - s.yw) * .7];
      return [[0, s.yb], [xin, s.yb], [w * .94, s.yb + .035], [w * .99, s.yb + .13], [w, c(.5)], [w, c(.66)], [w, c(.73)], [w, c(.8)], [w, c(.93)], [mx, my], [bw, s.yw], sp, [s.tw, s.yt], [0, s.yt + s.cr]];
    });
    // cores por faixa: rocker preto, friso branco fino, friso preto fino, porta branca
    const band = y => (y < .66 ? BK : y < .73 ? WH : y < .8 ? BK : WH);
    bodyLoft(sm, st, { ring: rg.ring, skip: rg.skip, open: [-.68, .85], capA: BK, capB: BK, arch: { z: ZW, R: AR, yc: .42, J: rg.J }, emis: -.32,
      col: (j, p, i) => { const h = rg.hj(j); return h <= 3 ? BK : h <= 8 ? (p[2] > 2.3 || p[2] < -2.3 ? (p[1] < .8 ? BK : WH) : band(p[1])) : WH; } });
    cockpit(sm, st, -.68, .85, { yf: .5, rim: WH, dark: INT });
    for (const s of [-1, 1]) for (const zc of ZW) wheelWell(sm, s, s * 0 + 1.42, zc, .42, AR, .22, { depth: .62 });
    // ---- cabine traseira: teto, colunas, vidros laterais escuros, vidro do hatch ----
    {
      const Z = [-.68, -.8, -1.27, -1.75, -2.14], RY = [1.94, 1.94, 1.94, 1.686, 1.48], BWd = [1.25, 1.25, 1.24, 1.21, 1.18], TW = [.86, .86, .85, .83, .8], tb = .16, tt = .86;
      const rings = Z.map((z, i) => { const wl = t => [BWd[i] + (TW[i] - BWd[i]) * t, 1.33 + (RY[i] - 1.33) * t]; const P = [0, tb, tt, 1].map(wl); return [[-P[0][0], P[0][1], z], [-P[1][0], P[1][1], z], [-P[2][0], P[2][1], z], [-P[3][0], P[3][1], z], [P[3][0], P[3][1], z], [P[2][0], P[2][1], z], [P[1][0], P[1][1], z], [P[0][0], P[0][1], z]]; });
      loft(sm, rings, (i, j) => (j === 1 || j === 5 ? (i >= 1 && i <= 2 ? GL : WH) : j === 3 ? (i >= 2 ? GL : WH) : WH), { open: true, capA: INT, capB: WH, inside: [0, 1.55, -1.4], emis: -.7 });
      // moldura preta fina ao redor do vidro do hatch e das janelas laterais
      for (const s of [-1, 1]) tube(sm, [[s * 1.2, 1.4, -.82], [s * .87, 1.86, -.83], [s * .86, 1.88, -1.26], [s * .8, 1.54, -2.1]], .025, DK, { seg: 4, capS: .3, capE: .3, emis: -.2 });
    }
    // ---- para-brisa e colunas A ----
    windshield(sm, { zb: .85, yb: 1.39, zt: .26, yt: 1.94, wb: 1.1, wt: .88, frame: WH, t: .05 });
    // ---- frente: faróis retráteis erguidos, faixa da grade, friso branco, piscas, placa ----
    for (const s of [-1, 1]) {
      lamp(sm, s * .9, .95, 2.33, .54, .36, .34, DK, "#fff0c8", .7, .05);
      rbox(sm, [s * 1.06, .58, 2.46], [.3, .13, .05], "#ffa63a", .02, { emis: .8 });                    // pisca
      rbox(sm, [s * 1.425, .84, 2.1], [.03, .08, .2], "#ffa63a", .015, { emis: .6 });                      // pisca lateral
      mirror(sm, s, 1.5, 1.5, .55, DK);
      for (const zc of ZW) { /* lábio do arco já feito em wheelWell */ }
    }
    rbox(sm, [0, .74, 2.46], [2.3, .1, .09], WH, .04, { emis: -.3 });                                     // friso branco do para-choque
    rbox(sm, [0, .86, 2.465], [1.15, .1, .04], "#3a3342", .02);                                           // grade
    rbox(sm, [0, .87, 2.49], [.42, .05, .02], "#d9d6e2", .01, { emis: -.6 });                              // emblema TRUENO
    rbox(sm, [0, .46, 2.48], [.64, .22, .035], "#f1eef6", .02, { emis: -.2 }); rbox(sm, [0, .62, 2.49], [.36, .04, .02], "#d9d6e2", .01);   // placa e legenda
    rbox(sm, [0, .27, 2.4], [1.9, .1, .22], DK, .04);                                                      // lábio inferior
    // ---- traseira ----
    rbox(sm, [0, 1.34, -2.6], [2.26, .26, .05], WH, .04, { emis: -.3 }); rbox(sm, [0, 1.04, -2.6], [2.3, .34, .06], DK, .03);
    for (const s of [-1, 1]) { rbox(sm, [s * .8, 1.02, -2.64], [.78, .24, .04], "#e83a46", .02, { emis: .85 }); rbox(sm, [s * .8, 1.18, -2.645], [.78, .06, .03], "#ff9a3a", .01, { emis: .8 }); rbox(sm, [s * 1.2, .98, -2.64], [.18, .14, .04], "#ffd2a0", .02, { emis: .5 }); }
    rbox(sm, [0, 1.04, -2.64], [.62, .2, .03], "#f1eef6", .02, { emis: -.2 });
    rbox(sm, [0, .77, -2.6], [2.26, .2, .05], WH, .04, { emis: -.3 });
    rbox(sm, [0, 1.5, -2.5], [1.5, .06, .26], WH, .03, { emis: -.3 });                                    // lábio do aerofólio
    const EX = [[.7, .3, -2.75]];                                                                       // pontas dos escapamentos (o turbo sai só daqui)
    for (const e of EX) tube(sm, [[e[0], e[1], e[2] + .35], e], .06, CR, { seg: 7, emis: -.5 });          // escapamento
    // ---- detalhes laterais ----
    doorLine(sm, .45, 1.42, 1.25, 1.33, "#3b3544"); doorLine(sm, -.68, 1.42, 1.25, 1.33, "#3b3544");
    for (const s of [-1, 1]) rbox(sm, [s * (sideX(1.16, 1.42, 1.25, 1.33) + .012), 1.16, -.36], [.03, .05, .22], DK, .015);   // maçanetas
    // ---- interior ----
    seat(sm, 0, -.3, "#2c2634", "#403852", { w: 1.0 });
    rbox(sm, [0, 1.17, .55], [2.3, .26, .6], INT, .08, { emis: -.15 }); rbox(sm, [0, 1.36, .4], [.7, .2, .34], DK, .06, { emis: -.15 }); rbox(sm, [0, .95, .2], [.5, .4, .5], DK, .06);
    tube(sm, [[0, 1.36, .4], [0, 1.5, .14]], .05, DK, { seg: 6 });                                        // coluna de direção
    return assemble(gl, id, { sm, post: carAO(ZW, 1.14, .42), wheel: { R: .42, W: .5, rimK: .72, rim: "#c3c1cc", lip: "#dcdae4", dark: "#26212c", disc: "#7b7888", spokes: 8, sw: .08, hub: "#dcdae4", tire: "#27222d" }, wf: ZW[0], wr: ZW[1], wx: 1.14, ex: EX,
      drv: { z: -.55, ty: 1.42, tz: .2, hy: 2.7, hz: -.1, hs: 1.18, sx: .46, sy: .3, sz: .02 }, steer: { y: 1.5, z: .14, r: .34 } });
  }

  // ======================================================================== Dodge Challenger 1970 conversível (Sofi)
  function challenger(gfx, id) {
    const gl = gfx.gl, sm = new SM(), BD = "#27272d", LO = "#3d3d45", BK = "#16151a", CH = "#d6dae2", INT = "#25222a", RED = "#e8283c", DK = "#1c1822";
    const yh = z => 1.05 + .27 * clamp((2.62 - z) / 2.0, 0, 1);
    const ST = stations([
      [2.68, 1.12, .46, 1.0, 1.03, .84, 1.05, .02], [2.64, 1.3, .4, 1.02, 1.05, .96, 1.22, .03], [2.55, 1.42, .34, 1.04, 1.06, 1.08, 1.34, .04],
      [2.3, 1.46, .32, yh(2.3) - .05, yh(2.3) - .02, 1.14, 1.4, .05], [1.8, 1.46, .3, yh(1.8) - .05, yh(1.8) - .02, 1.16, 1.4, .05], [1.2, 1.46, .3, yh(1.2) - .04, yh(1.2) - .01, 1.16, 1.4, .05],
      [.62, 1.46, .3, 1.3, 1.33, 1.12, 1.37, .04], [-.2, 1.44, .3, 1.3, 1.33, 1.06, 1.33, .03], [-1.05, 1.44, .3, 1.32, 1.36, 1.08, 1.34, .03],
      [-1.6, 1.47, .3, 1.38, 1.44, 1.14, 1.38, .04], [-2.3, 1.47, .3, 1.44, 1.52, 1.16, 1.4, .04], [-2.7, 1.4, .34, 1.45, 1.52, 1.1, 1.34, .03],
      [-2.85, 1.26, .4, 1.4, 1.5, .96, 1.2, .02], [-2.9, 1.1, .46, 1.34, 1.46, .8, 1.08, .02]]);
    const ZW = [1.615, -1.615], AR = .58, st = refine(ST, [...archZs(ZW[0], AR, 10), ...archZs(ZW[1], AR, 10)]);
    const Mh = 11, b = 7, rg = mkRing(Mh, b, s => {
      const w = s.w, xin = Math.min(.9, w * .78), bw = s.bw, c = y => Math.min(y, s.yw - .03), sp = [bw - (bw - s.tw) * .5, s.yw + (s.yt - s.yw) * .7];
      return [[0, s.yb], [xin, s.yb], [w * .94, s.yb + .05], [w, s.yb + .22], [w, c(.82)], [w, c(.95)], [w + (bw - w) * .5, c(.95) + (s.yw - c(.95)) * .5], [bw, s.yw], sp, [s.tw, s.yt], [0, s.yt + s.cr]];
    });
    bodyLoft(sm, st, { ring: rg.ring, skip: rg.skip, open: [-1.05, .62], capA: BK, capB: BK, arch: { z: ZW, R: AR, yc: .43, J: rg.J }, emis: -.28,
      col: (j, p) => { const h = rg.hj(j); return h <= 3 ? LO : h <= 5 ? (p[1] < .84 ? LO : BD) : BD; } });
    cockpit(sm, st, -1.05, .62, { yf: .5, rim: "#37333f", dark: INT });
    for (const s of [-1, 1]) for (const zc of ZW) wheelWell(sm, s, 1.46, zc, .43, AR, .3, { depth: .6 });
    windshield(sm, { zb: .62, yb: 1.32, zt: .05, yt: 1.77, wb: 1.14, wt: .96, frame: CH, t: .04 });
    // capô: entrada de ar prateada com venezianas
    rbox(sm, [0, yh(1.55) + .05, 1.55], [.7, .1, .78], "#9fa4b2", .05, { emis: -.5, rot: [.05, 0, 0] });
    for (const z of [1.34, 1.52, 1.7]) rbox(sm, [0, yh(1.55) + .105, z], [.5, .02, .07], BK, .008);
    rbox(sm, [0, yh(1.9) + .06, 1.96], [.58, .05, .03], BK, .01);
    // frente: grade, quatro faróis redondos, para-choque cromado com as pontas voltando
    rbox(sm, [0, .96, 2.67], [1.7, .3, .07], BK, .04); rbox(sm, [0, .96, 2.7], [1.78, .34, .03], CH, .015, { emis: -.6 }); rbox(sm, [0, .96, 2.71], [1.62, .26, .03], BK, .012);
    for (const y of [.9, .98]) rbox(sm, [0, y, 2.725], [1.5, .02, .015], "#4a4752", .005);
    rbox(sm, [.5, 1.0, 2.73], [.44, .05, .02], "#c8ccd6", .01, { emis: .15 });                                 // "Challenger"
    for (const s of [-1, 1]) for (const x of [.93, 1.22]) {
      disc(sm, [s * x, .99, 2.71], [0, 0, 1], .15, "#fff0a8", { seg: 14, emis: .9 });
      tube(sm, Array.from({ length: 16 }, (_, k) => { const a = k / 16 * Math.PI * 2; return [s * x + Math.cos(a) * .165, .99 + Math.sin(a) * .165, 2.7]; }), .028, CH, { seg: 5, closed: true, emis: -.7 });
    }
    tube(sm, [[-1.46, .66, 2.2], [-1.4, .66, 2.55], [-1.2, .66, 2.76], [1.2, .66, 2.76], [1.4, .66, 2.55], [1.46, .66, 2.2]], .07, CH, { seg: 6, capS: .5, capE: .5, emis: -.7 });
    rbox(sm, [0, .43, 2.74], [.62, .21, .03], "#ece9f2", .02, { emis: -.15 }); rbox(sm, [0, .4, 2.62], [1.9, .16, .14], DK, .05);
    for (const s of [-1, 1]) { disc(sm, [s * 1.1, .48, 2.76], [0, 0, 1], .06, "#ffa63a", { seg: 10, emis: .9 }); mirror(sm, s, 1.4, 1.4, .46, CH, { w: .16, h: .12, d: .12 }); }
    // lateral
    doorLine(sm, .5, 1.46, 1.37, 1.3, "#14111a", .86); doorLine(sm, -.85, 1.44, 1.34, 1.32, "#14111a", .86);
    for (const s of [-1, 1]) rbox(sm, [s * (sideX(1.12, 1.44, 1.34, 1.32, .95) + .01), 1.12, -.35], [.03, .045, .24], CH, .015, { emis: -.6 });
    // traseira: faixa de lanternas, para-choque cromado, escapamento duplo, painel do vidro traseiro
    rbox(sm, [0, 1.12, -2.9], [2.5, .34, .06], DK, .03); rbox(sm, [0, 1.1, -2.94], [2.3, .15, .04], RED, .02, { emis: .85 }); rbox(sm, [0, 1.1, -2.945], [.5, .15, .04], "#b9bcc7", .02, { emis: -.4 });
    tube(sm, [[-1.4, .66, -2.5], [-1.3, .66, -2.78], [-1.1, .66, -2.96], [1.1, .66, -2.96], [1.3, .66, -2.78], [1.4, .66, -2.5]], .07, CH, { seg: 6, capS: .5, capE: .5, emis: -.7 });
    rbox(sm, [0, .82, -2.94], [.62, .2, .03], "#ece9f2", .02, { emis: -.15 });
    const EX = [[-.8, .4, -3.08], [.8, .4, -3.08]];
    for (const e of EX) tube(sm, [[e[0], e[1], e[2] + .33], e], .06, CH, { seg: 7, emis: -.7 });
    rbox(sm, [0, 1.55, -1.6], [1.96, .04, 1.2], "#44444c", .015, { emis: -.4 }); rbox(sm, [0, 1.575, -1.6], [1.72, .014, .98], "#15141b", .006, { emis: -.85 });
    // interior
    seat(sm, 0, -.4, "#26202b", "#3a3144", { w: 1.05 });
    rbox(sm, [0, 1.16, .34], [2.35, .26, .55], INT, .08, { emis: -.12 }); rbox(sm, [0, 1.36, .22], [.8, .18, .3], BK, .06); rbox(sm, [0, .95, .0], [.5, .4, .5], BK, .06);
    tube(sm, [[0, 1.34, .22], [0, 1.44, .06]], .05, BK, { seg: 6 });
    return assemble(gl, id, { sm, post: carAO(ZW, 1.2, .43), wheel: { R: .43, W: .52, rimK: .62, rim: "#b9bcc7", lip: "#e4e6ee", dark: "#25212b", disc: "#7b7888", spokes: 5, sw: .14, hub: "#e4e6ee", tire: "#26212b" }, wf: ZW[0], wr: ZW[1], wx: 1.2, ex: EX,
      drv: { z: -.6, ty: 1.4, tz: .2, hy: 2.66, hz: -.1, hs: 1.18, sx: .46, sy: .3, sz: .02 }, steer: { y: 1.46, z: .08, r: .34 } });
  }

  // ======================================================================== Mazda RX-7 FD targa (Yuki)
  function rx7(gfx, id) {
    const gl = gfx.gl, sm = new SM(), WH = "#e4e2ec", BK = "#1b1720", DK = "#14111a", INT = "#2a2230", CR = "#d4d0dc", RED = "#ff3347", BG = "#86a4d8";
    const yh = z => .8 + .25 * clamp((2.38 - z) / 1.88, 0, 1);
    const ST = stations([
      [2.38, 1.0, .3, .74, .8, .62, .9, .02], [2.34, 1.2, .26, .78, .82, .74, 1.06, .03], [2.25, 1.32, .24, .82, .86, .84, 1.17, .04],
      [2.0, 1.38, .22, yh(2.0) - .06, yh(2.0), .92, 1.22, .06], [1.4, 1.4, .22, yh(1.4) - .06, yh(1.4), .94, 1.24, .06], [.5, 1.4, .22, 1.03, 1.08, .96, 1.24, .05],
      [-.2, 1.4, .22, 1.05, 1.07, .98, 1.25, .03], [-.95, 1.4, .22, 1.06, 1.1, .96, 1.24, .03], [-1.5, 1.42, .22, 1.08, 1.14, .94, 1.22, .03],
      [-2.1, 1.42, .22, 1.1, 1.16, .92, 1.2, .03], [-2.5, 1.37, .26, 1.1, 1.15, .88, 1.16, .03], [-2.58, 1.28, .3, 1.08, 1.12, .8, 1.1, .02], [-2.6, 1.1, .34, 1.04, 1.08, .7, 1.0, .02]]);
    const ZW = [1.385, -1.385], AR = .54, st = refine(ST, [...archZs(ZW[0], AR, 10), ...archZs(ZW[1], AR, 10)]);
    const Mh = 11, b = 7, rg = mkRing(Mh, b, s => {
      const w = s.w, xin = Math.min(.86, w * .78), bw = s.bw, c = y => Math.min(y, s.yw - .03), sp = [bw - (bw - s.tw) * .5, s.yw + (s.yt - s.yw) * .7];
      return [[0, s.yb], [xin, s.yb], [w * .94, s.yb + .05], [w, s.yb + .17], [w, c(.4)], [w, c(.62)], [w + (bw - w) * .5, c(.62) + (s.yw - c(.62)) * .5], [bw, s.yw], sp, [s.tw, s.yt], [0, s.yt + s.cr]];
    });
    bodyLoft(sm, st, { ring: rg.ring, skip: rg.skip, open: [-.95, .5], capA: BK, capB: BK, arch: { z: ZW, R: AR, yc: .42, J: rg.J }, emis: -.34,
      col: (j, p) => { const h = rg.hj(j); return h <= 3 ? BK : WH; } });
    cockpit(sm, st, -.95, .5, { yf: .46, rim: WH, dark: INT });
    for (const s of [-1, 1]) for (const zc of ZW) wheelWell(sm, s, 1.42, zc, .42, AR, .22, { depth: .6 });
    windshield(sm, { zb: .5, yb: 1.05, zt: -.2, yt: 1.5, wb: 1.06, wt: .86, frame: WH, t: .05 });
    // barra targa + vidro traseiro em bolha (azulado)
    tube(sm, [[-1.02, 1.07, -.95], [-.9, 1.4, -.97], [.9, 1.4, -.97], [1.02, 1.07, -.95]], .06, WH, { seg: 6, capS: .3, capE: .3, emis: -.4 });
    {
      const Z = [-.95, -1.15, -1.55, -2.1], BWd = [1.18, 1.18, 1.2, 1.2], TWd = [.8, .66, .6, .74], RY = [1.38, 1.4, 1.3, 1.14];
      const rings = Z.map((z, i) => [[-BWd[i], 1.07, z], [-TWd[i], RY[i], z], [TWd[i], RY[i], z], [BWd[i], 1.07, z]]);
      loft(sm, rings, (i, j) => (j === 1 ? BG : WH), { open: true, capA: WH, capB: WH, inside: [0, 1.1, -1.5], emis: -.8 });
    }
    // frente: faróis erguidos (caixa preta com moldura branca), neblina, grande entrada de ar preta, spoiler
    for (const s of [-1, 1]) {
      rbox(sm, [s * .88, 1.0, 2.14], [.5, .24, .3], WH, .05, { emis: -.3 }); rbox(sm, [s * .88, 1.0, 2.296], [.4, .17, .03], BK, .02, { emis: -.8 });
      disc(sm, [s * .88, .56, 2.37], [0, 0, 1], .1, "#fff1cf", { seg: 12, emis: .85 }); tube(sm, Array.from({ length: 12 }, (_, k) => { const a = k / 12 * Math.PI * 2; return [s * .88 + Math.cos(a) * .11, .56 + Math.sin(a) * .11, 2.37]; }), .022, "#cfcad9", { seg: 5, closed: true });
      rbox(sm, [s * 1.12, .58, 2.28], [.14, .08, .06], "#ffa63a", .02, { emis: .8 });
      rbox(sm, [s * (1.41), .72, .75], [.03, .42, .36], "#8c8896", .02, { emis: -.3 }); rbox(sm, [s * 1.425, .72, .75], [.012, .34, .26], DK, .005);   // entrada lateral
      rbox(sm, [s * 1.44, .86, 1.82], [.03, .07, .16], "#ffa63a", .015, { emis: .6 });
      mirror(sm, s, 1.5, 1.14, .1, WH, { w: .3, h: .2, d: .15 });
      rbox(sm, [s * (sideX(.95, 1.4, 1.25, 1.05, .8) + .012), .98, -.5], [.03, .05, .2], DK, .015);
    }
    rbox(sm, [0, .5, 2.4], [1.3, .2, .06], DK, .04); rbox(sm, [0, .29, 2.33], [1.9, .05, .3], BK, .03);
    rbox(sm, [0, .83, 2.38], [.9, .04, .04], DK, .015);
    // traseira: painel preto com lanternas redondas, asa, para-choque
    rbox(sm, [0, 1.04, -2.6], [2.4, .3, .08], DK, .05);
    for (const s of [-1, 1]) for (const x of [.5, 1.0]) disc(sm, [s * x, 1.04, -2.65], [0, 0, -1], .11, RED, { seg: 12, emis: .9 });
    rbox(sm, [0, .62, -2.58], [.66, .14, .03], "#ece9f2", .02, { emis: -.15 }); rbox(sm, [0, .5, -2.52], [2.1, .08, .3], BK, .03);
    const EX = [[.6, .34, -2.72], [.8, .34, -2.72]];
    for (const e of EX) tube(sm, [[e[0], e[1], e[2] + .27], e], .05, CR, { seg: 7 });
    rbox(sm, [0, 1.42, -2.28], [2.1, .06, .5], WH, .03, { rot: [.1, 0, 0], emis: -.3 }); rbox(sm, [0, 1.35, -2.26], [2.0, .03, .46], BK, .01, { rot: [.1, 0, 0] });
    for (const s of [-1, 1]) { rbox(sm, [s * 1.08, 1.34, -2.3], [.05, .34, .54], WH, .02); tube(sm, [[s * .5, 1.12, -2.2], [s * .5, 1.4, -2.28]], .045, WH, { seg: 5 }); }
    // interior
    seat(sm, 0, -.6, "#26202b", "#3a3144", { w: 1.0, y: .6 });
    rbox(sm, [0, 1.02, .22], [2.1, .24, .52], INT, .08, { emis: -.12 }); rbox(sm, [0, 1.22, .06], [.7, .18, .28], DK, .06); rbox(sm, [0, .82, -.05], [.5, .4, .5], DK, .06);
    tube(sm, [[0, 1.2, .06], [0, 1.28, -.14]], .05, DK, { seg: 6 });
    return assemble(gl, id, { sm, post: carAO(ZW, 1.17, .42), wheel: { R: .42, W: .5, rimK: .68, rim: "#c9c7d3", lip: "#e2e0ea", dark: "#26212c", disc: "#8b8896", cal: "#e83040", calAt: .9, calW: .9, spokes: 5, sw: .12, hub: "#e2e0ea", tire: "#27222d" }, wf: ZW[0], wr: ZW[1], wx: 1.17, ex: EX,
      drv: { z: -.78, ty: 1.2, tz: .2, hy: 2.5, hz: -.1, hs: 1.18, sx: .46, sy: .3, sz: .02 }, steer: { y: 1.26, z: -.24, r: .34 } });
  }

  // ======================================================================== Subaru Impreza WRX STI (Aeris)
  function wrx(gfx, id) {
    const gl = gfx.gl, sm = new SM(), BL = "#4a76b3", BLd = "#35598c", CB = "#3b3e47", BK = "#17151c", CR = "#d4d8df", INT = "#262029", RED = "#ff3347", GL = "#1d2a40";
    const ZW = [1.51, -1.51], AR = .57;
    const ST = stations([
      [2.71, 1.0, .34, .9, .96, .74, .94, .02], [2.67, 1.2, .28, .93, .98, .88, 1.1, .03], [2.58, 1.32, .24, .96, 1.0, .98, 1.22, .04],
      [2.3, 1.38, .22, 1.0, 1.05, .98, 1.28, .05], [1.8, 1.38, .22, 1.05, 1.11, .98, 1.28, .05], [1.2, 1.38, .22, 1.1, 1.17, .98, 1.26, .05],
      [.7, 1.38, .22, 1.14, 1.22, .98, 1.25, .05], [.3, 1.38, .22, 1.14, 1.18, 1.0, 1.24, .03], [-.5, 1.38, .22, 1.14, 1.16, 1.0, 1.24, .03], [-1.35, 1.38, .22, 1.14, 1.16, 1.0, 1.24, .03],
      [-1.9, 1.38, .22, 1.16, 1.2, 1.02, 1.24, .03], [-2.35, 1.38, .24, 1.18, 1.2, 1.0, 1.22, .03], [-2.55, 1.3, .28, 1.18, 1.2, .94, 1.16, .02], [-2.6, 1.16, .34, 1.14, 1.18, .84, 1.06, .02]]);
    const st = refine(ST, [...archZs(ZW[0], AR, 10), ...archZs(ZW[1], AR, 10)]);
    const Mh = 11, b = 7, rg = mkRing(Mh, b, s => {
      const w = s.w, xin = Math.min(.9, w * .78), bw = s.bw, c = y => Math.min(y, s.yw - .03), sp = [bw - (bw - s.tw) * .5, s.yw + (s.yt - s.yw) * .7];
      return [[0, s.yb], [xin, s.yb], [w * .94, s.yb + .05], [w, s.yb + .18], [w, c(.42)], [w, c(.68)], [w + (bw - w) * .5, c(.68) + (s.yw - c(.68)) * .5], [bw, s.yw], sp, [s.tw, s.yt], [0, s.yt + s.cr]];
    });
    bodyLoft(sm, st, { ring: rg.ring, skip: rg.skip, open: [-1.35, .7], capA: BK, capB: BK, arch: { z: ZW, R: AR, yc: .42, J: rg.J }, emis: -.36,
      col: (j, p) => { const h = rg.hj(j); if (h <= 3) return BK; if (h >= 8 && p[2] > .7 && Math.abs(p[0]) < .92) return CB; return BL; } });
    cockpit(sm, st, -1.35, .7, { yf: .46, rim: BLd, dark: INT });
    for (const s of [-1, 1]) for (const zc of ZW) wheelWell(sm, s, 1.38, zc, .42, AR, .22, { depth: .6 });
    windshield(sm, { zb: .7, yb: 1.22, zt: -.15, yt: 1.8, wb: 1.1, wt: .92, frame: BLd, t: .05 });
    // arco de segurança + coluna C + vidro traseiro escuro
    tube(sm, [[-1.12, 1.15, -1.0], [-.95, 1.62, -1.02], [.95, 1.62, -1.02], [1.12, 1.15, -1.0]], .05, BK, { seg: 6, capS: .3, capE: .3, emis: -.2 });
    for (const s of [-1, 1]) tube(sm, [[s * 1.2, 1.15, -1.3], [s * .94, 1.48, -1.5], [s * .9, 1.22, -2.0]], .05, BL, { seg: 6, capS: .3, capE: .3, emis: -.3 });
    sm.quad([-.94, 1.48, -1.5], [.94, 1.48, -1.5], [.88, 1.22, -2.0], [-.88, 1.22, -2.0], GL, -1, null, true);
    // capô de carbono com entrada de ar elevada
    rbox(sm, [0, 1.3, 1.55], [.86, .16, .62], CB, .06, { emis: -.45, rot: [-.12, 0, 0] }); rbox(sm, [0, 1.28, 1.88], [.66, .08, .04], BK, .015);
    // frente: faróis angulares com brilho ciano, grade com logo, entradas de ar, lábio de carbono
    for (const s of [-1, 1]) {
      rbox(sm, [s * .98, .93, 2.62], [.66, .24, .16], BK, .06, { rot: [0, s * -.22, 0] }); rbox(sm, [s * .98, .93, 2.7], [.54, .17, .04], "#c8f8ff", .04, { emis: .85, rot: [0, s * -.22, 0] }); rbox(sm, [s * .76, .9, 2.73], [.2, .1, .04], "#ffd27a", .03, { emis: .8 });
      rbox(sm, [s * .98, .46, 2.66], [.42, .2, .08], BK, .05); disc(sm, [s * 1.0, .46, 2.71], [0, 0, 1], .07, "#e8fbff", { seg: 10, emis: .8 });
      mirror(sm, s, 1.5, 1.28, .5, BLd, { w: .28, h: .19, d: .14 });
      rbox(sm, [s * 1.4, .82, 2.0], [.03, .06, .14], "#ffa63a", .015, { emis: .6 });
      rbox(sm, [s * 1.0, 1.0, -2.62], [.7, .26, .07], "#e83a46", .03, { emis: .85 }); disc(sm, [s * 1.0, 1.0, -2.66], [0, 0, -1], .09, "#ffb04a", { seg: 10, emis: .85 });
    }
    rbox(sm, [0, .86, 2.7], [1.14, .2, .07], BK, .04); rbox(sm, [0, .95, 2.74], [1.0, .02, .02], "#e8333f", .006, { emis: .7 }); ell(sm, [0, .87, 2.75], [.15, .09, .03], BLd, { seg: 10, rings: 5 }); ell(sm, [0, .87, 2.77], [.1, .055, .02], "#e8eefc", { seg: 10, rings: 5, emis: -.5 });
    rbox(sm, [0, .5, 2.68], [1.1, .22, .08], BK, .05); rbox(sm, [0, .26, 2.64], [2.5, .05, .46], CB, .02, { emis: -.4 });
    doorLine(sm, .55, 1.38, 1.24, 1.14, "#1f3556", .7); doorLine(sm, -.55, 1.38, 1.24, 1.14, "#1f3556", .7); doorLine(sm, -1.3, 1.38, 1.24, 1.14, "#1f3556", .7);
    for (const s of [-1, 1]) rbox(sm, [s * (sideX(1.0, 1.38, 1.24, 1.14, .68) + .012), 1.0, -.2], [.03, .045, .2], BLd, .015);
    // traseira: para-choque preto com difusor, escapamentos, asa grande
    rbox(sm, [0, .5, -2.62], [2.3, .34, .1], BK, .05); rbox(sm, [0, .78, -2.64], [.62, .15, .03], "#ece9f2", .02, { emis: -.15 }); rbox(sm, [0, 1.0, -2.6], [1.0, .26, .05], BLd, .03);
    const EX = [[-.55, .4, -2.78], [.55, .4, -2.78]];
    for (const e of EX) tube(sm, [[e[0], e[1], e[2] + .28], e], .06, CR, { seg: 7, emis: -.6 });
    rbox(sm, [0, 1.74, -2.28], [2.5, .07, .62], BL, .03, { rot: [.1, 0, 0], emis: -.35 }); rbox(sm, [0, 1.71, -2.3], [2.4, .03, .56], CB, .01, { rot: [.1, 0, 0] });
    for (const s of [-1, 1]) { rbox(sm, [s * 1.26, 1.66, -2.3], [.06, .42, .64], BK, .02); tube(sm, [[s * .55, 1.2, -2.2], [s * .55, 1.7, -2.3]], .05, BK, { seg: 5 }); }
    // interior
    seat(sm, 0, -.45, "#262029", "#3a3144", { w: 1.0 }); seat(sm, 0, -1.2, "#262029", "#3a3144", { w: 1.0 });
    rbox(sm, [0, 1.12, .5], [2.3, .26, .6], INT, .08, { emis: -.12 }); rbox(sm, [0, 1.32, .36], [.7, .2, .32], BK, .06); rbox(sm, [0, .9, .1], [.5, .4, .5], BK, .06);
    tube(sm, [[0, 1.3, .36], [0, 1.34, .02]], .05, BK, { seg: 6 });
    return assemble(gl, id, { sm, post: carAO(ZW, 1.15, .42), wheel: { R: .42, W: .5, rimK: .72, rim: "#5a6cae", lip: "#a9b6ee", dark: "#1c1a2c", disc: "#8a8796", cal: "#d9a43a", calAt: .9, calW: .9, spokes: 6, sw: .085, twin: true, hub: "#a9b6ee", tire: "#26212b" }, wf: ZW[0], wr: ZW[1], wx: 1.15, ex: EX,
      drv: { z: -.5, ty: 1.3, tz: .2, hy: 2.62, hz: -.1, hs: 1.18, sx: .46, sy: .3, sz: .02 }, steer: { y: 1.32, z: .0, r: .34 } });
  }
  Object.assign(window.Models.cars, { ae86, challenger, rx7, wrx });
})();
