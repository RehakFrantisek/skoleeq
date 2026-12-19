// Čistá logika Slepé mapy ČR (bez DOM) – testovaná v tests/unit/slepa-mapa.test.mjs.
// Souřadnice jsou rovinné kilometry (viz scripts/build-slepa-mapa-data.mjs), vzdálenost je tedy eukleidovská.

/** Kategorie hádaných objektů. `skupina` jen třídí zaškrtávátka v nastavení. */
export const KATEGORIE = [
  { id: 'mesta-krajska', skupina: 'Města', nazev: 'Krajská města', typ: 'bod' },
  { id: 'mesta-okresni', skupina: 'Města', nazev: 'Okresní města', typ: 'bod' },
  { id: 'mesta-vetsi', skupina: 'Města', nazev: 'Další větší města', typ: 'bod' },
  { id: 'reky', skupina: 'Příroda', nazev: 'Řeky', typ: 'cara' },
  { id: 'pohori', skupina: 'Příroda', nazev: 'Pohoří a vrchoviny', typ: 'oblast' },
  { id: 'vrcholy', skupina: 'Příroda', nazev: 'Nejvyšší vrcholy', typ: 'bod' },
  { id: 'nadrze', skupina: 'Příroda', nazev: 'Přehrady a jezera', typ: 'bod' },
  { id: 'kraje', skupina: 'Správní celky', nazev: 'Kraje', typ: 'oblast' }
];

/** Vrstvy podkladu (pro orientaci). */
export const VRSTVY = [
  { id: 'obrys', nazev: 'Obrys ČR', povinna: true },   // bez obrysu by mapa byla prázdná
  { id: 'kraje', nazev: 'Hranice krajů' },
  { id: 'reky', nazev: 'Řeky' },
  { id: 'pohori', nazev: 'Pohoří' },
  { id: 'mesta', nazev: 'Velká města' }
];

export const PREDVOLBY_PODKLADU = {
  slepa: { nazev: 'Slepá', vrstvy: ['obrys'] },
  kraje: { nazev: 'S kraji', vrstvy: ['obrys', 'kraje'] },
  reky: { nazev: 'S řekami', vrstvy: ['obrys', 'kraje', 'reky'] },
  podrobna: { nazev: 'Podrobná', vrstvy: ['obrys', 'kraje', 'reky', 'pohori', 'mesta'] }
};

export const PREDVOLBY_KATEGORII = {
  krajska: { nazev: 'Jen krajská města', kategorie: ['mesta-krajska'] },
  mesta: { nazev: 'Všechna města', kategorie: ['mesta-krajska', 'mesta-okresni', 'mesta-vetsi'] },
  priroda: { nazev: 'Příroda', kategorie: ['reky', 'pohori', 'vrcholy', 'nadrze'] },
  vse: { nazev: 'Vše', kategorie: KATEGORIE.map(k => k.id) }
};

export const VYCHOZI = {
  kategorie: ['mesta-krajska'],
  vrstvy: ['obrys', 'kraje'],
  pocet: 15,            // 0 = všechny vybrané objekty
  poradi: 'nahodne',    // 'nahodne' | 'abeceda'
  vyber: {}             // { [kategorie]: [id objektu, …] } – jen vybrané položky; chybí = celá kategorie
};

const ID_KAT = new Set(KATEGORIE.map(k => k.id));
const ID_VRSTEV = new Set(VRSTVY.map(v => v.id));
export const POCTY = [5, 10, 15, 20, 30, 0];

/** Ošetří (např. z localStorage nebo adresy) nastavení; neznámé hodnoty zahodí. */
export function normalizujNastaveni(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const kategorie = [...new Set((Array.isArray(r.kategorie) ? r.kategorie : []).filter(k => ID_KAT.has(k)))];
  const vrstvy = Array.isArray(r.vrstvy) ? [...new Set(r.vrstvy.filter(v => ID_VRSTEV.has(v)))] : null;
  return {
    kategorie: kategorie.length ? kategorie : VYCHOZI.kategorie.slice(),
    vrstvy: vrstvy ? VRSTVY.map(v => v.id).filter(id => id === 'obrys' || vrstvy.includes(id)) : VYCHOZI.vrstvy.slice(),
    pocet: Number.isInteger(r.pocet) && r.pocet >= 0 && r.pocet <= 500 ? r.pocet : VYCHOZI.pocet,
    poradi: r.poradi === 'abeceda' ? 'abeceda' : 'nahodne',
    vyber: normalizujVyber(r.vyber)
  };
}

