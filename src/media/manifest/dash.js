import { containerFromMime } from "../normalize.js";

const resolveUrl = (ref, base) => { try { return new URL(ref, base).toString(); } catch { return ref; } };
const kids = (el, name) => [...el.children].filter(child => child.localName === name);
const childBase = el => kids(el, "BaseURL")[0]?.textContent.trim() || "";
const resolveBase = (el, parentBase) => { const base = childBase(el); return base ? resolveUrl(base, parentBase) : parentBase; };

export function parseIsoDuration(text) {
  const match = /^P(?:(\d+(?:\.\d+)?)Y)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(String(text || "").trim());
  if (!match) return null;
  const [, years, months, days, hours, minutes, seconds] = match.map(value => parseFloat(value) || 0);
  return (years * 365 + months * 30 + days) * 86400 + hours * 3600 + minutes * 60 + seconds;
}

function parseRate(value) {
  if (!value) return null;
  const [num, den] = value.split("/").map(Number);
  return den ? num / den : num || null;
}

const parseRange = raw => {
  const [start, end] = String(raw).split("-").map(Number);
  return Number.isFinite(start) && Number.isFinite(end) ? { offset: start, length: end - start + 1 } : null;
};

/** Substitusi template DASH; "$$" adalah escape literal "$". */
export function fillTemplate(template, vars) {
  return String(template).replace(/\$\$|\$(RepresentationID|Bandwidth|Number|Time)(?:%0(\d+)d)?\$/g, (match, name, width) => {
    if (match === "$$") return "$";
    const value = vars[name];
    if (value == null) return match;
    return width ? String(value).padStart(parseInt(width, 10), "0") : String(value);
  });
}

function buildSegments(rep, aset, repBase, periodDurS, repId, bandwidth, isLive) {
  const template = kids(rep, "SegmentTemplate")[0] || kids(aset, "SegmentTemplate")[0];
  const segList = kids(rep, "SegmentList")[0] || kids(aset, "SegmentList")[0];
  const segBase = kids(rep, "SegmentBase")[0] || kids(aset, "SegmentBase")[0];
  const vars = { RepresentationID: repId, Bandwidth: bandwidth || 0 };
  let initUrl = null, initByteRange = null, segments = [], live = null, singleFile = false;

  if (template) {
    const timescale = Number(template.getAttribute("timescale")) || 1;
    const startRaw = parseInt(template.getAttribute("startNumber"), 10);
    const startNumber = Number.isFinite(startRaw) ? startRaw : 1;
    const initTpl = template.getAttribute("initialization");
    const mediaTpl = template.getAttribute("media") || "";
    initUrl = initTpl ? resolveUrl(fillTemplate(initTpl, vars), repBase) : null;
    const segDur = Number(template.getAttribute("duration")) || 0;
    const timelineEl = kids(template, "SegmentTimeline")[0];

    if (timelineEl) {
      let time = 0; const items = [];
      for (const s of kids(timelineEl, "S")) {
        const tAttr = s.getAttribute("t");
        if (tAttr != null) time = Number(tAttr);
        const duration = Number(s.getAttribute("d"));
        let repeat = parseInt(s.getAttribute("r"), 10) || 0;
        if (repeat < 0) repeat = duration > 0 ? Math.max(0, Math.ceil(((periodDurS || 0) * timescale - time) / duration) - 1) : 0;
        for (let i = 0; i <= repeat; i++) { items.push({ time, duration }); time += duration; }
      }
      segments = items.map((item, index) => ({
        url: resolveUrl(fillTemplate(mediaTpl, { ...vars, Number: startNumber + index, Time: item.time }), repBase),
        durationS: item.duration / timescale
      }));
      if (isLive) live = { mode: "timeline", mediaTpl, initTpl, timescale, startNumber };
    } else if (segDur > 0) {
      if (isLive) {
        live = { mode: "number", mediaTpl, initTpl, timescale, duration: segDur, startNumber };
      } else {
        const count = Math.max(0, Math.ceil((periodDurS || 0) / (segDur / timescale)));
        segments = Array.from({ length: count }, (_, index) => ({
          url: resolveUrl(fillTemplate(mediaTpl, { ...vars, Number: startNumber + index, Time: index * segDur }), repBase),
          durationS: segDur / timescale
        }));
      }
    }
  } else if (segList) {
    const initEl = kids(segList, "Initialization")[0];
    initUrl = initEl ? resolveUrl(initEl.getAttribute("sourceURL") || repBase, repBase) : null;
    initByteRange = initEl?.getAttribute("range") ? parseRange(initEl.getAttribute("range")) : null;
    segments = kids(segList, "SegmentURL").map(seg => ({
      url: seg.getAttribute("media") ? resolveUrl(seg.getAttribute("media"), repBase) : repBase,
      byteRange: seg.getAttribute("mediaRange") ? parseRange(seg.getAttribute("mediaRange")) : null
    }));
  } else {
    singleFile = true;
    const initEl = segBase ? kids(segBase, "Initialization")[0] : null;
    initUrl = initEl?.getAttribute("sourceURL") ? resolveUrl(initEl.getAttribute("sourceURL"), repBase) : null;
    initByteRange = initEl?.getAttribute("range") ? parseRange(initEl.getAttribute("range")) : null;
    segments = [{ url: repBase }];
  }
  return { initUrl, initByteRange, segments, live, singleFile };
}

