# Logbook Pilot multi-pengguna: Sambungkan Google Drive

Tanggal: 29 November 2026
Status: disetujui pengguna, 29 November 2026
Membangun di atas: `docs/superpowers/specs/2026-11-29-logbook-pilot-design.md` (desain v1, sudah live)

## 1. Tujuan dan alasan

Aplikasi Logbook Pilot saat ini dipakai satu orang dan Synchronize lewat server Apps Script yang dipasang manual (URL dan token). Instruktur lain di PPI Curug ingin memakai aplikasi yang sama. Setup manual per orang tidak masuk akal, dan data tiap instruktur harus tetap milik mereka sendiri.

Versi ini mengganti Synchronize menjadi: pengguna menyambungkan akun Google-nya, lalu aplikasi sendiri yang membuat folder, Google Sheet logbook, dan file backup di Drive pengguna itu.

## 2. Sasaran, bukan sasaran, anti-sasaran

Sasaran:
- Instruktur baru cukup membuka URL aplikasi, Add to Home Screen, isi profil, lalu ketuk **Sambungkan Google Drive**. Tidak ada Apps Script, URL, atau token.
- Saat pertama tersambung, aplikasi membuat di Drive pengguna: folder `Logbook Pilot`, Google Sheet `Logbook Pilot - Logbook`, file `logbook-backup.json`, subfolder `backups`.
- Synchronize menulis ulang Sheet (cerminan) dan backup dari data di HP.
- HP baru: setelah tersambung, aplikasi menemukan backup lama di Drive dan menawarkan pemulihan.
- Daftar stage satu untuk semua, dikelola Gerald di Sheet "Stage Database".

Bukan sasaran:
- Sinkron dua arah. Edit di Sheet tidak masuk ke HP dan akan tertimpa saat Synchronize berikutnya.
- Satu akun dipakai di beberapa HP sekaligus.
- Melihat atau berbagi logbook antar instruktur, atau dashboard admin.
- Menyimpan PDF ke Drive otomatis.

Anti-sasaran:
- Aplikasi bisa membaca file lain di Drive pengguna.
- Data instruktur lewat atau tersimpan di server milik Gerald atau pihak lain.
- HP kosong menimpa backup yang berisi data (perlindungan v1 tetap berlaku).
- Pencatatan penerbangan dan PDF berhenti bekerja saat offline.

## 3. Batasan

- Semua yang ada di v1 tetap: aturan kolom (§5 v1), format waktu, PDF, offline, penyimpanan di IndexedDB.
- Aplikasi tetap statis di GitHub Pages (`https://stefanusgeraldi69-ui.github.io/logbook-pilot/`), tanpa server.
- Izin Google hanya `https://www.googleapis.com/auth/drive.file` (file yang dibuat aplikasi ini). Scope ini non-sensitif, sehingga aplikasi bisa dipublikasikan tanpa verifikasi Google dan tanpa batas 100 pengguna. Ini dikonfirmasi saat setup Google Cloud.
- iPhone, PWA di Home Screen. Login Google dari mode standalone belum teruji (lihat Risiko).

## 4. Pendekatan

| | Cara | Status |
|---|---|---|
| **A** | Login Google (Google Identity Services, token di browser) lalu Drive API dan Sheets API langsung dari HP | **Dipilih** |
| B | Satu Apps Script bersama yang berjalan atas nama pengguna yang mengakses | Ditolak: butuh cookie Google lintas situs, yang diblokir Safari iPhone, jadi Synchronize dari aplikasi gagal |
| C | Server kecil (misal Firebase) menyimpan refresh token semua pengguna | Ditolak: Gerald memegang akses ke Drive semua instruktur, ditambah server dan biaya. Bertentangan dengan anti-sasaran |

Konsekuensi A: access token berlaku sekitar 1 jam dan tidak ada refresh token di browser. Synchronize kadang meminta konfirmasi login (satu ketukan).

