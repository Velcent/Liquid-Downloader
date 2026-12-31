/** Urutan kolom katalog: [id, en, zh, ja, ru, ar] — dipertahankan dari format DICT lama. */
export const LOCALE_ORDER = ["id", "en", "zh", "ja", "ru", "ar"];

const flag = inner => `<svg viewBox="0 0 20 14" preserveAspectRatio="xMidYMid slice">${inner}</svg>`;
const star = (cx, cy, r) => {
  const points = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + i * Math.PI / 5, radius = i % 2 ? r * .4 : r;
    points.push((cx + radius * Math.cos(angle)).toFixed(2) + "," + (cy + radius * Math.sin(angle)).toFixed(2));
  }
  return `<polygon points="${points.join(" ")}" fill="#ffde00"/>`;
};

export const LOCALES = {
  id: { code:"id", label:"Indonesia", dir:"ltr", tip:"Ganti antarmuka ke Bahasa Indonesia",
    flag: flag('<rect width="20" height="7" fill="#e70011"/><rect y="7" width="20" height="7" fill="#fff"/>') },
  en: { code:"en", label:"English", dir:"ltr", tip:"Switch the interface to English",
    flag: flag('<rect width="20" height="14" fill="#012169"/><path d="M0 0 20 14M20 0 0 14" stroke="#fff" stroke-width="3"/><path d="M0 0 20 14M20 0 0 14" stroke="#C8102E" stroke-width="1.2"/><path d="M10 0v14M0 7h20" stroke="#fff" stroke-width="5"/><path d="M10 0v14M0 7h20" stroke="#C8102E" stroke-width="3"/>') },
  zh: { code:"zh", label:"简体中文", dir:"ltr", tip:"将界面切换为简体中文",
    flag: flag(`<rect width="20" height="14" fill="#de2910"/>${star(3.6,3.6,2.1)}${star(7.2,1.4,.7)}${star(8.6,3,.7)}${star(8.6,5,.7)}${star(7.2,6.6,.7)}`) },
  ja: { code:"ja", label:"日本語", dir:"ltr", tip:"表示言語を日本語に切り替えます",
    flag: flag('<rect width="20" height="14" fill="#fff"/><circle cx="10" cy="7" r="4.2" fill="#bc002d"/>') },
  ru: { code:"ru", label:"Русский", dir:"ltr", tip:"Переключить интерфейс на русский язык",
    flag: flag('<rect width="20" height="4.67" fill="#fff"/><rect y="4.67" width="20" height="4.67" fill="#0039a6"/><rect y="9.34" width="20" height="4.66" fill="#d52b1e"/>') },
  ar: { code:"ar", label:"العربية", dir:"rtl", tip:"تغيير واجهة الاستخدام إلى العربية",
    flag: flag('<rect width="20" height="14" fill="#006c35"/><rect x="4" y="8.6" width="12" height="1" rx=".5" fill="#fff"/><path d="M5 5.4q1.2-1 2.4 0t2.4 0 2.4 0 2.4 0" stroke="#fff" stroke-width=".9" fill="none" stroke-linecap="round"/>') }
};

