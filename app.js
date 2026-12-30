'use strict';
/* ===== Estado ===== */
const KEY = 'gym-app-v1';
const fresh = () => ({
  v: 1, seq: 0, cycle: 1, items: {}, steps: {}, sessions: [], active: null,
  deload: { on: false, left: 0, last: 0, dismiss: 0, suggest: null },
});
let S = load();
let tab = 'hoy';
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) return s; } catch (e) {}
  return fresh();
}
function save() { localStorage.setItem(KEY, JSON.stringify(S)); }
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

/* ===== Utilidades ===== */
const r2 = x => Math.round(x * 100) / 100;
const fmt = n => n == null ? '—' : r2(n).toLocaleString('es-ES', { maximumFractionDigits: 2 });
const num = v => { if (v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
const fdate = t => new Date(t).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const restTxt = s => s >= 60 ? (s % 60 ? `${Math.floor(s / 60)}'${s % 60}"` : `${s / 60}'`) : `${s}"`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stepOf = ex => S.steps[ex] ?? EX[ex].step ?? EQ[EX[ex].eq].step;
const unitOf = ex => EQ[EX[ex].eq].label;
const minW = ex => EX[ex].eq === 'lado' ? 0 : stepOf(ex);
const keyOf = (d, it) => d.id + '.' + it.ex;
const dayById = id => DAYS.find(d => d.id === id);
// 1RM estimado (Epley) contando las repeticiones en recámara
const e1rm = (w, r, rir) => w * (1 + (r + (rir || 0)) / 30);
const fromE1 = (e1, reps) => e1 / (1 + reps / 30);
// Ajusta "target" a un número entero de saltos desde "ref" (respeta pesos raros de máquinas)
function snap(ex, ref, target, mode = 'floor') {
  const st = stepOf(ex);
  let k = (target - ref) / st;
  k = mode === 'floor' ? Math.floor(k + 1e-6) : Math.round(k);
  return Math.max(minW(ex), r2(ref + k * st));
}
const rirTxt = ([a, b]) => a === b ? (a === 0 ? 'RIR 0 · fallo' : `RIR ${a}`) : `RIR ${a}–${b}`;

/* ===== Estado por ejercicio de cada día ===== */
function getSt(d, it) {
  const k = keyOf(d, it);
  if (S.items[k]) return S.items[k];
  const ex = EX[it.ex];
  let w = null, calib = true;
  const others = Object.entries(S.items).filter(([kk, v]) => kk.split('.')[1] === it.ex && v.hist.length).map(([, v]) => v);
  if (others.length) {
    // Ya hay datos de este ejercicio en otro día: se calcula desde su fuerza estimada
    const ref = others[0];
    const e1 = Math.max(...others.map(v => v.hist[v.hist.length - 1].e1));
    w = snap(it.ex, ref.w, fromE1(e1, it.min + 1 + it.rir[1]), 'round');
    calib = false;
  } else if (ex.init != null) {
    // Vuelta tras el parón: ~85 % del último peso
    w = Math.max(minW(it.ex), r2(ex.init - Math.round(ex.init * 0.15 / stepOf(it.ex)) * stepOf(it.ex)));
  } else if (ex.seed) {
    const [src, f] = ex.seed;
    const srcSt = Object.entries(S.items).find(([kk, v]) => kk.split('.')[1] === src && v.w != null);
    const base = srcSt ? srcSt[1].w : EX[src].init * 0.85;
    if (base != null) w = snap(it.ex, base, base * f, 'round');
  }
  S.items[k] = { w, reps: Array(it.sets).fill(it.min), calib, hist: [], stall: 0, best: 0, fail: 0 };
  return S.items[k];
}

// Lo que toca hoy en un ejercicio
function plan(d, it, deload) {
  const st = getSt(d, it);
  let sets = it.sets, w = st.w, reps = st.reps.slice(0, sets), rir = rirTxt(it.rir);
  while (reps.length < sets) reps.push(reps[reps.length - 1] ?? it.min);
  if (deload) {
    sets = Math.max(1, Math.ceil(it.sets / 2));
    if (w != null) w = snap(it.ex, w, w * 0.9);
    reps = Array(sets).fill(it.min); rir = 'RIR 3 · descarga';
  } else if (st.calib) {
    rir = 'RIR 2–3 · calibración';
    reps = Array(sets).fill(Math.min(it.max, it.min + 2));
  }
  return { sets, w, reps, rir, calib: st.calib && !deload };
}

/* ===== Algoritmo de progresión ===== */
function progress(d, it, log) {
  const st = getSt(d, it), stp = stepOf(it.ex), [lo, hi] = it.rir;
  const ws = log.filter(s => s.done && s.w != null && s.r > 0);
  if (!ws.length) return null;
  const w = Math.max(...ws.map(s => s.w));
  const top = ws.filter(s => s.w === w);
  const e1 = Math.max(...ws.map(s => e1rm(s.w, s.r, s.rir)));
  const full = top.length >= it.sets;
  let nw = w, reps, why;

  if (st.calib) {
    if (e1 > 0) {
      nw = snap(it.ex, w, fromE1(e1, it.min + 2 + hi));
      nw = Math.min(Math.max(nw, snap(it.ex, w, w * 0.75, 'round')), snap(it.ex, w, w * 1.3, 'round'));
    }
    reps = Array(it.sets).fill(Math.min(it.max, it.min + 2));
    why = 'Calibrado con tu primera sesión';
    st.fail = 0;
  } else if (full && top.every(s => s.r >= it.min && s.rir >= hi + 2)) {
    // Muy fácil: te sobraron muchas reps → se sube más
    const k = Math.min(3, Math.max(1, Math.floor((fromE1(e1, it.min + hi) - w) / stp + 1e-6)));
    nw = r2(w + k * stp); reps = Array(it.sets).fill(it.min);
    why = `Te sobraron reps: +${k} salto${k > 1 ? 's' : ''}`;
    st.fail = 0;
  } else if (full && top.every(s => s.r >= it.max && s.rir >= lo)) {
    // Tope del rango en todas las series con el RIR pedido → subir peso y volver abajo
    const k = Math.min(2, Math.max(1, Math.floor((fromE1(e1, it.min + hi + 1) - w) / stp + 1e-6)));
    nw = r2(w + k * stp); reps = Array(it.sets).fill(it.min);
    why = 'Tope del rango: sube peso';
    st.fail = 0;
  } else if (top.some(s => s.r < it.min)) {
    reps = Array(it.sets).fill(it.min);
    if (st.fail >= 1) {
      nw = Math.min(snap(it.ex, w, w * 0.92), Math.max(minW(it.ex), r2(w - stp)));
      why = 'Dos sesiones sin llegar al mínimo: bajamos un poco';
      st.fail = 0;
    } else { why = 'No llegaste al mínimo: repetimos peso'; st.fail = 1; }
  } else {
    // Dentro del rango: mismo peso, +1 rep en las series que fueron con el RIR pedido
    reps = top.map(s => s.rir >= lo ? Math.min(it.max, s.r + 1) : s.r);
    while (reps.length < it.sets) reps.push(reps[reps.length - 1]);
    why = 'Mismo peso, intenta +1 rep';
    st.fail = 0;
  }
  // Estancamiento (para la descarga automática)
  if (st.best > 0 && e1 <= st.best * 1.01) st.stall++; else st.stall = 0;
  st.best = Math.max(st.best, e1);
  st.hist.push({ d: Date.now(), e1: r2(e1), w, r: top.map(s => s.r) });
  const old = st.w;
  st.w = nw; st.reps = reps; st.calib = false;
  return { ex: it.ex, old, used: w, nw, reps, why };
}

/* ===== Descarga automática ===== */
function checkDeload() {
  const D = S.deload;
  if (D.on || D.dismiss === S.cycle) { D.suggest = D.on ? null : D.suggest; return; }
  let reason = null;
  const sts = Object.values(S.items).filter(s => s.hist.length >= 3);
  const stalled = sts.filter(s => s.stall >= 2).length;
  if (sts.length >= 4 && stalled / sts.length >= 0.4)
    reason = `${stalled} de ${sts.length} ejercicios llevan 2 o más sesiones sin mejorar.`;
  const last = S.sessions.filter(s => !s.deload).slice(-2);
  if (!reason && last.length === 2 && last.every(s => s.fat >= 0.35))
    reason = 'En los dos últimos entrenos has ido muchas veces por debajo del RIR objetivo: señal de fatiga.';
  if (!reason && S.cycle - D.last > 6) reason = 'Llevas 6 semanas seguidas sin descarga.';
  D.suggest = reason;
}
function startDeload() {
  S.deload.on = true; S.deload.left = DAYS.filter(d => !d.opt).length; S.deload.suggest = null;
}
function endDeload() {
  S.deload.on = false; S.deload.left = 0; S.deload.last = S.cycle;
  Object.values(S.items).forEach(s => { s.stall = 0; s.best = 0; });
}

/* ===== Entreno ===== */
function startSession(idx) {
  const d = DAYS[idx];
  const items = {};
  d.items.forEach(it => {
    const p = plan(d, it, S.deload.on);
    items[keyOf(d, it)] = {
      skip: false,
      sets: Array.from({ length: p.sets }, (_, i) => ({ w: p.w, r: null, rir: p.calib ? 2 : (S.deload.on ? 3 : it.rir[1]), done: false, t: p.reps[i] })),
    };
  });
  S.active = { idx, day: d.id, start: Date.now(), deload: S.deload.on, items };
  save(); wakeLock(); render(); scrollTo(0, 0);
}
function finishSession() {
  const A = S.active, d = dayById(A.day), changes = [];
  let total = 0, under = 0;
  d.items.forEach(it => {
    const L = A.items[keyOf(d, it)];
    if (!L || L.skip) return;
    L.sets.forEach(s => { if (s.done) { total++; if (s.rir < it.rir[0]) under++; } });
    if (!A.deload) { const c = progress(d, it, L.sets); if (c) changes.push(c); }
  });
  S.sessions.push({ id: A.start, day: A.day, cycle: S.cycle, date: A.start, end: Date.now(), deload: A.deload, fat: total ? under / total : 0, items: A.items });
  S.seq = (A.idx + 1) % DAYS.length;
  if (S.seq === 0) S.cycle++;
  if (A.deload) { S.deload.left--; if (S.deload.left <= 0) endDeload(); }
  S.active = null;
  if (!A.deload) checkDeload();
  save(); releaseLock(); stopTimer();
  showSummary(d, changes, A.deload);
}
function skipDay() {
  S.seq = (S.seq + 1) % DAYS.length; if (S.seq === 0) S.cycle++;
  save(); render();
}

/* ===== Temporizador ===== */
let T = null, tInt = null, audio = null;
function startTimer(sec, label) {
  T = { end: Date.now() + sec * 1000, total: sec, label, rang: false };
  clearInterval(tInt); tInt = setInterval(tick, 250); tick();
}
function stopTimer() { T = null; clearInterval(tInt); document.getElementById('timer').hidden = true; }
function tick() {
  const el = document.getElementById('timer');
  if (!T) return;
  const left = Math.max(0, (T.end - Date.now()) / 1000);
  el.hidden = false;
  if (left <= 0 && !T.rang) { T.rang = true; beep(); if (navigator.vibrate) navigator.vibrate([300, 150, 300]); }
  el.className = left <= 0 ? 'go' : '';
  el.innerHTML = left > 0
    ? `<div class="bar" style="width:${100 * left / T.total}%"></div><span class="tl">Descanso · ${esc(T.label)}</span><b>${mmss(Math.ceil(left))}</b><button data-act="t+">+15"</button><button data-act="tskip">Saltar</button>`
    : `<span class="tl">¡Siguiente serie!</span><b>0:00</b><button data-act="tskip">OK</button>`;
}
function beep() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach(t => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(0.4, audio.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + t + 0.2);
      o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.2);
    });
  } catch (e) {}
}
// iOS solo deja sonar audio tras un toque del usuario
document.addEventListener('touchstart', () => { if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) {} } }, { once: true });

