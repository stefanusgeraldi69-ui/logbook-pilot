import { h, icon } from './dom.js';
import { newEntry, applyStage, validateEntry } from '../entry.js';
import { findStage, stageFlags } from '../stages.js';
import { durationFromTimes } from '../time.js';
import { putEntry, deleteEntry } from '../db.js';
import { fmtDuration } from './format.js';
import { resolveDuration } from './duration-field.js';

const ROLES = [['instructor', 'Instructor'], ['student', 'Student'], ['pic', 'PIC'], ['copilot', 'Co-Pilot']];

function uniqueRecent(entries, key) {
  const seen = new Set();
  const out = [];
  for (const e of [...entries].sort((a, b) => String(b.updatedAt || b.date).localeCompare(String(a.updatedAt || a.date)))) {
    const v = String(e[key] || '').trim();
    if (v && !seen.has(v.toUpperCase())) { seen.add(v.toUpperCase()); out.push(v); }
  }
  return out.slice(0, 40);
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
  const mode = state.settings.personalTimeFormat;
  const draft = initialDraft(state, route);
  if (!draft) {
    actions.toast('Penerbangan tidak ditemukan.', { error: true });
    actions.navigate('#/');
    return;
  }
  const isEdit = route.name === 'edit';
  const text = {
    duration: draft.durationMin ? fmtDuration(draft.durationMin, mode) : '',
    hood: draft.hoodMin ? fmtDuration(draft.hoodMin, mode) : '',
    actual: draft.actualMin ? fmtDuration(draft.actualMin, mode) : '',
    xc: draft.xcMin ? fmtDuration(draft.xcMin, mode) : '',
    night: draft.nightMin ? fmtDuration(draft.nightMin, mode) : '',
  };
  // Exact minutes behind each duration field; the text may be a rounded decimal display.
  const mins = { duration: draft.durationMin, hood: draft.hoodMin, actual: draft.actualMin, xc: draft.xcMin, night: draft.nightMin };
  const showMin = (key, min) => { mins[key] = min; text[key] = min ? fmtDuration(min, mode) : ''; };
  let pickerOpen = !draft.stage && !isEdit;
  let query = '';
  let errors = [];

  const regs = uniqueRecent(state.entries, 'reg');
  const devices = uniqueRecent(state.entries, 'device');
  const students = uniqueRecent(state.entries, 'student');
  const instrTypes = [...new Set(['FI DUAL', ...uniqueRecent(state.entries, 'instructionType')])];

  function paint() {
    const y = window.scrollY;
    root.replaceChildren(...build());
    window.scrollTo(0, y);
  }

  const current = (key) => resolveDuration(text[key], mins[key], mode);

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

  function chooseStage(stage) {
    Object.assign(draft, applyStage(draft, stage));
    showMin('duration', draft.durationMin);
    showMin('xc', draft.xcMin);
    showMin('night', draft.nightMin);
    pickerOpen = false;
    paint();
  }

  function stagePicker() {
    const q = query.trim().toUpperCase();
    const results = state.stages
      .filter((s) => !q || s.code.toUpperCase().startsWith(q) || s.name.toUpperCase().includes(q))
      .slice(0, 30);
    const input = h('input', {
      class: 'input', type: 'search', placeholder: 'Cari stage, misal AS1 atau CC27', value: query,
      autocapitalize: 'characters', autocomplete: 'off', 'aria-label': 'Cari stage',
      oninput: (ev) => {
        query = ev.target.value;
        list.replaceChildren(...resultButtons());
      },
    });
    const resultButtons = () => {
      const qq = query.trim().toUpperCase();
      return state.stages
        .filter((s) => !qq || s.code.toUpperCase().startsWith(qq) || s.name.toUpperCase().includes(qq))
        .slice(0, 30)
        .map((s) => h('button', { type: 'button', onclick: () => chooseStage(s) },
          h('b', {}, s.code),
          h('span', {}, s.name, h('br'), h('small', {}, `${s.kind === 'sim' ? 'Simulator' : 'Flight'} · ${fmtDuration(s.durationMin, mode)} · ${s.typeTraining}`))));
    };
    const list = h('div', { class: 'picker-results' }, results.length ? resultButtons() : []);
    setTimeout(() => { if (!isEdit) input.focus(); }, 0);
    return h('div', {}, input, list);
  }

  function stageCard() {
    const stage = findStage(state.stages, draft.stage);
    if (pickerOpen) return h('section', { class: 'card' }, h('h2', {}, 'Stage'), stagePicker());
    return h('section', { class: 'card' },
      h('div', { class: 'chosen' },
        h('div', {},
          h('b', {}, draft.stage || 'Tanpa stage'),
          h('div', { class: 'hint' }, stage ? `${stage.name} · ${stage.typeTraining}` : (draft.stage ? 'Stage tidak ada di daftar' : ''))),
        h('button', { type: 'button', class: 'btn', onclick: () => { pickerOpen = true; query = ''; paint(); } }, 'Ganti')));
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

  function durInput(key, attrs = {}) {
    return h('input', {
      value: text[key], inputmode: 'decimal', placeholder: mode === 'decimal' ? '0.0' : '0:00',
      oninput: (ev) => { text[key] = ev.target.value; }, ...attrs,
    });
  }

  function stepper(key, label) {
    const out = h('output', {}, draft[key] == null ? '–' : String(draft[key]));
    const set = (v) => { draft[key] = v; out.textContent = v == null ? '–' : String(v); };
    return h('div', { class: 'field' }, h('span', {}, label),
      h('div', { class: 'stepper' },
        h('button', { type: 'button', 'aria-label': `Kurangi ${label}`, onclick: () => set(draft[key] == null || draft[key] <= 0 ? null : draft[key] - 1) }, '−'),
        out,
        h('button', { type: 'button', 'aria-label': `Tambah ${label}`, onclick: () => set((draft[key] ?? 0) + 1) }, '+')));
  }

  function aircraftSelect() {
    const types = [...state.settings.aircraftTypes];
    if (draft.aircraftType && !types.some((t) => t.type === draft.aircraftType)) types.push({ type: draft.aircraftType, engine: draft.engine });
    return h('select', {
      onchange: (ev) => {
        const t = types.find((x) => x.type === ev.target.value);
        draft.aircraftType = ev.target.value;
        draft.engine = t?.engine || 'SE';
        paint();
      },
    },
    h('option', { value: '', selected: !draft.aircraftType }, 'Pilih tipe pesawat'),
    types.map((t) => h('option', { value: t.type, selected: t.type === draft.aircraftType }, `${t.type} (${t.engine})`)));
  }

  function onTimes(key) {
    return (ev) => {
      draft[key] = ev.target.value;
      const d = durationFromTimes(draft.depTime, draft.arrTime);
      if (d != null) { setDuration(d); paint(); }
    };
  }

  async function save() {
    errors = [];
    const parsed = {};
    for (const [key, field, label] of [['duration', 'durationMin', 'Durasi'], ['hood', 'hoodMin', 'Hood'], ['actual', 'actualMin', 'Actual'], ['xc', 'xcMin', 'Cross-country'], ['night', 'nightMin', 'Night']]) {
      const v = current(key);
      if (v == null) errors.push(`${label} tidak valid: "${String(text[key]).trim()}"`); else parsed[field] = v;
    }
    Object.assign(draft, parsed);
    if (draft.kind === 'sim') draft.reg = '';
    for (const k of ['reg', 'device', 'instructionType', 'from', 'to', 'student', 'aircraftType']) {
      draft[k] = String(draft[k] || '').trim();
    }
    for (const k of ['reg', 'from', 'to']) draft[k] = draft[k].toUpperCase();
    draft.milesFlown = draft.milesFlown === '' || draft.milesFlown == null ? null : Number(draft.milesFlown);
    errors.push(...validateEntry(draft));
    if (errors.length) { paint(); window.scrollTo(0, 0); return; }
    try {
      await actions.dbCall((db) => putEntry(db, draft));
      await actions.refresh();
    } catch (err) {
      actions.toast(`Gagal menyimpan: ${err.message}. Data di form masih ada, coba simpan lagi.`, { error: true, ms: 6000 });
      return;
    }
    actions.toast(isEdit ? 'Perubahan disimpan.' : 'Penerbangan disimpan.');
    actions.navigate('#/');
  }

  async function remove() {
    if (!window.confirm('Hapus penerbangan ini?')) return;
    try {
      await actions.dbCall((db) => deleteEntry(db, draft.id));
      await actions.refresh();
    } catch (err) {
      actions.toast(`Gagal menghapus: ${err.message}`, { error: true, ms: 6000 });
      return;
    }
    actions.toast('Penerbangan dihapus.');
    actions.navigate('#/');
  }

  function build() {
    const isSim = draft.kind === 'sim';
    const flags = stageFlags(draft.stage);
    const roles = isSim ? ROLES.slice(0, 2) : ROLES;

    const header = h('header', { class: 'topbar' },
      h('a', { class: 'btn', href: '#/' }, icon.back(), 'Batal'),
      h('h1', {}, isEdit ? 'Ubah penerbangan' : 'Catat penerbangan'));

    const errorBox = errors.length
      ? h('div', { class: 'errors', role: 'alert' }, h('ul', {}, errors.map((e) => h('li', {}, e))))
      : null;

    const basics = h('section', { class: 'card stack' },
      field('Tanggal', textInput('date', { type: 'date', required: true })),
      segmented([['flight', 'Terbang'], ['sim', 'Simulator']], draft.kind, (v) => {
        draft.kind = v;
        if (v === 'sim' && (draft.role === 'pic' || draft.role === 'copilot')) draft.role = 'instructor';
        paint();
      }, 'Jenis'),
      segmented(roles, draft.role, (v) => { draft.role = v; paint(); }, 'Peran'),
      field('Tipe pesawat', aircraftSelect()),
      isSim
        ? h('div', { class: 'grid2' },
          field('Device simulator', textInput('device', { list: 'dl-device', placeholder: 'Misal RB ARCHER', autocapitalize: 'characters' })),
          field('Type of instruction', textInput('instructionType', { list: 'dl-instr', placeholder: 'FI DUAL', autocapitalize: 'characters' })))
        : field('Reg. pesawat', textInput('reg', { list: 'dl-reg', placeholder: 'PK-ARB', autocapitalize: 'characters' })),
      field('Siswa / 2nd pilot', textInput('student', { list: 'dl-student', placeholder: 'TAR. NAMA', autocapitalize: 'characters' })));

    const timeCard = h('section', { class: 'card stack' },
      h('div', { class: 'grid2' },
        field('From', textInput('from', { autocapitalize: 'characters' })),
        field('To', textInput('to', { autocapitalize: 'characters' }))),
      h('div', { class: 'grid2' },
        field('Jam berangkat (opsional)', textInput('depTime', { type: 'time', onchange: onTimes('depTime') })),
        field('Jam tiba (opsional)', textInput('arrTime', { type: 'time', onchange: onTimes('arrTime') }))),
      field(mode === 'decimal' ? 'Durasi (jam, misal 1.0)' : 'Durasi (jam:menit)', durInput('duration')));

    const countCard = h('section', { class: 'card' },
      h('h2', {}, 'Takeoff dan landing'),
      h('div', { class: 'grid2' }, stepper('toDay', 'TO Day'), stepper('ldgDay', 'LDG Day')),
      h('div', { class: 'grid2', style: 'margin-top:10px' }, stepper('toNight', 'TO Night'), stepper('ldgNight', 'LDG Night')),
      h('div', { style: 'margin-top:10px' }, stepper('instrAppr', 'Instr. approach')));

    const condCard = h('section', { class: 'card stack' },
      h('h2', {}, 'Kondisi'),
      h('div', { class: 'grid2' },
        field('Hood (simulated)', durInput('hood', { class: flags.instrument ? 'emphasis' : null }),
          flags.instrument ? h('p', { class: 'hint' }, 'Isi waktu hood') : null),
        field('Actual (IMC)', durInput('actual'))),
      h('div', { class: 'grid2' },
        field('Cross-country', durInput('xc')),
        field('Night', durInput('night'))));

    const more = h('details', { class: 'card more', open: Boolean(draft.remarks || draft.officeRemark || draft.milesFlown || draft.flightNo) },
      h('summary', {}, 'Remarks dan lainnya'),
      h('div', { class: 'stack' },
        field('Remarks (logbook pribadi)', h('textarea', { oninput: (ev) => { draft.remarks = ev.target.value; } }, draft.remarks || '')),
        field('Remark laporan kantor', textInput('officeRemark', { placeholder: 'Misal NF, XC, IF, CF' })),
        h('div', { class: 'grid2' },
          field('Miles flown', textInput('milesFlown', { inputmode: 'numeric' })),
          field('Flight no.', textInput('flightNo')))));

    const buttons = h('div', { class: 'stack' },
      h('button', { type: 'button', class: 'btn primary block', onclick: save }, isEdit ? 'Simpan perubahan' : 'Simpan penerbangan'),
      isEdit ? h('button', { type: 'button', class: 'btn danger block', onclick: remove }, 'Hapus penerbangan') : null);

    return [header, errorBox || '', stageCard(), basics, timeCard, countCard, condCard, more, buttons,
      datalist('dl-reg', regs), datalist('dl-device', devices), datalist('dl-student', students), datalist('dl-instr', instrTypes)];
  }

  paint();
}
