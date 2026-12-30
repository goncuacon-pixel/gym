'use strict';
/* ===== ALIMENTACIÓN ===== */
// Valores por 100 g/ml (o por unidad si unit: true). Aproximados, de etiquetas y tablas de composición habituales.
const ING = {
  leche:   { n: 'Leche semidesnatada', u: 'ml', k: 46, p: 3.2, h: 4.7, g: 1.6 },
  prot:    { n: 'Proteína en polvo', u: 'g', k: 390, p: 78, h: 6, g: 6 },
  avena:   { n: 'Avena', u: 'g', k: 375, p: 13, h: 60, g: 7 },
  pb:      { n: 'Crema de cacahuete', u: 'g', k: 600, p: 25, h: 12, g: 50 },
  platano: { n: 'Plátano (sin piel)', u: 'g', k: 90, p: 1.1, h: 21, g: 0.3 },
  pan:     { n: 'Pan de molde', u: 'g', k: 250, p: 10, h: 43, g: 3.5 },
  cafe:    { n: 'Café solo', u: '', k: 0, p: 0, h: 0, g: 0 },
  crea:    { n: 'Creatina', u: 'g', k: 0, p: 0, h: 0, g: 0 },
  pasta:   { n: 'Pasta (peso en seco)', u: 'g', k: 355, p: 12.5, h: 72, g: 1.5 },
  tomate:  { n: 'Tomate frito', u: 'g', k: 75, p: 1.5, h: 9.5, g: 3.5 },
  parm:    { n: 'Parmigiano', u: 'g', k: 400, p: 33, h: 0, g: 29 },
  huevo:   { n: 'Huevos', u: 'ud', unit: true, k: 79, p: 6.9, h: 0.4, g: 5.2 },
  verdura: { n: 'Verdura (calabacín, cebolla o espinacas)', u: 'g', k: 25, p: 1.5, h: 4, g: 0.3 },
  aceite:  { n: 'Aceite de oliva', u: 'g', k: 900, p: 0, h: 0, g: 100 },
  yogur:   { n: 'Yogur natural', u: 'g', k: 62, p: 3.8, h: 4.7, g: 3.2 },
};

// Nivel de ajuste semanal (0 = tu plan). La merienda es la palanca.
const LEVELS = {
  '-1': 'Merienda sin crema de cacahuete',
  '0': 'Plan base (merienda con 20 g de crema de cacahuete)',
  '1': 'Merienda con 35 g de crema de cacahuete',
  '2': 'Merienda con 35 g de crema y 3 tostadas',
  '3': 'Lo anterior y pasta a 225 g',
};
function recipes(lv) {
  return {
    b1: { n: 'Batido 1', t: '7:00', ing: [['leche', 500], ['prot', 20], ['avena', 80], ['pb', 55], ['platano', 100], ['cafe', 0], ['crea', 5]] },
    pasta: { n: 'Pasta', t: '13:00', ing: [['pasta', lv >= 3 ? 225 : 200], ['tomate', 180], ['pb', 30], ['parm', 25]], tip: 'Puedes añadir espinacas, champiñones o calabacín a la salsa (casi no suman).' },
    b2: { n: 'Tostadas con crema de cacahuete y plátano + leche', t: '17:30', ing: [['pan', lv >= 2 ? 90 : 60], ['pb', lv <= -1 ? 0 : lv === 0 ? 20 : 35], ['platano', 100], ['leche', 250]], tip: 'Unta la crema en las tostadas y pon el plátano en rodajas encima. El vaso de leche, aparte.' },
    tort: { n: 'Tortilla + yogur', t: '21:00', ing: [['huevo', 3], ['verdura', 100], ['aceite', 5], ['yogur', 125], ['avena', 20]], tip: 'Postre: el yogur con la avena.' },
  };
}
function macros(rec) {
  const m = { k: 0, p: 0, h: 0, g: 0 };
  rec.ing.forEach(([id, q]) => { const f = ING[id], x = f.unit ? q : q / 100; ['k', 'p', 'h', 'g'].forEach(c => m[c] += f[c] * x); });
  return m;
}

