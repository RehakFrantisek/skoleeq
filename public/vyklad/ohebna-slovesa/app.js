// Ohebná slovesa – ruština: dvě 3D kostky (osoba + činnost) a věta s mezerou.
import { PRONOUNS, SETS } from './data.js';
import { FACES, parseInfinitives, wordForFace, roll, sentenceParts, nextRotation } from './logic.js';

const KEY = 'vyukovy-portal:ohebna-slovesa:v1';
const ROLL_MS = 1100;
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const FACE_POS = { 1: 'front', 2: 'top', 3: 'right', 4: 'left', 5: 'bottom', 6: 'back' };
const TONES = ['blue', 'pink', 'yellow', 'green', 'violet', 'teal'];

const $ = id => document.getElementById(id);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- uložení (jen vybraná sada a vlastní infinitivy) ----------
function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ set: state.set.id, words: state.custom })); } catch { /* bez úložiště */ }
}

const stored = load();
const state = {
  set: SETS.find(s => s.id === stored.set) || SETS[0],
  custom: stored.words && typeof stored.words === 'object' ? stored.words : {},
  last: null,
  solution: false,
  timer: 0,
  rot: { person: { x: 0, y: 0 }, action: { x: 0, y: 0 } }
};

const wordsFor = set => {
  const c = state.custom[set.id];
  return Array.isArray(c) && c.length ? c.slice(0, FACES) : set.infinitives;
};

// ---------- pomocníci DOM ----------
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function pipsSvg(value, cls = 'mini') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const r = document.createElementNS(ns, 'rect');
  Object.entries({ x: 2, y: 2, width: 20, height: 20, rx: 5 }).forEach(([k, v]) => r.setAttribute(k, v));
  svg.append(r);
  for (const i of PIPS[value]) {
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', 7 + (i % 3) * 5);
    c.setAttribute('cy', 7 + Math.floor(i / 3) * 5);
    c.setAttribute('r', 1.6);
    svg.append(c);
  }
  return svg;
}

function buildDie(node) {
  node.replaceChildren();
  for (let k = 0; k < 3; k++) node.append(el('span', `die__core die__core--${k}`));
  for (let v = 1; v <= FACES; v++) {
    const face = el('span', `die__face die__face--${FACE_POS[v]}`);
    for (let i = 0; i < 9; i++) face.append(el('i', PIPS[v].includes(i) ? 'pip' : 'pip pip--off'));
    node.append(face);
  }
}

// ---------- výběr sady ----------
function renderSets() {
  const list = $('set-list');
  list.replaceChildren();
  for (const s of SETS) {
    const label = el('label', 'set');
    const input = el('input');
    input.type = 'radio';
    input.name = 'set';
    input.value = s.id;
    input.checked = s.id === state.set.id;
    input.addEventListener('change', () => { state.set = s; fillWords(); save(); });
    const body = el('span', 'set__body');
    const verb = el('span', 'set__verb', s.verb);
    verb.lang = 'ru';
    const forms = el('span', 'set__forms', s.forms.join(' · '));
    forms.lang = 'ru';
    body.append(verb, el('span', 'set__meaning', s.meaning), forms);
    label.append(input, body);
    list.append(label);
  }
}

function fillWords() {
  const words = wordsFor(state.set);
  $('words').value = words.join('\n');
  $('words-count').textContent = `(${words.join(', ')})`;
  $('words-help').textContent = '';
}

function readWords() {
  const { words, truncated } = parseInfinitives($('words').value);
  const help = $('words-help');
  if (!words.length) {
    help.textContent = 'Seznam je prázdný – použijí se původní infinitivy.';
    delete state.custom[state.set.id];
  } else {
    const same = words.join('\n') === state.set.infinitives.join('\n');
    if (same) delete state.custom[state.set.id]; else state.custom[state.set.id] = words;
    help.textContent = truncated
      ? `Kostka má jen 6 stěn – použije se prvních 6: ${words.join(', ')}.`
      : words.length < FACES ? `Infinitivů je ${words.length}, na stěnách kostky se budou opakovat.` : '';
  }
  $('words-count').textContent = `(${wordsFor(state.set).join(', ')})`;
  save();
}

