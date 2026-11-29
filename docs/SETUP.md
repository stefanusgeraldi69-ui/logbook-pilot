# Panduan Setup Logbook Pilot

Panduan ini cukup dikerjakan sekali. Urutannya: server Synchronize (Google), folder di laptop, pasang aplikasi di iPhone, lalu isi pengaturan.

## 1. Server Synchronize (Google Apps Script)

Server kecil ini jalan di akun Google kamu sendiri. Tugasnya: menyimpan backup logbook ke folder Google Drive "Logbook Pilot" dan mengirim daftar stage dari Google Sheet "Stage Database" ke aplikasi.

1. Buka https://script.google.com di laptop, login dengan akun Google yang punya Sheet "Stage Database".
2. Klik **New project**. Ganti nama project (kiri atas) jadi `Logbook Pilot Sync`.
3. Hapus semua isi `Code.gs` di editor, lalu tempel seluruh isi file `apps-script/Code.gs` dari folder ini. Klik ikon simpan.
4. Buat token rahasia:
   - Klik ikon gerigi **Project Settings** di kiri.
   - Scroll ke **Script Properties**, klik **Add script property**.
   - Property: `TOKEN`. Value: kata acak yang panjang, misalnya gabungan 30 huruf dan angka. Simpan token ini, nanti diketik di aplikasi.
   - Klik **Save script properties**.
5. Deploy:
   - Klik **Deploy** (kanan atas) > **New deployment**.
   - Klik ikon gerigi di sebelah "Select type", pilih **Web app**.
   - Execute as: **Me**. Who has access: **Anyone**.
   - Klik **Deploy**, lalu **Authorize access**, pilih akun kamu. Kalau muncul "Google hasn't verified this app", klik **Advanced** > **Go to Logbook Pilot Sync (unsafe)** (ini aman, karena skripnya milik kamu sendiri) > **Allow**.
   - Salin **Web app URL** (berakhiran `/exec`).
6. Tes: buka di browser `URL_WEB_APP?action=stages&token=TOKEN_KAMU`. Kalau berhasil, muncul teks yang diawali `{"ok":true,"values":[["Stage",...`. Kalau tokennya salah, muncul `{"ok":false,"error":"Token salah"}`.

"Who has access: Anyone" artinya siapa pun yang tahu URL-nya bisa mengirim permintaan, tapi tanpa token yang benar semua permintaan ditolak. Jangan bagikan token ke orang lain.

Kalau nanti `Code.gs` diperbarui, tempel ulang isinya, lalu **Deploy > Manage deployments > edit (ikon pensil) > Version: New version > Deploy**. URL-nya tetap sama.

## 2. Folder "Logbook Pilot" di laptop

1. Install **Google Drive for Desktop**: https://www.google.com/drive/download/ dan login dengan akun Google yang sama.
2. Setelah Synchronize pertama dari HP (langkah 4), folder **Logbook Pilot** muncul di Google Drive. Di laptop, folder ini ada di drive Google Drive (biasanya `G:\My Drive\Logbook Pilot`).
3. Supaya selalu tersimpan di laptop meski offline: klik kanan folder **Logbook Pilot** > **Offline access** > **Available offline**.

Isi folder setelah Synchronize:

- `logbook-backup.json`: backup lengkap, bisa dipulihkan ke HP.
- `logbook.csv`: semua penerbangan, bisa dibuka di Excel.
- `backups/logbook-backup-YYYY-MM-DD.json`: salinan backup per hari Synchronize.

Aplikasi dan server menolak Synchronize dari HP yang masih kosong, supaya backup di Drive tidak tertimpa data kosong.

## 3. Pasang aplikasi di iPhone

1. Buka alamat aplikasi di **Safari** iPhone (alamat GitHub Pages, misal `https://NAMA-GITHUB.github.io/logbook-pilot/`).
2. Ketuk tombol **Share** (kotak dengan panah ke atas) > **Add to Home Screen** > **Add**.
3. Buka aplikasi dari ikon pesawat biru di Home Screen. Selanjutnya selalu buka dari ikon ini, bukan dari Safari, karena data tersimpan di aplikasi Home Screen.

## 4. Isi Pengaturan di aplikasi

1. **Profil**: isi nama instruktur seperti yang ditulis di Instructor Log (misal inisial), lalu pilih format waktu logbook pribadi (desimal atau jam:menit).
2. **Synchronize ke Google Drive**: tempel URL Web App dan token dari langkah 1, ketuk **Tes koneksi**. Kalau muncul "Terhubung", berarti sudah siap. Kalau ini HP baru atau pemasangan ulang dan sudah pernah Synchronize sebelumnya, **pulihkan dulu** lewat **Pulihkan dari backup > Ambil backup terbaru dari Drive** sebelum mencatat penerbangan baru.
3. **Saldo awal dari buku fisik**: buka halaman terakhir buku logbook, salin angka baris **Total to Date** ke kolom yang sama, dan isi tanggal "Per tanggal". Penerbangan yang dicatat di aplikasi dimulai setelah tanggal itu.
4. **Tipe pesawat**: tambahkan tipe lain kalau perlu (misal pesawat ME).
5. **Logo di PDF Kantor** (opsional): pilih gambar logo PPI dan logo Kemenhub dari Photos.

## 5. Pemakaian

Setiap selesai terbang:

1. Ketuk **+**, cari stage (misal `AS1`), pilih.
2. Cek tanggal, peran (default Instructor), reg pesawat atau device simulator, siswa, TO/LDG, dan waktu hood/actual kalau ada.
3. Ketuk **Simpan penerbangan**.

Akhir bulan:

1. Ketuk **Synchronize** di Beranda supaya backup dan CSV masuk ke folder laptop.
2. Buka **Rekap**, pilih bulan, ketuk **PDF Kantor (Instructor Log)** atau **PDF Logbook Pribadi**. Pilih **Save to Files** atau kirim lewat WhatsApp/email.

Kalau ganti HP atau data di HP hilang: pasang aplikasi lagi (langkah 3), isi URL dan token, lalu **Pengaturan > Pulihkan dari backup > Ambil backup terbaru dari Drive**.
