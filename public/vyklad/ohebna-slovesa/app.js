// Ohebná slovesa – ruština: dvě 3D kostky (osoba + činnost) a věta s mezerou.
// Jediné akce: hod kostkami a změna infinitivů. Nic se nekontroluje.
import { PRONOUNS, DEFAULT_INFINITIVES } from './data.js';
import { FACES, parseInfinitives, wordForFace, roll, sentenceParts, nextRotation } from './logic.js';

const KEY = 'vyukovy-portal:ohebna-slovesa:v1';
const ROLL_MS = 1100;
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const FACE_POS = { 1: 'front', 2: 'top', 3: 'right', 4: 'left', 5: 'bottom', 6: 'back' };

const $ = id => document.getElementById(id);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- uložení (jen vlastní infinitivy) ----------
function loadWords() {
  try {
    const w = JSON.parse(localStorage.getItem(KEY))?.words;
    return Array.isArray(w) && w.length && w.every(x => typeof x === 'string') ? w.slice(0, FACES) : null;
  } catch { return null; }
}
function saveWords(words) {
  try {
    if (words) localStorage.setItem(KEY, JSON.stringify({ words }));
    else localStorage.removeItem(KEY);
  } catch { /* bez úložiště */ }
}

const state = {
  words: loadWords() || DEFAULT_INFINITIVES,
  last: null,
  timer: 0,
  rot: { person: { x: 0, y: 0 }, action: { x: 0, y: 0 } }
};

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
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

// ---------- infinitivy ----------
function showCount() {
  $('words-count').textContent = `(${state.words.join(', ')})`;
}

function fillWords() {
  $('words').value = state.words.join('\n');
  showCount();
}

function readWords() {
  const { words, truncated } = parseInfinitives($('words').value);
  const help = $('words-help');
  if (!words.length) {
    state.words = DEFAULT_INFINITIVES;
    saveWords(null);
    help.textContent = 'Seznam je prázdný – na kostce zůstanou výchozí infinitivy.';
  } else {
    state.words = words;
    saveWords(words.join('\n') === DEFAULT_INFINITIVES.join('\n') ? null : words);
    help.textContent = truncated
      ? `Kostka má jen 6 stěn – použije se prvních 6: ${words.join(', ')}.`
      : words.length < FACES ? `Infinitivů je ${words.length}, na stěnách kostky se budou opakovat.` : '';
  }
  showCount();
  if (state.last) { $('word-action').textContent = wordForFace(state.words, state.last.action); renderSentence(); }
}

// ---------- hod ----------
function renderSentence() {
  if (!state.last) return;
  const { before, after } = sentenceParts(PRONOUNS[state.last.person - 1], wordForFace(state.words, state.last.action));
  const gap = el('span', 'gap');
  gap.append(el('span', 'sr-only', 'mezera'));
  $('sentence').replaceChildren(el('span', '', before), gap, el('span', '', after));
}

function setDie(which, face, animate) {
  const cube = $(`die-${which}`);
  const tilt = $(`tilt-${which}`);
  state.rot[which] = nextRotation(state.rot[which], face, which === 'person' ? 2 : 3);
  const { x, y } = state.rot[which];
  cube.style.transitionDuration = animate ? `${ROLL_MS}ms` : '0ms';
  cube.style.transform = `rotateX(${x}deg) rotateY(${y}deg)`;
  tilt.classList.remove('is-rolling');
  if (animate) { void tilt.offsetWidth; tilt.classList.add('is-rolling'); }
}

function doRoll() {
  const r = roll(state.words, state.last);
  state.last = r;
  const animate = !reduceMotion.matches;
  setDie('person', r.person, animate);
  setDie('action', r.action, animate);

  clearTimeout(state.timer);
  const pW = $('word-person'), aW = $('word-action'), sentence = $('sentence');
  const reveal = () => {
    const pronoun = PRONOUNS[r.person - 1];
    const inf = wordForFace(state.words, r.action);
    pW.textContent = pronoun;
    aW.textContent = inf;
    [pW, aW, sentence].forEach(n => n.classList.remove('is-hidden'));
    renderSentence();
    $('announce').textContent = `Padlo: ${pronoun} a ${inf}.`;
  };
  if (animate) {
    [pW, aW, sentence].forEach(n => n.classList.add('is-hidden'));
    state.timer = setTimeout(reveal, ROLL_MS - 150);
  } else reveal();
}

// ---------- start ----------
buildDie($('die-person'));
buildDie($('die-action'));
fillWords();

$('words').addEventListener('input', readWords);
$('btn-reset-words').addEventListener('click', () => {
  state.words = DEFAULT_INFINITIVES;
  saveWords(null);
  fillWords();
  if (state.last) { $('word-action').textContent = wordForFace(state.words, state.last.action); renderSentence(); }
  $('words-help').textContent = 'Vráceny výchozí infinitivy.';
});
$('btn-roll').addEventListener('click', doRoll);

document.addEventListener('keydown', e => {
  if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest('button, a, input, textarea, select, summary, [contenteditable]')) return;
  e.preventDefault();
  doRoll();
});
