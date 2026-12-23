/* IZAKAYA RACERS — mini motor 3D em WebGL (sem bibliotecas externas).
   Malhas "low-poly" com sombreamento chapado (flat), névoa, emissivos e partículas. */
(() => {
  // ---------- Matemática (mat4 coluna-maior) ----------
  const M = {
    ident: () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]),
    mul(a, b, o = new Float32Array(16)) {
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
        o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
      }
      return o;
    },
    persp(fov, asp, n, f) {
      const t = 1 / Math.tan(fov / 2), o = new Float32Array(16);
      o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
      return o;
    },
    lookAt(e, c, u = [0,1,0]) {
      let zx = e[0]-c[0], zy = e[1]-c[1], zz = e[2]-c[2];
      let l = Math.hypot(zx, zy, zz) || 1; zx/=l; zy/=l; zz/=l;
      let xx = u[1]*zz - u[2]*zy, xy = u[2]*zx - u[0]*zz, xz = u[0]*zy - u[1]*zx;
      l = Math.hypot(xx, xy, xz) || 1; xx/=l; xy/=l; xz/=l;
      const yx = zy*xz - zz*xy, yy = zz*xx - zx*xz, yz = zx*xy - zy*xx;
      return new Float32Array([xx,yx,zx,0, xy,yy,zy,0, xz,yz,zz,0,
        -(xx*e[0]+xy*e[1]+xz*e[2]), -(yx*e[0]+yy*e[1]+yz*e[2]), -(zx*e[0]+zy*e[1]+zz*e[2]), 1]);
    },
    // Matriz local a partir de posição, rotações (ordem Y · X · Z) e escala uniforme.
    trs(o, p, rx, ry, rz, s) {
      const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
      // R = Ry * Rx * Rz
      const r00 = cy*cz + sy*sx*sz, r01 = -cy*sz + sy*sx*cz, r02 = sy*cx;
      const r10 = cx*sz,            r11 = cx*cz,             r12 = -sx;
      const r20 = -sy*cz + cy*sx*sz, r21 = sy*sz + cy*sx*cz, r22 = cy*cx;
      o[0]=r00*s; o[1]=r10*s; o[2]=r20*s; o[3]=0;
      o[4]=r01*s; o[5]=r11*s; o[6]=r21*s; o[7]=0;
      o[8]=r02*s; o[9]=r12*s; o[10]=r22*s; o[11]=0;
      o[12]=p[0]; o[13]=p[1]; o[14]=p[2]; o[15]=1;
      return o;
    }
  };

  // ---------- Construtor de malhas ----------
  // Vértice: pos(3) normal(3) cor(4: rgb+alpha) emissivo(1) = 11 floats
  const STRIDE = 11;
  const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const shade = (c, k) => [Math.min(1, c[0]*k), Math.min(1, c[1]*k), Math.min(1, c[2]*k)];
  const col = c => typeof c === "string" ? hex(c) : c;

  class Builder {
    constructor() { this.d = []; this.tris = 0; }
    tri(a, b, c, color, emis = 0, alpha = 1) {
      if (this.ctr || this.up) { // corrige o sentido da face: para fora de ctr, ou sempre para cima (up)
        const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2], vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
        const nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx;
        const flip = this.up ? ny < 0 : (nx * ((a[0]+b[0]+c[0])/3 - this.ctr[0]) + ny * ((a[1]+b[1]+c[1])/3 - this.ctr[1]) + nz * ((a[2]+b[2]+c[2])/3 - this.ctr[2])) < 0;
        if (flip) { const t = b; b = c; c = t; }
      }
      const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2], vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
      let nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const k = col(color), d = this.d;
      for (const p of [a, b, c]) d.push(p[0], p[1], p[2], nx, ny, nz, k[0], k[1], k[2], alpha, emis);
      this.tris++;
    }
    quad(a, b, c, d, color, emis = 0, alpha = 1) { this.tri(a, b, c, color, emis, alpha); this.tri(a, c, d, color, emis, alpha); }
    // Caixa alinhada aos eixos, com rotação opcional em Y (ry) em torno do centro.
    box(cx, cy, cz, sx, sy, sz, color, o = {}) {
      const ry = o.ry || 0, e = o.emis || 0, c = Math.cos(ry), s = Math.sin(ry);
      const hx = sx/2, hy = sy/2, hz = sz/2;
      const P = (x, y, z) => [cx + x*c + z*s, cy + y, cz - x*s + z*c];
      const v = [P(-hx,-hy,-hz),P(hx,-hy,-hz),P(hx,hy,-hz),P(-hx,hy,-hz),P(-hx,-hy,hz),P(hx,-hy,hz),P(hx,hy,hz),P(-hx,hy,hz)];
      const k = col(color), top = shade(k, 1.12), side = shade(k, .9), dark = shade(k, .72);
      this.quad(v[4],v[5],v[6],v[7], side, e); this.quad(v[1],v[0],v[3],v[2], dark, e);
      this.quad(v[0],v[4],v[7],v[3], dark, e); this.quad(v[5],v[1],v[2],v[6], side, e);
      if (!o.noTop) this.quad(v[3],v[7],v[6],v[2], top, e);
      if (!o.noBottom) this.quad(v[0],v[1],v[5],v[4], dark, e);
    }
    // Prisma/cone/cilindro vertical: raio inferior r0, superior r1, n lados.
    cyl(cx, cy, cz, r0, r1, h, n, color, o = {}) {
      const e = o.emis || 0, k = col(color), rot = o.rot || 0;
      const ring = (r, y) => Array.from({ length: n }, (_, i) => { const a = rot + i / n * Math.PI * 2; return [cx + Math.cos(a)*r, cy + y, cz + Math.sin(a)*r]; });
      const lo = ring(r0, 0), hi = ring(r1, h), top = [cx, cy + h, cz], bot = [cx, cy, cz];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, kk = shade(k, .78 + .32 * (Math.cos((i + .5) / n * Math.PI * 2 - 2.2) * .5 + .5));
        if (r1 > 0.001) this.quad(lo[j], lo[i], hi[i], hi[j], kk, e); else this.tri(lo[j], lo[i], hi[i], kk, e);
        if (r1 > 0.001 && !o.open) this.tri(top, hi[j], hi[i], shade(k, 1.1), e);
        if (r0 > 0.001 && !o.noBottom) this.tri(bot, lo[i], lo[j], shade(k, .6), e);
      }
    }
    // Esfera/blob achatável (lat-long baixo), elipsoide com raios rx, ry, rz.
    blob(cx, cy, cz, rx, ry, rz, color, o = {}) {
      const seg = o.seg || 7, rings = o.rings || 4, e = o.emis || 0, k = col(color), j = o.jitter || 0;
      const rnd = (a, b) => ((Math.sin(a * 12.9898 + b * 78.233 + (o.seed || 0)) * 43758.5453) % 1 + 1) % 1 - .5;
      const P = (i, r) => {
        const phi = r / rings * Math.PI, th = i / seg * Math.PI * 2, q = 1 + j * rnd(i, r);
        return [cx + Math.sin(phi)*Math.cos(th)*rx*q, cy + Math.cos(phi)*ry*q, cz + Math.sin(phi)*Math.sin(th)*rz*q];
      };
      for (let r = 0; r < rings; r++) for (let i = 0; i < seg; i++) {
        const a = P(i, r), b = P(i + 1, r), c = P(i + 1, r + 1), d = P(i, r + 1);
        const t = 1.15 - (r + .5) / rings * .45;
        if (r === 0) this.tri(a, c, d, shade(k, t), e); else if (r === rings - 1) this.tri(a, b, d, shade(k, t), e); else this.quad(a, b, c, d, shade(k, t), e);
      }
    }
    // Fita entre duas linhas de pontos (para pistas).
    build(gl) {
      const f = new Float32Array(this.d), buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW);
      return { buf, count: f.length / STRIDE, tris: this.tris };
    }
  }

  // ---------- Renderer ----------
  const VS = `attribute vec3 aP;attribute vec3 aN;attribute vec4 aC;attribute float aE;
uniform mat4 uVP;uniform mat4 uM;uniform float uSkyZ;varying vec3 vN;varying vec4 vC;varying float vE;varying float vD;varying vec3 vW;
void main(){vec4 w=uM*vec4(aP,1.0);vW=w.xyz;vN=mat3(uM)*aN;vC=aC;vE=aE;gl_Position=uVP*w;vD=gl_Position.w;if(uSkyZ>.5)gl_Position.z=gl_Position.w;}`;
  const FS = `precision mediump float;varying vec3 vN;varying vec4 vC;varying float vE;varying float vD;varying vec3 vW;
uniform vec3 uSun;uniform vec3 uSunC;uniform vec3 uSky;uniform vec3 uGnd;uniform vec3 uFog;uniform vec2 uFogR;uniform vec3 uTint;uniform float uFlash;uniform float uNoFog;uniform vec3 uEye;
// emissivo > 0: brilho próprio; emissivo < 0: brilho de verniz (reflexo do sol e do céu), usado só pelos carros e personagens
void main(){vec3 n=normalize(vN);float d=max(dot(n,uSun),0.0);vec3 amb=mix(uGnd,uSky,n.y*.5+.5);float em=max(vE,0.0),gl=max(-vE,0.0);
vec3 lit=vC.rgb*(amb+uSunC*d)*uTint;vec3 c=mix(lit,vC.rgb*uTint*1.25,em);
if(gl>0.0){vec3 V=normalize(uEye-vW);vec3 H=normalize(uSun+V);float sp=pow(max(dot(n,H),0.0),34.0);float fr=pow(1.0-max(dot(n,V),0.0),3.0);c+=uSunC*sp*gl*.5+mix(uGnd,uSky,.85)*fr*gl*.2;}
c+=uFlash;
float f=clamp((vD-uFogR.x)/(uFogR.y-uFogR.x),0.0,1.0)*(1.0-uNoFog);c=mix(c,uFog,f*f*(3.0-2.0*f));
gl_FragColor=vec4(c,vC.a);}`;

  // Sprites macios (fumaça, poeira, brilhos): 4 vértices por partícula. O disco e a borda suave (alfa de 1 no centro até 0 na borda,
  // com contorno levemente irregular) são calculados no fragment shader, em vez de montados com ~100 vértices cada na CPU.
  // Vértice: centro(3) canto(2) raio, giro, semente(3) cor rgba(4) = 12 floats. A cor já vem iluminada.
  const SPR = 12, QMAX = 8192;
  const SVS = `attribute vec3 aP;attribute vec2 aK;attribute vec3 aS;attribute vec4 aC;
uniform mat4 uVP;uniform vec3 uCR;uniform vec3 uCU;varying vec2 vUV;varying vec4 vC;varying vec4 vJ;varying float vD;
void main(){vec3 w=aP+(uCR*aK.x+uCU*aK.y)*aS.x;gl_Position=uVP*vec4(w,1.0);vD=gl_Position.w;
float cs=cos(aS.y),sn=sin(aS.y);vUV=vec2(cs*aK.x-sn*aK.y,sn*aK.x+cs*aK.y);vC=aC;
vJ=vec4(sin(aS.z*17.1),sin(aS.z*31.7+1.3),sin(aS.z*47.3+2.1),sin(aS.z*61.9+.7))*.045;}`;
  const SFS = `precision mediump float;varying vec2 vUV;varying vec4 vC;varying vec4 vJ;varying float vD;
uniform vec3 uFog;uniform vec2 uFogR;uniform float uG;
void main(){float r2=dot(vUV,vUV);if(r2>1.21)discard;float r=sqrt(r2);vec2 d=vUV/max(r,.001);
float w=mix(clamp(1.0+vJ.x*d.x+vJ.y*d.y+vJ.z*(d.x*d.x-d.y*d.y)+vJ.w*2.0*d.x*d.y,.86,1.1),1.0,uG);float q=r/w;
float pa=clamp(min(1.0-.4828*q,1.7143*(1.0-q)),0.0,1.0);
float ga=q<.3?1.0-.4*q:(q<.62?.88-1.4375*(q-.3):max(0.0,.42*(1.0-(q-.62)/.38)));
float a=vC.a*mix(pa,ga,uG);if(a<.004)discard;
float f=clamp((vD-uFogR.x)/(uFogR.y-uFogR.x),0.0,1.0);f=f*f*(3.0-2.0*f);
gl_FragColor=vec4(mix(vC.rgb,uFog,f),a);}`;

  // Pós-processamento: a cena é desenhada numa textura e este passe suaviza as bordas serrilhadas (FXAA, algoritmo de T. Lottes
  // em versão enxuta): acha a borda pelo contraste de luminância, mede até onde ela vai e mistura o pixel com o vizinho certo.
  // Pixels sem borda saem direto (a maior parte de um cenário chapado), então custa bem menos que MSAA.
  const PVS = `attribute vec2 aP;void main(){gl_Position=vec4(aP,0.0,1.0);}`;
  const PFS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex;uniform vec2 uInv;uniform float uSub;