/** Katalog umum — dipindah dari terjemahan DICT v3. Key khusus fitur didaftarkan modulnya (registerMessages). */
export const COMMON_MESSAGES = {
  "state.queued":      ["Antre","Queued","排队","待機中","В очереди","في الانتظار"],
  "state.downloading": ["Mengunduh","Downloading","下载中","ダウンロード中","Загрузка","جارٍ التنزيل"],
  "state.paused":      ["Dijeda","Paused","已暂停","一時停止中","На паузе","متوقف مؤقتًا"],
  "state.waiting":     ["Menunggu","Waiting","等待中","待機中","Ожидание","انتظار"],
  "state.saving":      ["Menyimpan","Saving","保存中","保存中","Сохранение","جارٍ الحفظ"],
  "state.done":        ["Selesai","Done","完成","完了","Готово","مكتمل"],
  "state.error":       ["Gagal","Failed","失败","失敗","Ошибка","فشل"],

  "list.emptyTitle": ["Belum ada unduhan","No downloads yet","暂无下载","まだダウンロードはありません","Загрузок пока нет","لا توجد تنزيلات بعد"],
  "list.emptyHint":  ["Klik ikon unduh pada daftar format untuk mulai. Unduhan tetap lanjut walau tab ditutup.","Click a download icon in the format list to start. Downloads keep going even if the tab is closed.","点击格式列表中的下载图标即可开始。即使关闭标签页，下载仍会继续。","フォーマット一覧のダウンロードアイコンをクリックして開始します。タブを閉じてもダウンロードは続行されます。","Нажмите значок загрузки в списке форматов, чтобы начать. Загрузка продолжается даже после закрытия вкладки.","انقر أيقونة التنزيل في قائمة الصيغ للبدء. يستمر التنزيل حتى بعد إغلاق التبويب."],
  "list.none":    ["Tidak ada unduhan","No downloads","没有下载","ダウンロードなし","Нет загрузок","لا توجد تنزيلات"],
  "list.summary": ["{active} aktif · {queued} antre · {done} selesai","{active} active · {queued} queued · {done} done","{active} 活跃 · {queued} 排队 · {done} 完成","{active} アクティブ · {queued} 待機 · {done} 完了","{active} активн. · {queued} в очереди · {done} готово","{active} نشط · {queued} منتظر · {done} مكتمل"],
  "row.parts":    ["{done}/{total} bagian","{done}/{total} parts","{done}/{total} 部分","{done}/{total} パート","{done}/{total} частей","{done}/{total} أجزاء"],

  "status.queued":  ["Menunggu giliran…","Waiting in queue…","排队等待中…","順番待ち中…","Ожидание очереди…","بانتظار الدور…"],
  "status.waiting": ["Menunggu link baru…","Waiting for a fresh link…","等待新链接…","新しいリンクを待機中…","Ожидание новой ссылки…","بانتظار رابط جديد…"],
  "status.paused":  ["dijeda","paused","已暂停","一時停止中","на паузе","متوقف مؤقتًا"],
  "status.saving":  ["Menyimpan ke folder unduhan…","Saving to downloads folder…","正在保存到下载文件夹…","ダウンロードフォルダーに保存中…","Сохранение в папку загрузок…","جارٍ الحفظ في مجلد التنزيلات…"],
  "status.merging": ["Menggabungkan…","Merging…","正在合并…","結合中…","Слияние…","جارٍ الدمج…"],
  "status.saved":   ["tersimpan di folder unduhan","saved to the downloads folder","已保存到下载文件夹","ダウンロードフォルダーに保存済み","сохранено в папку загрузок","تم الحفظ في مجلد التنزيلات"],
  "status.failed":  ["Gagal mengunduh","Download failed","下载失败","ダウンロードに失敗しました","Не удалось скачать","فشل التنزيل"],

  "action.pause":        ["Jeda","Pause","暂停","一時停止","Пауза","إيقاف مؤقت"],
  "action.resume":       ["Lanjut","Resume","继续","再開","Продолжить","استئناف"],
  "action.retry":        ["Coba lagi","Retry","重试","再試行","Повторить","إعادة المحاولة"],
  "action.cancel":       ["Batalkan","Cancel","取消","キャンセル","Отменить","إلغاء"],
  "action.remove":       ["Hapus dari daftar","Remove from list","从列表移除","一覧から削除","Убрать из списка","إزالة من القائمة"],
  "action.openFile":     ["Buka file","Open file","打开文件","ファイルを開く","Открыть файл","فتح الملف"],
  "action.showInFolder": ["Tampilkan di folder","Show in folder","在文件夹中显示","フォルダーに表示","Показать в папке","إظهار في المجلد"],
  "action.close":        ["Tutup","Close","关闭","閉じる","Закрыть","إغلاق"],
  "action.download":     ["Unduh","Download","下载","ダウンロード","Скачать","تنزيل"],
  "action.copyUrl":      ["Salin URL","Copy URL","复制 URL","URL をコピー","Копировать URL","نسخ الرابط"],
  "action.openInTab":    ["Buka di tab baru","Open in a new tab","在新标签页打开","新しいタブで開く","Открыть в новой вкладке","فتح في تبويب جديد"],
  "action.clear":        ["Bersihkan","Clear","清理","クリア","Очистить","مسح"],
  "action.clearHint":    ["Bersihkan yang selesai/gagal","Clear finished/failed","清理已完成/失败项","完了/失敗をクリア","Очистить завершённые/неудачные","مسح المكتملة/الفاشلة"],
  "action.settings":     ["Pengaturan","Settings","设置","設定","Настройки","الإعدادات"],
  "action.theme":        ["Tema","Theme","主题","テーマ","Тема","المظهر"],
  "action.language":     ["Bahasa","Language","语言","言語","Язык","اللغة"],
  "action.openYouTube":  ["Buka YouTube","Open YouTube","打开 YouTube","YouTube を開く","Открыть YouTube","فتح YouTube"],
  "action.powerOff":     ["Nonaktifkan panel","Disable panel","停用面板","パネルを無効にする","Отключить панель","تعطيل اللوحة"],
  "action.powerOn":      ["Aktifkan panel","Enable panel","启用面板","パネルを有効にする","Включить панель","تفعيل اللوحة"],
  "panel.offNote":       ["Panel nonaktif — unduhan tetap berjalan","Panel is off — downloads keep running","面板已关闭 — 下载仍在继续","パネルはオフ — ダウンロードは続行中","Панель выключена — загрузки продолжаются","اللوحة متوقفة — التنزيلات مستمرة"],

  "settings.connections":   ["Koneksi / item","Connections / item","连接数 / 项","接続数 / 項目","Соединения / элемент","الاتصالات / عنصر"],
  "settings.parallel":      ["Unduhan paralel","Parallel downloads","并行下载数","同時ダウンロード数","Параллельные загрузки","التنزيلات المتوازية"],
  "settings.max":           ["maks 8","max 8","最多 8","最大 8","макс. 8","بحد أقصى 8"],
  "settings.downloadTitle": ["Pengaturan unduhan","Download settings","下载设置","ダウンロード設定","Настройки загрузки","إعدادات التنزيل"],
  "settings.note": ["Koneksi ganda mengunduh beberapa bagian file sekaligus. Perubahan langsung berlaku; antrean menyesuaikan otomatis.","Multiple connections fetch several parts of a file at once. Changes apply immediately; the queue adapts automatically.","多连接可同时下载文件的多个部分。更改立即生效，队列会自动调整。","複数接続でファイルの各部分を同時にダウンロードします。変更は即時に適用され、キューは自動で調整されます。","Несколько соединений загружают части файла одновременно. Изменения применяются сразу; очередь адаптируется автоматически.","تُنزِّل الاتصالات المتعددة أجزاءً من الملف في آنٍ واحد. تسري التغييرات فورًا وتتكيّف قائمة الانتظار تلقائيًا."],

  "toast.added":       ["Ditambahkan ✔","Added ✔","已添加 ✔","追加しました ✔","Добавлено ✔","تمت الإضافة ✔"],
  "toast.addedBundle": ["Ditambahkan ✔ semua bagian diunduh → merge .mp4 otomatis","Added ✔ all parts will download → automatic .mp4 merge","已添加 ✔ 所有部分将下载 → 自动合并为 .mp4","追加しました ✔ 全パートをダウンロード → 自動で .mp4 に結合","Добавлено ✔ все части будут загружены → автослияние в .mp4","تمت الإضافة ✔ سيتم تنزيل جميع الأجزاء → دمج تلقائي إلى .mp4"],
  "toast.already":     ["Sudah ada di daftar unduhan","Already in the download list","已在下载列表中","すでにダウンロード一覧にあります","Уже в списке загрузок","موجود بالفعل في قائمة التنزيلات"],
  "toast.copied":      ["URL disalin ✔","URL copied ✔","URL 已复制 ✔","URL をコピーしました ✔","URL скопирован ✔","تم نسخ الرابط ✔"],
  "toast.copyFail":    ["Gagal menyalin","Copy failed","复制失败","コピーに失敗しました","Не удалось скопировать","فشل النسخ"],
  "toast.urlLocked":   ["URL tidak tersedia 🔒","URL unavailable 🔒","URL 不可用 🔒","URL を利用できません 🔒","URL недоступен 🔒","الرابط غير متاح 🔒"],
  "toast.subEmpty":    ["subtitle kosong — coba Refresh","empty subtitle — try Refresh","字幕为空 — 请尝试刷新","字幕が空です — 更新をお試しください","пустые субтитры — попробуйте Обновить","الترجمة فارغة — جرّب التحديث"],
  "toast.addFail":     ["Gagal menambah unduhan","Failed to add the download","添加下载失败","ダウンロードの追加に失敗しました","Не удалось добавить загрузку","فشلت إضافة التنزيل"],
  "toast.prepareFail": ["Gagal menyiapkan unduhan","Failed to prepare the download","准备下载失败","ダウンロードの準備に失敗しました","Не удалось подготовить загрузку","فشل تجهيز التنزيل"],
  "toast.noFinished":  ["Tidak ada unduhan selesai/gagal","No finished/failed downloads","没有已完成/失败的下载","完了/失敗したダウンロードはありません","Нет завершённых/неудачных загрузок","لا توجد تنزيلات مكتملة/فاشلة"],
  "toast.live":        ["Live stream tidak bisa diunduh","Live streams can't be downloaded","直播无法下载","ライブ配信はダウンロードできません","Прямые трансляции нельзя скачать","لا يمكن تنزيل البث المباشر"],
  "toast.linkOpened":  ["Link dibuka di tab baru ✔","Link opened in a new tab ✔","链接已在新标签页打开 ✔","リンクを新しいタブで開きました ✔","Ссылка открыта в новой вкладке ✔","تم فتح الرابط في تبويب جديد ✔"],

  "mark.cipher":    ["🔒 URL terenkripsi — perlu dekripsi signature dulu, sedikit lebih lambat","🔒 Encrypted URL — signature must be decrypted first, a bit slower","🔒 加密 URL — 需先解密签名，速度稍慢","🔒 暗号化 URL — 先に署名の復号が必要で、少し遅くなります","🔒 Зашифрованный URL — сначала нужно расшифровать подпись, чуть медленнее","🔒 رابط مشفّر — يلزم فك تشفير التوقيع أولًا، أبطأ قليلًا"],
  "mark.throttled": ["🐌 URL kena throttle YouTube — unduhan bisa sangat lambat","🐌 Throttled by YouTube — downloads can be very slow","🐌 URL 被 YouTube 限速 — 下载可能非常慢","🐌 YouTube により速度制限された URL — ダウンロードが非常に遅くなる場合があります","🐌 URL ограничен YouTube — загрузка может быть очень медленной","🐌 رابط خنقته YouTube — قد يكون التنزيل بطيئًا جدًا"],
  "mark.noUrl":     ["Tidak ada URL dari sumber ini — tidak bisa dipilih","No URL from this source — cannot be selected","此来源没有 URL — 无法选择","このソースには URL がありません — 選択できません","От этого источника нет URL — выбрать нельзя","لا يوجد رابط من هذا المصدر — لا يمكن اختياره"],
  "mark.direct":    ["URL langsung","Direct URL","直链 URL","直接 URL","Прямой URL","رابط مباشر"]
};