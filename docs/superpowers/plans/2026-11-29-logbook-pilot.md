# Logbook Pilot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PWA logbook penerbangan untuk iPhone yang mencatat penerbangan/sesi sim berdasarkan stage PPI Curug, menghitung kolom logbook otomatis, membuat PDF Instructor Log (kantor) dan Logbook Pribadi (format buku), dan Synchronize ke folder Google Drive yang tersalin ke laptop.

**Architecture:** Aplikasi statis HTML/CSS/JS (ES modules, tanpa build step) di folder `app/`. Semua aturan logbook ada di modul murni (`app/js/*.js`) yang diuji di browser lewat harness kecil (`tests/`). Data di IndexedDB; Synchronize lewat Google Apps Script Web App milik pengguna (`apps-script/Code.gs`) yang menulis ke folder Drive "Logbook Pilot". Hosting di GitHub Pages lewat GitHub Actions.

**Tech Stack:** HTML/CSS/JavaScript (ES2022 modules), IndexedDB, Service Worker, jsPDF 2.5.1 (UMD, di-vendor ke `app/vendor/`), Google Apps Script, PowerShell (server dev lokal), GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-11-29-logbook-pilot-design.md`

## Global Constraints

- Mesin dev tidak punya Node.js/Python. Server lokal: `tools/serve.ps1` (PowerShell `HttpListener`) di `http://localhost:8080/`, menyajikan root repo. Tes dijalankan dengan membuka `http://localhost:8080/tests/` di browser pane dan membaca `window.__testResults`.
- Durasi selalu disimpan sebagai **menit** (integer).
- Laporan kantor: format waktu **"HH:MM"** dengan nol di depan ("01:15", total "08:45"); LDG ditulis `"<n>x"`; hanya entri peran **Instructor**; ±30 baris per halaman; TOTAL hanya di halaman terakhir.
- Logbook pribadi: 16 baris per halaman; Page Total / Amount Forward / Total to Date; pilihan format `'hhmm'` atau `'decimal'` (default `'decimal'`). Desimal = 1 angka di belakang koma, per baris dibulatkan ke 0.1 jam (`Math.round(min/6)`), total = jumlah nilai baris yang sudah dibulatkan.
- Aturan kolom (spec §5): Instructor → Instructor = durasi, dan PIC = durasi **hanya untuk terbang pesawat**; Student → Dual Received; PIC → PIC; Co-Pilot → Co-Pilot; SE/ME = durasi untuk terbang **dan** sim sesuai engine tipe pesawat; Total Duration hanya terbang pesawat; Synthetic hanya sim.
- Stage: Night = prefix `E`, `EC`; Navigasi = `F`, `FS`, `FI`, `FC`; Instrument = `C`, `CI`, `CC`, `D`, `DI`, `DC`, `II`, `RI`, `IC`, `RC`, `R`. Prefix = huruf awal kode (`"FIC3"` → `"FIC"`, bukan navigasi).
- Remarks tidak pernah diisi otomatis. TO/LDG tidak punya nilai otomatis. From/To default `WIRR`/`WIRR`. Jam berangkat/tiba opsional. Device sim wajib, teks bebas, tidak diisi otomatis (hanya saran).
- Bahasa UI Indonesia; istilah logbook tetap Inggris.
- Tidak ada data pribadi di repo (nama instruktur, URL/token sync, logo hanya di IndexedDB di HP).
- Setiap commit diakhiri baris `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Periode/bulan tanpa entri → kedua PDF tetap jadi (satu halaman kosong), Amount Forward/Total to Date = saldo awal, TOTAL kantor "00:00". Tes di Task 5 dan Task 6.
2. Entri lama dengan stage yang sudah dihapus/diubah di Sheet → entri tetap bisa dihitung, diedit, dan dicetak dengan kode stage yang tersimpan. Tes di Task 3.
3. File backup rusak, bukan milik aplikasi ini, atau versinya beda → restore ditolak dengan pesan, data di HP tidak berubah. Tes di Task 8.
4. Jam berangkat/tiba melewati tengah malam (night flight 23:30 → 00:30) → durasi 60 menit, bukan negatif. Tes di Task 2.
5. Sync gagal (offline, token salah, server error) → pesan error tampil, data utuh, `lastSyncAt` tidak berubah. Tes di Task 8 (client) dan cek manual di Task 12.

---

### Task 1: Kerangka proyek, server lokal, harness tes

**Files:**
- Create: `.gitignore`, `tools/serve.ps1`, `.claude/launch.json`, `tests/harness.js`, `tests/index.html`, `tests/smoke.test.js`, `app/vendor/jspdf.umd.min.js`

**Interfaces:**
- Produces: `tests/harness.js` mengekspor `test(name: string, fn: () => void|Promise<void>)`, `eq(actual, expected, msg?)` (deep equal via `JSON.stringify` dengan key terurut), `ok(cond, msg?)`, `throws(fn, msgSubstring)`, `rejects(promiseFn, msgSubstring): Promise<void>`, `run(): Promise<void>` yang menulis hasil ke halaman dan ke `window.__testResults = {passed, failed, failures: [{name, message}]}`.
- `tests/index.html` memuat `../app/vendor/jspdf.umd.min.js` (global `window.jspdf.jsPDF`) lalu meng-import setiap file `*.test.js` yang terdaftar, lalu `run()`. Task berikutnya menambah baris import-nya sendiri.

- [ ] **Step 1:** `git init`, buat `.gitignore` berisi `node_modules/`, `.DS_Store`, `Thumbs.db`.
- [ ] **Step 2:** Tulis `tools/serve.ps1` dengan param `-Port` (default 8080) dan `-Root` (default folder induk skrip): menyajikan file statis dari root repo; path direktori → `index.html`; MIME: `.html text/html`, `.js text/javascript`, `.css text/css`, `.json application/json`, `.webmanifest application/manifest+json`, `.svg image/svg+xml`, `.png image/png`; tolak path di luar root (`..`); 404 untuk file tidak ada; header `Cache-Control: no-store`.
- [ ] **Step 3:** Buat `.claude/launch.json`:

```json
{"version":"0.0.1","configurations":[{"name":"logbook","runtimeExecutable":"powershell","runtimeArgs":["-NoProfile","-ExecutionPolicy","Bypass","-File","tools/serve.ps1","-Port","8080"],"port":8080}]}
```

- [ ] **Step 4:** Unduh jsPDF 2.5.1 dari `https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js` ke `app/vendor/jspdf.umd.min.js` (`Invoke-WebRequest`).
- [ ] **Step 5:** Tulis harness, `tests/index.html`, dan `tests/smoke.test.js`:

```js
test('harness works', () => { eq({b:1,a:[1,2]}, {a:[1,2],b:1}); ok(true); });
test('jsPDF loaded', () => { ok(typeof window.jspdf.jsPDF === 'function'); });
```

- [ ] **Step 6:** `preview_start` name `logbook`, buka `http://localhost:8080/tests/`, baca `window.__testResults`. Expected: `{passed: 2, failed: 0}`.
- [ ] **Step 7:** Commit `chore: project skeleton, dev server, browser test harness`.

