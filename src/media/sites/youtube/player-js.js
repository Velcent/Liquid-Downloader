import { toAbsoluteUrl, setQueryParam, getQueryParam } from "../../../core/utils/url.js";

const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Potong blok seimbang {...}/[...] dengan sadar string & escape. */
function sliceBalanced(source, start, open, close) {
  let depth = 0, quote = null, escaped = false;
  for (let i = start; i < source.length; i++) {
    const char = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") { quote = char; continue; }
    if (char === open) depth++;
    else if (char === close && --depth === 0) return source.slice(start, i + 1);
  }
  return null;
}

/** Cari definisi fungsi bernama `name` (assignment / deklarasi), ambil body dalamnya. */
function locateFunction(playerJs, name) {
  const esc = escapeRegExp(name);
  let m = playerJs.match(new RegExp("(?:var\\s+)?" + esc + "\\s*=\\s*function\\s*\\(\\s*([a-zA-Z0-9_$]+)\\s*\\)\\s*\\{"));
  if (!m) m = playerJs.match(new RegExp("function\\s+" + esc + "\\s*\\(\\s*([a-zA-Z0-9_$]+)\\s*\\)\\s*\\{"));
  if (!m) return null;
  const body = sliceBalanced(playerJs, m.index + m[0].length - 1, "{", "}");
  if (!body) return null;
  return { argName: m[1], inner: body.slice(1, -1) };
}

