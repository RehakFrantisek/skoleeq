// Slepá mapa ČR – rozhraní. Logika (vzdálenosti, hodnocení, sestavení kola) je v logic.js.
// Všechen text z dat se vkládá přes textContent / setAttribute, nikdy přes innerHTML.
import { MAPA } from './data.js';
import {
  KATEGORIE, VRSTVY, PREDVOLBY_PODKLADU, PREDVOLBY_KATEGORII, POCTY, VYCHOZI,
  normalizujNastaveni, nastaveniZAdresy, nastaveniDoAdresy, predvolbaPodkladu, sameSet,
  sestavKolo, vyhodnot, hodnoceni, formatKm, viditelneVrstvy, shrnuti, objektyKategorii
} from './logic.js';

const KLIC = 'vyukovy-portal:slepa-mapa:v1';
const NS = 'http://www.w3.org/2000/svg';
const $ = id => document.getElementById(id);
const svg = $('mapa');

// ---------- uložení ----------
function nactiUlozene() {
  try { const r = localStorage.getItem(KLIC); return r ? JSON.parse(r) : null; } catch { return null; }
}
function uloz() {
  try { localStorage.setItem(KLIC, JSON.stringify(stav.nastaveni)); } catch { /* soukromý režim: nevadí */ }
}

const stav = {
  nastaveni: normalizujNastaveni(nastaveniZAdresy(location.search) ?? nactiUlozene() ?? VYCHOZI),
  kolo: [], idx: 0, vysledky: [], faze: 'nastaveni',
  k: 1, cx: 0, cy: 0, kFit: 1, bbox: null, kurzor: null
};

// ---------- pomocné SVG ----------
function el(name, attrs = {}, parent) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}
const cesta = (okruh, zavrit) => 'M' + okruh.map(p => p[0] + ' ' + p[1]).join('L') + (zavrit ? 'Z' : '');
const srovnej = n => document.createTextNode(n);
function stred(okruh) {   // těžiště obdélníku opsaného (stačí pro popisek)
  const xs = okruh.map(p => p[0]), ys = okruh.map(p => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

// ---------- vrstvy mapy ----------
const vr = {};   // skupiny vrstev
const mestaEl = new Map();   // název města -> [kruh, popisek]
function sestavMapu() {
  for (const g of ['obrys', 'pohori', 'kraje', 'reky', 'mesta', 'odhaleni', 'zamerovac']) {
    vr[g] = el('g', { class: g === 'odhaleni' || g === 'zamerovac' ? g : 'l-' + g }, svg);
  }
  const o = el('path', { d: cesta(MAPA.obrys[0], true), class: 'l-obrys' }, vr.obrys);
  o.setAttribute('vector-effect', 'non-scaling-stroke');
  for (const k of MAPA.kraje) for (const r of k.okruhy) el('path', { d: cesta(r, true) }, vr.kraje);
  for (const r of MAPA.reky) for (const u of r.useky) el('path', { d: cesta(u, false) }, vr.reky);
  for (const p of MAPA.pohori) {
    el('path', { d: cesta(p.osa, false), 'stroke-width': p.r * 2 }, vr.pohori);
    const [x, y] = stred(p.osa);
    const t = el('text', { x, y, 'text-anchor': 'middle' }, vr.pohori); t.textContent = p.nazev;
  }
  for (const m of MAPA.mesta.filter(m => m.druh === 'krajske')) {
    const c = el('circle', { cx: m.x, cy: m.y }, vr.mesta);
    const t = el('text', { x: m.x + 6, y: m.y - 5 }, vr.mesta); t.textContent = m.nazev;
    mestaEl.set(m.nazev, [c, t]);
  }
  const zam = vr.zamerovac;
  zam.setAttribute('hidden', '');
  el('line', { class: 'zx' }, zam); el('line', { class: 'zy' }, zam); el('circle', {}, zam);
  for (const e of svg.querySelectorAll('path,line')) if (!e.closest('.l-pohori')) e.setAttribute('vector-effect', 'non-scaling-stroke');
  const pts = MAPA.obrys[0];
  stav.bbox = {
    x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])),
    y0: Math.min(...pts.map(p => p[1])), y1: Math.max(...pts.map(p => p[1]))
  };
}

