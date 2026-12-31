import { hexToRgba } from "../../core/utils/color.js";
import { getTheme } from "../theme.js";

const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const G = { ok: false, gl: null, uni: {}, rects: [], mouse: [0, 0], press: 0 };
const VS = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
const FS = `
precision highp float;
uniform vec2 uRes;uniform float uDpr,uTime,uPress;uniform vec2 uMouse;
uniform vec3 uAcc,uAcc2;uniform int uN;uniform vec4 uRect[3];uniform vec4 uPr[3];
float sdBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-r;}
void main(){
 vec2 p=gl_FragCoord.xy/uDpr;p.y=uRes.y-p.y;
 vec4 acc=vec4(0.);
 for(int i=0;i<3;i++){
  if(i>=uN)break;
  vec4 r=uRect[i];vec4 pr=uPr[i];
  vec2 c=r.xy+r.zw*.5;vec2 hs=r.zw*.5;vec2 lp=p-c;
  float d=sdBox(lp,hs,pr.x);
  if(d>2.)continue;
  float inside=1.-smoothstep(-1.,1.,d);
  float band=pr.y*(1.+uPress*.6);
  float edge=(1.-smoothstep(0.,band,-d))*inside;
  vec2 e=vec2(1.5,0.);
  vec2 n=vec2(sdBox(lp+e.xy,hs,pr.x)-sdBox(lp-e.xy,hs,pr.x),sdBox(lp+e.yx,hs,pr.x)-sdBox(lp-e.yx,hs,pr.x));
  n=length(n)>1e4?normalize(n):vec2(0.,-1.);
  vec2 L=normalize(vec2(cos(uTime*.25),sin(uTime*.25)));
  vec2 Lm=normalize(uMouse-p+vec2(.001));
  float spec=pow(max(dot(n,L),0.),6.)*.5+pow(max(dot(n,Lm),0.),10.)*.35;
  spec*=1.+uPress*1.2;
  float rim=edge*edge;
  float wob=.75+.25*sin(p.x*.02+uTime*.6)*cos(p.y*.017-uTime*.4);
  vec3 gloss=mix(uAcc,uAcc2,.35+.35*sin(uTime*.2));
  vec3 col=gloss*spec*rim*1.15+gloss*rim*.12*wob+vec3(1.)*rim*.07;
  float top=inside*smoothstep(2.,0.,abs(lp.y+hs.y-1.5))*.12;
  col+=vec3(1.)*top;
  float a=clamp(rim*(.16+.84*spec)*wob+top,0.,1.)*pr.z;
  acc=vec4(col*a,a)+acc*(1.-a);
 }
 gl_FragColor=acc;
}`;

const MAXP = 260, parts = [], ripples = [], sprites = new Map();
let lastMove = null, lastSpawn = null, uiRects = [], fxCtx = null, fxDirty = false;
let root = null, tog = null, panel = null, glassCv = null, fxCv = null, opts = null;
let lastT = performance.now() / 1000;

const rnd = (a, b) => a + Math.random() * (b - a);
const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const theme = () => getTheme(opts.themeName());
const visible = el => el && el.style.visibility === "visible";

function initGlass() {
  try {
    const gl = glassCv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false }) || glassCv.getContext("experimental-webgl", { alpha: true, premultipliedAlpha: true });
    if (!gl) return;
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    const pr = gl.createProgram();
    gl.attachShader(pr, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ["uRes", "uDpr", "uTime", "uPress", "uMouse", "uAcc", "uAcc2", "uN", "uRect", "uPr"].forEach(n => G.uni[n] = gl.getUniformLocation(pr, n));
    G.gl = gl; G.ok = true;
  } catch (e) { G.ok = false; }
}

