// TV HUD on a 1920x1080 canvas. Everything visible is computed from (step, tsec, p), so a seek shows the same frame:
// chapter strip / mode pill, clock, step title, 3-line card + notes, UI image frame, big keyword, subtitle, role legend,
// and the special overlays of S02 (title2), S22 (dir), S23 (list), S24 (end) and the Khám phá place card.
import { CHAPTERS, STEPS } from '../data/steps.js';
import { ROLES, ROLE } from '../data/roles.js';
import { PLACES } from '../data/places.js';
import { SETUP } from '../data/setup.js';

export const VO_START = 0.8;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ramp = (t, t0, len = 0.45) => clamp01((t - t0) / len);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad2 = (n) => String(n).padStart(2, '0');

function h(tag, cls, html = '') { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; }
function setOp(el, o) {
  const v = o < 0.005 ? 0 : Math.round(o * 100) / 100;
  if (el._op === v) return;
  el._op = v; el.style.opacity = v; el.style.visibility = v === 0 ? 'hidden' : 'visible';
}
function setText(el, s) { if (el._tx !== s) { el._tx = s; el.textContent = s; } }
function setHTML(el, s) { if (el._hx !== s) { el._hx = s; el.innerHTML = s; } }

// Keyword highlight in the subtitle. Matching ignores case and Vietnamese tone marks, one folded char per source char,
// so an index in the folded line is an index in the real line.
function fold(s) {
  let o = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i], b = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    o += b === '' ? c : (b === 'đ' || b === 'Đ') ? 'd' : b.toLowerCase().slice(0, 1);
  }
  return o;
}
export function markKeywords(line, phrases) {
  const f = fold(line), hits = [];
  for (const ph of phrases) {
    const q = fold(ph.trim());
    if (q.length < 3) continue;
    for (let i = f.indexOf(q); i >= 0; i = f.indexOf(q, i + q.length)) {
      const before = f[i - 1], after = f[i + q.length];
      if ((before && /[\p{L}\p{N}]/u.test(before)) || (after && /[\p{L}\p{N}]/u.test(after))) continue; // whole words only
      hits.push([i, i + q.length]);
    }
  }
  if (!hits.length) return esc(line);
  hits.sort((a, b) => a[0] - b[0]);
  let out = '', at = 0;
  for (const [a, b] of hits) {
    if (a < at) continue;
    out += esc(line.slice(at, a)) + `<b class="hl">${esc(line.slice(a, b))}</b>`;
    at = b;
  }
  return out + esc(line.slice(at));
}
const KW_IN = 1.6, KW_HOLD = 4.6, KW_OUT = 0.6;

// narration -> subtitle chunks: sentences, and a long sentence split at ; : or , near its middle until every chunk
// fits in two lines (about 92 characters at 30 px).
export const SUB_MAX = 92;
function split(s, out) {
  if (s.length <= SUB_MAX) { out.push(s); return; }
  const mid = s.length / 2;
  let best = -1;
  for (const m of s.matchAll(/[;:,]\s/g)) if (best < 0 || Math.abs(m.index - mid) < Math.abs(best - mid)) best = m.index;
  if (best > 20 && best < s.length - 20) { split(s.slice(0, best + 1), out); split(s.slice(best + 2), out); }
  else out.push(s);
}
export function chunks(text) {
  if (!text) return [];
  const out = [];
  for (const s of text.split(/(?<=[.!?…])\s+/)) split(s, out);
  return out;
}

const MODE_NAME = { quytrinh: 'Quy trình', khampha: 'Khám phá', vai: 'Theo vai', tinhhuong: 'Tình huống', thietlap: 'Thiết lập' };