// ---------- zobrazení (pan / zoom) ----------
const velikost = () => { const r = svg.getBoundingClientRect(); return { w: Math.max(r.width, 1), h: Math.max(r.height, 1) }; };
function aplikujPohled() {
  const { w, h } = velikost();
  const k = stav.k;
  svg.setAttribute('viewBox', `${stav.cx - w * k / 2} ${stav.cy - h * k / 2} ${w * k} ${h * k}`);
  svg.style.setProperty('--kmpx', k.toFixed(4));
  svg.classList.toggle('zoomed', k < stav.kFit * 0.45);
}
function celaCR() {
  const { w, h } = velikost(), b = stav.bbox, okraj = 24;
  stav.kFit = Math.max((b.x1 - b.x0) / (w - 2 * okraj), (b.y1 - b.y0) / (h - 2 * okraj));
  stav.k = stav.kFit; stav.cx = (b.x0 + b.x1) / 2; stav.cy = (b.y0 + b.y1) / 2;
  aplikujPohled();
}
function zoomKolem(faktor, sx, sy) {   // sx, sy = bod v souřadnicích mapy, který zůstane na místě
  const novy = Math.min(stav.kFit * 1.15, Math.max(0.04, stav.k / faktor));
  const f = novy / stav.k;
  stav.cx = sx - (sx - stav.cx) * f; stav.cy = sy - (sy - stav.cy) * f; stav.k = novy;
  aplikujPohled();
}
function naMapu(clientX, clientY) {
  const m = svg.getScreenCTM(); if (!m) return [0, 0];
  const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
  return [p.x, p.y];
}
function prizpusobNa(body) {   // zobrazí všechny body (po odhalení, když jsou mimo záběr)
  const { w, h } = velikost();
  const xs = body.map(p => p[0]), ys = body.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const v = [stav.cx - w * stav.k / 2, stav.cy - h * stav.k / 2, stav.cx + w * stav.k / 2, stav.cy + h * stav.k / 2];
  const ok = x0 > v[0] + 20 * stav.k && x1 < v[2] - 20 * stav.k && y0 > v[1] + 60 * stav.k && y1 < v[3] - 20 * stav.k;
  if (ok) return;
  const sirka = Math.max(x1 - x0, 60) * 1.5, vyska = Math.max(y1 - y0, 60) * 1.5;
  stav.k = Math.min(stav.kFit, Math.max(sirka / w, vyska / h));
  stav.cx = (x0 + x1) / 2; stav.cy = (y0 + y1) / 2;
  aplikujPohled();
}

// ---------- ukazatel: klik, tažení, štípnutí ----------
const ptrs = new Map();
let tah = null;
svg.addEventListener('pointerdown', e => {
  svg.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
  tah = { pohyb: false, vzd: ptrs.size === 2 ? vzdPtrs() : 0 };
});
svg.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 8) tah.pohyb = true;
  if (!tah.pohyb) return;
  if (ptrs.size === 1) {
    stav.cx -= dx * stav.k; stav.cy -= dy * stav.k; aplikujPohled();
  } else if (ptrs.size === 2) {
    const d = vzdPtrs(); const [a, b] = [...ptrs.values()];
    if (tah.vzd) { const [mx, my] = naMapu((a.x + b.x) / 2, (a.y + b.y) / 2); zoomKolem(d / tah.vzd, mx, my); }
    tah.vzd = d;
  }
});
const vzdPtrs = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
svg.addEventListener('pointerup', e => {
  const p = ptrs.get(e.pointerId); ptrs.delete(e.pointerId);
  if (p && tah && !tah.pohyb && ptrs.size === 0) klikNaMapu(naMapu(e.clientX, e.clientY));
  if (ptrs.size === 0) tah = null; else if (tah) { tah.pohyb = true; tah.vzd = 0; }
});
svg.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); if (!ptrs.size) tah = null; });
svg.addEventListener('wheel', e => {
  e.preventDefault();
  const [mx, my] = naMapu(e.clientX, e.clientY);
  zoomKolem(e.deltaY < 0 ? 1.25 : 0.8, mx, my);
}, { passive: false });
$('z-in').addEventListener('click', () => zoomKolem(1.5, stav.cx, stav.cy));
$('z-out').addEventListener('click', () => zoomKolem(1 / 1.5, stav.cx, stav.cy));
$('z-reset').addEventListener('click', celaCR);
new ResizeObserver(() => { if (stav.faze === 'hra') aplikujPohled(); }).observe($('mapbox'));