function drawGlass(t) {
  if (!G.ok) return;
  const gl = G.gl, dpr = Math.min(1.75, devicePixelRatio || 1);
  const vr = glassCv.getBoundingClientRect();
  const vw = vr.width || 1, vh = vr.height || 1;
  const W = Math.max(2, Math.round(vw * dpr)), H = Math.max(2, Math.round(vh * dpr));
  if (glassCv.width !== W || glassCv.height !== H) { glassCv.width = W; glassCv.height = H; }
  gl.viewport(0, 0, W, H);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  G.rects.length = 0;
  if (visible(tog)) { const r = tog.getBoundingClientRect(); G.rects.push([r.left - vr.left, r.top - vr.top, r.width, r.height, 25, 12, 1]); }
  if (visible(panel)) { const r = panel.getBoundingClientRect(); G.rects.push([r.left - vr.left, r.top - vr.top, r.width, r.height, 26, Math.min(r.width, r.height) * .16, 1]); }
  const dd = root.querySelector("#ytaf-dd.open");
  if (dd) { const r = dd.getBoundingClientRect(); G.rects.push([r.left - vr.left, r.top - vr.top, r.width, r.height, 16, 10, 1]); }
  if (!G.rects.length) return;
  const th = theme();
  const rect = new Float32Array(12), pr = new Float32Array(12);
  G.rects.forEach((r, i) => { rect.set(r.slice(0, 4), i * 4); pr.set([r[4], r[5], r[6], 0], i * 4); });
  gl.uniform2f(G.uni.uRes, vw, vh);
  gl.uniform1f(G.uni.uDpr, dpr); gl.uniform1f(G.uni.uTime, RM ? 0 : t); gl.uniform1f(G.uni.uPress, G.press);
  gl.uniform2f(G.uni.uMouse, G.mouse[0] - vr.left, G.mouse[1] - vr.top);
  const ac = hex(th.acc), ac2 = hex(th.acc2);
  gl.uniform3f(G.uni.uAcc, ac[0], ac[1], ac[2]);
  gl.uniform3f(G.uni.uAcc2, ac2[0], ac2[1], ac2[2]);
  gl.uniform1i(G.uni.uN, G.rects.length);
  gl.uniform4fv(G.uni.uRect, rect); gl.uniform4fv(G.uni.uPr, pr);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function sprite(color) {
  if (sprites.has(color)) return sprites.get(color);
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, "rgba(255,255,255,.7)"); g.addColorStop(.3, hexToRgba(color, .38)); g.addColorStop(1, hexToRgba(color, 0));
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.globalCompositeOperation = "lighter";
  x.fillStyle = hexToRgba(color, .45);
  x.beginPath(); x.moveTo(32, 4); x.quadraticCurveTo(34, 30, 60, 32); x.quadraticCurveTo(34, 34, 32, 60);
  x.quadraticCurveTo(30, 34, 4, 32); x.quadraticCurveTo(30, 30, 32, 4); x.fill();
  sprites.set(color, c); return c;
}

function spawn(x, y, vx, vy, big) {
  if (parts.length >= MAXP) return;
  const th = theme();
  const pal = [th.acc, th.acc2, "#ffffff"];
  parts.push({ x, y, vx, vy, age: 0, life: big ? rnd(.7, 1.05) : rnd(.4, .75),
    size: big ? rnd(6, 9.5) : rnd(2.2, 4.6), rot: rnd(0, 6.28), spin: rnd(-2.4, 2.4),
    seed: Math.random(), col: pal[(Math.random() * pal.length) | 0], inten: big ? .7 : .5 });
}

function burst(x, y) {
  for (let i = 0; i < 14; i++) { const a = rnd(0, 6.283), sp = rnd(40, 190); spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, false); }
  for (let i = 0; i < 3; i++) { const a = rnd(0, 6.283), sp = rnd(16, 70); spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, true); }
}

/** Dipakai dock.js saat drop (v3: burst + ripple + G.press). */
export function burstAt(x, y) {
  if (RM) return;
  burst(x, y);
  ripples.push({ x, y, t0: performance.now() / 1000 });
  G.press = 1;
}

const inUI = (x, y) => uiRects.some(r => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);

function onMove(e) {
  const now = performance.now(), x = e.clientX, y = e.clientY;
  let vx = 0, vy = 0;
  if (lastMove) { const dt = Math.max(8, now - lastMove.t) / 1000; vx = (x - lastMove.x) / dt; vy = (y - lastMove.y) / dt; }
  lastMove = { x, y, t: now };
  G.mouse = [x, y];
  if (RM || !inUI(x, y)) return;
  const d = lastSpawn ? Math.hypot(x - lastSpawn.x, y - lastSpawn.y) : 99;
  if (d >= 7) {
    lastSpawn = { x, y };
    const n = Math.hypot(vx, vy) > 1600 ? 2 : 1;
    for (let i = 0; i < n; i++) spawn(x + rnd(-2, 2), y + rnd(-2, 2), vx * .08 + rnd(-18, 18), vy * .08 + rnd(-18, 18), false);
  }
}

