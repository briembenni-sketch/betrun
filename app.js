'use strict';

// ---------- Gögn ----------
const STORE_KEY = 'betrun.v1';

const DAY_NAMES = ['Mánudagur', 'Þriðjudagur', 'Miðvikudagur', 'Fimmtudagur', 'Föstudagur', 'Laugardagur', 'Sunnudagur'];
const DAY_SHORT = ['Mán', 'Þri', 'Mið', 'Fim', 'Fös', 'Lau', 'Sun'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maí', 'jún', 'júl', 'ágú', 'sep', 'okt', 'nóv', 'des'];

// Vikan sem er fylgt alltaf (0 = mánudagur). Hægt að breyta í Stillingum.
const DEFAULT_PLAN = [
  { label: 'Rækt', train: true },
  { label: 'Rækt í Kór', train: true },
  { label: 'Rækt', train: true },
  { label: 'Rækt', train: true },
  { label: 'Frí', train: false },
  { label: 'Fótboltaleikur', train: true },
  { label: 'Recovery', train: true },
];

// Daglegir hakar. "train" birtist bara á æfingadögum.
const HABITS = [
  { key: 'train', label: 'Æfing', icon: '🏋️' },
  { key: 'creatine', label: 'Kreatín', icon: '💊' },
  { key: 'asta', label: 'ASTA', icon: '🔴' },
  { key: 'good', label: 'Góður dagur', icon: '☀️' },
];

const STREAKS = [
  { key: 'good', label: 'Góður dagur', icon: '🔥' },
  { key: 'creatine', label: 'Kreatín', icon: '💊' },
  { key: 'asta', label: 'ASTA', icon: '🔴' },
];

// Fljótlegir valkostir þegar degi er breytt eina viku.
const EXTRA_PRESETS = [
  { label: 'Fótboltaæfing', train: true },
  { label: 'Frí', train: false },
  { label: 'Veikur', train: false },
  { label: 'Ferðalag', train: false },
];

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY));
    if (raw && Array.isArray(raw.plan) && raw.days) {
      return withDefaults(raw);
    }
  } catch (_) { /* tóm eða skemmd gögn */ }
  return withDefaults({ plan: DEFAULT_PLAN.map(d => ({ ...d })), days: {} });
}

// overrides: breyttir dagar · programs: æfingaprógram (w0–w6 = venjuleg vika,
// d:YYYY-MM-DD = breyttur dagur) · notes: athugasemdir/tölur fyrir hvern dag.
function withDefaults(s) {
  s.overrides = s.overrides || {};
  s.programs = s.programs || {};
  s.notes = s.notes || {};
  return s;
}

let state = load();
const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(state));

// ---------- Dagsetningar ----------
const pad = n => String(n).padStart(2, '0');
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const weekday = d => (d.getDay() + 6) % 7; // 0 = mánudagur
const mondayOf = d => addDays(d, -weekday(d));

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 3 - ((t.getUTCDay() + 6) % 7));
  const firstThu = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((t - firstThu) / 864e5 - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
}

const fmt = d => `${d.getDate()}. ${MONTHS[d.getMonth()]}`;

// ---------- Rákir ----------
const isDone = (date, habit) => !!(state.days[keyOf(date)] || {})[habit];

// Rák telur samfellda daga aftur á bak. Ef ekki er búið að haka við í dag
// er talið frá gærdeginum, svo rákin "brotni" ekki fyrr en dagurinn er liðinn.
function streak(habit) {
  let d = today();
  if (!isDone(d, habit)) d = addDays(d, -1);
  let n = 0;
  while (isDone(d, habit)) { n++; d = addDays(d, -1); }
  return n;
}

// ---------- Teikning ----------
// Hakað er við daginn eftir (á morgnana er hakað fyrir gærdaginn), svo
// gærdagurinn er "dagurinn til að haka" og sjálfgefna vikan er vikan hans.
const fillDay = () => addDays(today(), -1);
const homeWeek = () => mondayOf(fillDay());
let weekStart = homeWeek();

const $ = id => document.getElementById(id);

function renderStreaks() {
  const t = today(), y = fillDay();
  $('streaks').innerHTML = STREAKS.map(s => {
    const n = streak(s.key);
    const secured = isDone(t, s.key) || isDone(y, s.key);
    return `<div class="streak ${secured ? 'is-done' : ''} ${s.key === 'good' ? 'is-main' : ''}">
      <span class="streak-icon">${s.icon}</span>
      <span class="streak-num">${n}</span>
      <span class="streak-label">${s.label}</span>
    </div>`;
  }).join('');
}