// ---------- klávesnicový křížek ----------
function ukazKurzor(zap) {
  vr.zamerovac.toggleAttribute('hidden', !zap);
  if (!zap) return;
  const [x, y] = stav.kurzor, r = 18 * stav.k;
  const zx = vr.zamerovac.querySelector('.zx'), zy = vr.zamerovac.querySelector('.zy');
  zx.setAttribute('x1', x - r); zx.setAttribute('x2', x + r); zx.setAttribute('y1', y); zx.setAttribute('y2', y);
  zy.setAttribute('y1', y - r); zy.setAttribute('y2', y + r); zy.setAttribute('x1', x); zy.setAttribute('x2', x);
  const c = vr.zamerovac.querySelector('circle'); c.setAttribute('cx', x); c.setAttribute('cy', y);
}
function posunKurzor(dx, dy, velky) {
  if (!stav.kurzor) stav.kurzor = [stav.cx, stav.cy];
  const krok = (velky ? 40 : 12) * stav.k;
  stav.kurzor = [stav.kurzor[0] + dx * krok, stav.kurzor[1] + dy * krok];
  ukazKurzor(true);
}

// ---------- průběh kola ----------
const cur = () => stav.kolo[stav.idx];
const vysl = () => stav.vysledky[stav.idx];

function spust(kolo) {
  stav.kolo = kolo; stav.idx = 0; stav.vysledky = new Array(kolo.length).fill(null); stav.kurzor = null;
  ukazFazi('hra');
  celaCR();
  zobrazObjekt();
  $('task-nazev').focus({ preventScroll: true });
}

function ukazFazi(f) {
  stav.faze = f;
  $('s-nastaveni').hidden = f !== 'nastaveni';
  $('s-hra').hidden = f !== 'hra';
  $('s-konec').hidden = f !== 'konec';
  $('progress').hidden = f !== 'hra';
  $('btn-nastaveni-bar').hidden = f === 'nastaveni';
  if (f === 'hra') { nakresliPodkladBar(); }
}

function zobrazObjekt() {
  const o = cur(), v = vysl();
  $('progress-n').textContent = String(stav.idx + 1);
  $('progress-all').textContent = String(stav.kolo.length);
  $('task-kat').textContent = KATEGORIE.find(k => k.id === o.kat)?.nazev ?? '';
  $('task-nazev').textContent = o.nazev;
  $('btn-zpet').disabled = stav.idx === 0;
  stav.kurzor = null; ukazKurzor(false);
  vr.odhaleni.replaceChildren();
  if (v) kresliOdhaleni(o, v); else zrusOdhaleni();
  nastavVrstvy();
  const posledni = stav.idx === stav.kolo.length - 1;
  const tl = $('btn-dalsi');
  tl.classList.toggle('is-reveal', !v);
  $('dalsi-txt').textContent = !v ? 'Ukázat polohu' : posledni ? 'Dokončit' : 'Další objekt';
  $('side-napoveda').hidden = !!v;
}

function zrusOdhaleni() {
  $('vysledek').hidden = true; $('legenda').hidden = true; $('task-vysledek').hidden = true;
}

function klikNaMapu(bod) {
  if (stav.faze !== 'hra' || vysl()) return;
  odhal(bod);
}

