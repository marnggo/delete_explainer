// The simulated drive. It knows nothing about the page: every screen reads its state from here.
export const COLS = 11;
export const ROWS = 15;
export const PIECES = 12;
export const TABLE_ROWS = 13;

// Where coast.jpg is kept: two groups, as on a drive that has been used for a while.
const COAST = [[0, 9], [1, 9], [0, 10], [1, 10], [0, 11], [1, 11], [3, 13], [4, 13], [5, 13], [3, 14], [4, 14], [5, 14]];
const at = (c, r) => r * COLS + c;

/** Where to label the lost squares of a recovered photo: once per block, on its first square, with the width of that row. A wiped block has no id. */
export function lostBlocks(pieces, id, cols = 4) {
  const now = pieces.map((d) => (d ? d.id : null)); const blocks = [];
  now.forEach((x, i) => {
    const col = i % cols;
    if (x === id || (col && now[i - 1] === x) || now[i - cols] === x) return;
    let wide = 1; while (col + wide < cols && now[i + wide] === x) wide += 1;
    blocks.push({ at: i, wide, id: x });
  });
  return blocks;
}

function random(seed) {
  let t = seed;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function initial(stored, type) {
  // owner: the file the table says a square belongs to. data: what the square really holds.
  const squares = Array.from({ length: COLS * ROWS }, () => ({ owner: null, data: null }));
  const files = {};
  const put = (id, spots) => {
    files[id] = { id, status: 'saved', squares: spots };
    spots.forEach((s, piece) => { squares[s] = { owner: id, data: { id, piece } }; });
  };
  put('coast', COAST.map(([c, r]) => at(c, r)));

  const rand = random(11);
  const runs = stored.filter((id) => id !== 'coast').flatMap((id) => [0, 4, 8].map((from) => ({ id, from })));
  for (let i = runs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [runs[i], runs[j]] = [runs[j], runs[i]];
  }
  const spots = Object.fromEntries(runs.map((r) => [r.id, []]));
  let s = 0;
  for (const run of runs) {
    for (let k = 0; k < 4; k++, s++) {
      while (squares[s].owner) s++;
      spots[run.id][run.from + k] = s;
    }
  }
  Object.entries(spots).forEach(([id, list]) => put(id, list));

  const table = Array.from({ length: TABLE_ROWS }, (_, i) => stored[i] ?? null);
  return { type, squares, files, table, order: [...stored], history: [], uncleared: [] };
}

export class Drive {
  constructor(stored, type = 'disk') {
    this.stored = stored;
    this.past = [];
    this.state = initial(stored, type);
  }

  get type() { return this.state.type; }
  file(id) { return this.state.files[id]; }
  status(id) { return this.file(id)?.status ?? 'absent'; }
  free() { return this.state.squares.flatMap((q, i) => (q.owner ? [] : [i])); }

  /** What each of the file's twelve squares holds now: its own piece, another file's piece, or nothing. */
  read(id) {
    const f = this.file(id);
    return f ? f.squares.map((s) => this.state.squares[s].data) : [];
  }
  readable(id) { return this.read(id).filter((d, i) => d?.id === id && d.piece === i).length; }

  #act(label, change) {
    const before = structuredClone(this.state);
    const result = change(this.state);
    this.past.push(before);
    this.state.history.unshift(label);
    return result;
  }

  /** Deleting frees the table row and the squares, and leaves what the squares hold alone. */
  delete(id) {
    if (this.status(id) !== 'saved') return false;
    return this.#act({ kind: 'delete', id }, (s) => {
      s.files[id].status = 'gone';
      s.files[id].squares.forEach((q) => { s.squares[q].owner = null; });
      s.table[s.table.indexOf(id)] = { freed: id };
      s.order = s.order.filter((x) => x !== id);
      if (s.type === 'ssd') s.uncleared.push(...s.files[id].squares);
      return true;
    });
  }

  /** A solid state drive wipes the squares it was told are free. This is the drive's work, so it is not an undo step. */
  clearFreed() {
    const wiped = this.state.uncleared.filter((q) => !this.state.squares[q].owner);
    wiped.forEach((q) => { this.state.squares[q].data = null; });
    this.state.uncleared = [];
    return wiped;
  }

  /** The squares a new photo would take, nearest to `near` when given. Null when there is no room. */
  plan(near = null) {
    const free = this.free();
    if (free.length < PIECES) return null;
    if (near !== null) {
      const d = (i) => Math.hypot((i % COLS) - (near % COLS), Math.floor(i / COLS) - Math.floor(near / COLS));
      return [...free].sort((a, b) => d(a) - d(b) || a - b).slice(0, PIECES).sort((a, b) => a - b);
    }
    // Without a chosen place, the first save lands partly on old data and a later one takes the rest.
    const old = free.filter((i) => this.state.squares[i].data);
    const clean = free.filter((i) => !this.state.squares[i].data);
    const spread = [1, 2, 6, 7, 11, 0, 3, 4, 5, 8, 9, 10];
    const pick = old.length > 7 ? spread.filter((k) => k < old.length).slice(0, 5).map((k) => old[k]) : old;
    const rest = [...clean, ...old.filter((i) => !pick.includes(i))];
    return [...pick, ...rest].slice(0, PIECES).sort((a, b) => a - b);
  }

  save(id, near = null) {
    if (this.status(id) === 'saved') return { error: 'exists' };
    const spots = this.plan(near);
    if (!spots) return { error: 'full' };
    return this.#act({ kind: 'save', id }, (s) => {
      const replaced = {};
      spots.forEach((q, piece) => {
        const old = s.squares[q].data;
        if (old && old.id !== id) replaced[old.id] = (replaced[old.id] ?? 0) + 1;
        s.squares[q] = { owner: id, data: { id, piece } };
      });
      s.files[id] = { id, status: 'saved', squares: spots };
      const row = s.table.findIndex((r) => r?.freed);
      s.table[row >= 0 ? row : s.table.indexOf(null)] = id;
      s.order.push(id);
      s.uncleared = s.uncleared.filter((q) => !spots.includes(q));
      return { spots, replaced };
    });
  }

  /** A recovery program reads the old squares. The file only returns to the folder if every piece is still there. */
  recover(id) {
    if (this.status(id) !== 'gone') return null;
    const pieces = this.read(id);
    const count = this.readable(id);
    this.#act({ kind: 'recover', id, count }, (s) => {
      if (count < PIECES) return;
      s.files[id].status = 'saved';
      s.files[id].squares.forEach((q) => { s.squares[q].owner = id; });
      const row = s.table.findIndex((r) => r?.freed === id);
      s.table[row >= 0 ? row : s.table.findIndex((r) => r === null || r?.freed)] = id;
      s.order.push(id);
      s.uncleared = s.uncleared.filter((q) => !s.files[id].squares.includes(q));
    });
    return { pieces, count };
  }

  /** Put the same files on the other type of drive. Earlier steps move too, so undo never swaps the drive back. */
  setType(type) {
    for (const s of [...this.past, this.state]) {
      s.type = type;
      s.uncleared = type === 'ssd' ? s.squares.flatMap((q, i) => (q.data && !q.owner ? [i] : [])) : [];
    }
  }

  undo() {
    if (!this.past.length) return false;
    this.state = this.past.pop();
    return true;
  }

  reset(type = this.type) {
    this.past = [];
    this.state = initial(this.stored, type);
  }
}
