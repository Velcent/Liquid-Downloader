const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Dulu esc() di picker.js, popup.js, panel.js */
export const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => HTML_ESCAPES[c]);

/** Dulu rantai .replace(&amp;…) yang diulang di bg.js & merge.js */
export const decodeBasicEntities = text =>
  text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ");

/** Dulu sanitize() di panel.js */
export function sanitizeFileName(name, maxLength = 180) {
  const clean = String(name ?? "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.]+|[\s.]+$/g, "")
    .trim();
  return (clean || "untitled").slice(0, maxLength);
}