function normalizujVyber(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [kat, ids] of Object.entries(raw)) {
    if (!ID_KAT.has(kat) || !Array.isArray(ids)) continue;
    const u = [...new Set(ids.filter(x => typeof x === 'string' && x))];
    if (u.length) out[kat] = u;
  }
  return out;
}

// ---------- výběr položek v adrese ----------
// Vybrané položky kategorie se do adresy ukládají jako bitová maska nad seznamem id seřazeným podle kódu znaků:
// `v=<kategorie>.<počet položek>.<hex>`. Když se počet položek v datech změní (nová verze dat), výběr se zahodí
// a hraje se celá kategorie – lepší než tiše hádat jiná místa.
const poradiId = (mapa, kat) => objektyKategorii(mapa, [kat]).map(o => o.id.slice(kat.length + 1)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

export function kodujVyber(mapa, kat, ids) {
  const vse = poradiId(mapa, kat), mn = new Set(ids);
  const nib = new Array(Math.ceil(vse.length / 4)).fill(0);
  vse.forEach((id, i) => { if (mn.has(id)) nib[i >> 2] |= 1 << (i & 3); });
  return `${kat}.${vse.length}.${nib.map(n => n.toString(16)).join('')}`;
}

export function dekodujVyber(mapa, s) {
  const m = /^([a-z-]+)\.(\d+)\.([0-9a-f]+)$/.exec(String(s).trim());
  if (!m || !ID_KAT.has(m[1])) return null;
  const vse = poradiId(mapa, m[1]);
  if (vse.length !== Number(m[2]) || m[3].length !== Math.ceil(vse.length / 4)) return null;
  const ids = vse.filter((_, i) => (parseInt(m[3][i >> 2], 16) >> (i & 3)) & 1);
  return ids.length ? { kat: m[1], ids } : null;
}

/** Je adresa herní odkaz pro žáky (nastavení uzamčené)? */
export const jeHerniOdkaz = search => new URLSearchParams(search).get('hra') === '1';

/** Přečte nastavení z query stringu: ?kat=reky,pohori&podklad=kraje|reky,obrys&n=10&poradi=abeceda&v=…
 *  Bez `mapa` se výběr položek (`v`) ignoruje. */
export function nastaveniZAdresy(search, mapa) {
  const p = new URLSearchParams(search);
  if (![...p.keys()].some(k => ['kat', 'podklad', 'n', 'poradi'].includes(k))) return null;
  const raw = {};
  if (p.has('kat')) raw.kategorie = p.get('kat').split(',').map(s => s.trim()).filter(Boolean);
  if (p.has('podklad')) {
    const v = p.get('podklad').trim();
    raw.vrstvy = PREDVOLBY_PODKLADU[v] ? PREDVOLBY_PODKLADU[v].vrstvy : v.split(',').map(s => s.trim()).filter(Boolean);
  }
  if (p.has('n')) raw.pocet = Number(p.get('n'));
  if (p.has('poradi')) raw.poradi = p.get('poradi');
  if (mapa) {
    raw.vyber = {};
    for (const v of p.getAll('v')) { const d = dekodujVyber(mapa, v); if (d) raw.vyber[d.kat] = d.ids; }
  }
  return normalizujNastaveni(raw);
}

/** Nastavení do query stringu. S `mapa` přidá výběr položek; `hra: true` udělá odkaz pro žáky (bez úprav nastavení). */
export function nastaveniDoAdresy(n, mapa, { hra = false } = {}) {
  const s = normalizujNastaveni(n);
  const p = new URLSearchParams();
  p.set('kat', s.kategorie.join(','));
  const pred = Object.entries(PREDVOLBY_PODKLADU).find(([, v]) => sameSet(v.vrstvy, s.vrstvy));
  p.set('podklad', pred ? pred[0] : s.vrstvy.join(','));
  p.set('n', String(s.pocet));
  p.set('poradi', s.poradi);
  if (mapa) for (const kat of s.kategorie) if (s.vyber[kat]) p.append('v', kodujVyber(mapa, kat, s.vyber[kat]));
  if (hra) p.set('hra', '1');
  return p.toString();
}

export const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));