// Para estimar comidas que no controlas. Valores orientativos de una ración normal.
const DISH = [
  { id: 'carne_g', n: 'Carne o pescado con guarnición (patata, arroz…)', k: 700, p: 42 },
  { id: 'carne_v', n: 'Carne o pescado con verdura o ensalada', k: 450, p: 38 },
  { id: 'plato_u', n: 'Plato de pasta, arroz o legumbre', k: 700, p: 28 },
  { id: 'huevos', n: 'Huevos, tortilla o revuelto', k: 450, p: 26 },
  { id: 'bocata', n: 'Bocadillo o sándwich', k: 550, p: 26 },
  { id: 'rapida', n: 'Pizza, hamburguesa o similar', k: 950, p: 40 },
  { id: 'ligera', n: 'Algo ligero (sopa, crema, ensalada…)', k: 300, p: 12 },
];
const SIZES = [['Pequeña', 0.7], ['Normal', 1], ['Grande', 1.35]];
const EXTRAS = [
  { id: 'pan', n: 'Pan', k: 130, p: 4 }, { id: 'postre', n: 'Postre o dulce', k: 200, p: 3 },
  { id: 'fruta', n: 'Fruta o yogur', k: 90, p: 3 }, { id: 'bebida', n: 'Refresco o zumo', k: 130, p: 0 },
];

