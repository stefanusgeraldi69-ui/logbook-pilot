# Logbook Pilot — Desain Aplikasi

Tanggal: 29 November 2026
Status: disetujui pengguna, 29 November 2026

## 1. Tujuan dan alasan

Aplikasi pencatat logbook penerbangan pribadi untuk seorang flight instructor di PPI Curug, dipakai dari iPhone (di-"Add to Home Screen"). Rasanya seperti aplikasi catatan keuangan: "saldo" = total jam terbang, "transaksi" = penerbangan, "kategori" = fungsi pilot dan kondisi terbang.

Masalah yang diselesaikan:
- Mencatat penerbangan langsung setelah terbang, cepat, dari HP, termasuk saat offline.
- Tidak perlu menghitung ulang Page Total / Amount Forward / Total to Date secara manual.
- Membuat dua laporan PDF tanpa menyalin ulang: laporan bulanan ke kantor, dan logbook pribadi berformat buku.
- Data tersalin ke sebuah folder di laptop lewat satu tombol Synchronize.

## 2. Sasaran, bukan sasaran, anti-sasaran

Sasaran:
- Input satu penerbangan dalam kurang dari 30 detik dengan memilih stage (misal AS1) yang mengisi otomatis kolom-kolom terkait.
- PDF "Instructor Log" (format kantor) per bulan.
- PDF "Logbook Pribadi" (format buku) untuk bulan ini, bulan pilihan, atau keseluruhan.
- Sync ke Google Drive yang dicerminkan ke folder laptop.
- Bisa dipakai offline.

Bukan sasaran (versi ini):
- Edit dari banyak perangkat sekaligus. iPhone adalah satu-satunya tempat input; laptop hanya menerima salinan.
- Login/akun multi-user. Ini aplikasi satu orang.
- Tanda tangan digital atau validasi PPIC di dalam aplikasi.

Anti-sasaran (gagal walaupun "jalan"):
- Total di PDF tidak sama dengan penjumlahan baris yang tercetak di halaman itu.
- Data hilang karena iPhone membersihkan penyimpanan Safari dan tidak ada backup.
- Aplikasi memaksa mengisi kolom yang biasanya dikosongkan (jam berangkat/tiba, remarks).
- Aplikasi "mengoreksi" kebiasaan pengisian yang sudah diterima PPIC (lihat bagian 5).

## 3. Batasan

- Platform: iPhone Safari, PWA (Add to Home Screen). Harus disajikan lewat HTTPS.
- Daftar stage berasal dari Google Sheet milik pengguna: "Stage Database" (`1tPNDBqa-T9_46yb14p0wvGAk7mR4IXA9hKGLleSW9dY`, tab `Sheet1`), kolom: Stage, Category (Flight/Simulator), Time (Hrs, teks "01.30" = 1 jam 30 menit), Stage Name, Equipment, Type Training. Sekitar 280 stage (AS…, BS…, A…, B…, C…, … CE6, FIC…, FIM…, SE…, ME…, PR-…, FT-01). Pengguna bisa mengubah sheet ini kapan saja.
- Format laporan kantor mengikuti template "TEMPLATE - Instructor Log Report" (`1RmVap77AuDBUzKwE_YL9N6iiCvpy-1MVCcpXu_4F_Ko`, tab `Instructor Log`, Form No. 141D-01-010 (Jan 2020)).
- Format logbook pribadi mengikuti buku logbook fisik pengguna (foto di percakapan).
- Data pribadi tidak boleh ada di kode yang di-host publik.

## 4. Pendekatan

Tiga cara yang dipertimbangkan:

| | Cara | Kelebihan | Kekurangan |
|---|---|---|---|
| **A (dipilih)** | PWA statis, data di HP (IndexedDB), Synchronize ke folder Google Drive lewat Google Apps Script milik pengguna; Google Drive for Desktop menyalin ke laptop | Offline, satu klik ke folder laptop, ada backup, stage langsung dari Sheet | Setup awal ±10 menit (deploy Apps Script, pasang Drive for Desktop) |
| B | Google Sheet sebagai database utama | Data bisa dibuka seperti spreadsheet | Input wajib online; yang tersinkron ke laptop hanya shortcut .gsheet, bukan file |
| C | Tanpa server, export manual lewat Share sheet ke iCloud/AirDrop | Paling sederhana | Tidak ada sync otomatis; lupa export = tidak ada backup |