/** Název předvolby podkladu, nebo null pro vlastní kombinaci. */
export function predvolbaPodkladu(vrstvy) {
  const e = Object.entries(PREDVOLBY_PODKLADU).find(([, v]) => sameSet(v.vrstvy, vrstvy));
  return e ? e[0] : null;
}

// ---------- geometrie ----------
export const vzdalenost = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Nejbližší bod na úsečce ab k bodu p. */
export function nejblizsiNaUsecce(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return [a[0] + t * dx, a[1] + t * dy];
}

/** Nejbližší bod lomené čáry (pole bodů) – vrací { bod, d }. */
export function nejblizsiNaCare(p, linie) {
  let best = { bod: linie[0], d: Infinity };
  for (let i = 0; i + 1 < linie.length; i++) {
    const q = nejblizsiNaUsecce(p, linie[i], linie[i + 1]), d = vzdalenost(p, q);
    if (d < best.d) best = { bod: q, d };
  }
  return best;
}

export function uvnitrOkruhu(p, okruh) {
  let in_ = false;
  for (let i = 0, j = okruh.length - 1; i < okruh.length; j = i++) {
    const [xi, yi] = okruh[i], [xj, yj] = okruh[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) in_ = !in_;
  }
  return in_;
}

/**
 * Vzdálenost kliknutí od objektu a nejbližší bod na něm.
 *  bod: [x, y]; cara: { useky }; oblast: { okruhy } (kraj) nebo { osa, r } (pohoří jako pás); uvnitř = 0 km.
 * Vrací { d, bod, uvnitr }.
 */
export function vyhodnot(objekt, klik) {
  const g = objekt.geom;
  if (objekt.typ === 'bod') return { d: vzdalenost(klik, g), bod: g, uvnitr: false };
  if (g.osa) {   // pohoří: pás o poloměru r km kolem osy (hřebene)
    const n = nejblizsiNaCare(klik, g.osa);
    if (n.d <= g.r) return { d: 0, bod: klik, uvnitr: true };
    const f = g.r / n.d;
    return { d: n.d - g.r, bod: [n.bod[0] + (klik[0] - n.bod[0]) * f, n.bod[1] + (klik[1] - n.bod[1]) * f], uvnitr: false };
  }
  const linie = objekt.typ === 'cara' ? g.useky : g.okruhy.map(r => [...r, r[0]]);
  if (objekt.typ === 'oblast' && g.okruhy.some(r => uvnitrOkruhu(klik, r))) return { d: 0, bod: klik, uvnitr: true };
  let best = { d: Infinity, bod: null };
  for (const l of linie) {
    if (l.length < 2) continue;
    const r = nejblizsiNaCare(klik, l);
    if (r.d < best.d) best = r;
  }
  return { d: best.d, bod: best.bod, uvnitr: false };
}

/** Slovní hodnocení podle vzdálenosti v km (hranice se liší podle typu objektu). */
export const HRANICE = {
  bod: { presne: 12, blizko: 35 },
  cara: { presne: 6, blizko: 18 },
  oblast: { presne: 0.001, blizko: 18 }
};
export function hodnoceni(typ, d) {
  const h = HRANICE[typ] ?? HRANICE.bod;
  if (d <= h.presne) return 'presne';
  if (d <= h.blizko) return 'blizko';
  return 'daleko';
}

export function formatKm(d) {
  if (d < 0.5) return '0 km';
  if (d < 10) return `${String(Math.round(d * 10) / 10).replace('.', ',')} km`;
  return `${Math.round(d)} km`;
}

// ---------- objekty a kolo ----------
const tis = n => n >= 1000 ? `${new Intl.NumberFormat('cs-CZ').format(Math.round(n / 100) * 100).replace(/\s/g, '\u00a0')} obyvatel` : '';

/** Z dat sestaví seznam objektů ke hádání (jen z vybraných kategorií a v nich jen z vybraných položek).
 *  `skupina` = kraj u měst (pro výběr položek po krajích). */