/* ----- Estado ----- */
const NUT = () => S.nut || (S.nut = { lv: 0, days: {}, w: [], dec: {}, creaStart: null, finde: false });
let ntab = 'hoy', nday = null, EST = null;
const dkey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const pday = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const todayK = () => dkey(new Date());
const addDays = (k, n) => { const d = pday(k); d.setDate(d.getDate() + n); return dkey(d); };
const weekK = k => { const d = pday(k); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return dkey(d); };
const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fday = k => `${DOW[pday(k).getDay()]} ${pday(k).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
const kc = n => Math.round(n).toLocaleString('es-ES');

function slots(k) {
  const wd = pday(k).getDay(), ext = wd === 2 || wd === 3;
  return [
    { id: 'des', label: 'Desayuno', rec: 'b1' },
    { id: 'com', label: 'Comida', rec: 'pasta', t: wd === 4 ? '14:00' : null },
    { id: 'mer', label: 'Merienda', rec: 'b2' },
    { id: 'cen', label: 'Cena', rec: ext ? null : 'tort', ext: ext ? 'Cena que no depende de ti: añade foto y estímala' : null },
  ];
}
function dayRec(k) { const N = NUT(); return N.days[k] || (N.days[k] = { s: {}, crea: false }); }
function dayTotals(k) {
  const R = recipes(NUT().lv), D = NUT().days[k], t = { k: 0, p: 0 };
  if (!D) return t;
  slots(k).forEach(sl => {
    const x = D.s[sl.id]; if (!x) return;
    if (x.alt) { t.k += x.alt.k; t.p += x.alt.p; } else if (x.done && (x.rec || sl.rec)) { const m = macros(R[x.rec || sl.rec]); t.k += m.k; t.p += m.p; }
  });
  return t;
}
function target() {
  const R = recipes(NUT().lv), t = { k: 0, p: 0 };
  ['b1', 'pasta', 'b2', 'tort'].forEach(r => { const m = macros(R[r]); t.k += m.k; t.p += m.p; });
  return t;
}

/* ----- Fotos (IndexedDB: no caben en localStorage) ----- */
const idb = new Promise((res, rej) => {
  const r = indexedDB.open('gym-fotos', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('f');
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const idbDo = (mode, fn) => idb.then(db => new Promise((res, rej) => {
  const tx = db.transaction('f', mode), req = fn(tx.objectStore('f'));
  tx.oncomplete = () => res(req && req.result); tx.onerror = () => rej(tx.error);
}));
const putPhoto = (id, b) => idbDo('readwrite', s => s.put(b, id));
const getPhoto = id => idbDo('readonly', s => s.get(id));
const delPhoto = id => idbDo('readwrite', s => s.delete(id));
const urls = {};
async function hydratePhotos() {
  for (const img of document.querySelectorAll('img[data-photo]')) {
    const id = img.dataset.photo;
    if (!urls[id]) { const b = await getPhoto(id).catch(() => null); if (!b) continue; urls[id] = URL.createObjectURL(b); }
    img.src = urls[id];
  }
}
function compress(file) {
  return new Promise((res, rej) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const sc = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u); c.toBlob(b => b ? res(b) : rej(), 'image/jpeg', 0.7);
    };
    img.onerror = rej; img.src = u;
  });
}

/* ----- Peso y ajuste semanal ----- */
function weeks() {
  const g = {};
  NUT().w.forEach(x => { const wk = weekK(x.d); (g[wk] = g[wk] || []).push(x.kg); });
  return Object.keys(g).sort().map(wk => ({ wk, n: g[wk].length, avg: g[wk].reduce((a, b) => a + b, 0) / g[wk].length }));
}
function pendingAdjust() {
  const N = NUT(), cur = weekK(todayK());
  const ws = weeks().filter(w => w.wk < cur && w.n >= 2);
  if (ws.length < 2) return null;
  const a = ws[ws.length - 2], b = ws[ws.length - 1];
  if (N.dec[b.wk]) return null;
  const diff = b.avg - a.avg;
  const crea = N.creaStart && (pday(todayK()) - pday(N.creaStart)) / 864e5 < 21;
  let to = N.lv, msg;
  if (diff > 0.45) {
    if (crea) msg = 'Subes rápido, pero estás en las 3 primeras semanas de creatina (es agua): no se recorta.';
    else { to = Math.max(-1, N.lv - 1); msg = 'Subes más rápido de lo previsto: recortamos un poco.'; }
  } else if (diff < 0.15) { to = Math.min(3, N.lv + 1); msg = 'No estás subiendo lo suficiente: añadimos un poco.'; }
  else msg = 'Vas en el ritmo ideal (+0,25–0,35 kg): no se toca nada.';
  if (to === N.lv && diff < 0.15 && N.lv >= 3) msg = 'No subes y ya estás en el nivel máximo: revisa que estés tomando todo el plan.';
  return { wk: b.wk, diff, from: N.lv, to, msg };
}

/* ----- Vistas ----- */
function vNutri() {
  if (!nday) nday = todayK();
  let h = `<header><h1>Comida</h1></header><div class="seg">${[['hoy', 'Día'], ['peso', 'Peso'], ['compra', 'Compra'], ['plan', 'Plan']].map(([id, n]) => `<button data-n="ntab" data-v="${id}" class="${ntab === id ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  const adj = pendingAdjust();
  if (adj && ntab !== 'plan') {
    const ch = adj.to !== adj.from;
    h += `<div class="card ${ch ? 'warn' : 'info'}"><b>Ajuste semanal</b><p>Media de la semana pasada: <b>${adj.diff >= 0 ? '+' : ''}${fmt(adj.diff)} kg</b>. ${esc(adj.msg)}</p>${ch ? `<p class="muted small">Pasarías a: ${esc(LEVELS[adj.to])}</p><div class="row"><button class="btn" data-n="adj-ok">Aplicar</button><button class="btn ghost" data-n="adj-no">Ignorar</button></div>` : `<button class="btn ghost" data-n="adj-no">Entendido</button>`}</div>`;
  }
  return h + (ntab === 'hoy' ? vDay() : ntab === 'peso' ? vWeight() : ntab === 'compra' ? vShop() : vPlan());
}

function vDay() {
  const k = nday, D = dayRec(k), R = recipes(NUT().lv), t = dayTotals(k), T = target(), wd = pday(k).getDay();
  let h = `<div class="daynav"><button data-n="dprev">‹</button><span>${k === todayK() ? 'Hoy · ' : ''}${fday(k)}</span><button data-n="dnext" ${k >= todayK() ? 'disabled' : ''}>›</button></div>`;
  const bar = (v, max, lbl, u) => `<div class="meter"><div class="ml"><span>${lbl}</span><span><b>${kc(v)}</b> / ${kc(max)} ${u}</span></div><div class="mb"><div style="width:${Math.min(100, 100 * v / max)}%"></div></div></div>`;
  h += `<div class="card">${bar(t.k, T.k, 'Calorías', 'kcal')}${bar(t.p, T.p, 'Proteína', 'g')}</div>`;
  const needW = [1, 3, 5].includes(wd) && k === todayK() && !NUT().w.some(x => x.d === k);
  if (needW) h += `<div class="card info"><b>Hoy toca pesarse</b><p class="muted small">En ayunas, después del baño.</p><div class="row"><input class="num" id="wkg" inputmode="decimal" placeholder="kg"><button class="btn" data-n="wsave">Guardar</button></div></div>`;
  slots(k).forEach(sl => {
    const x = D.s[sl.id] || {}, rk = x.rec || sl.rec, rec = rk ? R[rk] : null;
    h += `<div class="card meal ${x.done || x.alt ? 'ok' : ''}"><div class="exh"><div><div class="muted small">${sl.label} · ${sl.t || (rec ? rec.t : '21:00')}${rec && rec.opt ? ' · opcional' : ''}</div><h3>${x.alt ? 'Otra cosa' : rec ? rec.n : 'Cena fuera'}</h3></div>`;
    if (x.alt) h += `<span class="kc">${kc(x.alt.k)} kcal · ${kc(x.alt.p)} g P</span></div>`;
    else if (rec) { const m = macros(rec); h += `<span class="kc">${kc(m.k)} kcal · ${kc(m.p)} g P</span></div>`; }
    else h += `</div>`;
    if (x.alt) {
      h += `<div class="alt">${x.alt.photo ? `<img data-photo="${x.alt.photo}" alt="">` : ''}<div><b>${esc(x.alt.name)}</b><p class="muted small">Estimación aproximada</p></div></div>`;
      h += `<div class="row"><button class="btn ghost" data-n="est" data-s="${sl.id}">Editar</button><button class="btn ghost danger" data-n="altdel" data-s="${sl.id}">Quitar</button></div>`;
    } else {
      if (rec) h += `<details><summary class="muted small">Ingredientes</summary><ul class="ing">${rec.ing.filter(([id, q]) => q > 0 || id === 'cafe').map(([id, q]) => `<li>${q ? `${fmt(q)} ${ING[id].u} ` : ''}${ING[id].n}</li>`).join('')}</ul>${rec.tip ? `<p class="muted small">${esc(rec.tip)}</p>` : ''}</details>`;
      if (sl.ext && !x.rec) h += `<p class="muted small">${esc(sl.ext)}</p>`;
      h += `<div class="row">${rec ? `<button class="btn ${x.done ? '' : 'ghost'}" data-n="done" data-s="${sl.id}">${x.done ? '✓ Hecho' : 'Marcar hecho'}</button>` : ''}<button class="btn ${rec ? 'ghost' : ''}" data-n="est" data-s="${sl.id}">📷 ${rec ? 'Otra cosa' : 'Añadir cena'}</button>${!rec ? `<button class="btn ghost" data-n="tort" data-s="${sl.id}">🍳 Hoy tortilla</button>` : ''}</div>${x.rec ? `<button class="link small" data-n="altdel" data-s="${sl.id}">↩ Volver a cena fuera</button>` : ''}`;
    }
    h += `</div>`;
  });
  h += `<label class="card check"><input type="checkbox" data-n="crea" ${D.crea ? 'checked' : ''}> <span><b>Creatina</b> (5 g, en el batido 1)</span></label>`;
  setTimeout(hydratePhotos, 0);
  return h;
}

function vWeight() {
  const N = NUT(), ws = weeks();
  let h = `<div class="card"><h2>Registrar peso</h2><p class="muted small">Lunes, miércoles y viernes, en ayunas y después del baño.</p><div class="row"><input class="num" id="wkg" inputmode="decimal" placeholder="kg"><button class="btn" data-n="wsave">Guardar hoy</button></div></div>`;
  if (!N.w.length) return h + `<p class="muted">Aún no hay pesos.</p>`;
  // Gráfica de medias semanales
  if (ws.length >= 2) {
    const W = 320, H = 120, v = ws.map(x => x.avg), mn = Math.min(...v) - 0.3, mx = Math.max(...v) + 0.3;
    const X = i => 16 + i * (W - 32) / (ws.length - 1), Y = a => H - 16 - (a - mn) / (mx - mn) * (H - 32);
    h += `<div class="card"><h2>Media semanal</h2><svg viewBox="0 0 ${W} ${H}" class="chart"><polyline points="${ws.map((x, i) => `${X(i)},${Y(x.avg)}`).join(' ')}" fill="none" stroke="#a3e635" stroke-width="2.5"/>${ws.map((x, i) => `<circle cx="${X(i)}" cy="${Y(x.avg)}" r="3.5" fill="#a3e635"/>`).join('')}<text x="4" y="12" fill="#8b919e" font-size="11">${fmt(mx - 0.3)} kg</text><text x="4" y="${H - 2}" fill="#8b919e" font-size="11">${fmt(mn + 0.3)} kg</text></svg></div>`;
  }
  h += `<div class="card"><h2>Semanas</h2><ul class="plan">`;
  ws.slice().reverse().forEach((x, i, arr) => {
    const prev = arr[i + 1], d = prev ? x.avg - prev.avg : null;
    h += `<li><span>Semana del ${pday(x.wk).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' })}<br><small class="muted">${x.n} pesada${x.n > 1 ? 's' : ''}</small></span><span><b>${fmt(x.avg)} kg</b>${d != null ? `<br><small class="${d >= 0.15 && d <= 0.45 ? 'up' : 'muted'}">${d >= 0 ? '+' : ''}${fmt(d)} kg</small>` : ''}</span></li>`;
  });
  h += `</ul></div><div class="card"><h2>Pesadas</h2><ul class="plan">`;
  N.w.slice().sort((a, b) => b.d.localeCompare(a.d)).slice(0, 20).forEach(x => {
    h += `<li><span>${fday(x.d)}</span><span>${fmt(x.kg)} kg <button class="link danger" data-n="wdel" data-d="${x.d}">✕</button></span></li>`;
  });
  return h + `</ul></div>`;
}

