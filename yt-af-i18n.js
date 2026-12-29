(() => {
  if (self.YTAF_I18N) return;
  const KEY = "ytafSettings", LS = "yt-af-lang";
  const LANGS = [["id", "Indonesia"], ["en", "English"]];
  let lang = "id";
  const toLang = c => /^(id|in)([-_]|$)/i.test(String(c || "")) ? "id" : "en";
  const onYT = () => /(^|\.)youtube\.com$/.test(location.hostname);
  function detect() {
    if (onYT()) {
      const hl = document.documentElement.getAttribute("lang");
      if (hl) return toLang(hl);
      try {
        const pref = (document.cookie.match(/(?:^|;\s*)PREF=([^;]*)/) || [])[1] || "";
        const h = (pref.match(/(?:^|&)hl=([^&]+)/) || [])[1];
        if (h) return toLang(decodeURIComponent(h));
      } catch (e) {}
    }
    try {
      const b = (typeof chrome !== "undefined" && chrome.i18n && chrome.i18n.getUILanguage)
        ? chrome.i18n.getUILanguage() : navigator.language;
      if (b) return toLang(b);
    } catch (e) {}
    return "id";
  }
  try {
    const c = localStorage.getItem(LS);
    lang = (c === "en" || c === "id") ? c : detect();
  } catch (e) { lang = detect(); }
  const listeners = new Set(), roots = [];
  const nodeOrig = new Map(), attrOrig = new Map();
  const ATTRS = ["title", "placeholder", "aria-label"];

  // pasangan [Indonesia, English] — diganti sebagai substring, terpanjang dulu
  const DICT = [
    ["Koneksi ganda mengunduh beberapa bagian file sekaligus. Perubahan langsung berlaku; antrean menyesuaikan otomatis.", "Multiple connections fetch several parts of a file at once. Changes apply immediately; the queue adapts automatically."],
    ["Klik ikon unduh pada daftar format untuk mulai. Unduhan tetap lanjut walau tab ditutup.", "Click a download icon in the format list to start. Downloads keep going even if the tab is closed."],
    ["Buka file perlu gesture browser — ditampilkan di folder", "Opening a file needs a browser gesture — shown in the folder instead"],
    ["Ditambahkan ✔ semua bagian diunduh → merge .mp4 otomatis", "Added ✔ all parts will download → automatic .mp4 merge"],
    ["🔒 URL terenkripsi — perlu dekripsi signature dulu, sedikit lebih lambat", "🔒 Encrypted URL — signature must be decrypted first, a bit slower"],
    ["🐌 URL kena throttle YouTube — unduhan bisa sangat lambat", "🐌 Throttled by YouTube — downloads can be very slow"],
    ["Tidak ada URL dari sumber ini — tidak bisa dipilih", "No URL from this source — cannot be selected"],
    ["URL langsung — siap dipakai, tanpa proses tambahan", "Direct URL — ready to use, no extra processing"],
    ["Tampilkan semua jenis: video, audio, video+audio & subtitle", "Show all types: video, audio, video+audio & subtitles"],
    ["Hanya video-only (tanpa audio) — perlu digabung dengan audio", "Video-only (no audio) — needs to be merged with audio"],
    ["Hanya video+audio dalam 1 file, siap putar tanpa merge", "Video+audio in a single file, ready to play without merging"],
    ["Hanya audio-only (musik / dub bahasa lain)", "Audio-only (music / dubs in other languages)"],
    ["Hanya subtitle asli & terjemahan otomatis", "Original subtitles & auto-translations only"],
    ["Urutkan dari resolusi / kualitas tertinggi", "Sort by highest resolution / quality"],
    ["Urutkan dari ukuran file terbesar", "Sort by largest file size"],
    ["Urutkan dari bitrate tertinggi", "Sort by highest bitrate"],
    ["Urutkan berdasarkan nomor itag", "Sort by itag number"],
    ["SubRip (.srt) — format subtitle paling umum, didukung hampir semua pemutar", "SubRip (.srt) — the most common subtitle format, supported by almost every player"],
    ["WebVTT (.vtt) — format subtitle web / HTML5", "WebVTT (.vtt) — web / HTML5 subtitle format"],
    ["Teks polos (.txt) — isi subtitle tanpa timestamp", "Plain text (.txt) — subtitle text without timestamps"],
    ["XML timedtext (.xml) — format asli YouTube (srv3)", "XML timedtext (.xml) — YouTube's native format (srv3)"],
    ["Custom Merge — merge lokal (ffmpeg.wasm) · tanpa re-encode · codec asli · 1 entri unduhan", "Custom Merge — local merge (ffmpeg.wasm) · no re-encode · original codecs · 1 download entry"],
    ["Bisa pilih banyak bahasa · 1 kualitas per bahasa", "Multiple languages allowed · 1 quality per language"],
    ["Klik: pilih semua / hapus semua seleksi grup ini", "Click: select all / clear all selections in this group"],
    ["Auto-generated (ASR) oleh YouTube", "Auto-generated (ASR) by YouTube"],
    ["Subtitle manual dari kreator", "Manual subtitles from the creator"],
    ["Klik untuk pilih / batal pilih", "Click to select / deselect"],
    ["Klik untuk memilih — hanya 1 video", "Click to select — only 1 video"],
    ["Terjemahan otomatis YouTube (tlang=", "YouTube auto-translate (tlang="],
    ["Terjemahan mesin YouTube · ", "YouTube machine translation · "],
    ["Subtitle asli video ini · ", "Original subtitles of this video · "],
    ["Video (video-only) — pilih 1", "Video (video-only) — pick 1"],
    ["Audio (audio-only) — bisa pilih banyak bahasa", "Audio (audio-only) — multiple languages allowed"],
    ["Subtitle — bisa pilih banyak bahasa", "Subtitles — multiple languages allowed"],
    ["Unduh & Gabung (.mp4)", "Download & Merge (.mp4)"],
    ["Tidak ada unduhan selesai/gagal", "No finished/failed downloads"],
    ["Menyimpan ke folder unduhan…", "Saving to downloads folder…"],
    ["tersimpan di folder unduhan", "saved to the downloads folder"],
    ["Sudah ada di daftar unduhan", "Already in the download list"],
    ["Live stream tidak bisa diunduh", "Live streams can't be downloaded"],
    ["Tidak ada subtitle yang cocok", "No matching subtitles"],
    ["Tidak ada format yang cocok", "No matching formats"],
    ["subtitle kosong — coba Refresh", "empty subtitle — try Refresh"],
    ["URL subtitle disalin ✔", "Subtitle URL copied ✔"],
    ["Subtitle ditambahkan ✔", "Subtitle added ✔"],
    ["Ditambahkan ke unduhan ✔", "Added to downloads ✔"],
    ["Gagal menyiapkan unduhan", "Failed to prepare the download"],
    ["Gagal memproses link", "Failed to process the link"],
    ["Gagal menambah unduhan", "Failed to add the download"],
    ["Ditambahkan ✔ (audio dilewati: ", "Added ✔ (audio skipped: "],
    ["Link dibuka di tab baru ✔", "Link opened in a new tab ✔"],
    ["URL tidak tersedia 🔒", "URL unavailable 🔒"],
    ["URL disalin ✔", "URL copied ✔"],
    ["Gagal menyalin", "Copy failed"],
    ["Gagal mengunduh", "Download failed"],
    ["Menunggu link baru…", "Waiting for a fresh link…"],
    ["Menunggu giliran…", "Waiting in queue…"],
    ["Menggabungkan…", "Merging…"],
    ["Belum ada unduhan", "No downloads yet"],
    ["Tidak ada unduhan", "No downloads"],
    ["Koneksi per item: ", "Connections per item: "],
    ["Unduhan paralel", "Parallel downloads"],
    ["Koneksi / item", "Connections / item"],
    ["Ukuran panel (S/M/L)", "Panel size (S/M/L)"],
    ["Ukuran panel: ", "Panel size: "],
    ["Panel di tengah · toggle ", "Panel centered · toggle "],
    ["Daftar format", "Format list"],
    ["Cari format…", "Search formats…"],
    ["Jenis format: ", "Format type: "],
    ["Jenis format", "Format type"],
    ["Urutkan: ", "Sort by: "],
    ["Urutkan", "Sort by"],
    ["Sumber URL: ", "URL source: "],
    ["Sumber URL", "URL source"],
    ["Klik untuk memakai sumber ini", "Click to use this source"],
    ["Unduh subtitle", "Download subtitle"],
    ["Format subtitle", "Subtitle format"],
    ["Salin URL", "Copy URL"],
    ["Buka di tab", "Open in tab"],
    ["Tampilkan di folder", "Show in folder"],
    ["Hapus dari daftar", "Remove from list"],
    ["Buka file", "Open file"],
    ["Buka YouTube", "Open YouTube"],
    ["Bersihkan", "Clear"],
    ["Coba lagi", "Retry"],
    ["Batalkan", "Cancel"],
    ["Pengaturan", "Settings"],
    ["Tema", "Theme"],
    ["Tutup", "Close"],
    ["Jeda", "Pause"],
    ["Lanjut", "Resume"],
    ["maks 8", "max 8"],
    ["Kualitas", "Quality"],
    ["Ukuran ≈ ", "Size ≈ "],
    ["Ukuran", "Size"],
    ["Semua", "All"],
    ["Kiri atas", "Top left"],
    ["Kanan atas", "Top right"],
    ["Kiri bawah", "Bottom left"],
    ["Kanan bawah", "Bottom right"],
    ["Tengah", "Center"],
    ["Antre", "Queued"],
    ["Mengunduh", "Downloading"],
    ["Dijeda", "Paused"],
    ["Menunggu", "Waiting"],
    ["Menyimpan", "Saving"],
    ["Selesai", "Done"],
    ["Gagal", "Failed"],
    ["dijeda", "paused"],
    [" aktif · ", " active · "],
    [" antre · ", " queued · "],
    [" selesai", " done"],
    [" bagian", " parts"],
    [" bahasa", " languages"],
    ["Bahasa tujuan: ", "Target language: "],
    ["Bahasa: ", "Language: "],
    ["Terjemahan Otomatis", "Auto-Translate"],
    ["Terjemahan Asli", "Original Subtitles"],
    ["Terjemahan otomatis", "Auto-translate"],
    ["sumber: ", "source: "],
    ["Sumber: ", "Source: "],
    ["Pilih video & audio dulu", "Pick video & audio first"],
    ["Pilih video dan audio dulu", "Pick video and audio first"],
    ["Pilih subtitle (multi)", "Pick subtitles (multi)"],
    ["Pilih audio (multi)", "Pick audio (multi)"],
    ["Pilih video", "Pick video"],
    ["Pilihan", "Options"]
  ].sort((a, b) => b[0].length - a[0].length);

  const tr = s => { let out = s; for (const [a, b] of DICT) if (out.indexOf(a) >= 0) out = out.split(a).join(b); return out; };

  function passText(n) {
    if (!n.data || !n.data.trim()) return;
    const rec = nodeOrig.get(n);
    const src = rec && n.data === rec.cur ? rec.orig : n.data;
    const out = lang === "en" ? tr(src) : src;
    if (out !== n.data) n.data = out;
    if (lang === "en" && out !== src) nodeOrig.set(n, { orig: src, cur: out });
    else nodeOrig.delete(n);
  }
  function passAttr(el, name) {
    const v = el.getAttribute(name);
    if (!v) return;
    let m = attrOrig.get(el);
    const rec = m && m[name];
    const src = rec && v === rec.cur ? rec.orig : v;
    const out = lang === "en" ? tr(src) : src;
    if (out !== v) el.setAttribute(name, out);
    if (lang === "en" && out !== src) { if (!m) { m = {}; attrOrig.set(el, m); } m[name] = { orig: src, cur: out }; }
    else if (m) { delete m[name]; if (!Object.keys(m).length) attrOrig.delete(el); }
  }
  function walk(el) {
    const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n; while ((n = tw.nextNode())) passText(n);
    if (el.nodeType === 1) {
      for (const a of ATTRS) if (el.hasAttribute(a)) passAttr(el, a);
      el.querySelectorAll("[title],[placeholder],[aria-label]").forEach(x => { for (const a of ATTRS) if (x.hasAttribute(a)) passAttr(x, a); });
    }
  }
  function prune() {
    if (nodeOrig.size > 400) for (const n of nodeOrig.keys()) if (!n.isConnected) nodeOrig.delete(n);
    if (attrOrig.size > 200) for (const el of attrOrig.keys()) if (!el.isConnected) attrOrig.delete(el);
  }
  let pending = [], queued = false;
  function flush() {
    queued = false;
    const recs = pending; pending = [];
    for (const r of recs) {
      if (r.type === "childList") r.addedNodes.forEach(x => { if (x.nodeType === 3) passText(x); else if (x.nodeType === 1) walk(x); });
      else if (r.type === "characterData") passText(r.target);
      else if (r.type === "attributes") passAttr(r.target, r.attributeName);
    }
    prune();
  }
  function schedule() { if (!queued) { queued = true; queueMicrotask(flush); } }
  function observe(el) {
    if (!el || roots.some(r => r.el === el)) return;
    const mo = new MutationObserver(recs => { pending.push(...recs); schedule(); });
    mo.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    roots.push({ el, mo });
    walk(el);
  }
  function apply() { for (const r of roots) if (r.el.isConnected) walk(r.el); }
  function notify() { listeners.forEach(fn => { try { fn(lang); } catch (e) {} }); }
  function cache() { try { localStorage.setItem(LS, lang); } catch (e) {} }
  function persist(isAuto) {
    if (typeof chrome === "undefined" || !chrome.storage) return;
    chrome.storage.local.get(KEY).then(o => chrome.storage.local.set({ [KEY]: Object.assign({}, o[KEY], { lang, langAuto: isAuto ? 1 : 0 }) })).catch(() => {});
  }
  function set(code) {
    if (code !== "id" && code !== "en") return;
    if (code === lang) { persist(false); return; } // klik bahasa yang sudah aktif = tegaskan pilihan manual
    lang = code; cache(); notify(); apply(); persist(false);
  }
  if (typeof chrome !== "undefined" && chrome.storage) {
    chrome.storage.local.get(KEY).then(o => {
      const s = o[KEY] || {};
      if (s.lang === "en" || s.lang === "id") {
        if (s.langAuto && onYT()) {
          const d = detect();
          if (d !== s.lang) { lang = d; cache(); notify(); apply(); persist(true); return; }
        }
        if (s.lang !== lang) { lang = s.lang; cache(); notify(); apply(); }
      } else {
        const d = detect();
        if (d !== lang) { lang = d; cache(); notify(); apply(); }
        persist(true);
      }
    }).catch(() => {});
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== "local" || !ch[KEY]) return;
      const l = (ch[KEY].newValue || {}).lang;
      if ((l === "en" || l === "id") && l !== lang) { lang = l; cache(); notify(); apply(); }
    });
  }

  const flag = code => code === "en"
    ? `<svg viewBox="0 0 20 14" aria-hidden="true"><clipPath id="yf-en"><rect width="20" height="14" rx="3"/></clipPath><g clip-path="url(#yf-en)"><rect width="20" height="14" fill="#012169"/><path d="M0 0 20 14M20 0 0 14" stroke="#fff" stroke-width="2.8"/><path d="M0 0 20 14M20 0 0 14" stroke="#C8102E" stroke-width="1.2"/><path d="M10 0v14M0 7h20" stroke="#fff" stroke-width="4.6"/><path d="M10 0v14M0 7h20" stroke="#C8102E" stroke-width="2.6"/></g><rect width="20" height="14" rx="3" fill="none" stroke="rgba(0,0,0,.25)" stroke-width=".6"/></svg>`
    : `<svg viewBox="0 0 20 14" aria-hidden="true"><clipPath id="yf-id"><rect width="20" height="14" rx="3"/></clipPath><g clip-path="url(#yf-id)"><rect width="20" height="7" fill="#e11d2e"/><rect y="7" width="20" height="7" fill="#fff"/></g><rect width="20" height="14" rx="3" fill="none" stroke="rgba(0,0,0,.25)" stroke-width=".6"/></svg>`;

  self.YTAF_I18N = { get: () => lang, set, langs: () => LANGS, on: fn => listeners.add(fn), observe, flag, t: tr };
})();