### Task 2: Format dan parsing waktu

**Files:**
- Create: `app/js/time.js`, `tests/time.test.js`

**Interfaces:**
- Produces: `parseDuration(input: string): number|null`, `parseStageTime(text: string): number`, `formatHHMM(min: number): string`, `formatHM(min: number): string`, `toTenths(min: number): number`, `formatTenths(t: number): string`, `durationFromTimes(dep: string, arr: string): number|null`.

- [ ] **Step 1: Tes gagal**

```js
test('parseDuration', () => {
  eq(parseDuration('1:30'), 90); eq(parseDuration('01:15'), 75);
  eq(parseDuration('1.5'), 90); eq(parseDuration('1,5'), 90);
  eq(parseDuration('0.6'), 36); eq(parseDuration('2'), 120);
  eq(parseDuration(''), null); eq(parseDuration('abc'), null); eq(parseDuration('1:75'), null);
});
test('parseStageTime (HH.MM teks dari Sheet)', () => {
  eq(parseStageTime('01.30'), 90); eq(parseStageTime('06.00'), 360);
  eq(parseStageTime('00.30'), 30); eq(parseStageTime('01.15'), 75); eq(parseStageTime(''), 0);
});
test('format', () => {
  eq(formatHHMM(75), '01:15'); eq(formatHHMM(525), '08:45'); eq(formatHHMM(0), '00:00');
  eq(formatHM(1290), '21:30'); eq(formatHM(65), '1:05');
  eq(toTenths(65), 11); eq(toTenths(36), 6); eq(toTenths(60), 10); eq(toTenths(3), 1); eq(toTenths(2), 0);
  eq(formatTenths(11), '1.1'); eq(formatTenths(2695), '269.5'); eq(formatTenths(0), '0.0');
});
test('durationFromTimes, termasuk lewat tengah malam', () => {
  eq(durationFromTimes('08:00', '09:15'), 75);
  eq(durationFromTimes('23:30', '00:30'), 60);
  eq(durationFromTimes('', '09:00'), null);
});
```

- [ ] **Step 2:** Daftarkan di `tests/index.html`, jalankan, Expected: FAIL (modul belum ada).
- [ ] **Step 3:** Implementasi di `app/js/time.js`. `parseDuration`: ada `:` → jam:menit (menit 0–59); selain itu angka desimal (koma = titik) × 60, dibulatkan ke menit terdekat. `parseStageTime`: `"HH.MM"` → jam*60+menit.
- [ ] **Step 4:** Jalankan tes, Expected: semua PASS.
- [ ] **Step 5:** Commit `feat: duration parsing and formatting`.

### Task 3: Stage, kolom, dan aturan entri

**Files:**
- Create: `app/js/stages.js`, `app/js/columns.js`, `app/js/entry.js`, `app/data/stages-snapshot.json`, `tests/fixtures.js`, `tests/stages.test.js`, `tests/entry.test.js`

**Interfaces:**
- Consumes: `parseStageTime` (Task 2).
- Produces:
  - `stages.js`: `normalizeStageRows(values: string[][]): Stage[]` dengan `Stage = {code, kind: 'flight'|'sim', durationMin, name, equipment, typeTraining}` (baris header dilewati, baris tanpa kode dilewati, Category `"Simulator"` → `'sim'`); `stagePrefix(code): string`; `stageFlags(code): {night, nav, instrument}`; `findStage(stages, code): Stage|undefined`.
  - `columns.js`: `COUNT_KEYS = ['toDay','toNight','ldgDay','ldgNight','instrAppr']`, `TIME_KEYS = ['se','me','pic','copilot','dual','instructor','xc','night','actual','hood','synthetic','totalDuration']`, `COLUMN_KEYS = [...COUNT_KEYS, ...TIME_KEYS]`, `COLUMN_LABELS` (label UI per key), `zeroColumns(): Columns`.
  - `entry.js`: `newEntry(overrides?): Entry`, `applyStage(entry, stage|undefined): Entry`, `computeColumns(entry): Columns`, `validateEntry(entry): string[]`.
  - `tests/fixtures.js`: `mk(overrides): Entry` = `{...newEntry(), aircraftType:'PA28-181', reg:'PK-ARB', ...overrides}`. Dipakai semua file tes berikutnya.
  - `Entry = {id, date:'YYYY-MM-DD', stage, kind:'flight'|'sim', role:'instructor'|'student'|'pic'|'copilot', aircraftType, engine:'SE'|'ME', reg, device, instructionType, from, to, depTime, arrTime, durationMin, milesFlown, flightNo, toDay, toNight, ldgDay, ldgNight, instrAppr, hoodMin, actualMin, xcMin, nightMin, student, remarks, officeRemark, createdAt, updatedAt}`. Default `newEntry`: tanggal hari ini (lokal), `kind 'flight'`, `role 'instructor'`, `engine 'SE'`, `from/to 'WIRR'`, hitungan TO/LDG/appr `null`, menit 0, string kosong (termasuk `createdAt`/`updatedAt`, diisi oleh `putEntry`), `id` dari `crypto.randomUUID()`.

- [ ] **Step 1:** Ambil isi Stage Database (spreadsheet `1tPNDBqa-T9_46yb14p0wvGAk7mR4IXA9hKGLleSW9dY`, `Sheet1!A:F`) dengan Google Sheets connector `get_values`, simpan sebagai `app/data/stages-snapshot.json` berbentuk `{"values": [[...header], [...], ...]}`.
- [ ] **Step 2: Tes gagal**

