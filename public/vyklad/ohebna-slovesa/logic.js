// Čistá logika (bez DOM) – testovaná v tests/unit/ohebna-slovesa.test.mjs.

export const FACES = 6;

/** Rozdělí text učitele na infinitivy: řádky, čárky nebo středníky; bez duplicit, nejvýš 6. */
export function parseInfinitives(text) {
  const seen = new Set();
  const all = String(text ?? '')
    .split(/[\n,;]+/)
    .map(w => w.replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, ''))
    .filter(w => w && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase()));
  return { words: all.slice(0, FACES), truncated: all.length > FACES };
}

/** Slovo na stěně kostky (1–6). Kratší seznam se na stěnách opakuje dokola. */
export function wordForFace(words, face) {
  if (!words.length) return '';
  return words[(face - 1) % words.length];
}

/**
 * Hod dvěma kostkami. Vrací { person, action } (hodnoty 1–6).
 * Stejná dvojice slov jako minule nepadne dvakrát za sebou (když je z čeho vybírat).
 */
export function roll(words, prev = null, rng = Math.random) {
  const die = () => 1 + Math.floor(rng() * FACES);
  for (let i = 0; i < 20; i++) {
    const r = { person: die(), action: die() };
    if (!prev) return r;
    const same = r.person === prev.person && wordForFace(words, r.action) === wordForFace(words, prev.action);
    if (!same) return r;
  }
  return { person: (prev.person % FACES) + 1, action: prev.action };
}

/** Věta s mezerou: první písmeno velké, na konci tečka. */
export function sentenceParts(pronoun, infinitive) {
  const first = pronoun ? pronoun[0].toUpperCase() + pronoun.slice(1) : '';
  return { before: first, after: `${infinitive}.` };
}

// Natočení krychle tak, aby daná stěna byla vpředu (stěny: 1 vpředu, 2 nahoře,
// 3 vpravo, 4 vlevo, 5 dole, 6 vzadu – protilehlé stěny dají dohromady 7).
const FACE_ANGLES = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };

/** Nejmenší úhel ≥ min, který je shodný s target modulo 360. */
function forwardTo(min, target) {
  const k = Math.ceil((min - target) / 360);
  return target + 360 * k;
}

/**
 * Nové úhly krychle po hodu: vždy se točí dopředu alespoň o `spins` otáček,
 * takže animace působí jako skutečné kutálení.
 */
export function nextRotation(current, face, spins = 2) {
  const [tx, ty] = FACE_ANGLES[face];
  return {
    x: forwardTo(current.x + 360 * spins, tx),
    y: forwardTo(current.y + 360 * Math.max(1, spins - 1), ty)
  };
}

/** Stěna, kterou ukazují úhly (kontrola pro testy). */
export function faceFromRotation({ x, y }) {
  const n = a => ((a % 360) + 360) % 360;
  const [nx, ny] = [n(x), n(y)];
  for (const [face, [tx, ty]] of Object.entries(FACE_ANGLES)) {
    if (n(tx) === nx && n(ty) === ny) return Number(face);
  }
  return null;
}