Pengguna memilih **A**.

## 5. Aturan pengisian (keputusan pengguna)

Aplikasi mengikuti **kebiasaan pengisian yang sudah diterima PPIC**, bukan pembacaan ketat "Instructions for Use" di buku.

Satu baris = satu penerbangan atau satu sesi simulator. Tidak ada penggabungan baris.

### 5.1 Peran (Pilot Function)

Pilihan peran per entri: **Instructor** (default), **Student / Dual Received**, **PIC**, **Co-Pilot**.

| Peran | Terbang pesawat | Sesi simulator |
|---|---|---|
| Instructor | Instructor = durasi **dan** PIC = durasi | Instructor = durasi (PIC kosong) |
| Student | Dual Received = durasi | Dual Received = durasi |
| PIC | PIC = durasi | — |
| Co-Pilot | Co-Pilot = durasi | — |

### 5.2 Terbang pesawat vs simulator

Ditentukan oleh Category stage (Flight / Simulator), bisa diubah manual.

| Kolom | Terbang pesawat | Sesi simulator |
|---|---|---|
| Aircraft Type | tipe pesawat (misal PA28-181) | tipe pesawat yang disimulasikan |
| Reg. No. | diisi (misal PK-ARB) | kosong |
| From / To | diisi (misal WIRR / WIRR) | diisi |
| TO / LDG | diisi | diisi |
| SE atau ME | durasi (sesuai tipe pesawat) | durasi (sesuai tipe pesawat yang disimulasikan) |
| Pilot Function | sesuai 5.1 | sesuai 5.1 |
| Total Duration of Flight | durasi | kosong |
| Synthetic: Time of Session | kosong | durasi |
| Synthetic: Type of Instruction | kosong | teks, misal "FI DUAL" |
| Synthetic: Type and Device No. | kosong | **teks bebas, wajib diisi, tidak diisi otomatis** (misal "RB ARCHER", "RB-WARRIOR 2"); aplikasi hanya menyarankan device yang pernah dipakai |

Contoh yang cocok dengan halaman buku yang sudah divalidasi (Oktober 2024): 16 baris, 6 terbang pesawat (PIC 6.1, Total Duration 6.1), 10 sesi sim (Synthetic 10.0); SE 16.1 dan Instructor 16.1 untuk semuanya.

### 5.3 Kondisi operasional

- **Instrument (Hood)** dan **Actual Instrument** adalah dua isian terpisah, keduanya opsional, diisi manual dalam satuan waktu (bukan otomatis = durasi; contoh: stage CC durasi 1.0, hood 0.6).
- Untuk stage instrument (prefix C, CI, CC, D, DI, DC, dan sim instrument II, RI, IC, RC, R) isian Hood ditonjolkan/difokuskan di form.
- Actual Instrument dipakai bila masuk IMC (misal di tengah cross-country).
- Validasi: Hood + Actual ≤ durasi.
- **Cross-Country**: default = durasi untuk stage navigasi (F, FS, FI, FC); bisa diubah.
- **Night**: default = durasi untuk stage malam (E, EC); bisa diubah.

### 5.4 Isian lain

- **Durasi**: default = Time (Hrs) dari stage; bisa diubah.
- **Jam berangkat / tiba**: opsional. Bila keduanya diisi, durasi dihitung otomatis.
- **Miles Flown, Flight No., No. Instr. Approach**: opsional, angka.
- **TO / LDG Day / Night**: angka, **diisi manual oleh pengguna** (latihan circuit bisa lebih dari 5 landing), tanpa nilai otomatis; input cepat dengan tombol +/−.
- **From / To**: default WIRR / WIRR (penerbangan lokal, termasuk "overhead"), bisa diubah.
- **Remarks**: kosong, teks bebas. Tidak pernah diisi otomatis.
- **Siswa / 2nd Pilot**: isian terpisah (bukan remarks), opsional, dipakai untuk kolom STUDENT/2ND PILOT di laporan kantor. Aplikasi mengingat nama-nama siswa sebelumnya untuk saran cepat. Dicetak apa adanya (misal "TAR. CONTOH").
- **Remark laporan kantor**: isian terpisah dari Remarks logbook pribadi, opsional, kosong secara default ("if any"), teks bebas (misal kode NF, XC, IF, CF).

## 6. Format waktu