/** Rakit fungsi + objek helper yang dipanggilnya (obj.method(...)) agar bisa dieksekusi. */
function compileWithHelper(playerJs, argName, inner) {
  const helperName = (inner.match(/\b([a-zA-Z0-9_$]+)\.[a-zA-Z0-9_$]+\(/) || [])[1];
  let helperSource = "";
  if (helperName && helperName !== argName) {
    const hdecl = playerJs.match(new RegExp("(?:var\\s+)?" + escapeRegExp(helperName) + "\\s*=\\s*\\{"));
    if (hdecl) {
      const obj = sliceBalanced(playerJs, hdecl.index + hdecl[0].length - 1, "{", "}");
      if (obj) helperSource = `var ${helperName}=${obj};`;
    }
  }
  try { return new Function(argName, helperSource + inner); } catch { return null; }
}

/** Signature: call-site modern dulu, fallback definisi split/join. */
export function extractSignatureTransform(playerJs) {
  const names = [];
  const call = playerJs.match(/\b([a-zA-Z0-9_$]+)&&\(\1=([a-zA-Z0-9_$]{2,})\(decodeURIComponent\(\1\)\)/);
  if (call) names.push(call[2]);
  const def = playerJs.match(/\b([a-zA-Z0-9_$]{2,})\s*=\s*function\(\s*([a-zA-Z0-9_$]+)\s*\)\s*{\s*\2\s*=\s*\2\.split\(\s*(?:""|'')\s*\)\s*;[\s\S]+?return\s+\2\.join\(\s*(?:""|'')\s*\)\s*}/);
  if (def) names.push(def[1]);
  for (const name of names) {
    const loc = locateFunction(playerJs, name);
    if (loc && /\.split\(\s*(?:""|'')\s*\)/.test(loc.inner) && /\.join\(\s*(?:""|'')\s*\)/.test(loc.inner)) {
      const fn = compileWithHelper(playerJs, loc.argName, loc.inner);
      if (fn) return fn;
    }
  }
  return null;
}

/** N (nsig): fingerprint badan fungsi (cara youtube-dl 2026) — tahan perubahan call-site. */
export function extractNTransform(playerJs) {
  const marker = playerJs.search(/enhanced_except_|_w8_/);
  if (marker >= 0) {
    const before = playerJs.slice(0, marker);
    const re = /([a-zA-Z0-9_$]+)\s*=\s*function\(([a-zA-Z0-9_$]+)\)\s*\{|function\s+([a-zA-Z0-9_$]+)\s*\(([a-zA-Z0-9_$]+)\)\s*\{/g;
    let last = null, m;
    while ((m = re.exec(before))) last = m;
    if (last) {
      const loc = locateFunction(playerJs, last[1] || last[3]);
      if (loc && (/enhanced_except_/.test(loc.inner) || /_w8_/.test(loc.inner))) {
        const fn = compileWithHelper(playerJs, loc.argName, loc.inner);
        if (fn) return fn;
      }
    }
  }
  // Fallback call-site lama (player lawas)
  const patterns = [
    /\.get\("n"\)\)&&\(b=([a-zA-Z0-9$]+)(?:\[(\d+)\])?\([a-zA-Z0-9]\)/,
    /\.get\("n"\)\)&&\([a-zA-Z0-9$]+=([a-zA-Z0-9$]+)(?:\[(\d+)\])?\([a-zA-Z0-9$]+\)/,
    /\.get\("n"\)\)&&\([a-zA-Z0-9$]+=([a-zA-Z0-9$]+)(?:\[(\d+)\])?\(/,
    /\b([a-zA-Z0-9$]+)(?:\[(\d+)\])?\([a-zA-Z0-9]\);[^{}]{0,200}?\.set\("n"/
  ];
  let name = null, index = null;
  for (const pattern of patterns) {
    const match = playerJs.match(pattern);
    if (match) { name = match[1]; index = match[2] !== undefined ? parseInt(match[2], 10) : null; break; }
  }
  if (!name) return null;
  try {
    if (index !== null) {
      const decl = playerJs.match(new RegExp("(?:var\\s+)?" + escapeRegExp(name) + "\\s*=\\s*\\["));
      if (!decl) return null;
      const arraySource = sliceBalanced(playerJs, decl.index + decl[0].length - 1, "[", "]");
      if (!arraySource) return null;
      const array = new Function("return " + arraySource)();
      return typeof array[index] === "function" ? array[index] : null;
    }
    const loc = locateFunction(playerJs, name);
    return loc ? compileWithHelper(playerJs, loc.argName, loc.inner) : null;
  } catch { return null; }
}

/* ---------- cache solver per URL player JS ---------- */

let solver = { url: null, signature: null, nTransform: null, sts: null, error: null };
let solverPromise = null;

export function resetSolver() {
  solver = { url: null, signature: null, nTransform: null, sts: null, error: null };
  solverPromise = null;
}
export const solverStatus = () => ({ sig: !!solver.signature, n: !!solver.nTransform, sts: solver.sts, error: solver.error });

function playerJsUrl() {
  const configured = (window.ytcfg?.data_ || {}).PLAYER_JS_URL;
  if (configured) return toAbsoluteUrl(configured);
  const script = document.querySelector('script[src*="/s/player/"]');
  return script ? toAbsoluteUrl(script.src) : null;
}

export async function getSolver(fetchImpl) {
  const url = playerJsUrl();
  if (!url) { solver.error = "PLAYER_JS_URL tidak ditemukan di halaman ini"; return solver; }
  if (solverPromise && solver.url === url) return solverPromise;
  solver = { url, signature: null, nTransform: null, sts: null, error: null };
  solverPromise = (fetchImpl || window.fetch.bind(window))(url)
    .then(response => { if (!response.ok) throw new Error("player JS HTTP " + response.status); return response.text(); })
    .then(playerJs => {
      solver.signature = extractSignatureTransform(playerJs);
      solver.nTransform = extractNTransform(playerJs);
      solver.sts = Number((playerJs.match(/signatureTimestamp[=:](\d+)/) || [])[1]) || null;
      if (!solver.nTransform) solver.error = "nsig: fingerprint tidak ditemukan di player ini";
      if (!solver.signature && !solver.nTransform) solverPromise = null; // izinkan coba lagi
      return solver;
    })
    .catch(e => { solver.error = String(e?.message || e); solverPromise = null; return solver; });
  return solverPromise;
}

/** Dekripsi cipher + transform n. */
export async function resolveFormatUrl(rawFormat, fetchImpl) {
  let url = rawFormat.url || null;
  let cipher = false, throttled = false;

  const cipherText = rawFormat.signatureCipher || rawFormat.cipher;
  if (!url && cipherText) {
    const params = new URLSearchParams(cipherText);
    url = params.get("url");
    const signature = params.get("s"), signatureParam = params.get("sp") || "signature";
    const activeSolver = await getSolver(fetchImpl);
    if (url && signature && activeSolver.signature) {
      try {
        const decoded = activeSolver.signature(signature);
        if (typeof decoded === "string" && decoded) url += "&" + signatureParam + "=" + encodeURIComponent(decoded);
        else cipher = true;
      } catch { cipher = true; }
    } else cipher = true;
  }

  if (url && /[?&]n=/.test(url)) {
    const nValue = getQueryParam(url, "n");
    const activeSolver = await getSolver(fetchImpl);
    if (activeSolver.nTransform) {
      try {
        const transformed = activeSolver.nTransform(nValue);
        if (typeof transformed === "string" && transformed && transformed !== nValue) url = setQueryParam(url, "n", transformed);
        else throttled = true;
      } catch { throttled = true; }
    } else throttled = true;
  }
  return { url, cipher, throttled };
}