/**
 * Edit query string TANPA re-encode parameter lain.
 * Penting: signature URL YouTube harus tetap valid byte-per-byte.
 * Dulu setParam (bg.js, page.js) & setQParam (panel.js).
 */
export function setQueryParam(url, name, value) {
  const re = new RegExp("([?&])" + name + "=[^&]*");
  const encoded = encodeURIComponent(value);
  return re.test(url)
    ? url.replace(re, (_, sep) => sep + name + "=" + encoded)
    : url + (url.includes("?") ? "&" : "?") + name + "=" + encoded;
}

/** Dulu stripParam / stripParams */
export function stripQueryParams(url, names) {
  const i = url.indexOf("?");
  if (i < 0) return url;
  const kept = url.slice(i + 1).split("&").filter(kv => !names.includes(kv.split("=")[0]));
  return url.slice(0, i) + (kept.length ? "?" + kept.join("&") : "");
}

export function getQueryParam(url, name) {
  const m = url.match(new RegExp("[?&]" + name + "=([^&]*)"));
  return m ? decodeURIComponent(m[1]) : null;
}

/** Dulu abs() di page.js */
export function toAbsoluteUrl(url, base = globalThis.location?.origin) {
  if (!url) return null;
  if (url.startsWith("//")) return "https:" + url;
  if (url.startsWith("/")) return (base || "") + url;
  return url;
}

export function fileNameFromUrl(url, fallback = "file") {
  try {
    const last = new URL(url).pathname.split("/").filter(Boolean).pop() || "";
    return decodeURIComponent(last) || fallback;
  } catch { return fallback; }
}

/** {offset,length} → header Range HTTP. */
export function byteRangeHeader({ offset, length }) {
  return `bytes=${offset}-${offset + length - 1}`;
}