(() => {
  if (self.YTAF_PICKER) return;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const head = (title, closeIco) =>
    '<div class="popttl">' + esc(title) +
    '<button type="button" class="pk-x" data-act="closepop" title="Tutup" aria-label="Tutup">' + closeIco + '</button></div>';
  function render(kind, c) {
    if (kind === "settings") {
      const chips = (attr, cur) => { let h = ""; for (let n = 1; n <= 8; n++) h += '<button type="button" class="chip' + (n === cur ? " sel" : "") + '" data-' + attr + '="' + n + '" title="' + n + '">' + n + '</button>'; return h; };
      return '<div class="pk-set">' + head("Pengaturan", c.close) +
        '<div class="setsec"><div class="setlbl">Koneksi / item <span>maks 8</span></div><div class="chips">' + chips("setconn", c.maxConn) + '</div></div>' +
        '<div class="setsec"><div class="setlbl">Unduhan paralel <span>maks 8</span></div><div class="chips">' + chips("setpar", c.maxPar) + '</div></div>' +
        '<div class="setnote">Koneksi ganda mengunduh beberapa bagian file sekaligus. Perubahan langsung berlaku; antrean menyesuaikan otomatis.</div></div>';
    }
    if (kind === "lang" && c.i18n) {
      const cur = c.i18n.get();
      return '<div class="pk-grid">' + head("Bahasa · Language", c.close) + c.i18n.langs().map(([k, label]) => {
        const fl = c.i18n.flag(k).replace('viewBox="0 0 20 14"', 'viewBox="0 0 20 14" preserveAspectRatio="xMidYMid slice"');
        return '<button type="button" class="sw' + (k === cur ? " sel" : "") + '" data-lang="' + k + '" title="' + esc(c.i18n.tip(k)) + '">' +
          '<span class="dotwrap"><span class="dot pk-flag">' + fl + '</span><span class="ck">' + c.check + '</span></span><span>' + esc(label) + '</span></button>';
      }).join("") + '</div>';
    }
    return '<div class="pk-grid">' + head("Tema", c.close) + c.order.map(k => { const t = c.themes[k];
      return '<button type="button" class="sw' + (k === c.theme ? " sel" : "") + '" data-theme="' + k + '" title="' + esc(t.name) + '">' +
        '<span class="dotwrap"><span class="dot" style="background:linear-gradient(135deg,' + t.acc + ',' + t.tint + ',' + t.acc2 + ')"></span><span class="ck">' + c.check + '</span></span><span>' + esc(t.name) + '</span></button>';
    }).join("") + '</div>';
  }
  self.YTAF_PICKER = { render };
})();