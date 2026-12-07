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

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY));
    if (raw && Array.isArray(raw.plan) && raw.days) return raw;
  } catch (_) { /* tóm eða skemmd gögn */ }
  return { plan: DEFAULT_PLAN.map(d => ({ ...d })), days: {} };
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
let weekStart = mondayOf(today());

const $ = id => document.getElementById(id);

function renderStreaks() {
  const t = today();
  $('streaks').innerHTML = STREAKS.map(s => {
    const n = streak(s.key);
    const doneToday = isDone(t, s.key);
    return `<div class="streak ${doneToday ? 'is-done' : ''} ${s.key === 'good' ? 'is-main' : ''}">
      <span class="streak-icon">${s.icon}</span>
      <span class="streak-num">${n}</span>
      <span class="streak-label">${s.label}</span>
    </div>`;
  }).join('');
}

function renderWeek() {
  const t = today();
  const end = addDays(weekStart, 6);
  const isThisWeek = keyOf(weekStart) === keyOf(mondayOf(t));
  $('weekTitle').textContent = isThisWeek
    ? `Þessi vika · vika ${isoWeek(weekStart)}`
    : `Vika ${isoWeek(weekStart)}`;

  let trainPlanned = 0, trainDone = 0, goodDays = 0;
  const items = [];

  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i);
    const key = keyOf(date);
    const plan = state.plan[i];
    const rec = state.days[key] || {};
    const future = date > t;
    const isToday = key === keyOf(t);

    if (plan.train) { trainPlanned++; if (rec.train) trainDone++; }
    if (rec.good) goodDays++;

    const habits = HABITS.filter(h => h.key !== 'train' || plan.train);
    const allDone = habits.every(h => rec[h.key]);

    items.push(`<li class="day ${isToday ? 'is-today' : ''} ${future ? 'is-future' : ''} ${plan.train ? '' : 'is-rest'} ${allDone && !future ? 'is-complete' : ''}">
      <div class="day-head">
        <div class="day-name">
          <span class="dn-long">${DAY_NAMES[i]}</span><span class="dn-short">${DAY_SHORT[i]}</span>
          <span class="day-date">${fmt(date)}</span>
          ${isToday ? '<span class="badge">Í dag</span>' : ''}
        </div>
        <div class="day-plan">${escapeHtml(plan.label)}</div>
      </div>
      <div class="checks">
        ${habits.map(h => `<button type="button" class="check ${rec[h.key] ? 'on' : ''}"
            data-key="${key}" data-habit="${h.key}" ${future ? 'disabled' : ''} aria-pressed="${!!rec[h.key]}">
            <span class="check-icon">${h.icon}</span><span class="check-label">${h.key === 'train' ? escapeHtml(plan.label) : h.label}</span>
          </button>`).join('')}
      </div>
    </li>`);
  }

  $('days').innerHTML = items.join('');
  $('weekSummary').textContent = `${fmt(weekStart)} – ${fmt(end)} · Æfingar ${trainDone}/${trainPlanned} · Góðir dagar ${goodDays}/7`;
  $('todayBtn').hidden = isThisWeek;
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

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- Atburðir ----------
$('days').addEventListener('click', e => {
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

$('prevWeek').addEventListener('click', () => { weekStart = addDays(weekStart, -7); renderWeek(); });
$('nextWeek').addEventListener('click', () => { weekStart = addDays(weekStart, 7); renderWeek(); });
$('todayBtn').addEventListener('click', () => { weekStart = mondayOf(today()); renderWeek(); });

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
    state = data;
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
  if (k !== lastDay) { lastDay = k; weekStart = mondayOf(today()); render(); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfNewDay(); });
setInterval(refreshIfNewDay, 60_000);

renderPlanEditor();
render();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
