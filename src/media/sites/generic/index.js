import { startSniffer } from "../../sniffer.js";

let sniffer = null;

export const genericAdapter = {
  id: "generic",
  priority: 0,                    // selalu cocok, kalah prioritas dari adapter khusus
  matches: () => true,

  async extract(ctx, { force = false } = {}) {
    if (!sniffer) {
      sniffer = startSniffer({
        onChange({ entries, meta }) {
          ctx.emit({
            site: "generic",
            pageUrl: meta.pageUrl,
            title: document.title,
            durationS: meta.durationS,
            isLive: false,
            entries,
            embeds: meta.embeds,
            flags: { mse: meta.mseDetected, drm: meta.drmDetected },
            ts: Date.now()
          });
        }
      });
    } else if (force) sniffer.rescan();
  },

  async resolveUrl(entryKey) {
    return sniffer?.getEntry(entryKey)?.url || null;
  }
};