let lock = null;
async function wakeLock() { try { lock = await navigator.wakeLock.request('screen'); } catch (e) {} }
function releaseLock() { try { lock && lock.release(); } catch (e) {} lock = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (S.active) wakeLock(); tick(); } });

/* ===== Vistas ===== */
const $view = document.getElementById('view');
function render() {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $view.innerHTML = tab === 'hoy' ? (S.active ? vWorkout() : vHome()) : tab === 'comi' ? vNutri() : tab === 'hist' ? vHist() : tab === 'ejer' ? vProg() : vSettings();
}

function vHome() {
  const d = DAYS[S.seq], D = S.deload;
  let h = `<header><h1>Semana ${S.cycle}</h1>${D.on ? `<span class="badge blue">Descarga · quedan ${D.left}</span>` : ''}</header>`;
  if (D.suggest && !D.on) h += `<div class="card warn"><b>Te recomiendo una semana de descarga</b><p>${esc(D.suggest)}</p><p class="muted">Menos series, un 10 % menos de peso y RIR 3. Luego sigues progresando.</p><div class="row"><button class="btn" data-act="deload-yes">Empezar descarga</button><button class="btn ghost" data-act="deload-no">Ahora no</button></div></div>`;
  h += `<div class="card"><div class="muted small">Toca hoy</div><h2>${esc(d.name)} ${d.opt ? '<span class="badge">opcional</span>' : ''}</h2><ul class="plan">`;
  d.items.forEach(it => {
    const p = plan(d, it, D.on);
    h += `<li><span>${it.ss ? `<i class="ss">${it.ss}</i>` : ''}${esc(EX[it.ex].n)}${it.opt ? ' <em>(opc.)</em>' : ''}</span><span class="muted">${p.sets}×${p.reps[0]}${p.reps.some(r => r !== p.reps[0]) ? '…' : ''} · ${p.w == null ? 'probar' : fmt(p.w) + ' ' + unitOf(it.ex)}</span></li>`;
  });
  h += `</ul><button class="btn big" data-act="start" data-i="${S.seq}">Empezar entreno</button>`;
  h += `<button class="btn ghost" data-act="skip">${d.opt ? 'Saltar (opcional)' : 'Saltar este día'}</button></div>`;
  h += `<details class="card"><summary>Hacer otro día</summary><div class="row wrap">${DAYS.map((x, i) => i === S.seq ? '' : `<button class="btn ghost" data-act="start" data-i="${i}">${esc(x.name)}</button>`).join('')}</div></details>`;
  if (S.cycle === 1 && !S.sessions.length) h += `<div class="card info"><b>Semana 1: calibración</b><p>Vienes de un parón, así que te propongo ~85 % de tus últimos pesos. Apunta con sinceridad reps y RIR: con eso la app calcula tus pesos reales. Donde pone "probar", busca un peso con el que dejes 2–3 reps en recámara.</p></div>`;
  return h;
}