```js
// stages.test.js
test('normalize', () => {
  const s = normalizeStageRows([['Stage','Category','Time (Hrs)','Stage Name','Equipment','Type Training'],
    ['RC3','Simulator','01.00','RADIO INSTRUMENT EXERCISE','FTD Airplane Single Engine Land','Dual Simulator'],
    ['', '', '', '', '', ''],
    ['B5','Flight','01.15','VISUAL AREA EXERCISE','Airplane Single Engine Land','Dual Flight']]);
  eq(s.length, 2); eq(s[0].kind, 'sim'); eq(s[1].durationMin, 75); eq(s[1].code, 'B5');
});
test('prefix dan flags', () => {
  eq(stagePrefix('CC27'), 'CC'); eq(stagePrefix('PR-1'), 'PR');
  eq(stageFlags('EC3'), {night:true, nav:false, instrument:false});
  eq(stageFlags('FC2'), {night:false, nav:true, instrument:false});
  eq(stageFlags('FIC3'), {night:false, nav:false, instrument:false});
  eq(stageFlags('RI4'), {night:false, nav:false, instrument:true});
  eq(stageFlags('CE1'), {night:false, nav:false, instrument:false});
});
test('snapshot memuat stage yang sudah dikoreksi', async () => {
  const {values} = await (await fetch('../app/data/stages-snapshot.json')).json();
  const s = normalizeStageRows(values);
  eq(findStage(s, 'BC12').typeTraining, 'Solo Flight');
  eq(findStage(s, 'RC5').equipment, 'FTD Airplane Single Engine Land');
});
```

```js
// entry.test.js
const base = mk;
test('terbang sebagai instructor: Instructor + PIC + SE + Total Duration', () => {
  const c = computeColumns(base({kind:'flight', role:'instructor', durationMin:60, hoodMin:36, toDay:1, ldgDay:1}));
  eq([c.se, c.pic, c.instructor, c.totalDuration, c.hood, c.synthetic, c.dual, c.me, c.toDay, c.ldgDay],
     [60, 60, 60, 60, 36, 0, 0, 0, 1, 1]);
});
test('sim sebagai instructor: SE + Instructor + Synthetic, tanpa PIC/Total Duration', () => {
  const c = computeColumns(base({kind:'sim', role:'instructor', durationMin:60, hoodMin:48, device:'RB ARCHER'}));
  eq([c.se, c.instructor, c.synthetic, c.pic, c.totalDuration, c.hood], [60, 60, 60, 0, 0, 48]);
});
test('sim sebagai student → Dual Received', () => {
  const c = computeColumns(base({kind:'sim', role:'student', durationMin:60}));
  eq([c.dual, c.instructor, c.synthetic], [60, 0, 60]);
});
test('ME, PIC, Co-Pilot', () => {
  eq(computeColumns(base({engine:'ME', durationMin:90})).me, 90);
  eq(computeColumns(base({role:'pic', durationMin:30})).pic, 30);
  eq(computeColumns(base({role:'copilot', durationMin:30})).copilot, 30);
});
test('applyStage mengisi kind, durasi, XC/Night; tidak menyentuh TO/LDG/remarks/hood', () => {
  const e = applyStage(base({remarks:'x', hoodMin:5}), {code:'FC1', kind:'flight', durationMin:360});
  eq([e.stage, e.durationMin, e.xcMin, e.nightMin, e.toDay, e.remarks, e.hoodMin], ['FC1', 360, 360, 0, null, 'x', 5]);
  eq(applyStage(base({}), {code:'E2', kind:'flight', durationMin:60}).nightMin, 60);
  eq(applyStage(base({role:'pic'}), {code:'IC5', kind:'sim', durationMin:60}).role, 'instructor');
});
test('stage tidak dikenal: entri tetap dihitung dan applyStage(undefined) tidak mengubah apa-apa', () => {
  const e = base({stage:'ZZ9', durationMin:60});
  eq(computeColumns(e).se, 60);
  eq(applyStage(e, undefined), e);
});
test('validasi', () => {
  eq(validateEntry(base({durationMin:60})), []);
  eq(validateEntry(base({durationMin:0})), ['Durasi harus lebih dari 0']);
  eq(validateEntry(base({durationMin:60, reg:''})), ['Reg. pesawat wajib diisi']);
  eq(validateEntry(base({kind:'sim', durationMin:60, device:''})), ['Device simulator wajib diisi']);
  eq(validateEntry(base({durationMin:60, hoodMin:40, actualMin:30})), ['Hood + Actual melebihi durasi']);
  eq(validateEntry(base({durationMin:60, depTime:'08:00'})), ['Jam berangkat dan tiba harus diisi keduanya atau dikosongkan']);
  eq(validateEntry(base({kind:'sim', role:'pic', durationMin:60, device:'X'})), ['Peran PIC/Co-Pilot tidak berlaku untuk simulator']);
});
```

Pesan validasi lain (urutan pengecekan sama dengan daftar ini): `'Tanggal wajib diisi'`, `'Durasi harus lebih dari 0'`, `'Tipe pesawat wajib diisi'`, `'Reg. pesawat wajib diisi'` (terbang), `'Device simulator wajib diisi'` (sim), `'Peran PIC/Co-Pilot tidak berlaku untuk simulator'`, `'Hood + Actual melebihi durasi'`, `'Cross-country melebihi durasi'`, `'Night melebihi durasi'`, `'Jam berangkat dan tiba harus diisi keduanya atau dikosongkan'`.

- [ ] **Step 3:** Jalankan, Expected: FAIL.
- [ ] **Step 4:** Implementasi tiga modul. `computeColumns` mengubah hitungan `null` jadi 0. `applyStage` mengembalikan objek baru.
- [ ] **Step 5:** Jalankan, Expected: PASS.
- [ ] **Step 6:** Commit `feat: stage data and logbook column rules`.

### Task 4: Total dan saldo awal

**Files:**
- Create: `app/js/totals.js`, `tests/totals.test.js`

**Interfaces:**
- Consumes: `computeColumns`, `COLUMN_KEYS`, `TIME_KEYS`, `zeroColumns`, `toTenths`.
- Produces: `rowValues(entry, mode: 'hhmm'|'decimal'): Columns` (kolom waktu dalam menit untuk `hhmm`, dalam sepersepuluh jam untuk `decimal`; hitungan apa adanya); `sumColumns(list: Columns[]): Columns`; `openingValues(opening: {asOf, values}, mode): Columns` (nilai saldo awal disimpan dalam menit/hitungan); `summarize(entries, opening, yearMonth: 'YYYY-MM'): {total: Columns, month: Columns}` (menit, `total` termasuk saldo awal).

- [ ] **Step 1: Tes gagal**

```js
test('pembulatan desimal per baris, total = jumlah baris', () => {
  const e = (m) => mk({durationMin:m});
  const rows = [e(65), e(65), e(65)].map(x => rowValues(x, 'decimal'));
  eq(rows[0].se, 11); eq(sumColumns(rows).se, 33);
  eq(sumColumns([e(65), e(65), e(65)].map(x => rowValues(x, 'hhmm'))).se, 195);
});
test('saldo awal dalam menit dikonversi persis ke desimal', () => {
  eq(openingValues({asOf:'2024-10-01', values:{se:30024, toDay:621}}, 'decimal').se, 5004);
  eq(openingValues({asOf:'2024-10-01', values:{se:30024, toDay:621}}, 'decimal').toDay, 621);
});
test('summarize: total termasuk saldo awal, month hanya bulan itu', () => {
  const e1 = mk({date:'2026-11-02', durationMin:60});
  const e2 = {...e1, id:'b', date:'2026-10-30'};
  const s = summarize([e1, e2], {asOf:'', values:{totalDuration:600}}, '2026-11');
  eq(s.total.totalDuration, 720); eq(s.month.totalDuration, 60);
});
```

