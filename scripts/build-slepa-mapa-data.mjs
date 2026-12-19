// Sestaví mapová data pro nástroj Slepá mapa ČR (public/vyklad/slepa-mapa/data.js).
// Zdroj: OpenStreetMap (licence ODbL) přes Overpass API. Spouští se ručně a jen při obnově dat:
//   node scripts/build-slepa-mapa-data.mjs
// Výsledek je statický soubor ve složce nástroje, za běhu se nic nestahuje.
// Souřadnice se promítají do rovinných kilometrů (rovnoúhlé válcové promítání s korekcí šířky),
// takže vzdálenost v aplikaci je obyčejná eukleidovská vzdálenost v km.
import { writeFile } from 'node:fs/promises';

const OVERPASS = 'https://overpass-api.de/api/interpreter';
const UA = 'skoleeq-data-build/1.0';
const OUT = new URL('../public/vyklad/slepa-mapa/data.js', import.meta.url);

const LAT0 = 49.8, LON0 = 15.4;               // střed ČR
const KX = 111.32 * Math.cos(LAT0 * Math.PI / 180), KY = 110.57;
const proj = (lat, lon) => [(lon - LON0) * KX, -(lat - LAT0) * KY];   // y roste dolů (SVG)
const r2 = v => Math.round(v * 100) / 100;

const KRAJSKA = ['Praha', 'Brno', 'Ostrava', 'Plzeň', 'Liberec', 'Olomouc', 'České Budějovice', 'Hradec Králové',
  'Ústí nad Labem', 'Pardubice', 'Zlín', 'Jihlava', 'Karlovy Vary'];
const OKRESNI = ['Benešov', 'Beroun', 'Kladno', 'Kolín', 'Kutná Hora', 'Mělník', 'Mladá Boleslav', 'Nymburk',
  'Brandýs nad Labem-Stará Boleslav', 'Příbram', 'Rakovník', 'Český Krumlov', 'Jindřichův Hradec', 'Písek', 'Prachatice',
  'Strakonice', 'Tábor', 'Domažlice', 'Klatovy', 'Rokycany', 'Tachov', 'Cheb', 'Sokolov', 'Děčín', 'Chomutov',
  'Litoměřice', 'Louny', 'Most', 'Teplice', 'Česká Lípa', 'Jablonec nad Nisou', 'Semily', 'Jičín', 'Náchod',
  'Rychnov nad Kněžnou', 'Trutnov', 'Chrudim', 'Svitavy', 'Ústí nad Orlicí', 'Havlíčkův Brod', 'Pelhřimov', 'Třebíč',
  'Žďár nad Sázavou', 'Blansko', 'Břeclav', 'Hodonín', 'Vyškov', 'Znojmo', 'Jeseník', 'Prostějov', 'Přerov', 'Šumperk',
  'Kroměříž', 'Uherské Hradiště', 'Vsetín', 'Bruntál', 'Frýdek-Místek', 'Karviná', 'Nový Jičín', 'Opava'];
const RIVERS = ['Labe', 'Vltava', 'Berounka', 'Ohře', 'Sázava', 'Jizera', 'Orlice', 'Lužnice', 'Otava', 'Mže', 'Odra', 'Opava',
  'Ostravice', 'Morava', 'Bečva', 'Dyje', 'Svratka', 'Svitava', 'Jihlava', 'Úpa', 'Metuje', 'Lužická Nisa', 'Ploučnice',
  'Bílina', 'Střela', 'Úhlava', 'Radbuza', 'Kamenice', 'Moravská Sázava', 'Doubrava', 'Chrudimka', 'Loučná', 'Cidlina', 'Ohře'];
const POHORI = ['Šumava', 'Český les', 'Krušné hory', 'Slavkovský les', 'Doupovské hory', 'České středohoří', 'Lužické hory',
  'Jizerské hory', 'Krkonoše', 'Orlické hory', 'Králický Sněžník', 'Jestřebí hory', 'Hrubý Jeseník', 'Rychlebské hory', 'Nízký Jeseník',
  'Moravskoslezské Beskydy', 'Javorníky', 'Bílé Karpaty', 'Hostýnské vrchy', 'Chřiby', 'Drahanská vrchovina', 'Brdská vrchovina',
  'Novohradské hory', 'Železné hory', 'Žďárské vrchy', 'Křivoklátská vrchovina'];
const PEAKS = ['Sněžka', 'Praděd', 'Lysá hora', 'Velká Deštná', 'Milešovka', 'Říp', 'Ještěd', 'Radhošť', 'Klínovec', 'Javorník',
  'Smrk', 'Kleť', 'Boubín', 'Černá hora', 'Luční hora', 'Děčínský Sněžník'];
const LAKES = ['Lipno', 'Orlík', 'Slapy', 'Nechranice', 'Vranov', 'Dalešice', 'Dukovany', 'Máchovo jezero', 'Rožmberk',
  'Rozkoš', 'Seč', 'Žermanice', 'Těrlicko', 'Šance', 'Plumlov', 'Bezdrev', 'Svět', 'Velké Dářko', 'Švihov', 'Slezská Harta'];

