import { hexToRgba, mixHex } from "../core/utils/color.js";

/* Guard: brand.js ikut ter-bundle ke service worker (toolbar-icon.js) — SW tidak punya matchMedia. */
const RM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export const CURSOR_PATH = "M6.96 9.7Q5.8 7.6 8.04 8.47L9.76 9.13Q12 10 14.24 9.13L15.96 8.47Q18.2 7.6 17.04 9.7L13.16 16.7Q12 18.8 10.84 16.7Z";
export const SPARK_PATH = "M0 -1Q.08 -.08 1 0Q.08 .08 0 1Q-.08 .08 -1 0Q-.08 -.08 0 -1Z";

/** LIQ_SPARKS v3 (bg.js) — dipakai versi canvas ikon toolbar. */
export const SPARKS = [
  { x: 4.4,  y: 20.6, dur: 1.24, offset: .806, dx: -.8, peak: 2.28, rot: -50, color: 0 },
  { x: 19.8, y: 21.4, dur: 1.08, offset: .778, dx:  .8, peak: 2.56, rot:  55, color: 1 },
  { x: 8.6,  y: 21.2, dur: 1.40, offset: .346, dx: -.5, peak: 2.10, rot: -40, color: 2 },
  { x: 15.6, y: 21.0, dur: 1.16, offset: .592, dx:  .6, peak: 2.40, rot:  45, color: 0 },
  { x: 12.0, y: 21.8, dur: 1.32, offset: .128, dx:  0,  peak: 1.90, rot:  30, color: 1 }
];

const grad = id => `<defs><linearGradient id="${id}" x1="3" y1="4" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop style="stop-color:var(--acc)"/><stop offset="1" style="stop-color:var(--acc2)"/></linearGradient></defs>`;

/** I_LOGO v3 (yt-af-panel.js) — logo liquid 2 spark, dipakai tombol toggle panel & ikon UI. */
export function logoSvg({ gradientId = "ytg-logo" } = {}) {
  const an = s => RM ? "" : s;
  const spark = (x, y, dx, dur, beg, col, rot) => RM
    ? `<path d="${SPARK_PATH}" transform="translate(${x + dx * .4} ${y - 6}) scale(1.4)" style="fill:${col}" opacity=".7"/>`
    : `<g opacity="0"><animate attributeName="opacity" values="0;1;.9;0" keyTimes="0;.15;.65;1" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="${x} ${y};${x + dx} ${y - 15}" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/><path d="${SPARK_PATH}" style="fill:${col}"><animateTransform attributeName="transform" type="scale" values=".9;2;.66" keyTimes="0;.4;1" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="rotate" additive="sum" values="0;${rot}" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/></path></g>`;
  return `<svg viewBox="2.5 3.5 19 19" fill="none" aria-hidden="true">${grad(gradientId)}<ellipse cx="12" cy="20.7" rx="2.5" ry=".45" style="fill:var(--acc)" opacity=".22">${an('<animate attributeName="rx" values="2.5;3;2.5" dur="2.667s" repeatCount="indefinite"/><animate attributeName="opacity" values=".22;.4;.22" dur="2.667s" repeatCount="indefinite"/>')}</ellipse><g transform="translate(12 13.2) scale(1.3) translate(-12 -13.2)"><g>${an('<animateTransform attributeName="transform" type="translate" values="0 0;0 .8;0 0" keyTimes="0;.5;1" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1" dur="2.667s" repeatCount="indefinite"/>')}<path d="${CURSOR_PATH}" fill="url(#${gradientId})" stroke="url(#${gradientId})" stroke-width=".95" stroke-linejoin="round"/></g></g>${spark(4.4, 20.6, -.8, 1.24, -.806, "var(--acc2)", -50)}${spark(19.8, 21.4, .8, 1.08, -.778, "var(--acc)", 55)}</svg>`;
}

/* ---------- versi canvas untuk ikon toolbar (service worker) — port drawLiquidIcon v3 bg.js ---------- */
const canvasCache = new Map();
let cursorPath2D = null, sparkPath2D = null;
const TAU = Math.PI * 2;