function renderWeek() {
  const t = today();
  const end = addDays(weekStart, 6);
  const fillKey = keyOf(fillDay());
  const isThisWeek = keyOf(weekStart) === keyOf(mondayOf(t));
  const isLastWeek = keyOf(weekStart) === keyOf(addDays(mondayOf(t), -7));
  $('weekTitle').textContent = isThisWeek ? `Þessi vika · vika ${isoWeek(weekStart)}`
    : isLastWeek ? `Síðasta vika · vika ${isoWeek(weekStart)}`
    : `Vika ${isoWeek(weekStart)}`;

  let trainPlanned = 0, trainDone = 0, goodDays = 0;
  const items = [];

  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i);
    const key = keyOf(date);
    const plan = planFor(date);
    const changed = !!state.overrides[key];
    const rec = state.days[key] || {};
    const future = date > t;
    const isToday = key === keyOf(t);

    if (plan.train) { trainPlanned++; if (rec.train) trainDone++; }
    if (rec.good) goodDays++;

    const habits = HABITS.filter(h => h.key !== 'train' || plan.train);
    const allDone = habits.every(h => rec[h.key]);
    const isFill = key === fillKey;
    const prog = programFor(date);

    items.push(`<li class="day ${isFill ? 'is-fill' : ''} ${isToday ? 'is-today' : ''} ${future ? 'is-future' : ''} ${plan.train ? '' : 'is-rest'} ${allDone && !future ? 'is-complete' : ''}">
      <div class="day-head">
        <div class="day-name">
          <span class="dn-long">${DAY_NAMES[i]}</span><span class="dn-short">${DAY_SHORT[i]}</span>
          <span class="day-date">${fmt(date)}</span>
          ${isFill ? `<span class="badge ${allDone ? 'badge-done' : ''}">${allDone ? 'Klárað ✓' : 'Haka við'}</span>` : ''}
          ${isToday ? '<span class="badge badge-today">Í dag</span>' : ''}
        </div>
        <button type="button" class="day-plan ${changed ? 'is-changed' : ''}" data-edit="${key}" aria-label="Breyta degi: ${escapeHtml(plan.label)}">
          ${escapeHtml(plan.label)}<span class="edit-hint">${changed ? 'breytt' : '✎'}</span>
        </button>
      </div>
      <div class="checks">
        ${habits.map(h => `<button type="button" class="check ${rec[h.key] ? 'on' : ''}"
            data-key="${key}" data-habit="${h.key}" ${future ? 'disabled' : ''} aria-pressed="${!!rec[h.key]}">
            <span class="check-icon">${h.icon}</span><span class="check-label">${h.key === 'train' ? escapeHtml(plan.label) : h.label}</span>
          </button>`).join('')}
      </div>
      ${plan.train ? `<button type="button" class="prog-btn" data-prog="${key}">
          <span>📋 Prógram</span>
          <span class="prog-meta">${prog.length ? `${prog.length} ${prog.length === 1 ? 'æfing' : 'æfingar'}` : 'Setja inn'}${state.notes[key] ? ' · 📝' : ''} ›</span>
        </button>` : ''}
    </li>`);
  }

  $('days').innerHTML = items.join('');
  $('weekSummary').textContent = `${fmt(weekStart)} – ${fmt(end)} · Æfingar ${trainDone}/${trainPlanned} · Góðir dagar ${goodDays}/7`;
  $('todayBtn').hidden = keyOf(weekStart) === keyOf(homeWeek());
}

function renderPlanEditor() {
  $('planEditor').innerHTML = state.plan.map((p, i) => `
    <div class="plan-row">
      <span class="plan-day">${DAY_SHORT[i]}</span>
      <input type="text" value="${escapeHtml(p.label)}" data-i="${i}" data-field="label" maxlength="30">
      <label class="plan-train"><input type="checkbox" data-i="${i}" data-field="train" ${p.train ? 'checked' : ''}> æfing</label>
    </div>`).join('');
}

function render() { renderStreaks(); renderWeek(); }

// Plan dagsins: breyting fyrir þessa dagsetningu, annars venjulega prógrammið.
function planFor(date) {
  return state.overrides[keyOf(date)] || state.plan[weekday(date)];
}

// Prógrammið fylgir vikudeginum (sama hverja viku). Breyttur dagur fær sitt eigið.
const progKey = date => state.overrides[keyOf(date)] ? `d:${keyOf(date)}` : `w${weekday(date)}`;
const programFor = date => state.programs[progKey(date)] || [];
const dateFromKey = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };

// ---------- Prógram fyrir hvert sesh ----------
let prog = null; // { key, date, pk, items, editing }

function openProgram(key) {
  const date = dateFromKey(key);
  const pk = progKey(date);
  const items = (state.programs[pk] || []).map(x => ({ ...x }));
  prog = { key, date, pk, items, editing: items.length === 0 };
  $('progTitle').textContent = `${DAY_NAMES[weekday(date)]} ${fmt(date)} · ${planFor(date).label}`;
  $('progScope').textContent = pk.startsWith('w')
    ? `Sama prógram alla ${DAY_NAMES[weekday(date)].toLowerCase().replace(/ur$/, 'a')}`
    : 'Prógram bara fyrir þennan dag';
  $('progNote').value = state.notes[key] || '';
  $('progNoteLabel').textContent = `Tölur og athugasemdir · ${fmt(date)}`;
  renderProgram();
  $('progSheet').hidden = false;
  requestAnimationFrame(() => $('progSheet').classList.add('open'));
}

function renderProgram() {
  const { items, editing } = prog;
  $('progEditBtn').textContent = editing ? 'Klára' : 'Breyta';
  if (editing) {
    $('progList').innerHTML = items.map((x, i) => `
      <li class="ex ex-edit">
        <input type="text" class="ex-name" data-i="${i}" data-f="name" value="${escapeHtml(x.name)}" placeholder="Æfing, t.d. Bekkpressa" maxlength="40">
        <input type="text" class="ex-detail" data-i="${i}" data-f="detail" value="${escapeHtml(x.detail)}" placeholder="3×8 · 80 kg" maxlength="30">
        <div class="ex-tools">
          <button type="button" data-move="${i}" data-dir="-1" aria-label="Færa upp" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" data-move="${i}" data-dir="1" aria-label="Færa niður" ${i === items.length - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" data-del="${i}" aria-label="Eyða">✕</button>
        </div>
      </li>`).join('') + `<li><button type="button" id="progAdd" class="add-btn">+ Bæta við æfingu</button></li>`;
  } else {
    $('progList').innerHTML = items.length
      ? items.map((x, i) => `<li class="ex"><span class="ex-num">${i + 1}</span><span class="ex-name-v">${escapeHtml(x.name)}</span><span class="ex-detail-v">${escapeHtml(x.detail)}</span></li>`).join('')
      : '<li class="empty">Ekkert prógram ennþá.</li>';
  }
}

function saveProgram() {
  const items = prog.items
    .map(x => ({ name: x.name.trim(), detail: x.detail.trim() }))
    .filter(x => x.name || x.detail);
  if (items.length) state.programs[prog.pk] = items; else delete state.programs[prog.pk];
  const note = $('progNote').value.trim();
  if (note) state.notes[prog.key] = note; else delete state.notes[prog.key];
  save();
}

function closeProgram() {
  saveProgram();
  $('progSheet').classList.remove('open');
  setTimeout(() => { $('progSheet').hidden = true; }, 180);
  prog = null;
  renderWeek();
}

// ---------- Breyta degi (bara þessa viku) ----------
let editing = null; // { key, date, label, train }

function openEditor(key) {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const cur = planFor(date);
  editing = { key, date, label: cur.label, train: cur.train };
  $('sheetTitle').textContent = `${DAY_NAMES[weekday(date)]} ${fmt(date)}`;
  $('sheetNormal').textContent = `Venjulega: ${state.plan[weekday(date)].label}`;
  $('sheetReset').hidden = !state.overrides[key];
  renderEditor();
  $('sheet').hidden = false;
  requestAnimationFrame(() => $('sheet').classList.add('open'));
}

function closeEditor() {
  $('sheet').classList.remove('open');
  setTimeout(() => { $('sheet').hidden = true; }, 180);
  editing = null;
}

function renderEditor() {
  const seen = new Set();
  const presets = [...state.plan, ...EXTRA_PRESETS].filter(p => {
    if (seen.has(p.label)) return false;
    seen.add(p.label);
    return true;
  });
  $('sheetPresets').innerHTML = presets.map(p =>
    `<button type="button" class="preset ${p.label === editing.label ? 'on' : ''}" data-label="${escapeHtml(p.label)}" data-train="${p.train}">${escapeHtml(p.label)}</button>`
  ).join('');
  $('sheetLabel').value = editing.label;
  $('sheetTrain').checked = editing.train;
}