- [ ] **Step 2:** Jalankan, Expected: FAIL. **Step 3:** Implementasi. **Step 4:** Jalankan, Expected: PASS.
- [ ] **Step 5:** Commit `feat: totals, rounding and opening balance`.

### Task 5: Model laporan (Logbook Pribadi dan Instructor Log)

**Files:**
- Create: `app/js/report-personal.js`, `app/js/report-office.js`, `tests/reports.test.js`

**Interfaces:**
- Consumes: `rowValues`, `sumColumns`, `openingValues`, `formatHHMM`, `formatTenths`.
- Produces:
  - `sortEntries(entries): Entry[]` (tanggal, lalu `depTime`, lalu `createdAt`).
  - `buildPersonalPages(entries, opening, period: {from?: string, to?: string}, mode, rowsPerPage = 16): PersonalPage[]`, `PersonalPage = {rows: [{entry, values: Columns}], pageTotal, amountForward, totalToDate}`. Amount Forward halaman 1 = `openingValues` + jumlah `rowValues` semua entri dengan tanggal < `period.from`. Periode kosong → satu halaman dengan `rows: []`.
  - `splitCell(value: number, mode, {blankZero}): [string, string]` — `hhmm` 75 → `['1','15']`; `decimal` 11 → `['1','1']`; 0 dengan `blankZero:true` → `['','']`, tanpa itu → `['0','0']` / `['0','00']`.
  - `buildOfficeReport(entries, yearMonth: 'YYYY-MM', rowsPerPage = 30): {monthName, year, pages: OfficeRow[][], totalFlight, totalSim}`, `OfficeRow = {date:'05', acReg, student, route:'WIRR-WIRR', stage, ldg:'6x'|'', flight:'01:15'|'', sim:'01:00'|'', remark}`. Hanya `role === 'instructor'`. `acReg` = `reg` untuk terbang, `device` untuk sim. `ldg` = `ldgDay + ldgNight`, kosong bila keduanya null. `monthName` bulan Inggris huruf besar (`'FEBRUARY'`).

- [ ] **Step 1: Tes gagal**

```js
test('golden: halaman buku Oktober 2024 yang sudah divalidasi', () => {
  const flights = [60,60,60,60,60,66].map((m,i) => mk({date:`2024-10-0${i+1}`, durationMin:m, toDay:1, ldgDay:1}));
  const sims = Array.from({length:10}, (_, i) => mk({date:'2024-10-20', kind:'sim', reg:'', device:'RB ARCHER', durationMin:60, toDay:1, ldgDay:1, createdAt:String(i)}));
  const opening = {asOf:'2024-10-01', values:{se:30024, pic:16170, instructor:8376, synthetic:7680, totalDuration:24504, toDay:621, ldgDay:621}};
  const [p] = buildPersonalPages([...flights, ...sims], opening, {}, 'decimal');
  eq([p.pageTotal.se, p.pageTotal.pic, p.pageTotal.instructor, p.pageTotal.synthetic, p.pageTotal.totalDuration, p.pageTotal.toDay],
     [161, 61, 161, 100, 61, 16]);
  eq([p.totalToDate.se, p.totalToDate.pic, p.totalToDate.instructor, p.totalToDate.synthetic, p.totalToDate.totalDuration, p.totalToDate.toDay],
     [5165, 2756, 1557, 1380, 4145, 637]);
});
test('paging 16 baris dan Amount Forward berlanjut', () => {
  const es = Array.from({length:17}, (_, i) => mk({date:'2024-11-01', durationMin:60, createdAt:String(i).padStart(2,'0')}));
  const pages = buildPersonalPages(es, {asOf:'', values:{}}, {}, 'hhmm');
  eq(pages.length, 2); eq(pages[1].rows.length, 1);
  eq(pages[1].amountForward.se, 960); eq(pages[1].totalToDate.se, 1020);
});
test('periode bulan: Amount Forward memuat entri sebelum periode; periode kosong tetap satu halaman', () => {
  const es = [mk({date:'2024-10-31', durationMin:60}), mk({id:'z', date:'2024-11-02', durationMin:30})];
  const [p] = buildPersonalPages(es, {asOf:'', values:{se:600}}, {from:'2024-11-01', to:'2024-11-30'}, 'hhmm');
  eq([p.rows.length, p.amountForward.se, p.totalToDate.se], [1, 660, 690]);
  const empty = buildPersonalPages(es, {asOf:'', values:{se:600}}, {from:'2025-01-01', to:'2025-01-31'}, 'hhmm');
  eq([empty.length, empty[0].rows.length, empty[0].totalToDate.se], [1, 0, 690]);
});
test('splitCell', () => {
  eq(splitCell(75, 'hhmm', {}), ['1','15']); eq(splitCell(11, 'decimal', {}), ['1','1']);
  eq(splitCell(0, 'decimal', {blankZero:true}), ['','']); eq(splitCell(0, 'hhmm', {}), ['0','00']);
});
test('office: hanya instructor, format HH:MM, LDG "nx", reg/device', () => {
  const es = [
    mk({date:'2024-02-05', stage:'B5', durationMin:75, ldgDay:6, student:'TAR. CONTOH'}),
    mk({date:'2024-02-06', stage:'CC27', durationMin:70, ldgDay:1}),
    mk({date:'2024-02-07', stage:'B10', durationMin:60, ldgDay:1, ldgNight:1}),
    mk({date:'2024-02-01', stage:'R1', kind:'sim', reg:'', device:'RB ARCHER', durationMin:60}),
    mk({date:'2024-02-02', stage:'R1', kind:'sim', reg:'', device:'RB ARCHER', durationMin:60}),
    mk({date:'2024-02-03', role:'student', durationMin:60}),
    mk({date:'2024-03-01', durationMin:60}),
  ];
  const r = buildOfficeReport(es, '2024-02');
  eq([r.monthName, r.year, r.totalFlight, r.totalSim, r.pages[0].length], ['FEBRUARY', '2024', '03:25', '02:00', 5]);
  eq(r.pages[0][0], {date:'01', acReg:'RB ARCHER', student:'', route:'WIRR-WIRR', stage:'R1', ldg:'', flight:'', sim:'01:00', remark:''});
  eq([r.pages[0][2].acReg, r.pages[0][2].ldg, r.pages[0][2].flight, r.pages[0][4].ldg], ['PK-ARB', '6x', '01:15', '2x']);
});
test('office: 31 entri → 2 halaman; bulan kosong → [[]] dan 00:00', () => {
  const es = Array.from({length:31}, (_, i) => mk({date:'2024-02-10', durationMin:60, createdAt:String(i).padStart(2,'0')}));
  eq(buildOfficeReport(es, '2024-02').pages.map(p => p.length), [30, 1]);
  const r = buildOfficeReport([], '2024-02');
  eq([r.pages, r.totalFlight, r.totalSim], [[[]], '00:00', '00:00']);
});
```

