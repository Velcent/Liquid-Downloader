import { escapeHtml } from "../../core/utils/text.js";
import { formatBytes, formatSpeed, formatEta, percent } from "../../core/utils/format.js";
import { icon } from "../icons.js";
import { t } from "../i18n/index.js";

export const ACTIVE_STATES = new Set(["downloading", "queued", "saving"]);

/** Dulu meta() popup.js — task.meta (bundle/thumbnail) jadi override. */
export function rowMeta(task) {
  if (task.meta) return task.meta;
  return [
    task.source || "",
    task.formatId ? "#" + task.formatId : "",
    task.segmentsTotal ? t("row.parts", { done: task.segmentsDone, total: task.segmentsTotal }) : ""
  ].filter(Boolean).join(" · ");
}

/** Dulu stat() popup.js & versi panel — kini satu, berbasis key i18n. */
export function rowStatus(task) {
  const sizeOf = total => total ? " / " + formatBytes(total) : "";
  switch (task.state) {
    case "downloading": {
      const eta = task.total && task.speed > 1024
        ? " · " + formatEta((task.total - task.received) / task.speed) : "";
      return formatBytes(task.received, { fallback: "0 B" }) + sizeOf(task.total)
        + " · " + formatSpeed(task.speed) + eta;
    }
    case "queued":  return t("status.queued");
    case "waiting": return task.error || t("status.waiting");
    case "paused":  return formatBytes(task.received, { fallback: "0 B" }) + sizeOf(task.total) + " · " + t("status.paused");
    case "saving":  return task.kind === "bundle" ? (task.mergeMessage || t("status.merging")) : t("status.saving");
    case "done":    return formatBytes(task.total || task.received) + " · " + t("status.saved");
    default:        return task.error || t("status.failed");
  }
}

/** Dulu btns() popup.js. */
export function rowActions(task) {
  const button = (action, iconName, title, danger = false) =>
    `<button class="ld-ib${danger ? " danger" : ""}" data-action="${action}" data-id="${task.id}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}">${icon(iconName)}</button>`;
  if (task.state === "done") {
    return button("open", "openExternal", t("action.openFile"))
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

export function rowHtml(task, { animate = false } = {}) {
  const pct = taskPercent(task);
  const indeterminate = task.state === "downloading" && !task.total;
  const hasProgress = task.total || task.segmentsTotal;
  return `<div class="ld-row${animate ? " anim" : ""}" data-id="${task.id}" data-state="${task.state}">
    <div class="ld-top">
      <div class="ld-info">
        <div class="ld-name" title="${escapeHtml(task.name)}">${escapeHtml(task.name)}</div>
        <div class="ld-meta">${escapeHtml(rowMeta(task))}</div>
      </div>
      <div class="ld-act">${rowActions(task)}</div>
    </div>
    <div class="ld-track"><div class="ld-fill${indeterminate ? " indet" : ""}" style="width:${pct}%"></div></div>
    <div class="ld-stats">
      <span class="ld-pct">${hasProgress ? Math.floor(pct) + "%" : "—"}</span>
      <span class="ld-stat">${escapeHtml(rowStatus(task))}</span>
      <span class="ld-state">${escapeHtml(t("state." + task.state))}</span>
    </div>
  </div>`;
}

export function collectRowRefs(rowEl) {
  return {
    el: rowEl,
    fill: rowEl.querySelector(".ld-fill"),
    pct: rowEl.querySelector(".ld-pct"),
    stat: rowEl.querySelector(".ld-stat"),
    meta: rowEl.querySelector(".ld-meta")
  };
}

/** Update murah tanpa re-render HTML (dulu tick() popup.js). */
export function updateRow(refs, task) {
  const pct = taskPercent(task);
  refs.fill.style.width = pct + "%";
  refs.fill.classList.toggle("indet", task.state === "downloading" && !task.total);
  refs.pct.textContent = (task.total || task.segmentsTotal) ? Math.floor(pct) + "%" : "—";
  refs.stat.textContent = rowStatus(task);
  refs.meta.textContent = rowMeta(task);
}