function vWorkout() {
  const A = S.active, d = dayById(A.day);
  const mins = Math.floor((Date.now() - A.start) / 60000);
  let h = `<header><h1>${esc(d.name)}</h1><span class="muted">${mins} min</span>${A.deload ? '<span class="badge blue">Descarga</span>' : ''}</header>`;
  h += `<p class="muted small help">Anota peso, reps y RIR (reps que te quedaban) y pulsa ✓ para arrancar el descanso.</p>`;
  let i = 0;
  while (i < d.items.length) {
    const it = d.items[i];
    if (it.ss && d.items[i + 1] && d.items[i + 1].ss === it.ss) {
      h += `<div class="ssgroup"><div class="sslabel">Superserie ${it.ss}: alterna los dos ejercicios, descansa tras el segundo</div>${card(d, it)}${card(d, d.items[i + 1])}</div>`;
      i += 2;
    } else { h += card(d, it); i++; }
  }
  h += `<button class="btn big" data-act="finish">Terminar entreno</button><button class="btn ghost danger" data-act="cancel">Descartar entreno</button>`;
  return h;
}

function card(d, it) {
  const k = keyOf(d, it), L = S.active.items[k], p = plan(d, it, S.active.deload), ex = EX[it.ex], st = S.items[k];
  if (L.skip) return `<div class="card ex skipped"><div class="exh"><h3>${esc(ex.n)}</h3><button class="link" data-act="unskip" data-k="${k}">Recuperar</button></div><p class="muted">Omitido</p></div>`;
  const last = st && st.hist.length ? st.hist[st.hist.length - 1] : null;
  let h = `<div class="card ex"><div class="exh"><h3>${esc(ex.n)}</h3><button class="link" data-act="skipex" data-k="${k}">Omitir</button></div>`;
  h += `<div class="chips"><span>${p.sets} × ${it.min}–${it.max}</span><span class="${it.rir[0] === 0 && !p.calib && !S.active.deload ? 'red' : ''}">${p.rir}</span>${it.rest ? `<span>⏱ ${restTxt(it.rest)}</span>` : '<span>sin descanso →</span>'}${p.calib ? '<span class="blue">calibración</span>' : ''}${it.opt ? '<span>opcional</span>' : ''}</div>`;
  if (it.tech) h += `<p class="tech">👉 ${esc(it.tech)}</p>`;
  h += `<p class="target">Objetivo: <b>${p.w == null ? 'prueba un peso' : fmt(p.w) + ' ' + unitOf(it.ex)}</b> · ${p.reps.join('-')} reps${last ? ` <span class="muted">· última vez ${fmt(last.w)} × ${last.r.join('-')}</span>` : ''}</p>`;
  h += `<div class="sets"><div class="sh"><span>#</span><span>${unitOf(it.ex)}</span><span>reps</span><span>RIR</span><span></span></div>`;
  L.sets.forEach((s, j) => {
    h += `<div class="set ${s.done ? 'done' : ''}"><span>${j + 1}</span>
      <input inputmode="decimal" data-k="${k}" data-j="${j}" data-f="w" value="${s.w == null ? '' : fmt(s.w)}" placeholder="kg">
      <input inputmode="numeric" data-k="${k}" data-j="${j}" data-f="r" value="${s.r ?? ''}" placeholder="${s.t}">
      <select data-k="${k}" data-j="${j}" data-f="rir">${[0, 1, 2, 3, 4, 5].map(v => `<option value="${v}" ${s.rir === v ? 'selected' : ''}>${v === 0 ? '0 fallo' : v === 5 ? '5+' : v}</option>`).join('')}</select>
      <button class="ok" data-act="done" data-k="${k}" data-j="${j}">✓</button></div>`;
  });
  h += `</div><button class="link small" data-act="addset" data-k="${k}">+ añadir serie</button></div>`;
  return h;
}