Catatan golden test: `totalDuration` saldo awal 24504 menit = 408.4 jam, `instructor` 8376 = 139.6, `pic` 16170 = 269.5, `se` 30024 = 500.4, `synthetic` 7680 = 128.0; hasil cocok dengan Total to Date di buku (516.5 / 275.6 / 155.7 / 138.0 / 414.5, TO 637).

- [ ] **Step 2:** Jalankan, Expected: FAIL. **Step 3:** Implementasi. **Step 4:** Jalankan, Expected: PASS.
- [ ] **Step 5:** Commit `feat: personal logbook pages and instructor log report models`.

### Task 6: Render PDF

**Files:**
- Create: `app/js/pdf-office.js`, `app/js/pdf-personal.js`, `tests/pdf.test.js`

**Interfaces:**
- Consumes: `buildOfficeReport`, `buildPersonalPages`, `splitCell`, `COLUMN_LABELS`.
- Produces: `renderOfficePdf(report, {name: string, logos?: {left?: string, right?: string}}, JsPDF): jsPDF` (A4 portrait); `renderPersonalPdf(pages, {mode}, JsPDF): jsPDF` (A4 landscape, satu halaman PDF per `PersonalPage`). `JsPDF` = konstruktor `window.jspdf.jsPDF`. Logo berupa data URL PNG/JPEG; bila tidak ada, ruang logo dikosongkan.

Isi wajib (teks persis):
- Kantor: `INDONESIA AVIATION POLYTECHNIC`, `PILOT TRAINING DIVISION`, `P.O. Box 509 Tangerang 15001`, `Telp. (021) 598-92125, e-mail: penerbang@ppicurug.ac.id`, `INSTRUCTOR LOG`, `NAME`, `MONTH`, `YEARS`, header tabel `Date`, `A/C REG`, `STUDENT/ 2ND PILOT`, `ROUTE`, `STAGE`, `LDG`, `TIME`, `FLIGHT`, `SIM`, `REMARK`; baris `TOTAL` hanya di halaman terakhir; blok `FLIGHT TIME CURRENT RECORD` (DATE ___ TO ___ ×5, `TOTAL TIME`, `FLIGHT`, `SIMULATOR`, `TOTAL THIS MONTH`, dicetak kosong); legenda `NF : Night Flight`, `XC : Nav X-Country`, `IF : Instrument Flight`, `VF : Visual Flight`, `CF : Check Flight`, `PX : Prog Check`, `PC : Proff Check`, `FF : Ferry Flight`, `SA : SE Airplane`, `MA : ME Airplane`, `SH : SE Helicopter`, `MH : ME Helicopter`; kotak `CHIEF FOO` dan `CHIEF FLIGHT INSTRUCTOR`; kaki `Form No. 141D-01-010 (Jan 2020)`. Kotak kosong untuk baris yang tidak terisi sampai 30 baris.
- Pribadi: semua kolom spec §9.2 dalam urutan buku; sel jam dibelah dua (`splitCell`, `blankZero:true` untuk baris, `false` untuk tiga baris total); baris `Page Total`, `Amount Forward`, `Total to Date`; `I certify that the statements made by me on this form are true.` dan `Pilot's Signature ____________`; 16 baris per halaman (kosong bila kurang).

- [ ] **Step 1: Tes gagal**

```js
const J = () => window.jspdf.jsPDF;
test('office pdf: halaman, teks, TOTAL sekali', () => {
  const es = Array.from({length:31}, (_, i) => mk({date:'2024-02-10', durationMin:60, reg:'PK-AEC', createdAt:String(i).padStart(2,'0')}));
  const doc = renderOfficePdf(buildOfficeReport(es, '2024-02'), {name:'ST'}, J());
  const out = doc.output();
  eq(doc.getNumberOfPages(), 2);
  for (const t of ['INSTRUCTOR LOG', 'PK-AEC', '31:00', 'FEBRUARY', 'CHIEF FLIGHT INSTRUCTOR', 'Form No. 141D-01-010 (Jan 2020)']) ok(out.includes(t), t);
  eq(out.split('(TOTAL)').length - 1, 1);
});
test('office pdf bulan kosong tetap 1 halaman', () => {
  eq(renderOfficePdf(buildOfficeReport([], '2024-02'), {name:'ST'}, J()).getNumberOfPages(), 1);
});
test('personal pdf', () => {
  const es = Array.from({length:17}, (_, i) => mk({date:'2024-11-01', durationMin:60, createdAt:String(i).padStart(2,'0')}));
  const doc = renderPersonalPdf(buildPersonalPages(es, {asOf:'', values:{}}, {}, 'decimal'), {mode:'decimal'}, J());
  const out = doc.output();
  eq(doc.getNumberOfPages(), 2);
  for (const t of ['Page Total', 'Amount Forward', 'Total to Date', 'I certify that the statements made by me on this form are true.', 'PK-ARB']) ok(out.includes(t), t);
});
```

- [ ] **Step 2:** Jalankan, Expected: FAIL. **Step 3:** Implementasi (font Helvetica, garis dengan `doc.line`/`doc.rect`, ukuran huruf 6–8 pt untuk pribadi). **Step 4:** Jalankan, Expected: PASS.
- [ ] **Step 5:** Cek visual: buat halaman sementara di browser yang membuka kedua PDF contoh (`doc.output('bloburl')`), screenshot, bandingkan dengan foto formulir di spec (kolom terbaca, tidak terpotong, total di tempat yang benar). Hapus halaman sementaranya.
- [ ] **Step 6:** Commit `feat: render office and personal PDFs`.

### Task 7: Penyimpanan (IndexedDB) dan pengaturan

**Files:**
- Create: `app/js/db.js`, `app/js/settings.js`, `tests/db.test.js`