- Semua durasi disimpan sebagai **menit** (integer).
- **Logbook Pribadi**: pengaturan pilih **jam:menit** atau **jam desimal**.
  - Desimal: 1 angka di belakang koma (kebiasaan buku yang sudah divalidasi). Setiap baris dibulatkan ke 0.1 jam, dan total = jumlah nilai baris yang sudah dibulatkan, supaya angka di halaman PDF bisa dijumlah manual dan cocok.
  - Di PDF, sel jam dibelah dua (jam | sepersepuluh atau jam | menit) seperti di buku.
- **Laporan kantor**: selalu **jam:menit**, ditulis "01:30" seperti contoh yang sudah ditandatangani.
- Input durasi menerima kedua bentuk ("1:30", "1.5", "0.6").

## 7. Saldo awal (Amount Forward pertama)

Seperti saldo awal di aplikasi keuangan. Saat pertama pakai, pengguna memasukkan **Total to Date** dari buku fisik per kolom, beserta tanggal "per tanggal". Kolom: TO Day/Night, LDG Day/Night, Instr. Appr., SE, ME, PIC, Co-Pilot, Dual Received, Instructor, Cross-Country, Night, Actual Instrument, Hood, Synthetic, Total Duration. Semua total di aplikasi dan di PDF = saldo awal + entri.

## 8. Layar (gaya aplikasi keuangan)

1. **Beranda**: angka besar Total Jam (Total Duration + saldo awal), di bawahnya ringkasan bulan ini, chip per kategori (PIC, Instructor, Dual, Sim, Night, XC, Hood, Actual). Daftar penerbangan terbaru dikelompokkan per tanggal, tiap baris: stage, reg/sim, rute, durasi. Tombol "+" mengambang.
2. **Tambah/Ubah Penerbangan**: pilih stage dulu (pencarian cepat + daftar per prefix); semua kolom terisi otomatis sesuai bagian 5; pengguna melengkapi tanggal, pesawat/reg, siswa, hood/actual bila perlu. Bisa simpan, ubah, hapus.
3. **Rekap**: pilih periode (bulan ini / bulan tertentu / rentang / semua), tampil total per kolom, tombol **PDF Kantor** (hanya per bulan) dan **PDF Logbook Pribadi**.
4. **Pengaturan**: nama instruktur, format waktu logbook pribadi, saldo awal, daftar pesawat (tipe, reg, SE/ME), URL dan token Synchronize, tombol muat ulang stage, Restore dari backup, status sync terakhir.

Sketsa beranda:

```
┌──────────────────────────┐
│ Total Jam Terbang        │
│   421:30                 │
│ November 2026  +18:42    │
│ [PIC 12:00][Instr 18:42] │
│ [Sim 6:00][Hood 3:12]    │
├──────────────────────────┤
│ Sab, 28 Nov              │
│  CC12  PK-ARB WIRR-WIRR  1:00 │
│  IC5   SIM               1:00 │
│ Jum, 27 Nov              │
│  BC7   PK-ARG WIRR-WIRR  1:00 │
│                     (+)  │
└──────────────────────────┘
```

## 9. PDF

### 9.1 Laporan Kantor — "Instructor Log"

Replika formulir kertas Form 141D-01-010 (Jan 2020), mengikuti contoh bulan Februari 2024 yang sudah ditandatangani:
- Kop: logo kiri dan kanan, INDONESIA AVIATION POLYTECHNIC / PILOT TRAINING DIVISION / P.O. Box 509 Tangerang 15001 / Telp. (021) 598-92125, e-mail: penerbang@ppicurug.ac.id / INSTRUCTOR LOG.
- NAME (dari pengaturan, dicetak apa adanya, misal inisial), MONTH (nama bulan Inggris, huruf besar), YEARS.
- **Isi: hanya entri dengan peran Instructor** (terbang pesawat dan sim). Entri sebagai siswa/PIC/Co-Pilot tidak masuk.
- Tabel: Date | A/C REG | STUDENT/2ND PILOT | ROUTE | STAGE | LDG | TIME FLIGHT | TIME SIM | REMARK.
  - A/C REG: reg untuk terbang pesawat (misal "PK-AEC"); untuk sim = isian device (misal "RB ARCHER").
  - ROUTE: rute entri, "From-To" (misal "WIRR-WIRR"), sama dengan logbook pribadi, untuk terbang dan sim.
  - LDG: jumlah landing yang diisi pengguna (day + night), ditulis "1x", "6x".
  - TIME FLIGHT untuk terbang pesawat, TIME SIM untuk sesi sim, format **HH:MM** dengan nol di depan ("01:15"). Baris TOTAL dengan format yang sama ("08:45").
  - REMARK: isian "Remark laporan kantor", kosong bila tidak ada.