function odhal(klik) {
  const o = cur();
  let v;
  if (klik) {
    const r = vyhodnot(o, klik);
    v = { objekt: o, klik, bod: r.bod, d: r.d, uvnitr: r.uvnitr, hodnoceni: hodnoceni(o.typ, r.d), ukazano: false };
  } else {
    v = { objekt: o, klik: null, bod: null, d: 0, uvnitr: false, hodnoceni: null, ukazano: true };
  }
  stav.vysledky[stav.idx] = v;
  stav.kurzor = null; ukazKurzor(false);
  zobrazObjekt();
  const text = v.ukazano ? `${o.nazev}: poloha ukázána.` : `${o.nazev}: ${HOD[v.hodnoceni]}, ${v.uvnitr ? 'uvnitř oblasti' : formatKm(v.d)}.`;
  $('announce').textContent = text;
}

const HOD = { presne: 'Přesně', blizko: 'Blízko', daleko: 'Daleko' };

function kresliOdhaleni(o, v) {
  const g = vr.odhaleni; g.replaceChildren();
  const body = [];
  if (o.typ === 'cara') for (const cls of ['hl-halo', 'hl-cara']) for (const u of o.geom.useky) el('path', { d: cesta(u, false), class: cls }, g);
  if (o.typ === 'oblast' && o.geom.osa) el('path', { d: cesta(o.geom.osa, false), class: 'hl-pas', 'stroke-width': o.geom.r * 2 }, g);
  else if (o.typ === 'oblast') for (const r of o.geom.okruhy) el('path', { d: cesta(r, true), class: 'hl-oblast' }, g);
  let popisBod;
  if (o.typ === 'bod') { el('circle', { cx: o.geom[0], cy: o.geom[1], class: 'spravne' }, g); popisBod = o.geom; body.push(o.geom); }
  else {
    const r = o.typ === 'cara' ? o.geom.useky.flat() : (o.geom.osa ?? o.geom.okruhy[0]);
    popisBod = v.bod && !v.uvnitr ? v.bod : stred(r);
    body.push(...(o.typ === 'cara' ? [o.geom.useky.flat()[0]] : [stred(r)]));
    if (v.bod) body.push(v.bod);
  }
  const nazev = el('text', { x: popisBod[0] + 12 * stav.k, y: popisBod[1] - 12 * stav.k, class: 'nazev' }, g);
  nazev.textContent = o.nazev;
  if (v.klik) {
    body.push(v.klik);
    if (v.d > 0.5 && v.bod) {
      el('line', { x1: v.klik[0], y1: v.klik[1], x2: v.bod[0], y2: v.bod[1], class: 'spojnice' }, g).setAttribute('vector-effect', 'non-scaling-stroke');
      const st = el('g', { class: 'stitek' }, g);
      const mx = (v.klik[0] + v.bod[0]) / 2, my = (v.klik[1] + v.bod[1]) / 2;
      const rect = el('rect', { rx: 8 * stav.k }, st);
      const t = el('text', { x: mx, y: my }, st); t.textContent = formatKm(v.d);
      const bb = t.getBBox(), pad = 8 * stav.k;
      for (const [a, b] of [['x', bb.x - pad], ['y', bb.y - pad / 2], ['width', bb.width + 2 * pad], ['height', bb.height + pad]]) rect.setAttribute(a, b);
    }
    el('circle', { cx: v.klik[0], cy: v.klik[1], class: 'klik' }, g);
  }
  prizpusobNa(body);
  // postranní panel
  const panel = $('vysledek');
  panel.hidden = false;
  panel.dataset.h = v.ukazano ? 'ukazano' : v.hodnoceni;
  $('v-badge').textContent = v.ukazano ? 'Poloha ukázána' : HOD[v.hodnoceni];
  $('v-km').textContent = v.ukazano ? o.nazev : v.uvnitr ? 'Uvnitř' : formatKm(v.d);
  $('v-popis').textContent = (v.ukazano ? '' : v.uvnitr ? `${o.nazev} – trefil jsi oblast. ` : `Vzdálenost od: ${o.nazev}. `) + o.popis;
  $('legenda').hidden = !v.klik;
  const tv = $('task-vysledek');
  tv.hidden = true;
}

