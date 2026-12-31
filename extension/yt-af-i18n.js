// yt-af-i18n.js — 6 bahasa (ID/EN/ZH/JA/RU/AR), sinkron via chrome.storage.local (ytafSettings.lang)
(() => {
  if (self.YTAF_I18N) return;
  const KEY = "ytafSettings", LS = "yt-af-lang";
  const LANGS = [["id", "Indonesia"], ["en", "English"], ["zh", "简体中文"], ["ja", "日本語"], ["ru", "Русский"], ["ar", "العربية"]];
  const LANG_SET = new Set(LANGS.map(l => l[0]));
  const COL = { en: 1, zh: 2, ja: 3, ru: 4, ar: 5 };
  const TIPS = {
    id: "Ganti antarmuka ke Bahasa Indonesia", en: "Switch the interface to English",
    zh: "将界面切换为简体中文", ja: "表示言語を日本語に切り替えます",
    ru: "Переключить интерфейс на русский язык", ar: "تغيير واجهة الاستخدام إلى العربية"
  };
  const toLang = c => {
    c = String(c || "").toLowerCase();
    if (/^(id|in)([-_]|$)/.test(c)) return "id";
    if (/^zh([-_]|$)/.test(c)) return "zh";
    if (/^ja([-_]|$)/.test(c)) return "ja";
    if (/^ru([-_]|$)/.test(c)) return "ru";
    if (/^ar([-_]|$)/.test(c)) return "ar";
    return "en";
  };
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
  let lang = "id";
  try { const c = localStorage.getItem(LS); lang = LANG_SET.has(c) ? c : detect(); } catch (e) { lang = detect(); }
  const listeners = new Set(), roots = [];
  const nodeOrig = new Map(), attrOrig = new Map();
  const ATTRS = ["title", "placeholder", "aria-label"];

  // label utuh (satu text node) — dicek sebelum kamus substring
  const EXACT = {
    "Video":          ["Video", "视频", "動画", "Видео", "فيديو"],
    "Audio":          ["Audio", "音频", "音声", "Аудио", "صوت"],
    "Subtitle":       ["Subtitle", "字幕", "字幕", "Субтитры", "الترجمات"],
    "Subtitles":      ["Subtitles", "字幕", "字幕", "Субтитры", "الترجمات"],
    "Auto-translate": ["Auto-translate", "自动翻译", "自動翻訳", "Автоперевод", "ترجمة آلية"],
    "Thumbnails":     ["Thumbnails", "缩略图", "サムネイル", "Обложки", "الصور المصغّرة"],
  };
  // pasangan [ID, EN, ZH, JA, RU, AR] — diganti sebagai substring, terpanjang dulu
  const DICT = [
    ["Koneksi ganda mengunduh beberapa bagian file sekaligus. Perubahan langsung berlaku; antrean menyesuaikan otomatis.", "Multiple connections fetch several parts of a file at once. Changes apply immediately; the queue adapts automatically.", "多连接可同时下载文件的多个部分。更改立即生效，队列会自动调整。", "複数接続でファイルの各部分を同時にダウンロードします。変更は即時に適用され、キューは自動で調整されます。", "Несколько соединений загружают части файла одновременно. Изменения применяются сразу; очередь адаптируется автоматически.", "تُنزِّل الاتصالات المتعددة أجزاءً من الملف في آنٍ واحد. تسري التغييرات فورًا وتتكيّف قائمة الانتظار تلقائيًا."],
    ["Klik ikon unduh pada daftar format untuk mulai. Unduhan tetap lanjut walau tab ditutup.", "Click a download icon in the format list to start. Downloads keep going even if the tab is closed.", "点击格式列表中的下载图标即可开始。即使关闭标签页，下载仍会继续。", "フォーマット一覧のダウンロードアイコンをクリックして開始します。タブを閉じてもダウンロードは続行されます。", "Нажмите значок загрузки в списке форматов, чтобы начать. Загрузка продолжается даже после закрытия вкладки.", "انقر أيقونة التنزيل في قائمة الصيغ للبدء. يستمر التنزيل حتى بعد إغلاق التبويب."],
    ["Buka file perlu gesture browser — ditampilkan di folder", "Opening a file needs a browser gesture — shown in the folder instead", "打开文件需要浏览器手势 — 已改为在文件夹中显示", "ファイルを開くにはブラウザ操作が必要です — フォルダーに表示しました", "Открытие файла требует действия пользователя — показан в папке", "فتح الملف يتطلب إجراءً من المتصفح — تم عرضه في المجلد"],
    ["Ditambahkan ✔ semua bagian diunduh → merge .mp4 otomatis", "Added ✔ all parts will download → automatic .mp4 merge", "已添加 ✔ 所有部分将下载 → 自动合并为 .mp4", "追加しました ✔ 全パートをダウンロード → 自動で .mp4 に結合", "Добавлено ✔ все части будут загружены → автослияние в .mp4", "تمت الإضافة ✔ سيتم تنزيل جميع الأجزاء → دمج تلقائي إلى .mp4"],
    ["🔒 URL terenkripsi — perlu dekripsi signature dulu, sedikit lebih lambat", "🔒 Encrypted URL — signature must be decrypted first, a bit slower", "🔒 加密 URL — 需先解密签名，速度稍慢", "🔒 暗号化 URL — 先に署名の復号が必要で、少し遅くなります", "🔒 Зашифрованный URL — сначала нужно расшифровать подпись, чуть медленнее", "🔒 رابط مشفّر — يلزم فك تشفير التوقيع أولًا، أبطأ قليلًا"],
    ["🐌 URL kena throttle YouTube — unduhan bisa sangat lambat", "🐌 Throttled by YouTube — downloads can be very slow", "🐌 URL 被 YouTube 限速 — 下载可能非常慢", "🐌 YouTube により速度制限された URL — ダウンロードが非常に遅くなる場合があります", "🐌 URL ограничен YouTube — загрузка может быть очень медленной", "🐌 رابط خنقته YouTube — قد يكون التنزيل بطيئًا جدًا"],
    ["Tidak ada URL dari sumber ini — tidak bisa dipilih", "No URL from this source — cannot be selected", "此来源没有 URL — 无法选择", "このソースには URL がありません — 選択できません", "От этого источника нет URL — выбрать нельзя", "لا يوجد رابط من هذا المصدر — لا يمكن اختياره"],
    ["URL langsung", "Direct URL", "直链 URL", "直接 URL", "Прямой URL", "رابط مباشر"],
    ["Tampilkan semua jenis: video, audio, video+audio & subtitle", "Show all types: video, audio, video+audio & subtitles", "显示所有类型：视频、音频、视频+音频和字幕", "すべての種類を表示：動画・音声・動画+音声・字幕", "Показать все типы: видео, аудио, видео+аудио и субтитры", "عرض كل الأنواع: فيديو وصوت وفيديو+صوت وترجمات"],
    ["Hanya video", "Video only", "仅视频", "動画のみ", "Только видео", "فيديو فقط"],
    ["Hanya video+audio", "Video+Audio only", "仅视频+音频", "動画+音声のみ", "Только видео+аудио", "فيديو+صوت فقط"],
    ["Hanya audio", "Audio only", "仅音频", "音声のみ", "Только аудио", "صوت فقط"],
    ["Hanya terjemahan", "Translations only", "仅翻译", "翻訳のみ", "Только переводы", "ترجمات فقط"],
    ["Urutkan dari resolusi / kualitas tertinggi", "Sort by highest resolution / quality", "按最高分辨率 / 质量排序", "解像度 / 画質の高い順に並べ替え", "Сортировать по наибольшему разрешению / качеству", "الفرز حسب أعلى دقة / جودة"],
    ["Urutkan dari ukuran file terbesar", "Sort by largest file size", "按文件体积从大到小排序", "ファイルサイズの大きい順に並べ替え", "Сортировать по наибольшему размеру файла", "الفرز حسب أكبر حجم ملف"],
    ["Urutkan dari bitrate tertinggi", "Sort by highest bitrate", "按最高比特率排序", "ビットレートの高い順に並べ替え", "Сортировать по наибольшему битрейту", "الفرز حسب أعلى معدل بت"],
    ["Urutkan berdasarkan nomor itag", "Sort by itag number", "按 itag 编号排序", "itag 番号順に並べ替え", "Сортировать по номеру itag", "الفرز حسب رقم itag"],
    ["SubRip (.srt) — format subtitle paling umum, didukung hampir semua pemutar", "SubRip (.srt) — the most common subtitle format, supported by almost every player", "SubRip (.srt) — 最常见的字幕格式，几乎所有播放器都支持", "SubRip (.srt) — 最も一般的な字幕形式。ほぼすべてのプレーヤーが対応", "SubRip (.srt) — самый распространённый формат субтитров, поддерживается почти всеми плеерами", "SubRip (.srt) — أكثر صيغ الترجمات شيوعًا، يدعمها معظم المشغّلات"],
    ["WebVTT (.vtt) — format subtitle web / HTML5", "WebVTT (.vtt) — web / HTML5 subtitle format", "WebVTT (.vtt) — 网页 / HTML5 字幕格式", "WebVTT (.vtt) — Web / HTML5 向け字幕形式", "WebVTT (.vtt) — веб-формат субтитров / HTML5", "WebVTT (.vtt) — صيغة ترجمات الويب / HTML5"],
    ["Teks polos (.txt) — isi subtitle tanpa timestamp", "Plain text (.txt) — subtitle text without timestamps", "纯文本 (.txt) — 无时间戳的字幕内容", "プレーンテキスト (.txt) — タイムスタンプなしの字幕本文", "Обычный текст (.txt) — текст субтитров без таймкодов", "نص عادي (.txt) — محتوى الترجمة دون طوابع زمنية"],
    ["XML timedtext (.xml) — format asli YouTube (srv3)", "XML timedtext (.xml) — YouTube's native format (srv3)", "XML timedtext (.xml) — YouTube 原生格式 (srv3)", "XML timedtext (.xml) — YouTube ネイティブ形式 (srv3)", "XML timedtext (.xml) — родной формат YouTube (srv3)", "XML timedtext (.xml) — صيغة YouTube الأصلية (srv3)"],
    ["Klik: pilih semua / hapus semua seleksi grup ini", "Click: select all / clear all selections in this group", "点击：全选 / 清除本组的所有选择", "クリック：このグループをすべて選択 / すべて解除", "Клик: выбрать все / снять все выборы в этой группе", "انقر: تحديد الكل / إلغاء كل تحديدات هذه المجموعة"],
    ["Auto-generated (ASR) oleh YouTube", "Auto-generated (ASR) by YouTube", "由 YouTube 自动生成 (ASR)", "YouTube による自動生成 (ASR)", "Создано автоматически YouTube (ASR)", "أنشأته YouTube تلقائيًا (ASR)"],
    ["Subtitle manual dari kreator", "Manual subtitles from the creator", "创作者上传的手动字幕", "クリエイターによる手動字幕", "Ручные субтитры от автора", "ترجمات يدوية من منشئ المحتوى"],
    ["Klik untuk pilih / batal pilih", "Click to select / deselect", "点击选择 / 取消选择", "クリックで選択 / 解除", "Клик: выбрать / отменить выбор", "انقر للتحديد / إلغاء التحديد"],
    ["Terjemahan otomatis YouTube (tlang=", "YouTube auto-translate (tlang=", "YouTube 自动翻译 (tlang=", "YouTube 自動翻訳 (tlang=", "Автоперевод YouTube (tlang=", "ترجمة YouTube الآلية (tlang="],
    ["Terjemahan mesin YouTube · ", "YouTube machine translation · ", "YouTube 机器翻译 · ", "YouTube 機械翻訳 · ", "Машинный перевод YouTube · ", "ترجمة YouTube الآلية · "],
    ["Subtitle asli video ini · ", "Original subtitles of this video · ", "此视频的原始字幕 · ", "この動画のオリジナル字幕 · ", "Оригинальные субтитры этого видео · ", "الترجمات الأصلية لهذا الفيديو · "],
    ["Video — pilih 1", "Video — pick 1", "视频 — 选 1 个", "動画 — 1 つ選択", "Видео — выберите 1", "فيديو — اختر واحدًا"],
    ["Audio — 1 kualitas per bahasa", "Audio — 1 quality per language", "音频 — 每种语言 1 个质量", "音声 — 言語ごとに 1 画質", "Аудио — 1 качество на язык", "صوت — جودة واحدة لكل لغة"],
    ["Subtitle — pilih banyak", "Subtitles — pick multiple", "字幕 — 可多选", "字幕 — 複数選択可能", "Субтитры — можно выбрать несколько", "ترجمات — اختيار متعدد"],
    ["Unduh & Gabung (.mp4)", "Download & Merge (.mp4)", "下载并合并 (.mp4)", "ダウンロードして結合 (.mp4)", "Скачать и объединить (.mp4)", "تنزيل ودمج (.mp4)"],
    ["Tidak ada unduhan selesai/gagal", "No finished/failed downloads", "没有已完成/失败的下载", "完了/失敗したダウンロードはありません", "Нет завершённых/неудачных загрузок", "لا توجد تنزيلات مكتملة/فاشلة"],
    ["Menyimpan ke folder unduhan…", "Saving to downloads folder…", "正在保存到下载文件夹…", "ダウンロードフォルダーに保存中…", "Сохранение в папку загрузок…", "جارٍ الحفظ في مجلد التنزيلات…"],
    ["tersimpan di folder unduhan", "saved to the downloads folder", "已保存到下载文件夹", "ダウンロードフォルダーに保存済み", "сохранено в папку загрузок", "تم الحفظ في مجلد التنزيلات"],
    ["Sudah ada di daftar unduhan", "Already in the download list", "已在下载列表中", "すでにダウンロード一覧にあります", "Уже в списке загрузок", "موجود بالفعل في قائمة التنزيلات"],
    ["Live stream tidak bisa diunduh", "Live streams can't be downloaded", "直播无法下载", "ライブ配信はダウンロードできません", "Прямые трансляции нельзя скачать", "لا يمكن تنزيل البث المباشر"],
    ["Tidak ada subtitle yang cocok", "No matching subtitles", "没有匹配的字幕", "一致する字幕がありません", "Нет подходящих субтитров", "لا توجد ترجمات مطابقة"],
    ["Tidak ada format yang cocok", "No matching formats", "没有匹配的格式", "一致するフォーマットがありません", "Нет подходящих форматов", "لا توجد صيغ مطابقة"],
    ["subtitle kosong — coba Refresh", "empty subtitle — try Refresh", "字幕为空 — 请尝试刷新", "字幕が空です — 更新をお試しください", "пустые субтитры — попробуйте Обновить", "الترجمة فارغة — جرّب التحديث"],
    ["URL subtitle disalin ✔", "Subtitle URL copied ✔", "字幕 URL 已复制 ✔", "字幕 URL をコピーしました ✔", "URL субтитров скопирован ✔", "تم نسخ رابط الترجمة ✔"],
    ["Subtitle ditambahkan ✔", "Subtitle added ✔", "字幕已添加 ✔", "字幕を追加しました ✔", "Субтитры добавлены ✔", "تمت إضافة الترجمة ✔"],
    ["Ditambahkan ke unduhan ✔", "Added to downloads ✔", "已加入下载 ✔", "ダウンロードに追加しました ✔", "Добавлено в загрузки ✔", "تمت الإضافة إلى التنزيلات ✔"],
    ["Gagal menyiapkan unduhan", "Failed to prepare the download", "准备下载失败", "ダウンロードの準備に失敗しました", "Не удалось подготовить загрузку", "فشل تجهيز التنزيل"],
    ["Gagal memproses link", "Failed to process the link", "处理链接失败", "リンクの処理に失敗しました", "Не удалось обработать ссылку", "فشلت معالجة الرابط"],
    ["Gagal menambah unduhan", "Failed to add the download", "添加下载失败", "ダウンロードの追加に失敗しました", "Не удалось добавить загрузку", "فشلت إضافة التنزيل"],
    ["Ditambahkan ✔ (audio dilewati: ", "Added ✔ (audio skipped: ", "已添加 ✔（已跳过音频：", "追加しました ✔（スキップした音声：", "Добавлено ✔ (пропущено аудио: ", "تمت الإضافة ✔ (تم تخطي الصوت: "],
    ["Link dibuka di tab baru ✔", "Link opened in a new tab ✔", "链接已在新标签页打开 ✔", "リンクを新しいタブで開きました ✔", "Ссылка открыта в новой вкладке ✔", "تم فتح الرابط في تبويب جديد ✔"],
    ["URL tidak tersedia 🔒", "URL unavailable 🔒", "URL 不可用 🔒", "URL を利用できません 🔒", "URL недоступен 🔒", "الرابط غير متاح 🔒"],
    ["URL disalin ✔", "URL copied ✔", "URL 已复制 ✔", "URL をコピーしました ✔", "URL скопирован ✔", "تم نسخ الرابط ✔"],
    ["Gagal menyalin", "Copy failed", "复制失败", "コピーに失敗しました", "Не удалось скопировать", "فشل النسخ"],
    ["Gagal mengunduh", "Download failed", "下载失败", "ダウンロードに失敗しました", "Не удалось скачать", "فشل التنزيل"],
    ["Menunggu link baru…", "Waiting for a fresh link…", "等待新链接…", "新しいリンクを待機中…", "Ожидание новой ссылки…", "بانتظار رابط جديد…"],
    ["Menunggu giliran…", "Waiting in queue…", "排队等待中…", "順番待ち中…", "Ожидание очереди…", "بانتظار الدور…"],
    ["Menggabungkan…", "Merging…", "正在合并…", "結合中…", "Слияние…", "جارٍ الدمج…"],
    ["Belum ada unduhan", "No downloads yet", "暂无下载", "まだダウンロードはありません", "Загрузок пока нет", "لا توجد تنزيلات بعد"],
    ["Tidak ada unduhan", "No downloads", "没有下载", "ダウンロードなし", "Нет загрузок", "لا توجد تنزيلات"],
    ["Koneksi per item: ", "Connections per item: ", "每项连接数：", "項目あたりの接続数：", "Соединений на элемент: ", "الاتصالات لكل عنصر: "],
    ["Unduhan paralel", "Parallel downloads", "并行下载数", "同時ダウンロード数", "Параллельные загрузки", "التنزيلات المتوازية"],
    ["Koneksi / item", "Connections / item", "连接数 / 项", "接続数 / 項目", "Соединения / элемент", "الاتصالات / عنصر"],
    ["Ukuran panel (S/M/L)", "Panel size (S/M/L)", "面板尺寸 (S/M/L)", "パネルサイズ (S/M/L)", "Размер панели (S/M/L)", "حجم اللوحة (S/M/L)"],
    ["Ukuran panel: ", "Panel size: ", "面板尺寸：", "パネルサイズ：", "Размер панели: ", "حجم اللوحة: "],
    ["Panel di tengah · toggle ", "Panel centered · toggle ", "面板居中 · 切换按钮 ", "パネル中央 · トグル ", "Панель по центру · кнопка ", "اللوحة في الوسط · الزر "],
    ["Daftar format", "Format list", "格式列表", "フォーマット一覧", "Список форматов", "قائمة الصيغ"],
    ["Cari…", "Search…", "搜索…", "検索…", "Поиск…", "بحث…"],
    ["Jenis format: ", "Format type: ", "格式类型：", "フォーマットの種類：", "Тип формата: ", "نوع الصيغة: "],
    ["Jenis format", "Format type", "格式类型", "フォーマットの種類", "Тип формата", "نوع الصيغة"],
    ["Urutkan: ", "Sort by: ", "排序：", "並べ替え：", "Сортировка: ", "الفرز: "],
    ["Urutkan", "Sort by", "排序", "並べ替え", "Сортировка", "الفرز"],
    ["Sumber URL: ", "URL source: ", "URL 来源：", "URL ソース：", "Источник URL: ", "مصدر الرابط: "],
    ["Sumber URL", "URL source", "URL 来源", "URL ソース", "Источник URL", "مصدر الرابط"],
    ["Unduh subtitle", "Download subtitle", "下载字幕", "字幕をダウンロード", "Скачать субтитры", "تنزيل الترجمة"],
    ["Format subtitle", "Subtitle format", "字幕格式", "字幕フォーマット", "Формат субтитров", "صيغة الترجمة"],
    ["Salin URL", "Copy URL", "复制 URL", "URL をコピー", "Копировать URL", "نسخ الرابط"],
    ["Buka di tab", "Open in tab", "在标签页打开", "タブで開く", "Открыть во вкладке", "فتح في تبويب"],
    ["Tampilkan di folder", "Show in folder", "在文件夹中显示", "フォルダーに表示", "Показать в папке", "إظهار في المجلد"],
    ["Hapus dari daftar", "Remove from list", "从列表移除", "一覧から削除", "Убрать из списка", "إزالة من القائمة"],
    ["Buka file", "Open file", "打开文件", "ファイルを開く", "Открыть файл", "فتح الملف"],
    ["Buka YouTube", "Open YouTube", "打开 YouTube", "YouTube を開く", "Открыть YouTube", "فتح YouTube"],
    ["Bersihkan", "Clear", "清理", "クリア", "Очистить", "مسح"],
    ["Coba lagi", "Retry", "重试", "再試行", "Повторить", "إعادة المحاولة"],
    ["Batalkan", "Cancel", "取消", "キャンセル", "Отменить", "إلغاء"],
    ["Pengaturan", "Settings", "设置", "設定", "Настройки", "الإعدادات"],
    ["Tema", "Theme", "主题", "テーマ", "Тема", "المظهر"],
    ["Tutup", "Close", "关闭", "閉じる", "Закрыть", "إغلاق"],
    ["Jeda", "Pause", "暂停", "一時停止", "Пауза", "إيقاف مؤقت"],
    ["Lanjut", "Resume", "继续", "再開", "Продолжить", "استئناف"],
    ["maks 8", "max 8", "最多 8", "最大 8", "макс. 8", "بحد أقصى 8"],
    ["Kualitas", "Quality", "质量", "画質", "Качество", "الجودة"],
    ["Ukuran ≈ ", "Size ≈ ", "大小 ≈ ", "サイズ ≈ ", "Размер ≈ ", "الحجم ≈ "],
    ["Ukuran", "Size", "大小", "サイズ", "Размер", "الحجم"],
    ["Semua", "All", "全部", "すべて", "Все", "الكل"],
    ["Kiri atas", "Top left", "左上", "左上", "Сверху слева", "أعلى اليسار"],
    ["Kanan atas", "Top right", "右上", "右上", "Сверху справа", "أعلى اليمين"],
    ["Kiri bawah", "Bottom left", "左下", "左下", "Снизу слева", "أسفل اليسار"],
    ["Kanan bawah", "Bottom right", "右下", "右下", "Снизу справа", "أسفل اليمين"],
    ["Tengah", "Center", "居中", "中央", "По центру", "الوسط"],
    ["Antre", "Queued", "排队", "待機中", "В очереди", "في الانتظار"],
    ["Mengunduh", "Downloading", "下载中", "ダウンロード中", "Загрузка", "جارٍ التنزيل"],
    ["Dijeda", "Paused", "已暂停", "一時停止中", "На паузе", "متوقف مؤقتًا"],
    ["Menunggu", "Waiting", "等待中", "待機中", "Ожидание", "انتظار"],
    ["Menyimpan", "Saving", "保存中", "保存中", "Сохранение", "جارٍ الحفظ"],
    ["Selesai", "Done", "完成", "完了", "Готово", "مكتمل"],
    ["Gagal: ", "Failed: ", "失败：", "失敗：", "Ошибка: ", "فشل: "],
    ["Gagal", "Failed", "失败", "失敗", "Ошибка", "فشل"],
    ["dijeda", "paused", "已暂停", "一時停止中", "на паузе", "متوقف مؤقتًا"],
    [" aktif · ", " active · ", " 活跃 · ", " アクティブ · ", " активн. · ", " نشط · "],
    [" antre · ", " queued · ", " 排队 · ", " 待機 · ", " в очереди · ", " منتظر · "],
    [" selesai", " done", " 完成", " 完了", " готово", " مكتمل"],
    [" bagian", " parts", " 部分", " パート", " частей", " أجزاء"],
    [" bahasa", " languages", " 种语言", " 言語", " языков", " لغة"],
    ["Bahasa tujuan: ", "Target language: ", "目标语言：", "対象言語：", "Целевой язык: ", "اللغة الهدف: "],
    ["Bahasa: ", "Language: ", "语言：", "言語：", "Язык: ", "اللغة: "],
    ["Terjemahan Otomatis", "Auto-Translate", "自动翻译", "自動翻訳", "Автоперевод", "ترجمة آلية"],
    ["Terjemahan Asli", "Original Subtitles", "原始字幕", "オリジナル字幕", "Оригинальные субтитры", "الترجمات الأصلية"],
    ["Terjemahan otomatis", "Auto-translate", "自动翻译", "自動翻訳", "Автоперевод", "ترجمة آلية"],
    ["sumber: ", "source: ", "来源：", "ソース：", "источник: ", "المصدر: "],
    ["Sumber: ", "Source: ", "来源：", "ソース：", "Источник: ", "المصدر: "],
    ["Pilih video & audio dulu", "Pick video & audio first", "请先选择视频和音频", "先に動画と音声を選択してください", "Сначала выберите видео и аудио", "اختر الفيديو والصوت أولًا"],
    ["Pilih video dan audio dulu", "Pick video and audio first", "请先选择视频和音频", "先に動画と音声を選択してください", "Сначала выберите видео и аудио", "اختر الفيديو والصوت أولًا"],
    ["Pilih subtitle (multi)", "Pick subtitles (multi)", "选择字幕（多选）", "字幕を選択（複数可）", "Выбор субтитров (несколько)", "اختيار الترجمات (متعدد)"],
    ["Pilih audio (multi)", "Pick audio (multi)", "选择音频（多选）", "音声を選択（複数可）", "Выбор аудио (несколько)", "اختيار الصوت (متعدد)"],
    ["Pilih video", "Pick video", "选择视频", "動画を選択", "Выбор видео", "اختيار الفيديو"],
    ["Pilihan", "Options", "选项", "オプション", "Параметры", "الخيارات"],
    ["Bahasa", "Language", "语言", "言語", "Язык", "اللغة"],
    ["Video + Audio", "Video + Audio", "视频 + 音频", "動画 + 音声", "Видео + аудио", "فيديو + صوت"],
    ["Video · ", "Video · ", "视频 · ", "動画 · ", "Видео · ", "فيديو · "],
    ["Audio · ", "Audio · ", "音频 · ", "音声 · ", "Аудио · ", "صوت · "],
    ["Subtitle · ", "Subtitles · ", "字幕 · ", "字幕 · ", "Субтитры · ", "ترجمات · "],
    [" subtitle · ", " subtitles · ", " 条字幕 · ", " 字幕 · ", " субт. · ", " ترجمة · "],
    [" audio · ", " audio · ", " 条音频 · ", " 音声 · ", " аудио · ", " صوت · "],
    ["Toggle → ", "Toggle → ", "切换按钮 → ", "トグル → ", "Кнопка → ", "الزر → "],
    ["Panel → ", "Panel → ", "面板 → ", "パネル → ", "Панель → ", "اللوحة → "],
    ["Nonaktifkan di YouTube", "Disable on YouTube", "在 YouTube 上停用", "YouTube で無効にする", "Отключить на YouTube", "تعطيل على YouTube"],
    ["Aktifkan di YouTube", "Enable on YouTube", "在 YouTube 上启用", "YouTube で有効にする", "Включить на YouTube", "تفعيل على YouTube"],
    ["Panel YouTube nonaktif — unduhan tetap berjalan", "YouTube panel is off — downloads keep running", "YouTube 面板已关闭 — 下载仍在继续", "YouTube パネルはオフ — ダウンロードは続行中", "Панель YouTube выключена — загрузки продолжаются", "لوحة YouTube متوقفة — التنزيلات مستمرة"],
    ["Pengaturan unduhan", "Download settings", "下载设置", "ダウンロード設定", "Настройки загрузки", "إعدادات التنزيل"],
    ["Di gabungkan dengan ffmpeg.wasm", "Merged with ffmpeg.wasm", "使用 ffmpeg.wasm 合并", "ffmpeg.wasm で結合", "Объединяется с помощью ffmpeg.wasm", "يُدمج باستخدام ffmpeg.wasm"],
    ["Video+Audio bawaan", "Built-in Video+Audio", "原生视频+音频", "標準の動画+音声", "Встроенное видео+аудио", "فيديو+صوت مدمج"],
    ["Hanya video (tanpa audio)", "Video only (no audio)", "仅视频（无音频）", "動画のみ（音声なし）", "Только видео (без аудио)", "فيديو فقط (بدون صوت)"],
    ["Pilih video+audio", "Pick video+audio", "选择视频+音频", "動画+音声を選択", "Выбор видео+аудио", "اختيار فيديو+صوت"],
    ["Pilih kualitas video", "Pick video quality", "选择视频画质", "動画の画質を選択", "Выбор качества видео", "اختيار جودة الفيديو"],
    ["Pilih audio dulu", "Pick audio first", "请先选择音频", "先に音声を選択してください", "Сначала выберите аудио", "اختر الصوت أولًا"],
    ["Pilih audio", "Pick audio", "选择音频", "音声を選択", "Выбор аудио", "اختيار الصوت"],
    ["Pilih kualitas dulu", "Pick a quality first", "请先选择画质", "先に画質を選択してください", "Сначала выберите качество", "اختر الجودة أولًا"],
    ["Pilih bahasa subtitle dulu", "Pick a subtitle language first", "请先选择字幕语言", "先に字幕の言語を選択してください", "Сначала выберите язык субтитров", "اختر لغة الترجمة أولًا"],
    ["Pilih bahasa subtitle", "Pick subtitle language", "选择字幕语言", "字幕の言語を選択", "Выбор языка субтитров", "اختيار لغة الترجمة"],
    ["Pilih bahasa dulu", "Pick a language first", "请先选择语言", "先に言語を選択してください", "Сначала выберите язык", "اختر اللغة أولًا"],
    ["Subtitle kosong", "Empty subtitle", "字幕为空", "字幕が空です", "Пустые субтитры", "الترجمة فارغة"],
    ["Subtitle asli", "Original subtitle", "原始字幕", "オリジナル字幕", "Оригинальные субтитры", "ترجمة أصلية"],
    ["Terjemahan otomatis · sumber ", "Auto-translate · source ", "自动翻译 · 来源 ", "自動翻訳 · ソース ", "Автоперевод · источник ", "ترجمة آلية · المصدر "],
    ["Auto-generated (ASR)", "Auto-generated (ASR)", "自动生成 (ASR)", "自動生成 (ASR)", "Автосубтитры (ASR)", "إنشاء تلقائي (ASR)"],
    ["Sumber · ", "Source · ", "来源 · ", "ソース · ", "Источник · ", "المصدر · "],
    ["Sumber", "Source", "来源", "ソース", "Источник", "المصدر"],
    [" · video + audio", " · video + audio", " · 视频+音频", " · 動画+音声", " · видео+аудио", " · فيديو+صوت"],
    [" · hanya video", " · video-only", " · 纯视频", " · 動画のみ", " · только видео", " · فيديو فقط"],
    [" tidak tersedia 🔒", " unavailable 🔒", " 不可用 🔒", " は利用できません 🔒", " недоступен 🔒", " غير متاح 🔒"],
    ["Ditambahkan ✔", "Added ✔", "已添加 ✔", "追加しました ✔", "Добавлено ✔", "تمت الإضافة ✔"],
    ["Unduh", "Download", "下载", "ダウンロード", "Скачать", "تنزيل"],
    ["Buka di tab baru", "Open in a new tab", "在新标签页打开", "新しいタブで開く", "Открыть в новой вкладке", "فتح في تبويب جديد"],
    ["Buka panel format", "Open format panel", "打开格式面板", "フォーマットパネルを開く", "Открыть панель форматов", "فتح لوحة الصيغ"],
    ["Bersihkan yang selesai/gagal", "Clear finished/failed", "清理已完成/失败项", "完了/失敗をクリア", "Очистить завершённые/неудачные", "مسح المكتملة/الفاشلة"],
    ["Memproses ", "Processing ", "正在处理 ", "処理中 ", "Обработка ", "جارٍ معالجة "],
    [" link…", " link…", " 个链接…", " 件のリンク…", " ссылок…", " روابط…"],
    ["Ukuran panel", "Panel size", "面板尺寸", "パネルサイズ", "Размер панели", "حجم اللوحة"],
    ["Manajer unduhan", "Download manager", "下载管理器", "ダウンロード管理", "Менеджер загрузок", "مدير التنزيلات"],
    ["Refresh", "Refresh", "刷新", "更新", "Обновить", "تحديث"],
    [" (default ★)", " (default ★)", "（默认 ★）", "（デフォルト ★）", " (по умолчанию ★)", " (افتراضي ★)"],
    [" — pilih 1", " — pick 1", " — 选 1 个", " — 1 つ選択", " — выберите 1", " — اختر واحدًا"],
    ["Hanya thumbnail (gambar .jpg & .webp)", "Thumbnails only (.jpg & .webp images)", "仅缩略图（.jpg 和 .webp 图片）", "サムネイルのみ（.jpg / .webp 画像）", "Только обложки (изображения .jpg и .webp)", "الصور المصغّرة فقط (صور .jpg و .webp)"],
    ["Thumbnail — pilih 1 (ikut merge sebagai cover)", "Thumbnail — pick 1 (merged as cover)", "缩略图 — 选 1 个（合并为封面）", "サムネイル — 1 つ選択（カバーとして結合）", "Обложка — выберите 1 (вшивается как cover)", "صورة مصغّرة — اختر واحدة (تُدمج كغلاف)"],
    ["Pilih kualitas thumbnail dulu", "Pick a thumbnail quality first", "请先选择缩略图画质", "先にサムネイルの画質を選択してください", "Сначала выберите качество обложки", "اختر جودة الصورة المصغّرة أولًا"],
    ["Pilih kualitas thumbnail", "Pick a thumbnail quality", "选择缩略图画质", "サムネイルの画質を選択", "Выберите качество обложки", "اختر جودة الصورة المصغّرة"],
    ["Pilih thumbnail (cover)", "Pick a thumbnail (cover)", "选择缩略图（封面）", "サムネイル（カバー）を選択", "Выберите обложку (cover)", "اختر صورة مصغّرة (غلاف)"],
    ["Tanpa thumbnail", "No thumbnail", "不使用缩略图", "サムネイルなし", "Без обложки", "بدون صورة مصغّرة"],
    ["Thumbnail tidak ikut digabung ke file hasil", "The thumbnail won't be merged into the output file", "缩略图不会合并进输出文件", "サムネイルは出力ファイルに結合されません", "Обложка не будет вшита в итоговый файл", "لن تُدمج الصورة المصغّرة في ملف الناتج"],
    ["Ikut digabung ke file sebagai cover (attached_pic)", "Merged into the file as cover (attached_pic)", "作为封面合并进文件 (attached_pic)", "カバーとしてファイルに結合 (attached_pic)", "Вшивается в файл как обложка (attached_pic)", "تُدمج في الملف كغلاف (attached_pic)"],
    ["Diunduh versi .jpg asli dari i.ytimg.com", "Downloads the original .jpg from i.ytimg.com", "从 i.ytimg.com 下载原始 .jpg", "i.ytimg.com から元の .jpg をダウンロード", "Скачивается оригинальный .jpg с i.ytimg.com", "يُنزَّل ملف .jpg الأصلي من i.ytimg.com"],
    ["Tidak tersedia untuk video ini (404)", "Not available for this video (404)", "此视频不可用 (404)", "この動画では利用できません (404)", "Недоступно для этого видео (404)", "غير متاح لهذا الفيديو (404)"],
    ["Thumbnail tidak tersedia (404)", "Thumbnail not available (404)", "缩略图不可用 (404)", "サムネイルは利用できません (404)", "Обложка недоступна (404)", "الصورة المصغّرة غير متاحة (404)"],
    ["thumbnail dilewati (gagal dimux)", "thumbnail skipped (mux failed)", "缩略图已跳过（封装失败）", "サムネイルをスキップ（多重化失敗）", "обложка пропущена (ошибка мультиплексирования)", "تم تخطي الصورة المصغّرة (فشل الدمج)"],
    ["Gambar sampul video (.jpg)", "Video cover image (.jpg)", "视频封面图 (.jpg)", "動画のカバー画像 (.jpg)", "Обложка видео (.jpg)", "صورة غلاف الفيديو (.jpg)"],
    ["Ditambahkan ✔ (dilewati: ", "Added ✔ (skipped: ", "已添加 ✔（已跳过：", "追加しました ✔（スキップ：", "Добавлено ✔ (пропущено: ", "تمت الإضافة ✔ (تم تخطي: "],
    ["cover JPG", "JPG cover", "JPG 封面", "JPG カバー", "обложка JPG", "غلاف JPG"],
    ["Thumbnails", "Thumbnails", "缩略图", "サムネイル", "Обложки", "الصور المصغّرة"],
    ["Thumbnail", "Thumbnail", "缩略图", "サムネイル", "Обложка", "صورة مصغّرة"],
    ["Thumbnail — pilih 1 (.jpg / .webp)", "Thumbnail — pick 1 (.jpg / .webp)", "缩略图 — 选 1 个 (.jpg / .webp)", "サムネイル — 1 つ選択 (.jpg / .webp)", "Обложка — выберите 1 (.jpg / .webp)", "صورة مصغّرة — اختر واحدة (.jpg / .webp)"],
    ["Cover MP4 harus JPG — versi WEBP ada di baris Thumbnails", "MP4 cover must be JPG — WEBP versions are in the Thumbnails row", "MP4 封面必须是 JPG — WEBP 版本在缩略图行", "MP4 カバーは JPG 必須 — WEBP 版はサムネイル行にあります", "Обложка MP4 должна быть JPG — версии WEBP есть в строке «Обложки»", "غلاف MP4 يجب أن يكون JPG — نسخ WEBP في صف الصور المصغّرة"],
    ["Diunduh versi .webp asli dari i.ytimg.com", "Downloads the original .webp from i.ytimg.com", "从 i.ytimg.com 下载原始 .webp", "i.ytimg.com から元の .webp をダウンロード", "Скачивается оригинальный .webp с i.ytimg.com", "يُنزَّل ملف .webp الأصلي من i.ytimg.com"],
    ["Thumbnail video (.", "Video thumbnail (.", "视频缩略图 (.", "動画のサムネイル (.", "Миниатюра видео (.", "الصورة المصغّرة للفيديو (."],
    ["Menyiapkan link — buka YouTube untuk lanjut", "Preparing link — open YouTube to continue", "正在准备链接 — 打开 YouTube 以继续", "リンクを準備中 — YouTube を開くと続行します", "Подготовка ссылки — откройте YouTube, чтобы продолжить", "جارٍ تجهيز الرابط — افتح YouTube للمتابعة"],
  ].sort((a, b) => b[0].length - a[0].length);

  function translate(src) {
    if (lang === "id") return src;
    const k = src.trim(), ex = EXACT[k];
    if (ex) { const v = ex[COL[lang] - 1]; if (v && v !== k) return src.replace(k, v); }
    const c = COL[lang];
    let out = src;
    for (const r of DICT) if (out.indexOf(r[0]) >= 0) out = out.split(r[0]).join(r[c]);
    return out;
  }

  function passText(n) {
    if (!n.data || !n.data.trim()) return;
    const rec = nodeOrig.get(n);
    const src = rec && n.data === rec.cur ? rec.orig : n.data;
    const out = lang === "id" ? src : translate(src);
    if (out !== n.data) n.data = out;
    if (lang !== "id" && out !== src) nodeOrig.set(n, { orig: src, cur: out });
    else nodeOrig.delete(n);
  }
  function passAttr(el, name) {
    const v = el.getAttribute(name);
    if (!v) return;
    let m = attrOrig.get(el);
    const rec = m && m[name];
    const src = rec && v === rec.cur ? rec.orig : v;
    const out = lang === "id" ? src : translate(src);
    if (out !== v) el.setAttribute(name, out);
    if (lang !== "id" && out !== src) { if (!m) { m = {}; attrOrig.set(el, m); } m[name] = { orig: src, cur: out }; }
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

  const RTL_CSS = `
#ytaf-root[dir="rtl"] *{letter-spacing:normal!important}
#ytaf-root[dir="rtl"] .ytaf-head{padding:18px 22px 10px 18px}
/* pill tab: cermin posisi + koreografi transisi (sisi depan memimpin) */
#ytaf-root[dir="rtl"] .ytaf-tabpill{left:42px;right:6px;
  transition:right .4s cubic-bezier(.3,1.35,.35,1) 0s,left .4s cubic-bezier(.3,1.35,.35,1) .1s}
#ytaf-root[dir="rtl"] #ytaf-panel[data-view="dl"] .ytaf-tabpill{left:6px;right:42px;
  transition:left .4s cubic-bezier(.3,1.35,.35,1) 0s,right .4s cubic-bezier(.3,1.35,.35,1) .1s}
#ytaf-root[dir="rtl"] .ytaf-tabb{right:auto;left:-4px}
/* tombol dropdown: ruang chevron pindah ke kiri */
#ytaf-root[dir="rtl"] .ytaf-sel{padding:0 14px 0 28px}
#ytaf-root[dir="rtl"] .ytaf-src{padding:0 12px 0 24px}
#ytaf-root[dir="rtl"] .ytaf-cm-sels .ytaf-sel{padding:0 12px 0 24px}
#ytaf-root[dir="rtl"] .ytaf-selico .ytaf-sel{padding:0}
#ytaf-root[dir="rtl"] .ytaf-selwrap::after{right:auto;left:12px}
#ytaf-root[dir="rtl"] .ytaf-srcwrap::after{right:auto;left:10px}
#ytaf-root[dir="rtl"] .ytaf-cm-sels .ytaf-selwrap::after{right:auto;left:10px}
#ytaf-root[dir="rtl"] .ytaf-mark{margin-left:0;margin-right:auto;padding-left:0;padding-right:10px}
#ytaf-root[dir="rtl"] .ytaf-dlname,#ytaf-root[dir="rtl"] .ytaf-ttl{unicode-bidi:plaintext}
body[dir="rtl"] *{letter-spacing:normal!important}
body[dir="rtl"] .popttl .pk-x{margin-left:0;margin-right:auto}
body[dir="rtl"] .name,body[dir="rtl"] .meta{unicode-bidi:plaintext}
`;
  function ensureCss() {
    if (document.getElementById("ytaf-i18n-css")) return;
    const st = document.createElement("style");
    st.id = "ytaf-i18n-css"; st.textContent = RTL_CSS;
    document.head.appendChild(st);
  }
  function syncDir(el) { el.setAttribute("dir", lang === "ar" ? "rtl" : "ltr"); }
  function observe(el) {
    if (!el || roots.some(r => r.el === el)) return;
    ensureCss(); syncDir(el);
    const mo = new MutationObserver(recs => { pending.push(...recs); schedule(); });
    mo.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    roots.push({ el, mo });
    walk(el);
  }
  function apply() { for (const r of roots) if (r.el.isConnected) { syncDir(r.el); walk(r.el); } }
  function notify() { listeners.forEach(fn => { try { fn(lang); } catch (e) {} }); }
  function cache() { try { localStorage.setItem(LS, lang); } catch (e) {} }
  function persist(isAuto) {
    if (typeof chrome === "undefined" || !chrome.storage) return;
    chrome.storage.local.get(KEY).then(o => chrome.storage.local.set({ [KEY]: Object.assign({}, o[KEY], { lang, langAuto: isAuto ? 1 : 0 }) })).catch(() => {});
  }
  function set(code) {
    if (!LANG_SET.has(code)) return;
    if (code === lang) { persist(false); return; }
    lang = code; cache(); notify(); apply(); persist(false);
  }
  if (typeof chrome !== "undefined" && chrome.storage) {
    chrome.storage.local.get(KEY).then(o => {
      const s = o[KEY] || {};
      if (LANG_SET.has(s.lang)) {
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
      if (LANG_SET.has(l) && l !== lang) { lang = l; cache(); notify(); apply(); }
    });
  }

  const flag = code => {
    const wrap = (id, inner) => `<svg viewBox="0 0 20 14" aria-hidden="true"><clipPath id="yf-${id}"><rect width="20" height="14" rx="3"/></clipPath><g clip-path="url(#yf-${id})">${inner}</g><rect width="20" height="14" rx="3" fill="none" stroke="rgba(0,0,0,.25)" stroke-width=".6"/></svg>`;
    if (code === "en") return wrap("en", '<rect width="20" height="14" fill="#012169"/><path d="M0 0 20 14M20 0 0 14" stroke="#fff" stroke-width="2.8"/><path d="M0 0 20 14M20 0 0 14" stroke="#C8102E" stroke-width="1.2"/><path d="M10 0v14M0 7h20" stroke="#fff" stroke-width="4.6"/><path d="M10 0v14M0 7h20" stroke="#C8102E" stroke-width="2.6"/>');
    if (code === "zh") return wrap("zh", '<rect width="20" height="14" fill="#de2910"/><polygon points="4,1.6 4.7,3.1 6.3,3.3 5.1,4.4 5.4,6 4,5.2 2.6,6 2.9,4.4 1.7,3.3 3.3,3.1" fill="#ffde00"/><circle cx="8.2" cy="1.8" r=".6" fill="#ffde00"/><circle cx="9.8" cy="3.2" r=".6" fill="#ffde00"/><circle cx="9.8" cy="5.2" r=".6" fill="#ffde00"/><circle cx="8.2" cy="6.6" r=".6" fill="#ffde00"/>');
    if (code === "ja") return wrap("ja", '<rect width="20" height="14" fill="#fff"/><circle cx="10" cy="7" r="3.4" fill="#bc002d"/>');
    if (code === "ru") return wrap("ru", '<rect width="20" height="4.67" fill="#fff"/><rect y="4.67" width="20" height="4.66" fill="#0039a6"/><rect y="9.33" width="20" height="4.67" fill="#d52b1e"/>');
    if (code === "ar") return wrap("ar", '<rect width="20" height="14" fill="#0f6b3f"/><text x="10" y="10.4" text-anchor="middle" font-size="9" font-family="Tahoma,\'Segoe UI\',sans-serif" fill="#fff">ض</text>');
    return wrap("id", '<rect width="20" height="7" fill="#e11d2e"/><rect y="7" width="20" height="7" fill="#fff"/>');
  };

  self.YTAF_I18N = { get: () => lang, set, langs: () => LANGS, on: fn => listeners.add(fn), observe, flag, tip: c => TIPS[c] || "", t: translate };
})();