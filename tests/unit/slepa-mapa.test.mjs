// Unit testy logiky Slepé mapy ČR (node --test). Bez prohlížeče.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  vyhodnot, hodnoceni, formatKm, normalizujNastaveni, nastaveniZAdresy, nastaveniDoAdresy, predvolbaPodkladu,
  objektyKategorii, sestavKolo, viditelneVrstvy, shrnuti, uvnitrOkruhu, nejblizsiNaUsecce, VYCHOZI, PREDVOLBY_PODKLADU,
  kodujVyber, dekodujVyber, jeHerniOdkaz
} from '../../public/vyklad/slepa-mapa/logic.js';

const mapa = {
  mesta: [
    { id: 'Brno', nazev: 'Brno', x: 10, y: 20, obyvatel: 380000, druh: 'krajske', kraj: 'Jihomoravský kraj' },
    { id: 'Blansko', nazev: 'Blansko', x: 12, y: 15, obyvatel: 20000, druh: 'okresni', kraj: 'Jihomoravský kraj' },
    { id: 'Havířov', nazev: 'Havířov', x: 90, y: 10, obyvatel: 70000, druh: 'vetsi', kraj: 'Moravskoslezský kraj' }
  ],
  reky: [{ id: 'Labe', nazev: 'Labe', useky: [[[0, 0], [10, 0], [20, 5]]] }],
  pohori: [{ id: 'Brdy', nazev: 'Brdy', osa: [[0, 0], [20, 0]], r: 5 }],
  vrcholy: [{ id: 'Sněžka', nazev: 'Sněžka', x: 5, y: 5, vyska: 1603 }],
  nadrze: [{ id: 'Lipno', nazev: 'Lipno', x: 1, y: 1, vyska: null }],
  kraje: [{ id: 'CZ-10', nazev: 'Praha', okruhy: [[[0, 0], [4, 0], [4, 4], [0, 4]]] }]
};

test('bod: vzdálenost je eukleidovská', () => {
  const r = vyhodnot({ typ: 'bod', geom: [0, 0] }, [3, 4]);
  assert.equal(r.d, 5);
  assert.deepEqual(r.bod, [0, 0]);
});

test('nejbližší bod na úsečce se ořízne na konce', () => {
  assert.deepEqual(nejblizsiNaUsecce([-5, 3], [0, 0], [10, 0]), [0, 0]);
  assert.deepEqual(nejblizsiNaUsecce([4, 3], [0, 0], [10, 0]), [4, 0]);
  assert.deepEqual(nejblizsiNaUsecce([20, 3], [0, 0], [10, 0]), [10, 0]);
  assert.deepEqual(nejblizsiNaUsecce([1, 1], [2, 2], [2, 2]), [2, 2]); // nulová úsečka
});

test('čára: vzdálenost k nejbližšímu úseku', () => {
  const r = vyhodnot({ typ: 'cara', geom: mapa.reky[0] }, [5, 3]);
  assert.equal(r.d, 3);
  assert.deepEqual(r.bod, [5, 0]);
});

test('oblast (kraj): uvnitř je 0 km, venku vzdálenost k okraji', () => {
  const o = { typ: 'oblast', geom: { okruhy: [[[0, 0], [10, 0], [10, 10], [0, 10]]] } };
  assert.equal(vyhodnot(o, [5, 5]).d, 0);
  assert.equal(vyhodnot(o, [5, 5]).uvnitr, true);
  const venku = vyhodnot(o, [15, 5]);
  assert.equal(venku.d, 5);
  assert.deepEqual(venku.bod, [10, 5]);
  assert.equal(venku.uvnitr, false);
});

test('pohoří jako pás kolem osy: uvnitř pásu 0 km, venku vzdálenost od okraje pásu', () => {
  const o = { typ: 'oblast', geom: { osa: [[0, 0], [20, 0]], r: 5 } };
  assert.equal(vyhodnot(o, [10, 4]).d, 0);
  assert.equal(vyhodnot(o, [10, 4]).uvnitr, true);
  const venku = vyhodnot(o, [10, 12]);
  assert.equal(venku.d, 7);
  assert.deepEqual(venku.bod, [10, 5]);
  assert.equal(vyhodnot(o, [30, 0]).d, 5);   // za koncem osy se měří od okraje pásu
});

test('bod v okruhu', () => {
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  assert.ok(uvnitrOkruhu([1, 1], sq));
  assert.ok(!uvnitrOkruhu([11, 1], sq));
});

test('hodnocení podle typu objektu', () => {
  assert.equal(hodnoceni('bod', 5), 'presne');
  assert.equal(hodnoceni('bod', 30), 'blizko');
  assert.equal(hodnoceni('bod', 80), 'daleko');
  assert.equal(hodnoceni('cara', 8), 'blizko');
  assert.equal(hodnoceni('oblast', 0), 'presne');
  assert.equal(hodnoceni('oblast', 40), 'daleko');
});

