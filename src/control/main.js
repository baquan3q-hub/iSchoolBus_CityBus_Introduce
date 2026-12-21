// Laptop panel: picks modes and steps, drives the transport, the camera and the clock of the TV window, shows the
// presenter notes (phao) and the switches. It holds no tour state of its own: it renders the last 'state' the TV sent.
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import './control.css';
import { send, onMessage } from '../sync.js';
import { listFor } from '../tour.js';
import { CHAPTERS, STEPS, stepDur, chapterStart } from '../data/steps.js';
import { ROLES, ROLE } from '../data/roles.js';
import { SCENARIOS } from '../data/scenarios.js';
import { SETUP } from '../data/setup.js';
import { PLACES } from '../data/places.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad2 = (n) => String(n).padStart(2, '0');
const mmss = (s) => `${Math.floor(s / 60)}:${pad2(Math.floor(s % 60))}`;
const hhmm = (h) => `${pad2(Math.floor(h))}:${pad2(Math.floor((h % 1) * 60 + 1e-6))}`;
const $ = (sel, root = document) => root.querySelector(sel);

const MODES = [
  ['quytrinh', 'Quy trình'], ['khampha', 'Khám phá'], ['vai', 'Theo vai'], ['tinhhuong', 'Tình huống'], ['thietlap', 'Thiết lập'],
];
const TOGGLES = [
  ['subs', 'Phụ đề'], ['voice', 'Giọng đọc'], ['music', 'Nhạc nền'], ['sfx', 'Hiệu ứng âm thanh'], ['mute', 'Tắt tiếng'],
  ['flows', 'Luồng thông tin'], ['labels', 'Nhãn địa điểm'], ['ui', 'Ảnh hệ thống'], ['hud', 'Chữ trên TV (HUD)'],
  ['idle', 'Chế độ chờ 60 s'], ['sign', 'Biển tên trường'],
];
const HOURS = [[6, '06:00'], [6.75, '06:45'], [9.5, '09:30'], [12, '12:00'], [16.5, '16:30'], [17.75, '17:45']];

document.getElementById('app').innerHTML = `
<header>
  <div class="brand"><img src="logos/Logo_Liberal-Goc.svg" alt="Liberal"><span></span><img src="logos/iSchoolBus_logo_color_1024.png" alt="iSchoolBus"></div>
  <h1>City SchoolBus · Bảng điều khiển</h1>
  <div id="conn" class="conn">Chưa thấy màn TV</div>
  <button id="openTv" class="btn">Mở màn TV</button>
</header>
<main>
  <section class="col left">
    <nav id="tabs">${MODES.map(([id, n]) => `<button data-tab="${id}">${n}</button>`).join('')}</nav>
    <div id="list" class="list"></div>
  </section>
  <section class="col mid">
    <div class="now"><div id="nowMode" class="nowmode"></div><div id="nowTitle" class="nowtitle">…</div></div>
    <div class="transport">
      <button data-cmd="restart" title="Về đầu (R)">⏮</button>
      <button data-cmd="prev" title="Lùi (←)">◀</button>
      <button data-cmd="toggle" id="playBtn" class="big" title="Chạy / dừng (Space)">▶</button>
      <button data-cmd="next" title="Tới (→)">▶▶</button>
      <div class="speed">${[0.5, 1, 2].map((v) => `<button data-speed="${v}">${String(v).replace('.', ',')}×</button>`).join('')}</div>
    </div>
    <div class="scrub" id="scrub"><div class="track"><i id="scrubFill"></i></div><div id="ticks" class="ticks"></div><b id="scrubHead"></b></div>
    <div class="times"><span id="tNow">0:00</span><span id="tStep"></span><span id="tTotal">0:00</span></div>
    <div class="cam">
      <div id="pad" class="pad"><span>Kéo để xoay · cuộn để phóng</span></div>
      <div class="cambtns">
        <button data-pan="0,0.18" title="Tiến">↑</button>
        <button data-pan="-0.18,0" title="Trái">←</button>
        <button data-pan="0.18,0" title="Phải">→</button>
        <button data-pan="0,-0.18" title="Lùi">↓</button>
        <button data-zoom="0.8" title="Phóng to">＋</button>
        <button data-zoom="1.25" title="Thu nhỏ">－</button>
        <button id="camHome" class="wide" title="Đưa camera về góc dựng sẵn của cảnh đang chạy">↺ Về góc cảnh</button>
        <div id="camState" class="camstate"></div>
      </div>
    </div>
    <div class="hour">
      <div class="lbl">Giờ trong ngày <b id="hourNow">--:--</b></div>
      <div class="hbtns"><button data-hour="auto" class="auto">Tự động</button>${HOURS.map(([h, t]) => `<button data-hour="${h}">${t}</button>`).join('')}</div>
      <input id="hourRange" type="range" min="5.6" max="18.6" step="0.05" value="9.5">
    </div>
  </section>
  <section class="col right">
    <div class="phao">
      <h2>Phao người dẫn</h2>
      <div id="phaoBody"></div>
    </div>
    <div class="switches">
      <h2>Công tắc</h2>
      <div class="qual"><span>Chất lượng</span><button data-q="high">Cao</button><button data-q="mid">Vừa</button></div>
      ${TOGGLES.map(([k, n]) => `<label class="sw"><input type="checkbox" data-t="${k}"><i></i>${n}</label>`).join('')}
    </div>
    <div id="perf" class="perf"></div>
  </section>
</main>`;

