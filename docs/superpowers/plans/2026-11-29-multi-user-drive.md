# Multi-user Google Drive Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ganti Synchronize via Apps Script dengan "Sambungkan Google Drive": login Google (`drive.file`), aplikasi membuat folder, Google Sheet cerminan, dan backup di Drive tiap instruktur.

**Architecture:** Tetap PWA statis tanpa server. Modul baru: `config.js` (Client ID, ID Sheet stage), `google-auth.js` (token Google Identity Services di memori), `drive.js` (klien Drive v3 + Sheets v4 lewat `fetch`), `drive-sync.js` (orkestrasi sync/restore), `stages-remote.js` (CSV publik Stage Database), `sheet-rows.js` (baris Sheet murni). UI: kartu Google Drive di Pengaturan menggantikan kartu Apps Script.

**Tech Stack:** sama dengan v1 + Google Identity Services (`https://accounts.google.com/gsi/client`), Drive API v3, Sheets API v4.

**Spec:** `docs/superpowers/specs/2026-11-29-multi-user-drive-design.md` (dibangun di atas `2026-11-29-logbook-pilot-design.md`)

## Global Constraints

- Scope OAuth hanya `https://www.googleapis.com/auth/drive.file`.
- Nama di Drive: folder `Logbook Pilot`, Sheet `Logbook Pilot - Logbook` (tab `Logbook`), file `logbook-backup.json`, subfolder `backups`, salinan `backups/logbook-backup-YYYY-MM-DD.json`.
- File milik aplikasi dikenali lewat `appProperties.logbookPilot` (`'folder' | 'sheet' | 'backup' | 'backups'`), bukan dari nama.
- Stage: CSV publik `https://docs.google.com/spreadsheets/d/1tPNDBqa-T9_46yb14p0wvGAk7mR4IXA9hKGLleSW9dY/export?format=csv&gid=393928013`; fallback cache IndexedDB lalu snapshot.
- Token hanya di memori; `settings.drive = {email, folderId, sheetId, backupFileId, backupsFolderId}`.
- Perlindungan HP kosong (`syncBlockReason`) tetap berlaku.
- Tes tetap lewat `tools/run-tests.ps1`; modul JS baru wajib masuk `FILES` di `app/sw.js`; skrip GIS tidak di-cache.
- Commit diakhiri `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; kerja di branch `build/drive-sync`.

## Review Focus

1. Token kedaluwarsa di tengah sync (401) → minta token baru sekali, ulangi; gagal lagi → pesan, `lastSyncAt` tetap. Tes di Task 5.
2. Pengguna menghapus folder/Sheet/backup di Drive (404 atau `trashed`) → dibuat ulang, ID baru disimpan. Tes di Task 5.
3. HP baru kosong + backup di Drive berisi → tawarkan pulihkan, tidak pernah menimpa. Tes di Task 6.
4. Ada folder lain bernama `Logbook Pilot` buatan pengguna → diabaikan (hanya `appProperties`). Tes di Task 5.
5. Synchronize saat offline / GIS gagal dimuat → pesan jelas, tidak crash. Tes di Task 6 (fake auth melempar).

---

### Task 1: Setup Google Cloud (bersama Gerald) dan config

**Files:** Create `app/js/config.js`
**Produces:** `GOOGLE_CLIENT_ID: string`, `DRIVE_SCOPE`, `STAGE_SHEET_ID`, `STAGE_GID = '393928013'`, `STAGE_CSV_URL`.

- [ ] Lewat Chrome di akun Gerald (spec §10): project `Logbook Pilot`, aktifkan Drive API + Sheets API, layar izin OAuth External `In production` dengan scope `drive.file`, OAuth Client ID Web dengan origin `https://stefanusgeraldi69-ui.github.io` dan `http://localhost:8080`. Klik izin/publikasi yang butuh keputusan diserahkan ke Gerald.
- [ ] Tulis `config.js`; commit `chore: Google OAuth client config`.

### Task 2: Uji coba login di iPhone (spike, dibuang setelahnya)

**Files:** Create `app/spike-login.html` (sementara); Modify `app/js/ui/settings-view.js` (tombol sementara "Uji login Google" → `spike-login.html`).

- [ ] Halaman: tombol A "Login (popup GIS)" → `initTokenClient` + `requestAccessToken`, lalu buat file `logbook-login-test.txt` di Drive dan tampilkan hasil/error di layar. Tombol B "Login (redirect)" → `accounts.google.com/o/oauth2/v2/auth?response_type=token&redirect_uri=<url spike>&scope=drive.file&client_id=…`, halaman membaca `#access_token` lalu membuat file yang sama.
- [ ] Deploy (push branch ke `main` hanya untuk spike setelah izin Gerald, atau deploy dari branch via workflow_dispatch), Gerald mencoba keduanya dari ikon Home Screen.
- [ ] Catat hasil di ledger sebagai `Ruling:`: metode yang dipakai Task 4. Kalau dua-duanya gagal di standalone → berhenti dan bahas ulang desain dengan Gerald.