function vHist() {
  let h = `<header><h1>Historial</h1></header>`;
  if (!S.sessions.length) return h + `<p class="muted">Aún no hay entrenos.</p>`;
  S.sessions.slice().reverse().forEach(s => {
    const d = dayById(s.day); if (!d) return;
    const mins = s.end ? Math.round((s.end - s.date) / 60000) : 0;
    h += `<details class="card"><summary><b>${esc(d.name)}</b> <span class="muted">· ${fdate(s.date)} · semana ${s.cycle} · ${mins} min</span>${s.deload ? ' <span class="badge blue">descarga</span>' : ''}</summary><ul class="plan">`;
    d.items.forEach(it => {
      const L = s.items[keyOf(d, it)];
      if (!L || L.skip) return;
      const done = L.sets.filter(x => x.done);
      if (!done.length) return;
      h += `<li><span>${esc(EX[it.ex].n)}</span><span class="muted">${done.map(x => `${fmt(x.w)}×${x.r} @${x.rir}`).join(' · ')}</span></li>`;
    });
    h += `</ul></details>`;
  });
  return h;
}

function spark(vals) {
  if (vals.length < 2) return '';
  const W = 90, H = 26, mn = Math.min(...vals), mx = Math.max(...vals), rg = mx - mn || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * W},${H - 2 - ((v - mn) / rg) * (H - 4)}`).join(' ');
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><polyline points="${pts}" fill="none" stroke="#a3e635" stroke-width="2"/></svg>`;
}
function vProg() {
  let h = `<header><h1>Progreso</h1></header><p class="muted small help">Fuerza estimada (1RM con Epley + RIR) y peso que toca la próxima vez. Toca un peso para corregirlo.</p>`;
  DAYS.forEach(d => {
    h += `<div class="card"><h2>${esc(d.name)}</h2><ul class="plan prog">`;
    d.items.forEach(it => {
      const k = keyOf(d, it), st = S.items[k];
      const p = plan(d, it, false);
      const vals = st ? st.hist.map(x => x.e1) : [];
      const delta = vals.length >= 2 ? Math.round((vals[vals.length - 1] / vals[0] - 1) * 100) : null;
      h += `<li><span>${esc(EX[it.ex].n)}<br><small class="muted">${vals.length ? `1RM est. ${fmt(vals[vals.length - 1])}${delta != null ? ` (${delta >= 0 ? '+' : ''}${delta} %)` : ''}` : 'sin datos'}</small></span>${spark(vals)}<button class="link" data-act="editw" data-k="${k}">${p.w == null ? 'fijar' : fmt(p.w) + ' ' + unitOf(it.ex)}</button></li>`;
    });
    h += `</ul></div>`;
  });
  return h;
}

