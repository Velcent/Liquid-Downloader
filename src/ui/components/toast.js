import { escapeHtml } from "../../core/utils/text.js";

let timer = 0;
export function toast(msg, { error = false, loading = false } = {}) {
  let el = document.querySelector("#ytaf-root #ytaf-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "ytaf-toast";
    el.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(16px);z-index:2147483647;padding:10px 18px;border-radius:999px;font-size:12px;background:var(--popTint,#111);color:var(--txt,#eee);border:1px solid var(--hair2,#333);opacity:0;transition:opacity .35s,transform .45s cubic-bezier(.22,1.4,.36,1)";
    document.body.appendChild(el);
  }
  el.innerHTML = (loading ? '<span class="ytaf-ldspin"></span>' : "") + escapeHtml(msg);
  el.className = (error ? "err " : "") + (loading ? "load " : "") + "show";
  if (el.style.position === "fixed") { el.style.opacity = "1"; el.style.transform = "translateX(-50%) translateY(0)"; }
  clearTimeout(timer);
  timer = setTimeout(() => {
    el.classList.remove("show");
    if (el.style.position === "fixed") { el.style.opacity = "0"; el.style.transform = "translateX(-50%) translateY(16px)"; }
  }, 3200);
}