### Task 3: Stage dari CSV publik

**Files:** Create `app/js/stages-remote.js`, `tests/stages-remote.test.js`; Modify `app/js/app.js` (`loadStages`).
**Produces:** `parseCsv(text): string[][]` (RFC 4180: kutip, koma, baris baru dalam kutip, CRLF); `fetchStageValues(fetchImpl = fetch): Promise<string[][]>` (melempar bila < 2 baris); `shouldRefreshStages(lastFetchedAt: string|null, now: Date): boolean` (true bila null atau ≥ 24 jam).

- [ ] Tes: `parseCsv('a,"b, c"\r\n"x ""y""",z\n')` → `[['a','b, c'],['x "y"','z']]`; `fetchStageValues` dengan fake fetch berisi header saja → reject; `shouldRefreshStages` (null → true, 23 jam → false, 25 jam → true).
- [ ] RED → implementasi → GREEN. `app.js`: saat start, pakai cache/snapshot dulu, lalu bila online dan `shouldRefreshStages` → fetch di background, simpan `setKv('stages', values)` + `setKv('stagesFetchedAt', iso)`. Commit `feat: load stages from public Stage Database CSV`.

### Task 4: Token Google

**Files:** Create `app/js/google-auth.js`, `tests/google-auth.test.js`
**Produces:** `createGoogleAuth({clientId, scope, loadGis = defaultLoader, now = () => Date.now()})` → `{getToken({interactive, hint}): Promise<string>, revoke(): Promise<void>, clear(): void}`. Token disimpan di memori dengan `expiresAt = now + expires_in*1000 - 60000`. `getToken` mengembalikan token tersimpan bila masih berlaku; selain itu `requestAccessToken({prompt: '', hint})` (metode sesuai hasil Task 2). Error GIS (`error`, popup ditutup) → `Error('Login Google dibatalkan atau gagal')`; gagal memuat skrip → `Error('Tidak bisa memuat login Google. Periksa koneksi internet.')`.

- [ ] Tes dengan `loadGis` palsu yang mengembalikan objek `google.accounts.oauth2` tiruan: token dipakai ulang sebelum kedaluwarsa (1 panggilan request), diminta lagi setelah lewat `now`, `clear()` memaksa request baru, callback error → pesan di atas, loader melempar → pesan koneksi.
- [ ] RED → implementasi → GREEN. Commit `feat: Google token client`.

### Task 5: Klien Drive dan Sheets

**Files:** Create `app/js/drive.js`, `app/js/sheet-rows.js`, `tests/drive.test.js`; Modify `app/js/backup.js` (hapus `entriesToCsv`, pindahkan kolom ke `sheet-rows.js`), `tests/sync.test.js` (hapus tes CSV).
**Produces:**
- `sheet-rows.js`: `SHEET_HEADER` (34 kolom, sama dengan header CSV v1), `entriesToSheetRows(entries): (string|number)[][]` (header + baris urut tanggal; tanggal `YYYY-MM-DD`; durasi `H:MM` tanpa nol depan untuk USER_ENTERED; kosong bila 0; hitungan angka atau `''`).
- `drive.js`: `createDriveClient({getToken, fetchImpl = fetch})` → `{ensureFiles(known): Promise<DriveIds>, readBackup(ids): Promise<string|null>, writeBackup(ids, text, day): Promise<void>, writeSheet(ids, rows): Promise<void>}`. `DriveIds = {folderId, sheetId, backupFileId, backupsFolderId}`. Semua request membawa `Authorization: Bearer`; 401 → `getToken({interactive: true})` lalu ulangi sekali. `ensureFiles` memvalidasi ID yang diketahui (GET `files/<id>?fields=id,trashed`; 404 atau trashed → cari via `files.list` `appProperties has {key='logbookPilot' and value='…'}`; tidak ada → buat). Sheet dibuat lewat Drive (`mimeType application/vnd.google-apps.spreadsheet`, parent folder), lalu tab pertama di-rename `Logbook`, header tebal dan dibekukan, format kolom durasi `[h]:mm`. `writeSheet` = `values:clear` `Logbook!A:AH` lalu `values:update` `Logbook!A1` `valueInputOption=USER_ENTERED`.

