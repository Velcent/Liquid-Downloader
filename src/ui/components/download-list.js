import { icon } from "../icons.js";
import { t } from "../i18n/index.js";
import { formatSpeed } from "../../core/utils/format.js";
import { rowHtml, collectRowRefs, updateRow, rowClasses, ACTIVE_STATES } from "./download-row.js";

export class DownloadList {
  constructor(container, { onAction, summaryEl = null, variant = "popup" } = {}) {
    this.container = container;
    this.summaryEl = summaryEl;
    this.onAction = onAction;
    this.variant = variant;
    this.cls = rowClasses(variant);
    this.tasks = [];
    this.refs = new Map();
    this.signature = "";
    this.prevIds = new Set();
    this.outTimer = 0;
    this.reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.addEventListener("click", event => {
      const button = event.target.closest("button[data-action]");
      if (button && container.contains(button)) this.onAction?.(button.dataset.action, button.dataset.id, event);
    });
  }

  update(tasks) {
    this.tasks = tasks || [];
    const signature = this.tasks.map(task => task.id + ":" + task.state).join("|");
    if (signature !== this.signature) {
      this.signature = signature;
      const fresh = this.tasks.find(task => !this.prevIds.has(task.id));
      const removed = [...this.prevIds].filter(id => !this.tasks.some(task => task.id === id));
      clearTimeout(this.outTimer);
      if (removed.length && this.variant === "panel" && !this.reduceMotion) {
        for (const id of removed) this.refs.get(id)?.el.classList.add("out");
        this.outTimer = setTimeout(() => this.#render(fresh?.id ?? null), 240);
      } else {
        this.#render(fresh?.id ?? null);
      }
    } else {
      this.#tick();
    }
    this.prevIds = new Set(this.tasks.map(task => task.id));
  }

  flash(id) {
    const refs = this.refs.get(id);
    if (!refs || this.reduceMotion) return;
    refs.el.classList.remove(this.cls.flash);
    void refs.el.offsetWidth;
    refs.el.classList.add(this.cls.flash);
  }

  #render(animateId) {
    this.refs.clear();
    if (!this.tasks.length) {
      this.container.innerHTML = `<div class="${this.cls.empty}">${icon("download")}<div>${t("list.emptyTitle")}</div><p>${t("list.emptyHint")}</p></div>`;
    } else {
      this.container.innerHTML = this.tasks.map(task =>
        rowHtml(task, { animate: !this.reduceMotion && task.id === animateId, variant: this.variant })).join("");
      for (const task of this.tasks) {
        const rowEl = this.container.querySelector(`.${this.cls.row}[data-id="${task.id}"]`);
        if (rowEl) this.refs.set(task.id, collectRowRefs(rowEl, this.variant));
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
    this.summaryEl.textContent = t("list.summary", { active, queued, done }) + (totalSpeed > 0 ? " · " + formatSpeed(totalSpeed) : "");
  }
}