// ---------- hra ----------
function renderGame() {
  const s = state.set;
  $('game-verb').textContent = s.verb;
  const forms = $('forms');
  forms.replaceChildren();
  s.forms.forEach((f, i) => forms.append(el('li', `chip chip--${TONES[i % TONES.length]}`, f)));

  const body = $('dice-table');
  body.replaceChildren();
  const words = wordsFor(s);
  for (let v = 1; v <= FACES; v++) {
    const tr = el('tr');
    const th = el('th');
    th.scope = 'row';
    th.append(pipsSvg(v), el('span', 'sr-only', String(v)));
    tr.append(th, el('td', '', PRONOUNS[v - 1]), el('td', '', wordForFace(words, v)));
    body.append(tr);
  }
  state.last = null;
  $('word-person').textContent = '—';
  $('word-action').textContent = '—';
  const sentence = $('sentence');
  sentence.replaceChildren(el('span', 'sentence__hint', 'Hoď kostkami a vznikne věta.'));
  sentence.lastChild.lang = 'cs';
}

function toneOf(answer) {
  const first = answer.split('/')[0].trim();
  const i = state.set.forms.indexOf(first);
  return TONES[(i < 0 ? 0 : i) % TONES.length];
}

function renderSentence() {
  const sentence = $('sentence');
  if (!state.last) return;
  const pronoun = PRONOUNS[state.last.person - 1];
  const inf = wordForFace(wordsFor(state.set), state.last.action);
  const { before, after } = sentenceParts(pronoun, inf);
  const gap = el('span', 'gap');
  if (state.solution) {
    const answer = state.set.answers[pronoun] || '';
    gap.textContent = answer;
    gap.className = `gap gap--filled chip--${toneOf(answer)}`;
  } else {
    gap.append(el('span', 'sr-only', 'mezera'));
  }
  sentence.replaceChildren(el('span', '', before), gap, el('span', '', after));
}

function setDie(which, face, animate) {
  const cube = $(`die-${which}`);
  const tilt = $(`tilt-${which}`);
  const spins = which === 'person' ? 2 : 3;
  state.rot[which] = nextRotation(state.rot[which], face, spins);
  const { x, y } = state.rot[which];
  cube.style.transitionDuration = animate ? `${ROLL_MS}ms` : '0ms';
  cube.style.transform = `rotateX(${x}deg) rotateY(${y}deg)`;
  tilt.classList.remove('is-rolling');
  if (animate) { void tilt.offsetWidth; tilt.classList.add('is-rolling'); }
}

function doRoll() {
  const words = wordsFor(state.set);
  const r = roll(words, state.last);
  state.last = r;
  const animate = !reduceMotion.matches;
  setDie('person', r.person, animate);
  setDie('action', r.action, animate);

  clearTimeout(state.timer);
  const pW = $('word-person'), aW = $('word-action');
  const reveal = () => {
    pW.textContent = PRONOUNS[r.person - 1];
    aW.textContent = wordForFace(words, r.action);
    pW.classList.remove('is-hidden'); aW.classList.remove('is-hidden');
    renderSentence();
    $('sentence').classList.remove('is-hidden');
    $('announce').textContent = `Padlo: ${PRONOUNS[r.person - 1]} a ${wordForFace(words, r.action)}.`;
  };
  if (animate) {
    pW.classList.add('is-hidden'); aW.classList.add('is-hidden');
    $('sentence').classList.add('is-hidden');
    state.timer = setTimeout(reveal, ROLL_MS - 150);
  } else reveal();
}

function showScreen(name) {
  const game = name === 'game';
  $('setup').hidden = game;
  $('game').hidden = !game;
  (game ? $('game-h') : $('setup-h')).focus();
}

// ---------- start ----------
buildDie($('die-person'));
buildDie($('die-action'));
renderSets();
fillWords();

$('words').addEventListener('input', readWords);
$('btn-reset-words').addEventListener('click', () => {
  delete state.custom[state.set.id];
  save();
  fillWords();
  $('words-help').textContent = 'Vráceny původní infinitivy.';
});
$('btn-start').addEventListener('click', () => {
  renderGame();
  showScreen('game');
});
$('btn-change').addEventListener('click', () => {
  clearTimeout(state.timer);
  renderSets();
  fillWords();
  showScreen('setup');
});
$('btn-roll').addEventListener('click', doRoll);
$('btn-solution').addEventListener('click', e => {
  state.solution = !state.solution;
  e.currentTarget.setAttribute('aria-pressed', String(state.solution));
  e.currentTarget.textContent = state.solution ? 'Skrýt řešení' : 'Ukázat řešení';
  renderSentence();
});

document.addEventListener('keydown', e => {
  if ($('game').hidden || e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest('button, a, input, textarea, select, summary, [contenteditable]')) return;
  e.preventDefault();
  doRoll();
});