test('formát vzdálenosti', () => {
  assert.equal(formatKm(0.2), '0 km');
  assert.equal(formatKm(3.46), '3,5 km');
  assert.equal(formatKm(68.4), '68 km');
});

test('nastavení: neznámé hodnoty se zahodí, prázdné se doplní výchozím', () => {
  const n = normalizujNastaveni({ kategorie: ['reky', 'blbost'], vrstvy: ['obrys', 'xxx'], pocet: 'moc', poradi: '?' });
  assert.deepEqual(n.kategorie, ['reky']);
  assert.deepEqual(n.vrstvy, ['obrys']);
  assert.equal(n.pocet, VYCHOZI.pocet);
  assert.equal(n.poradi, 'nahodne');
  assert.deepEqual(normalizujNastaveni(null).kategorie, VYCHOZI.kategorie);
  assert.deepEqual(normalizujNastaveni({ kategorie: ['nic'] }).kategorie, VYCHOZI.kategorie);
});

test('obrys ČR je vždy zapnutý, ani prázdný výběr vrstev mapu nevyprázdní', () => {
  assert.deepEqual(normalizujNastaveni({ vrstvy: [] }).vrstvy, ['obrys']);
  assert.deepEqual(normalizujNastaveni({ vrstvy: ['reky', 'kraje'] }).vrstvy, ['obrys', 'kraje', 'reky']);
  assert.deepEqual(nastaveniZAdresy('?podklad=mesta').vrstvy, ['obrys', 'mesta']);
});

test('adresa: předvolba podkladu a návrat zpět', () => {
  const n = nastaveniZAdresy('?kat=reky,pohori&podklad=reky&n=10&poradi=abeceda');
  assert.deepEqual(n.kategorie, ['reky', 'pohori']);
  assert.deepEqual(n.vrstvy, PREDVOLBY_PODKLADU.reky.vrstvy);
  assert.equal(n.pocet, 10);
  assert.equal(n.poradi, 'abeceda');
  const zpet = nastaveniZAdresy('?' + nastaveniDoAdresy(n));
  assert.deepEqual(zpet, n);
  assert.equal(nastaveniZAdresy(''), null);
  assert.equal(nastaveniZAdresy('?neco=1'), null);
});

test('adresa: vlastní kombinace vrstev', () => {
  const n = nastaveniZAdresy('?podklad=obrys,mesta');
  assert.deepEqual(n.vrstvy, ['obrys', 'mesta']);
  assert.equal(predvolbaPodkladu(n.vrstvy), null);
  assert.equal(predvolbaPodkladu(['kraje', 'obrys']), 'kraje');
});

test('objekty kategorií a popisy', () => {
  const m = objektyKategorii(mapa, ['mesta-krajska', 'mesta-vetsi']);
  assert.deepEqual(m.map(o => o.nazev), ['Brno', 'Havířov']);
  assert.match(m[0].popis, /Jihomoravský kraj/);
  assert.match(m[0].popis, /380\s?000 obyvatel/);
  const vse = objektyKategorii(mapa, ['mesta-okresni', 'reky', 'pohori', 'vrcholy', 'nadrze', 'kraje']);
  assert.equal(vse.length, 6);
  assert.equal(vse.find(o => o.nazev === 'Sněžka').popis, 'Vrchol, 1603 m n. m.');
});

test('kolo: počet, abeceda, náhodné pořadí se stejným seedem', () => {
  const nast = { kategorie: ['mesta-krajska', 'mesta-okresni', 'mesta-vetsi'], pocet: 2, poradi: 'abeceda' };
  assert.deepEqual(sestavKolo(mapa, nast).map(o => o.nazev), ['Blansko', 'Brno']);
  let s = 1; const rng = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const a = sestavKolo(mapa, { ...nast, poradi: 'nahodne', pocet: 0 }, rng);
  assert.equal(a.length, 3);
  assert.deepEqual(a.map(o => o.id).sort(), ['mesta-krajska:Brno', 'mesta-okresni:Blansko', 'mesta-vetsi:Havířov']);
});

test('vrstva hádané kategorie se skryje do odhalení', () => {
  const vsechny = ['obrys', 'kraje', 'reky', 'pohori', 'mesta'];
  const reka = { kat: 'reky' };
  assert.deepEqual(viditelneVrstvy(vsechny, reka, false).skryte, ['reky']);
  assert.ok(!viditelneVrstvy(vsechny, reka, false).vrstvy.includes('reky'));
  assert.ok(viditelneVrstvy(vsechny, reka, true).vrstvy.includes('reky'));
  assert.deepEqual(viditelneVrstvy(vsechny, { kat: 'mesta-krajska' }, false).skryte, []);
  assert.deepEqual(viditelneVrstvy(['obrys'], reka, false).skryte, []);
  assert.deepEqual(viditelneVrstvy(vsechny, { kat: 'kraje' }, false).skryte, ['kraje']);
});

