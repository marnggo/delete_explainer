import test from 'node:test';
import assert from 'node:assert/strict';
import { Drive, PIECES, lostBlocks } from '../src/drive.js';
import { STORED, EXTRA } from '../src/photos.js';

const fresh = (type) => new Drive(STORED, type);
const freed = (type) => { const d = fresh(type); d.delete('coast'); return d; };

/** Every square a live file claims must hold that file's own piece, and no two files may share a square. */
function sound(d) {
  const claimed = new Set();
  for (const f of Object.values(d.state.files)) {
    if (f.status === 'gone') continue;
    assert.equal(f.squares.length, PIECES);
    f.squares.forEach((s, i) => {
      assert.ok(!claimed.has(s), `square ${s} claimed twice`);
      claimed.add(s);
      assert.equal(d.state.squares[s].owner, f.id);
      assert.deepEqual(d.state.squares[s].data, { id: f.id, piece: i });
    });
    assert.ok(d.state.table.includes(f.id), `${f.id} missing from table`);
  }
  assert.equal(d.free().length, d.state.squares.length - claimed.size);
}

test('starts with every stored photo in place', () => {
  const d = fresh(); sound(d);
  assert.equal(d.free().length, 21);
});

test('deleting frees the squares in one step and leaves the data readable on a hard disk', () => {
  const d = freed();
  assert.equal(d.status('coast'), 'gone'); assert.ok(!d.state.order.includes('coast'));
  assert.equal(d.readable('coast'), 12);
  assert.equal(d.free().length, 33); sound(d);
});

test('one new photo replaces five squares, a second replaces the rest', () => {
  const d = freed();
  assert.equal(d.save('jellyfish').replaced.coast, 5);
  assert.equal(d.readable('coast'), 7); sound(d);
  assert.equal(d.save('strawberries').replaced.coast, 7);
  assert.equal(d.readable('coast'), 0); sound(d);
});

test('recovery brings the file back only when it is whole', () => {
  const d = freed();
  assert.equal(d.recover('coast').count, 12);
  assert.equal(d.status('coast'), 'saved'); sound(d);
  const e = freed(); e.save('jellyfish');
  const r = e.recover('coast');
  assert.equal(r.count, 7);
  assert.equal(r.pieces.filter((p) => p.id === 'jellyfish').length, 5);
  assert.equal(e.status('coast'), 'gone'); sound(e);
});

test('a solid state drive clears freed squares, but never ones used again', () => {
  const d = freed('ssd');
  d.save('jellyfish');
  assert.equal(d.clearFreed().length, 7);
  assert.equal(d.readable('coast'), 0);
  assert.equal(d.readable('jellyfish'), 12); sound(d);
});

test('a full drive refuses a photo and changes nothing', () => {
  const d = fresh(); d.save('jellyfish');
  const before = structuredClone(d.state);
  assert.deepEqual(d.save('puppy'), { error: 'full' });
  assert.deepEqual(d.save('jellyfish'), { error: 'exists' });
  assert.deepEqual(d.state, before);
});

test('undo walks back every step', () => {
  const d = fresh(); const start = structuredClone(d.state);
  d.delete('coast'); d.save('puppy', 60); d.recover('coast');
  while (d.undo());
  assert.deepEqual(d.state, start);
});

test('changing the type of drive keeps the files, and undo keeps the new type', () => {
  const d = freed(); d.setType('ssd'); sound(d);
  assert.equal(d.readable('coast'), 12);
  assert.equal(d.clearFreed().length, 12);
  d.undo(); assert.equal(d.type, 'ssd'); assert.equal(d.status('coast'), 'saved'); assert.equal(d.readable('coast'), 12); sound(d);
  d.setType('disk'); d.delete('coast'); assert.equal(d.clearFreed().length, 0); assert.equal(d.readable('coast'), 12);
});

test('lost squares are labelled once per block, and squares that survived are not', () => {
  const list = (s) => [...s].map((c) => ({ c: { id: 'coast' }, p: { id: 'puppy' }, j: { id: 'jelly' } })[c] ?? null);
  assert.deepEqual(lostBlocks(list('cccccccccccc'), 'coast'), []);
  assert.deepEqual(lostBlocks(list('pppppppppppp'), 'coast'), [{ at: 0, wide: 4, id: 'puppy' }]);
  assert.deepEqual(lostBlocks(list('............'), 'coast'), [{ at: 0, wide: 4, id: null }]);
  assert.deepEqual(lostBlocks(list('cppjcppj..cc'), 'coast'), [{ at: 1, wide: 2, id: 'puppy' }, { at: 3, wide: 1, id: 'jelly' }, { at: 8, wide: 2, id: null }]);
});

test('two thousand random steps never corrupt the drive', () => {
  let seed = 5; const r = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (const type of ['disk', 'ssd']) {
    const d = fresh(type); const all = [...STORED, ...EXTRA];
    for (let i = 0; i < 1000; i++) {
      const id = all[r(all.length)];
      [() => d.delete(id), () => d.save(id, r(2) ? r(165) : null), () => d.recover(id), () => d.undo(), () => d.clearFreed(), () => d.setType(r(2) ? 'ssd' : 'disk')][r(6)]();
      sound(d);
    }
  }
});