let S = null, lastSeen = 0, tab = 'quytrinh', listKey = null, tabTouched = 0;

// ---------- left: tabs and lists ----------
function stepRow(s, i, extra = '') {
  return `<button class="item" data-goto="${i}" data-id="${s.id}"><b>${extra || pad2(i + 1)}</b><span>${esc(s.title)}</span></button>`;
}
function renderList() {
  const el = $('#list');
  const curMode = S?.mode, curArg = S?.arg;
  let html = '';
  if (tab === 'quytrinh') {
    for (const c of CHAPTERS) {
      html += `<div class="chap"><button class="chapbtn" data-chapter="${c.id}"><b>${c.id}</b>${esc(c.name)}</button>`;
      STEPS.forEach((s, i) => { if (s.ch === c.id) html += stepRow(s, i).replace('data-goto', `data-mode="quytrinh" data-goto`); });
      html += '</div>';
    }
  } else if (tab === 'khampha') {
    html += `<button class="item place" data-place=""><b>◎</b><span>Toàn cảnh</span></button>`;
    for (const [id, p] of Object.entries(PLACES)) html += `<button class="item place" data-place="${id}"><b>•</b><span>${esc(p.name)}<small>${esc(p.text)}</small></span></button>`;
  } else if (tab === 'vai') {
    for (const r of ROLES) {
      const open = curMode === 'vai' && (curArg || 'ph') === r.id;
      html += `<button class="item role${open ? ' open' : ''}" data-role="${r.id}"><b style="background:${r.color}"></b><span>${esc(r.name)}<small>${esc(r.line)}</small></span></button>`;
      if (open) listFor('vai', r.id).forEach((s, i) => { html += `<div class="sub">${stepRow(s, i, pad2(STEPS.indexOf(s) + 1))}</div>`; });
    }
  } else if (tab === 'tinhhuong') {
    for (const k of SCENARIOS) html += `<button class="item scen" data-scen="${k.id}"><b>${k.id}</b><span>${esc(k.name)}${k.web ? '<em>chỉ trên web</em>' : `<small>Bước ${pad2(STEPS.findIndex((s) => s.id === k.ref) + 1)} của quy trình</small>`}</span></button>`;
  } else if (tab === 'thietlap') {
    SETUP.forEach((s, i) => { html += stepRow(s, i).replace('data-goto', 'data-mode="thietlap" data-goto'); });
  }
  el.innerHTML = html;
  listKey = `${tab}|${curMode}|${curArg}`;
  markActive();
}
function markActive() {
  const el = $('#list');
  el.querySelectorAll('.active').forEach((b) => b.classList.remove('active'));
  if (!S) return;
  if (tab === S.mode && tab !== 'khampha' && tab !== 'tinhhuong') {
    const rows = [...el.querySelectorAll('[data-goto]')];
    const b = rows.find((r) => +r.dataset.goto === S.i);
    if (b) { b.classList.add('active'); if (b._seen !== S.i) { b.scrollIntoView({ block: 'nearest' }); b._seen = S.i; } }
  }
  if (S.mode === 'khampha' && tab === 'khampha') el.querySelector(`[data-place="${S.arg || ''}"]`)?.classList.add('active');
  if (S.mode === 'tinhhuong' && tab === 'tinhhuong') el.querySelector(`[data-scen="${S.arg || 'K1'}"]`)?.classList.add('active');
  if (S.mode === 'vai' && tab === 'vai') el.querySelector(`[data-role="${S.arg || 'ph'}"]`)?.classList.add('active');
}
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  tab = b.dataset.tab; tabTouched = performance.now(); paintTabs(); renderList();
});
function paintTabs() { document.querySelectorAll('#tabs button').forEach((b) => { b.classList.toggle('on', b.dataset.tab === tab); b.classList.toggle('live', b.dataset.tab === S?.mode); }); }

