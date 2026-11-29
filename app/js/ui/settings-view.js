import { h } from './dom.js';
import { saveSettings } from '../settings.js';
import { replaceAllEntries } from '../db.js';
import { parseBackup, mergeRestoredSettings } from '../backup.js';
import { COLUMN_KEYS, COLUMN_LABELS } from '../columns.js';
import { openingFromInputs, openingToInputs } from './opening.js';
import { downscaleImage } from './image.js';

// Which collapsible settings cards are open (kept while the app runs).
const openFolds = {};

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
      h('p', { class: 'hint' }, 'Semua jam di aplikasi memakai jam:menit. Format desimal bisa dipilih saat mencetak PDF logbook pribadi di Rekap.'));
  }

  function openingCard() {
    const s = state.settings;
    const mode = 'hhmm';
    const texts = openingToInputs(s.opening.values, mode);
    const inputs = {};
    const onChange = async () => {
      const typed = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value]));
      const { values, errors } = openingFromInputs(typed, state.settings.opening.values, mode);
      openingErrors = errors;
      if (!errors.length) await save({ opening: { ...state.settings.opening, values } }, 'Jam terbang awal disimpan.');
      paint();
    };
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Jam terbang awal (dari buku logbook)'),
      h('p', { class: 'hint' }, 'Salin angka "Total to Date" dari halaman terakhir buku logbook. Boleh jam:menit (269:30) atau desimal seperti di buku (269.5); tampil sebagai jam:menit.'),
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

  function driveCard() {
    const s = state.settings;
    if (!s.drive) {
      return h('section', { class: 'card stack' },
        h('h2', {}, 'Google Drive'),
        h('p', { class: 'hint' }, 'Sambungkan akun Google supaya logbook tersimpan di Drive Anda sendiri: folder "Logbook Pilot" berisi Google Sheet logbook dan file backup. Aplikasi hanya bisa melihat file yang dibuatnya sendiri.'),
        h('button', {
          type: 'button', class: 'btn primary block',
          onclick: async (ev) => {
            ev.target.disabled = true;
            try {
              const text = await actions.connectDrive();
              actions.toast('Google Drive tersambung.');
              const hasBackup = text && (() => { try { return parseBackup(text).entries.length > 0; } catch { return false; } })();
              if (hasBackup && !state.entries.length) await applyBackup(text);
            } catch (err) {
              actions.toast(err.message, { error: true, ms: 7000 });
            }
            paint();
          },
        }, 'Sambungkan Google Drive'));
    }
    const last = s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString('id-ID') : 'belum pernah';
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Google Drive'),
      h('p', { class: 'hint' }, `Tersambung: ${s.drive.email || 'akun Google'}`),
      !state.entries.length ? h('p', { class: 'hint' }, 'HP baru atau data hilang? Pulihkan dulu dari backup (di bawah) sebelum Synchronize.') : null,
      h('p', { class: 'hint' }, `Sync terakhir: ${last}`),
      h('button', { type: 'button', class: 'btn primary block', onclick: async () => { await actions.sync(); paint(); } }, 'Synchronize'),
      s.drive.sheetId ? h('a', { class: 'btn block', href: `https://docs.google.com/spreadsheets/d/${encodeURIComponent(s.drive.sheetId)}`, target: '_blank', rel: 'noopener' }, 'Buka Google Sheet') : null,
      h('button', {
        type: 'button', class: 'btn danger block',
        onclick: async () => {
          if (!window.confirm('Putuskan Google Drive? File di Drive tidak dihapus.')) return;
          await actions.disconnectDrive();
          actions.toast('Google Drive diputuskan.');
          paint();
        },
      }, 'Putuskan'));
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
          try {
            const text = await actions.fetchDriveBackup();
            if (!text) { actions.toast('Belum ada backup di Google Drive.', { error: true }); return; }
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
      h('p', { class: 'hint' }, `${state.stages.length} stage tersimpan di HP. Daftar diperbarui otomatis sekali sehari dari Stage Database PPI Curug.`),
      h('button', {
        type: 'button', class: 'btn block',
        onclick: async () => {
          try {
            const n = await actions.reloadStages();
            actions.toast(`${n} stage dimuat dari Stage Database.`);
            paint();
          } catch (err) {
            actions.toast(err.message, { error: true });
          }
        },
      }, 'Muat ulang daftar stage'));
  }

  function simListsCard() {
    const block = (key, label) => {
      const values = state.settings[key] || [];
      return h('div', { class: 'field' }, h('span', {}, label),
        values.length
          ? h('table', { class: 'table' }, h('tbody', {}, values.map((v, i) => h('tr', {},
            h('td', {}, v),
            h('td', {}, h('button', {
              type: 'button', class: 'btn danger',
              onclick: async () => { await save({ [key]: values.filter((_, j) => j !== i) }, `${v} dihapus.`); paint(); },
            }, 'Hapus'))))))
          : h('p', { class: 'hint' }, 'Belum ada. Tambahkan dari form penerbangan (pilih Simulator, lalu "+ Tambah…").'));
    };
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Device simulator dan type of instruction'),
      block('devices', 'Device simulator'),
      block('instructionTypes', 'Type of instruction'));
  }

  /** Turn a card (its first h2 is the title) into a collapsible card that keeps its open state across repaints. */
  function fold(section, key) {
    const title = section.querySelector('h2');
    const details = h('details', {
      class: 'card fold',
      open: Boolean(openFolds[key]),
      ontoggle: (ev) => { openFolds[key] = ev.target.open; },
    }, h('summary', {}, title ? title.textContent : key));
    title?.remove();
    const body = h('div', { class: 'fold-body' });
    body.append(...section.childNodes);
    details.append(body);
    return details;
  }

  function build() {
    return [
      h('header', { class: 'topbar' }, h('h1', {}, 'Pengaturan')),
      profileCard(), driveCard(),
      fold(openingCard(), 'opening'), fold(aircraftCard(), 'aircraft'), fold(simListsCard(), 'simlists'), fold(logoCard(), 'logos'),
      fold(restoreCard(), 'restore'), fold(stagesCard(), 'stages'),
      h('p', { class: 'hint', style: 'text-align:center' }, h('a', { href: 'privacy.html' }, 'Kebijakan privasi')),
    ];
  }

  paint();
}
