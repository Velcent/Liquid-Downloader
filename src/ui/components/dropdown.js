import { escapeHtml } from "../../core/utils/text.js";
import { icon } from "../icons.js";

let current = null;

export function closeDropdown() {
  if (!current) return;
  const { el, onClose, outside, reposition, keys } = current;
  el.remove();
  document.removeEventListener("pointerdown", outside, true);
  window.removeEventListener("resize", reposition);
  document.removeEventListener("scroll", reposition, true);
  document.removeEventListener("keydown", keys, true);
  current = null;
  onClose?.();
}

export function openDropdown(anchor, { options, multi = false, onPick, onClose }) {
  closeDropdown();
  const el = document.createElement("div");
  el.className = "ld-dd ld-scope";
  el.setAttribute("role", "listbox");
  const scope = anchor.closest(".ld-scope");
  if (scope) {
    el.style.cssText = scope.style.cssText;
    el.classList.toggle("light", scope.classList.contains("light"));
  }
  el.innerHTML = options.map((opt, i) => opt.group
    ? `<div class="ld-dd-group">${escapeHtml(opt.group)}</div>`
    : `<button type="button" class="ld-dd-opt${opt.selected ? " sel" : ""}${opt.disabled ? " disabled" : ""}" data-i="${i}" role="option" aria-selected="${!!opt.selected}" ${opt.disabled ? "disabled" : ""}>
        <span class="ld-dd-check">${multi ? icon("check") : ""}</span>
        <span class="ld-dd-label">${escapeHtml(opt.label)}${opt.sub ? `<small>${escapeHtml(opt.sub)}</small>` : ""}</span>
        ${opt.badge ? `<span class="ld-dd-badge">${escapeHtml(opt.badge)}</span>` : ""}
      </button>`).join("");
  document.body.appendChild(el);

  const reposition = () => {
    const rect = anchor.getBoundingClientRect();
    el.style.minWidth = Math.max(rect.width, 220) + "px";
    let top = rect.bottom + 6;
    if (top + el.offsetHeight > innerHeight - 8) top = Math.max(8, rect.top - el.offsetHeight - 6);
    const left = Math.min(Math.max(8, rect.left), innerWidth - el.offsetWidth - 8);
    el.style.top = top + "px";
    el.style.left = left + "px";
  };
  const outside = event => {
    if (!el.contains(event.target) && !anchor.contains(event.target)) closeDropdown();
  };
  const enabled = () => [...el.querySelectorAll(".ld-dd-opt:not(.disabled)")];
  const keys = event => {
    const items = enabled();
    const index = items.indexOf(document.activeElement);
    if (event.key === "Escape") { event.preventDefault(); closeDropdown(); anchor.focus(); }
    else if (event.key === "ArrowDown") { event.preventDefault(); (items[index + 1] || items[0])?.focus(); }
    else if (event.key === "ArrowUp") { event.preventDefault(); (items[index - 1] || items[items.length - 1])?.focus(); }
    else if (event.key === "Home") { event.preventDefault(); items[0]?.focus(); }
    else if (event.key === "End") { event.preventDefault(); items[items.length - 1]?.focus(); }
  };
  el.addEventListener("click", event => {
    const button = event.target.closest("[data-i]");
    if (!button) return;
    const opt = options[+button.dataset.i];
    if (opt.disabled) return;
    onPick(opt, event);
    if (!multi) closeDropdown();
    else {
      button.classList.toggle("sel");
      button.setAttribute("aria-selected", button.classList.contains("sel"));
    }
  });
  document.addEventListener("pointerdown", outside, true);
  window.addEventListener("resize", reposition);
  document.addEventListener("scroll", reposition, true);
  document.addEventListener("keydown", keys, true);
  current = { el, onClose, outside, reposition, keys };
  reposition();
  enabled()[0]?.focus();
  return el;
}