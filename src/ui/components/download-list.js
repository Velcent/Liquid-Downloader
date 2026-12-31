import { icon } from "../icons.js";
import { t } from "../i18n/index.js";
import { formatSpeed } from "../../core/utils/format.js";
import { rowHtml, collectRowRefs, updateRow, ACTIVE_STATES } from "./download-row.js";

/**
 * Daftar unduhan bersama popup & panel.
 * Dulu: render()/tick()/applySnapshot()/REF/prevIds/lastStructSig diduplikasi di popup.js & panel.js.
 * Strategi: re-render penuh HANYA jika struktur berubah (id:state), selain itu update teks/progress saja.
 */
export class DownloadList {
  constructor(container, { onAction, summaryEl = null } = {}) {
    this.container = container;
    this.summaryEl = summaryEl;
    this.onAction = onAction;
    this.tasks = [];
    this.refs = new Map();
    this.signature = "";
    this.prevIds = new Set();
    this.reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

    container.addEventListener("click", event => {
      const button = event.target.closest("button[data-action]");
      if (button && container.contains(button)) {
        this.onAction?.(button.dataset.action, button.dataset.id, event);
      }
    });
  }

  update(tasks) {
    this.tasks = tasks || [];
    const signature = this.tasks.map(task => task.id + ":" + task.state).join("|");
    if (signature !== this.signature) {
      this.signature = signature;
      const fresh = this.tasks.find(task => !this.prevIds.has(task.id));
      this.#render(fresh?.id ?? null);
    } else {
      this.#tick();
    }
    this.prevIds = new Set(this.tasks.map(task => task.id));
  }

  /** Sorot baris duplikat (dulu flashRow panel.js). */
  flash(id) {
    const refs = this.refs.get(id);
    if (!refs || this.reduceMotion) return;
    refs.el.classList.remove("ld-flash");
    void refs.el.offsetWidth;
    refs.el.classList.add("ld-flash");
  }

  #render(animateId) {
    this.refs.clear();
    if (!this.tasks.length) {
      this.container.innerHTML =
        `<div class="ld-empty">${icon("download")}<div>${t("list.emptyTitle")}</div><p>${t("list.emptyHint")}</p></div>`;
    } else {
      this.container.innerHTML = this.tasks
        .map(task => rowHtml(task, { animate: !this.reduceMotion && task.id === animateId })).join("");
      for (const task of this.tasks) {
        const rowEl = this.container.querySelector(`.ld-row[data-id="${task.id}"]`);
        if (rowEl) this.refs.set(task.id, collectRowRefs(rowEl));
      }
    }
    this.#tick();
  }

  #tick() {
    for (const task of this.tasks) {
      const refs = this.refs.get(task.id);
      if (refs) updateRow(refs, task);
    }
    if (!this.summaryEl) return;
    if (!this.tasks.length) { this.summaryEl.textContent = t("list.none"); return; }
    const active = this.tasks.filter(task => task.state === "downloading").length;
    const queued = this.tasks.filter(task => task.state === "queued" || task.state === "waiting").length;
    const done = this.tasks.filter(task => task.state === "done").length;
    const totalSpeed = this.tasks.reduce((sum, task) => sum + (task.state === "downloading" ? task.speed || 0 : 0), 0);
    this.summaryEl.textContent = t("list.summary", { active, queued, done })
      + (totalSpeed > 0 ? " · " + formatSpeed(totalSpeed) : "");
  }
}