/** parseMpd(text, manifestUrl) → { type, isLive, durationS, variants[] } */
export function parseMpd(xmlText, manifestUrl) {
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  const mpd = doc.documentElement;
  if (!mpd || mpd.localName !== "MPD" || doc.querySelector("parsererror")) throw new Error("MPD tidak valid");

  const isLive = mpd.getAttribute("type") === "dynamic";
  const durationS = parseIsoDuration(mpd.getAttribute("mediaPresentationDuration"));
  const mpdBase = resolveBase(mpd, manifestUrl);
  const variants = [];

  for (const period of kids(mpd, "Period")) {
    const periodBase = resolveBase(period, mpdBase);
    const periodDurS = parseIsoDuration(period.getAttribute("duration")) ?? durationS;

    for (const aset of kids(period, "AdaptationSet")) {
      const setBase = resolveBase(aset, periodBase);
      const setMime = aset.getAttribute("mimeType") || "";
      const setCodecs = aset.getAttribute("codecs") || "";
      const setLang = aset.getAttribute("lang") || "";
      const setLabel = aset.getAttribute("label") || "";
      const setDrm = kids(aset, "ContentProtection").length > 0;
      const isMain = kids(aset, "Role").some(role => role.getAttribute("value") === "main");

      for (const rep of kids(aset, "Representation")) {
        const repBase = resolveBase(rep, setBase);
        const mimeType = rep.getAttribute("mimeType") || setMime;
        const codecs = rep.getAttribute("codecs") || setCodecs;
        const kind = /^audio\//i.test(mimeType) ? "audio"
          : /^(text|application)\//i.test(mimeType) ? "text" : "video";
        const bandwidth = parseInt(rep.getAttribute("bandwidth"), 10) || null;
        const width = parseInt(rep.getAttribute("width"), 10) || null;
        const height = parseInt(rep.getAttribute("height"), 10) || null;
        const fps = parseRate(rep.getAttribute("frameRate"));
        const repId = rep.getAttribute("id") || `${kind}-${bandwidth || 0}`;
        const drm = setDrm || kids(rep, "ContentProtection").length > 0;

        const built = buildSegments(rep, aset, repBase, periodDurS, repId, bandwidth, isLive);
        const signature = [repId, mimeType, codecs, width, height].join("|");
        let variant = variants.find(existing => existing.signature === signature);
        if (!variant) {
          variant = {
            id: repId, signature, kind, mimeType,
            container: containerFromMime(mimeType), codecs, bandwidth, width, height, fps,
            lang: setLang, label: setLabel, isDefault: isMain, drm,
            singleFile: built.singleFile, fileUrl: built.singleFile ? repBase : null,
            periods: [], live: null
          };
          variants.push(variant);
        }
        variant.periods.push({ initUrl: built.initUrl, initByteRange: built.initByteRange || null, segments: built.segments });
        if (built.live) variant.live = built.live;
      }
    }
  }
  return {
    type: "dash", isLive, durationS, variants,
    availabilityStartTime: Date.parse(mpd.getAttribute("availabilityStartTime") || "") || null,
    timeShiftBufferDepthS: parseIsoDuration(mpd.getAttribute("timeShiftBufferDepth")),
    minimumUpdatePeriodS: parseIsoDuration(mpd.getAttribute("minimumUpdatePeriod"))
  };
}