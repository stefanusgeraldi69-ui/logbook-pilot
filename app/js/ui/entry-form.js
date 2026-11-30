import { h, icon } from './dom.js';
import { newEntry, applyStage, validateEntry, normalizeReg, personLabel, isSolo, soloText } from '../entry.js';
import { findStage, stageFlags } from '../stages.js';
import { durationFromTimes, formatHM, normalizeClock } from '../time.js';
import { putEntry, deleteEntry } from '../db.js';
import { saveSettings } from '../settings.js';
import { splitHM, joinHM } from './duration-field.js';

const ROLES = [['instructor', 'Instructor'], ['student', 'Student'], ['pic', 'PIC'], ['copilot', 'Co-Pilot']];
const ADD_TYPE = '__add__';
const DURATIONS = [['duration', 'durationMin', 'Duration'], ['hood', 'hoodMin', 'Hood'], ['actual', 'actualMin', 'Actual'], ['xc', 'xcMin', 'Cross-country'], ['night', 'nightMin', 'Night']];
// Type of instruction for a simulator session, by role.
const SIM_INSTRUCTION = { instructor: 'FI DUAL', student: 'DUAL SIMULATOR' };

function uniqueRecent(entries, key) {
  const seen = new Set();
  const out = [];
  for (const e of [...entries].sort((a, b) => String(b.updatedAt || b.date).localeCompare(String(a.updatedAt || a.date)))) {
    const v = String(e[key] || '').trim();
    if (v && !seen.has(v.toUpperCase())) { seen.add(v.toUpperCase()); out.push(v); }
  }
  return out.slice(0, 40);
}

const ICONS = {
  plane: '<path d="M12 3l2 3v5l7 4v2l-7-2v4l2 2v1l-4-1-4 1v-1l2-2v-4l-7 2v-2l7-4V6z"/>',
  route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h5a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h5"/>',
  landing: '<path d="M3 20h18M5 17l14-4M7 9l3 6"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 2A3 3 0 0 0 7 18z"/>',
};