function vSettings() {
  const D = S.deload;
  let h = `<header><h1>Ajustes</h1></header>`;
  h += `<div class="card"><h2>Copia de seguridad</h2><p class="muted">Los datos viven solo en este iPhone. Exporta una copia de vez en cuando (a Archivos o iCloud Drive).</p><div class="row wrap"><button class="btn" data-act="export">Exportar</button><label class="btn ghost">Importar<input type="file" accept="application/json,.json" id="imp" hidden></label></div></div>`;
  h += `<div class="card"><h2>Descarga</h2><p class="muted">${D.on ? `En curso: quedan ${D.left} entrenos.` : `La app la propone sola cuando detecta estancamiento o fatiga (o tras 6 semanas). Última: ${D.last ? 'semana ' + D.last : 'ninguna'}.`}</p>${D.on ? '<button class="btn ghost" data-act="deload-end">Terminar descarga</button>' : '<button class="btn ghost" data-act="deload-yes">Empezar descarga ahora</button>'}</div>`;
  h += `<div class="card"><h2>Saltos de peso</h2><p class="muted small">Cuánto sube cada "escalón". Discos: 1,25 por lado; mancuernas: 2. Ajusta máquinas y poleas a lo que marque tu gimnasio.</p><ul class="plan">`;
  Object.keys(EX).forEach(ex => { h += `<li><span>${esc(EX[ex].n)}</span><button class="link" data-act="editstep" data-ex="${ex}">${fmt(stepOf(ex))} ${unitOf(ex)}</button></li>`; });
  h += `</ul></div>`;
  h += `<div class="card"><h2>Cómo progresa</h2><ul class="howto">
    <li><b>Tope del rango</b> en todas las series con el RIR pedido → sube peso y vuelves al mínimo de reps.</li>
    <li><b>Dentro del rango</b> → mismo peso, intenta +1 rep.</li>
    <li><b>Te sobran 2+ reps</b> respecto al RIR → sube hasta 3 saltos de golpe.</li>
    <li><b>No llegas al mínimo</b> → repites; si pasa dos veces, baja un poco.</li>
    <li>El salto se calcula con tu fuerza estimada (fórmula de Epley contando el RIR).</li></ul></div>`;
  h += `<div class="card"><h2>Rutina</h2><p class="muted small">Próximo: ${esc(DAYS[S.seq].name)} · semana ${S.cycle}</p><button class="btn ghost danger" data-act="reset">Borrar todos los datos</button><p class="muted small">Versión ${esc(window.APP_V || "antigua")}</p></div>`;
  return h;
}