// ---------- podklad ----------
function nastavVrstvy() {
  const o = stav.faze === 'hra' ? cur() : null, odhaleno = !!(o && vysl());
  const { vrstvy, skryte } = viditelneVrstvy(stav.nastaveni.vrstvy, o, odhaleno);
  for (const id of ['obrys', 'kraje', 'reky', 'pohori', 'mesta']) vr[id].toggleAttribute('hidden', !vrstvy.includes(id));   // SVG prvky nemají vlastnost .hidden
  for (const [n, [c, t]] of mestaEl) {
    const skryt = !!o && !odhaleno && o.typ === 'bod' && o.nazev === n;
    c.toggleAttribute('hidden', skryt); t.toggleAttribute('hidden', skryt);
  }
  const s = $('skryto');
  const jmena = { reky: 'Řeky', pohori: 'Pohoří', kraje: 'Hranice krajů' };
  s.hidden = !skryte.length;
  s.textContent = skryte.length ? `${jmena[skryte[0]]} jsou skryté, hádáš je` : '';
  if (skryte[0] === 'kraje') s.textContent = 'Hranice krajů jsou skryté, hádáš kraj';
  // předvolby + zaškrtávátka
  const pred = predvolbaPodkladu(stav.nastaveni.vrstvy);
  for (const b of $('podklad-seg').children) b.setAttribute('aria-pressed', String(b.dataset.pred === pred));
  for (const c of $('vrstvy-hra').querySelectorAll('input')) c.checked = stav.nastaveni.vrstvy.includes(c.value);
}
function nastavVrstvyZ(vrstvy) {
  stav.nastaveni.vrstvy = VRSTVY.map(v => v.id).filter(id => vrstvy.includes(id));
  uloz(); nastavVrstvy(); aktualizujNastaveniUI();
}
function nakresliPodkladBar() {
  const seg = $('podklad-seg'); seg.replaceChildren();
  for (const [id, p] of Object.entries(PREDVOLBY_PODKLADU)) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = p.nazev; b.dataset.pred = id;
    b.addEventListener('click', () => nastavVrstvyZ(p.vrstvy));
    seg.appendChild(b);
  }
  const box = $('vrstvy-hra'); box.replaceChildren();
  for (const v of VRSTVY) {
    const l = document.createElement('label'); l.className = 'check';
    const i = document.createElement('input'); i.type = 'checkbox'; i.value = v.id;
    i.addEventListener('change', () => {
      const akt = new Set(stav.nastaveni.vrstvy); i.checked ? akt.add(v.id) : akt.delete(v.id); nastavVrstvyZ([...akt]);
    });
    const s = document.createElement('span'); s.textContent = v.nazev;
    l.append(i, s); box.appendChild(l);
  }
  nastavVrstvy();
}

// ---------- navigace ----------
function dalsi() {
  if (stav.faze !== 'hra') return;
  if (!vysl()) { odhal(null); return; }
  if (stav.idx >= stav.kolo.length - 1) { konec(); return; }
  stav.idx++; zobrazObjekt();
  $('announce').textContent = `Objekt ${stav.idx + 1} z ${stav.kolo.length}: ${cur().nazev}`;
}
function zpet() {
  if (stav.faze !== 'hra' || stav.idx === 0) return;
  stav.idx--; zobrazObjekt();
}
$('btn-dalsi').addEventListener('click', dalsi);
$('btn-zpet').addEventListener('click', zpet);

