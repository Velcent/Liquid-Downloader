import { escapeHtml } from "../../core/utils/text.js";
import { I_CHECK, I_MINUS } from "../icons.js";

/** Dropdown tunggal gaya v3: #ytaf-dd (toolbar) & #ytaf-mmdd (baris merge). */
const DD = { open: false, btn: null, el: null, root: null, multi: false, opts: [], act: -1, onPick: null, refresh: null };

const idPrefix = () => (DD.el && DD.el.id === "ytaf-mmdd") ? "ytaf-mmopt-" : "ytaf-opt-";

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
  /* pasang hover sekali saja — termasuk untuk #ytaf-dd yang sudah ada di HTML awal */
  if (!el.__ytafHover) {
    el.__ytafHover = true;
    el.addEventListener("pointermove", ev => {
      if (!DD.open || DD.el !== el) return;
      const opt = ev.target.closest?.(".ytaf-opt");
      if (!opt || opt.disabled) return;
      const i = +opt.dataset.i;
      if (i !== DD.act) { DD.act = i; markAct(false); }
    });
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

/* reposisi berbasis event (bukan polling tiap frame) — di-coalesce lewat satu rAF */
let repoRaf = 0;
function queuePlace() {
  if (!DD.open || repoRaf) return;
  repoRaf = requestAnimationFrame(() => { repoRaf = 0; if (DD.open) placeDD(); });
}
window.addEventListener("resize", queuePlace);
window.addEventListener("scroll", queuePlace, true);

function renderOptions() {
  const p = idPrefix();
  DD.el.innerHTML = DD.opts.map((it, i) =>
    `<button type="button" role="option" id="${p}${i}" class="ytaf-opt${i === DD.act ? " act" : ""}${it.selected ? " sel" : ""}${it.group ? " mm-grp" : ""}${it.group && it.part ? " part" : ""}" data-i="${i}" aria-selected="${it.selected ? "true" : "false"}"${it.disabled ? " disabled" : ""}${it.tip ? ` title="${escapeHtml(it.tip)}"` : ""}>` +
    (it.icon ? `<span class="ytaf-optico">${it.icon}</span>` : `<span class="ytaf-ck2">${it.group && it.part ? I_MINUS : I_CHECK}</span>`) +
    `<span class="ytaf-optlbl">${escapeHtml(it.label)}</span>` +
    ((it.mark || it.badge) ? `<span class="ytaf-mark">${escapeHtml(it.mark || it.badge)}</span>` : "") + `</button>`).join("");
  syncActive();
}

/** Tandai item aktif TANPA rebuild DOM & TANPA memindah fokus. */
function markAct(scroll = true) {
  const kids = DD.el.children;
  for (let i = 0; i < kids.length; i++) kids[i].classList.toggle("act", i === DD.act);
  syncActive();
  if (!scroll) return;
  const el = kids[DD.act];
  if (!el) return;
  const top = el.offsetTop, bottom = top + el.offsetHeight;
  if (top < DD.el.scrollTop) DD.el.scrollTop = Math.max(0, top - 4);
  else if (bottom > DD.el.scrollTop + DD.el.clientHeight) DD.el.scrollTop = bottom - DD.el.clientHeight + 4;
}

/* aria-activedescendant dipasang di tombol (fokus tetap di tombol) & di listbox */
function syncActive() {
  const id = idPrefix() + DD.act;
  DD.el.setAttribute("aria-activedescendant", id);
  if (DD.btn) DD.btn.setAttribute("aria-activedescendant", id);
}

function step(d, times = 1) {
  const n = DD.opts.length;
  if (!n) return;
  let i = DD.act;
  for (let s = 0; s < times; s++) {
    for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (!DD.opts[i].disabled) break; }
  }
  DD.act = i;
  markAct();
}

function edge(last) {
  const n = DD.opts.length;
  for (let k = 0; k < n; k++) {
    const i = last ? n - 1 - k : k;
    if (!DD.opts[i].disabled) { DD.act = i; markAct(); return; }
  }
}

/** Multi-pick: rebuild daftar, posisi scroll & item aktif dipertahankan. */
function applyRefresh() {
  const prevKey = DD.opts[DD.act]?.key;
  const st = DD.el.scrollTop;
  DD.opts = DD.refresh();
  renderOptions();
  const idx = DD.opts.findIndex(o => o.key === prevKey && !o.group);
  DD.act = idx >= 0 ? idx : Math.max(0, Math.min(DD.act, DD.opts.length - 1));
  markAct(false);
  DD.el.scrollTop = st;
  placeDD();
}

