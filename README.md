# Logbook Pilot

Aplikasi web (PWA) untuk mencatat dan merekap jam terbang dari iPhone, dengan stage PPI Curug, PDF Instructor Log (Form 141D-01-010) dan PDF logbook pribadi berformat buku, plus Google Sheet + backup di Google Drive masing-masing instruktur.

- Aplikasi: folder `app/` (HTML/CSS/JS tanpa build step). Data disimpan di HP (IndexedDB).
- Synchronize: login Google (`drive.file`) langsung dari HP ke Google Drive pengguna; tanpa server.
- Panduan setup: [docs/SETUP.md](docs/SETUP.md).
- Desain dan rencana: `docs/superpowers/`.

## Pengembangan lokal (Windows, tanpa Node)

Jalankan server lokal:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8080
```

Lalu buka `http://localhost:8080/app/` (aplikasi) atau `http://localhost:8080/tests/` (tes).

Jalankan semua tes dari terminal (butuh Chrome atau Edge):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools/run-tests.ps1
```

Kalau menambah file JavaScript baru di `app/`, tambahkan juga ke daftar `FILES` di `app/sw.js` supaya ikut tersedia offline.