$('#list').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.chapter) { send('cmd', { action: 'chapter', ch: +d.chapter }); return; }
  if (d.place !== undefined) { send('place', { id: d.place || null }); return; }
  if (d.role) { if (!(S?.mode === 'vai' && (S.arg || 'ph') === d.role)) send('mode', { mode: 'vai', arg: d.role }); return; }
  if (d.scen) { send('mode', { mode: 'tinhhuong', arg: d.scen }); return; }
  if (d.goto !== undefined) {
    const want = d.mode || tab;
    if (S?.mode !== want && want !== 'vai') send('mode', { mode: want });
    send('cmd', { action: 'goto', i: +d.goto });
    send('cmd', { action: 'play' });
  }
});

// ---------- middle: transport, scrub, camera, hour ----------
document.querySelector('.transport').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cmd) send('cmd', { action: b.dataset.cmd });
  if (b.dataset.speed) send('speed', { v: +b.dataset.speed });
});

function curList() { return S ? listFor(S.mode, S.arg) : STEPS; }
function offsets(list) { const o = []; let a = 0; for (const s of list) { o.push(a); a += stepDur(s); } return { o, total: a }; }

const scrub = $('#scrub');
function seekAt(clientX) {
  if (!S) return;
  const r = scrub.getBoundingClientRect();
  const k = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
  send('seek', { T: k * (S.total || 1) });
}
let scrubbing = false;
scrub.addEventListener('pointerdown', (e) => { scrubbing = true; scrub.setPointerCapture(e.pointerId); seekAt(e.clientX); });
scrub.addEventListener('pointermove', (e) => { if (scrubbing) seekAt(e.clientX); });
scrub.addEventListener('pointerup', () => { scrubbing = false; });
scrub.addEventListener('pointercancel', () => { scrubbing = false; });

function renderTicks() {
  const list = curList(), { o, total } = offsets(list);
  let html = '';
  if (S?.mode === 'quytrinh') {
    for (const c of CHAPTERS) { const i = chapterStart(c.id); html += `<span class="tk ch" style="left:${(o[i] / total) * 100}%"><em>${c.id}</em></span>`; }
  } else if (list.length > 1) {
    list.forEach((s, i) => { if (i) html += `<span class="tk" style="left:${(o[i] / total) * 100}%"></span>`; });
  }
  $('#ticks').innerHTML = html;
}

