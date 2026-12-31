import { escapeHtml } from "../../core/utils/text.js";
import { I_CHECK, I_MINUS } from "../icons.js";

/** Dropdown tunggal gaya v3: #ytaf-dd (toolbar/src) & #ytaf-mmdd (baris merge). */
const DD = { open: false, btn: null, el: null, root: null, multi: false, opts: [], act: -1, onPick: null, refresh: null, raf: 0 };

function elementFor(anchor) {
  const root = anchor.closest("#ytaf-root");
  if (!root) return null;
  const id = anchor.dataset.mm ? "ytaf-mmdd" : "ytaf-dd";
  let el = root.querySelector("#" + id);
  if (!el) {
    el = document.createElement("div");
    el.id = id; el.setAttribute("role", "listbox"); el.tabIndex = -1;
    root.appendChild(el);
  }
  return { root, el };
}

function placeDD() {
  if (!DD.btn || !DD.el) return;
  const r = DD.btn.getBoundingClientRect();
  const vr = DD.root.getBoundingClientRect();
  DD.el.style.minWidth = Math.max(132, r.width) + "px";
  DD.el.style.maxWidth = Math.min(280, vr.width - 16) + "px";
  const w = DD.el.offsetWidth, h = DD.el.offsetHeight;
  const left = Math.min(Math.max(r.left, vr.left + 8), vr.right - w - 8);
  const below = vr.bottom - r.bottom - 14, above = r.top - vr.top - 14;
  let up = false, top;
  if (h <= below) top = r.bottom + 6;
  else if (h <= above || above > below) { top = r.top - h - 6; up = true; }
  else top = vr.bottom - h - 8;
  top = Math.min(Math.max(top, vr.top + 8), vr.bottom - h - 8);
  DD.el.classList.toggle("up", up);
  DD.el.style.left = (left - vr.left) + "px";
  DD.el.style.top = (top - vr.top) + "px";
}

function renderOptions() {
  const prefix = DD.el.id === "ytaf-mmdd" ? "ytaf-mmopt-" : "ytaf-opt-";
  DD.el.innerHTML = DD.opts.map((it, i) =>
    `<button type="button" role="option" id="${prefix}${i}" class="ytaf-opt${i === DD.act ? " act" : ""}${it.selected ? " sel" : ""}${it.group ? " mm-grp" : ""}${it.group && it.part ? " part" : ""}" data-i="${i}" aria-selected="${it.selected ? "true" : "false"}"${it.disabled ? " disabled" : ""}${it.tip ? ` title="${escapeHtml(it.tip)}"` : ""}>` +
    (it.icon ? `<span class="ytaf-optico">${it.icon}</span>` : `<span class="ytaf-ck2">${it.group && it.part ? I_MINUS : I_CHECK}</span>`) +
    `<span class="ytaf-optlbl">${escapeHtml(it.label)}</span>` +
    (it.mark ? `<span class="ytaf-mark">${escapeHtml(it.mark)}</span>` : "") + `</button>`).join("");
  DD.el.setAttribute("aria-activedescendant", prefix + DD.act);
}

function loop() { if (!DD.open) return; placeDD(); DD.raf = requestAnimationFrame(loop); }

export function openDropdown(btn, { options, multi = false, onPick, refresh = null }) {
  if (!options.length) return;
  closeDropdown(false);
  const found = elementFor(btn);
  if (!found) return;
  DD.open = true; DD.btn = btn; DD.root = found.root; DD.el = found.el;
  DD.multi = multi; DD.opts = options; DD.onPick = onPick; DD.refresh = refresh;
  DD.act = Math.max(0, options.findIndex(i => i.selected && !i.disabled));
  DD.el.setAttribute("aria-multiselectable", multi ? "true" : "false");
  renderOptions();
  btn.setAttribute("aria-expanded", "true");
  const wrap = btn.closest(".ytaf-selwrap"); if (wrap) wrap.classList.add("dd-open");
  placeDD();
  DD.el.classList.add("open");
  DD.el.focus({ preventScroll: true });
  const act = DD.el.children[DD.act]; if (act) act.scrollIntoView({ block: "nearest" });
  DD.raf = requestAnimationFrame(loop);
}

export function closeDropdown(refocus = true) {
  if (!DD.open) return;
  DD.open = false;
  DD.el.classList.remove("open");
  if (DD.btn) {
    DD.btn.setAttribute("aria-expanded", "false");
    const w = DD.btn.closest(".ytaf-selwrap"); if (w) w.classList.remove("dd-open");
    if (refocus && DD.btn.isConnected) DD.btn.focus({ preventScroll: true });
  }
  DD.btn = null; DD.opts = [];
  if (DD.raf) { cancelAnimationFrame(DD.raf); DD.raf = 0; }
}

export const dropdownOpen = () => DD.open;
export const dropdownElements = () => [DD.el, DD.btn];

function pick(i) {
  const it = DD.opts[i];
  if (!it || it.disabled) return;
  if (DD.multi || it.group) {
    DD.onPick?.(it);
    if (DD.refresh) { DD.opts = DD.refresh(); renderOptions(); placeDD(); }
    return;
  }
  const cb = DD.onPick;
  closeDropdown(false);
  cb?.(it);
}

document.addEventListener("click", event => {
  if (!DD.open) return;
  const opt = event.target.closest?.(".ytaf-opt");
  if (opt && DD.el.contains(opt)) { event.stopPropagation(); pick(+opt.dataset.i); return; }
  if (DD.el.contains(event.target) || DD.btn?.contains(event.target)) return;
  closeDropdown(false);
}, true);

document.addEventListener("keydown", event => {
  if (!DD.open) return;
  const n = DD.opts.length;
  const move = d => {
    let i = DD.act;
    for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (!DD.opts[i].disabled) break; }
    DD.act = i; renderOptions();
    DD.el.children[i]?.scrollIntoView({ block: "nearest" });
    event.preventDefault();
  };
  if (event.key === "ArrowDown") move(1);
  else if (event.key === "ArrowUp") move(-1);
  else if (event.key === "Home") { DD.act = 0; renderOptions(); event.preventDefault(); }
  else if (event.key === "End") { DD.act = n - 1; renderOptions(); event.preventDefault(); }
  else if (event.key === "Enter" || event.key === " ") { pick(DD.act); event.preventDefault(); }
  else if (event.key === "Escape" || event.key === "Tab") closeDropdown();
}, true);