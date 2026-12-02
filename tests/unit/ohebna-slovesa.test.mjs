// Unit testy logiky Ohebná slovesa – ruština: seznam infinitivů, hod, věta a natočení 3D kostky.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../public/vyklad/ohebna-slovesa/logic.js';
import { PRONOUNS, SETS } from '../../public/vyklad/ohebna-slovesa/data.js';

test('sady jsou úplné: 6 zájmen, odpověď pro každé, nejvýš 6 infinitivů', () => {
  assert.deepEqual(PRONOUNS, ['я', 'ты', 'он', 'она', 'мы', 'они']);
  const ids = new Set();
  for (const s of SETS) {
    assert.ok(/^[a-z0-9-]+$/.test(s.id) && !ids.has(s.id)); ids.add(s.id);
    for (const p of PRONOUNS) assert.ok(s.answers[p], `${s.id}: chybí tvar pro ${p}`);
    assert.ok(s.infinitives.length >= 1 && s.infinitives.length <= 6);
    for (const a of Object.values(s.answers)) for (const f of a.split('/').map(x => x.trim())) assert.ok(s.forms.includes(f), `${s.id}: ${f} není v tvarech`);
  }
});

test('parseInfinitives: řádky, čárky, duplicity a limit 6 stěn', () => {
  assert.deepEqual(L.parseInfinitives(' читать\nписать, читать ;  спать.\n\n'), { words: ['читать', 'писать', 'спать'], truncated: false });
  const r = L.parseInfinitives('a,b,c,d,e,f,g');
  assert.deepEqual(r.words, ['a', 'b', 'c', 'd', 'e', 'f']);
  assert.equal(r.truncated, true);
  assert.deepEqual(L.parseInfinitives('').words, []);
});

test('kratší seznam se na stěnách opakuje', () => {
  assert.equal(L.wordForFace(['a', 'b'], 1), 'a');
  assert.equal(L.wordForFace(['a', 'b'], 4), 'b');
  assert.equal(L.wordForFace([], 3), '');
});

test('hod dává 1–6 a neopakuje stejnou dvojici hned za sebou', () => {
  const words = SETS[0].infinitives;
  let prev = null;
  for (let i = 0; i < 500; i++) {
    const r = L.roll(words, prev);
    assert.ok(r.person >= 1 && r.person <= 6 && r.action >= 1 && r.action <= 6);
    if (prev) assert.ok(!(r.person === prev.person && r.action === prev.action));
    prev = r;
  }
  // i se „zaseknutou“ náhodou vrátí jinou dvojici
  const stuck = L.roll(words, { person: 1, action: 1 }, () => 0);
  assert.notDeepEqual(stuck, { person: 1, action: 1 });
});

test('věta začíná velkým písmenem a končí tečkou', () => {
  assert.deepEqual(L.sentenceParts('он', 'работать'), { before: 'Он', after: 'работать.' });
});

test('kostka se vždy točí dopředu a skončí na správné stěně', () => {
  let rot = { x: 0, y: 0 };
  for (const face of [1, 2, 3, 4, 5, 6, 6, 3, 1, 5]) {
    const next = L.nextRotation(rot, face, 2);
    assert.ok(next.x >= rot.x + 720 && next.y >= rot.y + 360);
    assert.equal(L.faceFromRotation(next), face);
    rot = next;
  }
});
