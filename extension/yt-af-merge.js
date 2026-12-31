(() => {
  const TAGDL = "__YTAF_DL__";
  const LIMIT = 1.5 * 1073741824; // batas praktis memori wasm/browser
  let ff = null, loading = null, chain = Promise.resolve(), cur = null;
  const jobs = new Map(), LOGS = [];
  self.__ytafMergeBusy = 0;

  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open("ytaf-dl", 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("kv")) r.result.createObjectStore("kv"); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  async function kvGet(k) { const d = await db(); return new Promise((res, rej) => {
    const t = d.transaction("kv", "readonly").objectStore("kv").get(k);
    t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error); }); }

  const prog = (id, msg) => { try { chrome.runtime.sendMessage({ [TAGDL]: "merge-progress", id, msg }).catch(() => {}); } catch (e) {} };

  async function getFF() {
    if (ff && ff.loaded) return ff;
    if (loading) return loading;
    loading = (async () => {
      if (typeof FFmpegWASM === "undefined") throw new Error("lib/ffmpeg belum lengkap (unduh 4 file ffmpeg.wasm)");
      const f = new FFmpegWASM.FFmpeg();
      f.on("log", ({ message }) => { LOGS.push(message); if (LOGS.length > 80) LOGS.shift(); });
      f.on("progress", ({ time }) => {
        if (!cur || !cur.dur) return;
        const p = Math.max(0, Math.min(99, Math.round(time / 1e6 / cur.dur * 100)));
        if (p !== cur.last) { cur.last = p; prog(cur.id, "Menggabungkan… " + p + "%"); }
      });
      // PENTING: tanpa classWorkerURL → worker classic 814.ffmpeg.js dari folder yang sama.
      await f.load({
        coreURL: chrome.runtime.getURL("lib/ffmpeg/ffmpeg-core.js"),
        wasmURL: chrome.runtime.getURL("lib/ffmpeg/ffmpeg-core.wasm")
      });
      ff = f; return f;
    })();
    try { return await loading; } finally { loading = null; }
  }

  // ISO 639-1 → 639-2/T untuk metadata bahasa track MP4
  const ISO = {af:"afr",am:"amh",ar:"ara",az:"aze",be:"bel",bg:"bul",bn:"ben",bs:"bos",ca:"cat",ceb:"ceb",cs:"ces",da:"dan",de:"deu",el:"ell",en:"eng",es:"spa",et:"est",eu:"eus",fa:"fas",fi:"fin",fil:"fil",fr:"fra",gl:"glg",gu:"guj",haw:"haw",he:"heb",hi:"hin",hmn:"hmn",hr:"hrv",ht:"hat",hu:"hun",hy:"hye",id:"ind",is:"isl",it:"ita",iw:"heb",ja:"jpn",jv:"jav",ka:"kat",kk:"kaz",km:"khm",kn:"kan",ko:"kor",ku:"kur",ky:"kir",lb:"ltz",lo:"lao",lt:"lit",lv:"lav",mk:"mkd",ml:"mal",mn:"mon",mr:"mar",ms:"msa",mt:"mlt",my:"mya",ne:"nep",nl:"nld",no:"nor",pa:"pan",pl:"pol",ps:"pus",pt:"por",ro:"ron",ru:"rus",sd:"snd",si:"sin",sk:"slk",sl:"slv",sm:"smo",sn:"sna",so:"som",sq:"sqi",sr:"srp",st:"sot",su:"sun",sv:"swe",sw:"swa",ta:"tam",te:"tel",tg:"tgk",th:"tha",tl:"tgl",tr:"tur",uk:"ukr",ur:"urd",uz:"uzb",vi:"vie",xh:"xho",yo:"yor",zh:"zho",zu:"zul"};
  const iso = l => { l = String(l || "").toLowerCase().split("-")[0]; return ISO[l] || (l.length === 3 ? l : ""); };

  // VTT → SRT murni JS (decoder SRT ffmpeg paling sederhana & pasti ada)
  function vttToSrt(vtt) {
    const fix = t => {
      const m = t.trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/);
      if (!m) return null;
      return (m[1] || "0").padStart(2, "0") + ":" + m[2].padStart(2, "0") + ":" + m[3] + "," + (m[4] + "00").slice(0, 3);
    };
    const out = []; let n = 1;
    for (let b of String(vtt || "").replace(/\r/g, "").split(/\n{2,}/)) {
      b = b.trim();
      if (!b || /^(WEBVTT|NOTE|STYLE|REGION)/.test(b)) continue;
      const lines = b.split("\n");
      const ti = lines.findIndex(l => l.includes("-->"));
      if (ti < 0) continue;
      const sides = lines[ti].split("-->");
      const s = fix(sides[0]), e = fix((sides[1] || "").trim().split(/\s+/)[0]);
      if (!s || !e) continue;
      const text = lines.slice(ti + 1).join("\n").replace(/<[^>]*>/g, "")
        .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").trim();
      if (!text) continue;
      out.push(n++ + "\n" + s + " --> " + e + "\n" + text);
    }
    return out.join("\n\n") + "\n";
  }

  function buildArgs(parts, subs, title, out) {
    const mp4 = /\.mp4$/i.test(out);
    const a = ["-hide_banner", "-loglevel", "warning", "-y"];
    parts.forEach((p, i) => a.push("-i", "in" + i + "." + (p.container || "mp4")));
    subs.forEach((s, i) => a.push("-i", "sub" + i + ".srt"));
    a.push("-map", "0:v:0");
    const auds = [], thumbs = [];
    for (let i = 1; i < parts.length; i++) (parts[i].role === "thumb" ? thumbs : auds).push(i);
    for (const i of auds) a.push("-map", i + ":a:0");
    for (let i = 0; i < subs.length; i++) a.push("-map", (parts.length + i) + ":s:0");
    for (const i of thumbs) a.push("-map", i + ":v:0");        // JPG cover → stream video tambahan
    a.push("-c:v", "copy", "-c:a", "copy");                    // ← codec asli, tanpa re-encode (JPG tetap mjpeg)
    if (subs.length) a.push("-c:s", mp4 ? "mov_text" : "srt");
    auds.forEach((pi, k) => {
      const p = parts[pi], L = iso(p.lang);
      if (L) a.push("-metadata:s:a:" + k, "language=" + L);
      if (p.label) a.push("-metadata:s:a:" + k, "title=" + p.label);
      a.push("-disposition:a:" + k, k === 0 ? "default" : "0"); // audio utama = default
    });
    subs.forEach((s, i) => {
      const L = iso(s.lang);
      if (L) a.push("-metadata:s:s:" + i, "language=" + L);
      a.push("-metadata:s:s:" + i, "title=" + (s.name || s.lang || "Subtitle") + (s.kind === "asr" ? " (auto)" : ""));
      a.push("-disposition:s:" + i, "0");
    });
    thumbs.forEach((pi, k) => {
      a.push("-metadata:s:v:" + (k + 1), "title=Cover");
      a.push("-disposition:v:" + (k + 1), "attached_pic");      // MP4 → atom covr, MKV → track cover
    });
    if (title) a.push("-metadata", "title=" + title);
    if (mp4) a.push("-strict", "-2", "-movflags", "+faststart"); // -strict -2: Opus boleh masuk MP4
    a.push(out);
    return a;
  }

  async function readPart(p) {
    const bufs = []; let n = 0;
    for (let s = 0; s < p.segCount; s++) {
      const b = await kvGet("chunk:" + p.id + ":" + s);
      if (!b) throw new Error("Data bagian hilang (segmen " + s + ") — hapus lalu ulangi unduhan ini");
      bufs.push(new Uint8Array(b)); n += b.byteLength;
    }
    const out = new Uint8Array(n); let o = 0;
    for (const b of bufs) { out.set(b, o); o += b.byteLength; }
    return out;
  }
  async function tryExec(f, args) { LOGS.length = 0; try { return (await f.exec(args)) === 0; } catch (e) { LOGS.push(String(e)); return false; } }

  async function runJob(d) {
    prog(d.id, "Memuat ffmpeg.wasm…");
    const f = await getFF();
    const parts = d.parts || [];
    if (!parts.length || parts[0].role !== "video") throw new Error("Bagian video tidak ada");
    const subs = (d.subs || []).map(s => ({ lang: s.lang, name: s.name, kind: s.kind, srt: vttToSrt(s.vtt) })).filter(s => s.srt.trim());
    const written = [];
    cur = { id: d.id, dur: d.durationS || 0, last: -1 };
    try {
      let total = 0;
      for (let i = 0; i < parts.length; i++) {
        prog(d.id, "Menyiapkan bagian " + (i + 1) + "/" + parts.length + "…");
        const bytes = await readPart(parts[i]);
        total += bytes.byteLength;
        if (total > LIMIT) throw new Error("Total > 1,5 GB — terlalu besar untuk merge di browser. Turunkan kualitas, atau unduh terpisah lalu pakai merge.bat + ffmpeg desktop.");
        const name = "in" + i + "." + (parts[i].container || "mp4");
        await f.writeFile(name, bytes); written.push(name); // buffer di-transfer, bukan dikopi
      }
      for (let i = 0; i < subs.length; i++) { const name = "sub" + i + ".srt"; await f.writeFile(name, new TextEncoder().encode(subs[i].srt)); written.push(name); }
      prog(d.id, "Menggabungkan (tanpa re-encode)…");
      const hasThumb = parts.some(p => p.role === "thumb");
      const bare = parts.filter(p => p.role !== "thumb");
      let ext = "mp4"; const warns = [];
      let ok = await tryExec(f, buildArgs(parts, subs, d.title, "out.mp4"));
      if (!ok && hasThumb) { warns.push("thumbnail dilewati (gagal dimux)"); ok = await tryExec(f, buildArgs(bare, subs, d.title, "out.mp4")); }
      if (!ok && subs.length) { warns.push("subtitle dilewati (gagal dimux)"); ok = await tryExec(f, buildArgs(bare, [], d.title, "out.mp4")); }
      if (!ok) {
        ext = "mkv";
        ok = await tryExec(f, buildArgs(parts, subs, d.title, "out.mkv"));
        if (ok) warns.push("kombinasi codec tidak muat di MP4 → hasil .mkv (codec tetap asli)");
        else if (hasThumb) {
          ok = await tryExec(f, buildArgs(bare, subs, d.title, "out.mkv"));
          if (ok) warns.push("kombinasi codec tidak muat di MP4 → hasil .mkv (codec tetap asli)", "thumbnail dilewati (gagal dimux)");
        }
      }
      if (!ok) throw new Error("ffmpeg gagal: " + (LOGS.slice(-4).join(" | ") || "tidak diketahui"));
      const warn = warns.join(" · ");
      written.push("out." + ext);
      const out = await f.readFile("out." + ext);
      return { ok: true, ext, warn, blob: new Blob([out.buffer], { type: ext === "mp4" ? "video/mp4" : "video/x-matroska" }) };
    } finally {
      cur = null;
      for (const name of written) { try { await f.deleteFile(name); } catch (e) {} }
    }
  }

  navigator.serviceWorker.addEventListener("message", e => {
    const port = e.ports && e.ports[0]; if (!port) return;
    const d = e.data || {};
    if (d.type !== "merge") return;
    self.__ytafMergeBusy++;
    let job = jobs.get(d.id);
    if (!job) {
      job = chain.then(() => runJob(d));           // satu ffmpeg → antrekan merge
      chain = job.then(() => {}, () => {});
      jobs.set(d.id, job);
    }
    job.then(r => { jobs.delete(d.id); port.postMessage(r); },
             err => { jobs.delete(d.id); port.postMessage({ ok: false, error: String(err && err.message || err) }); })
       .finally(() => { self.__ytafMergeBusy--; });
  });
})();