function vShop() {
  const N = NUT(), R = recipes(N.lv);
  const cnt = { b1: 7, b2: 7, pasta: N.finde ? 7 : 5, tort: N.finde ? 5 : 3 };
  const tot = {};
  Object.entries(cnt).forEach(([r, c]) => R[r].ing.forEach(([id, q]) => { tot[id] = (tot[id] || 0) + q * c; }));
  const show = {
    leche: v => `${fmt(Math.ceil(v / 100) / 10)} L`, pan: v => `${Math.ceil(v / 30)} rebanadas (~${Math.ceil(v / 30 / 20)} paquete${Math.ceil(v / 30 / 20) > 1 ? 's' : ''})`, platano: v => `${Math.ceil(v / 100)} plátanos medianos`,
    huevo: v => `${v} huevos`, yogur: v => `${Math.ceil(v / 125)} yogures`, pb: v => `${kc(v)} g (unos ${Math.ceil(v / 350)} botes de 350 g)`,
  };
  let h = `<div class="card"><h2>Lista de la compra semanal</h2><label class="check"><input type="checkbox" data-n="finde" ${N.finde ? 'checked' : ''}> <span>Este finde como y ceno yo (+2 pastas, +2 tortillas)</span></label><ul class="plan">`;
  Object.keys(ING).filter(id => id !== 'cafe').forEach(id => {
    const v = tot[id]; if (!v) return;
    h += `<li><span>${ING[id].n}</span><span>${show[id] ? show[id](v) : `${kc(v)} ${ING[id].u}`}</span></li>`;
  });
  h += `<li><span>Café</span><span>el que uses</span></li></ul><p class="muted small">Calculada con tu nivel de ajuste actual: ${esc(LEVELS[N.lv])}.</p></div>`;
  return h;
}

