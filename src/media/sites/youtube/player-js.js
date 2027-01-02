import { toAbsoluteUrl, setQueryParam, getQueryParam } from "../../../core/utils/url.js";

const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Potong blok seimbang {...}/[...] dengan sadar string & escape. Dulu sliceBalanced(). */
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

/** Dulu extractSig() — fungsi transform signature dari player JS. */
export function extractSignatureTransform(playerJs) {
  const pattern = /\b([a-zA-Z0-9$]{2,})\s*=\s*function\(\s*([a-zA-Z0-9$]+)\s*\)\s*{\s*\2\s*=\s*\2\.split\(\s*(?:""|'')\s*\)\s*;([\s\S]+?return\s+\2\.join\(\s*(?:""|'')\s*\))\s*}/;
  const match = playerJs.match(pattern);
  if (!match) return null;
  const argName = match[2];
  const body = `${argName}=${argName}.split("");` + match[3];
  const helperName = (body.match(/\b([a-zA-Z0-9$]+)\.[a-zA-Z0-9$]+\(/) || [])[1];
  let helperSource = "";
  if (helperName) {
    const decl = playerJs.match(new RegExp("(?:var\\s+)?" + escapeRegExp(helperName) + "\\s*=\\s*\\{"));
    if (decl) {
      const objectSource = sliceBalanced(playerJs, decl.index + decl[0].length - 1, "{", "}");
      if (objectSource) helperSource = `var ${helperName}=${objectSource};`;
    }
  }
  try { return new Function(argName, helperSource + body); } catch { return null; }
}

/** Dulu extractN() — fungsi transform parameter `n` (anti-throttle). */
export function extractNTransform(playerJs) {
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
    let decl = playerJs.match(new RegExp("(?:var\\s+)?" + escapeRegExp(name) + "\\s*=\\s*function\\s*\\(\\s*([a-zA-Z0-9$]+)\\s*\\)\\s*\\{"));
    if (!decl) decl = playerJs.match(new RegExp("function\\s+" + escapeRegExp(name) + "\\s*\\(\\s*([a-zA-Z0-9$]+)\\s*\\)\\s*\\{"));
    if (!decl) return null;
    const bodySource = sliceBalanced(playerJs, decl.index + decl[0].length - 1, "{", "}");
    if (!bodySource) return null;
    return new Function(decl[1], bodySource.slice(1, -1));
  } catch { return null; }
}

/* ---------- cache solver per URL player JS ---------- */

let solver = { url: null, signature: null, nTransform: null, sts: null };
let solverPromise = null;

export function resetSolver() {
  solver = { url: null, signature: null, nTransform: null, sts: null };
  solverPromise = null;
}
export const solverStatus = () => ({ sig: !!solver.signature, n: !!solver.nTransform });

function playerJsUrl() {
  const configured = (window.ytcfg?.data_ || {}).PLAYER_JS_URL;
  if (configured) return toAbsoluteUrl(configured);
  const script = document.querySelector('script[src*="/s/player/"]');
  return script ? toAbsoluteUrl(script.src) : null;
}

/** Dulu getSolver() page.js. */
export async function getSolver(fetchImpl) {
  const url = playerJsUrl();
  if (!url) return solver;
  if (solverPromise && solver.url === url) return solverPromise;
  solver = { url, signature: null, nTransform: null, sts: null };
  solverPromise = (fetchImpl || window.fetch.bind(window))(url)
    .then(response => response.text())
    .then(playerJs => {
      solver.signature = extractSignatureTransform(playerJs);
      solver.nTransform = extractNTransform(playerJs);
      solver.sts = Number((playerJs.match(/signatureTimestamp[=:](\d+)/) || [])[1]) || null;
      if (!solver.signature && !solver.nTransform) solverPromise = null; // izinkan coba lagi
      return solver;
    })
    .catch(() => { solverPromise = null; return solver; });
  return solverPromise;
}

/** Dulu resolveUrl() page.js & panel.js — dekripsi cipher + transform n. */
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