function konec() {
  const s = shrnuti(stav.vysledky.filter(Boolean));
  ukazFazi('konec');
  const st = $('konec-stats'); st.replaceChildren();
  for (const [cls, n, txt] of [['presne', s.presne, 'Přesně'], ['blizko', s.blizko, 'Blízko'], ['daleko', s.daleko, 'Daleko'], ['', s.ukazano, 'Jen ukázáno']]) {
    const d = document.createElement('div'); d.className = 'stat stat--' + cls;
    const b = document.createElement('b'); b.textContent = String(n);
    d.append(b, srovnej(txt)); st.appendChild(d);
  }
  const box = $('konec-nejhorsi'); box.replaceChildren();
  if (s.nejhorsi.length) {
    const h = document.createElement('h3'); h.textContent = 'Nejdál od cíle'; box.appendChild(h);
    const ol = document.createElement('ol'); ol.className = 'nejhorsi';
    for (const v of s.nejhorsi) {
      const li = document.createElement('li');
      li.textContent = `${v.objekt.nazev} – ${v.uvnitr ? 'uvnitř' : formatKm(v.d)}`; ol.appendChild(li);
    }
    box.appendChild(ol);
  }
  $('btn-znovu-spatne').hidden = s.kProjiti.length === 0;
  $('btn-znovu-spatne').textContent = `Projít znovu (${s.kProjiti.length}), které nevyšly`;
  $('konec-h').focus();
}
$('btn-znovu-spatne').addEventListener('click', () => {
  const s = shrnuti(stav.vysledky.filter(Boolean));
  if (s.kProjiti.length) spust(s.kProjiti);
});
$('btn-nove-kolo').addEventListener('click', () => spust(sestavKolo(MAPA, stav.nastaveni)));
$('btn-zmenit').addEventListener('click', () => { ukazFazi('nastaveni'); $('nast-h').focus(); });
$('btn-nastaveni-bar').addEventListener('click', () => {
  if (stav.faze === 'hra' && !confirm('Vrátit se k nastavení? Rozehrané kolo se ukončí.')) return;
  ukazFazi('nastaveni'); $('nast-h').focus();
});

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (stav.faze !== 'hra') return;
  const t = e.target instanceof Element ? e.target : document.body;
  const naOvladaci = !!t.closest('button, summary, select, input, textarea, a');
  const vstup = !!t.closest('select, input, textarea');
  const k = e.key;
  if (k === 'ArrowRight' || k === 'PageDown' || k === ' ') {
    if (vstup || (k === ' ' && naOvladaci)) return;
    e.preventDefault(); dalsi(); return;
  }
  if (k === 'ArrowLeft' || k === 'PageUp') {
    if (vstup) return;
    e.preventDefault(); zpet(); return;
  }
  if (t === svg) {
    const smer = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0] }[k.toLowerCase()];
    if (smer) { e.preventDefault(); if (!vysl()) posunKurzor(smer[0], smer[1], e.shiftKey); return; }
    if (k === 'Enter' && stav.kurzor && !vysl()) { e.preventDefault(); odhal(stav.kurzor); return; }
    if (k === 'Escape') { stav.kurzor = null; ukazKurzor(false); return; }
    if (k === '+' || k === '=') { zoomKolem(1.5, stav.cx, stav.cy); return; }
    if (k === '-') { zoomKolem(1 / 1.5, stav.cx, stav.cy); return; }
    if (k === '0') celaCR();
  }
});