function onDown(e) {
  G.mouse = [e.clientX, e.clientY]; G.press = 1;
  if (!RM && inUI(e.clientX, e.clientY)) { burst(e.clientX, e.clientY); ripples.push({ x: e.clientX, y: e.clientY, t0: performance.now() / 1000 }); }
}

function updateRects() {
  uiRects.length = 0;
  if (visible(tog)) uiRects.push(tog.getBoundingClientRect());
  if (visible(panel)) uiRects.push(panel.getBoundingClientRect());
  const pop = root.querySelector("#ytaf-pop.open"); if (pop) uiRects.push(pop.getBoundingClientRect());
  for (const sel of ["#ytaf-dd.open", "#ytaf-mmdd.open"]) { const el = root.querySelector(sel); if (el) uiRects.push(el.getBoundingClientRect()); }
}

function drawFx(t, dt) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = Math.round(fxCv.clientWidth * dpr), H = Math.round(fxCv.clientHeight * dpr);
  if (!W || !H) return;
  if (fxCv.width !== W || fxCv.height !== H) { fxCv.width = W; fxCv.height = H; fxDirty = true; }
  if (!fxCtx) fxCtx = fxCv.getContext("2d");
  const damp = Math.exp(-3.1 * dt);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.age += dt;
    if (p.age >= p.life) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
    p.vx *= damp; p.vy *= damp; p.vy -= 22 * dt; p.vx += Math.sin(t * 3 + p.seed * 20) * 8 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
  }
  while (ripples.length && t - ripples[0].t0 > 1.2) ripples.shift();
  if (!parts.length && !ripples.length) { if (fxDirty) { fxCtx.setTransform(1, 0, 0, 1, 0, 0); fxCtx.clearRect(0, 0, W, H); fxDirty = false; } return; }
  fxDirty = true;
  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  fxCtx.clearRect(0, 0, fxCv.clientWidth, fxCv.clientHeight);
  fxCtx.globalCompositeOperation = "lighter";
  const acc = theme().acc;
  for (const r of ripples) {
    const age = t - r.t0, k = 1 - age / 1.2;
    fxCtx.globalAlpha = k * .3; fxCtx.lineWidth = 1.2 * k + .4; fxCtx.strokeStyle = acc;
    fxCtx.beginPath(); fxCtx.arc(r.x, r.y, age * 220, 0, 6.283); fxCtx.stroke();
  }
  for (const p of parts) {
    const a01 = p.age / p.life;
    const env = Math.min(1, a01 / .12) * (1 - Math.max(0, (a01 - .55) / .45) ** 2);
    const grow = .5 + .5 * Math.min(1, a01 / .16);
    const tw = .75 + .25 * Math.sin(t * (6 + p.seed * 6) + p.seed * 40);
    const s = p.size * grow;
    fxCtx.globalAlpha = Math.min(1, env * tw * p.inten * .85);
    fxCtx.save(); fxCtx.translate(p.x, p.y); fxCtx.rotate(p.rot);
    fxCtx.drawImage(sprite(p.col), -s, -s, s * 2, s * 2); fxCtx.restore();
  }
  fxCtx.globalAlpha = 1; fxCtx.globalCompositeOperation = "source-over";
}

function frame() {
  requestAnimationFrame(frame);
  const t = performance.now() / 1000, dt = Math.min(.033, t - lastT); lastT = t;
  if (!root || !opts.isEnabled()) return;
  opts.tick?.(t);
  if (document.hidden || opts.isFs()) return;
  G.press *= Math.exp(-4 * dt);
  updateRects();
  drawGlass(t);
  drawFx(t, dt);
}

export function initLiquid({ root: r, themeName, isEnabled, isFs, tick }) {
  root = r; opts = { themeName, isEnabled, isFs, tick };
  tog = root.querySelector("#ytaf-tog");
  panel = root.querySelector("#ytaf-panel");
  glassCv = root.querySelector("#ytaf-glass");
  fxCv = root.querySelector("#ytaf-fx");
  initGlass();
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onDown, { passive: true });
  requestAnimationFrame(frame);
}