function vPlan() {
  const N = NUT(), R = recipes(N.lv), T = target();
  let h = `<div class="card"><h2>Objetivo diario</h2><p><b>${kc(T.k)} kcal</b> · <b>${kc(T.p)} g</b> de proteína (día completo con tortilla)</p><p class="muted small">Ritmo: +0,25–0,35 kg por semana (media semanal). Nivel de ajuste: ${esc(LEVELS[N.lv])}.</p><div class="row"><button class="btn ghost" data-n="lv" data-v="-1">− Menos</button><button class="btn ghost" data-n="lv" data-v="1">+ Más</button></div></div>`;
  Object.values(R).forEach(r => {
    const m = macros(r);
    h += `<div class="card"><h2>${r.n} <span class="muted small">${r.t}${r.opt ? ' · opcional' : ''}</span></h2><ul class="ing">${r.ing.filter(([id, q]) => q > 0 || id === 'cafe').map(([id, q]) => `<li>${q ? `${fmt(q)} ${ING[id].u} ` : ''}${ING[id].n}</li>`).join('')}</ul><p class="kc">${kc(m.k)} kcal · ${kc(m.p)} P · ${kc(m.h)} H · ${kc(m.g)} G</p></div>`;
  });
  h += `<div class="card"><h2>Semana</h2><ul class="plan"><li><span>Lunes y jueves</span><span>Cena: tortilla y yogur</span></li><li><span>Martes y miércoles</span><span>Cena fuera: foto (o tortilla si cenas en tu casa)</span></li><li><span>Viernes y finde</span><span>Tortilla, o foto si cambia</span></li><li><span>Jueves</span><span>Comida a las 14:00</span></li></ul></div>`;
  h += `<div class="card"><h2>Hábitos</h2><ul class="howto"><li><b>Creatina:</b> 3–5 g al día, todos los días, sin fase de carga. Las 2–3 primeras semanas sube 1–2 kg de agua: esas semanas no se recorta.</li><li><b>Agua</b> de sobra durante el día.</li><li><b>Sueño:</b> 8 h. Sin café a partir de las 15:00–16:00.</li><li>Las cenas fuera, mejor con <b>proteína y verdura</b>.</li></ul></div>`;
  return h;
}