- [ ] Tes `entriesToSheetRows`: entri B5 75 menit → kolom Duration `'1:15'`, SE `'1:15'`, PIC `'1:15'`; header = 34 kolom diawali `Date,Stage,Kind,Role`.
- [ ] Tes `drive.js` dengan fake fetch yang mencatat request dan membalas sesuai URL: (a) drive kosong → membuat folder, backups, sheet, backup dengan `appProperties` benar; (b) ID tersimpan valid → tidak membuat apa pun; (c) sheet 404 → dicari lalu dibuat ulang, ID baru dikembalikan; (d) ada folder `Logbook Pilot` tanpa `appProperties` di hasil pencarian nama → tidak dipakai (pencarian hanya via appProperties); (e) 401 sekali → token diminta ulang, request diulang, berhasil; 401 dua kali → reject `Sesi Google berakhir, coba Synchronize lagi`.
- [ ] RED → implementasi → GREEN. Commit `feat: Drive and Sheets client`.

### Task 6: Orkestrasi sync dan restore

**Files:** Create `app/js/drive-sync.js`, `tests/drive-sync.test.js`; Delete `app/js/sync.js` (pindahkan `syncBlockReason` ke `drive-sync.js`), update import di tes.
**Produces:** `syncToDrive({entries, settings, drive, now}): Promise<{ids, savedAt}>` (blok bila `syncBlockReason(entries.length)`; `ensureFiles(settings.drive)`; baca backup remote: bila remote berisi entri dan HP kosong → `Error` dengan pesan pulihkan; tulis backup + salinan harian + Sheet); `findRemoteBackup({settings, drive}): Promise<{ids, text|null}>`; `syncBlockReason(entryCount)` (pesan v1).

- [ ] Tes dengan `drive` palsu: urutan panggilan (ensure → writeBackup → writeSheet), `savedAt` dari `now`; HP kosong → reject, tidak ada write; `drive.writeSheet` melempar → reject dan tidak ada `savedAt`; auth melempar error koneksi → pesan diteruskan.
- [ ] RED → implementasi → GREEN. Commit `feat: Drive sync orchestration`.

### Task 7: UI kartu Google Drive

**Files:** Modify `app/js/ui/settings-view.js`, `app/js/app.js`, `app/js/settings.js` (`DEFAULT_SETTINGS.drive = null`, hapus `syncUrl`/`syncToken`), `app/js/backup.js` (`mergeRestoredSettings` mempertahankan `drive`, bukan url/token), `tests/settings-ui.test.js`, `tests/sync.test.js`.

- [ ] Tes dulu: `mergeRestoredSettings({drive: X, lastSyncAt: 'a'}, {instructorName: 'B'})` → `{drive: X, lastSyncAt: 'a', instructorName: 'B'}`; `serializeBackup` tidak menyertakan `drive`.
- [ ] Kartu: belum tersambung → teks singkat + **Sambungkan Google Drive**; tersambung → email, **Synchronize**, "Sync terakhir", **Buka Sheet di Google** (link `https://docs.google.com/spreadsheets/d/<sheetId>`), **Putuskan**. Sambungkan = `getToken({interactive:true})` → email dari `GET https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)` (tersedia dengan `drive.file`) → `findRemoteBackup` → bila backup remote berisi entri dan HP kosong → `confirm` pulihkan; simpan `settings.drive`.
- [ ] `actions.sync` memakai `syncToDrive`; Beranda tetap memanggil `actions.sync`. Kartu restore: "Ambil backup terbaru dari Drive" memakai `drive.readBackup`. Hapus kartu Apps Script dan tombol spike.
- [ ] Verifikasi manual di browser pane (`http://localhost:8080/app/`) dengan akun Gerald: sambungkan, sync, Sheet terisi dan bisa dijumlah, hapus Sheet di Drive lalu sync → dibuat ulang, putuskan. Commit `feat: Google Drive card replaces Apps Script sync`.

### Task 8: Bersih-bersih, dokumentasi, deploy, uji iPhone

**Files:** Delete `apps-script/Code.gs`, `app/spike-login.html`; Modify `app/sw.js` (FILES), `docs/SETUP.md`, `README.md`.

- [ ] `sw.js` FILES: tambah `js/config.js`, `js/google-auth.js`, `js/drive.js`, `js/drive-sync.js`, `js/sheet-rows.js`, `js/stages-remote.js`; hapus `js/sync.js`.
- [ ] `SETUP.md` ditulis ulang: (1) untuk instruktur: buka URL di Safari → Add to Home Screen → Pengaturan (nama, format, saldo awal) → Sambungkan Google Drive → Synchronize; laptop: Drive for Desktop opsional. (2) untuk pengelola (Gerald): mengedit Stage Database, setup Google Cloud (spec §10).
- [ ] Suite hijau, final review seluruh branch, merge ke `main` atas izin Gerald, push, cek workflow + halaman live.
- [ ] Uji akhir bersama Gerald di iPhone: sambungkan, catat satu penerbangan, Synchronize, buka Sheet di laptop. Setelah berhasil, Gerald boleh menghapus deployment Apps Script dan `Token Synchronize Logbook Pilot.txt`.