const pad = $('#pad');
let padDrag = null;
pad.addEventListener('pointerdown', (e) => { padDrag = { x: e.clientX, y: e.clientY }; pad.setPointerCapture(e.pointerId); pad.classList.add('drag'); });
pad.addEventListener('pointermove', (e) => {
  if (!padDrag) return;
  const dx = e.clientX - padDrag.x, dy = e.clientY - padDrag.y;
  padDrag = { x: e.clientX, y: e.clientY };
  if (e.shiftKey || e.buttons === 2) send('cam', { op: 'pan', dx: -dx / 300, dz: dy / 300 });
  else send('cam', { op: 'orbit', daz: -dx * 0.35, del: dy * 0.22 });
});
const padUp = () => { padDrag = null; pad.classList.remove('drag'); };
pad.addEventListener('pointerup', padUp); pad.addEventListener('pointercancel', padUp);
pad.addEventListener('contextmenu', (e) => e.preventDefault());
pad.addEventListener('wheel', (e) => { e.preventDefault(); send('cam', { op: 'zoom', f: Math.exp(e.deltaY * 0.0014) }); }, { passive: false });
document.querySelector('.cambtns').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.pan) { const [dx, dz] = b.dataset.pan.split(',').map(Number); send('cam', { op: 'pan', dx, dz }); }
  if (b.dataset.zoom) send('cam', { op: 'zoom', f: +b.dataset.zoom });
  if (b.id === 'camHome') send('cam', { op: 'home' });
});

document.querySelector('.hbtns').addEventListener('click', (e) => {
  const b = e.target.closest('[data-hour]'); if (!b) return;
  send('hour', { h: b.dataset.hour === 'auto' ? null : +b.dataset.hour });
});
$('#hourRange').addEventListener('input', (e) => send('hour', { h: +e.target.value }));

// ---------- right: phao, switches, perf ----------
document.querySelector('.switches').addEventListener('change', (e) => {
  const k = e.target.dataset.t; if (!k) return;
  send('toggle', { key: k, value: e.target.checked });
});
document.querySelector('.qual').addEventListener('click', (e) => {
  const b = e.target.closest('[data-q]'); if (b) send('toggle', { key: 'quality', value: b.dataset.q });
});

let phaoKey = null;
function renderPhao() {
  const list = curList(), s = list[S.i];
  const key = `${S.mode}:${S.arg}:${S.i}`;
  if (key === phaoKey) return;
  phaoKey = key;
  if (!s) { $('#phaoBody').innerHTML = ''; return; }
  const ph = s.phao;
  let html = '';
  if (s.kind === 'explore') {
    const pl = PLACES[S.arg];
    html += `<div class="ph-title">${esc(pl ? pl.name : 'Toàn cảnh')}</div><p class="ph-say">${esc(pl ? pl.text : 'Kéo để xoay, cuộn để phóng. Chọn địa điểm ở cột trái để bay tới.')}</p>`;
  } else {
    html += `<div class="ph-title">${esc(s.title)}</div>`;
    if (s.text) html += `<div class="ph-lb">Lời dẫn</div><p class="ph-text">${esc(s.text)}</p>`;
    if (ph?.say) html += `<div class="ph-lb ok">Nói được</div><p class="ph-say">${esc(ph.say)}</p>`;
    if (ph?.avoid) html += `<div class="ph-lb no">Không nói</div><p class="ph-avoid">${esc(ph.avoid)}</p>`;
    if (!ph) html += '<p class="ph-none">Bước này chưa có ghi chú riêng.</p>';
    if (s.roles?.length) html += `<div class="ph-roles">${s.roles.map((r) => `<span style="--c:${ROLE[r]?.color}">${esc(ROLE[r]?.name)}</span>`).join('')}</div>`;
  }
  $('#phaoBody').innerHTML = html;
}