float lm(vec3 c){return dot(c,vec3(.299,.587,.114));}
float lt(vec2 p){return lm(texture2D(uTex,p).rgb);}
void main(){
vec2 p=gl_FragCoord.xy*uInv;vec3 cM=texture2D(uTex,p).rgb;float lM=lm(cM);
float lN=lt(p+vec2(0.0,uInv.y)),lS=lt(p-vec2(0.0,uInv.y)),lE=lt(p+vec2(uInv.x,0.0)),lW=lt(p-vec2(uInv.x,0.0));
float mx=max(lM,max(max(lN,lS),max(lE,lW))),mn=min(lM,min(min(lN,lS),min(lE,lW))),rng=mx-mn;
if(rng<max(0.0312,mx*0.125)){gl_FragColor=vec4(cM,1.0);return;}
float lNW=lt(p+vec2(-uInv.x,uInv.y)),lNE=lt(p+uInv),lSW=lt(p-uInv),lSE=lt(p+vec2(uInv.x,-uInv.y));
float eH=abs(lN+lS-2.0*lM)*2.0+abs(lNE+lSE-2.0*lE)+abs(lNW+lSW-2.0*lW);
float eV=abs(lE+lW-2.0*lM)*2.0+abs(lNE+lNW-2.0*lN)+abs(lSE+lSW-2.0*lS);
bool hz=eH>=eV;
float a=hz?lS:lW,b=hz?lN:lE;
float gA=a-lM,gB=b-lM;bool toA=abs(gA)>=abs(gB);float grad=max(abs(gA),abs(gB));
float st=hz?uInv.y:uInv.x;float sg=toA?-st:st;
float lEdge=0.5*((toA?a:b)+lM);
vec2 pb=p+(hz?vec2(0.0,sg*0.5):vec2(sg*0.5,0.0));
vec2 off=hz?vec2(uInv.x,0.0):vec2(0.0,uInv.y);
float gs=grad*0.25;
vec2 pn=pb-off,pq=pb+off;
float eN=lt(pn)-lEdge,eP=lt(pq)-lEdge;
bool dN=abs(eN)>=gs,dP=abs(eP)>=gs;
for(int i=0;i<6;i++){
if(dN&&dP)break;
float s=i<1?1.5:(i<4?2.0:(i<5?4.0:8.0));
if(!dN){pn-=off*s;eN=lt(pn)-lEdge;dN=abs(eN)>=gs;}
if(!dP){pq+=off*s;eP=lt(pq)-lEdge;dP=abs(eP)>=gs;}
}
float dsN=hz?p.x-pn.x:p.y-pn.y,dsP=hz?pq.x-p.x:pq.y-p.y;
bool mNeg=(lM-lEdge)<0.0;bool gN=(eN<0.0)!=mNeg,gP=(eP<0.0)!=mNeg;
float span=dsN+dsP;bool nearN=dsN<dsP;float dst=min(dsN,dsP);
float po=(nearN?gN:gP)?(0.5-dst/span):0.0;
float av=(2.0*(lN+lS+lE+lW)+lNW+lNE+lSW+lSE)/12.0;
float sc=clamp(abs(av-lM)/rng,0.0,1.0);float sp=(3.0-2.0*sc)*sc*sc;sp=sp*sp*uSub;
float o=max(po,sp);
vec2 q=p+(hz?vec2(0.0,o*sg):vec2(o*sg,0.0));
gl_FragColor=vec4(texture2D(uTex,q).rgb,1.0);}`;

  // posição da câmera a partir da matriz view-projeção (o olho é o ponto onde x, y e w do clip valem 0)
  function eyeOf(vp) {
    const row = r => [vp[r], vp[4 + r], vp[8 + r], -vp[12 + r]], R = [row(0), row(1), row(3)];
    const det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const A = R.map(q => [q[0], q[1], q[2]]), b = R.map(q => q[3]), D = det(A);
    if (!isFinite(D) || Math.abs(D) < 1e-12) return [0, 0, 0];
    return [0, 1, 2].map(k => det(A.map((q, i) => q.map((v, j) => (j === k ? b[i] : v)))) / D);
  }

  // o.aa === false: sem antialias por hardware (MSAA), mais leve em placas de vídeo fracas
  function create(canvas, o = {}) {
    const gl = canvas.getContext("webgl", { antialias: o.aa !== false, alpha: false, powerPreference: "high-performance" });
    if (!gl) return null;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const U = {}; for (const n of ["uVP","uM","uSun","uSunC","uSky","uSkyZ","uGnd","uFog","uFogR","uTint","uFlash","uNoFog","uEye"]) U[n] = gl.getUniformLocation(pr, n);
    const A = { aP: gl.getAttribLocation(pr, "aP"), aN: gl.getAttribLocation(pr, "aN"), aC: gl.getAttribLocation(pr, "aC"), aE: gl.getAttribLocation(pr, "aE") };
    [A.aP, A.aN, A.aC, A.aE].forEach(a => gl.enableVertexAttribArray(a));
    // programa dos sprites macios
    const sp = gl.createProgram(); gl.attachShader(sp, sh(gl.VERTEX_SHADER, SVS)); gl.attachShader(sp, sh(gl.FRAGMENT_SHADER, SFS)); gl.linkProgram(sp);
    if (!gl.getProgramParameter(sp, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(sp));
    const SU = {}; for (const n of ["uVP","uCR","uCU","uFog","uFogR","uG"]) SU[n] = gl.getUniformLocation(sp, n);
    const SA = { aP: gl.getAttribLocation(sp, "aP"), aK: gl.getAttribLocation(sp, "aK"), aS: gl.getAttribLocation(sp, "aS"), aC: gl.getAttribLocation(sp, "aC") };
    [SA.aP, SA.aK, SA.aS, SA.aC].forEach(a => gl.enableVertexAttribArray(a));
    const sprBuf = gl.createBuffer(), sprIdx = gl.createBuffer(), idx = new Uint16Array(QMAX * 6);
    for (let q = 0, v = 0; q < QMAX; q++, v += 4) { idx.set([v, v + 1, v + 2, v, v + 2, v + 3], q * 6); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sprIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    // programa do pós-processamento (FXAA) e triângulo que cobre a tela
    const pq = gl.createProgram(); gl.attachShader(pq, sh(gl.VERTEX_SHADER, PVS)); gl.attachShader(pq, sh(gl.FRAGMENT_SHADER, PFS)); gl.linkProgram(pq);
    if (!gl.getProgramParameter(pq, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pq));
    const PU = {}; for (const n of ["uTex","uInv","uSub"]) PU[n] = gl.getUniformLocation(pq, n);
    const PA = gl.getAttribLocation(pq, "aP");
    const triBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, triBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    // cena em textura (cor RGBA + profundidade/stencil), do mesmo tamanho do canvas
    const pp = { fbo: null, tex: null, rb: null, w: 0, h: 0, ok: true, active: false };
    const ppFree = () => { if (pp.fbo) { gl.deleteFramebuffer(pp.fbo); gl.deleteTexture(pp.tex); gl.deleteRenderbuffer(pp.rb); } pp.fbo = pp.tex = pp.rb = null; pp.w = pp.h = 0; };
    function ppEnsure(w, h) {
      if (pp.fbo && pp.w === w && pp.h === h) return true;
      if (!pp.ok) return false;
      if (!pp.fbo) { pp.fbo = gl.createFramebuffer(); pp.tex = gl.createTexture(); pp.rb = gl.createRenderbuffer(); }
      gl.bindTexture(gl.TEXTURE_2D, pp.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindRenderbuffer(gl.RENDERBUFFER, pp.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_STENCIL, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, pp.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pp.tex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, pp.rb);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null);
      if (!ok) { pp.ok = false; ppFree(); return false; }
      pp.w = w; pp.h = h; return true;
    }
    let curVP = null;
    gl.useProgram(pr);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const I = M.ident();
    const bind = buf => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); const S = STRIDE * 4;
      gl.vertexAttribPointer(A.aP, 3, gl.FLOAT, false, S, 0); gl.vertexAttribPointer(A.aN, 3, gl.FLOAT, false, S, 12);
      gl.vertexAttribPointer(A.aC, 4, gl.FLOAT, false, S, 24); gl.vertexAttribPointer(A.aE, 1, gl.FLOAT, false, S, 40);
    };
    const dyn = gl.createBuffer(); // buffer dinâmico para partículas/sombras
    // tamanho em pixels CSS guardado: ler clientWidth a cada quadro, logo depois de mexer no HUD, forçaria o navegador a recalcular o layout
    const box = { w: 0, h: 0 };
    if (window.ResizeObserver) new ResizeObserver(() => { box.w = canvas.clientWidth; box.h = canvas.clientHeight; }).observe(canvas);
    const r = {
      gl, canvas, M, Builder, hex, shade,
      env: { sun: [.4,.8,.3], sunC: [.8,.7,.6], sky: [.5,.5,.7], gnd: [.3,.25,.4], fog: [.4,.3,.6], fogR: [200, 900] },
      // scale: fração dos pixels CSS da janela; maxPix (opcional): teto de pixels desenhados (telas grandes/4K não pagam por pixels
      // que o navegador depois esticaria de qualquer jeito). Devolve a proporção da imagem.
      post: false,
      resize(scale = 1, maxPix = 0) {
        let w = Math.max(2, Math.floor((box.w || canvas.clientWidth) * scale)), h = Math.max(2, Math.floor((box.h || canvas.clientHeight) * scale));
        if (maxPix > 0 && w * h > maxPix) { const k = Math.sqrt(maxPix / (w * h)); w = Math.max(2, Math.floor(w * k)); h = Math.max(2, Math.floor(h * k)); }
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        if (r.post) ppEnsure(w, h);
        gl.viewport(0, 0, w, h); return w / h;
      },
      begin(vp, eyeIn) {
        const e = r.env; const eye = eyeIn || eyeOf(vp); const n = Math.hypot(...e.sun); gl.clearColor(...e.fog, 1);
        pp.active = !!(r.post && pp.ok && pp.fbo && pp.w === canvas.width && pp.h === canvas.height);
        gl.bindFramebuffer(gl.FRAMEBUFFER, pp.active ? pp.fbo : null);
        gl.depthMask(true); gl.depthFunc(gl.LESS); gl.enable(gl.DEPTH_TEST);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        curVP = vp; gl.useProgram(pr); gl.uniformMatrix4fv(U.uVP, false, vp);
        gl.uniform3f(U.uSun, e.sun[0]/n, e.sun[1]/n, e.sun[2]/n); gl.uniform3fv(U.uSunC, e.sunC); gl.uniform3fv(U.uSky, e.sky);
        gl.uniform3fv(U.uGnd, e.gnd); gl.uniform3fv(U.uFog, e.fog); gl.uniform2fv(U.uFogR, e.fogR);
        gl.uniform3f(U.uTint, 1, 1, 1); gl.uniform1f(U.uFlash, 0); gl.uniform1f(U.uNoFog, 0); gl.uniform1f(U.uSkyZ, 0); gl.uniform3fv(U.uEye, eye);
        gl.disable(gl.BLEND); gl.depthMask(true);
      },
      draw(mesh, m = I, o = {}) {
        if (!mesh || !mesh.count) return;
        bind(mesh.buf); gl.uniformMatrix4fv(U.uM, false, m);
        if (o.tint) gl.uniform3fv(U.uTint, o.tint); if (o.flash) gl.uniform1f(U.uFlash, o.flash); if (o.noFog) gl.uniform1f(U.uNoFog, 1); if (o.noCull) gl.disable(gl.CULL_FACE);
        // céu: vai para o fundo da profundidade e é desenhado DEPOIS do cenário; o teste de profundidade pula todo pixel que o chão já cobriu
        if (o.sky) { gl.uniform1f(U.uSkyZ, 1); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); }
        if (mesh.blend) { gl.enable(gl.BLEND); gl.depthMask(false); }   // vidro translúcido
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
        if (mesh.blend) { gl.disable(gl.BLEND); gl.depthMask(true); }
        if (o.sky) { gl.uniform1f(U.uSkyZ, 0); gl.depthFunc(gl.LESS); gl.depthMask(true); }
        if (o.tint) gl.uniform3f(U.uTint, 1, 1, 1); if (o.flash) gl.uniform1f(U.uFlash, 0); if (o.noFog) gl.uniform1f(U.uNoFog, 0); if (o.noCull) gl.enable(gl.CULL_FACE);
      },
      // Desenha vértices montados por frame (partículas, sombras): transparente.
      // opts.additive: soma luz (fogo, brilhos) em vez de misturar; opts.offset: puxa o desenho um pouco para a câmera
      // no depth buffer (sombras coladas no chão sem sumir em rampas).
      drawDynamic(floats, count, opts) {
        if (!count) return;
        bind(dyn); gl.bufferData(gl.ARRAY_BUFFER, floats.subarray(0, count * STRIDE), gl.STREAM_DRAW);
        gl.uniformMatrix4fv(U.uM, false, I);
        const add = opts && opts.additive, off = opts && opts.offset;
        gl.enable(gl.BLEND); gl.depthMask(false); gl.disable(gl.CULL_FACE);
        if (add) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        if (off) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-off, -off); }
        gl.drawArrays(gl.TRIANGLES, 0, count);
        if (off) gl.disable(gl.POLYGON_OFFSET_FILL);
        if (add) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.disable(gl.BLEND);
      },
      // Desenha sprites macios (ver SVS/SFS). floats: SPR floats por vértice, 4 vértices por sprite; n = número de sprites.
      // o: { R, U } eixos direita/cima da câmera; additive: soma luz; glow: perfil de brilho (anéis) em vez de nuvem.
      drawSprites(floats, n, o) {
        if (!n) return;
        const e = r.env, add = o.additive;
        gl.useProgram(sp);
        gl.uniformMatrix4fv(SU.uVP, false, curVP); gl.uniform3fv(SU.uCR, o.R); gl.uniform3fv(SU.uCU, o.U);
        gl.uniform3fv(SU.uFog, e.fog); gl.uniform2fv(SU.uFogR, e.fogR); gl.uniform1f(SU.uG, o.glow ? 1 : 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, sprBuf); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sprIdx);
        const S = SPR * 4;
        gl.vertexAttribPointer(SA.aP, 3, gl.FLOAT, false, S, 0); gl.vertexAttribPointer(SA.aK, 2, gl.FLOAT, false, S, 12);
        gl.vertexAttribPointer(SA.aS, 3, gl.FLOAT, false, S, 20); gl.vertexAttribPointer(SA.aC, 4, gl.FLOAT, false, S, 32);
        gl.enable(gl.BLEND); gl.depthMask(false); gl.disable(gl.CULL_FACE);
        if (add) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        for (let a = 0; a < n; a += QMAX) {
          const m = Math.min(QMAX, n - a);
          gl.bufferData(gl.ARRAY_BUFFER, floats.subarray(a * 4 * SPR, (a + m) * 4 * SPR), gl.STREAM_DRAW);
          gl.drawElements(gl.TRIANGLES, m * 6, gl.UNSIGNED_SHORT, 0);
        }
        if (add) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.disable(gl.BLEND);
        gl.useProgram(pr);
      },
      // Fim do quadro: com o pós-processamento ligado, passa a cena pelo FXAA e escreve no canvas.
      end() {
        if (!pp.active) return;
        pp.active = false;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, pp.w, pp.h);
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
        gl.useProgram(pq);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pp.tex);
        gl.uniform1i(PU.uTex, 0); gl.uniform2f(PU.uInv, 1 / pp.w, 1 / pp.h); gl.uniform1f(PU.uSub, r.fxaaSub);
        gl.bindBuffer(gl.ARRAY_BUFFER, triBuf); gl.enableVertexAttribArray(PA); gl.vertexAttribPointer(PA, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
        gl.useProgram(pr);
      },
      fxaaSub: .6,
      setTint(t) { gl.uniform3f(U.uTint, t ? t[0] : 1, t ? t[1] : 1, t ? t[2] : 1); },
      clearDepth() { gl.clear(gl.DEPTH_BUFFER_BIT); },
      dispose(mesh) { if (mesh?.buf) gl.deleteBuffer(mesh.buf); },
      get ppOk() { return pp.ok; }
    };
    // nome da placa de vídeo (quando o navegador informa) e se o desenho está sendo feito por software (sem aceleração de hardware)
    r.info = { renderer: "", software: false };
    try {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info"), name = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || "");
      r.info.renderer = name; r.info.software = /swiftshader|llvmpipe|software|basic render|softpipe|microsoft basic/i.test(name);
    } catch (_) {}
    return r;
  }

  window.Gfx = { create, M, Builder, hex, shade, STRIDE, SPR };
})();