- Sekitar 30 baris per halaman; bila lebih, lanjut ke halaman berikutnya dan TOTAL ada di halaman terakhir.
- Bagian bawah: tabel "FLIGHT TIME CURRENT RECORD" (DATE __ TO __, TOTAL TIME FLIGHT / SIMULATOR, TOTAL THIS MONTH) dicetak kosong seperti contoh; legenda REMARK (NF, XC, IF, VF, CF, PX, PC, FF, SA, MA, SH, MH); kotak tanda tangan CHIEF FOO dan CHIEF FLIGHT INSTRUCTOR; Form No. di kaki.

### 9.2 Logbook Pribadi — format buku

- Kolom persis seperti buku: Date, Aircraft Type, Reg, From/Time, To/Time, Miles Flown, Flight No., TO Day/Night, LDG Day/Night, No. Instr. Appr., SE, ME, PIC, Co-Pilot, Dual Received, Instructor/Examiner/Ck. Pilot, Cross-Country, Night, Actual Instrument, Instrument (Hood), Synthetic (Time of Session, Type of Instruction, Type and Device No.), Total Duration of Flight, Remarks.
- 16 baris per halaman seperti buku, dengan **Page Total**, **Amount Forward**, **Total to Date**, dan baris "I certify that the statements made by me on this form are true. Pilot's Signature ____".
- Amount Forward halaman pertama = saldo awal + semua entri sebelum periode yang dipilih.
- Periode: bulan ini / bulan tertentu / semua.

### 9.3 Cara mengunduh

PDF dibuat langsung di HP. Di iPhone muncul lembar Share untuk "Save to Files" atau dikirim (WA, email).

## 10. Synchronize dan penyimpanan

- Data utama di IndexedDB di iPhone. Aplikasi meminta penyimpanan persisten dan mengingatkan bila belum sync lebih dari 7 hari.
- **Google Apps Script** (dibuat di akun Google pengguna, di-deploy sebagai Web App):
  - `GET ?action=stages` → membaca Stage Database dan mengembalikan JSON. Aplikasi menyimpannya untuk offline.
  - `POST action=sync` → menulis ke folder Drive "Logbook Pilot": `logbook-backup.json` (semua data, bisa di-restore) dan `logbook.csv` (semua entri, bisa dibuka di Excel), ditimpa setiap sync; plus salinan bertanggal per bulan di subfolder `backups/`.
  - Dilindungi token rahasia yang disimpan di pengaturan aplikasi.
- **Google Drive for Desktop** di laptop menyalin folder itu ke folder lokal.
- **Restore**: pengaturan → ambil `logbook-backup.json` terbaru dari Drive (atau pilih file) → mengganti data di HP.

## 11. Keputusan teknis (keputusan Claude, bisa dikoreksi)

- Aplikasi statis HTML/CSS/JavaScript tanpa build step, modul ES. Logika (perhitungan kolom, total, format waktu, pemetaan stage) dipisah dalam modul murni dan diuji dengan Node test runner.
- Penyimpanan: IndexedDB. Service worker untuk offline.
- PDF: jsPDF + jspdf-autotable dari CDN, ikut di-cache untuk offline.
- Hosting: GitHub Pages (gratis, HTTPS). Repo boleh publik karena tidak berisi data; URL Apps Script dan token hanya ada di pengaturan aplikasi di HP.
- Bahasa antarmuka: Indonesia; istilah logbook tetap Inggris (PIC, Dual Received, Hood, dsb).

## 12. Diserahkan ke builder

- Gaya visual detail (warna, tipografi), selama terasa seperti aplikasi keuangan modern dan nyaman dipakai satu tangan.
- Ukuran kertas PDF pribadi (A4 landscape satu halaman per 16 baris, atau dua halaman kiri-kanan seperti buku), selama terbaca jelas.
- Struktur skema IndexedDB dan format JSON backup (wajib punya nomor versi).
- Langkah panduan setup Apps Script dan Drive for Desktop untuk pengguna.