function saveEditor() {
  const label = $('sheetLabel').value.trim() || editing.label;
  const train = $('sheetTrain').checked;
  const normal = state.plan[weekday(editing.date)];
  if (label === normal.label && train === normal.train) delete state.overrides[editing.key];
  else state.overrides[editing.key] = { label, train };
  save();
  closeEditor();
  render();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- Atburðir ----------
$('days').addEventListener('click', e => {
  const edit = e.target.closest('[data-edit]');
  if (edit) { openEditor(edit.dataset.edit); return; }
  const pb = e.target.closest('[data-prog]');
  if (pb) { openProgram(pb.dataset.prog); return; }
  const btn = e.target.closest('.check');
  if (!btn || btn.disabled) return;
  const { key, habit } = btn.dataset;
  const rec = state.days[key] || (state.days[key] = {});
  rec[habit] = !rec[habit];
  if (!Object.values(rec).some(Boolean)) delete state.days[key];
  save();
  if (navigator.vibrate) navigator.vibrate(10);
  render();
});

$('sheetPresets').addEventListener('click', e => {
  const p = e.target.closest('.preset');
  if (!p) return;
  editing.label = p.dataset.label;
  editing.train = p.dataset.train === 'true';
  renderEditor();
});
$('sheetLabel').addEventListener('input', e => { editing.label = e.target.value; });
$('sheetTrain').addEventListener('change', e => { editing.train = e.target.checked; });
$('sheetSave').addEventListener('click', saveEditor);
$('sheetCancel').addEventListener('click', closeEditor);
$('sheetBackdrop').addEventListener('click', closeEditor);
$('sheetReset').addEventListener('click', () => {
  delete state.overrides[editing.key];
  save();
  closeEditor();
  render();
});

$('progList').addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.f) prog.items[Number(el.dataset.i)][el.dataset.f] = el.value;
});
$('progList').addEventListener('click', e => {
  if (e.target.id === 'progAdd') {
    prog.items.push({ name: '', detail: '' });
    renderProgram();
    const names = $('progList').querySelectorAll('.ex-name');
    names[names.length - 1].focus();
    return;
  }
  const del = e.target.closest('[data-del]');
  if (del) { prog.items.splice(Number(del.dataset.del), 1); renderProgram(); return; }
  const mv = e.target.closest('[data-move]');
  if (mv) {
    const i = Number(mv.dataset.move), j = i + Number(mv.dataset.dir);
    [prog.items[i], prog.items[j]] = [prog.items[j], prog.items[i]];
    renderProgram();
  }
});
$('progEditBtn').addEventListener('click', () => {
  if (prog.editing) {
    saveProgram();
    prog.items = (state.programs[prog.pk] || []).map(x => ({ ...x }));
  }
  prog.editing = !prog.editing;
  renderProgram();
});
$('progClose').addEventListener('click', closeProgram);
$('progBackdrop').addEventListener('click', closeProgram);

$('prevWeek').addEventListener('click', () => { weekStart = addDays(weekStart, -7); renderWeek(); });
$('nextWeek').addEventListener('click', () => { weekStart = addDays(weekStart, 7); renderWeek(); });
$('todayBtn').addEventListener('click', () => { weekStart = homeWeek(); renderWeek(); });

$('planEditor').addEventListener('change', e => {
  const el = e.target;
  const i = Number(el.dataset.i);
  if (Number.isNaN(i)) return;
  if (el.dataset.field === 'label') state.plan[i].label = el.value.trim() || DEFAULT_PLAN[i].label;
  if (el.dataset.field === 'train') state.plan[i].train = el.checked;
  save();
  renderPlanEditor();
  render();
});

$('exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `betrun-afrit-${keyOf(today())}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});

$('importInput').addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.plan) || data.plan.length !== 7 || typeof data.days !== 'object') throw new Error();
    if (!confirm('Skipta út núverandi gögnum fyrir afritið?')) return;
    state = withDefaults(data);
    save();
    renderPlanEditor();
    render();
  } catch (_) {
    alert('Þetta afrit er ekki gilt.');
  } finally {
    e.target.value = '';
  }
});

// Ef appið er opið yfir miðnætti, eða opnað aftur seinna, uppfærist "í dag".
let lastDay = keyOf(today());
function refreshIfNewDay() {
  const k = keyOf(today());
  if (k !== lastDay) { lastDay = k; weekStart = homeWeek(); render(); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfNewDay(); });
setInterval(refreshIfNewDay, 60_000);

renderPlanEditor();
render();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
