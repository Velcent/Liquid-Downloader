/**
 * Adapter situs mendaftar di sini (Bagian 4). Bentuk adapter:
 * {
 *   id: "youtube", priority: 100,
 *   matches(url) → boolean,
 *   extract(ctx) → ExtractResult|Promise,     // ctx: { url, sniffer, post, request }
 *   resolveUrl(entry, sourceId) → string|null,
 *   refreshUrl(taskInfo) → string|null,       // dipanggil engine saat URL kedaluwarsa
 *   watchNavigation(onChange)                 // opsional, untuk SPA
 * }
 */
const adapters = new Map();

export function registerAdapter(adapter) { adapters.set(adapter.id, adapter); }
export function getAdapter(id) { return adapters.get(id) || null; }
export function listAdapters() { return [...adapters.values()].sort((a, b) => (b.priority || 0) - (a.priority || 0)); }
export function matchAdapters(url = location.href) {
  return listAdapters().filter(adapter => { try { return adapter.matches(url); } catch { return false; } });
}