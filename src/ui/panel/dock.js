import { t } from "../i18n/index.js";
import { toast } from "../components/toast.js";
import { closeDropdown } from "../components/dropdown.js";
import { closePicker, pickerOpen } from "../components/picker.js";
import { burstAt } from "./liquid-glass.js";

const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const DOCKS = ["tl", "tr", "bl", "br"];
const M_TOG = 16, GAP = 18;
const ZLBL = z => t("pos." + z);

export function initDock({ root, tog, panel, isFs }) {
  let dock = "br", centered = false, drag = null, guidesEl = null, dockInited = false;
  try { dock = localStorage.getItem("yt-af-dock") || "br"; centered = localStorage.getItem("yt-af-center") === "1"; } catch (e) {}
  if (DOCKS.indexOf(dock) < 0) dock = "br";
  const glideT = new Map();

  function glide(el, on) {
    clearTimeout(glideT.get(el));
    el.classList.toggle("ytaf-glide", !!on && !RM);
    if (on && !RM) glideT.set(el, setTimeout(() => { el.classList.remove("ytaf-glide"); place(false); }, 560));
  }
  function dockGeom() {
    const vw = innerWidth, vh = innerHeight;
    const tw = tog.offsetWidth || 132, th = tog.offsetHeight || 50;
    const pw = panel.offsetWidth || 644, ph = panel.offsetHeight || 520;
    const L = dock.endsWith("l"), T = dock.startsWith("t");
    const tx = L ? M_TOG : vw - M_TOG - tw, ty = T ? M_TOG : vh - M_TOG - th;
    let px = centered ? (vw - pw) / 2 : (L ? M_TOG : vw - M_TOG - pw);
    let py = centered ? (vh - ph) / 2 : (T ? M_TOG + th + GAP : vh - M_TOG - th - GAP - ph);
    px = Math.max(8, Math.min(px, vw - pw - 8));
    py = Math.max(8, Math.min(py, vh - ph - 8));
    return { vw, vh, tw, th, pw, ph, tx, ty, px, py };
  }
  function placeTog(anim) { glide(tog, anim); const g = dockGeom(); tog.style.right = tog.style.bottom = "auto"; tog.style.left = g.tx + "px"; tog.style.top = g.ty + "px"; }
  function placePanel(anim) { glide(panel, anim); const g = dockGeom(); panel.style.right = panel.style.bottom = "auto"; panel.style.left = g.px + "px"; panel.style.top = g.py + "px"; }
  function place(anim) { if (!root || !tog || !panel || isFs()) return; placeTog(anim); placePanel(anim); }

  function zoneFor(cx, cy, allowCenter) {
    const vw = innerWidth, vh = innerHeight;
    if (allowCenter && Math.abs(cx - vw / 2) < vw * .16 && Math.abs(cy - vh / 2) < vh * .16) return "c";
    return (cy < vh / 2 ? "t" : "b") + (cx < vw / 2 ? "l" : "r");
  }
  const gIco = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  function buildGuides() {
    guidesEl = document.createElement("div");
    guidesEl.id = "ytaf-guides"; guidesEl.setAttribute("aria-hidden", "true");
    const defs = [
      ["tl", '<path d="M15 15 9 9"/><path d="M9 14V9h5"/>'],
      ["tr", '<path d="M9 15l6-6"/><path d="M10 9h5v5"/>'],
      ["bl", '<path d="M15 9l-6 6"/><path d="M9 10v5h5"/>'],
      ["br", '<path d="M9 9l6 6"/><path d="M15 10v5h-5"/>'],
      ["c", '<rect x="7.5" y="7.5" width="9" height="9" rx="2.5"/><path d="M12 3.5v2.5M12 18v2.5M3.5 12H6M18 12h2.5"/>']
    ];
    guidesEl.innerHTML = defs.map(([z, d]) => '<div class="ytaf-guide' + (z === "c" ? " ytaf-gc" : "") + '" data-zone="' + z + '">' + gIco(d) + "<span>" + ZLBL(z) + "</span></div>").join("");
    root.appendChild(guidesEl);
  }
  function guideZone(z) { if (guidesEl) guidesEl.querySelectorAll(".ytaf-guide").forEach(el => el.classList.toggle("on", el.dataset.zone === z)); }

  function onDockDown(ev) {
    if (drag || isFs() || (ev.button != null && ev.button !== 0)) return;
    const target = ev.target;
    let kind, el;
    if (tog.contains(target)) { kind = "tog"; el = tog; }
    else if (panel.contains(target) && panel.style.visibility === "visible") {
      if (target.closest("button,input,select,textarea,a,.ytaf-tabs,.ytaf-selwrap")) return;
      if (!target.closest(".ytaf-head,.ytaf-bar,.ytaf-cur")) return;
      kind = "panel"; el = panel;
    } else return;
    const r = el.getBoundingClientRect();
    drag = { kind, el, id: ev.pointerId, dx: ev.clientX - r.left, dy: ev.clientY - r.top,
      sx: ev.clientX, sy: ev.clientY, moved: false, zone: kind === "tog" ? dock : (centered ? "c" : dock) };
    try { el.setPointerCapture(ev.pointerId); } catch (e) {}
  }
  function onDockMove(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 6) return;
      drag.moved = true;
      glide(drag.el, false);
      drag.el.classList.add("ytaf-drag");
      root.classList.add("ytaf-dragging", "ytaf-guides-on");
      root.dataset.dragkind = drag.kind;
      guideZone(drag.zone);
      closeDropdown(false); if (pickerOpen()) closePicker();
    }
    const g = dockGeom();
    const w = drag.kind === "tog" ? g.tw : g.pw, h = drag.kind === "tog" ? g.th : g.ph;
    const x = Math.max(6, Math.min(ev.clientX - drag.dx, g.vw - w - 6));
    const y = Math.max(6, Math.min(ev.clientY - drag.dy, g.vh - h - 6));
    drag.el.style.left = x + "px"; drag.el.style.top = y + "px";
    const z = zoneFor(x + w / 2, y + h / 2, drag.kind === "panel");
    if (z !== drag.zone) {
      drag.zone = z; guideZone(z);
      if (drag.kind === "tog") { dock = z; centered = false; placePanel(true); }
      else if (z === "c") { centered = true; }
      else { dock = z; centered = false; placeTog(true); }
    }
  }
  function onDockUp(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    const d = drag; drag = null;
    try { d.el.releasePointerCapture(ev.pointerId); } catch (e) {}
    d.el.classList.remove("ytaf-drag");
    root.classList.remove("ytaf-dragging", "ytaf-guides-on");
    delete root.dataset.dragkind;
    guideZone("");
    if (!d.moved) return;
    if (d.kind === "tog") {
      const kill = e => { e.stopPropagation(); e.preventDefault(); tog.removeEventListener("click", kill, true); };
      tog.addEventListener("click", kill, true);
      setTimeout(() => tog.removeEventListener("click", kill, true), 400);
    }
    const r = d.el.getBoundingClientRect();
    try { localStorage.setItem("yt-af-dock", dock); localStorage.setItem("yt-af-center", centered ? "1" : "0"); } catch (e) {}
    place(true);
    burstAt(r.left + r.width / 2, r.top + r.height / 2);
    toast(d.kind === "tog" ? "Toggle → " + ZLBL(dock) : (centered ? t("pos.c") + " · toggle " + ZLBL(dock) : "Panel → " + ZLBL(dock)));
  }

  function ensureDock() {
    if (dockInited) return;
    dockInited = true;
    buildGuides();
    place(false);
    const ro = new ResizeObserver(() => {
      if (drag || isFs()) return;
      if (tog.classList.contains("ytaf-glide") || panel.classList.contains("ytaf-glide")) return;
      place(false);
    });
    ro.observe(tog); ro.observe(panel);
    window.addEventListener("resize", () => { if (!drag) place(false); });
    root.addEventListener("pointerdown", onDockDown);
    window.addEventListener("pointermove", onDockMove);
    window.addEventListener("pointerup", onDockUp);
    window.addEventListener("pointercancel", onDockUp);
  }
  ensureDock();
  return { place };
}