**Interfaces:**
- Produces:
  - `openDb(name = 'logbook'): Promise<IDBDatabase>` (store `entries` keyPath `id` + index `date`; store `kv`).
  - `listEntries(db): Promise<Entry[]>`, `putEntry(db, entry): Promise<void>` (set `updatedAt`, set `createdAt` bila kosong), `deleteEntry(db, id)`, `replaceAllEntries(db, entries)` (satu transaksi), `getKv(db, key)`, `setKv(db, key, value)`.
  - `DEFAULT_SETTINGS = {instructorName:'', personalTimeFormat:'decimal', opening:{asOf:'', values:{}}, aircraftTypes:[{type:'PA28-181', engine:'SE'}, {type:'PA28-161', engine:'SE'}], syncUrl:'', syncToken:'', lastSyncAt:null, logos:{left:null, right:null}}`; `loadSettings(db): Promise<Settings>` (gabung dengan default); `saveSettings(db, settings)`.
  - Kunci kv: `'settings'`, `'stages'` (array `values` mentah dari Sheet).

- [ ] **Step 1: Tes gagal** (helper lokal `freshDb()` = hapus `'logbook-test'` dengan `indexedDB.deleteDatabase`, lalu `openDb('logbook-test')`)

```js
test('CRUD entri dan replaceAll', async () => {
  const db = await freshDb();
  await putEntry(db, mk({id:'a', date:'2024-11-02'})); await putEntry(db, mk({id:'b', date:'2024-11-01'}));
  eq((await listEntries(db)).map(e => e.id).sort(), ['a','b']);
  await deleteEntry(db, 'a'); eq((await listEntries(db)).length, 1);
  await replaceAllEntries(db, [mk({id:'c'})]); eq((await listEntries(db)).map(e => e.id), ['c']);
});
test('settings default dan simpan', async () => {
  const db = await freshDb();
  eq((await loadSettings(db)).personalTimeFormat, 'decimal');
  await saveSettings(db, {...DEFAULT_SETTINGS, instructorName:'ST'});
  eq((await loadSettings(db)).instructorName, 'ST');
});
```

- [ ] **Step 2:** FAIL. **Step 3:** Implementasi. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: IndexedDB storage and settings`.

### Task 8: Backup, CSV, dan client Synchronize

**Files:**
- Create: `app/js/backup.js`, `app/js/sync.js`, `tests/sync.test.js`

**Interfaces:**
- Consumes: `formatHHMM`, `computeColumns`.
- Produces:
  - `serializeBackup(entries, settings, now = new Date()): string` → JSON `{app:'logbook-pilot', version:1, exportedAt, entries, settings}`; `settings` tanpa `syncUrl`, `syncToken`, `lastSyncAt`.
  - `parseBackup(text): {entries, settings}`; melempar `Error('Backup tidak valid')` bila bukan JSON / `app` beda / `entries` bukan array; `Error('Versi backup tidak didukung')` bila `version !== 1`.
  - `entriesToCsv(entries): string`, header persis: `Date,Stage,Kind,Role,Aircraft Type,Engine,Reg,Device,Type of Instruction,From,To,Dep Time,Arr Time,Duration,TO Day,TO Night,LDG Day,LDG Night,Instr Appr,SE,ME,PIC,Co-Pilot,Dual Received,Instructor,Cross-Country,Night,Actual Instrument,Hood,Synthetic,Total Duration,Student,Remarks,Office Remark`; waktu dalam `HH:MM`; field dengan koma/kutip/baris baru dikutip.
  - `createSyncClient({url, token, fetchImpl = fetch})` → `{fetchStages(): Promise<string[][]>, pushBackup(backupText, csv): Promise<{savedAt: string}>, fetchLatestBackup(): Promise<string>}`. Protokol: `GET {url}?action=stages&token=…` → `{ok:true, values}`; `GET {url}?action=backup&token=…` → `{ok:true, backup}`; `POST {url}` body `JSON.stringify({token, action:'sync', backup, csv})` **tanpa header** (hindari preflight CORS) → `{ok:true, savedAt}`. `{ok:false, error}` → `throw new Error(error)`. Fetch gagal → `throw new Error('Tidak bisa terhubung ke server sync')`.

- [ ] **Step 1: Tes gagal**

```js
test('backup round-trip tanpa token', () => {
  const t = serializeBackup([mk({id:'a'})], {...DEFAULT_SETTINGS, syncToken:'s3cret', syncUrl:'u'});
  ok(!t.includes('s3cret'));
  eq(parseBackup(t).entries[0].id, 'a');
});
test('backup rusak / versi lain ditolak', () => {
  throws(() => parseBackup('{oops'), 'Backup tidak valid');
  throws(() => parseBackup(JSON.stringify({app:'lain', version:1, entries:[]})), 'Backup tidak valid');
  throws(() => parseBackup(JSON.stringify({app:'logbook-pilot', version:2, entries:[]})), 'Versi backup tidak didukung');
});
test('csv', () => {
  const csv = entriesToCsv([mk({date:'2024-02-05', durationMin:75, remarks:'a, "b"'})]);
  const [head, row] = csv.trim().split('\n');
  ok(head.startsWith('Date,Stage,Kind,Role,'));
  ok(row.startsWith('2024-02-05,')); ok(row.includes(',01:15,')); ok(row.includes('"a, ""b"""'));
});
test('sync client: sukses, error server, offline', async () => {
  const ok200 = (body) => async () => ({json: async () => body});
  eq(await createSyncClient({url:'u', token:'t', fetchImpl: ok200({ok:true, values:[['Stage']]})}).fetchStages(), [['Stage']]);
  await rejects(() => createSyncClient({url:'u', token:'t', fetchImpl: ok200({ok:false, error:'Token salah'})}).pushBackup('{}', ''), 'Token salah');
  await rejects(() => createSyncClient({url:'u', token:'t', fetchImpl: async () => { throw new TypeError('x'); }}).pushBackup('{}', ''), 'Tidak bisa terhubung ke server sync');
});
```

- [ ] **Step 2:** FAIL. **Step 3:** Implementasi. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: backup, CSV export and sync client`.

### Task 9: Google Apps Script

**Files:**
- Create: `apps-script/Code.gs`, `docs/SETUP.md` (bagian "1. Server Synchronize")

**Interfaces:**
- Consumes: protokol Task 8.
- Produces: Web App dengan `doGet(e)` (`action=stages` | `action=backup`) dan `doPost(e)` (`action=sync`). Konstanta `STAGE_SHEET_ID = '1tPNDBqa-T9_46yb14p0wvGAk7mR4IXA9hKGLleSW9dY'`, `STAGE_RANGE = 'Sheet1!A:F'`, `FOLDER_NAME = 'Logbook Pilot'`. Token dari Script Properties `TOKEN`; token salah → `{ok:false, error:'Token salah'}`. Sync menulis/menimpa `logbook-backup.json` dan `logbook.csv` di folder, plus `backups/logbook-backup-YYYY-MM.json` (bulan saat sync, ditimpa dalam bulan yang sama). Folder dibuat bila belum ada. Semua respons `ContentService` JSON.