/* ----- Estimación de comidas (modal) ----- */
function estCalc() {
  const d = DISH.find(x => x.id === EST.type);
  let k = 0, p = 0;
  if (d) { k = d.k * EST.size; p = d.p * EST.size; }
  EST.extras.forEach(id => { const e = EXTRAS.find(x => x.id === id); k += e.k; p += e.p; });
  return { k: EST.k ?? Math.round(k / 10) * 10, p: EST.p ?? Math.round(p) };
}
function openEst(slot) {
  const x = dayRec(nday).s[slot] || {};
  EST = x.alt ? { ...x.alt.est, slot, photo: x.alt.photo } : { slot, photo: null, type: null, size: 1, extras: [], k: null, p: null };
  renderEst();
}
function renderEst() {
  const c = estCalc();
  let h = `<div class="sheet"><h2>¿Qué has comido?</h2>`;
  h += EST.photo ? `<img class="estimg" data-photo="${EST.photo}" alt="">` : '';
  h += `<label class="btn ghost">📷 ${EST.photo ? 'Cambiar foto' : 'Hacer o elegir foto'}<input type="file" accept="image/*" id="estfile" hidden></label>`;
  h += `<p class="muted small" style="margin-top:12px">Tipo de plato</p><div class="opts">${DISH.map(d => `<button data-n="etype" data-v="${d.id}" class="${EST.type === d.id ? 'on' : ''}">${esc(d.n)}</button>`).join('')}</div>`;
  h += `<p class="muted small">Ración</p><div class="seg">${SIZES.map(([n, f]) => `<button data-n="esize" data-v="${f}" class="${EST.size === f ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  h += `<p class="muted small">Además</p><div class="opts row wrap">${EXTRAS.map(e => `<button data-n="eext" data-v="${e.id}" class="${EST.extras.includes(e.id) ? 'on' : ''}">${e.n}</button>`).join('')}</div>`;
  h += `<div class="card"><div class="row"><label class="fld">kcal<input inputmode="numeric" id="ek" value="${c.k || ''}"></label><label class="fld">Proteína (g)<input inputmode="numeric" id="ep" value="${c.p || ''}"></label></div><p class="muted small">Calculado según lo elegido; puedes corregirlo a mano.</p></div>`;
  h += `<button class="btn big" data-n="esave">Guardar</button><button class="btn ghost" data-n="ecancel">Cancelar</button></div>`;
  openModal(h); hydratePhotos();
}