function sectionTitle(text, iconName) {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[iconName]}</svg>`;
  return h('h2', { class: 'sec-title' }, t.content.firstChild, text);
}

function datalist(id, values) {
  return h('datalist', { id }, values.map((v) => h('option', { value: v })));
}

function initialDraft(state, route) {
  if (route.name === 'edit') {
    const found = state.entries.find((e) => e.id === route.param);
    return found ? { ...found } : null;
  }
  const last = [...state.entries].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  const type = last?.aircraftType || state.settings.aircraftTypes[0]?.type || '';
  const engine = state.settings.aircraftTypes.find((t) => t.type === type)?.engine || last?.engine || 'SE';
  return newEntry({ aircraftType: type, engine });
}

export function render(root, state, actions, route) {
  const draft = initialDraft(state, route);
  if (!draft) {
    actions.toast('Flight not found.', { error: true });
    actions.navigate('#/');
    return;
  }
  const isEdit = route.name === 'edit';
  // Durations are typed as hours + minutes in two boxes.
  const hm = Object.fromEntries(DURATIONS.map(([key, field]) => [key, splitHM(draft[field])]));
  let stageEditing = !draft.stage;
  let query = '';
  let addingType = false;
  let newType = { type: '', engine: 'SE' };
  // Simulator device / type of instruction lists: saved choices plus anything used before.
  const merged = (saved, used) => [...new Set([...(saved || []), ...used].map((v) => String(v).trim().toUpperCase()).filter(Boolean))];
  const lists = {
    device: merged(state.settings.devices, uniqueRecent(state.entries, 'device')),
    instructionType: merged([...Object.values(SIM_INSTRUCTION), ...(state.settings.instructionTypes || [])], uniqueRecent(state.entries, 'instructionType')),
  };
  const adding = { device: false, instructionType: false };
  const newValue = { device: '', instructionType: '' };
  let errors = [];

  const regs = uniqueRecent(state.entries, 'reg');
  const students = uniqueRecent(state.entries, 'student');

  function paint() {
    const y = window.scrollY;
    root.replaceChildren(...build());
    window.scrollTo(0, y);
  }

  const current = (key) => joinHM(hm[key][0], hm[key][1]);
  const showMin = (key, min) => { hm[key] = splitHM(min); };

  function setDuration(min) {
    const old = current('duration');
    // XC / Night that were filled from the stage follow the new duration.
    for (const k of ['xc', 'night']) {
      const cur = current(k);
      if (cur && cur === old) showMin(k, min);
    }
    draft.durationMin = min;
    showMin('duration', min);
  }

  /** Simulator sessions: FI DUAL as instructor, DUAL SIMULATOR as student, unless something else was chosen. */
  function matchInstruction() {
    if (draft.kind !== 'sim') return;
    const cur = String(draft.instructionType || '').trim().toUpperCase();
    if (!cur || Object.values(SIM_INSTRUCTION).includes(cur)) draft.instructionType = SIM_INSTRUCTION[draft.role] || cur;
  }

  function chooseStage(stage) {
    Object.assign(draft, applyStage(draft, stage));
    matchInstruction();
    showMin('duration', draft.durationMin);
    showMin('xc', draft.xcMin);
    showMin('night', draft.nightMin);
    stageEditing = false;
    query = '';
    paint();
  }

  function clearStage() {
    draft.stage = '';
    stageEditing = true;
    query = '';
    paint();
  }

  function stageResults() {
    const q = query.trim().toUpperCase();
    if (!q) return [];
    return state.stages
      .filter((s) => s.code.toUpperCase().startsWith(q) || s.name.toUpperCase().includes(q))
      .slice(0, 20)
      .map((s) => h('button', { type: 'button', onclick: () => chooseStage(s) },
        h('b', {}, s.code),
        h('span', {}, s.name, h('br'), h('small', {}, `${s.kind === 'sim' ? 'Simulator' : 'Flight'} · ${formatHM(s.durationMin)} · ${s.typeTraining}`))));
  }

  function stageCard() {
    const stage = findStage(state.stages, draft.stage);
    if (!stageEditing && draft.stage) {
      return h('section', { class: 'card stage-chosen' },
        h('div', { class: 'chosen' },
          h('div', {},
            h('span', { class: 'eyebrow' }, 'Stage'),
            h('b', {}, draft.stage),
            h('div', { class: 'hint' }, stage ? `${stage.name} · ${stage.typeTraining}` : 'Stage not in the list')),
          h('div', { class: 'chosen-actions' },
            h('button', { type: 'button', class: 'btn', onclick: () => { stageEditing = true; query = ''; paint(); } }, 'Change'),
            h('button', { type: 'button', class: 'btn ghost', 'aria-label': 'Remove stage', onclick: clearStage }, '✕'))));
    }
    const list = h('div', { class: 'picker-results', hidden: true });
    const refresh = () => {
      const items = stageResults();
      list.replaceChildren(...(items.length ? items : (query.trim() ? [h('p', { class: 'hint picker-empty' }, 'No stage found')] : [])));
      list.hidden = !query.trim();
    };
    const input = h('input', {
      class: 'input', type: 'search', placeholder: 'Type a stage code, e.g. AS1 or CC27', value: query,
      autocapitalize: 'characters', autocomplete: 'off', 'aria-label': 'Search stage',
      oninput: (ev) => { query = ev.target.value; refresh(); },
    });
    refresh();
    return h('section', { class: 'card' },
      h('label', { class: 'field' },
        h('span', {}, 'Stage (optional)'),
        input),
      list,
      h('p', { class: 'hint' }, 'Picking a stage fills in the duration and related columns.'));
  }

  function segmented(options, value, onPick, label) {
    return h('div', { class: 'segmented', role: 'group', 'aria-label': label },
      options.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => onPick(v) }, l)));
  }

  function field(label, control, extra) {
    return h('label', { class: 'field' }, h('span', {}, label), control, extra || null);
  }

  function textInput(key, attrs = {}) {
    return h('input', { value: draft[key] ?? '', oninput: (ev) => { draft[key] = ev.target.value; }, ...attrs });
  }

  /** Two numeric boxes: hours and minutes. */
  function durInput(key, label, { emphasis = false, hint = null } = {}) {
    const box = (i, placeholder, aria) => h('input', {
      value: hm[key][i], inputmode: 'numeric', pattern: '[0-9]*', placeholder, 'aria-label': `${label} ${aria}`,
      class: emphasis ? 'emphasis' : null,
      oninput: (ev) => { hm[key][i] = ev.target.value.replace(/\D/g, ''); ev.target.value = hm[key][i]; },
    });
    return h('div', { class: 'field' }, h('span', {}, label),
      h('div', { class: 'hm' },
        box(0, '0', 'hours'), h('small', {}, 'hr'),
        box(1, '00', 'minutes'), h('small', {}, 'min')),
      hint ? h('p', { class: 'hint' }, hint) : null);
  }

  function stepper(key, label) {
    const out = h('output', {}, draft[key] == null ? '–' : String(draft[key]));
    const set = (v) => { draft[key] = v; out.textContent = v == null ? '–' : String(v); };
    return h('div', { class: 'field' }, h('span', {}, label),
      h('div', { class: 'stepper' },
        h('button', { type: 'button', 'aria-label': `Decrease ${label}`, onclick: () => set(draft[key] == null || draft[key] <= 0 ? null : draft[key] - 1) }, '−'),
        out,
        h('button', { type: 'button', 'aria-label': `Increase ${label}`, onclick: () => set((draft[key] ?? 0) + 1) }, '+')));
  }

  async function saveNewType() {
    const type = newType.type.trim().toUpperCase();
    if (!type) { actions.toast('Enter the aircraft type first.', { error: true }); return; }
    const list = state.settings.aircraftTypes;
    if (!list.some((t) => t.type === type)) {
      state.settings = { ...state.settings, aircraftTypes: [...list, { type, engine: newType.engine }] };
      try {
        await actions.dbCall((db) => saveSettings(db, state.settings));
      } catch (err) {
        actions.toast(`Could not save the aircraft type: ${err.message}`, { error: true });
        return;
      }
      actions.toast(`${type} added.`);
    }
    draft.aircraftType = type;
    draft.engine = state.settings.aircraftTypes.find((t) => t.type === type)?.engine || newType.engine;
    addingType = false;
    newType = { type: '', engine: 'SE' };
    paint();
  }

  function aircraftField() {
    const types = [...state.settings.aircraftTypes];
    if (draft.aircraftType && !types.some((t) => t.type === draft.aircraftType)) types.push({ type: draft.aircraftType, engine: draft.engine });
    const select = h('select', {
      onchange: (ev) => {
        if (ev.target.value === ADD_TYPE) { addingType = true; paint(); return; }
        const t = types.find((x) => x.type === ev.target.value);
        draft.aircraftType = ev.target.value;
        draft.engine = t?.engine || 'SE';
        paint();
      },
    },
    h('option', { value: '', selected: !draft.aircraftType }, 'Choose aircraft type'),
    types.map((t) => h('option', { value: t.type, selected: !addingType && t.type === draft.aircraftType }, `${t.type} (${t.engine})`)),
    h('option', { value: ADD_TYPE, selected: addingType }, '+ Add aircraft type…'));
    const adder = addingType
      ? h('div', { class: 'inline-add' },
        h('input', {
          value: newType.type, placeholder: 'e.g. PA34-220T', autocapitalize: 'characters', 'aria-label': 'New aircraft type',
          oninput: (ev) => { newType.type = ev.target.value; },
        }),
        segmented([['SE', 'SE'], ['ME', 'ME']], newType.engine, (v) => { newType.engine = v; paint(); }, 'Engine'),
        h('div', { class: 'grid2' },
          h('button', { type: 'button', class: 'btn', onclick: () => { addingType = false; paint(); } }, 'Cancel'),
          h('button', { type: 'button', class: 'btn primary', onclick: saveNewType }, 'Save type')))
      : null;
    return h('div', { class: 'field' }, h('span', {}, 'Aircraft type'), select, adder);
  }

  const SETTINGS_KEY = { device: 'devices', instructionType: 'instructionTypes' };

  async function saveNewValue(key) {
    const value = newValue[key].trim().toUpperCase();
    if (!value) { actions.toast('Type what you want to add first.', { error: true }); return; }
    const sk = SETTINGS_KEY[key];
    const saved = state.settings[sk] || [];
    if (!saved.includes(value)) {
      state.settings = { ...state.settings, [sk]: [...saved, value] };
      try {
        await actions.dbCall((db) => saveSettings(db, state.settings));
      } catch (err) {
        actions.toast(`Could not save: ${err.message}`, { error: true });
        return;
      }
    }
    if (!lists[key].includes(value)) lists[key].push(value);
    draft[key] = value;
    adding[key] = false;
    newValue[key] = '';
    paint();
  }

  /** Dropdown of saved values with a "+ Add" option that opens an inline add box. */
  function listField(key, label, addLabel, placeholder) {
    const values = [...lists[key]];
    const cur = String(draft[key] || '').trim().toUpperCase();
    if (cur && !values.includes(cur)) values.push(cur);
    const select = h('select', {
      'aria-label': label,
      onchange: (ev) => {
        if (ev.target.value === ADD_TYPE) { adding[key] = true; paint(); return; }
        draft[key] = ev.target.value;
      },
    },
    h('option', { value: '', selected: !cur && !adding[key] }, values.length ? `Choose ${label.toLowerCase()}` : 'None yet, add one first'),
    values.map((v) => h('option', { value: v, selected: !adding[key] && v === cur }, v)),
    h('option', { value: ADD_TYPE, selected: adding[key] }, `+ ${addLabel}…`));
    const adder = adding[key]
      ? h('div', { class: 'inline-add' },
        h('input', {
          value: newValue[key], placeholder, autocapitalize: 'characters', 'aria-label': addLabel,
          oninput: (ev) => { newValue[key] = ev.target.value; },
        }),
        h('div', { class: 'grid2' },
          h('button', { type: 'button', class: 'btn', onclick: () => { adding[key] = false; paint(); } }, 'Cancel'),
          h('button', { type: 'button', class: 'btn primary', onclick: () => saveNewValue(key) }, 'Save')))
      : null;
    return h('div', { class: 'field' }, h('span', {}, label), select, adder);
  }

  function regInput() {
    return textInput('reg', {
      list: 'dl-reg', placeholder: 'ARB or PK-ARB', autocapitalize: 'characters', autocomplete: 'off',
      onblur: (ev) => { draft.reg = normalizeReg(ev.target.value); ev.target.value = draft.reg; },
    });
  }

  /** 24-hour UTC time typed as text ("0830" or "08:30"); the iPhone time picker would show local AM/PM. */
  function clockInput(key) {
    return h('input', {
      value: draft[key] ?? '', inputmode: 'numeric', placeholder: 'HH:MM', maxlength: 5, autocomplete: 'off', class: 'clock',
      oninput: (ev) => { draft[key] = ev.target.value.replace(/[^\d:.]/g, ''); ev.target.value = draft[key]; },
      onblur: (ev) => {
        const v = normalizeClock(ev.target.value);
        if (v == null) return; // left as typed; Save reports it
        draft[key] = v;
        ev.target.value = v;
        const d = durationFromTimes(draft.depTime, draft.arrTime);
        if (d != null) { setDuration(d); paint(); }
      },
    });
  }

  function soloHint() {
    return isSolo(draft) ? `Solo flight: logbook remarks show “${soloText(draft, state.stages)}”.` : '';
  }

  function personField() {
    const hint = h('p', { class: 'hint' }, soloHint());
    hint.hidden = !hint.textContent;
    const input = textInput('student', {
      list: 'dl-student', placeholder: draft.role === 'instructor' ? 'TAR. NAME' : 'NAME', autocapitalize: 'characters',
      oninput: (ev) => { draft.student = ev.target.value; hint.textContent = soloHint(); hint.hidden = !hint.textContent; },
    });
    return h('div', {}, field(personLabel(draft.role), input), hint);
  }

  async function save() {
    errors = [];
    for (const [key, field, label] of DURATIONS) {
      const v = current(key);
      if (v == null) errors.push(`${label} is not valid (minutes 0–59)`); else draft[field] = v;
    }
    if (draft.kind === 'sim') draft.reg = '';
    for (const k of ['reg', 'device', 'instructionType', 'from', 'to', 'student', 'aircraftType']) {
      draft[k] = String(draft[k] || '').trim();
    }
    for (const k of ['depTime', 'arrTime']) {
      const v = normalizeClock(draft[k]);
      if (v != null) draft[k] = v;
    }
    draft.reg = normalizeReg(draft.reg);
    for (const k of ['from', 'to']) draft[k] = draft[k].toUpperCase();
    draft.milesFlown = draft.milesFlown === '' || draft.milesFlown == null ? null : Number(draft.milesFlown);
    errors.push(...validateEntry(draft));
    if (errors.length) { paint(); window.scrollTo(0, 0); return; }
    try {
      await actions.dbCall((db) => putEntry(db, draft));
      await actions.refresh();
    } catch (err) {
      actions.toast(`Could not save: ${err.message}. The form still has your data, try saving again.`, { error: true, ms: 6000 });
      return;
    }
    actions.toast(isEdit ? 'Changes saved.' : 'Flight saved.');
    actions.navigate('#/');
  }

  async function remove() {
    if (!window.confirm('Delete this flight?')) return;
    try {
      await actions.dbCall((db) => deleteEntry(db, draft.id));
      await actions.refresh();
    } catch (err) {
      actions.toast(`Could not delete: ${err.message}`, { error: true, ms: 6000 });
      return;
    }
    actions.toast('Flight deleted.');
    actions.navigate('#/');
  }

  function build() {
    const isSim = draft.kind === 'sim';
    const flags = stageFlags(draft.stage);
    const roles = isSim ? ROLES.slice(0, 2) : ROLES;

    const header = h('header', { class: 'topbar' },
      h('a', { class: 'btn', href: '#/' }, icon.back(), 'Cancel'),
      h('h1', {}, isEdit ? 'Edit flight' : 'Log a flight'));

    const errorBox = errors.length
      ? h('div', { class: 'errors', role: 'alert' }, h('ul', {}, errors.map((e) => h('li', {}, e))))
      : null;

    const basics = h('section', { class: 'card stack' },
      sectionTitle('Flight', 'plane'),
      field('Date', textInput('date', { type: 'date', required: true })),
      segmented([['flight', 'Aircraft'], ['sim', 'Simulator']], draft.kind, (v) => {
        draft.kind = v;
        if (v === 'sim' && (draft.role === 'pic' || draft.role === 'copilot')) draft.role = 'instructor';
        matchInstruction();
        paint();
      }, 'Kind'),
      segmented(roles, draft.role, (v) => { draft.role = v; matchInstruction(); paint(); }, 'Role'),
      aircraftField(),
      isSim
        ? h('div', { class: 'stack' },
          listField('device', 'Simulator device', 'Add device', 'e.g. RB ARCHER'),
          listField('instructionType', 'Type of instruction', 'Add type of instruction', 'e.g. FI DUAL'))
        : field('Aircraft registration', regInput()),
      personField());

    const timeCard = h('section', { class: 'card stack' },
      sectionTitle('Route and time', 'route'),
      h('div', { class: 'grid2' },
        field('From', textInput('from', { autocapitalize: 'characters' })),
        field('To', textInput('to', { autocapitalize: 'characters' }))),
      h('div', { class: 'grid2' },
        field('Departure (UTC)', clockInput('depTime')),
        field('Arrival (UTC)', clockInput('arrTime'))),
      h('p', { class: 'hint' }, 'Optional. 24-hour UTC, e.g. 0130 or 01:30. Fill both to work out the duration.'),
      durInput('duration', 'Duration'));

    const countCard = h('section', { class: 'card' },
      sectionTitle('Takeoffs and landings', 'landing'),
      h('div', { class: 'grid2' }, stepper('toDay', 'TO Day'), stepper('ldgDay', 'LDG Day')),
      h('div', { class: 'grid2', style: 'margin-top:10px' }, stepper('toNight', 'TO Night'), stepper('ldgNight', 'LDG Night')),
      h('div', { style: 'margin-top:10px' }, stepper('instrAppr', 'Instr. approach')));

    const condCard = h('section', { class: 'card stack' },
      sectionTitle('Conditions', 'cloud'),
      durInput('hood', 'Hood (simulated)', { emphasis: flags.instrument, hint: flags.instrument ? 'Instrument stage: fill in the hood time' : null }),
      durInput('actual', 'Actual (IMC)'),
      durInput('xc', 'Cross-country'),
      durInput('night', 'Night'));

    const more = h('details', { class: 'card more', open: Boolean(draft.remarks || draft.officeRemark || draft.milesFlown || draft.flightNo) },
      h('summary', {}, 'Remarks and more'),
      h('div', { class: 'stack' },
        field('Remarks (personal logbook)', h('textarea', { oninput: (ev) => { draft.remarks = ev.target.value; } }, draft.remarks || '')),
        field('Office report remark', textInput('officeRemark', { placeholder: 'e.g. NF, XC, IF, CF' })),
        h('div', { class: 'grid2' },
          field('Miles flown', textInput('milesFlown', { inputmode: 'numeric' })),
          field('Flight no.', textInput('flightNo')))));

    const buttons = h('div', { class: 'save-bar' },
      h('button', { type: 'button', class: 'btn primary block', onclick: save }, isEdit ? 'Save changes' : 'Save flight'),
      isEdit ? h('button', { type: 'button', class: 'btn danger block', onclick: remove }, 'Delete flight') : null);

    return [header, errorBox || '', stageCard(), basics, timeCard, countCard, condCard, more, buttons,
      datalist('dl-reg', regs), datalist('dl-student', students)];
  }

  paint();
}