- [ ] **Step 1:** Tulis `Code.gs`.
- [ ] **Step 2:** Tulis `docs/SETUP.md` bagian 1 dalam bahasa Indonesia sederhana: buka script.google.com → New project → tempel `Code.gs` → Project Settings → Script Properties `TOKEN` = string acak panjang → Deploy → New deployment → Web app, Execute as: Me, Who has access: Anyone → izinkan akses → salin URL `/exec`.
- [ ] **Step 3:** Verifikasi bersama pengguna setelah deploy: buka `<url>?action=stages&token=<token>` di browser pane → Expected: JSON `{"ok":true,"values":[["Stage",...`; dengan token salah → `{"ok":false,"error":"Token salah"}`.
- [ ] **Step 4:** Commit `feat: Apps Script sync server and setup guide`.

### Task 10: Kerangka UI dan Beranda

**Files:**
- Create: `app/index.html`, `app/css/app.css`, `app/js/app.js`, `app/js/ui/home.js`, `app/js/ui/dom.js`

**Interfaces:**
- Consumes: `openDb`, `listEntries`, `loadSettings`, `getKv`, `summarize`, `formatHM`, `normalizeStageRows`, `stages-snapshot.json`.
- Produces: `app.js` menyimpan state `{db, settings, entries, stages}` dan router hash: `#/` (beranda), `#/add`, `#/edit/<id>`, `#/recap`, `#/settings`. Setiap view: `render(root: HTMLElement, state, actions)`. `actions`: `refresh()`, `navigate(hash)`, `sync()` (diisi Task 13). `dom.js`: helper `h(tag, attrs, ...children)`. Stage: kv `'stages'` bila ada, kalau tidak dari snapshot.

- [ ] **Step 1:** Bangun `index.html` (viewport mobile, `apple-mobile-web-app-capable`, `theme-color`), CSS dengan token warna `:root` + mode gelap, layout satu kolom lebar maks 480px, tab bar bawah (Beranda, Rekap, Pengaturan), tombol "+" mengambang.
- [ ] **Step 2:** Beranda sesuai sketsa spec §8: kartu "Total Jam Terbang" (`formatHM(summary.total.totalDuration)`), "<Bulan Tahun> +H:MM", chip PIC / Instructor / Dual / Sim / Night / XC / Hood / Actual untuk bulan ini; daftar entri dikelompokkan per tanggal (terbaru di atas), baris: stage, reg atau "SIM · device", rute, durasi `H:MM`; ketuk baris → `#/edit/<id>`; tombol Synchronize di header.
- [ ] **Step 3:** Verifikasi di browser pane (`resize_window` preset mobile) di `http://localhost:8080/app/`: state kosong tampil rapi tanpa error console; tambahkan 3 entri lewat console (`putEntry`) lalu reload → kartu total dan daftar per tanggal benar.
- [ ] **Step 4:** Commit `feat: app shell and home screen`.

### Task 11: Form tambah/ubah penerbangan

**Files:**
- Create: `app/js/ui/entry-form.js`

**Interfaces:**
- Consumes: `newEntry`, `applyStage`, `validateEntry`, `findStage`, `stageFlags`, `parseDuration`, `durationFromTimes`, `putEntry`, `deleteEntry`, `formatHM`, `formatTenths`, `toTenths`.

Perilaku:
- Urutan: pemilih stage (input cari, cocok di awal kode atau di nama; hasil maks 30) → setelah dipilih, tampil nama stage dan kategori.
- Tanggal; segmen Terbang/Simulator (dari stage, bisa diubah); peran: Instructor | Student | PIC | Co-Pilot (PIC/Co-Pilot disembunyikan untuk sim).
- Tipe pesawat (select dari `settings.aircraftTypes`, mengisi `engine`); Reg (terbang, `datalist` dari riwayat); Device dan Type of Instruction (sim, `datalist` dari riwayat, tanpa nilai awal).
- From/To (default WIRR); jam berangkat/tiba opsional → bila keduanya terisi, durasi dihitung otomatis.
- Durasi (teks, `parseDuration`, ditampilkan sesuai format pengaturan).
- TO Day/Night, LDG Day/Night, Instr. Appr.: stepper −/+ mulai dari kosong.
- Hood dan Actual (teks durasi); bila `stageFlags(stage).instrument`, kotak Hood diberi penanda "Isi waktu hood" dan disorot. Cross-Country dan Night (terisi dari stage, bisa diubah).
- Siswa/2nd Pilot (`datalist` dari riwayat), Remarks (kosong), Remark laporan kantor (kosong), Miles, Flight No. di bagian "Lainnya" yang bisa dibuka.
- Simpan → `validateEntry`; bila ada error tampilkan daftar di atas form dan tidak menyimpan; bila valid `putEntry` → kembali ke beranda. Mode edit: tombol Hapus dengan `confirm('Hapus penerbangan ini?')`.

- [ ] **Step 1:** Implementasi.
- [ ] **Step 2:** Verifikasi di browser pane ukuran mobile: (a) pilih AS1 → Terbang, durasi 1:00, peran Instructor; simpan tanpa Reg → muncul "Reg. pesawat wajib diisi". (b) Pilih IC5 → mode Simulator, field Reg hilang, Device kosong dan wajib, kotak Hood disorot. (c) Pilih FC1 → Cross-Country 6:00. (d) Isi jam 23:30–00:30 → durasi 1:00. (e) Edit entri lalu hapus → hilang dari beranda. Tidak ada error di console.
- [ ] **Step 3:** Commit `feat: flight entry form`.

### Task 12: Rekap, PDF, dan berbagi file

**Files:**
- Create: `app/js/ui/recap.js`, `app/js/share.js`

**Interfaces:**
- Consumes: `buildOfficeReport`, `buildPersonalPages`, `renderOfficePdf`, `renderPersonalPdf`, `sumColumns`, `rowValues`, `COLUMN_LABELS`.
- Produces: `sharePdf(doc, filename): Promise<void>` — bila `navigator.canShare?.({files:[file]})` → `navigator.share({files:[file]})`; selain itu unduh lewat `<a download>`.

