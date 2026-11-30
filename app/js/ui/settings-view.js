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

  async function save(patch, message = 'Saved.') {
    state.settings = { ...state.settings, ...patch };
    try {
      await actions.dbCall((db) => saveSettings(db, state.settings));
      if (message) actions.toast(message);
    } catch (err) {
      actions.toast(`Could not save settings: ${err.message}`, { error: true });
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
      h('h2', {}, 'Profile'),
      field('Instructor name (for the Office PDF)', h('input', {
        value: s.instructorName, placeholder: 'e.g. ST', autocapitalize: 'characters',
        onchange: (ev) => save({ instructorName: ev.target.value.trim() }),
      })),
      h('p', { class: 'hint' }, 'All times in the app use hours:minutes. Decimal can be chosen when printing the personal logbook PDF in Summary.'));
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
      if (!errors.length) await save({ opening: { ...state.settings.opening, values } }, 'Opening hours saved.');
      paint();
    };
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Opening hours (from the paper logbook)'),
      h('p', { class: 'hint' }, 'Copy the "Total to Date" figures from the last page of your paper logbook. Hours:minutes (269:30) or decimal as in the book (269.5); shown as hours:minutes.'),
      openingErrors.length ? h('div', { class: 'errors', role: 'alert' }, h('ul', {}, openingErrors.map((e) => h('li', {}, e)))) : null,
      field('As of date', h('input', {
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
    const typeInput = h('input', { placeholder: 'e.g. PA34-220T', autocapitalize: 'characters' });
    const engineSelect = h('select', {}, h('option', { value: 'SE' }, 'SE'), h('option', { value: 'ME' }, 'ME'));
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Aircraft types'),
      h('table', { class: 'table' }, h('tbody', {}, list.map((t, i) => h('tr', {},
        h('td', {}, `${t.type} (${t.engine})`),
        h('td', {}, h('button', {
          type: 'button', class: 'btn danger',
          onclick: async () => { await save({ aircraftTypes: list.filter((_, j) => j !== i) }, 'Aircraft type removed.'); paint(); },
        }, 'Remove')))))),
      h('div', { class: 'grid2' }, typeInput, engineSelect),
      h('button', {
        type: 'button', class: 'btn block',
        onclick: async () => {
          const type = typeInput.value.trim().toUpperCase();
          if (!type) return;
          if (list.some((t) => t.type === type)) { actions.toast('That aircraft type already exists.', { error: true }); return; }
          await save({ aircraftTypes: [...list, { type, engine: engineSelect.value }] }, 'Aircraft type added.');
          paint();
        },
      }, 'Add aircraft type'));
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
              await save({ logos: { ...state.settings.logos, [side]: small } }, 'Logo saved.');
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
          h('button', { type: 'button', class: 'btn danger', onclick: async () => { await save({ logos: { ...state.settings.logos, [side]: null } }, 'Logo removed.'); paint(); } }, 'Remove'))
          : input);
    };
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Logos on the Office PDF'),
      h('p', { class: 'hint' }, 'Optional. Pick a logo image from Photos (PNG or JPG).'),
      slot('left', 'Left logo'), slot('right', 'Right logo'));
  }

  function driveCard() {
    const s = state.settings;
    if (!s.drive) {
      return h('section', { class: 'card stack' },
        h('h2', {}, 'Google Drive'),
        h('p', { class: 'hint' }, 'Connect your Google account so the logbook is kept in your own Drive: a "Logbook Pilot" folder with a logbook Google Sheet and a backup file. The app can only see the files it created.'),
        h('button', {
          type: 'button', class: 'btn primary block',
          onclick: async (ev) => {
            ev.target.disabled = true;
            try {
              const text = await actions.connectDrive();
              actions.toast('Google Drive connected.');
              const hasBackup = text && (() => { try { return parseBackup(text).entries.length > 0; } catch { return false; } })();
              if (hasBackup && !state.entries.length) await applyBackup(text);
            } catch (err) {
              actions.toast(err.message, { error: true, ms: 7000 });
            }
            paint();
          },
        }, 'Connect Google Drive'));
    }
    const last = s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString('en-GB') : 'never';
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Google Drive'),
      h('p', { class: 'hint' }, `Connected: ${s.drive.email || 'Google account'}`),
      !state.entries.length ? h('p', { class: 'hint' }, 'New phone or lost data? Restore from backup (below) before you sync.') : null,
      h('p', { class: 'hint' }, `Last sync: ${last}`),
      h('button', { type: 'button', class: 'btn primary block', onclick: async () => { await actions.sync(); paint(); } }, 'Synchronize'),
      s.drive.sheetId ? h('a', { class: 'btn block', href: `https://docs.google.com/spreadsheets/d/${encodeURIComponent(s.drive.sheetId)}`, target: '_blank', rel: 'noopener' }, 'Open Google Sheet') : null,
      h('button', {
        type: 'button', class: 'btn danger block',
        onclick: async () => {
          if (!window.confirm('Disconnect Google Drive? Files in Drive are not deleted.')) return;
          await actions.disconnectDrive();
          actions.toast('Google Drive disconnected.');
          paint();
        },
      }, 'Disconnect'));
  }

  async function applyBackup(text) {
    let parsed;
    try {
      parsed = parseBackup(text);
    } catch (err) {
      actions.toast(err.message, { error: true });
      return;
    }
    const when = parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString('en-GB') : 'no date';
    if (!window.confirm(`Replace all data on this phone with the backup from ${when} (${parsed.entries.length} entries)?`)) return;
    try {
      await actions.dbCall((db) => replaceAllEntries(db, parsed.entries));
      await actions.dbCall((db) => saveSettings(db, mergeRestoredSettings(state.settings, parsed.settings)));
      await actions.refresh();
    } catch (err) {
      actions.toast(`Could not restore the backup: ${err.message}`, { error: true, ms: 6000 });
      return;
    }
    actions.toast('Backup restored.');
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
          actions.toast(`The file could not be read: ${err.message}`, { error: true });
        }
        ev.target.value = '';
      },
    });
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Restore from backup'),
      h('p', { class: 'hint' }, 'Use this on a new phone or if data on the phone was lost. All data on the phone is replaced by the backup.'),
      h('button', {
        type: 'button', class: 'btn block',
        onclick: async () => {
          try {
            const text = await actions.fetchDriveBackup();
            if (!text) { actions.toast('There is no backup in Google Drive yet.', { error: true }); return; }
            await applyBackup(text);
          } catch (err) {
            actions.toast(err.message, { error: true });
          }
        },
      }, 'Get the latest backup from Drive'),
      field('Or choose a logbook-backup.json file', fileInput));
  }

  function stagesCard() {
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Stage list'),
      h('p', { class: 'hint' }, `${state.stages.length} stages saved on this phone. The list updates itself once a day from the PPI Curug Stage Database.`),
      h('button', {
        type: 'button', class: 'btn block',
        onclick: async () => {
          try {
            const n = await actions.reloadStages();
            actions.toast(`${n} stages loaded from the Stage Database.`);
            paint();
          } catch (err) {
            actions.toast(err.message, { error: true });
          }
        },
      }, 'Reload stage list'));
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
              onclick: async () => { await save({ [key]: values.filter((_, j) => j !== i) }, `${v} removed.`); paint(); },
            }, 'Remove'))))))
          : h('p', { class: 'hint' }, 'None yet. Add them from the flight form (choose Simulator, then "+ Add…").'));
    };
    return h('section', { class: 'card stack' },
      h('h2', {}, 'Simulator devices and types of instruction'),
      block('devices', 'Simulator devices'),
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
      h('header', { class: 'topbar' }, h('h1', {}, 'Settings')),
      profileCard(), driveCard(),
      fold(openingCard(), 'opening'), fold(aircraftCard(), 'aircraft'), fold(simListsCard(), 'simlists'), fold(logoCard(), 'logos'),
      fold(restoreCard(), 'restore'), fold(stagesCard(), 'stages'),
      h('p', { class: 'hint', style: 'text-align:center' }, h('a', { href: 'privacy.html' }, 'Privacy policy')),
    ];
  }

  paint();
}