export function createHUD(root) {
  root.innerHTML = '';
  const brand = h('div', 'brand', '<img src="logos/Logo_Liberal-Goc.svg" alt="Liberal"><span class="sep"></span><img src="logos/iSchoolBus_logo_color_1024.png" alt="iSchoolBus">');
  const chaps = h('div', 'chaps', CHAPTERS.map((c) => `<div class="chap" data-ch="${c.id}"><span class="n">${c.id}</span>${esc(c.name)}<span class="bar"><i></i></span></div>`).join(''));
  const chapEls = [...chaps.children];
  const modePill = h('div', 'mode-pill');
  const clock = h('div', 'clock', '<span class="ico"></span><div><b>06:00</b><small>Giờ trong ngày</small></div>');
  const clockB = clock.querySelector('b'), clockIco = clock.querySelector('.ico');
  const title = h('div', 'steptitle');
  const card = h('div', 'card');
  const place = h('div', 'placecard');
  const ui = h('div', 'uiframe phone', '<div class="dev"><div class="scr"><img class="a" alt=""><img class="b" alt=""></div></div><div class="cap"><i></i>Ảnh hệ thống đang chạy · đã ẩn thông tin</div>');
  const imgA = ui.querySelector('img.a'), imgB = ui.querySelector('img.b');
  const kw = h('div', 'kw');
  const sub = h('div', 'sub');
  const legend = h('div', 'legend', ROLES.map((r) => `<div data-r="${r.id}"><i style="background:${r.color}"></i>${esc(r.name)}</div>`).join(''));
  const legendEls = [...legend.children];
  const title2 = h('div', 'title2');
  const dirs = h('div', 'dirs');
  const plist = h('div', 'plist');
  const endcard = h('div', 'endcard');
  const flash = h('div', 'flash');
  root.append(flash, brand, chaps, modePill, clock, title, card, place, ui, kw, legend, sub, title2, dirs, plist, endcard);
  for (const el of [flash, card, place, ui, kw, sub, title2, dirs, plist, endcard, title]) setOp(el, 0);

  let key = null, subs = [], subWin = [0, 1], kind = 'step', hiList = [], lead = 0;

  function build(s) {
    const { step, mode, arg } = s;
    kind = step.kind;
    // chapter strip (Quy trình) or a mode pill (the other modes)
    const strip = mode === 'quytrinh';
    chaps.style.display = strip ? '' : 'none';
    modePill.style.display = strip ? 'none' : '';
    if (!strip) {
      let small = '';
      if (mode === 'vai') small = `${esc(ROLE[arg || 'ph']?.name)} · bước ${s.i + 1}/${s.n}`;
      else if (mode === 'thietlap') small = `Trước năm học · bước ${s.i + 1}/${s.n}`;
      else if (mode === 'tinhhuong') small = esc(step.name || step.title);
      else if (mode === 'khampha') small = 'Kéo để xoay · cuộn để phóng';
      modePill.innerHTML = `${MODE_NAME[mode]}<small>${small}</small>`;
    }
    chapEls.forEach((el) => {
      const ch = +el.dataset.ch;
      el.classList.toggle('active', ch === step.ch);
      el.classList.toggle('done', ch < step.ch);
    });
    // step title
    let num = '';
    if (step.kind === 'step') num = pad2(STEPS.indexOf(step) + 1);
    else if (step.kind === 'setup') num = pad2(SETUP.indexOf(step) + 1);
    title.innerHTML = step.kind === 'explore' ? '' : `${num ? `<span>${num}</span>` : ''}${esc(step.title)}`;
    // card
    const c = step.card;
    card.innerHTML = c ? [
      ['!', 'Chuyện gì xảy ra', c.what], ['→', 'Ai được báo', c.who], ['✓', 'Ai làm tiếp', c.next],
    ].filter((r) => r[2]).map(([ic, lb, tx]) => `<div class="row"><span class="ic">${ic}</span><div><div class="lb">${lb}</div><div class="tx">${esc(tx)}</div></div></div>`).join('')
      + (step.note?.length ? `<div class="notes">${step.note.map((n) => `<div>${esc(n)}</div>`).join('')}</div>` : '') : '';
    if (!c && step.note?.length) card.innerHTML = `<div class="notes">${step.note.map((n) => `<div>${esc(n)}</div>`).join('')}</div>`;
    // place card (Khám phá)
    if (step.kind === 'explore') {
      const pl = PLACES[step.place];
      if (pl) {
        const rel = (pl.steps || []).map((id) => STEPS.find((x) => x.id === id)).filter(Boolean);
        place.innerHTML = `<h2>${esc(pl.name)}</h2><p>${esc(pl.text)}</p>`
          + (rel.length ? `<div class="lb">Các bước liên quan</div>${rel.map((x) => `<div class="st"><b>${pad2(STEPS.indexOf(x) + 1)}</b>${esc(x.title)}</div>`).join('')}` : '');
      } else {
        place.innerHTML = '<h2>Khám phá đô thị</h2><p>Chọn một địa điểm trên bảng điều khiển để bay tới, hoặc kéo chuột để xoay và cuộn để phóng.</p>'
          + `<div class="lb">Địa điểm</div>${Object.values(PLACES).map((p) => `<div class="st"><b>•</b>${esc(p.name)}</div>`).join('')}`;
      }
    } else place.innerHTML = '';
    kw.textContent = step.kw || '';
    hiList = [].concat(step.kwHi ?? step.kw ?? []).flatMap((x) => String(x).split('·'));
    title2.innerHTML = step.title2 ? `<b>${esc(step.title2.big)}</b><small>${esc(step.title2.small)}</small>` : '';
    dirs.innerHTML = (step.dir || []).map(([a, b]) => `<div><small>${esc(a)}</small><b>${esc(b)}</b></div>`).join('');
    plist.innerHTML = step.list ? `<h3>Nền tảng iSchoolBus</h3>${step.list.map((x) => `<div><i>✓</i>${esc(x)}</div>`).join('')}` : '';
    endcard.innerHTML = step.end ? '<div class="l">Xe chung cho học sinh · Dữ liệu chung cho các bên</div>'
      + '<div class="l big">iSchoolBus đồng hành cùng các em<br>trên đường tới trường an toàn, vui vẻ</div>'
      + '<div class="logos"><img src="logos/Logo_Liberal-Goc.svg" alt="Liberal"><img src="logos/iSchoolBus_logo_color_1024.png" alt="iSchoolBus"></div>' : '';
    // legend
    const on = new Set(step.roles || ROLES.map((r) => r.id));
    legendEls.forEach((el) => {
      el.classList.toggle('on', on.has(el.dataset.r));
      el.classList.toggle('focus', mode === 'vai' && el.dataset.r === (arg || 'ph'));
    });
    // subtitles
    subs = chunks(step.text);
    lead = step.lead || 0;
    subWin = step.voDur ? [VO_START + lead, VO_START + lead + step.voDur] : [0.3, Math.max(1, s.dur * 0.92)];
    for (const el of [imgA, imgB]) { el._src = null; }
  }

  function setImg(el, name) {
    if (el._src === name) return;
    el._src = name;
    if (name) el.src = `ui/${name}.jpg`; else el.removeAttribute('src');
  }

  return {
    // s: { step, key, mode, arg, i, n, p, tsec, dur, hour, show:{hud, subs, ui} }
    update(s) {
      root.classList.toggle('off', !s.show.hud);
      if (!s.show.hud) return;
      if (s.key !== key) { key = s.key; build(s); }
      const { step, tsec, p, dur } = s;

      // clock
      const hh = Math.floor(s.hour), mm = Math.floor((s.hour - hh) * 60);
      setText(clockB, `${pad2(hh)}:${pad2(mm)}`);
      const day = s.hour > 6.1 && s.hour < 17.9;
      const icoBg = day ? 'radial-gradient(circle at 40% 40%, #ffe08a, #ffa901)' : 'radial-gradient(circle at 35% 35%, #e8ecff, #8e9bd6)';
      if (clockIco._bg !== icoBg) { clockIco._bg = icoBg; clockIco.style.background = icoBg; }

      // chapter progress (Quy trình)
      if (s.mode === 'quytrinh') {
        const same = STEPS.filter((x) => x.ch === step.ch);
        const k = (same.indexOf(step) + p) / same.length;
        const bar = chaps.querySelector('.chap.active .bar i');
        if (bar) bar.style.width = `${Math.round(k * 100)}%`;
      }

      // a cut between unrelated places (step.enter 'cut'): a short white flash over the scene, under the HUD
      setOp(flash, step.enter === 'cut' ? 0.55 * (1 - ramp(tsec, 0, 0.35)) : 0);
      // an opener (lead > 0) starts on the bare city: logos, chapter strip, clock and title come in at step.chromeAt
      // (default 1.5 s; the S01 aerial keeps the picture clean until the camera is down over the town)
      const chromeAt = step.chromeAt ?? 1.5;
      const chrome = lead ? ramp(tsec, chromeAt, 0.8) : 1;
      for (const el of [brand, chaps, modePill, clock, legend]) setOp(el, chrome);
      setOp(title, step.kind === 'explore' || step.title2 || step.end ? 0 : ramp(tsec, lead ? chromeAt : 0.05, lead ? 0.6 : 0.35));
      setOp(card, card.innerHTML ? ramp(tsec, 0.15 + lead) : 0);
      setOp(place, step.kind === 'explore' ? ramp(tsec, 0.05, 0.3) : 0);

      // UI frame: entry = last ui[] whose `at` has passed; crossfade from the previous one of the same frame type
      const list = step.ui || [];
      let idx = -1;
      list.forEach((u, j) => { if ((u.at ?? 0) <= p) idx = j; });
      const showUi = s.show.ui && idx >= 0 && !step.dir && !step.list && !step.end;
      if (showUi) {
        const cur = list[idx], prev = list[idx - 1];
        const atSec = (cur.at ?? 0) * dur;
        const sameType = prev && (prev.f || 'phone') === (cur.f || 'phone');
        ui.classList.toggle('phone', (cur.f || 'phone') === 'phone');
        ui.classList.toggle('screen', cur.f === 'screen');
        setImg(imgA, sameType ? prev.img : null);
        setImg(imgB, cur.img);
        setOp(imgA, sameType ? 1 : 0);
        setOp(imgB, idx === 0 || !sameType ? 1 : ramp(tsec, atSec, 0.4));
        setOp(ui, Math.min(ramp(tsec, 0.4), idx > 0 && !sameType ? ramp(tsec, atSec, 0.4) : 1));
      } else setOp(ui, 0);

      // keyword: fades in with a short slide up, holds, then fades out so it does not sit on the scene all step long
      const kIn = ramp(tsec, KW_IN + lead, 0.5), kOut = ramp(tsec, KW_IN + lead + KW_HOLD, KW_OUT);
      setOp(kw, step.kw && !step.end ? kIn * (1 - kOut) : 0);
      const ky = `${Math.round((1 - kIn) * 8)}px`;
      if (kw._ky !== ky) { kw._ky = ky; kw.style.setProperty('--ky', ky); }
      setOp(title2, step.title2 ? ramp(tsec, 0.5, 0.6) : 0);
      setOp(dirs, step.dir ? ramp(tsec, 0.3) : 0);
      [...dirs.children].forEach((el, j) => setOp(el, ramp(p, 0.12 + j * 0.14, 0.06)));
      setOp(plist, step.list ? ramp(tsec, 0.3) : 0);
      [...plist.querySelectorAll('div')].forEach((el, j) => setOp(el, ramp(p, 0.1 + j * 0.09, 0.05)));
      // end card takes over from the subtitle: the subtitle is gone before the card starts to fade in, so they never overlap
      const endK = step.end ? ramp(p, 0.36, 0.08) : 0, subK = step.end ? 1 - ramp(p, 0.32, 0.035) : 1;
      setOp(endcard, endK);

      // subtitle: chunk by character share across the narration window
      let line = '';
      if (s.show.subs && subs.length && tsec >= Math.max(0.2, subWin[0] - 0.6) && subK > 0) {
        const total = subs.reduce((a, c) => a + c.length, 0);
        const k = clamp01((tsec - subWin[0]) / (subWin[1] - subWin[0])) * total;
        let acc = 0; line = subs[subs.length - 1];
        for (const c of subs) { if (k < acc + c.length) { line = c; break; } acc += c.length; }
      }
      setHTML(sub, line ? markKeywords(line, hiList) : '');
      setOp(sub, line ? subK : 0);
    },
  };
}