// ---------- state from the TV ----------
const MODE_NAME = Object.fromEntries(MODES);
function render() {
  const conn = $('#conn'), live = S && performance.now() - lastSeen < 1500;
  conn.textContent = live ? 'Đã kết nối màn TV' : 'Chưa thấy màn TV';
  conn.classList.toggle('on', !!live);
  if (!S) return;

  // follow the TV's mode unless the presenter is browsing another tab right now
  if (S.mode !== tab && performance.now() - tabTouched > 8000) tab = S.mode;
  paintTabs();
  if (listKey !== `${tab}|${S.mode}|${S.arg}`) { renderList(); renderTicks(); } else markActive();

  const list = curList(), s = list[S.i];
  let small = MODE_NAME[S.mode];
  if (S.mode === 'quytrinh' && s) small += ` · Chương ${s.ch} · Bước ${S.i + 1}/${S.n}`;
  else if (S.mode === 'vai') small += ` · ${ROLE[S.arg || 'ph']?.name} · ${S.i + 1}/${S.n}`;
  else if (S.mode === 'thietlap') small += ` · Bước ${S.i + 1}/${S.n}`;
  $('#nowMode').textContent = small;
  $('#nowTitle').textContent = s ? (s.kind === 'explore' ? (PLACES[S.arg]?.name || 'Toàn cảnh') : s.title) : '';

  $('#playBtn').textContent = S.playing ? '⏸' : '▶';
  $('#playBtn').classList.toggle('on', S.playing);
  document.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('on', +b.dataset.speed === S.speed));

  const { o } = offsets(list);
  const T = (o[S.i] || 0) + S.t, total = S.total || 1;
  $('#scrubFill').style.width = `${(T / total) * 100}%`;
  $('#scrubHead').style.left = `${(T / total) * 100}%`;
  $('#tNow').textContent = mmss(T);
  $('#tTotal').textContent = S.mode === 'khampha' ? '∞' : mmss(total);
  $('#tStep').textContent = `bước ${mmss(S.t)} / ${mmss(S.dur)}${S.ended ? ' · đã hết' : ''}`;
  $('#camState').textContent = S.free ? 'Camera tự do' : 'Camera theo bước';
  $('#camState').classList.toggle('free', S.free);

  $('#hourNow').textContent = hhmm(S.hour);
  document.querySelectorAll('[data-hour]').forEach((b) => b.classList.toggle('on', b.dataset.hour === 'auto' ? S.hourOverride === null : +b.dataset.hour === S.hourOverride));
  const hr = $('#hourRange'); if (document.activeElement !== hr) hr.value = S.hourOverride ?? S.hour;

  for (const inp of document.querySelectorAll('[data-t]')) inp.checked = !!S.toggles[inp.dataset.t];
  document.querySelectorAll('[data-q]').forEach((b) => b.classList.toggle('on', b.dataset.q === (S.toggles.quality === 'mid' ? 'mid' : 'high')));
  renderPhao();

  const perf = $('#perf'), warn = S.fps && S.fps < 45, heavy = S.calls > 300;
  const snd = !S.sound ? '' : S.sound.missing ? 'trình duyệt không phát được âm thanh' : S.sound.unlocked ? 'âm thanh bật' : 'âm thanh chờ bấm trên TV';
  perf.innerHTML = `<span class="${warn ? 'bad' : ''}">${S.fps || '–'} fps</span><span class="${heavy ? 'bad' : ''}">${S.calls} draw</span><span>${(S.tris / 1e6).toFixed(2)} tr tam giác</span><span>${snd}</span>`;
}

onMessage((m) => {
  if (m.type !== 'state') return;
  const modeChanged = !S || S.mode !== m.mode || S.arg !== m.arg;
  S = m; lastSeen = performance.now();
  if (modeChanged) { phaoKey = null; renderTicks(); }
  render();
});
setInterval(render, 500);

$('#openTv').addEventListener('click', () => window.open('display.html', 'citybus-tv'));

// panel keys (not while typing in a field)
window.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ') { e.preventDefault(); send('cmd', { action: 'toggle' }); }
  else if (e.key === 'ArrowRight') send('cmd', { action: 'next' });
  else if (e.key === 'ArrowLeft') send('cmd', { action: 'prev' });
  else if (/^[1-6]$/.test(e.key)) send('cmd', { action: 'chapter', ch: +e.key });
});

paintTabs(); renderList(); renderTicks();
send('hello');
