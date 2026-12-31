/** ISO 639-1 → 639-2/T untuk metadata bahasa track MP4/MKV. Dulu ISO/iso() di merge.js */
export const ISO_639_1_TO_639_2 = {
  af:"afr",am:"amh",ar:"ara",az:"aze",be:"bel",bg:"bul",bn:"ben",bs:"bos",ca:"cat",ceb:"ceb",
  cs:"ces",da:"dan",de:"deu",el:"ell",en:"eng",es:"spa",et:"est",eu:"eus",fa:"fas",fi:"fin",
  fil:"fil",fr:"fra",gl:"glg",gu:"guj",haw:"haw",he:"heb",hi:"hin",hmn:"hmn",hr:"hrv",ht:"hat",
  hu:"hun",hy:"hye",id:"ind",is:"isl",it:"ita",iw:"heb",ja:"jpn",jv:"jav",ka:"kat",kk:"kaz",
  km:"khm",kn:"kan",ko:"kor",ku:"kur",ky:"kir",lb:"ltz",lo:"lao",lt:"lit",lv:"lav",mk:"mkd",
  ml:"mal",mn:"mon",mr:"mar",ms:"msa",mt:"mlt",my:"mya",ne:"nep",nl:"nld",no:"nor",pa:"pan",
  pl:"pol",ps:"pus",pt:"por",ro:"ron",ru:"rus",sd:"snd",si:"sin",sk:"slk",sl:"slv",sm:"smo",
  sn:"sna",so:"som",sq:"sqi",sr:"srp",st:"sot",su:"sun",sv:"swe",sw:"swa",ta:"tam",te:"tel",
  tg:"tgk",th:"tha",tl:"tgl",tr:"tur",uk:"ukr",ur:"urd",uz:"uzb",vi:"vie",xh:"xho",yo:"yor",
  zh:"zho",zu:"zul"
};

export function toIso639_2(code) {
  const base = String(code || "").toLowerCase().split("-")[0];
  return ISO_639_1_TO_639_2[base] || (base.length === 3 ? base : "");
}