function showSummary(d, changes, deload) {
  let h = `<div class="sheet"><h2>¡Entreno hecho! 💪</h2>`;
  if (deload) h += `<p class="muted">Sesión de descarga: los pesos no cambian.${S.deload.on ? ` Quedan ${S.deload.left}.` : ' Descarga terminada: a progresar.'}</p>`;
  else if (!changes.length) h += `<p class="muted">No se registraron series.</p>`;
  else {
    h += `<p class="muted small">La próxima vez que hagas ${esc(d.name)}:</p><ul class="plan">`;
    changes.forEach(c => {
      const arrow = c.nw > c.used ? '<b class="up">▲</b>' : c.nw < c.used ? '<b class="down">▼</b>' : '<b class="eq">=</b>';
      h += `<li><span>${esc(EX[c.ex].n)}<br><small class="muted">${esc(c.why)}</small></span><span>${arrow} ${fmt(c.nw)} ${unitOf(c.ex)}<br><small class="muted">${c.reps.join('-')} reps</small></span></li>`;
    });
    h += `</ul>`;
  }
  if (S.deload.suggest) h += `<p class="warnt">⚠️ Te recomiendo una descarga: lo verás en Entreno.</p>`;
  h += `<button class="btn big" data-act="close">Cerrar</button></div>`;
  openModal(h);
}
function openModal(h) { const m = document.getElementById('modal'); m.innerHTML = h; m.hidden = false; }
function closeModal() { document.getElementById('modal').hidden = true; render(); }

