/** Dulu "i"/"m" + Date.now().toString(36) + random di bg.js */
export function createId(prefix = "item") {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}