test('shrnutí kola', () => {
  const v = [
    { objekt: { nazev: 'A' }, d: 2, hodnoceni: 'presne' },
    { objekt: { nazev: 'B' }, d: 80, hodnoceni: 'daleko' },
    { objekt: { nazev: 'C' }, d: 20, hodnoceni: 'blizko' },
    { objekt: { nazev: 'D' }, ukazano: true }
  ];
  const s = shrnuti(v);
  assert.equal(s.presne, 1); assert.equal(s.daleko, 1); assert.equal(s.blizko, 1); assert.equal(s.ukazano, 1);
  assert.deepEqual(s.nejhorsi.map(x => x.objekt.nazev), ['B', 'C', 'A']);
  assert.deepEqual(s.kProjiti.map(o => o.nazev), ['B', 'D']);
});

test('výběr položek: kolo obsahuje jen vybrané, prázdný výběr = celá kategorie', () => {
  const nast = { kategorie: ['mesta-krajska', 'mesta-okresni', 'mesta-vetsi'], pocet: 0, poradi: 'abeceda', vyber: { 'mesta-okresni': ['Blansko'], 'mesta-vetsi': [] } };
  assert.deepEqual(sestavKolo(mapa, nast).map(o => o.nazev), ['Blansko', 'Brno', 'Havířov']);
  assert.deepEqual(normalizujNastaveni(nast).vyber, { 'mesta-okresni': ['Blansko'] });
  const jen = { ...nast, vyber: { 'mesta-vetsi': ['Havířov'], 'mesta-krajska': ['Neexistuje'] } };
  assert.deepEqual(sestavKolo(mapa, jen).map(o => o.nazev), ['Blansko', 'Havířov']);
  assert.equal(objektyKategorii(mapa, ['mesta-krajska'])[0].skupina, 'Jihomoravský kraj');
  assert.deepEqual(normalizujNastaveni({ vyber: { nesmysl: ['x'], reky: 'Labe' } }).vyber, {});
});

test('výběr položek v adrese: tam a zpět, nesoulad počtu položek se zahodí', () => {
  const vetsi = { ...mapa, reky: [...mapa.reky, { id: 'Vltava', nazev: 'Vltava', useky: [] }, { id: 'Berounka', nazev: 'Berounka', useky: [] }] };
  const kod = kodujVyber(vetsi, 'reky', ['Vltava', 'Labe']);
  assert.match(kod, /^reky\.3\.[0-9a-f]$/);
  assert.deepEqual(dekodujVyber(vetsi, kod), { kat: 'reky', ids: ['Labe', 'Vltava'] });
  assert.equal(dekodujVyber(mapa, kod), null);                 // data mají jiný počet řek
  assert.equal(dekodujVyber(vetsi, 'reky.3.0'), null);          // nic vybráno
  assert.equal(dekodujVyber(vetsi, 'blbost.3.f'), null);
  const n = { kategorie: ['reky', 'mesta-krajska'], vrstvy: ['obrys'], pocet: 10, poradi: 'abeceda', vyber: { reky: ['Vltava'], pohori: ['Brdy'] } };
  const q = nastaveniDoAdresy(n, vetsi, { hra: true });
  assert.ok(!q.includes('pohori'));                              // výběr nezaškrtnuté kategorie do odkazu nepatří
  assert.ok(jeHerniOdkaz('?' + q));
  assert.ok(!jeHerniOdkaz('?' + nastaveniDoAdresy(n, vetsi)));
  const zpet = nastaveniZAdresy('?' + q, vetsi);
  assert.deepEqual(zpet.vyber, { reky: ['Vltava'] });
  assert.deepEqual(zpet.kategorie, ['reky', 'mesta-krajska']);
  assert.deepEqual(nastaveniZAdresy('?' + q).vyber, {});          // bez dat se výběr nečte
});

test('další kola berou nejdřív místa, která ještě nepadla', () => {
  const nast = { kategorie: ['mesta-krajska', 'mesta-okresni', 'mesta-vetsi'], pocet: 2, poradi: 'abeceda' };
  const odehrane = new Set();
  const k1 = sestavKolo(mapa, nast, Math.random, odehrane); k1.forEach(o => odehrane.add(o.id));
  const k2 = sestavKolo(mapa, nast, Math.random, odehrane);
  assert.deepEqual(k1.map(o => o.nazev), ['Blansko', 'Brno']);
  assert.deepEqual(k2.map(o => o.nazev), ['Blansko', 'Havířov']);   // Havířov je nový, doplní se nejdřív zapomenutým v abecedě
  for (let i = 0; i < 20; i++) {                                        // náhodně: nové místo vždy v kole je
    const n = sestavKolo(mapa, { ...nast, poradi: 'nahodne' }, Math.random, new Set(['mesta-krajska:Brno', 'mesta-okresni:Blansko']));
    assert.ok(n.some(o => o.nazev === 'Havířov'));
  }
});