/* ----- Eventos ----- */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-n]');
  if (!t || t.tagName === 'INPUT') return;
  const a = t.dataset.n, N = NUT();
  const re = () => { save(); render(); };
  switch (a) {
    case 'ntab': ntab = t.dataset.v; render(); break;
    case 'dprev': nday = addDays(nday, -1); render(); break;
    case 'dnext': if (nday < todayK()) { nday = addDays(nday, 1); render(); } break;
    case 'done': { const D = dayRec(nday), s = t.dataset.s, cur = D.s[s] || {}; D.s[s] = { ...(cur.rec ? { rec: cur.rec } : {}), ...(cur.done ? {} : { done: true }) }; re(); break; }
    case 'altdel': { const D = dayRec(nday), x = D.s[t.dataset.s]; if (x && x.alt && x.alt.photo) delPhoto(x.alt.photo).catch(() => {}); D.s[t.dataset.s] = {}; re(); break; }
    case 'est': openEst(t.dataset.s); break;
    case 'tort': dayRec(nday).s[t.dataset.s] = { rec: 'tort' }; re(); break;
    case 'etype': EST.type = t.dataset.v; EST.k = EST.p = null; renderEst(); break;
    case 'esize': EST.size = +t.dataset.v; EST.k = EST.p = null; renderEst(); break;
    case 'eext': { const v = t.dataset.v; EST.extras = EST.extras.includes(v) ? EST.extras.filter(x => x !== v) : [...EST.extras, v]; EST.k = EST.p = null; renderEst(); break; }
    case 'esave': {
      const c = estCalc(), d = DISH.find(x => x.id === EST.type);
      if (!c.k) { alert('Elige un tipo de plato o escribe las kcal.'); return; }
      const ex = EST.extras.map(id => EXTRAS.find(x => x.id === id).n.toLowerCase());
      const name = (d ? `${d.n}${EST.size !== 1 ? ` (${SIZES.find(s => s[1] === EST.size)[0].toLowerCase()})` : ''}` : 'Comida') + (ex.length ? ` + ${ex.join(', ')}` : '');
      const { slot, photo, ...est } = EST;
      dayRec(nday).s[slot] = { alt: { name, k: c.k, p: c.p, photo, est } };
      EST = null; save(); closeModal(); break;
    }
    case 'ecancel': EST = null; closeModal(); break;
    case 'wsave': {
      const v = num(document.getElementById('wkg').value);
      if (!v || v < 30 || v > 200) { alert('Escribe tu peso en kg (p. ej. 60,4).'); return; }
      const k = todayK(); N.w = N.w.filter(x => x.d !== k); N.w.push({ d: k, kg: v }); re(); break;
    }
    case 'wdel': if (confirm('¿Borrar esta pesada?')) { N.w = N.w.filter(x => x.d !== t.dataset.d); re(); } break;
    case 'adj-ok': { const p = pendingAdjust(); N.dec[p.wk] = { from: p.from, to: p.to, diff: p.diff }; N.lv = p.to; re(); break; }
    case 'adj-no': { const p = pendingAdjust(); N.dec[p.wk] = { ignored: true, diff: p.diff }; re(); break; }
    case 'lv': N.lv = Math.max(-1, Math.min(3, N.lv + +t.dataset.v)); re(); break;
  }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'estfile' && t.files[0]) {
    try {
      const b = await compress(t.files[0]), id = `${nday}-${EST.slot}-${Date.now()}`;
      await putPhoto(id, b);
      if (EST.photo) delPhoto(EST.photo).catch(() => {});
      EST.photo = id; renderEst();
    } catch (err) { alert('No se pudo leer la foto.'); }
  }
  if (t.id === 'ek') EST.k = num(t.value);
  if (t.id === 'ep') EST.p = num(t.value);
  if (t.dataset.n === 'crea') { const D = dayRec(nday); D.crea = t.checked; if (t.checked && !NUT().creaStart) NUT().creaStart = nday; save(); }
  if (t.dataset.n === 'finde') { NUT().finde = t.checked; save(); render(); }
});