## 5. Keputusan pengguna

- Pengguna: sesama instruktur PPI Curug.
- Sama untuk semua: kop dan format Instructor Log (Form 141D-01-010), daftar stage PPI Curug, aturan kolom, format PDF pribadi.
- Per orang: nama instruktur, saldo awal, daftar tipe pesawat, format waktu, akun Google.
- Google Sheet hanya cerminan satu arah dari HP.
- Pendekatan A.

## 6. Alur

### 6.1 Sambungkan Google Drive (pertama kali)
1. Pengaturan → kartu **Google Drive** → tombol **Sambungkan Google Drive**.
2. Jendela login Google: pilih akun, izinkan "Lihat, edit, buat, dan hapus hanya file Google Drive yang Anda gunakan dengan aplikasi ini".
3. Aplikasi mencari file miliknya di Drive (`files.list`, terlihat karena `drive.file`):
   - **Belum ada**: buat folder `Logbook Pilot`, Sheet `Logbook Pilot - Logbook` di dalamnya (tab `Logbook`), simpan ID-nya.
   - **Sudah ada** (HP baru atau pasang ulang): pakai yang ada. Kalau `logbook-backup.json` berisi entri dan HP kosong, tawarkan **Pulihkan dari Drive** (konfirmasi seperti v1).
4. Simpan di pengaturan: `drive = {email, folderId, sheetId, backupFileId}`. Token tidak disimpan permanen.

### 6.2 Synchronize
1. Tombol Synchronize (Beranda atau Pengaturan). Kalau belum tersambung, arahkan ke Pengaturan.
2. Perlindungan HP kosong dari v1 tetap: HP tanpa entri tidak boleh menimpa backup yang berisi data.
3. Kalau token tidak ada atau kedaluwarsa: minta token baru dalam klik yang sama (`prompt: ''` dengan petunjuk email yang tersimpan). Biasanya tanpa layar izin, tapi jendela login bisa muncul sebentar.
4. Tulis ulang `logbook-backup.json` (format v1), simpan salinan `backups/logbook-backup-YYYY-MM-DD.json` (ditimpa dalam hari yang sama), lalu kosongkan dan tulis ulang tab `Logbook` di Sheet.
5. `lastSyncAt` hanya diisi kalau semua langkah berhasil. Kalau gagal, tampilkan pesan, dan data di HP tidak berubah.
6. Kalau file di Drive sudah dihapus pengguna (404), buat ulang dan simpan ID baru.

### 6.3 Putuskan sambungan
Tombol **Putuskan** di kartu Google Drive: hapus `drive` dari pengaturan dan cabut token (`google.accounts.oauth2.revoke`). File di Drive tidak dihapus.

## 7. Isi Google Sheet

- Satu Sheet per pengguna, tab `Logbook`. Aplikasi hanya menyentuh tab ini, jadi tab lain buatan pengguna (misal rumus rekap) aman.
- Baris 1 header, dibekukan dan tebal. Kolom sama dengan CSV v1 (`entriesToCsv`): Date, Stage, Kind, Role, Aircraft Type, Engine, Reg, Device, Type of Instruction, From, To, Dep Time, Arr Time, Duration, TO/LDG Day/Night, Instr Appr, SE, ME, PIC, Co-Pilot, Dual Received, Instructor, Cross-Country, Night, Actual Instrument, Hood, Synthetic, Total Duration, Student, Remarks, Office Remark.
- Urut tanggal naik. Tanggal ditulis sebagai tanggal Sheets.
- Durasi ditulis sebagai nilai durasi Sheets dengan format `[h]:mm`, supaya bisa dijumlah dengan `SUM` dan tampil seperti `01:15`. Kolom hitungan berupa angka.

## 8. Daftar stage