/* ===== Eventos ===== */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab],[data-act]');
  if (!t) return;
  if (t.dataset.tab) { tab = t.dataset.tab; render(); scrollTo(0, 0); return; }
  const a = t.dataset.act, k = t.dataset.k;
  const A = S.active;
  switch (a) {
    case 'start':
      if (A) return;
      startSession(+t.dataset.i); break;
    case 'skip': if (confirm(`¿Saltar ${DAYS[S.seq].name}?`)) skipDay(); break;
    case 'done': {
      const s = A.items[k].sets[+t.dataset.j];
      if (!s.done) {
        if (s.r == null) s.r = s.t;
        if (s.w == null) { alert('Pon el peso que has usado.'); return; }
        s.done = true;
        // Rellena el peso de las series siguientes si estaban vacías o iguales
        A.items[k].sets.forEach((x, i) => { if (i > +t.dataset.j && !x.done) x.w = s.w; });
        const [did, exid] = k.split('.'), it = dayById(did).items.find(x => x.ex === exid);
        if (it.rest) startTimer(it.rest, EX[it.ex].n);
      } else s.done = false;
      save(); render(); break;
    }
    case 'addset': { const L = A.items[k].sets; const l = L[L.length - 1]; L.push({ w: l.w, r: null, rir: l.rir, done: false, t: l.t }); save(); render(); break; }
    case 'skipex': A.items[k].skip = true; save(); render(); break;
    case 'unskip': A.items[k].skip = false; save(); render(); break;
    case 'finish': {
      const pend = Object.values(A.items).some(L => !L.skip && L.sets.some(s => !s.done));
      if (pend && !confirm('Hay series sin marcar. ¿Terminar igualmente? (Las no marcadas no cuentan)')) return;
      finishSession(); break;
    }
    case 'cancel': if (confirm('¿Descartar este entreno? No se guardará nada.')) { S.active = null; save(); stopTimer(); releaseLock(); render(); } break;
    case 't+': if (T) { T.end += 15000; T.total += 15; tick(); } break;
    case 'tskip': stopTimer(); break;
    case 'close': closeModal(); break;
    case 'deload-yes': startDeload(); save(); render(); break;
    case 'deload-no': S.deload.dismiss = S.cycle; S.deload.suggest = null; save(); render(); break;
    case 'deload-end': endDeload(); save(); render(); break;
    case 'editw': {
      const st = S.items[k] || (() => { const [did, ex] = k.split('.'); const d = dayById(did); return getSt(d, d.items.find(x => x.ex === ex)); })();
      const ex = k.split('.')[1];
      const v = num(prompt(`Peso para ${EX[ex].n} (${unitOf(ex)})`, st.w == null ? '' : fmt(st.w)));
      if (v != null) { st.w = v; save(); render(); }
      break;
    }
    case 'editstep': {
      const ex = t.dataset.ex, v = num(prompt(`Salto de peso para ${EX[ex].n} (${unitOf(ex)})`, fmt(stepOf(ex))));
      if (v != null && v > 0) { S.steps[ex] = v; save(); render(); }
      break;
    }
    case 'export': exportData(); break;
    case 'reset': if (confirm('¿Borrar TODO? Exporta antes una copia.') && confirm('Seguro: no se puede deshacer.')) { S = fresh(); save(); stopTimer(); render(); } break;
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'imp') return importData(t.files[0]);
  if (!t.dataset.f || !S.active) return;
  const s = S.active.items[t.dataset.k].sets[+t.dataset.j];
  if (t.dataset.f === 'w') s.w = num(t.value);
  if (t.dataset.f === 'r') { const v = num(t.value); s.r = v == null ? null : Math.round(v); }
  if (t.dataset.f === 'rir') s.rir = +t.value;
  save();
});
document.addEventListener('focusin', e => { if (e.target.tagName === 'INPUT') setTimeout(() => e.target.select(), 0); });

async function exportData() {
  const name = `gym-copia-${new Date().toISOString().slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(S)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
}
function importData(f) {
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (d.v !== 1 || !d.items) throw new Error();
      if (confirm('Esto sustituye los datos actuales por la copia. ¿Seguir?')) { S = d; save(); render(); alert('Copia restaurada.'); }
    } catch (e) { alert('El archivo no es una copia válida.'); }
  };
  r.readAsText(f);
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js');
render();
if (S.active) wakeLock();