export function objektyKategorii(mapa, kategorie, vyber = {}) {
  const out = [];
  const add = (kat, typ, o, geom, popis) => {
    if (vyber[kat]?.length && !vyber[kat].includes(o.id)) return;
    out.push({ id: `${kat}:${o.id}`, kat, typ, nazev: o.nazev, popis, geom, ...(o.kraj ? { skupina: o.kraj } : {}) });
  };
  const mesta = druh => mapa.mesta.filter(m => m.druh === druh);
  if (kategorie.includes('mesta-krajska')) for (const m of mesta('krajske')) add('mesta-krajska', 'bod', m, [m.x, m.y], mestoPopis(m));
  if (kategorie.includes('mesta-okresni')) for (const m of mesta('okresni')) add('mesta-okresni', 'bod', m, [m.x, m.y], mestoPopis(m));
  if (kategorie.includes('mesta-vetsi')) for (const m of mesta('vetsi')) add('mesta-vetsi', 'bod', m, [m.x, m.y], mestoPopis(m));
  if (kategorie.includes('reky')) for (const r of mapa.reky) add('reky', 'cara', r, { useky: r.useky }, 'Řeka');
  if (kategorie.includes('pohori')) for (const p of mapa.pohori) add('pohori', 'oblast', p, { osa: p.osa, r: p.r }, 'Pohoří / vrchovina');
  if (kategorie.includes('vrcholy')) for (const v of mapa.vrcholy) add('vrcholy', 'bod', v, [v.x, v.y], v.vyska ? `Vrchol, ${v.vyska} m n. m.` : 'Vrchol');
  if (kategorie.includes('nadrze')) for (const v of mapa.nadrze) add('nadrze', 'bod', v, [v.x, v.y], 'Vodní nádrž / jezero');
  if (kategorie.includes('kraje')) for (const k of mapa.kraje) add('kraje', 'oblast', k, { okruhy: k.okruhy }, 'Kraj');
  return out;
}
function mestoPopis(m) {
  const kraj = m.kraj ? (m.kraj === 'Praha' || /kraj$/.test(m.kraj) ? m.kraj : `${m.kraj}`) : '';
  return [kraj, tis(m.obyvatel)].filter(Boolean).join(' · ');
}

/** Zamíchá pole (Fisher–Yates) bez změny originálu. */
export function michej(pole, rng = Math.random) {
  const a = pole.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * Sestaví pořadí kola podle nastavení. `odehrane` = id objektů z předchozích kol: když je v kole méně
 * objektů, než je vybráno, dostanou přednost ty, které ještě nepadly (30 míst po 10 = 3 různá kola).
 * Až padnou všechna, začíná se znovu od celé nabídky.
 */
export function sestavKolo(mapa, nastaveni, rng = Math.random, odehrane = new Set()) {
  const n = normalizujNastaveni(nastaveni);
  const abc = (a, b) => a.nazev.localeCompare(b.nazev, 'cs');
  let o = objektyKategorii(mapa, n.kategorie, n.vyber);
  if (n.poradi === 'abeceda') o.sort(abc);
  else o = michej(o, rng);
  if (n.pocet > 0 && n.pocet < o.length) {
    const nove = o.filter(x => !odehrane.has(x.id));
    const zdroj = nove.length ? [...nove, ...o.filter(x => odehrane.has(x.id))] : o;
    o = zdroj.slice(0, n.pocet);
    if (n.poradi === 'abeceda') o.sort(abc);
  }
  return o;
}

/**
 * Které vrstvy podkladu se smí zobrazit pro hádaný objekt. Vrstva odpovídající hádané kategorii
 * se skrývá, dokud není objekt odhalen (jinak by řeka nebo pohoří prozradily řešení).
 * Orientační města nikdy neukážou hádané město (to řeší `skrytaMesta`).
 */
export function viditelneVrstvy(vrstvy, objekt, odhaleno) {
  if (!objekt || odhaleno) return { vrstvy: vrstvy.slice(), skryte: [] };
  const zakazane = { reky: 'reky', pohori: 'pohori', kraje: 'kraje' }[objekt.kat];
  const skryte = zakazane && vrstvy.includes(zakazane) ? [zakazane] : [];
  return { vrstvy: vrstvy.filter(v => !skryte.includes(v)), skryte };
}

/** Shrnutí kola: počty hodnocení a seznam nejhorších. */
export function shrnuti(vysledky) {
  const s = { presne: 0, blizko: 0, daleko: 0, ukazano: 0, celkem: vysledky.length };
  for (const v of vysledky) s[v.ukazano ? 'ukazano' : v.hodnoceni]++;
  const nejhorsi = vysledky.filter(v => !v.ukazano).sort((a, b) => b.d - a.d).slice(0, 5);
  const kProjiti = vysledky.filter(v => v.ukazano || v.hodnoceni === 'daleko').map(v => v.objekt);
  return { ...s, nejhorsi, kProjiti };
}