// ---------- nastavení ----------
function nakresliNastaveni() {
  const skup = $('kategorie'); skup.replaceChildren();
  const poSkupinach = new Map();
  for (const k of KATEGORIE) { if (!poSkupinach.has(k.skupina)) poSkupinach.set(k.skupina, []); poSkupinach.get(k.skupina).push(k); }
  for (const [nazev, kats] of poSkupinach) {
    const d = document.createElement('div'); d.className = 'group';
    const h = document.createElement('h3'); h.textContent = nazev; d.appendChild(h);
    for (const k of kats) {
      const l = document.createElement('label'); l.className = 'check';
      const i = document.createElement('input'); i.type = 'checkbox'; i.value = k.id; i.name = 'kategorie';
      const s = document.createElement('span'); s.textContent = k.nazev + ' ';
      const m = document.createElement('small'); m.textContent = `(${objektyKategorii(MAPA, [k.id]).length})`;
      s.appendChild(m); l.append(i, s); d.appendChild(l);
      i.addEventListener('change', () => {
        const akt = new Set(stav.nastaveni.kategorie); i.checked ? akt.add(k.id) : akt.delete(k.id);
        stav.nastaveni.kategorie = [...akt]; zmenaNastaveni();
      });
    }
    skup.appendChild(d);
  }
  const pv = $('predvolby-podkladu'); pv.replaceChildren();
  for (const [id, p] of Object.entries(PREDVOLBY_PODKLADU)) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn--ghost btn--small'; b.textContent = p.nazev; b.dataset.pred = id;
    b.addEventListener('click', () => { stav.nastaveni.vrstvy = p.vrstvy.slice(); zmenaNastaveni(); });
    pv.appendChild(b);
  }
  const vv = $('vrstvy'); vv.replaceChildren();
  for (const v of VRSTVY) {
    const l = document.createElement('label'); l.className = 'check';
    const i = document.createElement('input'); i.type = 'checkbox'; i.value = v.id; i.name = 'vrstva';
    const s = document.createElement('span'); s.textContent = v.nazev;
    l.append(i, s); vv.appendChild(l);
    i.addEventListener('change', () => {
      const akt = new Set(stav.nastaveni.vrstvy); i.checked ? akt.add(v.id) : akt.delete(v.id);
      stav.nastaveni.vrstvy = VRSTVY.map(x => x.id).filter(id => akt.has(id)); zmenaNastaveni();
    });
  }
  const sel = $('pocet');
  for (const n of POCTY) { const o = document.createElement('option'); o.value = String(n); o.textContent = n === 0 ? 'Všechny vybrané' : String(n); sel.appendChild(o); }
  sel.addEventListener('change', () => { stav.nastaveni.pocet = Number(sel.value); zmenaNastaveni(); });
  $('poradi').addEventListener('change', e => { stav.nastaveni.poradi = e.target.value; zmenaNastaveni(); });
  for (const b of document.querySelectorAll('[data-kat-predvolba]')) {
    b.addEventListener('click', () => { stav.nastaveni.kategorie = PREDVOLBY_KATEGORII[b.dataset.katPredvolba].kategorie.slice(); zmenaNastaveni(); });
  }
}
function zmenaNastaveni() { stav.nastaveni = normalizujNastaveni({ ...stav.nastaveni, vrstvy: stav.nastaveni.vrstvy }); uloz(); aktualizujNastaveniUI(); }
function aktualizujNastaveniUI() {
  const n = stav.nastaveni;
  for (const i of document.querySelectorAll('input[name="kategorie"]')) i.checked = n.kategorie.includes(i.value);
  for (const i of document.querySelectorAll('input[name="vrstva"]')) i.checked = n.vrstvy.includes(i.value);
  const pred = predvolbaPodkladu(n.vrstvy);
  for (const b of $('predvolby-podkladu').children) b.setAttribute('aria-pressed', String(b.dataset.pred === pred));
  for (const b of document.querySelectorAll('[data-kat-predvolba]')) b.setAttribute('aria-pressed', String(sameSet(PREDVOLBY_KATEGORII[b.dataset.katPredvolba].kategorie, n.kategorie)));
  $('pocet').value = String(n.pocet); $('poradi').value = n.poradi;
  const celkem = objektyKategorii(MAPA, n.kategorie).length;
  $('kat-pocet').textContent = `Vybráno ${celkem} objektů${n.pocet && n.pocet < celkem ? `, v kole jich bude ${n.pocet}` : ''}.`;
}
$('form-nastaveni').addEventListener('submit', e => {
  e.preventDefault();
  const kolo = sestavKolo(MAPA, stav.nastaveni);
  if (!kolo.length) { $('kat-pocet').textContent = 'Vyber aspoň jednu kategorii.'; return; }
  spust(kolo);
});
$('btn-odkaz').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}?${nastaveniDoAdresy(stav.nastaveni)}`;
  let msg;
  try { await navigator.clipboard.writeText(url); msg = 'Odkaz je zkopírovaný. Ulož si ho do záložek.'; } catch { msg = `Zkopíruj ručně: ${url}`; }
  $('odkaz-stav').textContent = msg;
});

// ---------- start ----------
sestavMapu();
nakresliNastaveni();
aktualizujNastaveniUI();
ukazFazi('nastaveni');