Perilaku: pilihan periode "Bulan ini" | "Bulan tertentu" (input bulan) | "Rentang tanggal" | "Semua"; tabel total per kolom (format sesuai pengaturan); tombol **PDF Kantor** (aktif hanya untuk "Bulan ini"/"Bulan tertentu"; bila `instructorName` kosong, minta isi di Pengaturan) dan **PDF Logbook Pribadi**. Nama file: `Instructor-Log-YYYY-MM.pdf`; `Logbook-YYYY-MM.pdf` / `Logbook-YYYY-MM-DD_YYYY-MM-DD.pdf` / `Logbook-semua.pdf`. Logo dari `settings.logos`.

- [ ] **Step 1:** Implementasi.
- [ ] **Step 2:** Verifikasi di browser pane dengan beberapa entri: total di layar = Page Total di PDF; PDF Kantor bulan tanpa entri instructor tetap terbuka berisi formulir kosong; rentang tanggal menghasilkan Amount Forward yang benar.
- [ ] **Step 3:** Commit `feat: recap screen and PDF export`.

### Task 13: Pengaturan, Synchronize, Restore

**Files:**
- Create: `app/js/ui/settings-view.js`
- Modify: `app/js/app.js` (implementasi `actions.sync`)

**Interfaces:**
- Consumes: `loadSettings`, `saveSettings`, `createSyncClient`, `serializeBackup`, `parseBackup`, `entriesToCsv`, `replaceAllEntries`, `setKv`, `parseDuration`, `COLUMN_KEYS`, `COUNT_KEYS`, `COLUMN_LABELS`.

Perilaku:
- Nama instruktur; format waktu Logbook Pribadi (Jam:Menit / Desimal).
- Saldo awal: tanggal "per tanggal" + input per kolom (`COLUMN_LABELS`; kolom waktu diketik dalam format pengaturan lalu disimpan sebagai menit, kolom hitungan sebagai angka).
- Daftar tipe pesawat (tambah/hapus, SE/ME).
- Logo kiri/kanan untuk PDF kantor (`<input type=file accept=image/*>` → data URL, disimpan di settings).
- Sync: URL Web App, token, tombol "Tes koneksi" (`fetchStages`), status "Sync terakhir: …".
- `actions.sync()`: `pushBackup(serializeBackup(...), entriesToCsv(...))` → simpan `lastSyncAt = savedAt`; lalu `fetchStages()` → `setKv('stages', values)`. Gagal → tampilkan pesan error, `lastSyncAt` tidak berubah, data tidak berubah. Belum ada URL → arahkan ke Pengaturan.
- Restore: "Ambil dari Drive" (`fetchLatestBackup`) atau "Pilih file" → `parseBackup` → `confirm('Ganti semua data di HP dengan backup tanggal …?')` → `replaceAllEntries` + simpan settings (pertahankan `syncUrl`/`syncToken` yang ada). Error parse → pesan, tidak ada yang diganti.
- Pengingat di beranda: bila ada entri dan `lastSyncAt` kosong atau > 7 hari → banner "Belum Synchronize sejak …".

- [ ] **Step 1:** Implementasi.
- [ ] **Step 2:** Verifikasi di browser pane: sync dengan URL palsu → pesan "Tidak bisa terhubung ke server sync", `lastSyncAt` tetap; restore file rusak → pesan "Backup tidak valid", entri tetap; restore file hasil `serializeBackup` → entri tergantikan dan token tetap ada; saldo awal 269.5 (desimal) tersimpan 16170 menit dan beranda bertambah.
- [ ] **Step 3:** Commit `feat: settings, synchronize and restore`.

### Task 14: PWA (offline, ikon, penyimpanan persisten)

**Files:**
- Create: `app/manifest.webmanifest`, `app/sw.js`, `app/icons/icon.svg`, `app/icons/apple-touch-icon.png` (180), `app/icons/icon-192.png`, `app/icons/icon-512.png`
- Modify: `app/index.html`, `app/js/app.js`

**Interfaces:**
- `manifest`: `name "Logbook Pilot"`, `short_name "Logbook"`, `start_url "./"`, `display "standalone"`, ikon 192/512.
- `sw.js`: `CACHE_VERSION = 'v1'`; precache semua file `app/` (html, css, js, data, vendor, ikon); cache-first untuk file aplikasi; request ke `script.google.com` / `googleusercontent.com` tidak di-cache. Hapus cache lama saat `activate`.
- `app.js`: daftarkan service worker; panggil `navigator.storage?.persist?.()` sekali.

- [ ] **Step 1:** Buat `icon.svg` (pesawat sederhana di latar berwarna), render PNG 180/192/512 (misal lewat canvas di browser pane lalu simpan hasil base64 ke file).
- [ ] **Step 2:** Implementasi manifest, SW, registrasi.
- [ ] **Step 3:** Verifikasi di browser pane: setelah load pertama, matikan server (`preview_stop`), reload `http://localhost:8080/app/` → aplikasi tetap tampil dan bisa membuat PDF.
- [ ] **Step 4:** Commit `feat: installable offline PWA`.

### Task 15: Deploy ke GitHub Pages dan panduan setup

**Files:**
- Create: `.github/workflows/pages.yml`, `README.md`
- Modify: `docs/SETUP.md` (bagian 2–5)

**Interfaces:**
- Workflow: trigger push ke `main` + manual; `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3` dengan `path: app`, `actions/deploy-pages@v4`; permissions `pages: write`, `id-token: write`.

- [ ] **Step 1:** Tulis workflow dan README singkat.
- [ ] **Step 2:** `docs/SETUP.md` bagian 2–5: (2) Google Drive for Desktop, pastikan folder "Logbook Pilot" tersinkron ke laptop; (3) buka URL GitHub Pages di Safari iPhone → Share → Add to Home Screen; (4) Pengaturan: nama, URL + token, Tes koneksi, saldo awal dari Total to Date buku terakhir; (5) cara pakai harian dan akhir bulan (Synchronize, PDF).
- [ ] **Step 3:** **Minta konfirmasi pengguna** sebelum push: buat repo publik baru `logbook-pilot` di GitHub (pengguna membuatnya di github.com), `git remote add origin …`, `git push -u origin main` (login lewat Git Credential Manager oleh pengguna). Di repo: Settings → Pages → Source: GitHub Actions.
- [ ] **Step 4:** Verifikasi: workflow hijau; buka URL Pages di browser pane → aplikasi tampil, `sw.js` terdaftar, tes `.../tests/` tidak ikut ter-deploy (hanya folder `app/`).
- [ ] **Step 5:** Uji akhir bersama pengguna di iPhone: Add to Home Screen, isi satu penerbangan, Synchronize → file `logbook-backup.json` dan `logbook.csv` muncul di folder laptop, buat kedua PDF dan simpan ke Files.
- [ ] **Step 6:** Commit `chore: GitHub Pages deploy and setup guide`.
