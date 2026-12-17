const fs = require('fs');

const name = fs.readdirSync('/input').find((f) => f.endsWith('.in'));
const buf = fs.readFileSync('/input/' + name);
const n = buf.length;

// Words are counted in an open-addressing table over typed arrays and
// never turned into strings while counting. A word of up to 11 letters
// packs exactly into a base-27 number (27^11 < 2^53), so identity for
// almost every word is one number compare, no byte walk. Longer words
// keep the packed first 11 letters plus a hash of the rest, and a hit
// there is settled by comparing bytes, so hash collisions between
// different words still count separately. A slot holds the offset of
// the first occurrence (for the answer and for byte compares), the
// length and the count.
let cap = 1024;
while (cap < n / 24) cap <<= 1;
let mask = cap - 1;
let size = 0;
let starts = new Int32Array(cap).fill(-1);
let lens = new Int32Array(cap);
let counts = new Int32Array(cap);
let keys = new Float64Array(cap);
let hashes = new Int32Array(cap);

function slotOf(key, h) {
  let x = Math.imul(key | 0, 2654435761) ^ Math.imul((key / 4294967296) | 0, 1597334677) ^ h;
  x ^= x >>> 15;
  return (x >>> 0) & mask;
}

let i = 0;
while (i < n) {
  while (i < n && buf[i] < 97) i++;
  if (i >= n) break;
  const start = i;
  let key = 0;
  let h = 0;
  while (i < n && buf[i] >= 97) {
    if (i - start < 11) key = key * 27 + (buf[i] - 96);
    else h = (Math.imul(h, 37) + buf[i]) | 0;
    i++;
  }
  const len = i - start;
  let idx = slotOf(key, h);
  for (;;) {
    const st = starts[idx];
    if (st < 0) {
      starts[idx] = start;
      lens[idx] = len;
      counts[idx] = 1;
      keys[idx] = key;
      hashes[idx] = h;
      size++;
      break;
    }
    if (keys[idx] === key && lens[idx] === len && hashes[idx] === h) {
      if (len <= 11) { counts[idx]++; break; }
      let eq = true;
      for (let j = 11; j < len; j++) {
        if (buf[st + j] !== buf[start + j]) { eq = false; break; }
      }
      if (eq) { counts[idx]++; break; }
    }
    idx = (idx + 1) & mask;
  }
  if (size > cap * 0.7) {
    const os = starts, ol = lens, oc = counts, ok = keys, oh = hashes;
    cap <<= 1;
    mask = cap - 1;
    starts = new Int32Array(cap).fill(-1);
    lens = new Int32Array(cap);
    counts = new Int32Array(cap);
    keys = new Float64Array(cap);
    hashes = new Int32Array(cap);
    for (let j = 0; j < os.length; j++) {
      if (os[j] < 0) continue;
      let k = slotOf(ok[j], oh[j]);
      while (starts[k] >= 0) k = (k + 1) & mask;
      starts[k] = os[j];
      lens[k] = ol[j];
      counts[k] = oc[j];
      keys[k] = ok[j];
      hashes[k] = oh[j];
    }
  }
}

// Top 10, kept sorted best-first so the worst is always last and most
// slots are rejected on count alone. Lexicographic ties compare bytes.
function cmpWord(a, b) {
  const sa = starts[a], sb = starts[b];
  const la = lens[a], lb = lens[b];
  const m = la < lb ? la : lb;
  for (let j = 0; j < m; j++) {
    const d = buf[sa + j] - buf[sb + j];
    if (d) return d;
  }
  return la - lb;
}

const top = [];
for (let s = 0; s < cap; s++) {
  if (starts[s] < 0) continue;
  const c = counts[s];
  if (top.length === 10) {
    const w = top[9];
    if (c < counts[w]) continue;
    if (c === counts[w] && cmpWord(s, w) >= 0) continue;
    top.pop();
  }
  let pos = top.length;
  while (pos > 0) {
    const t = top[pos - 1];
    if (counts[t] > c || (counts[t] === c && cmpWord(t, s) < 0)) break;
    pos--;
  }
  top.splice(pos, 0, s);
}

let out = '';
for (const s of top) {
  out += buf.toString('latin1', starts[s], starts[s] + lens[s]) + ' ' + counts[s] + '\n';
}
const outPath = '/output/' + name.slice(0, -3) + '.out';
try {
  fs.writeFileSync(outPath, out);
} catch (e) {
  fs.mkdirSync('/output', { recursive: true });
  fs.writeFileSync(outPath, out);
}
