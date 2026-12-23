import test from 'node:test';
import assert from 'node:assert/strict';
import { Drive } from '../src/drive.js';
import { STORED } from '../src/photos.js';
import { discover } from '../src/ideas.js';

const freed = (type) => { const d = new Drive(STORED, type); d.delete('coast'); return d; };

test('nothing is discovered before anything happens', () => {
  assert.deepEqual(discover(new Drive(STORED)), []); assert.deepEqual(discover(freed()), []);
});
test('each idea is found by the thing it asks about', () => {
  const whole = freed(); assert.deepEqual(discover(whole, whole.recover('coast')), [0]);
  const part = freed(); part.save('puppy'); assert.deepEqual(discover(part, part.recover('coast')), [1]);
  part.save('cow'); assert.deepEqual(discover(part), [2]);
  const ssd = freed('ssd'); assert.deepEqual(discover(ssd, { wiped: ssd.clearFreed().length }), [3]);
});
