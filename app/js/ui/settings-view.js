import { h } from './dom.js';
import { saveSettings } from '../settings.js';
import { replaceAllEntries, setKv } from '../db.js';
import { createSyncClient } from '../sync.js';
import { parseBackup, mergeRestoredSettings } from '../backup.js';
import { normalizeStageRows } from '../stages.js';
import { COLUMN_KEYS, COLUMN_LABELS } from '../columns.js';
import { openingFromInputs, openingToInputs } from './opening.js';
import { downscaleImage } from './image.js';

export function render(root, state, actions) {
  let openingErrors = [];

  async function save(patch, message = 'Tersimpan.') {
    state.settings = { ...state.settings, ...patch };
    try {
      await actions.dbCall((db) => saveSettings(db, state.settings));
      if (message) actions.toast(message);
    } catch (err) {
      actions.toast(`Gagal menyimpan pengaturan: ${err.message}`, { error: true });
    }
  }

  function paint() {
    const y = window.scrollY;
    root.replaceChildren(...build());
    window.scrollTo(0, y);
  }

  const field = (label, control, hint) => h('label', { class: 'field' }, h('span', {}, label), control, hint ? h('p', { class: 'hint' }, hint) : null);

  function profileCard() {
    const s = state.settings;
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Profil'),
      field('Nama instruktur (untuk PDF Kantor)', h('input', {
        value: s.instructorName, placeholder: 'Misal ST', autocapitalize: 'characters',
        onchange: (ev) => save({ instructorName: ev.target.value.trim() }),
      })),
      h('div', { class: 'field' }, h('span', {}, 'Format waktu logbook pribadi'),
        h('div', { class: 'segmented', role: 'group', 'aria-label': 'Format waktu' },
          [['decimal', 'Jam desimal (1.5)'], ['hhmm', 'Jam:menit (1:30)']].map(([v, l]) => h('button', {
            type: 'button', 'aria-pressed': String(s.personalTimeFormat === v),
            onclick: async () => { await save({ personalTimeFormat: v }); paint(); },
          }, l)))),
      h('p', { class: 'hint' }, 'Laporan kantor selalu memakai jam:menit.'));
  }

  function openingCard() {
    const s = state.settings;
    const mode = s.personalTimeFormat;
    const texts = openingToInputs(s.opening.values, mode);
    const inputs = {};
    const onChange = async () => {
      const typed = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value]));
      const { values, errors } = openingFromInputs(typed, state.settings.opening.values, mode);
      openingErrors = errors;
      if (!errors.length) await save({ opening: { ...state.settings.opening, values } }, 'Saldo awal disimpan.');
      paint();
    };
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Saldo awal dari buku fisik'),
      h('p', { class: 'hint' }, `Salin angka "Total to Date" dari halaman terakhir buku logbook. Format: ${mode === 'decimal' ? 'desimal, misal 269.5' : 'jam:menit, misal 269:30'}.`),
      openingErrors.length ? h('div', { class: 'errors', role: 'alert' }, h('ul', {}, openingErrors.map((e) => h('li', {}, e)))) : null,
      field('Per tanggal', h('input', {
        type: 'date', value: s.opening.asOf || '',
        onchange: (ev) => save({ opening: { ...state.settings.opening, asOf: ev.target.value } }),
      })),
      h('div', { class: 'grid2' }, COLUMN_KEYS.map((k) => {
        inputs[k] = h('input', { value: texts[k], inputmode: 'decimal', onchange: onChange });
        return h('label', { class: 'field', style: 'margin-bottom:10px' }, h('span', {}, COLUMN_LABELS[k]), inputs[k]);
      })));
  }

  function aircraftCard() {
    const list = state.settings.aircraftTypes;
    const typeInput = h('input', { placeholder: 'Misal PA34-220T', autocapitalize: 'characters' });
    const engineSelect = h('select', {}, h('option', { value: 'SE' }, 'SE'), h('option', { value: 'ME' }, 'ME'));
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Tipe pesawat'),
      h('table', { class: 'table' }, h('tbody', {}, list.map((t, i) => h('tr', {},
        h('td', {}, `${t.type} (${t.engine})`),
        h('td', {}, h('button', {
          type: 'button', class: 'btn danger',
          onclick: async () => { await save({ aircraftTypes: list.filter((_, j) => j !== i) }, 'Tipe pesawat dihapus.'); paint(); },
        }, 'Hapus')))))),
      h('div', { class: 'grid2' }, typeInput, engineSelect),
      h('button', {
        type: 'button', class: 'btn block',
        onclick: async () => {
          const type = typeInput.value.trim().toUpperCase();
          if (!type) return;
          if (list.some((t) => t.type === type)) { actions.toast('Tipe pesawat itu sudah ada.', { error: true }); return; }
          await save({ aircraftTypes: [...list, { type, engine: engineSelect.value }] }, 'Tipe pesawat ditambahkan.');
          paint();
        },
      }, 'Tambah tipe pesawat'));
  }

  function logoCard() {
    const logos = state.settings.logos;
    const slot = (side, label) => {
      const input = h('input', {
        type: 'file', accept: 'image/png,image/jpeg',
        onchange: (ev) => {
          const file = ev.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = async () => {
            try {
              const small = await downscaleImage(reader.result, 400);
              await save({ logos: { ...state.settings.logos, [side]: small } }, 'Logo disimpan.');
            } catch (err) {
              actions.toast(err.message, { error: true });
            }
            paint();
          };
          reader.readAsDataURL(file);
        },
      });
      return h('div', { class: 'field' }, h('span', {}, label),
        logos[side] ? h('div', { class: 'chosen' },
          h('img', { src: logos[side], alt: label, style: 'height:48px' }),
          h('button', { type: 'button', class: 'btn danger', onclick: async () => { await save({ logos: { ...state.settings.logos, [side]: null } }, 'Logo dihapus.'); paint(); } }, 'Hapus'))
          : input);
    };
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Logo di PDF Kantor'),
      h('p', { class: 'hint' }, 'Opsional. Pilih gambar logo dari Photos (PNG atau JPG).'),
      slot('left', 'Logo kiri'), slot('right', 'Logo kanan'));
  }

  function syncCard() {
    const s = state.settings;
    const urlInput = h('input', { value: s.syncUrl, type: 'url', placeholder: 'https://script.google.com/macros/s/.../exec', autocapitalize: 'off', onchange: (ev) => save({ syncUrl: ev.target.value.trim() }) });
    const tokenInput = h('input', { value: s.syncToken, autocapitalize: 'off', autocomplete: 'off', spellcheck: false, onchange: (ev) => save({ syncToken: ev.target.value.trim() }) });
    const last = s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString('id-ID') : 'belum pernah';
    const client = () => createSyncClient({ url: state.settings.syncUrl, token: state.settings.syncToken });
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Synchronize ke Google Drive'),
      field('URL Web App', urlInput),
      field('Token', tokenInput, 'URL dan token didapat dari langkah setup Apps Script (docs/SETUP.md).'),
      !state.entries.length ? h('p', { class: 'hint' }, 'HP baru atau data hilang? Pulihkan dulu dari backup (di bawah) sebelum Synchronize.') : null,
      h('p', { class: 'hint' }, `Sync terakhir: ${last}`),
      h('div', { class: 'grid2' },
        h('button', {
          type: 'button', class: 'btn',
          onclick: async () => {
            if (!state.settings.syncUrl || !state.settings.syncToken) { actions.toast('Isi URL dan token dulu.', { error: true }); return; }
            try {
              const values = await client().fetchStages();
              actions.toast(`Terhubung. ${Math.max(0, values.length - 1)} stage ditemukan.`);
            } catch (err) {
              actions.toast(err.message, { error: true });
            }
          },
        }, 'Tes koneksi'),
        h('button', { type: 'button', class: 'btn primary', onclick: async () => { await actions.sync(); } }, 'Synchronize')));
  }

  async function applyBackup(text) {
    let parsed;
    try {
      parsed = parseBackup(text);
    } catch (err) {
      actions.toast(err.message, { error: true });
      return;
    }
    const when = parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString('id-ID') : 'tanpa tanggal';
    if (!window.confirm(`Ganti semua data di HP dengan backup ${when} (${parsed.entries.length} entri)?`)) return;
    try {
      await actions.dbCall((db) => replaceAllEntries(db, parsed.entries));
      await actions.dbCall((db) => saveSettings(db, mergeRestoredSettings(state.settings, parsed.settings)));
      await actions.refresh();
    } catch (err) {
      actions.toast(`Gagal memulihkan backup: ${err.message}`, { error: true, ms: 6000 });
      return;
    }
    actions.toast('Backup dipulihkan.');
    paint();
  }

  function restoreCard() {
    const fileInput = h('input', {
      type: 'file', accept: 'application/json,.json',
      onchange: async (ev) => {
        const file = ev.target.files?.[0];
        try {
          if (file) await applyBackup(await file.text());
        } catch (err) {
          actions.toast(`File tidak bisa dibaca: ${err.message}`, { error: true });
        }
        ev.target.value = '';
      },
    });
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Pulihkan dari backup'),
      h('p', { class: 'hint' }, 'Dipakai kalau ganti HP atau data di HP hilang. Semua data di HP akan diganti isi backup.'),
      h('button', {
        type: 'button', class: 'btn block',
        onclick: async () => {
          if (!state.settings.syncUrl || !state.settings.syncToken) { actions.toast('Isi URL dan token Synchronize dulu.', { error: true }); return; }
          try {
            const text = await createSyncClient({ url: state.settings.syncUrl, token: state.settings.syncToken }).fetchLatestBackup();
            await applyBackup(text);
          } catch (err) {
            actions.toast(err.message, { error: true });
          }
        },
      }, 'Ambil backup terbaru dari Drive'),
      field('Atau pilih file logbook-backup.json', fileInput));
  }

  function stagesCard() {
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Daftar stage'),
      h('p', { class: 'hint' }, `${state.stages.length} stage tersimpan di HP. Daftar diperbarui otomatis setiap Synchronize.`),
      h('button', {
        type: 'button', class: 'btn block',
        onclick: async () => {
          if (!state.settings.syncUrl || !state.settings.syncToken) { actions.toast('Isi URL dan token Synchronize dulu.', { error: true }); return; }
          try {
            const values = await createSyncClient({ url: state.settings.syncUrl, token: state.settings.syncToken }).fetchStages();
            if (!Array.isArray(values) || values.length < 2) throw new Error('Google Sheet tidak berisi stage.');
            await actions.dbCall((db) => setKv(db, 'stages', values));
            state.stages = normalizeStageRows(values);
            actions.toast(`${state.stages.length} stage dimuat dari Google Sheet.`);
            paint();
          } catch (err) {
            actions.toast(err.message, { error: true });
          }
        },
      }, 'Muat ulang dari Google Sheet'));
  }

  function build() {
    return [
      h('header', { class: 'topbar' }, h('h1', {}, 'Pengaturan')),
      profileCard(), syncCard(), openingCard(), aircraftCard(), logoCard(), restoreCard(), stagesCard(),
      // Temporary: Google login test (removed once the Drive version ships).
      h('section', { class: 'card stack' },
        h('h2', {}, 'Uji login Google (sementara)'),
        h('a', { class: 'btn block', href: 'spike-login.html' }, 'Buka halaman uji login')),
    ];
  }

  paint();
}