function pick(i) {
  const it = DD.opts[i];
  if (!it || it.disabled) return;
  if (DD.multi || it.group) {
    DD.onPick?.(it);
    if (DD.refresh) applyRefresh();
    return;
  }
  const cb = DD.onPick;
  closeDropdown(true);
  cb?.(it);
}

export function openDropdown(btn, { options, multi = false, onPick, refresh = null }) {
  if (DD.open && DD.btn === btn) return closeDropdown();   // toggle: klik tombol sama → tutup
  if (!options.length) return;
  closeDropdown(false);
  const found = elementFor(btn);
  if (!found) return;
  DD.open = true; DD.btn = btn; DD.root = found.root; DD.el = found.el;
  DD.multi = multi; DD.opts = options; DD.onPick = onPick; DD.refresh = refresh;
  DD.act = Math.max(0, options.findIndex(o => o.selected && !o.disabled));
  DD.el.setAttribute("aria-multiselectable", multi ? "true" : "false");
  renderOptions();
  btn.setAttribute("aria-expanded", "true");
  const wrap = btn.closest(".ytaf-selwrap"); if (wrap) wrap.classList.add("dd-open");
  placeDD();
  DD.el.classList.add("open");
  /* KUNCI PERBAIKAN: fokus TETAP di tombol, jangan pindah ke overlay listbox.
     Ini menghindari rebutan fokus dengan halaman host yang bikin UI freeze. */
  if (document.activeElement !== btn) btn.focus({ preventScroll: true });
  markAct();
}

export function closeDropdown(refocus = true) {
  if (!DD.open) return;
  DD.open = false;
  DD.el.classList.remove("open");
  const btn = DD.btn;
  if (btn) {
    btn.setAttribute("aria-expanded", "false");
    btn.removeAttribute("aria-activedescendant");
    const w = btn.closest(".ytaf-selwrap"); if (w) w.classList.remove("dd-open");
    /* refocus hanya kalau fokus masih di area dropdown — jangan rebut dari halaman */
    const ae = document.activeElement;
    if (refocus && btn.isConnected && (ae === btn || DD.el.contains(ae))) btn.focus({ preventScroll: true });
  }
  DD.btn = null; DD.opts = [];
  if (repoRaf) { cancelAnimationFrame(repoRaf); repoRaf = 0; }
}

export const dropdownOpen = () => DD.open;
export const dropdownElements = () => [DD.el, DD.btn];

document.addEventListener("click", event => {
  if (!DD.open) return;
  const opt = event.target.closest?.(".ytaf-opt");
  if (opt && DD.el.contains(opt)) { event.stopPropagation(); pick(+opt.dataset.i); return; }
  if (DD.el.contains(event.target) || DD.btn?.contains(event.target)) return;
  closeDropdown(false);
}, true);

document.addEventListener("keydown", event => {
  if (!DD.open) return;
  /* hanya proses kalau fokus benar-benar di tombol/listbox dropdown.
     Kalau fokus sudah di luar (mis. direbut halaman), biarkan halaman menangani → tidak freeze. */
  const ae = document.activeElement;
  const inDD = ae === DD.btn || ae === DD.el || DD.el.contains(ae) || DD.btn?.contains(ae);
  if (!inDD) return;
  const tag = event.target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || event.target?.isContentEditable) return;
  const stop = () => { event.preventDefault(); event.stopPropagation(); };
  switch (event.key) {
    case "ArrowDown": stop(); step(1); break;
    case "ArrowUp":   stop(); step(-1); break;
    case "Home":      stop(); edge(false); break;
    case "End":       stop(); edge(true); break;
    case "PageDown":  stop(); step(1, Math.max(1, Math.floor(DD.el.clientHeight / 34) - 1)); break;
    case "PageUp":    stop(); step(-1, Math.max(1, Math.floor(DD.el.clientHeight / 34) - 1)); break;
    case "Enter":
    case " ":         stop(); pick(DD.act); break;
    case "Escape":    stop(); closeDropdown(); break;
    case "Tab":       closeDropdown(false); break;
  }
}, true);