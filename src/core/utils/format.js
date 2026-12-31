const KB = 1024, MB = 1024 ** 2, GB = 1024 ** 3;
const pad2 = n => String(n).padStart(2, "0");

/** Dulu size() di popup.js & panel.js */
export function formatBytes(bytes, { fallback = "—" } = {}) {
  if (!bytes || bytes < 1) return fallback;
  if (bytes >= GB) return (bytes / GB).toFixed(2) + " GB";
  if (bytes >= MB) return (bytes / MB).toFixed(1) + " MB";
  if (bytes >= KB) return (bytes / KB).toFixed(1) + " KB";
  return Math.round(bytes) + " B";
}

/** Dulu sp() */
export function formatSpeed(bytesPerSecond) {
  if (!bytesPerSecond || bytesPerSecond < 1) return "0 B/s";
  return formatBytes(bytesPerSecond, { fallback: "0 B" }) + "/s";
}

/** Dulu eta() — juga dipakai untuk durasi video */
export function formatDuration(seconds, { fallback = "—" } = {}) {
  if (!isFinite(seconds) || seconds < 0) return fallback;
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return h ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
}

export const formatEta = seconds => formatDuration(seconds);

export function percent(part, total) {
  return total > 0 ? Math.min(100, (part / total) * 100) : 0;
}