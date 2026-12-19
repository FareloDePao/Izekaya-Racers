/* IZAKAYA RACERS — geometria das pistas (sem WebGL): linha central, relevo, curvatura e consultas espaciais. */
(() => {
  const TAU = Math.PI * 2;
  const LAYOUTS = {
    toquio: {
      width: 32, step: 4, elev: [[5, 2, 0.4], [3, 5, 1.7]],
      pts: [[-700,-900],[-200,-960],[420,-900],[930,-760],[1180,-420],[1030,-30],[720,170],[880,520],[720,880],[250,980],[-210,820],[-470,500],[-330,150],[-680,-60],[-960,-270],[-1020,-650]]
    },
    vilarejo: {
      width: 28, step: 4, elev: [[9, 2, 1.1], [4, 7, 0.2]],
      pts: [[0,-800],[450,-860],[860,-620],[820,-200],[470,-40],[270,250],[660,450],[810,860],[350,1010],[-100,760],[-360,960],[-850,860],[-960,400],[-600,190],[-850,-100],[-920,-560],[-460,-700]]
    },
    campos: {
      width: 36, step: 4, elev: [[14, 2, 0.8], [4, 5, 2.4]],
      pts: [[-900,-300],[-620,-800],[-100,-960],[350,-660],[800,-860],[1160,-450],[960,100],[500,300],[700,700],[300,1060],[-250,860],[-500,450],[-950,560],[-1160,100]]
    }
  };

  function catmull(p, n) {
    const out = [], L = p.length;
    for (let i = 0; i < L; i++) {
      const a = p[(i + L - 1) % L], b = p[i], c = p[(i + 1) % L], d = p[(i + 2) % L];
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(j => .5 * ((2 * b[j]) + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3)));
      }
    }
    return out;
  }

  function prepare(key) {
    const def = LAYOUTS[key], hw = def.width / 2;
    const dense = catmull(def.pts, 30), M = dense.length;
    const cum = [0]; for (let i = 1; i <= M; i++) { const a = dense[i - 1], b = dense[i % M]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const length0 = cum[M], N = Math.round(length0 / def.step), step = length0 / N;
    const X = new Float32Array(N), Z = new Float32Array(N), Y = new Float32Array(N);
    let j = 0;
    for (let i = 0; i < N; i++) {
      const s = i * step; while (cum[j + 1] < s) j++;
      const t = (s - cum[j]) / (cum[j + 1] - cum[j]), a = dense[j], b = dense[(j + 1) % M];
      X[i] = a[0] + (b[0] - a[0]) * t; Z[i] = a[1] + (b[1] - a[1]) * t;
    }
    const L = N * step;
    for (let i = 0; i < N; i++) { let y = 0; for (const [A, k, ph] of def.elev) y += A * Math.sin(TAU * k * i / N + ph); Y[i] = y; }
    // o ponto 0 (largada) fica no plano: levanta/abaixa tudo para que Y[0] = 4
    const y0 = Y[0]; for (let i = 0; i < N; i++) Y[i] = Y[i] - y0 + 4;
    const TX = new Float32Array(N), TZ = new Float32Array(N), TH = new Float32Array(N), K = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i + N - 1) % N, b = (i + 1) % N, dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz);
      TX[i] = dx / l; TZ[i] = dz / l; TH[i] = Math.atan2(TX[i], TZ[i]);
    }
    const raw = new Float32Array(N);
    for (let i = 0; i < N; i++) { let d = TH[(i + 2) % N] - TH[(i + N - 2) % N]; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; raw[i] = d / (4 * step); }
    for (let i = 0; i < N; i++) { let s = 0; for (let k = -5; k <= 5; k++) s += raw[(i + k + N) % N]; K[i] = s / 11; } // + = esquerda
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < N; i++) { minX = Math.min(minX, X[i]); maxX = Math.max(maxX, X[i]); minZ = Math.min(minZ, Z[i]); maxZ = Math.max(maxZ, Z[i]); }

    // hash espacial
    const CELL = 64, hash = new Map(), hk = (a, b) => (a + 512) * 1024 + (b + 512);
    for (let i = 0; i < N; i++) { const k = hk(Math.floor(X[i] / CELL), Math.floor(Z[i] / CELL)); (hash.get(k) || hash.set(k, []).get(k)).push(i); }

    const T = { key, def, hw, N, step, length: L, X, Y, Z, TX, TZ, TH, K, bounds: { minX, maxX, minZ, maxZ }, laps: 3 };

    function refine(i, x, z, out) {
      let best = 1e18, bs = i, bt = 0;
      for (let q = -1; q <= 0; q++) {
        const s = (i + q + N) % N, e = (s + 1) % N, ax = X[s], az = Z[s], bx = X[e] - ax, bz = Z[e] - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz))), dx = x - (ax + bx * t), dz = z - (az + bz * t), d2 = dx * dx + dz * dz;
        if (d2 < best) { best = d2; bs = s; bt = t; }
      }
      const e = (bs + 1) % N, tx = TX[bs] + (TX[e] - TX[bs]) * bt, tz = TZ[bs] + (TZ[e] - TZ[bs]) * bt, tl = Math.hypot(tx, tz) || 1;
      const px = X[bs] + (X[e] - X[bs]) * bt, pz = Z[bs] + (Z[e] - Z[bs]) * bt;
      out.i = bs; out.t = bt; out.dist = Math.sqrt(best); out.y = Y[bs] + (Y[e] - Y[bs]) * bt;
      out.d = (x - px) * (-tz / tl) + (z - pz) * (tx / tl);      // + = lado direito da pista
      out.s = (bs + bt) * step; out.tx = tx / tl; out.tz = tz / tl;
      return out;
    }
    // Consulta do ponto mais próximo da linha central. Com "hint" busca só perto dele (evita saltar entre trechos próximos).
    T.nearest = (x, z, out, hint = -1) => {
      let bi = -1, bd = 1e18;
      if (hint >= 0) {
        for (let k = -24; k <= 24; k++) { const i = (hint + k + N) % N, d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
        if (bd < 90 * 90) return refine(bi, x, z, out);
        bi = -1; bd = 1e18;
      }
      const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      for (let r = 1; r <= 4 && bi < 0; r++) {
        for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
          const arr = hash.get(hk(cx + a, cz + b)); if (!arr) continue;
          for (const i of arr) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
        }
      }
      if (bi < 0) { for (let i = 0; i < N; i++) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } } }
      return refine(bi, x, z, out);
    };
    // posição na pista: s (m), deslocamento lateral (+ = direita)
    T.posAt = (s, lat = 0) => {
      s = ((s % L) + L) % L; const f = s / step, i = Math.floor(f) % N, t = f - Math.floor(f), e = (i + 1) % N;
      const tx = TX[i] + (TX[e] - TX[i]) * t, tz = TZ[i] + (TZ[e] - TZ[i]) * t, l = Math.hypot(tx, tz) || 1;
      return { x: X[i] + (X[e] - X[i]) * t - tz / l * lat, z: Z[i] + (Z[e] - Z[i]) * t + tx / l * lat, y: Y[i] + (Y[e] - Y[i]) * t, h: Math.atan2(tx, tz), i };
    };
    return T;
  }
  window.TrackLayout = { LAYOUTS, prepare };
})();
