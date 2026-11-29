# Panduan Logbook Pilot

Alamat aplikasi: **https://stefanusgeraldi69-ui.github.io/logbook-pilot/**

## Untuk instruktur

### 1. Pasang di HP

**iPhone (Safari)**
1. Buka alamat aplikasi di **Safari**.
2. Ketuk **Share** (kotak dengan panah ke atas), lalu **Add to Home Screen**, lalu **Add**.
3. Selalu buka aplikasi dari ikon pesawat biru di Home Screen. Data tersimpan di aplikasi Home Screen, bukan di tab Safari.

**Android (Chrome)**
1. Buka alamat aplikasi di **Chrome**.
2. Ketuk tombol **Pasang** di banner atas aplikasi, atau menu **⋮** lalu **Install app** (atau **Add to Home screen**).
3. Buka Logbook dari ikon di layar utama atau daftar aplikasi. Data tersimpan di aplikasi yang terpasang itu.

### 2. Isi Pengaturan
1. **Nama instruktur**: seperti yang ditulis di Instructor Log (misal inisial).
2. **Saldo awal**: salin baris **Total to Date** dari halaman terakhir buku logbook fisik (boleh desimal seperti di buku), dan isi "Per tanggal".
3. **Tipe pesawat, device simulator, type of instruction**: bisa ditambah dari Pengaturan atau langsung dari form ("+ Tambah…").

### 3. Sambungkan Google Drive
1. Pengaturan → **Google Drive** → **Sambungkan Google Drive**.
2. Pilih akun Google, lalu izinkan. Aplikasi hanya bisa melihat file yang dibuatnya sendiri.
3. Di Drive Anda muncul folder **Logbook Pilot** berisi:
   - **Logbook Pilot - Logbook** (Google Sheet, satu baris per penerbangan; tab "Logbook" ditulis ulang setiap Synchronize, jadi buat rekap sendiri di tab lain);
   - `logbook-backup.json` (backup lengkap untuk pemulihan);
   - folder `backups` (salinan backup per hari).
4. Kalau ini HP baru dan Drive sudah berisi backup, aplikasi menawarkan **pemulihan**. Setujui sebelum mencatat penerbangan baru.

### 4. Pemakaian
- Setelah terbang: ketuk **+**, cari stage (misal `AS1`), lengkapi, lalu **Simpan penerbangan**.
- Sesekali (minimal seminggu sekali): ketuk **Synchronize**. Kadang muncul jendela login Google sebentar; itu normal.
- Akhir bulan: **Rekap** → pilih bulan → **Buat PDF Kantor** (jam:menit) atau **Buat PDF Logbook Pribadi** (pilih format desimal atau jam:menit) → Save to Files atau kirim.
- Ganti HP: pasang lagi, Sambungkan Google Drive dengan akun yang sama, lalu setujui pemulihan (atau Pengaturan → **Ambil backup terbaru dari Drive**).
- Laptop (opsional): buka Google Sheet dari Drive, atau pasang Google Drive for Desktop supaya folder Logbook Pilot tersalin ke laptop.

## Untuk pengelola (Gerald)

### Daftar stage
Edit Google Sheet **Stage Database** (tab Sheet1: Stage, Category, Time (Hrs), Stage Name, Equipment, Type Training). Sheet ini dibagikan "Siapa saja yang memiliki link: Pelihat". Aplikasi semua instruktur mengambil versi terbaru sekali sehari, atau langsung lewat Pengaturan → **Muat ulang daftar stage**.

### Google Cloud
- Project: **Logbook Pilot** (`logbook-pilot-516213`), Google Drive API dan Google Sheets API aktif.
- Google Auth Platform: aplikasi External, scope hanya `drive.file` (non-sensitif).
- OAuth Client "Logbook Pilot Web": origin `https://stefanusgeraldi69-ui.github.io` dan `http://localhost:8080`. Client ID ada di `app/js/config.js`.
- Selama status **Testing**, hanya akun di daftar **Test users** (Audience) yang bisa login. Untuk instruktur lain: lengkapi Branding (home page `https://stefanusgeraldi69-ui.github.io/logbook-pilot/`, privacy policy `https://stefanusgeraldi69-ui.github.io/logbook-pilot/privacy.html`, authorized domain `stefanusgeraldi69-ui.github.io`), lalu Audience → **Publish app**. Karena scope-nya non-sensitif, verifikasi Google tidak diperlukan, selama tidak mengunggah logo aplikasi di Branding.

### Pengembangan
Lihat `README.md`.