export function drawBrandIcon(px, palette, timeSeconds) {
  let canvas = canvasCache.get(px);
  if (!canvas) { canvas = new OffscreenCanvas(px, px); canvasCache.set(px, canvas); }
  cursorPath2D ||= new Path2D(CURSOR_PATH);
  sparkPath2D ||= new Path2D(SPARK_PATH);

  const ctx = canvas.getContext("2d");
  const scale = px / 24;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, px, px);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  const top = palette.light ? mixHex(palette.tint, "#ffffff", .55) : mixHex(palette.tint, palette.acc, .10);
  const bottom = palette.light ? mixHex(palette.tint, "#8f6128", .06) : mixHex(palette.tint, "#000000", .38);
  let gradient = ctx.createLinearGradient(0, 0, 0, 24);
  gradient.addColorStop(0, top); gradient.addColorStop(.55, palette.tint); gradient.addColorStop(1, bottom);
  ctx.beginPath(); ctx.roundRect(.1, .1, 23.8, 23.8, 6.9); ctx.fillStyle = gradient; ctx.fill();

  gradient = ctx.createRadialGradient(12, 15, 1, 12, 15, 12);
  gradient.addColorStop(0, hexToRgba(palette.acc, .22)); gradient.addColorStop(1, hexToRgba(palette.acc, 0));
  ctx.fillStyle = gradient; ctx.fill();

  const float = .5 - .5 * Math.cos(TAU * ((timeSeconds % 2.667) / 2.667));
  const rotation = 1.6 * Math.sin(TAU * timeSeconds / 4.667) * Math.PI / 180;
  ctx.fillStyle = hexToRgba(palette.light ? "#8f6128" : mixHex(palette.acc, "#000000", .35), .22 + .18 * float);
  ctx.beginPath(); ctx.ellipse(12, 20.7, 2.5 + .5 * float, .45, 0, 0, TAU); ctx.fill();

  ctx.save();
  ctx.translate(12, 13.2 + .8 * float); ctx.rotate(rotation); ctx.scale(1.3, 1.3); ctx.translate(-12, -13.2);
  ctx.fillStyle = palette.acc; ctx.strokeStyle = palette.acc; ctx.lineWidth = .95; ctx.lineJoin = "round";
  ctx.fill(cursorPath2D); ctx.stroke(cursorPath2D);
  ctx.save(); ctx.clip(cursorPath2D);
  gradient = ctx.createLinearGradient(0, 7, 0, 19);
  gradient.addColorStop(0, hexToRgba("#ffffff", palette.light ? .5 : .34));
  gradient.addColorStop(.45, hexToRgba(palette.acc2, .2));
  gradient.addColorStop(1, hexToRgba(palette.light ? "#ffffff" : "#000000", .14));
  ctx.fillStyle = gradient; ctx.fillRect(4, 6, 16, 14);
  ctx.restore(); ctx.restore();

  for (const spark of SPARKS) {
    const u = ((timeSeconds + spark.offset) % spark.dur) / spark.dur;
    const opacity = u < .15 ? u / .15 : u < .65 ? 1 - (u - .15) * .2 : .9 * (1 - (u - .65) / .35);
    const sparkScale = u < .4 ? .95 + (spark.peak - .95) * (u / .4) : spark.peak + (.66 - spark.peak) * ((u - .4) / .6);
    ctx.save();
    ctx.translate(spark.x + spark.dx * u, spark.y - 15 * u);
    ctx.rotate(spark.rot * u * Math.PI / 180);
    ctx.scale(.7 * sparkScale, .7 * sparkScale);
    ctx.globalAlpha = Math.max(0, opacity) * .9;
    ctx.fillStyle = spark.color === 2 ? (palette.light ? palette.acc : "#ffffff")
      : spark.color === 1 ? palette.acc : palette.acc2;
    ctx.fill(sparkPath2D);
    ctx.restore();
  }

  ctx.globalAlpha = 1;
  ctx.lineWidth = Math.max(.16, 1.2 / scale);
  ctx.strokeStyle = hexToRgba(palette.acc, .46);
  ctx.beginPath(); ctx.roundRect(.1, .1, 23.8, 23.8, 6.9); ctx.stroke();

  if (px >= 32) {
    gradient = ctx.createLinearGradient(5.8, 0, 18.2, 0);
    gradient.addColorStop(0, hexToRgba("#ffffff", 0));
    gradient.addColorStop(.5, hexToRgba("#ffffff", palette.light ? .9 : .55));
    gradient.addColorStop(1, hexToRgba("#ffffff", 0));
    ctx.fillStyle = gradient; ctx.fillRect(5.86, .2, 12.29, .15);
  }
  return ctx.getImageData(0, 0, px, px);
}