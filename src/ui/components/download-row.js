import { escapeHtml } from "../../core/utils/text.js";
import { formatBytes, formatSpeed, formatEta, percent } from "../../core/utils/format.js";
import { icon } from "../icons.js";
import { t } from "../i18n/index.js";
import { getSettings } from "../../core/settings.js";
import { getTheme } from "../theme.js";

export const ACTIVE_STATES = new Set(["downloading", "queued", "saving"]);

/** Dua varian markup v3: popup (.row) & panel (.ytaf-dlrow). */
const CLS = {
  popup: { row:"row", top:"top", info:"info", name:"name", meta:"meta", act:"act", ib:"ib", danger:"danger",
    track:"track", fill:"fill", stats:"stats", pct:"pct", stat:"stat", state:"state", anim:"anim", flash:"flash", empty:"empty" },
  panel: { row:"ytaf-dlrow", top:"ytaf-dltop", info:"ytaf-dlinfo", name:"ytaf-dlname", meta:"ytaf-dlmeta", act:"ytaf-act", ib:"ytaf-ib", danger:"ytaf-danger",
    track:"ytaf-dltrack", fill:"ytaf-dlfill", stats:"ytaf-dlstats", pct:"ytaf-dlpct", stat:"ytaf-dlstat", state:"ytaf-dlstate", anim:"ytaf-anim", flash:"flash", empty:"ytaf-dlempty" }
};
export const rowClasses = variant => CLS[variant] || CLS.popup;

export function rowMeta(task) {
  if (task.meta) return task.meta;
  return [
    task.source || "",
    task.formatId ? "#" + task.formatId : "",
    task.segmentsTotal ? t("row.parts", { done: task.segmentsDone, total: task.segmentsTotal }) : ""
  ].filter(Boolean).join(" · ");
}

export function rowStatus(task) {
  const sizeOf = total => total ? " / " + formatBytes(total) : "";
  switch (task.state) {
    case "downloading": {
      const eta = task.total && task.speed > 1024 ? " · " + formatEta((task.total - task.received) / task.speed) : "";
      return formatBytes(task.received, { fallback: "0 B" }) + sizeOf(task.total) + " · " + formatSpeed(task.speed) + eta;
    }
    case "queued":  return t("status.queued");
    case "waiting": return task.error || t("status.waiting");
    case "paused":  return formatBytes(task.received, { fallback: "0 B" }) + sizeOf(task.total) + " · " + t("status.paused");
    case "saving":  return task.kind === "bundle" ? (task.mergeMessage || t("status.merging")) : t("status.saving");
    case "done":    return formatBytes(task.total || task.received) + " · " + t("status.saved");
    default:        return task.error || t("status.failed");
  }
}

function openFrame(task) {
  const th = getTheme(getSettings().theme);
  const q = new URLSearchParams({
    id: task.downloadId,
    acc: th.acc, acc2: th.acc2,
    hair2: th.light ? "rgba(70,52,28,.16)" : "rgba(255,255,255,.07)",
    chip:  th.light ? "rgba(70,52,28,.08)" : "rgba(255,255,255,.06)",
    light: th.light ? "1" : "0"
  });
  return `<iframe class="ytaf-openframe" title="${escapeHtml(t("action.openFile"))}" src="${chrome.runtime.getURL("open.html") + "?" + q}"></iframe>`;
}

export function rowActions(task, variant = "popup") {
  const c = rowClasses(variant);
  const button = (action, iconName, title, danger = false) =>
    `<button class="${c.ib}${danger ? " " + c.danger : ""}" data-action="${action}" data-id="${task.id}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}">${icon(iconName)}</button>`;
  if (task.state === "done") {
    const open = variant === "panel" && task.downloadId != null
      ? openFrame(task)
      : button("open", "openExternal", t("action.openFile"));
    return open
      + button("show", "folder", t("action.showInFolder"))
      + button("remove", "trash", t("action.remove"));
  }
  const primary = ACTIVE_STATES.has(task.state)
    ? button("pause", "pause", t("action.pause"))
    : button("resume", "play", task.state === "error" ? t("action.retry") : t("action.resume"));
  return primary + button("remove", "close", t("action.cancel"), true);
}

export function taskPercent(task) {
  return task.total ? percent(task.received, task.total)
    : task.segmentsTotal ? percent(task.segmentsDone, task.segmentsTotal) : 0;
}

export function rowHtml(task, { animate = false, variant = "popup" } = {}) {
  const c = rowClasses(variant);
  const pct = taskPercent(task);
  const indet = task.state === "downloading" && !task.total;
  const hasProgress = task.total || task.segmentsTotal;
  return `<div class="${c.row}${animate ? " " + c.anim : ""}" data-id="${task.id}" data-state="${task.state}">
    <div class="${c.top}"><div class="${c.info}"><div class="${c.name}" title="${escapeHtml(task.name)}">${escapeHtml(task.name)}</div><div class="${c.meta}">${escapeHtml(rowMeta(task))}</div></div>
    <div class="${c.act}">${rowActions(task, variant)}</div></div>
    <div class="${c.track}"><div class="${c.fill}${indet ? " indet" : ""}" style="width:${pct}%"></div></div>
    <div class="${c.stats}"><span class="${c.pct}">${hasProgress ? Math.floor(pct) + "%" : "—"}</span>
    <span class="${c.stat}">${escapeHtml(rowStatus(task))}</span><span class="${c.state}">${escapeHtml(t("state." + task.state))}</span></div>
  </div>`;
}

export function collectRowRefs(rowEl, variant = "popup") {
  const c = rowClasses(variant);
  return { el: rowEl, fill: rowEl.querySelector("." + c.fill), pct: rowEl.querySelector("." + c.pct), stat: rowEl.querySelector("." + c.stat), meta: rowEl.querySelector("." + c.meta) };
}

export function updateRow(refs, task) {
  const pct = taskPercent(task);
  refs.fill.style.width = pct + "%";
  refs.fill.classList.toggle("indet", task.state === "downloading" && !task.total);
  refs.pct.textContent = (task.total || task.segmentsTotal) ? Math.floor(pct) + "%" : "—";
  refs.stat.textContent = rowStatus(task);
  refs.meta.textContent = rowMeta(task);
}