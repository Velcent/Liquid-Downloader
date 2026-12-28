# YT-All-Formats
## Youtube Raw Downloader

Ekstensi browser yang menampilkan panel berisi **semua format download**
video YouTube (video+audio, video saja, audio saja) langsung di halaman YouTube.

## 📥 Cara Pasang

Download repo: **Code → Download ZIP**, lalu extract.

### Chrome / Edge / Brave / Opera / Vivaldi (Chromium 111+)

1. Buka `chrome://extensions` (sesuaikan: `edge://extensions`, `brave://extensions`, dst.)
2. Aktifkan **Developer mode / Mode pengembang**
3. Klik **Load unpacked** → pilih folder hasil extract

### Firefox (versi 128+)

1. Buka `about:debugging#/runtime/this-firefox`
2. Klik **Load Temporary Add-on** → pilih file `manifest.json`
3. ⚠️ Bersifat sementara — harus di-load ulang setiap restart browser

## 🎬 Cara Pakai

1. Buka video YouTube
2. Klik tombol merah **"🎬 … format"** di kanan bawah
3. Untuk resolusi tinggi, download **1 file video-only + 1 file audio-only** terpisah
   (tombol ⧉ salin URL, atau ↗ buka di tab lalu simpan)
4. Gabungkan keduanya dengan `merge.bat` 👇

## 🔗 Gabung dengan merge.bat (Windows)

1. Siapkan **ffmpeg.exe** (+ **ffprobe.exe**, disarankan) — taruh di
   **folder yang sama dengan merge.bat**, atau di PATH
2. Di folder hasil download, **pilih 2 file** (Ctrl+klik): 1 video + 1 audio
3. **Seret (drag & drop) kedua file ke ikon `merge.bat`**
   — urutan bebas, script otomatis mendeteksi mana video/audio
4. Hasil: **`namafile-MERGED.mp4`** di folder asal video
5. Jika gagal, script otomatis mencoba encode audio ke AAC, lalu wadah MKV.
Kalau masih error, cek **`Merge.log`** di folder merge.bat.