- Sheet "Stage Database" (`1tPNDBqa-T9_46yb14p0wvGAk7mR4IXA9hKGLleSW9dY`) sudah di-share **"Siapa saja yang memiliki link: Pelihat"** (29 Nov 2026, disetujui Gerald).
- Aplikasi membaca CSV publiknya tanpa login (`https://docs.google.com/spreadsheets/d/<id>/export?format=csv&gid=393928013`) saat dibuka (kalau online, paling sering sekali per hari) dan saat tombol **Muat ulang daftar stage**. Hasilnya disimpan di IndexedDB. Sudah dicek: endpoint ini bisa di-fetch dari origin `https://stefanusgeraldi69-ui.github.io` (CORS diizinkan, 266 stage).
- Kalau gagal (offline atau Sheet tidak dibagikan), pakai cache, lalu snapshot yang dibundel di aplikasi.

## 9. Perubahan dari v1

- Kartu Synchronize di Pengaturan (URL Web App, token, Tes koneksi) diganti kartu **Google Drive**: status tersambung (email), Sambungkan/Putuskan, Synchronize, sync terakhir.
- `app/js/sync.js` (klien Apps Script) diganti klien Drive/Sheets. `syncBlockReason` tetap dipakai.
- `apps-script/Code.gs` dan bagian 1 `docs/SETUP.md` dipensiunkan. Code.gs dihapus dari repo, dan SETUP ditulis ulang untuk pengguna baru.
- Pemulihan dari file `.json` manual tetap ada.
- Data di HP Gerald tidak berubah. Gerald belum pernah Synchronize ke Apps Script, jadi tidak ada folder lama yang bentrok. Deployment Apps Script dan file token boleh dihapus setelah versi ini jalan.
- Kop PDF kantor tetap. Logo tetap diunggah per pengguna, kecuali Gerald menyediakan file logo resmi untuk dibundel.

## 10. Setup sekali oleh Gerald (Google Cloud)

1. Buat project Google Cloud `Logbook Pilot` di akun Gerald.
2. Aktifkan **Google Drive API** dan **Google Sheets API**.
3. Layar izin OAuth: jenis External, nama aplikasi `Logbook Pilot`, email dukungan, domain `stefanusgeraldi69-ui.github.io`, scope `drive.file`. Status **In production**.
4. Buat OAuth Client ID jenis Web application, dengan Authorized JavaScript origins `https://stefanusgeraldi69-ui.github.io` dan `http://localhost:8080` (pengembangan).
5. Client ID dimasukkan ke kode aplikasi. Client ID bukan rahasia.

## 11. Risiko dan cara menguji

- **Login Google dari aplikasi Home Screen iPhone** (risiko terbesar). Popup Google Identity Services bisa tidak kembali ke aplikasi dalam mode standalone. Langkah pertama pembangunan adalah **uji coba sekali pakai**: halaman uji di GitHub Pages yang login dan membuat satu file di Drive, dicoba Gerald dari ikon Home Screen. Kalau popup gagal, coba alur redirect OAuth (`response_type=token` kembali ke URL aplikasi). Kalau dua-duanya gagal di mode standalone, desain dibahas ulang sebelum lanjut.
- Token kedaluwarsa di tengah Synchronize: ulangi sekali dengan token baru, kalau gagal lagi tampilkan pesan.
- Kuota API: satu Synchronize sekitar 5 sampai 6 panggilan, jauh di bawah batas.
- Pengujian otomatis: klien Drive/Sheets diuji dengan `fetch` palsu (seperti tes sync v1), dan pembentuk baris Sheet sebagai fungsi murni. Login diuji manual di iPhone.

## 12. Diserahkan ke builder

- Struktur modul klien Drive (upload multipart vs metadata + media), cara menyimpan token di memori.
- Teks UI kartu Google Drive, selama mengikuti gaya v1.
- Cara memasang Google Identity Services (`https://accounts.google.com/gsi/client`, dimuat saat dibutuhkan, tidak di-cache offline).