const CACHE = process.env.OVERPASS_CACHE;   // volitelná složka pro mezipaměť odpovědí (jen pro ladění)
async function overpass(ql, tries = 4) {
  const { createHash } = await import('node:crypto'), fs = await import('node:fs/promises');
  const file = CACHE && `${CACHE}/${createHash('sha1').update(ql).digest('hex')}.json`;
  if (file) { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { /* není v mezipaměti */ } }
  for (let t = 1; t <= tries; t++) {
    try {
      const res = await fetch(OVERPASS, { method: 'POST', signal: AbortSignal.timeout(150000), headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(ql) });
      if (res.ok) { const j = await res.json(); if (file) await fs.writeFile(file, JSON.stringify(j)); return j; }
      console.warn(`Overpass ${res.status}, pokus ${t}/${tries}`);
    } catch (e) { console.warn(`Overpass chyba (${e.name}), pokus ${t}/${tries}`); }
    await new Promise(r => setTimeout(r, 5000 * t));
  }
  throw new Error('Overpass neodpovídá');
}
const AREA = 'area["ISO3166-1"="CZ"][admin_level=2]->.cz;';
const q = body => `[out:json][timeout:180];${AREA}${body}`;

// --- geometrie ---
const key = p => p.lat.toFixed(7) + ',' + p.lon.toFixed(7);
function stitch(ways) {                         // složí úseky do uzavřených okruhů
  const left = ways.map(w => w.slice()).filter(w => w.length > 1);
  const rings = [];
  while (left.length) {
    let ring = left.pop();
    let grew = true;
    while (grew && key(ring[0]) !== key(ring.at(-1))) {
      grew = false;
      for (let i = 0; i < left.length; i++) {
        const w = left[i], a = key(ring.at(-1)), b = key(ring[0]);
        if (key(w[0]) === a) { ring = ring.concat(w.slice(1)); }
        else if (key(w.at(-1)) === a) { ring = ring.concat(w.slice(0, -1).reverse()); }
        else if (key(w.at(-1)) === b) { ring = w.concat(ring.slice(1)); }
        else if (key(w[0]) === b) { ring = w.slice(1).reverse().concat(ring); }
        else continue;
        left.splice(i, 1); grew = true; break;
      }
    }
    rings.push(ring);
  }
  return rings;
}
function dp(pts, eps) {                          // Douglas–Peucker (v km)
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    const [x1, y1] = pts[s], [x2, y2] = pts[e], dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1e-9;
    let md = 0, mi = -1;
    for (let i = s + 1; i < e; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / len;
      if (d > md) { md = d; mi = i; }
    }
    if (md > eps) { keep[mi] = 1; stack.push([s, mi], [mi, e]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function dpRing(pts, eps) {                      // uzavřený okruh: rozdělit v nejvzdálenějším bodě
  let fi = 1, fd = -1;
  for (let i = 1; i < pts.length - 1; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; fi = i; } }
  return dp(pts.slice(0, fi + 1), eps).concat(dp(pts.slice(fi), eps).slice(1));
}
const toKm = (geom, eps) => {
  const pts = geom.map(p => proj(p.lat, p.lon));
  const closed = pts.length > 3 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1];
  return (closed ? dpRing(pts, eps) : dp(pts, eps)).map(([x, y]) => [r2(x), r2(y)]);
};
const ringArea = r => Math.abs(r.reduce((s, p, i) => { const n = r[(i + 1) % r.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0) / 2);
const inRing = (pt, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };

function relRings(rel, eps, role = 'outer') {
  const ways = rel.members.filter(m => m.type === 'way' && m.role === role && m.geometry).map(m => m.geometry);
  return stitch(ways).map(r => toKm(r, eps)).filter(r => r.length > 3).sort((a, b) => ringArea(b) - ringArea(a));
}

const data = { zdroj: '© přispěvatelé OpenStreetMap (ODbL)', vytvoreno: new Date().toISOString().slice(0, 10) };

console.log('hranice ČR…');
const country = (await overpass(`[out:json][timeout:180];rel["ISO3166-1"="CZ"]["admin_level"="2"];out geom;`)).elements[0];
data.obrys = relRings(country, 0.35).slice(0, 1);

console.log('kraje…');
const kr = (await overpass(q('rel(area.cz)["boundary"="administrative"]["admin_level"="4"];out geom;'))).elements;
data.kraje = kr.map(r => ({ id: r.tags['ISO3166-2'] || String(r.id), nazev: r.tags.name, okruhy: relRings(r, 0.35).slice(0, 2) }))
  .sort((a, b) => a.nazev.localeCompare(b.nazev, 'cs'));

console.log('řeky…');
data.reky = [];
const rx = names => '^(' + [...new Set(names)].join('|') + ')$';
const rr = (await overpass(q(`way(area.cz)["waterway"="river"]["name"~"${rx(RIVERS)}"];out geom;`))).elements;
const poReky = new Map();
for (const w of rr) { if (!poReky.has(w.tags.name)) poReky.set(w.tags.name, []); poReky.get(w.tags.name).push(toKm(w.geometry, 0.3)); }
for (const name of RIVERS) {
  const lines = (poReky.get(name) ?? []).filter(l => l.length > 1);
  if (lines.length) data.reky.push({ id: name, nazev: name, useky: lines }); else if (!data.reky.some(r => r.id === name)) console.warn('  řeka nenalezena:', name);
}
data.reky = data.reky.filter((r, i, a) => a.findIndex(x => x.id === r.id) === i);

console.log('pohoří…');
// V OSM jsou pohoří jen hrubé osy (hřebeny), ne plochy. Kreslí se proto jako pás kolem osy o poloměru `r` km.
const mr = (await overpass(q('way(area.cz)["natural"="mountain_range"]["name"];out geom;'))).elements;
const seen = new Map();
for (const w of mr) {
  const nm = w.tags.name;
  if (!POHORI.includes(nm)) continue;
  const osa = toKm(w.geometry, 0.5); if (osa.length < 2) continue;
  const delka = osa.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - osa[i][0], p[1] - osa[i][1]), 0);
  const r = nm === 'Šumava' ? 11 : /vrchovina|vrchy|Chřiby/.test(nm) ? 9 : 7;
  const prev = seen.get(nm);
  if (!prev || delka > prev.delka) seen.set(nm, { id: nm, nazev: nm, osa, r, delka });
}
data.pohori = [...seen.values()].map(({ delka, ...p }) => p);

console.log('města…');
const towns = (await overpass(q('nwr(area.cz)[place~"^(city|town)$"]["name"];out tags center;'))).elements;
const cities = [], taken = new Set();
for (const t of towns) {
  const lat = t.lat ?? t.center?.lat, lon = t.lon ?? t.center?.lon; if (lat == null) continue;
  const name = t.tags.name, pop = parseInt((t.tags.population || '0').replace(/\D/g, ''), 10) || 0;
  if (taken.has(name)) continue;
  const druh = KRAJSKA.includes(name) ? 'krajske' : OKRESNI.includes(name) ? 'okresni' : pop >= 25000 ? 'vetsi' : null;
  if (!druh) continue;
  taken.add(name);
  const [x, y] = proj(lat, lon);
  cities.push({ id: name, nazev: name, x: r2(x), y: r2(y), obyvatel: pop, druh });
}
for (const n of [...KRAJSKA, ...OKRESNI]) if (!taken.has(n)) console.warn('  město nenalezeno:', n);
for (const c of cities) {
  const k = data.kraje.find(k => k.okruhy.some(r => inRing([c.x, c.y], r)));
  c.kraj = k?.nazev ?? '';
}
data.mesta = cities.sort((a, b) => a.nazev.localeCompare(b.nazev, 'cs'));

const VYSKY = { 'Sněžka': 1603 };               // v OSM u Sněžky chybí značka ele
async function points(names, tagQl, label, prefix = false) {
  console.log(label + '…');
  const re = prefix ? `^([Vv]odní (nádrž|nadrž) )?(${names.join('|')})$` : rx(names);
  const r = (await overpass(q(`nwr(area.cz)${tagQl}["name"~"${re}"];out tags center;`))).elements;
  const holy = n => n.replace(/^[Vv]odní (nádrž|nadrž) /, '');
  const out = [];
  for (const name of names) {
    const cand = r.filter(e => holy(e.tags.name) === name);
    const e = cand.sort((a, b) => (b.tags.water === 'reservoir') - (a.tags.water === 'reservoir') || (parseFloat(b.tags.ele) || 0) - (parseFloat(a.tags.ele) || 0))[0];
    if (!e) { console.warn('  nenalezeno:', name); continue; }
    const lat = e.lat ?? e.center.lat, lon = e.lon ?? e.center.lon, [x, y] = proj(lat, lon);
    const ele = e.tags.ele ? Math.round(parseFloat(e.tags.ele)) : (VYSKY[name] ?? null);
    out.push({ id: name, nazev: name, x: r2(x), y: r2(y), vyska: ele });
  }
  return out;
}
data.vrcholy = await points(PEAKS, '["natural"="peak"]', 'vrcholy');
data.nadrze = await points(LAKES, '["natural"="water"]', 'nádrže', true);

await writeFile(OUT, '// Vygenerováno skriptem scripts/build-slepa-mapa-data.mjs. Neupravovat ručně.\n// Zdroj: OpenStreetMap (ODbL).\nexport const MAPA = ' + JSON.stringify(data) + ';\n');
console.log('hotovo:', Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Array.isArray(v) ? v.length : v])));
